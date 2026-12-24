// ════════════════════════════════════════════════════════════════
// تسليم البريد (المرحلة ج من تصور التنبيهات): قراءة الحالة من المزوّد كل ساعة، وإيقاف البريد إلى المرتد، وسقف الشخص اليومي
// ════════════════════════════════════════════════════════════════
// المصدر الواحد سجل البريد leaders.mail_events (عمود delivery). لا عنوان يُحفظ: كل سؤال عن عنوان ببصمته (addressHash).
// قبل الترحيل 20261224130000 لا حالة تُقرأ ولا عنوان يُوقف، والبريد كما كان. وأي تعذّر في القراءة يمضي بالبريد ولا يحجبه.
import { all, audit, CONFIG, db, Fail, must } from './core.ts';
import { requireWrite } from './admin.ts';
import type { Admin } from './admin.ts';
import { addressHash } from '../_shared/mail.ts';
import { mailDayStart } from '../_shared/mail-budget.js';
import { capApplies, cappedCount, DELIVERY_BAD, DELIVERY_OPEN, stoppedBy, storedDelivery } from './mail-delivery.js';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
export type MailStop = 'bounced' | 'capped';

/** قراءة من المزوّد (Resend). مفتاح للإرسال وحده يردّ 401 أو 403 */
export async function resend(path: string) {
  if (!CONFIG.resendKey) return { ok: false, status: 0, body: null as any, headers: {} as Record<string, string> };
  try {
    const r = await fetch(`https://api.resend.com${path}`, { headers: { Authorization: `Bearer ${CONFIG.resendKey}` }, signal: AbortSignal.timeout(6000) });
    const headers: Record<string, string> = {};
    r.headers.forEach((v, k) => { if (/quota|ratelimit/i.test(k)) headers[k.toLowerCase()] = v; });
    return { ok: r.ok, status: r.status, body: await r.json().catch(() => null), headers };
  } catch (e) { console.error('resend read:', e); return { ok: false, status: 0, body: null as any, headers: {} }; }
}

// ── 1. قبل الإرسال: هل يُوقف بريد هذا العنوان؟ ──
const COLS = 'id, created_at, to_hash, delivery, delivery_cleared_at';
export async function isBounced(to: string): Promise<boolean> {
  const { data, error } = await db.from('mail_events').select(COLS).eq('to_hash', await addressHash(to)).in('delivery', ['delivered', ...DELIVERY_BAD]).order('created_at', { ascending: false }).limit(1);
  return !error && !!stoppedBy((data || []) as Row[]);
}
async function overDay(to: string): Promise<boolean> {
  const { appSettings } = await import('./settings.ts');
  const max = Number((await appSettings() as any).participant_alerts?.day_max);
  if (!(max > 0)) return false;
  const [sent, waiting] = await Promise.all([
    db.from('mail_events').select('mail_type').eq('to_hash', await addressHash(to)).eq('status', 'sent').in('kind', ['notify', 'bulk']).gte('created_at', mailDayStart()).limit(50),
    db.from('mail_queue').select('expires_at, mail_type').eq('to_email', to).is('sent_at', null).is('gave_up_at', null).limit(50),
  ]);
  return !sent.error && cappedCount((sent.data || []) as Row[], waiting.error ? [] : (waiting.data || []) as Row[]) >= max;
}
/** يستدعيها notify (core.ts) لبريد غير ضروري له إشعار في المنصة وحده. cap: false للخبير، فعمله لا سقف له */
export async function mailStop(to: string, m: { mailType?: string | null; expiresAt?: string | null; attachments?: unknown[] }, cap = true): Promise<MailStop | null> {
  try {
    if (await isBounced(to)) return 'bounced';
    return cap && capApplies(m) && await overDay(to) ? 'capped' : null;
  } catch (e) { console.error('mail stop:', (e as Error)?.message || e); return null; }
}

// ── 2. المهمة الساعية: حالة ما خرج في آخر ثلاثة أيام ولم تُحسم، الأقدم قراءةً أولًا ──
export const SWEEP_LIMIT = 30;
const SWEEP_MS = 15_000, GAP_MS = 350, WINDOW_MS = 3 * 864e5, SETTLE_MS = 5 * 60_000;
export async function deliverySweep({ limit = SWEEP_LIMIT, gap = GAP_MS } = {}) {
  if (!CONFIG.resendKey) return { checked: 0 };
  const now = Date.now();
  const { data, error } = await db.from('mail_events').select('id, resend_id, delivery').eq('status', 'sent').not('resend_id', 'is', null)
    .gte('created_at', new Date(now - WINDOW_MS).toISOString()).lte('created_at', new Date(now - SETTLE_MS).toISOString())
    .or(`delivery.is.null,delivery.in.(${DELIVERY_OPEN.join(',')})`).order('delivery_at', { ascending: true, nullsFirst: true }).order('created_at').limit(limit);
  if (error) return { checked: 0, deferred: true };   // قبل الترحيل
  let checked = 0, bounced = 0;
  for (const e of (data || []) as Row[]) {
    if (Date.now() - now > SWEEP_MS) break;
    const r = await resend(`/emails/${encodeURIComponent(e.resend_id)}`);
    if (r.status === 401 || r.status === 403) return { checked, bounced, unreadable: true };
    if (!r.ok && r.status !== 404) break;   // حد الطلبات أو انقطاع: تُستأنف في الساعة التالية
    const delivery = r.ok ? storedDelivery(r.body?.last_event) : 'unknown';
    must(await db.from('mail_events').update({ ...(delivery ? { delivery } : {}), delivery_at: new Date().toISOString() }).eq('id', e.id).select('id'));
    checked++;
    if (delivery && DELIVERY_BAD.includes(delivery)) bounced++;
    if (gap) await new Promise((ok) => setTimeout(ok, gap));
  }
  return { checked, bounced };
}

// ── 3. القائمة في مركز البريد، و«أعد المحاولة» ──
/** العناوين الموقوفة الآن: آخر ارتداد لكل بصمة. null: قبل الترحيل */
async function stopped(): Promise<Row[] | null> {
  const bad = await db.from('mail_events').select(`${COLS}, subject, to_domain`).in('delivery', [...DELIVERY_BAD]).is('delivery_cleared_at', null).order('created_at', { ascending: false }).limit(500);
  if (bad.error) return null;
  const hashes = [...new Set(((bad.data || []) as Row[]).map((e) => e.to_hash).filter(Boolean))];
  if (!hashes.length) return [];
  const good = must(await db.from('mail_events').select(COLS).in('to_hash', hashes).eq('delivery', 'delivered').order('created_at', { ascending: false }).limit(1000)) as Row[];
  return hashes.map((h) => stoppedBy([...(bad.data as Row[]), ...good].filter((e) => e.to_hash === h))).filter(Boolean) as Row[];
}
export async function stoppedHashes(): Promise<Set<string>> {
  return new Set(((await stopped()) || []).map((e) => e.to_hash));
}
/** names: false للمراقب، فلا يرى اسمًا ولا عنوانًا */
export async function bouncedView(names: boolean) {
  const rows = await stopped();
  if (!rows) return { ready: false, items: [] };
  const who = new Map<string, Row>();
  if (rows.length && names) {
    // العنوان لا يُستخرج من بصمته: تُحسب بصمات الحسابات القائمة وتُطابق
    const [people, experts] = await Promise.all([
      // counting-exempt: صاحب العنوان المرتد بالاسم، لا قائمة ولا عدّ
      all((f, t) => db.from('participants').select('id, full_name, email').order('id').range(f, t)),
      // journey-guard: صاحب العنوان المرتد، هوية لا ترشيح
      all((f, t) => db.from('experts').select('id, full_name, email').order('id').range(f, t)),
    ]) as Row[][];
    const want = new Set(rows.map((r) => r.to_hash));
    for (const [list, kind] of [[experts, 'expert'], [people, 'participant']] as [Row[], string][]) {
      for (const p of list) if (p.email) { const h = await addressHash(p.email); if (want.has(h)) who.set(h, { kind, id: p.id, name: p.full_name || 'بلا اسم', email: p.email }); }
    }
  }
  return { ready: true, items: rows.map((e) => ({ id: e.id, at: e.created_at, delivery: e.delivery, subject: names ? e.subject || null : null, to_domain: e.to_domain, who: who.get(e.to_hash) || null })) };
}
export async function retryBounced(a: Admin, b: Row) {
  requireWrite(a);
  const id = Number(b.id);
  if (!Number.isInteger(id)) throw new Fail('اختر عنوانًا من القائمة');
  const row = must(await db.from('mail_events').select('id, to_hash').eq('id', id).maybeSingle()) as Row | null;
  if (!row?.to_hash) throw new Fail('لم يعد هذا العنوان في القائمة', 404, 'not_found');
  await audit('admin', a.email, 'mail.bounce-retry', 'mail_events', String(id));
  must(await db.from('mail_events').update({ delivery_cleared_at: new Date().toISOString() }).eq('to_hash', row.to_hash).in('delivery', [...DELIVERY_BAD]).is('delivery_cleared_at', null).select('id'));
  return { success: true };
}

// ── 4. حالة تسليم التنبيه في سجله: رسالته في mail_events بنوعها ومرجع صاحبها وعنوانها، الأولى بعد وقت الإرسال ──
export async function broadcastDelivery(items: Row[]) {
  const none = (_x: Row, _pid: string): string | null => null;
  const mailed = items.filter((x) => x.channel !== 'platform');
  if (!mailed.length) return none;
  const from = mailed.map((x) => String(x.created_at)).sort()[0];
  try {
    const rows = await all((f, t) => db.from('mail_events').select('id, ref, subject, created_at, delivery').eq('mail_type', 'broadcast').eq('status', 'sent').gte('created_at', from).order('created_at').order('id').range(f, t)) as Row[];
    const of = new Map<string, Row[]>();
    for (const r of rows) { const k = `${r.ref}|${r.subject}`; of.set(k, [...(of.get(k) || []), r]); }
    return (x: Row, pid: string) => (of.get(`participant:${pid}|${x.title}`) || []).find((r) => Date.parse(r.created_at) >= Date.parse(x.created_at))?.delivery ?? null;
  } catch { return none; }   // قبل الترحيل
}
