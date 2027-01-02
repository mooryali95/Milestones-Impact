// ════════════════════════════════════════════════════════════════
// إثبات المستوى على القاعدة (تصور إثبات المستوى، المرحلة أ2، اعتماد المالك 2026-12-24): القواعد في level-proof.js
// ════════════════════════════════════════════════════════════════
// صف لكل إطار في level_proofs: مستوى القياس، ثم إجابة المشارك، ثم قراءة إنسان لم ير نتيجته، ثم الحديث أو العرض، ثم القرار.
// المستوى المبدئي لا يثبت إلا من confirmLevel هنا. وكل انتقال تحديث مشروط بالحالة السابقة: من سبقك إلى القرار يرد الثاني بـ409.
// الإجابات والملاحظات لا تدخل السجل ولا البريد ولا رد الجهة. وغياب الجدول قبل ترحيله يُقرأ «لا شيء» ولا يُسقط شاشة.
import { allFor, audit, db, Fail, levelConfirmedMail, must, sendMail } from './core.ts';
import { isCounted, listed } from './counting.ts';
import { effectiveDue } from './due-extensions.js';
import { handedIn } from './journey-map.js';
import {
  answersMissing, cleanAnswers, drawSample, examHidden, heldBack, OPENING_KEY, OPENING_MODES, PROOF_DAYS, PROOF_NOTE_MAX, PROOF_NOTE_MIN, proofForMe, proofForReader,
  proofOutcome, proofWork, PROVISIONAL, provisionalLevel, savedView, TALK_ASK, talkNeedsNote,
} from './level-proof.js';
import { DIMENSIONS, inProgram, LEVELS } from './logic.js';
import { missingTable } from './missing-column.ts';
import { refuseOwn } from './own-work.ts';
import { initiativeFor, journeyFor, participantPriority } from './participant.ts';
import { journeyDefinition } from './programs.ts';
import { recordTrackChange } from './track-history.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;
/** من يثبّت. by: بريد من قرأ حين يكون الفعل من المشارك (قبول العرض)، فيُنسب الاعتماد إلى إنسان قرأ */
export type Decider = { type: 'admin' | 'expert' | 'participant' | 'system'; email: string | null; by?: string | null };
type Exam = { dimension: string; level: string };

const TABLE = 'level_proofs';
const DAY = 864e5;
/** تُفتح الأسئلة قبل إغلاق السبرنت الأول بهذه الأيام، ولو بقي عليه فيه شيء */
const OPEN_BEFORE_DAYS = 3;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const byDim = (a: Row, b: Row) => DIMENSIONS.indexOf(a.dimension) - DIMENSIONS.indexOf(b.dimension);
const stale = () => new Fail('تغيّرت الحالة قبل حفظك. حدّث الصفحة وانظر آخر ما وصل.', 409, 'stale');
const notMigrated = () => new Fail('غير متاح الآن', 409, 'not_migrated');
const notFound = () => new Fail('لا يوجد ما تفتحه هنا', 404, 'not_found');
const nowIso = () => new Date().toISOString();

// ── القراءة ──
/** الصفوف كما هي، أو null قبل الترحيل. خطأ غيره يُرمى فلا يُقرأ التعذّر «لا شيء محجوب» */
async function rowsOf(ids: string[]): Promise<Row[] | null> {
  const out: Row[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db.from(TABLE).select('*').in('participant_id', ids.slice(i, i + 150)).order('participant_id').order('dimension').limit(1000);
    if (error) { if (missingTable(error)) return null; must({ data: null, error }); }
    out.push(...(data || []));
  }
  return (await undecided(out)).sort(byDim);
}
/** ما لم يُحسم وإطاره معتمد من قبل (دمج حسابين لشخص واحد): لا يُطلب إثباته ولا ينتظر قارئًا */
async function undecided(rows: Row[]): Promise<Row[]> {
  const ids = [...new Set(rows.filter((r) => r.status !== 'confirmed').map((r) => r.participant_id))];
  if (!ids.length) return rows;
  const ok = await allFor(ids, () => db.from('placements').select('participant_id, dimension').not('approved_at', 'is', null).order('participant_id').order('dimension')) as Row[];
  const set = new Set(ok.map((x) => `${x.participant_id}|${x.dimension}`));
  return set.size ? rows.filter((r) => r.status === 'confirmed' || !set.has(`${r.participant_id}|${r.dimension}`)) : rows;
}
/** يوم فُتحت الرحلة بمستوى مبدئي، ثابت قبل الإثبات وبعده */
export async function openedDates(ids: string[]): Promise<Record<string, string>> {
  const rows = await proofRows(ids);
  return Object.fromEntries(Object.entries(rows).map(([id, l]) => [id, l.map((r) => r.created_at).filter(Boolean).sort()[0]]).filter(([, d]) => d));
}
/** صفوف الإثبات لكل مشارك، وبلا جدول {} */
export async function proofRows(ids: string[]): Promise<Record<string, any[]>> {
  const out: Record<string, any[]> = {};
  for (const r of (await rowsOf([...new Set(ids.filter(Boolean))])) || []) (out[r.participant_id] ||= []).push(r);
  return out;
}
/** من تُحجب نتيجة قياسه عن القراء: مستواه مبدئي ولم تُحفظ قراءة أدلته كلها. وإطار مبدئي بلا صف إثبات محجوب كذلك */
export async function hiddenFor(ids: string[]): Promise<Set<string>> {
  const all = [...new Set(ids.filter(Boolean))];
  if (!all.length) return new Set();
  const open = await allFor(all, () => db.from('placements').select('participant_id, dimension').eq('source', PROVISIONAL).is('approved_at', null).order('participant_id').order('dimension')) as Row[];
  if (!open.length) return new Set();
  const rows = await proofRows([...new Set(open.map((x) => x.participant_id))]);
  return new Set(open.filter((x) => { const mine = rows[x.participant_id] || []; return examHidden(mine) || !mine.some((r) => r.dimension === x.dimension); }).map((x) => x.participant_id));
}

// ── المفتاح ──
/** بلا صف أو بلا جدول أو مع تعذّر القراءة: الاعتماد أولًا كما كان */
export async function openingMode(): Promise<'approval' | 'provisional'> {
  try {
    const { data, error } = await db.from('app_settings').select('value').eq('key', OPENING_KEY).maybeSingle();
    if (error) { if (!missingTable(error)) console.error('level opening read:', error.message || error); return 'approval'; }
    return (data as Row | null)?.value?.mode === PROVISIONAL ? 'provisional' : 'approval';
  } catch (e) { console.error('level opening read:', (e as Error)?.message || e); return 'approval'; }
}
// الترحيل الواحد يوسّع قيد المصدر ثم ينشئ الجدول، فوجود الجدول يعني أن القيمة provisional مقبولة
async function tableReady() {
  const { error } = await db.from(TABLE).select('id').limit(1);
  if (error && !missingTable(error)) must({ data: null, error });
  return !error;
}
export async function openingState() {
  const [mode, ready, row] = await Promise.all([openingMode(), tableReady(), db.from('app_settings').select('updated_by, updated_at').eq('key', OPENING_KEY).maybeSingle()]);
  const at = row.error ? null : row.data as Row | null;
  return { success: true, mode, ready, updated_by: at?.updated_by || null, updated_at: at?.updated_at || null };
}
export async function openingSave(a: { email: string }, b: Body) {
  const mode = String(b.mode || '');
  if (!OPENING_MODES.includes(mode)) throw new Fail('خيار غير معروف');
  if (mode === PROVISIONAL && !(await tableReady())) throw new Fail('طبّق ترحيل إثبات المستوى أولًا، ثم افتح هذا الخيار', 409, 'not_migrated');
  const before = await openingMode();
  if (before !== mode) {
    must(await db.from('app_settings').upsert({ key: OPENING_KEY, value: { mode }, updated_by: a.email, updated_at: nowIso() }, { onConflict: 'key' }));
    await audit('admin', a.email, 'settings.level-opening', 'app_settings', OPENING_KEY, { mode: before }, { mode });
  }
  return openingState();
}

// ── البداية: بعد تسليم القياس ──
/**
 * صف لكل إطار فُتح بمستوى مبدئي. يُنادى بعد كتابة التسكين المبدئي، ويُعاد بلا أثر زائد.
 * إعادة القياس تُبقي ما كتبه المشارك وما قُرئ، وتعيد حساب ما لم يُقرر بعد من مستوى القياس الجديد. المثبت لا يُمس.
 */
export async function startProofs(p: Row, assessmentId: string | null, exam: Exam[]) {
  const had = await rowsOf([p.id]);
  if (!had) throw notMigrated();
  const at = nowIso();
  for (const x of exam) {
    if (!DIMENSIONS.includes(x.dimension) || !LEVELS.includes(x.level)) continue;
    const r = had.find((y) => y.dimension === x.dimension);
    if (!r) {
      must(await db.from(TABLE).upsert({ participant_id: p.id, dimension: x.dimension, assessment_id: assessmentId, exam_level: x.level, status: 'open', updated_at: at }, { onConflict: 'participant_id,dimension', ignoreDuplicates: true }));
      continue;
    }
    if (r.status === 'confirmed' || (r.exam_level === x.level && r.assessment_id === assessmentId)) continue;
    const base = { exam_level: x.level, assessment_id: assessmentId, updated_at: at };
    const again = ['offer', 'talk'].includes(r.status) && r.read_level && r.talk_reason !== 'no_proof' ? proofOutcome({ exam: x.level, read: r.read_level, sampled: r.sampled }) : null;
    if (again?.status === 'confirmed') { await decide(p, r, { ...base, offer_level: null, talk_reason: null }, again.level!, { type: 'system', email: r.read_by, by: r.read_by }); continue; }
    const set = again ? { ...base, status: again.status, offer_level: again.status === 'offer' ? again.level : null, talk_reason: again.reason } : base;
    // مشروط بالحال كما قُرئ: قراءة حُفظت في هذه اللحظة لا يُكتب مستوى القياس الجديد تحتها، ويعيد حسابها الإصلاح (repair)
    must(await db.from(TABLE).update(set).eq('id', r.id).eq('status', r.status));
  }
}

// ── متى تُفتح الأسئلة، وماذا يرى المشارك ──
/** سبرنته الأول أوشك على الإغلاق أو سلّم ما عليه فيه، أو لا سبرنت في رحلته. at: متى فُتحت إن عُرف */
async function windowOf(p: Row, journey: any[], since: string | null): Promise<{ open: boolean; at: string | null }> {
  const first = (journey || []).find((s) => s.sprint);
  if (!first) return { open: true, at: since };
  const close = effectiveDue(first.window?.to || null, first.due_ext);
  const early = close ? Date.parse(close) - OPEN_BEFORE_DAYS * DAY : NaN;
  const byDate = Number.isFinite(early) && Date.now() >= early;
  if (byDate) return { open: true, at: new Date(early).toISOString() };
  if (!handedIn(first)) return { open: false, at: null };
  // سلّم قبل الموعد: من آخر ما أنجزه فيه، وإن لم يُعرف فمن موعد الفتح نفسه، فلا تقصر مهلته
  const ids = (first.items || []).map((i: any) => i.id).filter(isUuid);
  const { data } = ids.length ? await db.from('participant_requirements').select('completed_at').eq('participant_id', p.id).in('requirement_id', ids) : { data: [] };
  const last = ((data || []) as Row[]).map((r) => r.completed_at).filter(Boolean).sort().pop() || null;
  return { open: true, at: last || (Number.isFinite(early) ? new Date(early).toISOString() : null) };
}
/** بدأ الكتابة أو أرسل: ما فُتح له لا يُغلق بإعادة بند إليه ولا بتمديد */
const begun = (rows: Row[]) => rows.some((r) => r.answer || r.submitted_at);
const stateOf = (rows: Row[], open: boolean) => {
  const has = (s: string) => rows.some((r) => r.status === s);
  if (rows.every((r) => r.status === 'confirmed')) return 'done';
  if (has('offer')) return 'offer';
  if (has('open') && open) return 'open';
  if (has('talk')) return 'talk';
  return has('submitted') ? 'sent' : 'later';
};
async function summaryOf(p: Row, rows: Row[], journey: any[]) {
  const since = rows.map((r) => r.created_at).filter(Boolean).sort()[0] || null;
  const win = await windowOf(p, journey, since);
  const w = !win.open && begun(rows) ? { open: true, at: null } : win;
  // لا تبدأ المهلة قبل أن يفتح مستواه (سبرنت أُغلق قبل أن يسلّم قياسه)
  const from = w.at && since && Date.parse(since) > Date.parse(w.at) ? since : w.at;
  return {
    state: stateOf(rows, w.open), due_at: w.open && from && rows.some((r) => r.status === 'open') ? new Date(Date.parse(from) + PROOF_DAYS * DAY).toISOString() : null,
    dims: rows.map(proofForMe),
  };
}
// تسليم القياس لا يُرد إن تعذّرت كتابة صفوف الإثبات معه، فتُستكمل هنا من نتائج القياس الذي فُتحت به رحلته
async function repair(p: Row, had: Row[]): Promise<Row[]> {
  const pl = must(await db.from('placements').select('dimension, assessment_id').eq('participant_id', p.id).eq('source', PROVISIONAL).is('approved_at', null)) as Row[] || [];
  const rowAt = (x: Row) => had.find((r) => r.dimension === x.dimension);
  // إطار مبدئي بلا صف، أو صفه من قياس سابق
  const need = pl.filter((x) => { const r = rowAt(x); return x.assessment_id && (!r || (r.status !== 'confirmed' && r.assessment_id !== x.assessment_id)); });
  // قرار حُفظ وانقطع قبل تسكينه: يُكمل بعد دقيقتين، فلا يسبق كتابة جارية
  const halted = pl.map(rowAt).filter((r) => r?.status === 'confirmed' && r.final_level && Date.now() - Date.parse(r.decided_at) > 12e4) as Row[];
  if (!need.length && !halted.length) return had;
  for (const r of halted) await confirmLevel(p, r.dimension, r.final_level, { type: 'system', email: r.decided_by, by: r.decided_by }, { exam: r.exam_level });
  if (halted.length) await settled(p);
  for (const aid of new Set(need.map((x) => x.assessment_id))) {
    const res = must(await db.from('assessment_results').select('dimension, level').eq('assessment_id', aid)) as Row[] || [];
    await startProofs(p, aid, res.filter((r) => need.some((x) => x.dimension === r.dimension && x.assessment_id === aid)) as Exam[]);
  }
  return (await rowsOf([p.id])) || [];
}
/** سطر الرحلة (me.level_proof): null لمن لا إثبات له @param journey مراحل رحلته من journeyFor. provisional: مستواه مبدئي */
export async function proofSummary(p: Row, journey: any[], { provisional = false }: { provisional?: boolean } = {}) {
  const had = await rowsOf([p.id]);
  const rows = had && provisional ? await repair(p, had) : had || [];
  return rows.length ? await summaryOf(p, rows, journey) : null;
}

// ── التثبيت ──
const levelsOf = (list: Row[]): Record<string, string> => Object.fromEntries(list.map((x) => [x.dimension, x.level]));
/**
 * يثبّت مستوى إطار واحد. الكتابة مشروطة بأن يبقى التسكين كما قُرئ، وسبرنت بدأه لا يخرج من رحلته (keepBegun).
 * سبب القرار يبقى في level_proofs وحده: ملاحظة التسكين (admin_note) يقرؤها المشارك.
 * exam: مستوى القياس، ومنه مصدر التسكين (وافقه أو قرره إنسان). again: تعديل مستوى ثبت من قبل (اعتراض)
 */
export async function confirmLevel(p: Row, dimension: string, level: string, who: Decider, { exam = null, again = false }: { exam?: string | null; again?: boolean } = {}) {
  if (!DIMENSIONS.includes(dimension) || !LEVELS.includes(level)) throw new Fail('مستوى غير معروف');
  const before = must(await db.from('placements').select('*').eq('participant_id', p.id)) as Row[] || [];
  const old = before.find((x) => x.dimension === dimension);
  if (!old || (again ? !old.approved_at : !!old.approved_at || old.source !== PROVISIONAL)) throw stale();
  const at = nowIso(), human = who.by || who.email, changed = old.level !== level;
  const set = {
    level, source: (exam ? level === exam : !changed) ? 'assessment' : 'admin', approved_at: at, approved_by: human,
    ...(changed ? { decided_by: human, decided_at: at } : {}),
  };
  const after = before.map((x) => (x === old ? { ...x, ...set } : x));
  const was = changed ? await (await import('./sprints.ts')).openStages(p) : null;
  const keep = changed ? await (await import('./sprints.ts')).keepBegun({ email: human || 'النظام' } as any, p, await journeyDefinition(p as any), before, after) : null;
  let q = db.from('placements').update(set).eq('participant_id', p.id).eq('dimension', dimension).eq('level', old.level);
  q = again ? q.eq('approved_at', old.approved_at) : q.is('approved_at', null);
  if (!(must(await q.select('dimension')) as Row[] || []).length) throw stale();
  try {
    if (keep) await audit(who.type, who.email, 'sprint.keep', 'participants', p.id, null, { kept: await keep() });
    if (was) await (await import('./sprints.ts')).keepOpen({ email: human || 'النظام' } as any, p, was);
    await audit(who.type, who.email, 'placement.confirm', 'participants', p.id, { dimension, level: old.level }, { dimension, level, ...(again ? { objection: true } : {}) });
  } catch (e) {
    // قرار لم يُسجَّل لم يقع: يعود التسكين كما كان، فيُعاد القرار
    const back = Object.fromEntries(['level', 'source', 'approved_at', 'approved_by', 'decided_by', 'decided_at'].map((k) => [k, old[k] ?? null]));
    const { error } = await db.from('placements').update(back).eq('participant_id', p.id).eq('dimension', dimension).eq('approved_at', at);
    if (error) console.error('placement confirm rollback', p.id, error.message);
    throw e;
  }
  if (changed && before.length === DIMENSIONS.length) {
    // من التسكين كما هو الآن: إطار آخر ثبت في اللحظة نفسها يدخل المسار المسجَّل
    const fresh = levelsOf(must(await db.from('placements').select('dimension, level').eq('participant_id', p.id)) as Row[] || []);
    const [from, to] = [{ ...fresh, [dimension]: old.level }, fresh];
    const [prFrom, prTo] = await Promise.all([from, to].map((l) => participantPriority(p.id, l).catch(() => null)));
    // بلا بريد لكل إطار: رسالة واحدة حين تثبت الأطر كلها (settled)
    await recordTrackChange(p, from, to, human, { from: prFrom, to: prTo }, { mail: false });
  }
}
/** ثبتت الأطر كلها: سجل المسار يبدأ إن لم يبدأ، وبريد واحد مرة واحدة. تعذّره لا يُسقط القرار */
async function settled(p: Row) {
  try {
    const pl = must(await db.from('placements').select('dimension, level, approved_at').eq('participant_id', p.id)) as Row[] || [];
    if (pl.length !== DIMENSIONS.length || !pl.every((x) => x.approved_at)) return;
    const seen = must(await db.from('audit_log').select('id').eq('action', 'placement.confirm-all').eq('entity_id', p.id).limit(1)) as Row[] || [];
    if (seen.length) return;
    // قراءتان ثبّتتا آخر إطارين معًا: صاحب السطر الأول وحده يرسل
    const mine = must(await db.from('audit_log').insert({ actor_type: 'system', actor: null, action: 'placement.confirm-all', entity: 'participants', entity_id: p.id }).select('id').single()) as Row;
    const first = must(await db.from('audit_log').select('id').eq('action', 'placement.confirm-all').eq('entity_id', p.id).order('id').limit(1)) as Row[] || [];
    if (first[0] && first[0].id !== mine.id) return;
    const past = await db.from('participant_track_history').select('id').eq('participant_id', p.id).limit(1);
    if (!past.error && !past.data?.length) {
      const to = levelsOf(pl);
      await recordTrackChange(p, null, to, null, { to: await participantPriority(p.id, to).catch(() => null) }, { mail: false });
    }
    const rows = (await rowsOf([p.id])) || [];
    const changes = rows.filter((r) => r.final_level && r.final_level !== provisionalLevel(r.exam_level)).map((r) => ({ dimension: r.dimension, from: provisionalLevel(r.exam_level), to: r.final_level }));
    const m = levelConfirmedMail(p.full_name, changes);
    if (p.email) await sendMail(p.email, m.subject, m.html, [], { category: 'journey', topic: 'level-confirmed', ref: `participant:${p.id}` });
  } catch (e) { console.error('level confirmed:', (e as Error)?.message || e); }
}
/** تحديث مشروط بالحالة ومستوى القياس كما قُرئا: صفر صفوف يعني أن غيره سبق */
async function claim(r: Row, set: Row) {
  const out = must(await db.from(TABLE).update({ ...set, updated_at: nowIso() }).eq('id', r.id).eq('status', r.status).eq('exam_level', r.exam_level).select('*')) as Row[] || [];
  if (!out.length) throw stale();
  return out[0];
}
/** القرار: يُحجز الصف أولًا ثم يُكتب التسكين، وإن تعذّر عاد الصف كما كان فيُعاد القرار */
async function decide(p: Row, r: Row, set: Row, level: string, who: Decider) {
  const all = { ...set, status: 'confirmed', final_level: level, decided_by: who.by || who.email, decided_at: nowIso() } as Row;
  const done = await claim(r, all);
  try { await confirmLevel(p, r.dimension, level, who, { exam: done.exam_level }); } catch (e) {
    await db.from(TABLE).update(Object.fromEntries(Object.keys(all).map((k) => [k, r[k] ?? null]))).eq('id', r.id).eq('status', 'confirmed').eq('decided_at', done.decided_at);
    throw e;
  }
  await settled(p);
}

// ── المشارك ──
const mineOf = async (p: Row) => { const rows = await rowsOf([p.id]); if (!rows) throw notMigrated(); return rows; };
const NOT_OPEN = () => new Fail('تُفتح هذه الأسئلة قرب نهاية سبرنتك الأول', 409, 'not_open');
export async function mine(p: Row) {
  const rows = await rowsOf([p.id]);
  if (!rows?.length) return { success: true, ready: !!rows, state: 'none', due_at: null, dims: [] };
  return { success: true, ready: true, ...(await summaryOf(p, rows, (await journeyFor(p, { lite: true })).journey)) };
}
async function openRows(p: Row) {
  const all = await mineOf(p), rows = all.filter((r) => r.status === 'open');
  if (!rows.length) throw stale();
  if (!begun(all) && !(await windowOf(p, (await journeyFor(p, { lite: true })).journey, null)).open) throw NOT_OPEN();
  return rows;
}
/** مسودة: ما أُرسل من الأطر المفتوحة وحده */
export async function save(p: Row, b: Body) {
  const rows = await openRows(p);
  const given = cleanAnswers(b.answers) as Record<string, { variant: string; answer: string }>;
  for (const r of rows) {
    const x = given[r.dimension];
    if (x) must(await db.from(TABLE).update({ variant: x.variant, answer: x.answer || null, updated_at: nowIso() }).eq('id', r.id).eq('status', 'open'));
  }
  return { success: true, saved_at: nowIso() };
}
export async function submit(p: Row, b: Body) {
  const rows = await openRows(p);
  const given = cleanAnswers(b.answers) as Record<string, { variant: string; answer: string }>;
  const answers = Object.fromEntries(rows.map((r) => [r.dimension, given[r.dimension] || { variant: r.variant || 'own', answer: r.answer || '' }]));
  const missing = answersMissing(answers, rows.map((r) => r.dimension));
  if (missing.length) throw new Fail('أكمل إجابة كل إطار ثم أرسلها', 400, 'incomplete', { dimensions: missing });
  const at = nowIso(), sent: string[] = [];
  for (const r of rows) {
    const out = must(await db.from(TABLE).update({ ...answers[r.dimension], status: 'submitted', submitted_at: at, sampled: drawSample(), updated_at: at }).eq('id', r.id).eq('status', 'open').select('id')) as Row[] || [];
    if (out.length) sent.push(r.dimension);
  }
  if (!sent.length) throw stale();
  await audit('participant', p.email, 'proof.submit', 'participants', p.id, null, { dimensions: sent });
  return mine(p);
}
const myRow = async (p: Row, dimension: unknown, status: string) => {
  const r = (await mineOf(p)).find((x) => x.dimension === String(dimension || ''));
  if (!r) throw notFound();
  if (r.status !== status) throw stale();
  return r;
};
/** إجابته أعلى من قياسه: يقبل الأعلى أو يبقى على مستوى قياسه */
export async function answerOffer(p: Row, b: Body) {
  if (typeof b.accept !== 'boolean') throw new Fail('اختر أحد المستويين');
  const r = await myRow(p, b.dimension, 'offer');
  const level = b.accept ? r.offer_level : r.exam_level;
  await decide(p, r, {}, level, { type: 'participant', email: p.email, by: r.read_by });
  await audit('participant', p.email, 'proof.offer', 'participants', p.id, null, { dimension: r.dimension, accepted: b.accept });
  return mine(p);
}
const textOf = (v: unknown) => String(v ?? '').trim().slice(0, PROOF_NOTE_MAX);
/** اعتراض واحد لكل إطار، يحسمه غير من قرر */
export async function object(p: Row, b: Body) {
  const text = textOf(b.text);
  if (text.length < PROOF_NOTE_MIN) throw new Fail('اكتب سبب اعتراضك', 400, 'text_required');
  const r = await myRow(p, b.dimension, 'confirmed');
  if (r.objected_at) throw new Fail('سبق أن اعترضت على هذا الإطار', 409, 'objected');
  const out = must(await db.from(TABLE).update({ objection: text, objected_at: nowIso(), updated_at: nowIso() }).eq('id', r.id).eq('status', 'confirmed').is('objected_at', null).select('id')) as Row[] || [];
  if (!out.length) throw stale();
  await audit('participant', p.email, 'proof.object', 'participants', p.id, null, { dimension: r.dimension });
  return mine(p);
}

// ── القارئ: المستشار لمشاركيه، والإدارة للجميع ──
type Reader = { type: 'admin' | 'expert'; email: string; id?: string };
const PEOPLE = 'id, full_name, email, status, is_demo, is_test, organization_id, organization_name';
const peopleOf = async (ids: string[]) => ids.length ? (await allFor(ids, () => listed(db.from('participants').select(PEOPLE)).order('id'), 'id') as Row[]).filter((p) => inProgram(p.status)) : [];
/** مشارك القارئ نفسه، وإلا الرد نفسه الذي لغير الموجود */
// journey-guard: أفعال xp.proof كلها خارج XP_NO_JOURNEY، فيرفض الموجّه من لا خدمة رحلة له قبل الوصول هنا
async function readable(who: Reader, participantId: unknown): Promise<Row> {
  if (!isUuid(participantId)) throw notFound();
  if (who.type === 'expert' && !(await (await import('./advisor.ts')).myParticipantIds(who.id!)).includes(String(participantId))) throw notFound();
  const p = must(await listed(db.from('participants').select('*').eq('id', String(participantId))).maybeSingle()) as Row | null;
  if (!p || !inProgram(p.status)) throw notFound();
  return p;
}
async function rowFor(who: Reader, id: unknown) {
  if (!isUuid(id)) throw notFound();
  const { data, error } = await db.from(TABLE).select('*').eq('id', String(id)).maybeSingle();
  if (error) { if (missingTable(error)) throw notMigrated(); must({ data: null, error }); }
  if (!data) throw notFound();
  await refuseOwn(who.email, (data as Row).participant_id);
  return { r: data as Row, p: await readable(who, (data as Row).participant_id) };
}
const levelIn = (v: unknown) => { const l = String(v || ''); if (!LEVELS.includes(l)) throw new Fail('اختر المستوى'); return l; };
// نتيجة القياس وسبب الحديث يظهران حين تُقرأ الأطر كلها: من عرف نتيجته في إطار لا يقرأ الباقي بعين محايدة
const viewOf = async (who: Reader, p: Row) => {
  const rows = (await rowsOf([p.id])) || [], hidden = examHidden(rows), shut = heldBack(rows, who.type === 'admin');
  return {
    success: true, participant: { id: p.id, full_name: p.full_name }, initiative_title: await initiativeFor(p.id).catch(() => null) || null, talk_ask: TALK_ASK,
    dims: rows.map((r) => {
      if (shut(r)) return savedView(r);
      const { exam_level, provisional_level, talk_reason, ...v }: Row = proofForReader(r);
      return { ...v, ...(hidden ? {} : { exam_level, provisional_level }), ...(!hidden || talk_reason === 'no_proof' ? { talk_reason } : {}) };
    }),
  };
};
/** صفحة القراءة. فتحها يُسجَّل بلا محتوى */
export async function open(who: Reader, b: Body) {
  const p = await readable(who, b.participant_id);
  const v = await viewOf(who, p);
  if (!v.dims.length) throw notFound();
  await audit(who.type, who.email, `${who.type}.proof-view`, 'participants', p.id);
  return v;
}
/** قراءة إطار واحد على السلم، ثم ما تقوله القاعدة: ثبت، أو عُرض الأعلى، أو لزم حديث */
export async function read(who: Reader, b: Body) {
  const level = levelIn(b.level), note = textOf(b.note);
  // الإدارة ترى نتائج القياس في شاشات أخرى، فلا يقرأ منها إلا من لم يطلع عليها
  if (who.type === 'admin' && b.blind !== true) throw new Fail('لا يقرأ الإجابة إلا من لم يطلع على نتيجة القياس. أكد ذلك أو اتركها لزميل.', 400, 'blind');
  const { r, p } = await rowFor(who, b.id);
  if (r.status !== 'submitted') throw stale();
  const out = proofOutcome({ exam: r.exam_level, read: level, sampled: r.sampled });
  const set = { read_level: level, read_note: note || null, read_by: who.email, read_at: nowIso(), talk_reason: out.reason };
  if (out.status === 'confirmed') await decide(p, r, set, out.level!, who);
  else await claim(r, { ...set, status: out.status, offer_level: out.status === 'offer' ? out.level : null });
  await audit(who.type, who.email, 'proof.read', 'participants', p.id, null, { dimension: r.dimension, outcome: out.status });
  return viewOf(who, p);
}
/** نتيجة الحديث الحي. الاحترافي والخفض عما بدأ به بسبب مكتوب */
export async function talk(who: Reader, b: Body) {
  const level = levelIn(b.level), note = textOf(b.note);
  const { r, p } = await rowFor(who, b.id);
  if (r.status !== 'talk') throw stale();
  // بلا دليل مكتوب: ما سُمع هو الدليل الوحيد، فيُكتب دائمًا
  if (note.length < PROOF_NOTE_MIN && (r.talk_reason === 'no_proof' || talkNeedsNote(provisionalLevel(r.exam_level), level))) throw new Fail(`اكتب ما سمعته ودلّك على هذا المستوى (${PROOF_NOTE_MIN} أحرف على الأقل)`, 400, 'note_required');
  await decide(p, r, { talk_level: level, talk_note: note || null, talk_by: who.email, talk_at: nowIso() }, level, who);
  await audit(who.type, who.email, 'proof.talk', 'participants', p.id, null, { dimension: r.dimension });
  return viewOf(who, p);
}

const STAGES = ['objection', 'talk', 'read', 'waiting_offer', 'waiting_answer'];
/** متى بدأ انتظار القارئ في الصف */
const waitsSince = (r: Row) => (proofWork(r) === 'objection' ? r.objected_at : r.status === 'talk' ? r.read_at || r.updated_at : r.submitted_at) || null;
const oldest = (list: (string | null)[]) => list.filter(Boolean).sort()[0] || null;
function itemsOf(rows: Row[], people: Row[], work: (r: Row) => string | null) {
  const by: Record<string, Row[]> = {};
  for (const r of rows) (by[r.participant_id] ||= []).push(r);
  return people.map((p) => {
    const dims = (by[p.id] || []).map((r) => ({ id: r.id, dimension: r.dimension, work: work(r), at: waitsSince(r) })).filter((d) => d.work);
    return { participant: { id: p.id, full_name: p.full_name }, submitted_at: oldest((by[p.id] || []).map((r) => r.submitted_at)), waiting_since: oldest(dims.filter((d) => !['waiting_answer', 'waiting_offer'].includes(d.work!)).map((d) => d.at)),
      dims: dims.map(({ at: _at, ...d }) => d) };
  }).filter((x) => x.dims.length).sort((a, b) => String(a.waiting_since || '9').localeCompare(String(b.waiting_since || '9')));
}
// أفعال المستشار: هويته من جلسته، ومشاركه يُفحص في readable
export async function xpOpen(e: Row, b: Body) { return await open({ type: 'expert', email: e.email, id: e.id }, b); }
export async function xpRead(e: Row, b: Body) { return await read({ type: 'expert', email: e.email, id: e.id }, b); }
export async function xpTalk(e: Row, b: Body) { return await talk({ type: 'expert', email: e.email, id: e.id }, b); }
/** ما ينتظر المستشار من مشاركيه: قراءة أو حديث. والاعتراض تحسمه الإدارة */
// journey-guard: xp.proofs خارج XP_NO_JOURNEY كأخواته
export async function xpList(e: { id: string }) {
  const ids = await (await import('./advisor.ts')).myParticipantIds(e.id);
  const rows = ids.length ? (await rowsOf(ids)) || [] : [];
  const shut = heldBack(rows);
  const waiting = rows.filter((r) => ['read', 'talk'].includes(proofWork(r) || '') && !shut(r));
  if (!waiting.length) return { success: true, items: [] };
  return { success: true, items: itemsOf(waiting, await peopleOf([...new Set(waiting.map((r) => r.participant_id))]), proofWork) };
}
/** ما ينتظر قارئًا، مرشح واحد للقائمة والصندوق */
const READER = 'status.in.(submitted,talk),and(objected_at.not.is.null,objection_at.is.null)';
export async function adminList() {
  const mode = await openingMode();
  // ما ينتظر القارئ وما ينتظر المشارك بقراءتين: كثرة من لم يجب لا تُسقط إجابة وصلت
  const [work, idle] = await Promise.all([
    db.from(TABLE).select('*').or(READER).order('created_at').limit(1000), db.from(TABLE).select('*').in('status', ['open', 'offer']).order('created_at').limit(1000),
  ]);
  const error = work.error || idle.error;
  if (error) { if (missingTable(error)) return { success: true, mode, items: [] }; must({ data: null, error }); }
  const rows = (await undecided([...(work.data || []), ...(idle.data || [])] as Row[])).sort(byDim);
  const people = await peopleOf([...new Set(rows.map((r) => r.participant_id))]);
  const shut = heldBack(rows, true);
  const items = itemsOf(rows, people, (r) => shut(r) ? null : proofWork(r) || (r.status === 'offer' ? 'waiting_offer' : 'waiting_answer'));
  const org = new Map(people.map((p) => [p.id, p.organization_name || null]));
  return { success: true, mode, capped: [work, idle].some((x) => (x.data || []).length >= 1000), items: items.map((x) => ({ ...x, stage: STAGES.find((s) => x.dims.some((d) => d.work === s)), organization_name: org.get(x.participant.id) || null })) };
}
/** حديث بلا دليل مكتوب، لمن لم يجب */
export async function startTalk(a: { email: string }, b: Body) {
  const who: Reader = { type: 'admin', email: a.email };
  const p = await readable(who, b.participant_id);
  const r = (await mineOf(p)).find((x) => x.dimension === String(b.dimension || ''));
  if (!r) throw notFound();
  if (r.status !== 'open') throw stale();
  await claim(r, { status: 'talk', talk_reason: 'no_proof' });
  await audit('admin', a.email, 'proof.start', 'participants', p.id, null, { dimension: r.dimension });
  return viewOf(who, p);
}
/** الاعتراض يحسمه غير من قرأ أو حدّث أو قرر */
export async function resolveObjection(a: { email: string }, b: Body) {
  const level = levelIn(b.level), note = textOf(b.note);
  if (note.length < PROOF_NOTE_MIN) throw new Fail(`اكتب سبب قرارك (${PROOF_NOTE_MIN} أحرف على الأقل)`, 400, 'note_required');
  const { r, p } = await rowFor({ type: 'admin', email: a.email }, b.id);
  if (proofWork(r) !== 'objection') throw stale();
  const me = a.email.toLowerCase();
  if ([r.read_by, r.talk_by, r.decided_by].some((x) => String(x || '').toLowerCase() === me)) throw new Fail('يحسم الاعتراض من لم يقرأ الإجابة ولم يقرر', 409, 'same_person');
  const at = nowIso(), changed = level !== r.final_level;
  const out = must(await db.from(TABLE).update({ objection_note: note, objection_by: a.email, objection_at: at, final_level: level, ...(changed ? { decided_at: at } : {}), updated_at: at })
    .eq('id', r.id).eq('status', 'confirmed').eq('objected_at', r.objected_at).is('objection_at', null).select('id')) as Row[] || [];
  if (!out.length) throw stale();
  if (changed) {
    try { await confirmLevel(p, r.dimension, level, { type: 'admin', email: a.email }, { exam: r.exam_level, again: true }); } catch (e) {
      await db.from(TABLE).update({ objection_note: null, objection_by: null, objection_at: null, final_level: r.final_level, decided_at: r.decided_at }).eq('id', r.id).eq('objection_at', at);
      throw e;
    }
  }
  await audit('admin', a.email, 'proof.objection', 'participants', p.id, null, { dimension: r.dimension, changed });
  return viewOf({ type: 'admin', email: a.email }, p);
}

// ── ما ينتظر قارئًا، لصندوق الإدارة والبريد اليومي للمستشار ──
/** بند لكل مشارك: أقدم ما ينتظر في أطره. قراءة صندوق الإدارة، فالخطأ يُعاد ولا يُرمى */
export async function waitingRows(limit = 1000): Promise<{ data: Row[] | null; error: any }> {
  const { data, error } = await db.from(TABLE).select('participant_id, dimension, status, submitted_at, read_at, updated_at, objected_at, objection_at')
    .or(READER).order('created_at').limit(limit);
  if (error) return missingTable(error) ? { data: [], error: null } : { data: null, error };
  const by = new Map<string, Row>();
  let rows: Row[];
  try { rows = await undecided((data || []) as Row[]); } catch (e) { return { data: null, error: e }; }
  for (const r of rows) {
    const x = by.get(r.participant_id) || { id: r.participant_id, participant_id: r.participant_id, objection: false, at: null as string | null };
    x.objection ||= proofWork(r) === 'objection';
    x.at = oldest([x.at, waitsSince(r)]);
    by.set(r.participant_id, x);
  }
  try {
    const people = new Map((await peopleOf([...by.keys()])).map((p) => [p.id, p.full_name || '']));
    return { data: [...by.values()].filter((x) => people.has(x.id)).map((x) => ({ ...x, title: people.get(x.id) })), error: null };
  } catch (e) { return { data: null, error: e }; }
}
/** كم مشاركًا ينتظر قراءة كل مستشار أو حديثه، للبريد اليومي. تعذّره صفر لا يُسقط البريد */
export async function waitingByExpert(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const { data, error } = await db.from(TABLE).select('participant_id, dimension, status').in('status', ['submitted', 'talk']).order('created_at').limit(1000);
    if (error) { if (!missingTable(error)) console.error('level proofs waiting:', error.message || error); return out; }
    const people = (await peopleOf([...new Set((await undecided((data || []) as Row[])).map((r) => r.participant_id))])).filter((p) => isCounted(p));
    if (!people.length) return out;
    for (const x of (await (await import('./advisor.ts')).resolveAdvisors(people as any[])).values()) if (x.expert?.id) out.set(x.expert.id, (out.get(x.expert.id) || 0) + 1);
  } catch (e) { console.error('level proofs waiting:', (e as Error)?.message || e); }
  return out;
}
