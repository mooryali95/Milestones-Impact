// ════════════════════════════════════════════════════════════════
// رابط التقويم للإدارة وللمشارك: الرابط وتبديله وإيقافه، والرد على التقويم المشترك به
// ════════════════════════════════════════════════════════════════
// تقويم Google وApple وOutlook لا يرسل ترويسة ولا جلسة، فالرابط نفسه هو المفتاح: توقيع HMAC بسر المنصة على معرّف صاحبه ورقم
// نسخة. لا يُخزَّن الرابط، والمخزَّن رقم النسخة وحده (OWNER.table)؛ وزيادته تُبطل كل رابط قبلها فورًا.
// يخدمه leaders-hooks لأنها المنشورة بلا تحقق JWT. وحساب أُوقف أو صار للعرض فقط، ورابط أُوقف أو بُدّل: 404 بلا تمييز بينها.
// تعذّر أي قراءة 503 لا ملف ناقص: التقويم يُبقي ما عنده عند الخطأ، ويحذف ما غاب من ملف ناجح.
import { canWrite, writerRole, needsSecondFactor, requireWrite, type Admin } from './admin.ts';
import { all, audit, CONFIG, db, Fail, must, publicDb } from './core.ts';
import { FEED_PAST_DAYS, feedEvents, feedText, myEvents, subscribeLinks } from './calendar-feed.js';
import { riyadhDay } from './labels.js';
import { cohortDefinition, inProgram } from './logic.js';
import { defOf } from './programs.ts';
import { freshSettings } from './settings.ts';
import { stageWindows } from './stage-windows.js';
import { EMPTY, myWorld } from './calendar-mine.ts';

type Body = Record<string, any>;
type Link = { version: number; active: boolean; last_read_at: string | null };
// صاحب الرابط: جدوله ومفتاحه فيه، وبادئة توقيعه وعنوانه، فلا يفتح رمز أحدهما تقويم الآخر
type Kind = 'admin' | 'participant';
const OWNER: Record<Kind, { table: string; col: string; prefix: string }> = {
  admin: { table: 'admin_calendar_links', col: 'admin_id', prefix: '' },
  participant: { table: 'participant_calendar_links', col: 'participant_id', prefix: 'p.' },
};
const NOT_READY = 'رابط التقويم غير مفعّل بعد في قاعدة البيانات';
const enc = new TextEncoder();
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const key = () => crypto.subtle.importKey('raw', enc.encode(`calendar:${CONFIG.pepper}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const signed = (kind: Kind, id: string, version: number) => enc.encode(`${kind}:${id}:${version}`);

export async function calendarToken(id: string, version: number, kind: Kind = 'admin') {
  return `${OWNER[kind].prefix}${id}.${version}.${b64url(await crypto.subtle.sign('HMAC', await key(), signed(kind, id, version)))}`;
}
async function readToken(token: string): Promise<{ kind: Kind; id: string; version: number } | null> {
  const kind: Kind = token.startsWith(OWNER.participant.prefix) ? 'participant' : 'admin';
  const m = token.slice(OWNER[kind].prefix.length).match(/^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(\d{1,9})\.([\w-]{43})$/);
  if (!m) return null;
  const sig = Uint8Array.from(atob(m[3].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return await crypto.subtle.verify('HMAC', await key(), sig, signed(kind, m[1], Number(m[2]))) ? { kind, id: m[1], version: Number(m[2]) } : null;
}

const missing = (e: any) => ['42P01', 'PGRST205'].includes(String(e?.code || ''));
/** صف صاحبه، أو null بلا رابط. قبل الترحيل undefined */
async function linkOf(id: string, kind: Kind = 'admin'): Promise<Link | null | undefined> {
  const { data, error } = await db.from(OWNER[kind].table).select('version, active, last_read_at').eq(OWNER[kind].col, id).maybeSingle();
  if (error && missing(error)) return undefined;
  if (error) throw new Fail('تعذّر قراءة رابط التقويم، حاول بعد قليل', 503, 'db_error');
  return data as Link | null;
}

const urlOf = async (kind: Kind, id: string, link: Link) => `${CONFIG.url}/functions/v1/leaders-hooks/calendar/${await calendarToken(id, link.version, kind)}.ics`;
// الرابط مفتاح دائم، فلا يخرج إلا لمن يملك الكتابة بعاملها الثاني: جلسة رمز البريد ترى الحالة وحدها
async function view(a: Admin, link: Link | null | undefined) {
  // الدور لا حال الجلسة: جلسة الاطلاع لمن يكتب تطلب التأكيد، ولا تقول له إن دوره للعرض
  const can_write = writerRole(a);
  if (link === undefined) return { success: true, ready: false, active: false, can_write };
  const active = !!link?.active;
  const open = canWrite(a) && !needsSecondFactor(a);
  const url = active && open && link ? await urlOf('admin', String(a.id), link) : null;
  return { success: true, ready: true, active, can_write, last_read_at: active ? link?.last_read_at ?? null : null, url, links: url ? subscribeLinks(url) : null };
}
export const state = async (a: Admin) => view(a, await linkOf(String(a.id)));

const ACTION: Record<string, string> = { on: 'admin.calendar-on', rotate: 'admin.calendar-rotate', off: 'admin.calendar-off' };
/** op: on ينشئ الرابط أو يعيد تشغيله، وrotate يبدّله، وoff يوقفه. كلها ترفع النسخة عند إبطال رابط، فلا يعود رابط أُوقف */
export async function change(a: Admin, b: Body) {
  const op = String(b.op || '');
  if (!Object.hasOwn(ACTION, op)) throw new Fail('إجراء غير معروف');
  // الإيقاف يقلّل الوصول ولا يزيده، فلا يُطلب له دور ولا عامل ثانٍ: لا يبقى رابط لا يستطيع صاحبه إيقافه
  if (op !== 'off') requireWrite(a);
  const id = String(a.id), prev = await linkOf(id);
  if (prev === undefined) throw new Fail(NOT_READY, 409, 'not_migrated');
  if (settled(op, prev)) return view(a, prev);
  await audit('admin', a.email, ACTION[op], 'admin_users', id, null, null);
  return view(a, await save('admin', id, op, prev));
}
const settled = (op: string, prev: Link | null) => (op === 'on' && !!prev?.active) || (op === 'off' && !prev?.active);
async function save(kind: Kind, id: string, op: string, prev: Link | null): Promise<Link> {
  const next: Link = { version: (prev?.version ?? 0) + 1, active: op !== 'off', last_read_at: null };
  must(await db.from(OWNER[kind].table).upsert({ [OWNER[kind].col]: id, ...next, updated_at: new Date().toISOString() }, { onConflict: OWNER[kind].col }));
  return next;
}

// ── تقويم المشارك ──
const MINE: Record<string, string> = { on: 'participant.calendar-on', rotate: 'participant.calendar-rotate', off: 'participant.calendar-off' };
async function myView(p: any, link: Link | null | undefined) {
  if (link === undefined || p.is_demo) return { success: true, ready: false, active: false };
  const url = link?.active ? await urlOf('participant', String(p.id), link) : null;
  return { success: true, ready: true, active: !!url, can_open: inProgram(p.status), last_read_at: url ? link!.last_read_at ?? null : null, url, links: url ? subscribeLinks(url) : null };
}
export const myState = async (p: any) => myView(p, p.is_demo ? undefined : await linkOf(String(p.id), 'participant'));
export async function myChange(p: any, b: Body) {
  const op = String(b.op || ''), id = String(p.id);
  if (!Object.hasOwn(MINE, op)) throw new Fail('إجراء غير معروف');
  if (op !== 'off' && !inProgram(p.status)) throw new Fail('أنت خارج البرنامج الآن، فلا مواعيد لتقويمك', 403, 'out_of_program');
  const prev = await linkOf(id, 'participant');
  if (prev === undefined) throw new Fail(NOT_READY, 409, 'not_migrated');
  if (settled(op, prev)) return myView(p, prev);
  await audit('participant', id, MINE[op], 'participants', id, null, null);
  return myView(p, await save('participant', id, op, prev));
}

// ── الملف ──
// نسخة البرنامج المثبتة تُقرأ هنا بـmust: defOf يردها فارغة عند تعذّر القراءة، فتغيب السبرنتات من ملف ناجح
const definition = async (c: any) => (c.program_version_id
  ? (must(await db.from('program_versions').select('data').eq('id', c.program_version_id).single()) as any).data || {}
  : await defOf(null, c.program_id));
async function world(today: string) {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - (FEED_PAST_DAYS + 1) * 864e5).toISOString();
  const [cohorts, sessions, groups, settings] = await Promise.all([
    all((f, t) => db.from('cohorts').select('*').order('id').range(f, t)),
    // optional-exempt: تقويم الإدارة يعرض كل جلسة مؤرخة، إلزامية كانت أو اختيارية، ولا يعدّ حضورًا
    all((f, t) => db.from('workshop_sessions').select('id, requirement_id, cohort_id, title_ar, location_ar, starts_at, ends_at, active, mode').gte('starts_at', since).order('id').range(f, t)),
    all((f, t) => db.from('coaching_groups').select('id, requirement_id, cohort_id, title_ar, location_ar, starts_at, ends_at, status, mode').gte('starts_at', since).order('id').range(f, t)),
    freshSettings(),
  ]);
  // المغلقة تبقى ما دامت نهايتها ضمن المدة، كجلساتها
  const dated = cohorts.filter((c) => !c.is_default && c.starts_on && !(c.ends_on && c.ends_on < since.slice(0, 10)));
  const defs = new Map<string, Promise<any>>();
  const defFor = (c: any) => { const k = `${c.program_version_id}|${c.program_id}`; if (!defs.has(k)) defs.set(k, definition(c)); return defs.get(k)!; };
  return {
    today, sessions, groups, blackout: settings.blackout.ranges as any[],
    names: Object.fromEntries(cohorts.map((c) => [c.id, c.name])),
    cohorts: await Promise.all(dated.map(async (c) => {
      const def = cohortDefinition({ live: await defFor(c), version: null, cohort: null });
      const stages = [...(def.stages || [])].sort((x: any, y: any) => (x.sort ?? 0) - (y.sort ?? 0));
      return { id: c.id, name: c.name, starts_on: c.starts_on, ends_on: c.ends_on, stages, requirements: def.requirements || [], windows: stageWindows(stages, c) as Record<string, { from?: string; to?: string }>, cohort: c };
    })),
  };
}

const HEADERS = { 'Cache-Control': 'private, no-cache', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const plain = (status: number, text: string) => new Response(text, { status, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...(status === 503 ? { 'Retry-After': '600' } : {}) } });
const READ_NOTE_MS = 10 * 6e4;

/** GET ‎/calendar/<token>.ics‎، أو null لغير مسار التقويم */
export async function calendarFeed(req: Request): Promise<Response | null> {
  const path = new URL(req.url).pathname;
  if (!/\/calendar\//.test(path) || !['GET', 'HEAD'].includes(req.method)) return null;
  try {
    // التوقيع قبل أي قراءة من القاعدة، فلا يكلفها الرابط المخمَّن شيئًا
    const t = await readToken(path.split('/calendar/')[1].replace(/\.ics$/, ''));
    if (!t) return plain(404, 'not found');
    const link = await linkOf(t.id, t.kind);
    // دمج حسابين ينقل صف الرابط إلى الباقي: رابط المدموج يُرد ملفًا فارغًا فتزول مواعيده القديمة، لا 404 يُبقيها
    const gone = !link && t.kind === 'participant' && !!(must(await db.from('participants').select('merged_into').eq('id', t.id).maybeSingle()) as any)?.merged_into;
    if (!gone && (!link?.active || link.version !== t.version)) return plain(404, 'not found');
    const now = Date.now(), today = riyadhDay(new Date(now));
    let events;
    if (gone) events = myEvents({ ...EMPTY, today });
    else if (t.kind === 'participant') {
      const mine = await myWorld(t.id, today);
      if (!mine) return plain(404, 'not found');
      events = myEvents(mine);
    } else {
      const who = await publicDb.from('admin_users').select('is_active, role_id').eq('id', t.id).limit(1);
      if (who.error) throw who.error;
      const u = who.data?.[0] as any;
      if (u?.is_active !== true || !canWrite({ role: u.role_id } as Admin)) return plain(404, 'not found');
      events = feedEvents(await world(today));
    }
    // البصمة بلا لحظة الإصدار: محتوى لم يتغير يُرد عليه 304
    const etag = `"${b64url(await crypto.subtle.digest('SHA-256', enc.encode(feedText(events, 0)))).slice(0, 27)}"`;
    if (link && (!link.last_read_at || now - Date.parse(link.last_read_at) > READ_NOTE_MS)) {
      const { error } = await db.from(OWNER[t.kind].table).update({ last_read_at: new Date(now).toISOString() }).eq(OWNER[t.kind].col, t.id).eq('version', t.version);
      if (error) console.error('calendar read note', error.message);
    }
    const headers = { ...HEADERS, ETag: etag };
    if ((req.headers.get('if-none-match') || '').split(',').some((x) => x.trim().replace(/^W\//, '') === etag)) return new Response(null, { status: 304, headers });
    return new Response(req.method === 'HEAD' ? null : feedText(events, now), {
      status: 200, headers: { ...headers, 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="milestone-impact.ics"' },
    });
  } catch (e) {
    // الرابط مفتاح، فلا يُكتب في السجل
    console.error('calendar feed', (e as any)?.message || e);
    return plain(503, 'temporarily unavailable');
  }
}
