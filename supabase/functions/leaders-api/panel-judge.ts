// ════════════════════════════════════════════════════════════════
// لجنة التحكيم (التصور 2026-12-06، المرحلة الثالثة): نقاط المحكّم xp.panel-*
// ════════════════════════════════════════════════════════════════
// تمتد على النواة (panel.ts) ولا تكرر منطقها. الخبير من جلسته وحدها، وكل بند يُتحقق أنه مسند إليه هو.
// التسليم مسار مستقل عن xp.capstone-review: صف expert بصفة panel على النسخة المسندة، لا يمر ببوابة القرار ولا يغيّر
// حالة الوثيقة ولا درجتها، ثم يُربط بالإسناد (linkSubmission) فيُغلق البند إن سلّم الجميع.
// لا حمولة فيها درجات الزملاء ولا المتوسط ولا التباين ولا مسودة الرئيس (panel-judge.js judgeItem). قبل الترحيل: قوائم فارغة.
import { audit, db, Fail } from './core.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { refuseOwn } from './own-work.ts';
import { assessmentRow } from './capstone-assessments.js';
import { cleanRubric, DOC_SCALE_ID } from './capstone.js';
import { aggregate, PANEL_ROLE, resolveChair } from './panel.js';
import { callCard, cleanSummary, judgeItem, pageItems, PANEL_JUDGE_RELEASE, PANEL_VOLUNTEER_OPS, panelRef, progressLine, volunteerMove } from './panel-judge.js';
import { PANEL_AR } from './labels.js';
import * as PN from './panel.ts';
import { blindJudgeDoc, hideDocLevels } from './blind-doc.js';
import { panelNameOf, panelNames } from './blind-name.ts';
import { isLevelHidden } from './level-view.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const absent = (e: any) => missingTable(e) || missingColumn(e);
const rows = (r: any): Row[] => (r?.error ? [] : (r?.data || []) as Row[]);
const busy = () => new Fail('تعذّر تحميل لجنة التحكيم الآن، حاول بعد قليل', 503, 'busy');
const email = (e: any) => String(e?.email || '').toLowerCase();

// دفعات الخبير: فريقها (cohort_experts) أو مستشارها، ومعها ما هو عضو في لجنته
async function myCohorts(e: any): Promise<Row[]> {
  const [team, adv, mem]: any[] = await Promise.all([
    db.from('cohort_experts').select('cohort_id').eq('expert_id', e.id),
    db.from('cohorts').select('id').eq('advisor_expert_id', e.id),
    db.from('panel_members').select('cohort_id').eq('expert_id', e.id),
  ]);
  const ids = [...new Set([...rows(team).map((x) => x.cohort_id), ...rows(adv).map((x) => x.id), ...rows(mem).map((x) => x.cohort_id)])].filter(Boolean);
  if (!ids.length) return [];
  return rows(await db.from('cohorts').select('id, name, advisor_expert_id').in('id', ids));
}
async function inPool(e: any, cohortId: string) {
  const [t, c]: any[] = await Promise.all([
    db.from('cohort_experts').select('expert_id').eq('cohort_id', cohortId).eq('expert_id', e.id).limit(1),
    db.from('cohorts').select('id, name, advisor_expert_id').eq('id', cohortId).maybeSingle(),
  ]);
  return { pool: rows(t).length > 0 || c.data?.advisor_expert_id === e.id, cohort: c.data as Row | null };
}
async function initiativesIn(cohortId: string): Promise<number> {
  const en = rows(await db.from('enrollments').select('participant_id, status').eq('cohort_id', cohortId)).filter((x) => x.status !== 'withdrawn');
  const pids = [...new Set(en.map((x) => x.participant_id))];
  if (!pids.length) return 0;
  return rows(await db.from('capstones').select('participant_id').in('participant_id', pids).in('status', ['submitted', 'accepted', 'approved'])).length;
}

/** xp.panel-calls: بطاقة الدعوة لكل دفعة لجنتها مفعّلة أو هو عضو فيها */
export async function xpPanelCalls(e: any) {
  const cohorts = await myCohorts(e);
  if (!cohorts.length) return { success: true, calls: [] };
  const r: any = await db.from('cohort_panels').select('*').in('cohort_id', cohorts.map((c) => c.id));
  if (r.error) { if (absent(r.error)) return { success: true, calls: [] }; throw busy(); }
  const settingsBy = new Map(rows(r).map((x) => [x.cohort_id, x]));
  const now = Date.now();
  // الدفعات معًا لا واحدة بعد أخرى (أداء لوحة الخبير)، والترتيب كما هو
  const calls = (await Promise.all(cohorts.map(async (c) => {
    const s = settingsBy.get(c.id);
    if (!s) return null;
    const members = await PN.listMembers(c.id);
    const mine = members.find((m) => m.expert_id === e.id);
    if (!s.enabled && !mine) return null;
    return callCard(s, members, { id: c.id, name: c.name }, await initiativesIn(c.id), e.id, now);
  }))).filter(Boolean);
  return { success: true, calls, brief: PANEL_AR.brief.lines };
}

/** xp.panel-volunteer {cohort_id, op}: تطوع، سحب التطوع، قبول الترشيح، اعتذار */
export async function xpPanelVolunteer(e: any, b: Body) {
  const op = String(b.op || '');
  if (!PANEL_VOLUNTEER_OPS.includes(op)) throw new Fail('إجراء غير معروف', 400, 'op');
  if (!isUuid(b.cohort_id)) throw new Fail('الدفعة مطلوبة', 400, 'cohort');
  const cohortId = String(b.cohort_id);
  const [{ pool, cohort }, settings, members] = await Promise.all([inPool(e, cohortId), PN.getPanel(cohortId), PN.listMembers(cohortId)]);
  if (!cohort) throw new Fail('الدفعة غير موجودة', 404);
  const mine = members.find((m) => m.expert_id === e.id) || null;
  if (!pool && !mine) throw new Fail('اللجنة لفريق الدفعة', 403, 'not_in_pool');
  const card = callCard(settings, members, { id: cohort.id, name: cohort.name }, 0, e.id, Date.now());
  const next = volunteerMove(op, mine?.status || null, card.state);
  if (!next) throw new Fail('لا يتاح هذا الإجراء الآن', 409, 'state');
  if (op === 'accept_invite' && card.seats_left <= 0) throw new Fail(PANEL_AR.callState.full, 409, 'full');
  await PN.setMemberStatus(email(e), 'expert', cohortId, e.id, next);
  return { success: true, status: next };
}

/** xp.panel-brief-ack {cohort_id}: إقرار المقبول بالموجز مرة واحدة (طابع زمني واحد) */
export async function xpPanelBriefAck(e: any, b: Body) {
  if (!isUuid(b.cohort_id)) throw new Fail('الدفعة مطلوبة', 400, 'cohort');
  const r: any = await db.from('panel_members').update({ brief_ack_at: new Date().toISOString() }).eq('cohort_id', String(b.cohort_id)).eq('expert_id', e.id)
    .eq('status', 'accepted').is('brief_ack_at', null).select('cohort_id');
  if (r.error) throw busy();
  if (rows(r).length) await audit('expert', email(e), 'panel.brief-ack', 'panel_members', `${b.cohort_id}:${e.id}`, null, null);
  return { success: true };
}

// أقر المحكّم بموجز الدفعة؟ عضوية بلا طابع: لا. تعذّر القراءة أو غياب العمود قبل الترحيل: لا يُحجب التسليم
async function briefAcked(e: any, cohortId: string | null): Promise<boolean> {
  if (!cohortId) return true;
  const r: any = await db.from('panel_members').select('brief_ack_at').eq('cohort_id', cohortId).eq('expert_id', e.id).maybeSingle();
  if (r.error) { if (!absent(r.error)) console.error('panel brief read:', r.error.message || r.error); return true; }
  return !r.data || !!r.data.brief_ack_at;
}

async function mine(e: any, id: unknown): Promise<Row> {
  if (!isUuid(id)) throw new Fail('البند مطلوب', 400, 'id');
  const r: any = await db.from('panel_assignments').select('*').eq('id', String(id)).maybeSingle();
  if (r.error) { if (absent(r.error)) throw new Fail(PANEL_AR.notYours, 404, 'not_found'); throw busy(); }
  if (!r.data || r.data.expert_id !== e.id) throw new Fail(PANEL_AR.notYours, 404, 'not_found');
  return r.data as Row;
}
async function closedSet(versionIds: string[]) {
  if (!versionIds.length) return { closed: new Set<string>(), summarized: new Set<string>(), closedAt: new Map<string, string>() };
  const r: any = await db.from('capstone_assessments').select('version_id, decision, created_at').in('version_id', versionIds).eq('kind', 'panel').in('decision', ['panel_close', 'panel_summary']);
  const list = rows(r);
  return {
    closed: new Set(list.filter((x) => x.decision === 'panel_close').map((x) => x.version_id as string)),
    summarized: new Set(list.filter((x) => x.decision === 'panel_summary').map((x) => x.version_id as string)),
    closedAt: new Map(list.filter((x) => x.decision === 'panel_close').map((x) => [x.version_id as string, x.created_at as string])),
  };
}

/**
 * المشاركون الذين يقيّم هذا الخبير وثائقهم الآن مستقلًا: بند تحكيم لم يُغلق، أو رأي ثانٍ مفتوح. مسارات الفريق (file.ts، initiative-list.ts)
 * تسأل هنا فلا يصل المستقل منها تقييم غيره قبل أن تنتهي مهمته. pid: مشارك واحد، وإلا الكل. قبل الترحيل: لا أحد.
 * تعذّر القراءة يرمي 503، فلا يُفترض أنه غير مستقل
 */
export async function independentPids(expertId: string, pid: string | null = null): Promise<Set<string>> {
  const q = (t: string, cols: string, st: string[]) => {
    const x = db.from(t).select(cols).eq('expert_id', expertId).in('status', st);
    return pid ? x.eq('participant_id', pid) : x;
  };
  const [pa, so]: any[] = await Promise.all([q('panel_assignments', 'participant_id, version_id', ['assigned', 'submitted']), q('capstone_second_opinions', 'participant_id', ['open'])]);
  for (const r of [pa, so]) if (r.error && !absent(r.error)) throw busy();
  const list = rows(pa);
  const { closed } = await closedSet([...new Set(list.map((a) => a.version_id as string))]);
  return new Set([...list.filter((a) => !closed.has(a.version_id)), ...rows(so)].map((x) => x.participant_id as string));
}

/**
 * بنود لجانه التي يرأسها ولم يُكتب ملخصها بعد: يكتب الرئيس ما يقرؤه المشارك، فيبقى لا يعرف صاحبها حتى يكتبه. للهوية وحدها:
 * المسيرة وتقييمات غيره تُفتح لسائر المحكّمين بالإغلاق كما كانت (independentPids). تعذّر القراءة يرمي 503
 */
export async function chairPids(expertId: string, pid: string | null = null): Promise<Set<string>> {
  const strict = (r: any): Row[] => { if (r.error) { if (absent(r.error)) return []; throw busy(); } return (r.data || []) as Row[]; };
  const mine = strict(await db.from('panel_members').select('cohort_id').eq('expert_id', expertId).eq('status', 'accepted'));
  const ids = [...new Set(mine.map((x) => x.cohort_id as string))];
  if (!ids.length) return new Set();
  const [settings, members, cohorts] = (await Promise.all([
    db.from('cohort_panels').select('*').in('cohort_id', ids), db.from('panel_members').select('*').in('cohort_id', ids), db.from('cohorts').select('id, advisor_expert_id').in('id', ids)])).map(strict);
  const chaired = ids.filter((id) => resolveChair(settings.find((s) => s.cohort_id === id) || null, members.filter((m) => m.cohort_id === id), cohorts.find((c) => c.id === id) || null) === expertId);
  if (!chaired.length) return new Set();
  const q = db.from('panel_assignments').select('participant_id, version_id').in('cohort_id', chaired).neq('status', 'released');
  const list = strict(await (pid ? q.eq('participant_id', pid) : q));
  const { summarized } = await closedSet([...new Set(list.map((a) => a.version_id as string))]);
  return new Set(list.filter((a) => !summarized.has(a.version_id)).map((a) => a.participant_id as string));
}

/**
 * حدّا الحجب عند هذا الخبير في مسارات الفريق، مصدر واحد للقائمة والتنزيل والوثيقة والإجراءات الجماعية وصندوقه:
 * independent: لا يصله تقييم غيره. nameless: ولا هوية صاحب العمل، إلا من يعرفه بصفة إرشاد (guidedScope) فاسمه عنده كما كان.
 * من يقرّر المبادرة خارج الحدّين، ويستثنيه المستدعي. تعذّر القراءة يرمي، فلا يُفترض أنه غير محجوب
 */
export async function blindScope(expertId: string, pid: string | null = null): Promise<{ independent: Set<string>; nameless: Set<string> }> {
  const [independent, chair] = await Promise.all([independentPids(expertId, pid), chairPids(expertId, pid)]);
  const all = [...new Set([...independent, ...chair])];
  if (!all.length) return { independent, nameless: new Set() };
  const { guidedScope } = await import('./advisor.ts');
  const g = await guidedScope(expertId);
  return { independent, nameless: new Set(all.filter((id) => !g.advisor.has(id) && !g.assigned.has(id))) };
}

/** xp.panel-items {page, cohort, status, due, sort}: بنوده هو بصفحات بلا سقف، ورأس التقدم، وما ينتظر ملخصه إن كان رئيسًا */
export async function xpPanelItems(e: any, b: Body = {}) {
  const r: any = await db.from('panel_assignments').select('*').eq('expert_id', e.id).order('due_date');
  if (r.error) { if (absent(r.error)) return { success: true, items: [], page: 1, pages: 1, total: 0, progress: progressLine([]), cohorts: [], summaries: [] }; throw busy(); }
  const as = rows(r);
  const now = Date.now();
  const cohortsMine = await myCohorts(e);
  // رئاسة اللجنة: يُحسب لكل دفعة عند القراءة (resolveChair) ولا يُخزَّن
  const chairOf = new Set<string>();
  // الدفعات معًا لا واحدة بعد أخرى (أداء لوحة الخبير)
  await Promise.all(cohortsMine.map(async (c) => {
    const [s, m] = await Promise.all([PN.getPanel(c.id), PN.listMembers(c.id)]);
    if (m.length && resolveChair(s, m, c) === e.id) chairOf.add(c.id);
  }));
  // ما أُغلق في دفعات رئاسته (ولو لم يُسند إليه) ينتظر ملخصه
  const chairVersions: Row[] = chairOf.size ? rows(await db.from('panel_assignments').select('participant_id, version_id, cohort_id').in('cohort_id', [...chairOf])) : [];
  const versions = [...new Set([...as.map((a) => a.version_id), ...chairVersions.map((a) => a.version_id)])] as string[];
  const { closed, summarized, closedAt } = await closedSet(versions);
  const ownIds = as.map((a) => a.assessment_id).filter(Boolean);
  // الاسم المحايد وحده: اسم المشارك وجهته لا يُقرآن أصلًا في مسار التحكيم
  const [names, own]: any[] = await Promise.all([
    panelNames([...as, ...chairVersions].map((a) => a.cohort_id)),
    ownIds.length ? db.from('capstone_assessments').select('id, score').in('id', ownIds).eq('author', email(e)) : { data: [] },
  ]);
  const cohortName = new Map(cohortsMine.map((c) => [c.id, c.name]));
  const ownBy = new Map(rows(own).map((x) => [x.id, x]));
  const all = as.map((a) => judgeItem(a, {
    name: names(a.cohort_id, a.participant_id), cohort: cohortName.get(a.cohort_id) || '',
    closed: closed.has(a.version_id), own: ownBy.get(a.assessment_id), chair: chairOf.has(a.cohort_id), summary: summarized.has(a.version_id), now,
  }));
  const seen = new Set<string>();
  const summaries = chairVersions.filter((v) => closed.has(v.version_id) && !summarized.has(v.version_id) && !seen.has(v.version_id) && seen.add(v.version_id))
    .map((v) => ({ version_id: v.version_id, name: names(v.cohort_id, v.participant_id), cohort_id: v.cohort_id || null, cohort: cohortName.get(v.cohort_id) || '', closed_at: closedAt.get(v.version_id) || null }));
  const page = pageItems(all, { cohort: b.cohort ? String(b.cohort) : '', status: b.status ? String(b.status) : '', due: b.due ? String(b.due) : '', sort: b.sort ? String(b.sort) : '', page: Number(b.page) || 1, size: Number(b.size) || undefined });
  return {
    success: true, ...page, progress: progressLine(all), summaries,
    // لكل دفعة ما لم يسلّمه فيها ومتأخره (من رأس التقدم نفسه)، فمرشح الدفعة في الصندوق يغيّر العدد معه
    cohorts: [...new Set(all.map((i) => i.cohort_id).filter(Boolean))].map((id) => { const p = progressLine(all.filter((i) => i.cohort_id === id)); return { id, name: cohortName.get(id as string) || '', open: p.open, late: p.late }; }),
  };
}

/** xp.panel-open {id, no_conflict}: إقرار عدم التضارب مرة، وأول فتح، ثم الوثيقة والمعيار. لا شيء عن الزملاء */
export async function xpPanelOpen(e: any, b: Body) {
  const a = await mine(e, b.id);
  if (a.status === 'released') throw new Fail(PANEL_AR.notOpen, 409, 'released');
  if (!a.no_conflict_at) {
    if (b.no_conflict !== true) throw new Fail(PANEL_AR.coiNeeded, 409, 'coi');
    await db.from('panel_assignments').update({ no_conflict_at: new Date().toISOString() }).eq('id', a.id).is('no_conflict_at', null);
    await audit('expert', email(e), 'panel.no-conflict', 'panel_assignments', a.id, null, { version_id: a.version_id });
  }
  await PN.markOpened(a.id, e.id);
  const { expertDoc, reviewRubricFor } = await import('./capstone.ts');
  const { docTicket } = await import('./pdf-ticket.ts');
  // الوثيقة وتذكرة ملفها بعد إسقاط ما يخص تقييم غيره وهوية صاحبها (blindJudgeDoc)، فلا يصلان في الرد ولا في الملف
  const [raw, name, rubric] = await Promise.all([expertDoc(a.participant_id), panelNameOf(a.participant_id, a.cohort_id || null), reviewRubricFor(a.participant_id)]);
  // قد يكون المحكّم مستشار صاحبها: لا مستوى في الوثيقة قبل قراءة دليله
  const doc = blindJudgeDoc(await isLevelHidden(a.participant_id) ? hideDocLevels(raw) : raw, name);
  // تقييمه هو إن سلّم من قبل (للتعديل قبل الإغلاق)، لا تقييم غيره
  const own: any = a.assessment_id ? await db.from('capstone_assessments').select('scores, notes, note').eq('id', a.assessment_id).eq('author', email(e)).maybeSingle() : { data: null };
  return {
    success: true, id: a.id, name, state: a.status === 'submitted' ? 'submitted' : 'open', due_date: a.due_date, doc, pdf: await docTicket(`expert-${e.id}`, doc), rubric,
    mine: own?.data ? { scores: own.data.scores || {}, notes: own.data.notes || {}, note: own.data.note || '' } : null,
  };
}

/** xp.panel-submit {id, scores, notes, note}: تقييم المحكّم المستقل. صف expert بصفة panel على النسخة المسندة، لا يمس قرار الوثيقة */
export async function xpPanelSubmit(e: any, b: Body) {
  const a = await mine(e, b.id);
  if (a.status === 'released') throw new Fail(PANEL_AR.notOpen, 409, 'released');
  if (!a.no_conflict_at) throw new Fail(PANEL_AR.coiNeeded, 409, 'coi');
  await refuseOwn(e.email, a.participant_id);
  // إقرار الموجز يسبق التسليم (التصور: «طابع زمني واحد»). مسار اللجنة وحده: المراجعة العادية لا تمر من هنا
  if (!(await briefAcked(e, a.cohort_id))) throw new Fail(PANEL_AR.briefNeeded, 409, 'brief_ack');
  const { closed } = await closedSet([a.version_id]);
  if (closed.has(a.version_id)) throw new Fail(PANEL_AR.notOpen, 409, 'closed');
  const { reviewRubricFor } = await import('./capstone.ts');
  const rubric = await reviewRubricFor(a.participant_id);
  let clean: { scores: any; notes: any };
  try { clean = cleanRubric(b.scores, b.notes, rubric); } catch (x) { throw new Fail((x as Error).message, 400, 'rubric'); }
  const keys = new Set(rubric.map((r: any) => r.key));
  const scores = Object.fromEntries(Object.entries(clean.scores).filter(([k]) => keys.has(k)));
  const score = aggregate([{ kind: 'expert', assignment_id: a.id, scores }], rubric).score;
  const row = assessmentRow({ participantId: a.participant_id, versionId: a.version_id, kind: 'expert', decision: 'accept', scores, notes: clean.notes,
    note: String(b.note || '').trim().slice(0, 3000) || null, score, rubric, scale: DOC_SCALE_ID, by: email(e), as: PANEL_ROLE });
  const ins: any = await db.from('capstone_assessments').insert(row).select('id');
  if (ins.error) throw new Fail('تعذّر حفظ تقييمك الآن، حاول بعد قليل', 503, 'busy');
  // الربط بمعرّفي الإسناد والصف المكتوب للتو (لا «أحدث صف للكاتب»)، وتعذّره بعد الكتابة تصلحه النبضة (reconcileOrphans)
  const aid = ((Array.isArray(ins.data) ? ins.data[0] : ins.data) as any)?.id || null;
  const linked = await PN.linkSubmission(a.participant_id, a.version_id, email(e), aid ? { assignmentId: a.id, assessmentId: aid } : null);
  if (!linked) throw new Fail(PANEL_AR.notOpen, 409, 'stale');
  return { success: true, message: PANEL_AR.sent };
}

/** xp.panel-release {id, reason: cannot|conflict}: يعيد البند إلى المجمع */
export async function xpPanelRelease(e: any, b: Body) {
  const reason = String(b.reason || '');
  if (!PANEL_JUDGE_RELEASE.includes(reason)) throw new Fail('اختر السبب', 400, 'reason');
  const a = await mine(e, b.id);
  if (!(await PN.release(email(e), 'expert', a.id, reason))) throw new Fail(PANEL_AR.notOpen, 409, 'state');
  return { success: true };
}

/** xp.panel-summary {version_id, text}: ملخص اللجنة من رئيسها وحده بعد الإغلاق. صف panel_summary (الأحدث يغلب) */
export async function xpPanelSummary(e: any, b: Body) {
  if (!isUuid(b.version_id)) throw new Fail('البند مطلوب', 400, 'version');
  const versionId = String(b.version_id);
  const r: any = await db.from('panel_assignments').select('participant_id, cohort_id').eq('version_id', versionId).limit(1);
  if (r.error) { if (absent(r.error)) throw new Fail(PANEL_AR.notChair, 403, 'not_chair'); throw busy(); }
  const a = rows(r)[0];
  if (!a?.cohort_id) throw new Fail(PANEL_AR.notChair, 403, 'not_chair');
  const [s, m, c]: any[] = await Promise.all([PN.getPanel(a.cohort_id), PN.listMembers(a.cohort_id), db.from('cohorts').select('id, advisor_expert_id').eq('id', a.cohort_id).maybeSingle()]);
  if (resolveChair(s, m, c.data || null) !== e.id) throw new Fail(PANEL_AR.notChair, 403, 'not_chair');
  await refuseOwn(e.email, a.participant_id);
  const { closed } = await closedSet([versionId]);
  if (!closed.has(versionId)) throw new Fail(PANEL_AR.notClosed, 409, 'not_closed');
  const t = cleanSummary(b.text);
  if ('error' in t) throw new Fail(t.error as string, 400, 'text');
  const row = assessmentRow({ participantId: a.participant_id, versionId, kind: 'panel', decision: 'panel_summary', note: t.text, rubric: [], scale: DOC_SCALE_ID, by: email(e), as: PANEL_ROLE });
  const ins: any = await db.from('capstone_assessments').insert(row);
  if (ins.error) throw new Fail('تعذّر حفظ الملخص الآن، حاول بعد قليل', 503, 'busy');
  await audit('expert', email(e), 'panel.summary', 'capstone_versions', versionId, null, { length: t.text!.length });
  const { panelNote } = await import('./panel-notes.ts');
  await panelNote(e.id, panelRef.summary(versionId), 'summary_done', { name: await panelNameOf(a.participant_id, a.cohort_id) });
  return { success: true, message: PANEL_AR.summarySaved };
}
