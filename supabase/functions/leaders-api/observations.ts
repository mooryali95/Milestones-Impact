// ════════════════════════════════════════════════════════════════
// ملاحظات المشارك: القراءة والكتابة والتبليغ (الجدول participant_observations)
// ════════════════════════════════════════════════════════════════
// record(): مدخل النظام الواحد لكل تنبيه آلي، بمفتاح القاعدة ومرجع الواقعة فلا تُكتب مرتين.
// adminAdd وadvisorAdd: الملاحظة اليدوية. المرئية للمشارك تظهر له بطاقة في الموقع ويصله بريد بالنص نفسه.
import { audit, db, Fail, must, observationMail, sendMail } from './core.ts';
import { requireWrite } from './admin.ts';
import type { Admin } from './admin.ts';
import { cleanObservation, OBS_KIND_AR } from './observations.js';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const COLS = 'id, kind, source, code, title, body, visible, author, created_at, acknowledged_at';
const missing = (e: any) => e && (e.code === '42P01' || e.code === 'PGRST205');
// edited_at (20261130190000): يُقرأ بـ'*' ثم يُنتقى، فغياب العمود قبل الترحيل لا يُسقط الملف ويعني «لم تُعدّل»
const PICK = [...COLS.split(', '), 'edited_at'];
const pick = (r: any) => Object.fromEntries(PICK.map((k) => [k, r?.[k] ?? null]));
const missingCol = (e: any) => e && (e.code === '42703' || e.code === 'PGRST204');

/** ملاحظات مشارك، الأحدث أولًا. الجدول قبل ترحيله يعيد قائمة فارغة */
export async function listFor(participantId: string, opts: { visibleOnly?: boolean } = {}) {
  let q = db.from('participant_observations').select('*').eq('participant_id', participantId).order('created_at', { ascending: false }).limit(200);
  if (opts.visibleOnly) q = q.eq('visible', true);
  const { data, error } = await q;
  if (error) { if (!missing(error)) console.error('observations:', error.message); return []; }
  return (data || []).map(pick);
}

// ما يراه المشارك في الموقع: المرئي الذي لم يطّلع عليه بعد
export async function noticesFor(participantId: string) {
  const { data, error } = await db.from('participant_observations').select('id, kind, title, body, created_at')
    .eq('participant_id', participantId).eq('visible', true).is('acknowledged_at', null).order('created_at', { ascending: false }).limit(5);
  return error ? [] : (data || []).map((o: any) => ({ ...o, kind_ar: (OBS_KIND_AR as Record<string, string>)[o.kind] || o.kind }));
}

// ما كتبه إنسان وعلّمه «يراها المشارك» موضوعه observation، وما سجّلته المنصة system-notice: لكل منهما قناته (participant-alerts.js)
async function notify(participantId: string, o: { kind: string; title: string | null; body: string; source?: string }) {
  const { data: p } = await db.from('participants').select('full_name, email, is_demo').eq('id', participantId).maybeSingle();
  if (!p?.email || p.is_demo) return;
  const heading = o.title || (OBS_KIND_AR as Record<string, string>)[o.kind] || 'ملاحظة';
  await sendMail(p.email, `${(OBS_KIND_AR as Record<string, string>)[o.kind]} في رحلتك: ${heading}`.slice(0, 120), observationMail(p.full_name, heading, o.body), [], { category: 'journey', kind: 'bulk', ref: `participant:${participantId}`, topic: o.source === 'system' ? 'system-notice' : 'observation' })
    .catch((e) => console.error('observation mail:', e));
}

async function insert(participantId: string, row: Record<string, unknown>) {
  const { data, error } = await db.from('participant_observations').insert({ participant_id: participantId, ...row }).select(COLS).single();
  if (error) {
    if (error.code === '23505') return null;   // واقعة النظام نفسها كُتبت من قبل
    if (missing(error)) throw new Fail('ملاحظات المشارك غير متاحة قبل تطبيق ترحيلها', 503, 'not_ready');
    throw new Fail('تعذّر حفظ الملاحظة', 500, 'db_error');
  }
  return data;
}

/** تنبيه النظام لواقعة: يُكتب مرة واحدة لكل (code, ref)، ويُبلَّغ المشارك إن كان مرئيًا. لا يُسقط ما استدعاه إن تعذّر */
export async function record(participantId: string, o: { code: string; ref: string; kind?: string; title: string; body: string; visible?: boolean; mail?: boolean }) {
  try {
    const saved = await insert(participantId, { kind: o.kind || 'warning', source: 'system', code: o.code, ref: String(o.ref), title: o.title, body: o.body, visible: o.visible !== false, author: 'النظام' });
    if (saved && saved.visible && o.mail !== false) await notify(participantId, saved);
    return saved;
  } catch (e) { console.error('observation record:', o.code, e); return null; }
}

/** سحب تنبيه نظام صُحّحت واقعته (غياب سُجّل بالخطأ): يُحذف صفه، فغياب يقع بعده يُسجَّل من جديد. التصحيح نفسه في سجل التدقيق */
export async function withdraw(participantId: string, code: string, ref: string) {
  const { error } = await db.from('participant_observations').delete().eq('participant_id', participantId).eq('source', 'system').eq('code', code).eq('ref', String(ref));
  if (error) console.error('observation withdraw:', code, error.message || error);
}

async function addManual(participantId: string, b: Body, source: 'admin' | 'advisor', author: string) {
  if (!isUuid(participantId)) throw new Fail('بيانات ناقصة');
  const clean: any = cleanObservation(b);
  if (clean.error) throw new Fail(clean.error);
  const saved: any = await insert(participantId, { ...clean, source, author });
  await audit(source === 'admin' ? 'admin' : 'system', author, 'observation.add', 'participants', participantId, null, { id: saved.id, kind: saved.kind, visible: saved.visible });
  if (saved.visible) await notify(participantId, saved);
  return { success: true, observation: saved };
}
export async function adminAdd(a: Admin, b: Body) { requireWrite(a); return addManual(String(b.participant_id || ''), b, 'admin', a.email); }
export const advisorAdd = (e: { email: string }, b: Body) => addManual(String(b.participant_id || ''), b, 'advisor', e.email);

// الحذف للإدارة وحدها، ولا تُحذف ملاحظات النظام: واقعتها حدثت
export async function adminRemove(a: Admin, b: Body) {
  requireWrite(a);
  const row = must(await db.from('participant_observations').select('id, participant_id, source, kind, body').eq('id', String(b.id || '')).maybeSingle()) as any;
  if (!row) throw new Fail('الملاحظة غير موجودة', 404);
  if (row.source === 'system') throw new Fail('ملاحظات النظام لا تُحذف: تسجّل واقعة حدثت', 409);
  must(await db.from('participant_observations').delete().eq('id', row.id));
  await audit('admin', a.email, 'observation.remove', 'participants', row.participant_id, { kind: row.kind, body: row.body }, null);
  return { success: true };
}

// تعديل الملاحظة وحذفها لكاتبها من المستشارين (مراجعة الخبير 2026-11-30: «لا خيار تعديل ولا حذف»). ملاحظة النظام
// وملاحظة الإدارة وملاحظة مستشار آخر لا تُمس من البوابة. الرؤية لا تتغير بالتعديل: المرئية بُلِّغ بها المشارك ببريد،
// فلا يُرسل بريد ثانٍ ولا تُسحب الرؤية بأثر رجعي. ما قبل التعديل أو الحذف يُحفظ في سجل التدقيق كاملًا.
async function ownAdvisorRow(id: string, email: string) {
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  const row = must(await db.from('participant_observations').select('id, participant_id, source, author, kind, title, body, visible').eq('id', id).maybeSingle()) as any;
  if (!row) throw new Fail('الملاحظة غير موجودة', 404);
  if (row.source !== 'advisor' || String(row.author || '').toLowerCase() !== String(email || '').toLowerCase()) throw new Fail('تعدّل ملاحظاتك أنت وحدها وتحذفها', 403, 'not_author');
  return row;
}
export async function participantOf(id: string) {
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  const { data } = await db.from('participant_observations').select('participant_id').eq('id', id).maybeSingle();
  if (!data) throw new Fail('الملاحظة غير موجودة', 404);
  return String((data as any).participant_id);
}
export async function advisorEdit(e: { email: string }, b: Body) {
  const row = await ownAdvisorRow(String(b.id || ''), e.email);
  const clean: any = cleanObservation({ ...b, visible: row.visible });
  if (clean.error) throw new Fail(clean.error);
  const patch = { kind: clean.kind, title: clean.title, body: clean.body };
  const before = { id: row.id, kind: row.kind, title: row.title, body: row.body };
  let r: any = await db.from('participant_observations').update({ ...patch, edited_at: new Date().toISOString() }).eq('id', row.id).select('*').single();
  if (r.error && missingCol(r.error)) r = await db.from('participant_observations').update(patch).eq('id', row.id).select('*').single();
  if (r.error) throw new Fail('تعذّر حفظ التعديل', 500, 'db_error');
  await audit('system', e.email, 'observation.edit', 'participants', row.participant_id, before, { id: row.id, ...patch, by: 'expert' });
  return { success: true, observation: pick(r.data) };
}
export async function advisorRemove(e: { email: string }, b: Body) {
  const row = await ownAdvisorRow(String(b.id || ''), e.email);
  must(await db.from('participant_observations').delete().eq('id', row.id));
  await audit('system', e.email, 'observation.remove', 'participants', row.participant_id, { id: row.id, kind: row.kind, title: row.title, body: row.body, visible: row.visible }, { by: 'expert' });
  return { success: true };
}

// المشارك يطّلع على تنبيه: يختفي من بطاقته ويبقى في ملفه
export async function ack(p: { id: string }, b: Body) {
  const { data } = await db.from('participant_observations').update({ acknowledged_at: new Date().toISOString() })
    .eq('id', String(b.id || '')).eq('participant_id', p.id).eq('visible', true).is('acknowledged_at', null).select('id');
  if (data?.length) await audit('participant', p.id, 'observation.ack', 'participants', p.id, null, { id: data[0].id });
  return { success: true, notices: await noticesFor(p.id) };
}

/** أسماء الدفعات والجهات لأسطر النقل في السجل: المخزَّن معرّفات وحدها، والاسم اسمها الآن. تعذّر قراءته يترك السطر بلا «من وإلى» */
export async function namedHistory(rows: any[]): Promise<any[]> {
  const KEY: Record<string, [string, string]> = { 'participant.cohort': ['cohorts', 'cohort_id'], 'participant.org': ['organizations', 'org'] };
  const want: Record<string, Set<string>> = {};
  for (const h of rows) { const k = KEY[h.action]; if (k) for (const x of [h.before, h.after]) if (x?.[k[1]]) (want[k[0]] ||= new Set()).add(x[k[1]]); }
  if (!Object.keys(want).length) return rows;
  const names = new Map<string, string>();
  await Promise.all(Object.entries(want).map(async ([table, ids]) => {
    const { data } = await db.from(table).select('id, name').in('id', [...ids].slice(0, 200));
    for (const x of (data || []) as any[]) names.set(x.id, x.name);
  }));
  return rows.map((h) => {
    const k = KEY[h.action];
    const named = (x: any) => (x?.[k[1]] && names.has(x[k[1]]) ? { ...x, name: names.get(x[k[1]]) } : x);
    return k ? { ...h, before: named(h.before), after: named(h.after) } : h;
  });
}
