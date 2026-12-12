// ════════════════════════════════════════════════════════════════
// المستشار الأساسي: يصله ما يسلّمه مشاركو دفعته، ويقيّمه من بوابة الخبير
// ════════════════════════════════════════════════════════════════
// المصدر: cohorts.advisor_expert_id للدفعة، وcohort_groups.advisor_expert_id لمجموعة داخلها (الأخص يغلب).
// الدفعة تُعرف من المشارك (cohortOf)، فتغيير المستشار
// ينقل إليه المعلّق فورًا. الإدارة ترى كل شيء وتقيّم أيضًا (reviewed_by يسجّل من قيّم).
import { all, allFor, db, Fail } from './core.ts';
import { cohortOf } from './programs.ts';
import { reviewBulkBy, reviewSubmissionBy } from './admin.ts';
import { advisedParticipantIds, currentGroupLinks, advisorCohortParticipantIds, advisorSource, canDecide, journeyApproved, pickCohort, referralReason, roleFor } from './logic.js';
import { NOT_DECIDER_AR } from './labels.js';
import { fallbackAdvisorId, fallbackExpert } from './fallback-advisor.ts';
import { missingColumn } from './missing-column.ts';
import { isCounted, listed } from './counting.ts';
import { isGateModel, READ_CAP, withGates } from './model-review.js';
import { CHARTER_KEY } from './capstone.js';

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
  return (await advisorDetail(p)).expert;
}
// advisorOf ومعه مستواه (group | cohort | fallback) ودفعة المشارك، بالقراءات نفسها: لمحلّل فريق الدفعة (initiativeRoleOf)
export async function advisorDetail(p: { id: string; organization_id?: string | null; is_demo?: boolean | null }): Promise<{ expert: any; via: string | null; cohort: any }> {
  if (p.is_demo) return { expert: null, via: null, cohort: null };
  const { cohort } = await cohortOf(p);
  const c: any = cohort;
  // تعذّر قراءة المجموعة يرمي 503 هنا قبل أي احتياطي: المجهول لا يُحال إلى المشرف الافتراضي
  const ids = { group: await groupAdvisorId(c?.id, p.id), cohort: c?.advisor_expert_id || null };
  const want = [ids.group, ids.cohort].filter(Boolean) as string[];
  // خدمة الرحلة وحدها (journeyApproved): عضو اللجنة بلا دور لا يكون مستشار أحد ولو بقي معيَّنًا
  // تعذّر قراءة الخبراء يرمي 503: لا يُنزل إلى المشرف الافتراضي لأن القراءة فشلت
  const approved = want.length ? (await expertsByIds(want)).filter(journeyApproved) : [];
  const real = advisorSource(ids, approved.map((e: any) => e.id));
  if (real.id) return { expert: approved.find((e: any) => e.id === real.id) || null, via: real.via, cohort: c || null };
  // المستوى الثالث: المشرف الافتراضي المعتمد، بالصلاحية كاملة (قرار المالك). via يميّزه في العرض
  const fb = await fallbackExpert();
  return { expert: fb ? { ...fb, via: 'fallback' } : null, via: fb ? 'fallback' : null, cohort: c || null };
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
  const out = new Map<string, { expert: any; cohort_id: string | null; reason?: string | null; cohort?: any; via?: string | null }>();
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
    out.set(pid, { expert: e ? (r.via === 'fallback' ? { ...e, via: 'fallback' } : e) : null, cohort_id: x.cohort_id, reason: e ? referralReason(r.via, { organization_id: x.org }) : null, cohort: x.row ?? null, via: e ? r.via : null });
  }
  return out;
}

// تغطية المشرف الافتراضي الآن: من يصلهم عبر المستوى الثالث، وعددهم في كل دفعة، ومن لا يصل أحدًا (بلا محكّم ولا احتياطي).
// المجهول (تعذّر قراءة المجموعات) يغيب عن الخريطة فلا يُحسب في أي منها
export async function fallbackCoverage() {
  const people = await all((f, t) => listed(db.from('participants').select('id, organization_id, is_demo')).order('id').range(f, t), 'تعذّر قراءة المشاركين الآن، حاول بعد قليل');
  // المنصة كلها: الإلحاقات والمجموعات تُقرأ كاملة بصفحات (whole) بدل دفعات متتالية من 150 معرّفًا لكل المشاركين؛ النتيجة نفسها
  const map = people.length ? await resolveAdvisors(people, { whole: true }) : new Map();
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
  // عضو فريق بلا مشاركين يقرّر لهم: «للاطلاع» وحده
  if (!ids.length) return { success: true, items: [], advisor: false, ...(await toReadCount(e, [])) };
  // للاطلاع وللقرار بالتوازي مع قراءات الطابور، لا بعدها (لا يرمي: تعذّره null)
  const team = toReadCount(e, ids);
  // كان الاستعلام يطلب learning_models.rubric، وهو عمود لا وجود له، فيفشل ويُبتلع خطؤه وتظهر القائمة فارغة دائمًا:
  // المستشار لا يرى ما ينتظر تقييمه. المعيار من labels.js (RUBRIC_SCALE) لا من القاعدة. وخطأ القراءة يُقال ولا يُبتلع.
  // H12/NEW-2: كان سقف المئتين صامتًا ويشمل المقروء والمعاد، فيُنقص ما ينتظر القراءة دون أن يُقال. الآن المنتظر وحده
  // (submitted) بعدد إجمالي دقيق، و«آخر ما قُرئ» قراءة مستقلة صغيرة؛ وإن قُطعت القائمة قالت الواجهة «يظهر X من N» (readCapAr)
  const sel = 'id, status, submitted_at, reviewed_at, reviewed_by, rating, feedback_ar, answers, participant_id, participants(full_name, organization_name, is_test), learning_models(key, title_ar, fields, capstone_sort)';
  // القراءات المستقلة معًا لا واحدة بعد أخرى (أداء لوحة الخبير)، وكلها تعتمد على ids وحدها. الخطأ نفسه أيًا فشل
  const busy = () => new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
  // بطاقة المبادرة بوابة توقف المشارك حتى تُعتمد، فلا تشارك مواد القراءة سقفها: كانت تُجلب في الطابور نفسه بالأقدم أولًا
  // وسقف READ_CAP، فإذا زاد المسلَّم على السقف سقطت أحدث البطاقات من القائمة صامتة (ملاحظة المالك 2026-12-11، البند 1).
  // تبدأ مع القراءات أدناه لا بعدها، وتُنتظر بعدها
  const gatesP = gateCards(ids, sel);
  const [pend, recent, caps, flagsR, teamIds, fbId] = await Promise.all([
    db.from('model_submissions').select(sel, { count: 'exact' })
      .in('participant_id', ids).eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP),
    db.from('model_submissions').select(sel)
      .in('participant_id', ids).in('status', ['reviewed', 'returned']).order('reviewed_at', { ascending: false, nullsFirst: false }).limit(8),
    // وثيقة المبادرة المسلّمة بوابة في «للقراءة» (R2، القسم 11): كانت خارج الطابور، فلا تصل المستشار إلا ببريد قد يسقط
    db.from('capstones').select('participant_id, status, submitted_at, revisions, participants(full_name, organization_name, is_test)', { count: 'exact' })
      .in('participant_id', ids).eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP),
    // الأقدم تسليمًا أولًا فيبقى الأطول انتظارًا تحت السقف. والعددان من الأرقام (isCounted، C4): حساب الاختبار يُعرض ولا يُعدّ،
    // فيطابق «للقراءة» بندي model وcapstone في صندوق الخبير (expertQueue)
    listed(db.from('participants').select('id, is_test').in('id', ids)),
    // ما أسنده الفريق إليه (review_owner = team، cardAction) خرج من قائمة المستشار. قراءة مستقلة: غياب العمود قبل الترحيل لا إسناد
    teamOwnedIds(ids),
    fallbackAdvisorId(),
  ]);
  const gates = await gatesP;
  if (pend.error || gates.error || recent.error || caps.error || (flagsR as any).error) throw busy();
  // المنتظر = ما تحت السقف وكل البطاقات المنتظرة، بلا تكرار. العدد الإجمالي من استعلام الطابور (يشمل البطاقات) كما كان
  (pend as any).data = withGates(pend.data || [], gates.data || []);
  const flags = (flagsR as any).data;
  const testIds = new Set((flags || []).filter((p: any) => !isCounted(p)).map((p: any) => p.id));
  const cnt = async (table: string, n: number | null) => {
    if (!testIds.size) return n;
    const { count, error } = await db.from(table).select('participant_id', { count: 'exact', head: true }).in('participant_id', [...testIds]).eq('status', 'submitted');
    if (error) throw new Fail('تعذّر قراءة ما ينتظر تقييمك الآن، حاول بعد قليل', 503, 'busy');
    return n == null ? null : Math.max(0, n - (count || 0));
  };
  let [pendCounted, capsCounted] = await Promise.all([cnt('model_submissions', pend.count), cnt('capstones', caps.count)]);
  const pendMine = (pend.data || []).filter((x: any) => !teamIds.has(x.id));
  const dropped = (pend.data || []).length - pendMine.length;
  if (dropped) { pend.count = pend.count == null ? null : Math.max(0, pend.count - dropped); pendCounted = pendCounted == null ? null : Math.max(0, pendCounted - dropped); }
  // بوابة المشرف العام (م3): كل منتظر يحمل سبب إحالته إن وصله بالمستوى الثالث، ومن يحكّمه صراحة بلا وسم
  const supervisor = fbId === e.id;
  const ref = supervisor ? await referralsFor([...new Set([...pendMine, ...(caps.data || [])].map((x: any) => x.participant_id))]) : new Map();
  const tag = (x: any) => (ref.has(x.participant_id) ? { ...x, referred: ref.get(x.participant_id) } : x);
  const items = [...pendMine.map(tag), ...(recent.data || [])];
  const shown = pendMine.length;
  const capsShown = (caps.data || []).length;
  const { to_read, to_decide, team_items, team_finals, team_error } = await team;
  return { success: true, advisor: true, supervisor, items, capstones: (caps.data || []).map(tag), to_read, to_decide, team_items, team_finals, ...(team_error ? { team_error } : {}),
    pending_total: pend.count ?? shown, pending_shown: shown, capstones_total: caps.count ?? capsShown,
    pending_counted: pendCounted ?? (pend.count ?? shown), capstones_counted: capsCounted ?? (caps.count ?? capsShown) };
}

// بطاقات المبادرة المسلَّمة لمشاركين معروفين، كلها بلا سقف القراءة (أعداد البطاقات بعدد المشاركين لا بعدد التسليمات).
// معرّفات نموذج البطاقة أولًا ثم التسليمات بها، فلا يعتمد على فلتر الجدول المضمَّن
async function gateCards(ids: string[], sel: string): Promise<{ data: any[] | null; error: any }> {
  const m = await db.from('learning_models').select('id').eq('key', CHARTER_KEY);
  if (m.error) return { data: null, error: m.error };
  const mids = (m.data || []).map((x: any) => x.id);
  if (!mids.length) return { data: [], error: null };
  const rows = await allFor(ids, () => db.from('model_submissions').select(sel).in('model_id', mids).eq('status', 'submitted').order('id')).then(
    (data: any[]) => ({ data, error: null }), (error: any) => ({ data: null, error }));
  return rows;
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

// مراجعة وثيقة المبادرة من بوابة الخبير (R2، القسم 11): بوابة القرار الواحدة (decisionGate): المقرِّر الفعلي للمشارك (advisorOf:
// خبير المجموعة يغلب قائد الدفعة)، أو نائب قائد الفريق المعتمد حيث يقرّر قائد الدفعة. والقرار نفسه الذي تتخذه الإدارة (adminReview)
async function participantForDecision(b: Body) {
  const { data: p } = await db.from('participants').select('id, organization_id, is_demo').eq('id', String(b.participant_id || '')).maybeSingle();
  if (!p) throw new Fail('المشارك غير موجود', 404);
  return p as any;
}
export async function capstoneReview(e: any, b: Body, session = 'xp') {
  if (session !== 'xp') throw new Fail(DECISION_SESSION_AR, 403, 'not_decider');
  if (!journeyApproved(e)) throw new Fail(OUT_OF_SCOPE_AR, 403);
  const p = await participantForDecision(b);
  const g = await decisionGate(e, p, session);
  const { adminReview } = await import('./capstone.ts');
  const r: any = await adminReview({ email: e.email, id: e.id } as any, { ...b, participant_id: p.id }, 'system', g.as);
  return { success: true, status: r.capstone?.status || null, warning: r.warning || null };
}
// قرار طلب تحديث الجوهر بعد الاعتماد (المرحلة 4)، بالبوابة نفسها التي يقرر بها الوثيقة
export async function capstoneCoreUpdate(e: any, b: Body, session = 'xp') {
  if (session !== 'xp') throw new Fail(DECISION_SESSION_AR, 403, 'not_decider');
  if (!journeyApproved(e)) throw new Fail(OUT_OF_SCOPE_AR, 403);
  const p = await participantForDecision(b);
  const g = await decisionGate(e, p, session);
  const { coreUpdateDecide } = await import('./capstone.ts');
  return await coreUpdateDecide({ email: e.email, id: e.id }, { ...b, participant_id: p.id }, g.as);
}

// ════════════════════════════════════════════════════════════════
// فرق الخبراء للدفعة، المرحلة 1 (قرار المالك 2026-12-05): من يطّلع ومن يقرّر
// ════════════════════════════════════════════════════════════════
// المحلّل الخالص roleFor في logic.js، وهنا محمّل بياناته. المصدر الواحد: صف cohorts (team_enabled) وصفوف cohort_experts
// (team_role). قبل الترحيل (missingColumn): كل عضو عضو اطلاع بلا اعتماد، وكل دفعة غير مفعّلة، فلا يُرجع deputy_approved أبدًا.
// أي خطأ قراءة غيره 503: لا يرجع إلى نطاق أوسع ولا إلى دور أعلى. الرؤية الموسَّعة للمبادرات وحدها: البطاقات والمراجعة السريعة
// و«للقراءة» تبقى على myParticipantIds
const TEAM_BUSY = 'تعذّر قراءة فريق الدفعة الآن، حاول بعد قليل';
const OUT_OF_SCOPE_AR = 'هذا المشارك ليس من دفعتك';
const DECISION_SESSION_AR = 'القرار في المبادرة من جلسة الخبير وحدها';
export type TeamRole = 'lead' | 'deputy_approved' | 'deputy' | 'reviewer' | null;
export type InitiativeRole = { role: TeamRole; decider: any; via: string | null; lead_of_group?: boolean; cohort_id?: string | null };

/** صفوف عضوية الفريق، متسامحة مع غياب الأعمدة. ready: الترحيل مطبّق */
export async function teamMembershipsOf(q: { expertId?: string; cohortIds?: string[] }): Promise<{ rows: any[]; ready: boolean }> {
  if (q.cohortIds && !q.cohortIds.length) return { rows: [], ready: true };
  const run = (cols: string) => {
    let x: any = db.from('cohort_experts').select(cols);
    if (q.expertId) x = x.eq('expert_id', q.expertId);
    if (q.cohortIds) x = x.in('cohort_id', q.cohortIds);
    return x;
  };
  const r: any = await run('cohort_id, expert_id, team_role, deputy_approved_at');
  if (!r.error) return { rows: r.data || [], ready: true };
  if (!missingColumn(r.error)) throw new Fail(TEAM_BUSY, 503, 'busy');
  const old: any = await run('cohort_id, expert_id');
  if (old.error) throw new Fail(TEAM_BUSY, 503, 'busy');
  return { rows: (old.data || []).map((m: any) => ({ ...m, team_role: 'reviewer', deputy_approved_at: null })), ready: false };
}

// دفعة يطّلع فريقها على مبادرات مشاركيها: مفعّلة صراحة، غير مغلقة، وليست المفتوحة (قرار المالك 1.1 و1.5)
export const teamOpen = (c: any) => !!c && c.team_enabled === true && c.status !== 'closed' && !c.is_default;

/** مشاركو الخبير للمبادرات: myParticipantIds ∪ مشاركو الدفعات المفعّلة التي هو قائدها أو عضو فريقها.
 *  own: myParticipantIds إن قرأه المستدعي، فلا يُعاد حسابه */
// journey-guard: النطاق بمعرّف الخبير، وكل مستدعٍ له يمر بـjourneyApproved أو requireJourney قبله (كما myParticipantIds)،
// والدور لكل مشارك بعده من initiativeRolesFor التي ترفض غير المعتمد
// out.memberships: صفوف عضويته المقروءة هنا، يعيد المستدعي استعمالها (initiative-list) بدل قراءتها ثانية
export async function myTeamParticipantIds(expertId: string, own?: string[], out?: { memberships?: any[] }): Promise<string[]> {
  const base = own ?? await myParticipantIds(expertId);
  const busy = () => { throw new Fail(TEAM_BUSY, 503, 'busy'); };
  // فحص رخيص أولًا: الدفعات المفعّلة وحدها وعضويته، فمن ليس في فريق مفعّل (الغالب) لا يقرأ الدفعات كلها ولا التسجيلات.
  // قبل الترحيل (لا عمود team_enabled) لا دفعة مفعّلة
  const [{ rows }, enabled] = await Promise.all([
    teamMembershipsOf({ expertId }),
    db.from('cohorts').select('*').eq('team_enabled', true).then((r: any) => {
      if (r.error) { if (missingColumn(r.error)) return [] as any[]; busy(); }
      return (r.data || []) as any[];
    }),
  ]);
  if (out) out.memberships = rows;
  const member = new Set(rows.map((m: any) => m.cohort_id));
  if (!enabled.some((c: any) => teamOpen(c) && (c.advisor_expert_id === expertId || member.has(c.id)))) return base;
  // انتماء غير المسجَّلين يحتاج الدفعات كلها (cohortOf)، فتُقرأ حين يوجد فريق مفعّل وحده
  const allCohorts = await all((f, t) => db.from('cohorts').select('*').order('id').range(f, t)).catch(busy);
  const mine = allCohorts.filter((c: any) => teamOpen(c) && (c.advisor_expert_id === expertId || member.has(c.id)));
  if (!mine.length) return base;
  const orgs = [...new Set(mine.map((c: any) => c.organization_id).filter(Boolean))] as string[];
  // التسجيلات المعنية وحدها لا الجدول كله: من سُجّل في دفعات فريقه ومرشحو جهاتها، ثم تسجيلاتهم كلها لـ pickCohort
  const ENR = 'participant_id, cohort_id, status, created_at';
  const [inMine, candidates] = await Promise.all([
    allFor(mine.map((c: any) => c.id), () => db.from('enrollments').select(ENR).order('id'), 'cohort_id').catch(busy),
    orgs.length
      ? all((f, t) => listed(db.from('participants').select('id, organization_id')).in('organization_id', orgs).order('id').range(f, t)).catch(busy)
      : Promise.resolve([] as any[]),
  ]);
  const who = [...new Set([...inMine.map((x: any) => x.participant_id), ...candidates.map((x: any) => x.id)])] as string[];
  const enrollments = who.length ? await allFor(who, () => db.from('enrollments').select(ENR).order('id')).catch(busy) : [];
  return [...new Set([...base, ...advisorCohortParticipantIds(mine, allCohorts, enrollments, candidates)])];
}

/** الأدوار من نتيجة resolveAdvisors القائمة وصفوف عضوية الخبير، بلا قراءة. من غاب عن resolved (مجهول) يغيب هنا أيضًا */
export function rolesFromResolved(expertId: string, resolved: Map<string, any>, memberships: any[]): Map<string, InitiativeRole> {
  const byCohort = new Map(memberships.filter((m) => m.expert_id === expertId).map((m) => [m.cohort_id, m]));
  const out = new Map<string, InitiativeRole>();
  for (const [pid, x] of resolved) {
    const via = x.via ?? (x.expert?.via === 'fallback' ? 'fallback' : null);
    const cohort = x.cohort ?? null;
    const role = roleFor({ expertId, decider: x.expert ? { id: x.expert.id, via } : null, cohort, membership: cohort?.id ? byCohort.get(cohort.id) || null : null }) as TeamRole;
    // cohort_id: دفعته الفعلية (pickCohort كما في cohortOf)، لرؤية عضو الاطلاع بلا قراءة لكل مشارك (teamScope)
    out.set(pid, { role, decider: x.expert || null, via, lead_of_group: role === 'reviewer' && !!cohort && cohort.advisor_expert_id === expertId, cohort_id: cohort?.id ?? x.cohort_id ?? null });
  }
  return out;
}

/** أدوار الخبير لمشاركين كثيرين بقراءات معدودة لا تكبر بعدد الدفعات: resolveAdvisors مرة، وصفوف عضويته مرة */
export async function initiativeRolesFor(e: any, ps: { id: string; organization_id?: string | null; is_demo?: boolean | null }[], { whole = false } = {}): Promise<Map<string, InitiativeRole>> {
  if (!journeyApproved(e)) return new Map(ps.map((p) => [p.id, { role: null, decider: null, via: null }]));
  if (!ps.length) return new Map();
  const [resolved, { rows }] = await Promise.all([resolveAdvisors(ps, { whole }), teamMembershipsOf({ expertId: e.id })]);
  return rolesFromResolved(e.id, resolved, rows);
}

/** دور الخبير مع مشارك واحد: advisorOf مرة (advisorDetail يحمل المستوى والدفعة)، ثم صف عضويته في دفعة المشارك وحدها */
export async function initiativeRoleOf(e: any, p: { id: string; organization_id?: string | null; is_demo?: boolean | null }): Promise<InitiativeRole> {
  if (!journeyApproved(e)) return { role: null, decider: null, via: null };
  const d = await advisorDetail(p);
  if (d.expert?.id === e.id) return { role: 'lead', decider: d.expert, via: d.via };
  let membership: any = null;
  if (teamOpen(d.cohort) && d.cohort.advisor_expert_id !== e.id) {
    const { rows } = await teamMembershipsOf({ expertId: e.id, cohortIds: [d.cohort.id] });
    membership = rows[0] || null;
  }
  const role = roleFor({ expertId: e.id, decider: d.expert ? { id: d.expert.id, via: d.via } : null, cohort: d.cohort, membership }) as TeamRole;
  return { role, decider: d.expert, via: d.via, lead_of_group: role === 'reviewer' && d.cohort?.advisor_expert_id === e.id };
}

/** سبب منع القرار لمن يطّلع ولا يقرّر (labels.js) */
export function notDeciderAr(x: InitiativeRole | null | undefined): string {
  if (!x?.role) return OUT_OF_SCOPE_AR;
  // انتظار الاعتماد لا يُقال إلا حيث يقرّر النائب لو اعتُمد: مشارك على مستوى الدفعة
  if (x.role === 'deputy' && x.via === 'cohort') return NOT_DECIDER_AR.deputy;
  if (x.role === 'deputy_approved' && x.via === 'group') return NOT_DECIDER_AR.group;
  if (x.lead_of_group) return NOT_DECIDER_AR.lead_group;
  // من يقرّر فعلًا: خبير المجموعة أو المشرف العام، و«قائد الفريق» حين يكون القرار على مستوى الدفعة وحده
  if (x.via === 'group') return NOT_DECIDER_AR.group;
  if (x.via === 'fallback') return NOT_DECIDER_AR.fallback;
  return NOT_DECIDER_AR.reviewer;
}

/** بوابة القرار الواحدة: كل مسار قرار في المبادرة من بوابة الخبير يمر بها (المراجعة، تحديث الجوهر، الجملة، المشرف بالإحالة).
 *  ترفض كل جلسة ليست جلسة خبير (المنسق خارج التحكيم). تعيد صفة القرار، أو 403 not_decider لمن يطّلع، أو 403 لمن خارج النطاق.
 *  role: دور محسوب سلفًا (نافذة الجملة) فلا يُعاد حسابه */
export async function decisionGate(e: any, p: any, session = 'xp', role?: InitiativeRole): Promise<{ as: 'advisor' | 'deputy' }> {
  if (session !== 'xp' || !e?.id) throw new Fail(DECISION_SESSION_AR, 403, 'not_decider');
  if (!journeyApproved(e)) throw new Fail(OUT_OF_SCOPE_AR, 403);
  const x = role ?? await initiativeRoleOf(e, p);
  if (x.role === 'lead') return { as: 'advisor' };
  if (x.role === 'deputy_approved') return { as: 'deputy' };
  if (!x.role) throw new Fail(OUT_OF_SCOPE_AR, 403);
  throw new Fail(notDeciderAr(x), 403, 'not_decider');
}

// «للاطلاع» (فرق الخبراء، المرحلة 1): عدد الوثائق المقدَّمة لمشاركي فريقه الذين لا يقرّر فيهم. عدد منفصل لا يدخل
// capstones_counted ولا التذكيرات ولا الملخص. تعذّره لا يُسقط «للقراءة»: يُرد null ويُسجَّل، ولا يوسّع نطاقًا
// to_decide: ما ينتظر قرار النائب المعتمد في مشاركي الدفعة (عدد منفصل كذلك لقسم «راجع»، فلا يُعدّ طابور القائد مرتين)؛
// وبنده في «ينتظرك الآن» ونظرته من teamScope نفسه (file.ts participantsFresh، supervisor.ts overview) مرة واحدة
type TeamItem = { participant_id: string; submitted_at: string | null; revisions: number | null; participants: any; can_decide: boolean };

/** نطاق الفريق خارج مشاركيه (own: myParticipantIds): من يقرّر فيهم ومن يطّلع، بالمحلّل الذي تحكم به بوابة القرار نفسه
 *  (initiativeRolesFor ثم canDecide، كـdecisionGate)، فلا يُحسب «من يقرّر» مرتين. decide: ما يقرّره خارج own (النائب المعتمد)،
 *  وread: ما يطّلع عليه ولا يقرّره وتفتحه رؤيته (asg_models، كما يشترط capstoneDoc على غير المقرِّر)، فلا يُعرض بند يرد 403 عند فتحه.
 *  الفريق مطفأ: myTeamParticipantIds يعيد own بقراءتيه الرخيصتين، فالنطاقان فارغان بلا قراءة أخرى. خطأ القراءة يرمي */
export async function teamScope(e: any, own: string[]): Promise<{ decide: string[]; read: string[]; people: any[] }> {
  const mine = new Set(own);
  const extra = (await myTeamParticipantIds(e.id, own)).filter((id) => !mine.has(id));
  if (!extra.length) return { decide: [], read: [], people: [] };
  // counting-exempt: صفوف مشاركي الفريق لتحديد الدور، لا عدّ
  const people = await allFor(extra, () => db.from('participants').select('id, organization_id, is_demo, is_test').order('id'), 'id');
  const roles = await initiativeRolesFor(e, people);
  const decide = extra.filter((id) => canDecide(roles.get(id)?.role ?? null));
  const seeOnly = extra.filter((id) => roles.get(id)?.role && !canDecide(roles.get(id)!.role));
  // رؤية كل دفعة مرة، من دفعة المشارك الفعلية نفسها التي تقرؤها visibilityOfParticipant
  const { visibilityOfCohort } = await import('./visibility.ts');
  const memo = new Map<string, Promise<any>>();
  const visOf = (c: string | null) => { const k = c || ''; if (!memo.has(k)) memo.set(k, visibilityOfCohort(c)); return memo.get(k)!; };
  const open = await Promise.all(seeOnly.map(async (id) => (await visOf(roles.get(id)?.cohort_id ?? null))?.asg_models !== false));
  return { decide, read: seeOnly.filter((_, i) => open[i]), people };
}

async function toReadCount(e: any, own: string[]): Promise<{ to_read: number | null; to_decide: number | null; team_items: TeamItem[]; team_finals?: any[]; team_error?: boolean }> {
  try {
    const { decide, read, people } = await teamScope(e, own);
    if (!people.length) return { to_read: 0, to_decide: 0, team_items: [], team_finals: [] };
    // العددان بقاعدة الأرقام نفسها (isCounted): حساب الاختبار يُعرض في القائمة ولا يُعدّ، كـcapstones_counted
    const counted = new Set(people.filter((p: any) => isCounted(p)).map((p: any) => p.id));
    const submitted = async (ids: string[]) => {
      // الدفعات متوازية لا متتابعة: فريق بألف مبادرة لا يضيف سبع رحلات متتالية إلى كل فتح للرئيسية
      const chunks: string[][] = [];
      for (let i = 0; i < ids.length; i += 150) chunks.push(ids.slice(i, i + 150));
      const counts = await Promise.all(chunks.map(async (part) => {
        const { count, error } = await db.from('capstones').select('participant_id', { count: 'exact', head: true }).in('participant_id', part).eq('status', 'submitted');
        if (error) throw error;
        return count || 0;
      }));
      return counts.reduce((a, b) => a + b, 0);
    };
    // قائمة صغيرة يفتح منها العضو ما يطّلع عليه والنائب ما يقرّره: الأقدم تسليمًا أولًا، بسقف READ_CAP، بلا بريد
    const listed = async (ids: string[]) => {
      if (!ids.length) return [] as any[];
      const parts: string[][] = [];
      for (let i = 0; i < ids.length; i += 150) parts.push(ids.slice(i, i + 150));
      const rows = await Promise.all(parts.map(async (part) => {
        const { data, error } = await db.from('capstones').select('participant_id, submitted_at, revisions, participants(full_name)')
          .in('participant_id', part).eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP);
        if (error) throw error;
        return data || [];
      }));
      return rows.flat();
    };
    const dec = new Set(decide);
    // التقييم الختامي المرفوع لمن يقرّره نائبًا (قرار الشهادة 2ب): صف يفتح ملف المشارك، والملف يعيد التحقق بـfinalDeciderOf
    const finals = async (ids: string[]) => {
      if (!ids.length) return [] as any[];
      const parts: string[][] = [];
      for (let i = 0; i < ids.length; i += 150) parts.push(ids.slice(i, i + 150));
      const rows = await Promise.all(parts.map(async (part) => {
        const { data, error } = await db.from('final_evaluations').select('participant_id, submitted_at, participants(full_name)')
          .in('participant_id', part).eq('status', 'pending').order('submitted_at', { ascending: true }).limit(READ_CAP);
        if (error) throw error;
        return data || [];
      }));
      return rows.flat().sort((a: any, b: any) => String(a.submitted_at || '').localeCompare(String(b.submitted_at || ''))).slice(0, READ_CAP);
    };
    const [to_read, to_decide, items, team_finals] = await Promise.all([submitted(read.filter((id) => counted.has(id))), submitted(decide.filter((id) => counted.has(id))), listed([...decide, ...read]), finals(decide)]);
    const team_items = items.map((x: any) => ({ ...x, can_decide: dec.has(x.participant_id) }))
      .sort((a: any, b: any) => (Number(b.can_decide) - Number(a.can_decide)) || String(a.submitted_at || '').localeCompare(String(b.submitted_at || ''))).slice(0, READ_CAP);
    return { to_read, to_decide, team_items, team_finals };
  } catch (err) {
    console.error('xp to_read:', (err as Error)?.message || err);
    return { to_read: null, to_decide: null, team_items: [], team_finals: [], team_error: true };
  }
}
