// ════════════════════════════════════════════════════════════════
// «أرسل تنبيهًا» من الإدارة إلى شخص أو دفعة أو مجموعة أو جهة (تصور التنبيهات، المرحلة ب، 2026-12-24)
// ════════════════════════════════════════════════════════════════
// المستلمون يُحسبون هنا من الجمهور، في المعاينة وفي الإرسال بالدالة نفسها. والإرسال بـsendMail كغيره: حصة البريد وطابوره،
// وما كتمه صاحبه، وعنوان المرسل الواحد. يُكتب السجل قبل أول رسالة، ونتيجة كل مستلم بعد رسالته، فما انقطع يُكمل من حيث وقف.
import { all, allFor, audit, broadcastMail, CONFIG, db, Fail, mailLater, must, sendMail } from './core.ts';
import { type Admin, requireWrite } from './admin.ts';
import { listed } from './counting.ts';
import { cohortMemberIds } from './programs.ts';
import { missingTable } from './missing-column.ts';
import { deliveryAr, mailBudget } from './mail-center.js';
import { addressHash, mailCounts } from '../_shared/mail.ts';
import { broadcastDelivery, stoppedHashes } from './mail-delivery.ts';
import { BROADCAST_AUDIENCE, BROADCAST_MAX, BROADCAST_SKIP, BROADCAST_TARGET, cleanAudience, cleanMessageDraft, skipReason, tallyResults } from './broadcast.js';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
type Audience = { kind: string; id: string | null; ids: string[]; unread_of?: string };
type Draft = { title: string; body: string; channel: 'both' | 'platform' | 'email'; target: string | null };
const LOG_LIMIT = 50;
const STALE_MS = 15 * 60_000;   // أطول من عمر الدالة: ما بقي بعدها انقطع ولا يُرسله أحد الآن
const isUuid = (v: unknown) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(String(v || ''));
const notReady = () => new Fail('سجل التنبيهات ينتظر تطبيق ترحيله، فلم يُرسل شيء', 503, 'not_ready');

// deno-lint-ignore no-explicit-any
function parsed<T>(r: any): T {
  if (r.error) throw new Fail(r.error);
  return r as T;
}

/** ما يُختار منه: الدفعات ومجموعاتها والجهات والأشخاص بأسمائهم (بلا بريد ولا جوال) */
export async function options(_a: Admin, _b: Row = {}) {
  const [cohorts, groups, orgs, people] = await Promise.all([
    db.from('cohorts').select('id, name, status').order('created_at', { ascending: false }).then((r: Row) => must(r as any) as Row[]),
    db.from('cohort_groups').select('id, name, cohort_id').order('sort').then((r: Row) => must(r as any) as Row[]),
    db.from('organizations').select('id, name').order('name').then((r: Row) => must(r as any) as Row[]),
    all((f, t) => listed(db.from('participants').select('id, full_name, organization_name, status, merged_into, is_test')).order('id').range(f, t)),
  ]);
  return {
    success: true, cohorts, orgs,
    groups: groups.map((g) => ({ id: g.id, name: g.name, cohort: cohorts.find((c) => c.id === g.cohort_id)?.name || null })),
    people: (people as Row[]).filter((p) => !skipReason({ ...p, email: 'x' }, { kind: 'people', channel: 'both' }))
      .map((p) => ({ id: p.id, name: p.full_name || 'بلا اسم', org: p.organization_name || null, test: !!p.is_test }))
      .sort((x, y) => x.name.localeCompare(y.name, 'ar')),
  };
}

/**
 * من وصله كل تنبيه في مركز رسائله ومن قرأه منهم: من إشعاره نفسه (noteRef في deliverOne)، فلا يُجمع شيء جديد.
 * «قرأه» فتحُ الرسالة أو تعليم رسائله كلها مقروءة. ومن قرأ البريد ولم يدخل المنصة لا يُعرف
 */
const noteRef = (id: string) => `broadcast:${id}`;
async function readers(ids: string[]) {
  // resolved_at فارغ دائمًا لهذه الإشعارات (لا عنصر «ينتظرك»)، وبه تُقرأ من فهرس المرجع
  const rows = await allFor(ids.map(noteRef), () => db.from('participant_notifications').select('id, ref, participant_id, read_at').is('resolved_at', null).order('id'), 'ref') as Row[];
  const of = new Map<string, Map<string, boolean>>(ids.map((id) => [id, new Map()]));
  for (const r of rows) { const m = of.get(String(r.ref).slice(noteRef('').length)); if (m && r.participant_id) m.set(r.participant_id, !!r.read_at || !!m.get(r.participant_id)); }
  return of;
}

// النص نفسه أُرسل ثانية: من قرأ النسخة اللاحقة قرأه، فلا يُعدّ ممن لم يقرأ الأولى ولا يصله ثالثة
const againOf = (x: Row, rows: Row[]) => rows.filter((y) => y.id === x.id || (y.channel !== 'email' && y.title === x.title && y.body === x.body && Date.parse(y.created_at) > Date.parse(x.created_at)));
function readersOf(x: Row, rows: Row[], seen: Map<string, Map<string, boolean>>) {
  const own = seen.get(x.id) || new Map<string, boolean>(), copies = againOf(x, rows);
  return [...own.keys()].map((pid) => [pid, copies.some((y) => !!seen.get(y.id)?.get(pid))] as [string, boolean]);
}

/** من لم يقرأ تنبيهًا سابقًا، بحاله الآن */
async function unreadOf(id: string) {
  const row = must(await db.from('admin_broadcasts').select('id, title, body, channel, created_at, finished_at').eq('id', id).maybeSingle()) as Row | null;
  if (!row) throw new Fail('التنبيه السابق لم يعد في السجل', 404);
  if (row.channel === 'email') throw new Fail('خرج هذا التنبيه بالبريد وحده، فلا يُعرف من قرأه');
  if (!row.finished_at) throw new Fail('ما زال هذا التنبيه يُرسل، حاول بعد اكتماله', 409, 'busy');
  const same = must(await db.from('admin_broadcasts').select('id, title, body, channel, created_at').eq('title', row.title).gte('created_at', row.created_at).order('created_at', { ascending: false }).limit(LOG_LIMIT)) as Row[];
  const rows = againOf(row, [row, ...same.filter((y) => y.id !== row.id)]);
  const ids = readersOf(row, rows, await readers(rows.map((y) => y.id))).filter(([, read]) => !read).map(([pid]) => pid);
  return { ids, label: `من لم يقرأ «${row.title}»` };
}

async function audienceOf(a: Audience): Promise<{ ids: string[]; label: string | null }> {
  if (a.unread_of) return await unreadOf(a.unread_of);
  if (a.kind === 'people') return { ids: a.ids, label: null };   // الأسماء تُقرأ من المستلمين، ولا تُكتب في السجل
  if (a.kind === 'org') {
    const org = must(await db.from('organizations').select('id, name').eq('id', a.id).maybeSingle()) as Row | null;
    if (!org) throw new Fail('الجهة غير موجودة', 404);
    const rows = await all((f, t) => listed(db.from('participants').select('id')).eq('organization_id', a.id).order('id').range(f, t));
    return { ids: rows.map((r: Row) => r.id), label: org.name };
  }
  const group = a.kind === 'group' ? must(await db.from('cohort_groups').select('id, name, cohort_id').eq('id', a.id).maybeSingle()) as Row | null : null;
  if (a.kind === 'group' && !group) throw new Fail('المجموعة غير موجودة', 404);
  const c = await cohortMemberIds(String(group ? group.cohort_id : a.id));
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const ids = [...c.ids, ...c.tests.map((x) => x.id)];
  if (!group) return { ids, label: c.cohort.name };
  // عضوية المجموعة تبقى بعد نقل صاحبها إلى دفعة أخرى: يُرسل لمن هو في الدفعة الآن وحده
  const inCohort = new Set(ids);
  const links = await all((f, t) => db.from('cohort_group_members').select('participant_id').eq('group_id', group.id).order('participant_id').range(f, t));
  return { ids: links.map((r: Row) => r.participant_id).filter((id: string) => inCohort.has(id)), label: `${group.name}، ${c.cohort.name}` };
}

/** المستلمون الآن ومن استُثني ولماذا. تعذّر قراءة التفضيلات يوقف: لا يُراسَل من لا يُعرف أنه أوقف البريد */
async function resolve(a: Audience, channel: string) {
  const { ids, label } = await audienceOf(a);
  const [rows, prefs] = await Promise.all([
    allFor(ids, () => listed(db.from('participants').select('id, full_name, email, status, is_test, merged_into')).order('id'), 'id'),
    allFor(ids, () => db.from('participant_mail_prefs').select('participant_id, muted').order('participant_id')),
  ]);
  const muted = new Set((prefs as Row[]).filter((p) => (p.muted || []).includes('journey')).map((p) => p.participant_id));
  const to: Row[] = [], skipped: { name: string; why: string }[] = [];
  for (const p of rows as Row[]) {
    const why = skipReason(p, { kind: a.kind, channel, muted: muted.has(p.id) });
    if (why) skipped.push({ name: p.full_name || 'بلا اسم', why: (BROADCAST_SKIP as Record<string, string>)[why] });
    else to.push(p);
  }
  if (to.length > BROADCAST_MAX) throw new Fail(`المستلمون ${to.length}، والحد ${BROADCAST_MAX} في الإرسال الواحد. أرسل لكل مجموعة وحدها.`, 400, 'too_many');
  // من ارتدّ بريده يصله في المنصة وحدها. تعذّر قراءته لا يوقف: الإرسال نفسه يفحصه
  const stop = channel === 'platform' ? new Set<string>() : await stoppedHashes().catch(() => new Set<string>());
  let bounced = 0;
  if (stop.size) for (const p of to) if (!muted.has(p.id) && stop.has(await addressHash(p.email))) bounced++;
  return { to, skipped, label, bounced, muted: channel === 'both' ? to.filter((p) => muted.has(p.id)).length : 0 };
}

const mailFor = (name: string | null, d: Draft) => {
  const t = d.target ? (BROADCAST_TARGET as Record<string, { button: string; tab: string | null }>)[d.target] : null;
  return broadcastMail(name, d.title, d.body, t ? { label: t.button, href: t.tab ? `${CONFIG.appUrl}/?tab=${t.tab}` : CONFIG.appUrl } : null);
};

/** قبل الإرسال: العدد، ومن يُستثنى، والبريد كما سيصل أول مستلم، وما تتسع له حصة اليوم */
export async function preview(a: Admin, b: Row) {
  const aud = parsed<Audience>(cleanAudience(b.audience));
  // أسماء من لم يقرأ لمن يرسل إليهم وحده: السجل يعرض العدد لغيره
  if (aud.unread_of) requireWrite(a);
  const d = parsed<Draft>(cleanMessageDraft(b));
  const [r, counts] = await Promise.all([resolve(aud, d.channel), d.channel === 'platform' ? null : mailCounts(db)]);
  const mails = d.channel === 'platform' ? 0 : r.to.length - r.muted - r.bounced;
  const left = counts ? mailBudget(counts, CONFIG.mailDailyCap).nonCodeLeft : null;
  return {
    success: true, count: r.to.length, label: r.label, names: r.to.slice(0, 200).map((p) => p.full_name || 'بلا اسم'), skipped: r.skipped, muted: r.muted, bounced: r.bounced,
    mails, later: left == null ? 0 : Math.max(0, mails - left), html: r.to.length ? mailFor(r.to[0].full_name, d) : null,
  };
}

/** الإرسال: يُكتب السجل ومستلموه، ويعود الرد، ثم تخرج الرسائل. request_id من المسودة: نقرة ثانية لا ترسل مرتين */
export async function send(a: Admin, b: Row) {
  const aud = parsed<Audience>(cleanAudience(b.audience)), d = parsed<Draft>(cleanMessageDraft(b));
  if (!isUuid(b.request_id)) throw new Fail('أعد فتح الصفحة ثم أرسل');
  const old = await db.from('admin_broadcasts').select('id, recipients').eq('request_id', b.request_id).maybeSingle();
  if (missingTable(old.error)) throw notReady();
  const was = must(old) as Row | null;
  if (was) return { success: true, id: was.id, count: was.recipients, repeated: true };
  const r = await resolve(aud, d.channel);
  if (!r.to.length) throw new Fail('لا مستلم لهذا التنبيه');
  // ما وافق عليه المدير هو ما رآه في المعاينة: تغيّر العدد بعدها يعيده إليها
  if (Number(b.expect) !== r.to.length) throw new Fail(`تغيّر عدد المستلمين إلى ${r.to.length}. راجع المعاينة ثم أرسل.`, 409, 'changed');
  const ins = await db.from('admin_broadcasts').insert({
    request_id: b.request_id, sent_by: a.email, audience_kind: aud.kind, audience_label: r.label?.slice(0, 200) ?? null,
    channel: d.channel, title: d.title, body: d.body, target: d.target, recipients: r.to.length,
  }).select('id').single();
  if (ins.error?.code === '23505') throw new Fail('هذا التنبيه يُرسل الآن', 409, 'busy');
  const id = (must(ins) as Row).id as string;
  try {
    must(await db.from('admin_broadcast_recipients').insert(r.to.map((p) => ({ broadcast_id: id, participant_id: p.id }))));
    await audit('admin', a.email, 'broadcast.send', 'admin_broadcasts', id, null, { audience: aud.kind, channel: d.channel, recipients: r.to.length });
  } catch (e) {
    // لم تخرج رسالة بعد: السجل الناقص يُزال فلا تكمله المهمة الساعية، ويعيد المدير الإرسال
    await db.from('admin_broadcasts').delete().eq('id', id);
    throw e;
  }
  mailLater(deliver(id), 'broadcast');
  return { success: true, id, count: r.to.length };
}

async function deliver(id: string) {
  const row = must(await db.from('admin_broadcasts').select('*').eq('id', id).single()) as Row;
  const left = await all((f, t) => db.from('admin_broadcast_recipients').select('participant_id').eq('broadcast_id', id).is('result', null).order('participant_id').range(f, t));
  const people = await allFor(left.map((x: Row) => x.participant_id), () => listed(db.from('participants').select('id, full_name, email')).order('id'), 'id');
  const byId = new Map((people as Row[]).map((p) => [p.id, p]));
  for (const { participant_id: pid } of left as Row[]) {
    const result = await deliverOne(row, byId.get(pid) || null);
    const save = (v: string) => db.from('admin_broadcast_recipients').update({ result: v }).eq('broadcast_id', id).eq('participant_id', pid);
    let { error } = await save(result);
    // قبل ترحيل 20261224130000 لا يقبل القيد «capped»: وصله في المنصة وحدها، فيُكتب بها
    if (error?.code === '23514') ({ error } = await save('platform'));
    // نتيجة لا تُحفظ تعني أن المهمة الساعية سترسل ثانية: نقف عند أول تعذّر فلا يتكرر على أكثر من واحد
    if (error) throw new Error(`broadcast result: ${error.message}`);
  }
  must(await db.from('admin_broadcasts').update({ finished_at: new Date().toISOString() }).eq('id', id));
  return left.length;
}

async function deliverOne(row: Row, p: Row | null) {
  if (!p?.email) return 'failed';
  const platform = row.channel === 'platform';
  try {
    const r = await sendMail(p.email, row.title, mailFor(p.full_name, row as Draft), [], {
      kind: 'bulk', category: 'journey', ref: `participant:${p.id}`, noteRef: noteRef(row.id),
      topic: platform ? 'broadcast-platform' : 'broadcast', note: row.channel !== 'email',
    });
    return platform ? 'platform' : r === 'queued' ? 'queued' : r === 'muted' || r === 'bounced' || r === 'capped' ? r : 'sent';
  } catch (e) { console.error('broadcast mail:', (e as Error)?.message || e); return 'failed'; }
}

/** المهمة الساعية: ما انقطع إرساله يُكمل لمن لم يصله. قبل الترحيل لا شيء */
export async function resumeStale() {
  const { data, error } = await db.from('admin_broadcasts').select('id').is('finished_at', null).lt('created_at', new Date(Date.now() - STALE_MS).toISOString()).limit(3);
  if (missingTable(error)) return { resumed: 0 };
  if (error) throw new Error(error.message);
  let resumed = 0;
  for (const x of (data || []) as Row[]) resumed += await deliver(x.id);
  return { resumed };
}

/** السجل: من أرسل، ولمن، وبأي قناة، ونتيجة كل مستلم. id: تنبيه واحد بأسماء مستلميه */
export async function log(_a: Admin, b: Row) {
  if (b.id && !isUuid(b.id)) throw new Fail('معرّف التنبيه غير صالح');
  let q = db.from('admin_broadcasts').select('id, sent_by, audience_kind, audience_label, channel, title, body, target, recipients, created_at, finished_at').order('created_at', { ascending: false }).limit(LOG_LIMIT);
  if (b.id) q = q.eq('id', String(b.id));
  const got = await q;
  if (missingTable(got.error)) return { success: true, ready: false, items: [] };
  const items = must(got) as Row[];
  const rec = await allFor(items.map((x) => x.id), () => db.from('admin_broadcast_recipients').select('broadcast_id, participant_id, result').order('broadcast_id').order('participant_id'), 'broadcast_id') as Row[];
  const deliveryOf = await broadcastDelivery(items);
  // تعذّر قراءته لا يُسقط السجل: يغيب السطر، ولا يُقال «لم يقرأه أحد»
  const seen = await readers(items.filter((x) => x.channel !== 'email').map((x) => x.id)).catch((e) => { console.error('broadcast readers:', (e as Error)?.message || e); return new Map<string, Map<string, boolean>>(); });
  const of = new Map<string, Row[]>();
  for (const r of rec) of.set(r.broadcast_id, [...(of.get(r.broadcast_id) || []), r]);
  // الاسم لمن أُرسل إليه وحده، ولمستلمي التنبيه المفتوح. من حُذف حسابه لا يظهر
  const named = [...new Set(items.flatMap((x) => { const l = of.get(x.id) || []; return b.id || (x.audience_kind === 'people' && l.length === 1) ? l.map((r) => r.participant_id) : []; }))];
  // counting-exempt: أسماء مستلمين كُتبوا في سجل الإرسال، لا قائمة ولا عدّ
  const names = new Map((await allFor(named, () => db.from('participants').select('id, full_name').order('id'), 'id') as Row[]).map((p) => [p.id, p.full_name || 'بلا اسم']));
  return {
    success: true, ready: true,
    items: items.map((x) => {
      const l = of.get(x.id) || [];
      const who = x.audience_label || (l.length === 1 ? names.get(l[0].participant_id) : null) || `${x.recipients} ${BROADCAST_AUDIENCE.people}`;
      const states = l.map((r) => (r.result === 'sent' || r.result === 'queued' ? deliveryOf(x, r.participant_id) : null));
      const delivery: Record<string, number> = {};
      for (const s of states) if (s) delivery[s] = (delivery[s] || 0) + 1;
      const got = readersOf(x, items, seen).map(([, read]) => read);
      return { ...x, who, ...(got.length ? { reached: got.length, read: got.filter(Boolean).length } : {}), tally: tallyResults(l), delivery, ...(b.id ? { people: l.map((r, i) => ({ name: names.get(r.participant_id) || 'بلا اسم', result: r.result, delivery: states[i] ? deliveryAr(states[i]) : null })) } : {}) };
    }),
  };
}
