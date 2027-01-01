// ════════════════════════════════════════════════════════════════
// «موعد متابعة» على مشارك بعينه (اعتماد المالك 2026-12-31): الجدول participant_followups
// ════════════════════════════════════════════════════════════════
// يظهر في رئيسية كاتبه يوم موعده، ويراه بقية الإدارة في ملف المشارك باسم كاتبه. لا يصل المشارك ولا الخبير ولا الجهة، ولا يرسل بريدًا.
// كاتبه وحده يعدّله ويؤجله وينجزه. الإنجاز يحذف الصف، والسجل يحفظ الواقعة بلا نصها، ولا يعود النص في رد أي كتابة
// (الرد يُحفظ يومًا لمنع التكرار). قبل الترحيل: ready=false فلا يظهر شيء.
import { audit, db, Fail, must, publicDb } from './core.ts';
import { requireWrite, writerRole } from './admin.ts';
import type { Admin } from './admin.ts';
import { listed } from './counting.ts';
import { cleanBody, cleanDay } from './followups.js';
import { riyadhDay } from './labels.js';
import { missingTable } from './missing-column.ts';
import { staffPeople } from './staff-people.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const who = (a: Admin) => String(a.email || '').trim().toLowerCase();
const LIMIT = 200;
const notReady = () => new Fail('مواعيد المتابعة غير متاحة بعد، تُتاح بعد تطبيق ترحيلها', 503, 'not_ready');
const ok = (r: any) => { if (missingTable(r.error)) throw notReady(); return must(r); };

// من بين هؤلاء من ما زال يكتب في اللوحة. تعذّر القراءة: null، فلا يُعدّ أحد غائبًا بلا دليل
async function writersOf(emails: string[]): Promise<Set<string> | null> {
  if (!emails.length) return new Set();
  const { data, error } = await publicDb.from('admin_users').select('email, role_id, is_active').in('email', emails).then((r: any) => r, () => ({ data: null, error: true }));
  return error || !data ? null : new Set((data as any[]).filter((x) => x.is_active !== false && writerRole({ role: x.role_id } as Admin)).map((x) => String(x.email).toLowerCase()));
}

// سقف ما يُقرأ لعلامات القوائم: الأقدم موعدًا أولًا، فلا يسقط متأخر
const MARKS = 1000;
/** من يتابع من، للقوائم («المتوقفون» وجدول الدفعة): { معرّف المشارك: [{ mine, by, due_on }] } بلا نص الموعد، فالنص في الملف وحده.
 *  وموعد من لم يعد يكتب في اللوحة لا يُعد متابعة قائمة */
async function marks(a: Admin) {
  const r: any = await db.from('participant_followups').select('participant_id, author, due_on').order('due_on').limit(MARKS);
  if (missingTable(r.error)) return { success: true, ready: false, people: {} };
  const rows = must(r) as any[];
  const others = [...new Set(rows.map((x) => String(x.author)).filter((e) => e !== who(a)))];
  const [names, writers] = await Promise.all([staffPeople(others), writersOf(others)]);
  const people: Record<string, { mine: boolean; by?: string | null; due_on: string }[]> = {};
  for (const x of rows) {
    const mine = x.author === who(a);
    if (mine ? !writerRole(a) : writers && !writers.has(x.author)) continue;
    (people[x.participant_id] ||= []).push(mine ? { mine, due_on: x.due_on } : { mine, by: names.get(x.author)?.name || null, due_on: x.due_on });
  }
  return { success: true, ready: true, people };
}

/** admin.followups: مواعيد صاحب الجلسة لرئيسيته، أو مواعيد مشارك واحد بأسماء كاتبيها (participant_id)، أو من يتابع من للقوائم (marks) */
export async function list(a: Admin, b: Body = {}) {
  if (b.marks === true) return marks(a);
  const pid = b.participant_id ? String(b.participant_id) : null;
  if (pid && !isUuid(pid)) throw new Fail('بيانات ناقصة');
  // can_act: الدور يكتب، ولو كانت جلسته الآن للاطلاع: زره يسأل عن الهوية ثم ينفذ
  const base = { success: true, ready: true, can_act: writerRole(a) };
  const q = db.from('participant_followups');
  const r: any = pid
    ? await q.select('id, author, body, due_on').eq('participant_id', pid).order('due_on').limit(LIMIT)
    : await listed(q.select('id, participant_id, body, due_on, participants!inner(full_name, is_demo)'), 'participants').eq('author', who(a)).order('due_on').limit(LIMIT);
  if (missingTable(r.error)) return { ...base, ready: false, items: [] };
  const rows = must(r) as any[];
  if (!pid) return { ...base, items: rows.map((x) => ({ id: x.id, participant_id: x.participant_id, name: x.participants?.full_name || null, body: x.body, due_on: x.due_on })) };
  const others = [...new Set(rows.map((x) => String(x.author)).filter((e) => e !== who(a)))];
  const [people, writers] = await Promise.all([staffPeople(others), writersOf(others)]);
  return { ...base, items: rows.map((x) => (x.author === who(a) ? { id: x.id, body: x.body, due_on: x.due_on, mine: true } : { id: x.id, body: x.body, due_on: x.due_on, mine: false, by: people.get(x.author)?.name || null, ...(writers && !writers.has(x.author) ? { orphan: true } : {}) })) };
}

async function own(a: Admin, id: string, closing = false) {
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  const row = ok(await db.from('participant_followups').select('id, participant_id, author').eq('id', id).maybeSingle()) as any;
  // كاتب فقد صلاحية الكتابة أو أُزيل حسابه لا يستطيع إنجازه: يغلقه أي مدير، ولا يعدّله أحد
  if (row && row.author !== who(a) && !(closing && (await writersOf([row.author]))?.has(row.author) === false)) throw new Fail('هذا الموعد لغيرك، ولا يغيّره إلا كاتبه', 403, 'not_author');
  return row;
}

/** admin.followup-save: موعد جديد { participant_id, body, due_on }، أو تعديل وتأجيل { id, due_on, body? }. undo: إعادة ما أُنجز بالخطأ */
export async function save(a: Admin, b: Body) {
  requireWrite(a);
  const today = riyadhDay();
  const day: any = cleanDay(b.due_on, today, { undo: b.undo === true });
  if (day.error) throw new Fail(day.error);
  const text: any = b.id && b.body == null ? {} : cleanBody(b.body);
  if (text.error) throw new Fail(text.error);
  if (b.id) {
    const row = await own(a, String(b.id));
    if (!row) throw new Fail('لم يعد هذا الموعد قائمًا', 404, 'gone');
    ok(await db.from('participant_followups').update({ ...text, ...day }).eq('id', row.id).eq('author', who(a)));
    return { success: true, id: row.id };
  }
  const pid = String(b.participant_id || '');
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const p = must(await listed(db.from('participants').select('id')).eq('id', pid).maybeSingle()) as any;
  if (!p) throw new Fail('المشارك غير موجود', 404);
  // موعد واحد قائم لكل كاتب على المشارك: الثاني تعديل للأول، فلا يضيع ما كتبه قبله بلا علمه
  const had = ok(await db.from('participant_followups').select('id').eq('participant_id', pid).eq('author', who(a)).limit(1)) as any[];
  if (had?.length) throw new Fail('لك موعد قائم مع هذا المشارك، عدّله من ملفه', 409, 'exists');
  const saved = ok(await db.from('participant_followups').insert({ participant_id: pid, author: who(a), ...text, ...day }).select('id').single()) as any;
  await audit('admin', a.email, 'participant.followup-set', 'participants', pid, null, { id: saved.id });
  return { success: true, id: saved.id };
}

/** admin.followup-done: يُحذف الصف. ما أُنجز من قبل نجاح لا خطأ، فإعادة الطلب آمنة */
export async function done(a: Admin, b: Body) {
  requireWrite(a);
  const row = await own(a, String(b.id || ''), true);
  if (!row) return { success: true };
  const gone = ok(await db.from('participant_followups').delete().eq('id', row.id).eq('author', row.author).select('id')) as any[];
  if (gone?.length) await audit('admin', a.email, 'participant.followup-done', 'participants', row.participant_id, null, { id: row.id });
  return { success: true };
}

/** دمج حسابين متشابهين (duplicates.ts): الموعد يتبع الحساب الباقي. الدمج الآخر (merge_participants) ينقله بمفتاحه الأجنبي */
export async function followMerged(from: string, to: string) {
  const r: any = await db.from('participant_followups').update({ participant_id: to }).eq('participant_id', from);
  if (r.error && !missingTable(r.error)) must(r);
}
