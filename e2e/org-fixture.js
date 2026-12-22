// بيانات لوحة الجهة لاختبارات الوحدة والرحلات: جهة بدفعتين ومشاركين ومبادرات، بالشكل الذي يرسله الخادم (coord.me مع with_dashboard).
// محاكاة وحدها، ولا تدخل الناتج المبني
const DAY = 864e5;
const ago = (n, now) => new Date(now - n * DAY).toISOString();
export const ORG_PERMS = Object.freeze({ list: true, scores: false, contact: false, activity: true, export: true, team: true, initiatives: true, initiative_stats: true });
const kpisOf = (ps, now, approved) => ({ total: ps.length, joined_week: 0, active_week: ps.filter((p) => Date.parse(p.last_login_at) > now - 7 * DAY).length, approved: ps.filter((p) => p.stage).length,
  completed: 0, avg_progress: ps.length ? Math.round(ps.reduce((a, p) => a + p.progress, 0) / ps.length) : 0, initiatives_approved: approved });
const NAMES = ['سارة العتيبي', 'خالد المطيري', 'نورة القحطاني', 'فهد الدوسري', 'ريم الشهري', 'عبدالله الغامدي', 'منى الحربي', 'تركي الزهراني', 'هند السبيعي', 'ماجد البقمي', 'لطيفة العنزي', 'يوسف الشمري'];
const stage = (key, title, phase, here, i) => ({ key, title, phase, here, done: 0, not_reached: 0, off: false, sort: i, mode: 'internal', people: [] });
// list: أسماء من يقف في كل مرحلة، كما يرسلها الخادم لصلاحية «القائمة» وحدها. وبدونها الأعداد وحدها
const mapOf = (id, name, ps, list) => {
  const at = (key) => ps.filter((p) => key === (p.status === 'registered' ? 'assess' : p.stage === 'مبادرة التخرج' ? 'capstone' : 'learn'));
  const st = (key, title, phase, i) => ({ ...stage(key, title, phase, at(key).length, i), ...(list ? { people: at(key).map((p) => ({ id: p.id, name: p.full_name, days: 3, late: false, needs: null })) } : { people: undefined, reasons: [] }) });
  return { cohort: { id, name, starts_on: '2026-10-01', today_stages: ['learn'] }, program: { name: 'برنامج القادة' }, totals: { total: ps.length, late: 0, not_started: 0, finished: 0 },
    stages: [st('assess', 'القياس المبدئي', 'admission', 1), st('learn', 'التعلم والتطبيق', 'qualification', 2), st('capstone', 'مبادرة التخرج', 'qualification', 3)] };
};

/** @param {{ now?: number, perms?: any, empty?: boolean, cohorts?: boolean }} [o] */
export function orgMe({ now = Date.now(), perms = {}, empty = false, cohorts = true } = {}) {
  const permissions = { ...ORG_PERMS, ...perms };
  // cohorts: false جهة بلا دفعة: مشاركوها في المفتوحة العامة كما يضعهم الخادم (pickCohort)، وليست دفعة لها
  const at = (i) => (!cohorts ? 'd0' : i <= 8 ? 'c1' : 'c2');
  const NAME = { d0: 'المنصة العامة', c1: 'دفعة الخريف', c2: 'دفعة الشتاء' };
  const participants = empty ? [] : NAMES.map((full_name, i) => {
    const started = i % 4 !== 0;
    return { id: `p${i + 1}`, full_name, job_title: ['مدير مشاريع', 'أخصائية تطوير', 'رئيس قسم'][i % 3], status: started ? 'enrolled' : 'registered', stage: started ? ['التعلم والتطبيق', 'مبادرة التخرج'][i % 2] : null,
      progress: started ? 20 + i * 5 : 0, last_login_at: ago(i === 5 ? 20 : i % 9, now), created_at: ago(60, now), cohort_id: at(i + 1) };
  });
  const ini = (i, o) => ({ participant_id: `p${i}`, full_name: NAMES[i - 1], cohort_id: at(i), scope: 'project', readiness: null, tracking: null, cost: null, ...o });
  const initiatives = empty ? [] : [
    ini(2, { initiative: 'تقليص زمن معالجة الطلبات', objective: 'خفض المتوسط من 12 يومًا إلى 5', status: 'approved', stage: { key: 'approved', label: 'الوثيقة · معتمدة', tone: 'ok', download: 'تحميل النسخة المعتمدة' }, cost: 120000, fully_complete: true,
      tracking: { health: 'green', health_title: 'في المسار', benefits: { realization: 40 }, timeline: {} } }),
    ini(3, { initiative: 'منصة موحدة لبلاغات الصيانة', objective: 'قناة واحدة لكل الفروع', status: 'submitted', stage: { key: 'submitted', label: 'الوثيقة · مقدَّمة', tone: 'warn', download: 'تحميل نسخة المتابعة' }, waiting: { party: 'reviewer', days: 6, due: 5, over: true } }),
    ini(4, { initiative: '', objective: null, draft_hidden: true, status: 'draft', stage: { key: 'card', label: 'البطاقة · مسودة', tone: '', download: 'تحميل نسخة المتابعة' } }),
    ini(10, { initiative: 'برنامج إرشاد للموظفين الجدد', objective: 'رفع الاستبقاء في السنة الأولى', status: 'approved', stage: { key: 'approved', label: 'الوثيقة · معتمدة', tone: 'ok', download: 'تحميل النسخة المعتمدة' }, cost: 45000 }),
  ];
  const outcomes = (n) => (n ? { approved: n, reporting: 1, on_time: 80, realization: 40, verified: 0, success_cases: [] } : null);
  const stats = (n, a) => ({ total: n, approved: a, complete: a ? 1 : 0, by_stage: { not_started: Math.max(0, n - a - 2), card: 1, submitted: 1, approved: a }, card_states: { draft: 1 }, ready_bands: null, avg_suppressed: true, min_cohort: 5 });
  const group = (id, name) => {
    const ps = participants.filter((p) => p.cohort_id === id); const xs = initiatives.filter((x) => x.cohort_id === id); const a = xs.filter((x) => x.status === 'approved').length;
    return { cohort_id: id, name, members: ps.length, kpis: kpisOf(ps, now, a), funnel: { registered: ps.length, approved: ps.length, completed: 0 }, by_track: {}, by_via: { link: ps.length }, outcomes: outcomes(a), initiative_stats: stats(ps.length, a) };
  };
  const by_cohort = empty ? [] : (cohorts ? ['c1', 'c2'] : ['d0']).map((id) => group(id, NAME[id]));
  const own = cohorts ? by_cohort : [];
  const approved = initiatives.filter((x) => x.status === 'approved').length;
  const S = (i, reason, days, owner) => ({ participant_id: `p${i}`, name: NAMES[i - 1], cohort_id: at(i), cohort: NAME[at(i)], reason, days, owner, remindable: owner === 'participant' });
  const stuck = empty ? [] : [S(6, 'idle', 20, 'participant'), S(1, 'profile', 14, 'participant'), S(5, 'approval', 9, 'admin'), S(9, 'assessment_todo', 8, 'participant'), S(3, 'capstone', 6, 'expert')];
  const counts = (xs) => xs.map((s) => ({ cohort_id: s.cohort_id, reason: s.reason, n: 1 }));
  const row = (g, x) => ({ cohort_id: g.cohort_id, name: g.name, members: g.members, stage: 'enrolled', stage_ar: 'في البرنامج', completion: { pct: 71 }, initiatives: { submitted: 2, approved: g.kpis.initiatives_approved }, impact: null, rater: null, attendance: null, stuck: 0, ...x });
  const scorecard = { success: true, cohorts: own.map((g, i) => row(g, i ? {} : { impact: { delta: 4.5, n: 6 }, rater: { n: 3, min: 5 }, attendance: { pct: 80, held: 3 } })), stuck, stuck_total: stuck.length, stuck_counts: counts(stuck),
    remind_counts: counts(stuck.filter((s) => s.remindable)), remind: { enabled: true, left: 60 }, at: ago(0, now) };
  const list = permissions.list !== false;
  // بلا «القائمة» لا تفصيل بالدفعة ما دامت فيها مجموعة دون الحد الأدنى (splitSafe في الخادم)
  const shown = list || by_cohort.every((g) => g.members >= 5) ? by_cohort : [];
  const dashboard = {
    success: true, org: { id: 'o1', name: 'هيئة التطوير', seats: 20, color: null, join_url: 'https://leaders.example.org/?org=tw01' }, permissions,
    kpis: { ...kpisOf(participants, now, approved), seats: 20, seats_used: participants.length, seats_waiting: 0, test_accounts: 0 },
    funnel: { registered: participants.length, approved: participants.length, completed: 0, withdrawn: 0 }, by_track: {}, track_titles: {}, by_via: { link: participants.length },
    by_cohort: shown, own_cohorts: own.length, participants: list ? participants : [], initiatives: list ? initiatives : initiatives.map((x) => ({ ...x, cohort_id: shown.length ? x.cohort_id : null, participant_id: null, full_name: null })), outcomes: outcomes(approved), initiative_stats: empty ? null : stats(participants.length, approved),
    impact: { counts: { baseline: empty ? 0 : 10, post: empty ? 0 : 6, paired: empty ? 0 : 6 }, suppressed: empty ? 5 : null, participants: [], cohort: empty ? null : { milestone: { pre: 52, post: 61, diff: 9, reliable_up: 3, n: 6 }, impact: { pre: 48, post: 60, diff: 12, reliable_up: 4, n: 6 }, leadership: { pre: 55, post: 63, diff: 8, reliable_up: 2, n: 6 } } },
    raters_pending: [], feedback360: null,
    program_team: own.map((g) => ({ cohort: { id: g.cohort_id, name: g.name }, advisor: { full_name: 'د. أحمد السالم', title: 'مستشار قيادة', bio: '' }, team: [], groups: [], participants: g.members })),
    journey_map: shown.length ? mapOf(shown[0].cohort_id, shown[0].name, participants.filter((p) => p.cohort_id === shown[0].cohort_id), list) : null,
    journey_maps: shown.length > 1 ? shown.map((g) => ({ cohort_id: g.cohort_id, name: g.name, members: g.members, map: mapOf(g.cohort_id, g.name, participants.filter((p) => p.cohort_id === g.cohort_id), list) })) : null,
    export_cohorts: by_cohort.map((g) => ({ cohort_id: g.cohort_id, name: g.name })),
  };
  return { success: true, coordinator: { full_name: 'ليلى المنصور', email: 'c@x.sa', permissions }, org: { name: 'هيئة التطوير', nudges: true }, switch_to: [], consent_needed: false,
    preload: { dashboard, sus: { success: true, due: false }, scorecard: list ? scorecard : { success: true, aggregate: true, cohorts: [], stuck: [], stuck_total: stuck.length, stuck_counts: scorecard.stuck_counts.map((x) => (shown.length ? x : { ...x, cohort_id: null })) } } };
}
