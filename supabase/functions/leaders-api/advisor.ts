// ════════════════════════════════════════════════════════════════
// المستشار الأساسي: يصله ما يسلّمه مشاركو دفعته، ويقيّمه من بوابة الخبير
// ════════════════════════════════════════════════════════════════
// المصدر: cohorts.advisor_expert_id للدفعة، وcohort_groups.advisor_expert_id لمجموعة داخلها (الأخص يغلب).
// الدفعة تُعرف من المشارك (cohortOf)، فتغيير المستشار
// ينقل إليه المعلّق فورًا. الإدارة ترى كل شيء وتقيّم أيضًا (reviewed_by يسجّل من قيّم).
import { all, allFor, db, Fail } from './core.ts';
import { cohortOf } from './programs.ts';
import { reviewBulkBy, reviewSubmissionBy } from './admin.ts';
import { advisedParticipantIds, currentGroupLinks, advisorCohortParticipantIds, advisorSource, journeyApproved, pickCohort, referralReason } from './logic.js';
import { fallbackAdvisorId, fallbackExpert } from './fallback-advisor.ts';
import { missingColumn } from './missing-column.ts';
import { isCounted, listed } from './counting.ts';
import { initiativeReviewer, isGateModel, READ_CAP } from './model-review.js';

type Body = Record<string, any>;

const BUSY = 'تعذّر تحديد مستشار المشارك الآن، حاول بعد قليل';
// journey-guard: قراءة خام بالمعرّفات، والمستدعيان يمرّران الناتج بـjourneyApproved قبل أي صلاحية
async function expertsByIds(want: string[]) {
  const { data, error } = await db.from('experts').select('id, full_name, email, status, roles').in('id', want);
  if (error) throw new Fail(BUSY, 503, 'busy');
  return (data || []) as any[];
}

// خبير مجموعة المشارك في دفعته، إن عُيّن (العمود مطبّق منذ 2026-11-10). خطأ القراءة يوقف الطلب ولا يُفترض مستشار
// الدفعة بدله: من يقيّم المشارك قرار صلاحية، فلا يُحسم بتخمين
async function groupAdvisorId(cohortId: string | null | undefined, participantId: string | null | undefined): Promise<string | null> {
  if (!cohortId || !participantId) return null;
  const { data, error } = await db.from('cohort_group_members').select('cohort_groups(advisor_expert_id)').eq('cohort_id', cohortId).eq('participant_id', participantId).maybeSingle();
  if (error) throw new Fail('تعذّر تحديد مستشار المشارك الآن، حاول بعد قليل', 503, 'busy');
  return (data as any)?.cohort_groups?.advisor_expert_id || null;
}

// المستشار الفعلي للمشارك (effectiveAdvisorId): خبير مجموعته إن عُيّن وكان معتمدًا، وإلا مستشار دفعته الأساسي.
// حساب العرض بلا مستشار: دفعته الافتراضية هي المفتوحة الحقيقية، ومستشارها خبير حقيقي لا يصله بريد عن مشارك غير موجود
// (تسليم نموذج، طلب توجيه) ولا يقيّم تسليمه، ولا يظهر اسمه في عرض الورشة (server-sec-5)
export async function advisorOf(p: { id: string; organization_id?: string | null; is_demo?: boolean | null }) {
  if (p.is_demo) return null;
  const { cohort } = await cohortOf(p);
  const c: any = cohort;
  // تعذّر قراءة المجموعة يرمي 503 هنا قبل أي احتياطي: المجهول لا يُحال إلى المشرف الافتراضي
  const ids = { group: await groupAdvisorId(c?.id, p.id), cohort: c?.advisor_expert_id || null };
  const want = [ids.group, ids.cohort].filter(Boolean) as string[];
  // خدمة الرحلة وحدها (journeyApproved): عضو اللجنة بلا دور لا يكون مستشار أحد ولو بقي معيَّنًا
  // تعذّر قراءة الخبراء يرمي 503: لا يُنزل إلى المشرف الافتراضي لأن القراءة فشلت
  const approved = want.length ? (await expertsByIds(want)).filter(journeyApproved) : [];
  const real = advisorSource(ids, approved.map((e: any) => e.id));
  if (real.id) return approved.find((e: any) => e.id === real.id) || null;
  // المستوى الثالث: المشرف الافتراضي المعتمد، بالصلاحية كاملة (قرار المالك). via يميّزه في العرض
  const fb = await fallbackExpert();
  return fb ? { ...fb, via: 'fallback' } : null;
}

// advisorOf لمشاركين كثيرين بقراءات معدودة (الملخص اليومي وقائمة «للقراءة»): الدفعات مرة، والإلحاقات وأعضاء المجموعات
// بمعرّفات المشاركين بصفحات، والخبراء مرة. القاعدة نفسها: الدفعة بـpickCohort كما في cohortOf، وخبير المجموعة في تلك الدفعة،
// ثم effectiveAdvisorId على المعتمدين. يعيد Map معرّف المشارك ← خبيره أو null (بلا مستشار). من تعذّر تحديده يغيب عن الخريطة
// (تعذّر قراءة المجموعات كتعذّرها في groupAdvisorId: لا يُفترض مستشار الدفعة بدله)، فيعامله المستدعي كمجهول
export async function advisorsOf(ps: { id: string; organization_id?: string | null; is_demo?: boolean | null }[]) {
  const r = await resolveAdvisors(ps);
  return new Map([...r.entries()].map(([pid, x]) => [pid, x.expert]));
}

// قلب advisorsOf: لكل مشارك خبيره (أو null) ودفعته الفعلية، فيعدّ الملخص والتغطية بالدفعة من المصدر نفسه.
// تقرؤه «نظرة المشرف» (supervisor.ts) لمحكّم كل مشارك ودفعته
// whole: ps هي المجموعة كلها تقريبًا (قائمة المبادرات للإدارة)، فتُقرأ الإلحاقات والمجموعات كاملة بصفحات من 1000 بدل دفعات
// من 150 معرّفًا: عدد القراءات لا يكبر بعدد المشاركين (المرحلة 3). النتيجة نفسها: ما لا يخص ps لا يُقرأ منه شيء
export async function resolveAdvisors(ps: { id: string; organization_id?: string | null; is_demo?: boolean | null }[], { whole = false }: { whole?: boolean } = {}) {
  // cohort: صف الدفعة نفسه (pickCohort كما في cohortOf)، فلا يعيد المستدعي قراءتها (قائمة المبادرات، المرحلة 3)
  const out = new Map<string, { expert: any; cohort_id: string | null; reason?: string | null; cohort?: any }>();
  const live = new Map<string, any>();
  for (const p of ps) { if (!p?.id) continue; if (p.is_demo) out.set(p.id, { expert: null, cohort_id: null }); else live.set(p.id, p); }
  if (!live.size) return out;
  const ids = whole ? null : [...live.keys()];
  const [cohorts, enrollments, members] = await Promise.all([
    // الدفعات والإلحاقات تحدد المستوى نفسه: تعذّرها يرمي 503 ولا يُحسب أحد على المشرف الافتراضي بقراءة فاشلة
    db.from('cohorts').select('*').then((r: any) => { if (r.error) throw new Fail(BUSY, 503, 'busy'); return r.data || []; }),
    allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id')).catch(() => { throw new Fail(BUSY, 503, 'busy'); }),
    allFor(ids, () => db.from('cohort_group_members').select('participant_id, cohort_id, cohort_groups(advisor_expert_id)').order('participant_id')).then((d) => d, () => null),
  ]);
  const memberOf = new Map<string, any>();
  for (const m of members || []) if (!memberOf.has(`${m.participant_id}|${m.cohort_id}`)) memberOf.set(`${m.participant_id}|${m.cohort_id}`, m);
  const enrBy = new Map<string, any[]>();
  for (const e of enrollments) (enrBy.get(e.participant_id) || enrBy.set(e.participant_id, []).get(e.participant_id)!).push(e);
  const pairs = new Map<string, { group: string | null; cohort: string | null; cohort_id: string | null; org?: string | null; row?: any }>();
  for (const [pid, p] of live) {
    const { cohort } = pickCohort({ enrollments: enrBy.get(pid) || [], cohorts, organizationId: (p.organization_id || null) as any }) as any;
    const cohortAdv = cohort?.advisor_expert_id || null;
    if (members === null) {
      // تعذّر قراءة المجموعات: مجهول لمن قد يكون له خبير مجموعة (أي من في دفعة)، كما يرمي advisorOf
      if (cohort?.id) continue;
      pairs.set(pid, { group: null, cohort: cohortAdv, cohort_id: null, org: null, row: cohort || null });
      continue;
    }
    const m = cohort?.id ? memberOf.get(`${pid}|${cohort.id}`) || null : null;
    pairs.set(pid, { group: m?.cohort_groups?.advisor_expert_id || null, cohort: cohortAdv, cohort_id: cohort?.id || null, org: cohort?.organization_id || null, row: cohort || null });
  }
  // المشرف الافتراضي يُقرأ مرة للجميع، وتعذّره يرمي (المستدعي يعامل الكل كمجهول) ولا يُفترض «بلا أحد»
  const fbId = await fallbackAdvisorId();
  const want = [...new Set([...[...pairs.values()].flatMap((x) => [x.group, x.cohort]), fbId].filter(Boolean))] as string[];
  const experts = want.length ? await expertsByIds(want) : [];
  const approved = experts.filter(journeyApproved);
  const okIds = approved.map((e: any) => e.id);
  for (const [pid, x] of pairs) {
    const r = advisorSource(x, okIds, fbId);
    const e = r.id ? approved.find((a: any) => a.id === r.id) : null;
    out.set(pid, { expert: e ? (r.via === 'fallback' ? { ...e, via: 'fallback' } : e) : null, cohort_id: x.cohort_id, reason: e ? referralReason(r.via, { organization_id: x.org }) : null, cohort: x.row ?? null });
  }
  return out;
}

// ════════════════════════════════════════════════════════════════
// مراجع المبادرة: المستوى الرابع والأعلى لمراجعة وثيقة المبادرة وحدها (قرار المالك 2026-12-04)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد لمن يراجع المبادرة ويقرر فيها ويصله إشعارها: المُسنَد صراحة (capstones.reviewer_expert_id) إن كان معتمدًا
// للرحلة، وإلا advisorOf كما هو. الإرشاد والرحلة والمجموعات والجلسات تبقى على advisorOf. القاعدة الخالصة في initiativeReviewer.
// قبل الترحيل (العمود غائب): لا إسناد، والمراجع الافتراضي كما كان. وتعذّر القراءة غيره يرمي 503: الصلاحية لا تُحسم بتخمين
const REVIEWER_BUSY = 'تعذّر تحديد مراجع المبادرة الآن، حاول بعد قليل';
async function assignedReviewerIds(ids: string[] | null): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  // المُسنَدة قليلة: صفوفها وحدها (reviewer_expert_id غير فارغ) بصفحات، ومقيدة بالمعرّفات حين تُعطى
  const parts = ids ? Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => ids.slice(i * 150, i * 150 + 150)) : [null];
  for (const part of parts) {
    for (let from = 0; ; from += 1000) {
      let q = db.from('capstones').select('participant_id, reviewer_expert_id').not('reviewer_expert_id', 'is', null);
      if (part) q = q.in('participant_id', part);
      const { data, error } = await q.order('participant_id').range(from, from + 999);
      if (error) { if (missingColumn(error)) return out; throw new Fail(REVIEWER_BUSY, 503, 'busy'); }
      for (const r of (data || []) as any[]) if (r.reviewer_expert_id) out.set(r.participant_id, r.reviewer_expert_id);
      if ((data || []).length < 1000) break;
    }
  }
  return out;
}
// المعتمدون للرحلة من المعرّفات المُسنَدة (journeyApproved)، فالمُسنَد الذي رُفعت عنه الخدمة يُرجع إلى الافتراضي
async function approvedById(want: string[]) {
  return new Map((want.length ? await expertsByIds([...new Set(want)]) : []).filter(journeyApproved).map((e: any) => [e.id, e]));
}

/** مراجع مبادرة المشارك: المُسنَد المعتمد ثم advisorOf. التجريبي null كما في advisorOf */
export async function initiativeReviewerOf(p: { id: string; organization_id?: string | null; is_demo?: boolean | null }) {
  if (p.is_demo) return null;
  const id = (await assignedReviewerIds([p.id])).get(p.id);
  const assigned = id ? (await approvedById([id])).get(id) || null : null;
  return initiativeReviewer(assigned, assigned ? null : await advisorOf(p));
}

/** initiativeReviewerOf لمشاركين كثيرين بقراءات معدودة: resolveAdvisors نفسه، ثم المُسنَد المعتمد فوقه. الشكل نفسه
 *  (expert وcohort_id وreason وcohort)، ومعه default: مراجع المستشار الافتراضي حين يغلبه المُسنَد (للعرض). المجهول يغيب كما هو */
// opts.assigned: الإسناد المقروء مع صفوف الوثائق عند المستدعي (قائمة المبادرات)، فلا يُعاد قراءته
export async function initiativeReviewersOf(ps: { id: string; organization_id?: string | null; is_demo?: boolean | null }[], opts: { whole?: boolean; assigned?: Map<string, string> } = {}) {
  const base = await resolveAdvisors(ps, opts);
  const live = ps.filter((p) => p?.id && !p.is_demo).map((p) => p.id);
  if (!live.length) return base as Map<string, { expert: any; cohort_id: string | null; reason?: string | null; cohort?: any; default?: any }>;
  const want = new Set(live);
  const ids = opts.assigned ?? await assignedReviewerIds(opts.whole ? null : live);
  const ok = await approvedById([...ids.entries()].filter(([pid]) => want.has(pid)).map(([, e]) => e));
  const out = new Map<string, { expert: any; cohort_id: string | null; reason?: string | null; cohort?: any; default?: any }>(base);
  for (const [pid, eid] of ids) {
    const e = want.has(pid) ? ok.get(eid) : null;
    if (!e) continue;
    const x: any = out.get(pid) || { cohort_id: null };
    out.set(pid, { ...x, expert: initiativeReviewer(e, null), reason: null, default: x.expert });
  }
  return out;
}
export async function initiativeReviewerMap(ps: { id: string; organization_id?: string | null; is_demo?: boolean | null }[]) {
  return new Map([...(await initiativeReviewersOf(ps)).entries()].map(([pid, x]) => [pid, x.expert]));
}

/** نطاق الخبير في المبادرات: مشاركوه (myParticipantIds) إلا من أُسندت مبادرته إلى غيره، ومعهم من أُسندت إليه هو.
 *  قائمة xp.capstones والإجراء الجماعي و«للقراءة». المُسنَد غير المعتمد لا يُحتسب (يبقى للمستشار الافتراضي) */
// journey-guard: نطاق xp.capstones وxp.capstones-bulk و«للقراءة»، ومستدعوها خلف حارس الرحلة؛ والمُسنَد يُحتسب بـapprovedById (journeyApproved)
export async function myInitiativeParticipantIds(expertId: string, mine?: string[]) {
  const [own, ids] = await Promise.all([mine ? Promise.resolve(mine) : myParticipantIds(expertId), assignedReviewerIds(null)]);
  if (!ids.size) return own;
  const ok = await approvedById([...ids.values()]);
  const out = new Set(own.filter((pid) => { const a = ids.get(pid); return !a || !ok.has(a) || a === expertId; }));
  if (ok.has(expertId)) for (const [pid, a] of ids) if (a === expertId) out.add(pid);
  return [...out];
}

// تغطية المشرف الافتراضي الآن: من يصلهم عبر المستوى الثالث، وعددهم في كل دفعة، ومن لا يصل أحدًا (بلا محكّم ولا احتياطي).
// المجهول (تعذّر قراءة المجموعات) يغيب عن الخريطة فلا يُحسب في أي منها
export async function fallbackCoverage() {
  const people = await all((f, t) => listed(db.from('participants').select('id, organization_id, is_demo')).order('id').range(f, t), 'تعذّر قراءة المشاركين الآن، حاول بعد قليل');
  const map = people.length ? await resolveAdvisors(people) : new Map();
  const covered: string[] = [], nobody: string[] = [];
  const byCohort = new Map<string, number>();
  // دفعة بلا محكّم كاملةً: فيها مشاركون، ولا أحد منهم له محكّم صريح (كلهم على المشرف العام أو بلا أحد). لعدّاد صفحة الصحة
  const seen = new Set<string>(), judged = new Set<string>();
  // ومن لا يصل أحدًا لكل دفعة (المفتاح '' لمن بلا دفعة): به تسمّي صحة المنصة أين يُعيَّن المحكّم، بلا أسماء أشخاص
  const nobodyByCohort = new Map<string, number>();
  // ودفعة كل منهم بمعرّفه ('' بلا دفعة): بها تُعدّ بطاقاتهم المسلّمة بلا مراجع لكل دفعة (system.ts، المرحلة ج2)
  const nobodyCohort = new Map<string, string>();
  for (const [pid, x] of map) {
    if (x.cohort_id) { seen.add(x.cohort_id); if (x.expert && x.expert.via !== 'fallback') judged.add(x.cohort_id); }
    if (x.expert?.via === 'fallback') { covered.push(pid); if (x.cohort_id) byCohort.set(x.cohort_id, (byCohort.get(x.cohort_id) || 0) + 1); }
    else if (!x.expert) { nobody.push(pid); nobodyCohort.set(pid, x.cohort_id || ''); nobodyByCohort.set(x.cohort_id || '', (nobodyByCohort.get(x.cohort_id || '') || 0) + 1); }
  }
  return { covered, nobody, byCohort, nobodyByCohort, nobodyCohort, cohortsWithoutJudge: [...seen].filter((c) => !judged.has(c)) };
}

// أسباب الإحالة لمشاركين بأعيانهم (م3): من مستوى advisorSource نفسه، فمن يحكّمه المشرف العام صراحة ليس محالًا إليه.
// المجهول يغيب، والتجريبي null، وتعذّر القراءة يرمي 503 (resolveAdvisors)
export async function referralsFor(ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  // counting-exempt: جهة المشارك ووسمه التجريبي لتحديد مستواه، لا عدّ
  const { data, error } = await db.from('participants').select('id, organization_id, is_demo').in('id', ids);
  if (error) throw new Fail(BUSY, 503, 'busy');
  for (const [pid, x] of await resolveAdvisors((data || []) as any[])) if (x.reason) out.set(pid, x.reason);
  return out;
}

export async function fallbackParticipantIds(): Promise<string[]> {
  return (await fallbackCoverage()).covered;
}

// تسليم نموذج: البطاقة (البوابة) تُبلَّغ فورًا لمراجعها، وما عداها يدخل الملخص اليومي (model-digest.ts) بدل بريد لكل تسليم
export async function notifySubmission(p: any, m: { id: string; key?: string; title_ar: string }) {
  if (!isGateModel(m.key)) return { sent: false, digest: true };
  const { notifyGate } = await import('./model-digest.ts');
  return { ...(await notifyGate(p, m.title_ar, m.id)), digest: false };
}

// دفعات هذا الخبير بصفته مستشارها الأساسي
export async function advisorCohorts(expertId: string) {
  // كل الأعمدة (لا قائمة صريحة) حتى لا يُفشل عمود لم يُرحَّل بعد القراءة
  const { data } = await db.from('cohorts').select('*').eq('advisor_expert_id', expertId);
  return data || [];
}

// مشاركو الدفعات التي هو مستشارها
// journey-guard: المصدر نفسه بمعرّف الخبير، وكل مستدعٍ له يمر بـjourneyApproved أو requireJourney (اختبار الحارس)
export async function myParticipantIds(expertId: string) {
  const { data: cohorts } = await db.from('cohorts').select('id, organization_id, is_default').eq('advisor_expert_id', expertId);
  // ليس مستشار دفعة: قد يكون خبير مجموعة في دفعة غيره
  if (!cohorts?.length) return withFallback(expertId, await groupScoped(expertId, [], []));
  // من لم يُسجَّل في دفعة صراحةً ينتمي لدفعة جهته أو للمفتوحة (cohortOf). كان يُتحقق لكل مرشح بقراءتين متتابعتين
  // (2N رحلة في كل تحميل للوحة الخبير وكل إجراء فيها)؛ الآن ثلاث قراءات بصفحات، والقاعدة نفسها في الذاكرة
  const orgs = [...new Set(cohorts.map((c: any) => c.organization_id).filter(Boolean))] as string[];
  const open = cohorts.some((c: any) => !c.organization_id && c.is_default);
  const msg = 'تعذّر قراءة مشاركي دفعاتك الآن، حاول بعد قليل';
  const [allCohorts, enrollments, candidates] = await Promise.all([
    all((f, t) => db.from('cohorts').select('*').order('id').range(f, t), msg),
    all((f, t) => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id').range(f, t), msg),
    open || orgs.length
      ? all((f, t) => { const q = listed(db.from('participants').select('id, organization_id')); return (open ? q : q.in('organization_id', orgs)).order('id').range(f, t); }, msg)
      : Promise.resolve([] as any[]),
  ]);
  const ids = advisorCohortParticipantIds(cohorts, allCohorts, enrollments, candidates);
  return withFallback(expertId, await groupScoped(expertId, ids, cohorts.map((c: any) => c.id)));
}

// المشرف الافتراضي: ومعه من يغطيهم بالمستوى الثالث، من مصدر advisorsOf نفسه (fallbackCoverage)، لا قائمة ثانية
async function withFallback(expertId: string, own: string[]) {
  const fb = await fallbackAdvisorId();
  if (!fb || fb !== expertId) return own;
  return [...new Set([...own, ...(await fallbackParticipantIds())])];
}

// يطبّق خبير المجموعة على قائمة مشاركي دفعاته: يخرج من له خبير مجموعة معتمد غيره، ويضيف أعضاء مجموعاته هو.
// خطأ القراءة يوقف الطلب: إعادة القائمة كما هي كانت توسّع صلاحية الخبير على أعضاء مجموعات لغيره.
async function groupScoped(expertId: string, cohortIds: string[], myCohorts: string[]) {
  const [mine, inMyCohorts] = await Promise.all([
    db.from('cohort_groups').select('id, advisor_expert_id').eq('advisor_expert_id', expertId),
    myCohorts.length ? db.from('cohort_groups').select('id, advisor_expert_id').in('cohort_id', myCohorts).not('advisor_expert_id', 'is', null) : Promise.resolve({ data: [] as any[], error: null }),
  ]);
  if (mine.error || inMyCohorts.error) throw new Fail('تعذّر قراءة مجموعاتك الآن، حاول بعد قليل', 503, 'busy');
  const groups = new Map<string, string>();
  for (const g of [...(mine.data || []), ...(inMyCohorts.data || [])]) groups.set(g.id, g.advisor_expert_id);
  if (!groups.size) return cohortIds;
  const [lk, { data: ex }] = await Promise.all([
    db.from('cohort_group_members').select('participant_id, cohort_id, group_id').in('group_id', [...groups.keys()]),
    db.from('experts').select('id, status, roles').in('id', [...new Set(groups.values())]),
  ]);
  if (lk.error) throw new Fail('تعذّر قراءة مجموعاتك الآن، حاول بعد قليل', 503, 'busy');
  const raw = (lk.data || []) as any[];
  // عضو دفعته الفعلية غير دفعة مجموعته (نُقل عنها) لا يُحسب لخبيرها (currentGroupLinks)
  const pids = [...new Set(raw.map((l) => l.participant_id))];
  const busy = () => { throw new Fail('تعذّر قراءة مجموعاتك الآن، حاول بعد قليل', 503, 'busy'); };
  const [allCohorts, enrollments, people] = pids.length
    ? await Promise.all([
      all((f, t) => db.from('cohorts').select('*').order('id').range(f, t)).catch(busy),
      allFor(pids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id')).catch(busy),
      // counting-exempt: جهات أعضاء مجموعات الخبير لحساب دفعتهم الفعلية، لا عدّ
      allFor(pids, () => db.from('participants').select('id, organization_id').order('id'), 'id').catch(busy),
    ])
    : [[], [], []];
  const links = currentGroupLinks(raw, { enrollments, cohorts: allCohorts, participants: people });
  const approved = (ex || []).filter(journeyApproved).map((e: any) => e.id);
  return advisedParticipantIds(expertId, cohortIds, links.map((l: any) => ({ participant_id: l.participant_id, advisor_expert_id: groups.get(l.group_id) || null })), approved);
}

export async function reviews(e: any) {
  // خدمة الرحلة وحدها: الإسناد القديم في cohorts لا يفتح تسليمات المشاركين لمن رُفعت عنه
  if (!journeyApproved(e)) return { success: true, items: [], advisor: false };
  const ids = await myParticipantIds(e.id);
  // وثائق المبادرات بنطاق مراجعها (myInitiativeParticipantIds): المُسنَدة إليه وإن لم يكن مستشار صاحبها، لا المُسنَدة لغيره
  const capIds = await myInitiativeParticipantIds(e.id, ids);
  if (!ids.length && !capIds.length) return { success: true, items: [], advisor: false };
  // كان الاستعلام يطلب learning_models.rubric، وهو عمود لا وجود له، فيفشل ويُبتلع خطؤه وتظهر القائمة فارغة دائمًا:
  // المستشار لا يرى ما ينتظر تقييمه. المعيار من labels.js (RUBRIC_SCALE) لا من القاعدة. وخطأ القراءة يُقال ولا يُبتلع.
  // H12/NEW-2: كان سقف المئتين صامتًا ويشمل المقروء والمعاد، فيُنقص ما ينتظر القراءة دون أن يُقال. الآن المنتظر وحده
  // (submitted) بعدد إجمالي دقيق، و«آخر ما قُرئ» قراءة مستقلة صغيرة؛ وإن قُطعت القائمة قالت الواجهة «يظهر X من N» (readCapAr)
  const sel = 'id, status, submitted_at, reviewed_at, reviewed_by, rating, feedback_ar, answers, participant_id, participants(full_name, organization_name), learning_models(key, title_ar, fields, capstone_sort)';
  const [pend, recent] = await Promise.all([
    db.from('model_submissions').select(sel, { count: 'exact' })
      .in('participant_id', ids).eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP),
    db.from('model_submissions').select(sel)
      .in('participant_id', ids).in('status', ['reviewed', 'returned']).order('reviewed_at', { ascending: false, nullsFirst: false }).limit(8),
  ]);
  if (pend.error || recent.error) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
  // وثيقة المبادرة المسلّمة بوابة في «للقراءة» (R2، القسم 11): كانت خارج الطابور، فلا تصل المستشار إلا ببريد قد يسقط
  const caps = await db.from('capstones').select('participant_id, status, submitted_at, revisions, participants(full_name, organization_name)', { count: 'exact' })
    .in('participant_id', capIds).eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP);
  if (caps.error) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
  // الأقدم تسليمًا أولًا فيبقى الأطول انتظارًا تحت السقف. والعددان من الأرقام (isCounted، C4): حساب الاختبار يُعرض ولا يُعدّ،
  // فيطابق «للقراءة» بندي model وcapstone في صندوق الخبير (expertQueue)
  const { data: flags, error: fErr } = await listed(db.from('participants').select('id, is_test').in('id', [...new Set([...ids, ...capIds])]));
  if (fErr) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
  const testAll = new Set((flags || []).filter((p: any) => !isCounted(p)).map((p: any) => p.id));
  const cnt = async (table: string, n: number | null) => {
    // لكل جدول نطاقه: البطاقات والنماذج بمشاركيه، والوثائق بنطاق المبادرات
    const testIds = (table === 'capstones' ? capIds : ids).filter((id) => testAll.has(id));
    if (!testIds.length) return n;
    const { count, error } = await db.from(table).select('participant_id', { count: 'exact', head: true }).in('participant_id', testIds).eq('status', 'submitted');
    if (error) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
    return n == null ? null : Math.max(0, n - (count || 0));
  };
  let [pendCounted, capsCounted] = await Promise.all([cnt('model_submissions', pend.count), cnt('capstones', caps.count)]);
  // ما أسنده الفريق إليه (review_owner = team، cardAction) خرج من قائمة المستشار. قراءة مستقلة: غياب العمود قبل الترحيل لا إسناد
  const teamIds = await teamOwnedIds(ids);
  const pendMine = (pend.data || []).filter((x: any) => !teamIds.has(x.id));
  const dropped = (pend.data || []).length - pendMine.length;
  if (dropped) { pend.count = pend.count == null ? null : Math.max(0, pend.count - dropped); pendCounted = pendCounted == null ? null : Math.max(0, pendCounted - dropped); }
  // بوابة المشرف العام (م3): كل منتظر يحمل سبب إحالته إن وصله بالمستوى الثالث، ومن يحكّمه صراحة بلا وسم
  const supervisor = (await fallbackAdvisorId()) === e.id;
  const ref = supervisor ? await referralsFor([...new Set([...pendMine, ...(caps.data || [])].map((x: any) => x.participant_id))]) : new Map();
  const tag = (x: any) => (ref.has(x.participant_id) ? { ...x, referred: ref.get(x.participant_id) } : x);
  const items = [...pendMine.map(tag), ...(recent.data || [])];
  const shown = pendMine.length;
  const capsShown = (caps.data || []).length;
  return { success: true, advisor: true, supervisor, items, capstones: (caps.data || []).map(tag),
    pending_total: pend.count ?? shown, pending_shown: shown, capstones_total: caps.count ?? capsShown,
    pending_counted: pendCounted ?? (pend.count ?? shown), capstones_counted: capsCounted ?? (caps.count ?? capsShown) };
}

async function teamOwnedIds(ids: string[]): Promise<Set<string>> {
  const { data, error } = await db.from('model_submissions').select('id').in('participant_id', ids).eq('status', 'submitted').eq('review_owner', 'team');
  if (error && !missingColumn(error)) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
  return new Set((data || []).map((r: any) => r.id));
}

export async function review(e: any, b: Body) {
  const { data: s } = await db.from('model_submissions').select('id, participant_id, model_id, participants(id, organization_id, is_demo)').eq('id', String(b.id || '')).maybeSingle();
  if (!s) throw new Fail('التسليم غير موجود', 404);
  if ((await teamOwnedIds([(s as any).participant_id])).has((s as any).id)) throw new Fail('أُسندت مراجعة هذه البطاقة إلى الفريق', 403);
  const adv = await advisorOf((s as any).participants);
  if (adv?.id !== e.id) throw new Fail('هذا التسليم ليس من دفعتك', 403);
  const out = await reviewSubmissionBy(e.email, 'system', b);
  return out;
}

// «قرأتها كلها»: التفويض نفسه في التقييم الواحد، مستشار المشارك الفعلي وحده
export async function reviewBulk(e: any, b: Body) {
  const { data: p } = await db.from('participants').select('id, organization_id, is_demo').eq('id', String(b.participant_id || '')).maybeSingle();
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const adv = await advisorOf(p as any);
  if (adv?.id !== e.id) throw new Fail('هذا المشارك ليس من دفعتك', 403);
  return reviewBulkBy(e.email, 'system', (p as any).id);
}

// مراجعة وثيقة المبادرة من بوابة الخبير (R2، القسم 11): المستشار الفعلي للمشارك وحده (advisorOf: خبير المجموعة يغلب مستشار
// الدفعة)، والقرار نفسه الذي تتخذه الإدارة (adminReview): إعادة بملاحظة أو قبول بالمعيار، ودرجة القبول تغذي مكون المشروع
export async function capstoneReview(e: any, b: Body) {
  if (!journeyApproved(e)) throw new Fail('هذا المشارك ليس من دفعتك', 403);
  const { data: p } = await db.from('participants').select('id, organization_id, is_demo').eq('id', String(b.participant_id || '')).maybeSingle();
  if (!p) throw new Fail('المشارك غير موجود', 404);
  // مراجع المبادرة (initiativeReviewerOf): المُسنَد يغلب، والمستشار الأصلي لا يقرر فيما أُسند لغيره
  const adv = await initiativeReviewerOf(p as any);
  if (adv?.id !== e.id) throw new Fail('هذا المشارك ليس من دفعتك', 403);
  const { adminReview } = await import('./capstone.ts');
  const r: any = await adminReview({ email: e.email, id: e.id } as any, { ...b, participant_id: (p as any).id }, 'system');
  return { success: true, status: r.capstone?.status || null, warning: r.warning || null };
}
// قرار المستشار المسند في طلب تحديث الجوهر بعد الاعتماد (المرحلة 4)، بالفحص نفسه الذي يقرر به الوثيقة
export async function capstoneCoreUpdate(e: any, b: Body) {
  if (!journeyApproved(e)) throw new Fail('هذا المشارك ليس من دفعتك', 403);
  const { data: p } = await db.from('participants').select('id, organization_id, is_demo').eq('id', String(b.participant_id || '')).maybeSingle();
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const adv = await initiativeReviewerOf(p as any);
  if (adv?.id !== e.id) throw new Fail('هذا المشارك ليس من دفعتك', 403);
  const { coreUpdateDecide } = await import('./capstone.ts');
  return await coreUpdateDecide({ email: e.email, id: e.id }, { ...b, participant_id: (p as any).id }, 'advisor');
}
