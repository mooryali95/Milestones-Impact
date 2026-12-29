// ════════════════════════════════════════════════════════════════
// قائمة المبادرات على الخادم: المصدر الواحد للصفوف والعدادات والصفحات والتنزيل (تصور صفحة المبادرات، المرحلة 1أ)
// ════════════════════════════════════════════════════════════════
// المجموعة كاملة بأعمدة خفيفة وصفحات من 1000 حتى تنفد (لا قص يجعل العدادات جزئية)، ثم المرحلة والجهة والدفعة والمراجع
// ومنذ متى ينتظر لكل صف في الذاكرة. التصفية والعد والترتيب بشروط capstone-views.js نفسها التي تقرؤها الشاشة. والإثراء
// المكلف (الاسم والمتابعة والإشعار ومن قرر والجاهزية الحية وحالة الإدارة) للصفحة وحدها.
// النطاق: admin يرى الكل، وxp مشاركي الخبير وحدهم (myParticipantIds) ولا يقرأ org من الجسم.
// الوضع القديم (بلا page في الجسم): ما بدأ وحده (صف وثيقة أو بطاقة) بسقف CAPSTONE_LIST_CAP، فتبقى PlatformHealth وPalette كما هي.
import { all, allFor, audit, db, decidersFrom, decidersOf, Fail, must } from './core.ts';
import { isCounted, listed } from './counting.ts';
import { capstoneState, CHARTER_KEY, LIVE_READINESS, norm, sponsorState } from './capstone.js';
import { cardStateKey, initiativeStageKey } from './capstone-stage.js';
import { fullyComplete } from './doc-summary.js';
import { defaultSort, facetCounts, GROUP_KEYS, groupKeyOf, groupsOf, LIST_KEYS, orderByGroup, predicates, SLA_PARTY, sortInitiatives, turnOf, turnSummary, viewQuery, waitedDays, waitingFor, waitingSince, cardWaitingFor, gradeWaitingFor } from './capstone-views.js';
import { adminStagesOf, CAPSTONE_LIST_CAP, CAPSTONE_MAIL_SKIPPED, DECISION_ACTIONS, docFactsFor, readinessBackfilled, refreshReadinessForLater, sponsorCfgFor } from './capstone.ts';
import { blindStatus, blindSubmission, judgeStatus } from './blind-doc.js';
import { blindKeysFor, blindNamesFor } from './blind-name.ts';
import { BLIND_AR } from './labels.js';
import { trackingFor } from './tracking.ts';
import { cachedScope } from './list-cache.ts';
import { canWrite, contactFor, type Admin } from './admin.ts';

import { gradeWait } from './grade-wait.js';

type Body = Record<string, any>;
type Row = Record<string, any>;
// ids: نطاق معرّفات يحددها المستدعي (جدول التقدم الموحد لأعضاء دفعة)، بالحساب نفسه بلا دور خبير
export type ListScope = { kind: 'admin' } | { kind: 'xp'; expertId: string } | { kind: 'ids'; ids: string[] };

export const PER_DEFAULT = 50;
export const PER_MAX = 100;
export const EXPORT_CAP = 2000;
// سقف طابور التنقل (ids): معرّفات فقط، فيكفي لأي مجموعة مفلترة واقعية دون رد ضخم
export const IDS_CAP = 5000;
// الجاهزية المحفوظة (المرحلة 1ب) تُفلتر ويُرتَّب بها بعد تعبئتها الأولى وحدها (readinessBackfilled: مفتاح app_settings
// تكتبه scripts/backfill-readiness.ts). قبلها يُتجاهل الفلتر ويُرتَّب بالتسليم، والرد يقول ready_enabled:false فيُخفى في الشاشة

const P_COLS = 'id, full_name, organization_id, organization_name, work_scope, is_demo, is_test';
const C_COLS = 'participant_id, status, readiness, revisions, submitted_at, reviewed_at, reviewed_by, score, sponsor_status, sponsor_invited_at, sponsor_expires_at, approved_at, approved_by, updated_at, doc_options, scores';
// status: حالة تسليم البطاقة، منها حالة البطاقة في مرحلة «البطاقة» (cardStateKey، قرار المالك 2026-12-09) بلا قراءة ثانية
const charterQ = (cols = 'id, participant_id, status, submitted_at, reviewed_at, review_owner, learning_models!inner(key)') => db.from('model_submissions').select(cols).eq('learning_models.key', CHARTER_KEY);

/** الجسم ← استعلام نظيف: view وstatus القديمان يُترجمان إلى stage وflag، وما سوى المفاتيح المعروفة يُترك */
export function listQuery(b: Body = {}, readyOn = false) {
  const q: Record<string, string> = {};
  for (const k of LIST_KEYS) if (b[k] != null && String(b[k]).trim()) q[k] = String(b[k]).trim().slice(0, 200);
  if (!q.stage && !q.flag && !q.turn) Object.assign(q, Object.fromEntries(Object.entries(viewQuery(b.view || b.status)).filter(([, v]) => v)));
  if (!readyOn) { delete q.ready; if (/^-?ready$/.test(q.sort || '')) delete q.sort; }
  q.sort = defaultSort(q);
  return q;
}

// المجموعة الأساسية: المشاركون (listed: بلا حسابات العرض) ووثائقهم وبطاقاتهم بالتوازي، بصفحات حتى تنفد
async function baseSet(scope: ListScope) {
  const msg = 'تعذّر قراءة المبادرات الآن، حاول بعد قليل';
  if (scope.kind === 'xp') {
    const { myParticipantIds, myTeamParticipantIds } = await import('./advisor.ts');
    // journey-guard: xp.capstones وxp.capstones-export خارج XP_NO_JOURNEY، فيرفض الموجّه من لا خدمة رحلة له قبل الوصول هنا
    // نطاق المبادرات (فرق الخبراء، المرحلة 1): مشاركوه ومشاركو دفعاته المفعّلة الفريق، ولكل صف دوره (computed)
    const own = await myParticipantIds(scope.expertId);
    const got: { memberships?: any[] } = {};
    const ids = await myTeamParticipantIds(scope.expertId, own, got);
    if (!ids.length) return { people: [], caps: [], cards: [], own: new Set<string>(), memberships: got.memberships };
    const [people, caps, cards] = await Promise.all([
      allFor(ids, () => listed(db.from('participants').select(P_COLS)).order('id'), 'id'),
      allFor(ids, () => db.from('capstones').select(C_COLS).order('participant_id')),
      allFor(ids, () => charterQ().order('id')),
    ]);
    return { people, caps, cards, own: new Set<string>(own), memberships: got.memberships };
  }
  if (scope.kind === 'ids') {
    const ids = [...new Set(scope.ids.filter(Boolean))];
    if (!ids.length) return { people: [], caps: [], cards: [], own: null as Set<string> | null, memberships: undefined as any[] | undefined };
    const [people, caps, cards] = await Promise.all([
      allFor(ids, () => listed(db.from('participants').select(P_COLS)).order('id'), 'id'),
      allFor(ids, () => db.from('capstones').select(C_COLS).order('participant_id')),
      allFor(ids, () => charterQ().order('id')),
    ]);
    return { people, caps, cards, own: null as Set<string> | null, memberships: undefined as any[] | undefined };
  }
  const [people, caps, cards] = await Promise.all([
    all((f, t) => listed(db.from('participants').select(P_COLS)).order('id').range(f, t), msg),
    all((f, t) => db.from('capstones').select(C_COLS).order('participant_id').range(f, t), msg),
    all((f, t) => charterQ().order('id').range(f, t), msg),
  ]);
  return { people, caps, cards, own: null as Set<string> | null, memberships: undefined as any[] | undefined };
}

// الحقول المحسوبة لكل صف في الذاكرة: المرحلة والجهة والدفعة والمراجع ومنذ متى ينتظر. legacy: ما بدأ وحده
async function computed(scope: ListScope, legacy: boolean) {
  const { people, caps, cards, own: ownIds, memberships } = await baseSet(scope);
  const cap = new Map(caps.map((c: Row) => [c.participant_id, c]));
  const card = new Set(cards.map((c: Row) => c.participant_id));
  const cardRow = new Map(cards.map((c: Row) => [c.participant_id, c]));
  const base = (people as Row[]).filter((p) => !legacy || cap.has(p.id) || card.has(p.id));
  // المراجع والدفعة من resolveAdvisors (pickCohort نفسها)، بقراءات معدودة للجميع. تعذّره: المراجع مجهول ولا خيارات له
  const { resolveAdvisors } = await import('./advisor.ts');
  const { reviewerState } = await import('./model-review.js');
  let adv: Map<string, any> | null = null;
  try { adv = await resolveAdvisors(base as any[], { whole: scope.kind === 'admin' }); } catch (e) { console.error('initiative list reviewers:', (e as Error)?.message || e); }
  // دور الخبير لكل صف (فرق الخبراء، المرحلة 1) من resolveAdvisors نفسها وقراءة واحدة لعضويته: my_role وcan_decide.
  // فشل مغلق: تعذّر المقرِّر أو العضوية يرمي 503، ولا تُعرض مبادرات بلا دور معروف
  let roles: Map<string, any> | null = null;
  if (scope.kind === 'xp') {
    // الفشل المغلق لما أضافه نطاق الفريق وحده: من كل صفوفه من نطاقه القديم (myParticipantIds) يعود للمسار المتدهور
    // كما كان (المراجع مجهول، بلا my_role)، فلا يُفرغ تعذّر عابر «مبادراتي» لخبير لا تمسه الميزة
    const teamAdded = base.some((p) => !ownIds?.has(p.id));
    if (!adv && teamAdded) throw new Fail('تعذّر قراءة المبادرات الآن، حاول بعد قليل', 503, 'busy');
    if (adv) {
      const { rolesFromResolved, teamMembershipsOf } = await import('./advisor.ts');
      roles = rolesFromResolved(scope.expertId, adv, memberships ?? (await teamMembershipsOf({ expertId: scope.expertId })).rows);
    }
  }
  // إعداد البرنامج لمن قد يكون «بانتظار الراعي»، بالدفعة التي عرفها resolveAdvisors (لا قراءة لكل صف)
  const cohortOfRow = adv ? new Map([...adv.entries()].filter(([, a]) => a.cohort !== undefined).map(([id, a]) => [id, a.cohort])) : null;
  // ومعه إعداد المقدَّمة والمعادة لمهل الانتظار لكل طرف (المرحلة 4)، في القراءة المعدودة نفسها
  const sponsorCfg = await sponsorCfgFor(base.map((p) => cap.get(p.id)).filter(Boolean), cohortOfRow, ['submitted', 'returned', ...(scope.kind === 'xp' ? ['accepted'] : [])]);
  const now = Date.now();
  const { canDecide } = await import('./logic.js');
  // «عند من الآن» لنطاق الإدارة وحده، وبقراءة المشرف نفسها في صندوقها (review-owners.ts)
  const forAdmin = scope.kind === 'admin';
  const sup = forAdmin ? await import('./fallback-advisor.ts').then((m) => m.fallbackExpert()).catch(() => null) : null;
  // التظلّم المفتوح والرأي الثاني المعلّق (grade-wait.js): للإدارة وحدها، فلا يصل خبيرًا أن على الوثيقة تظلّمًا. والطلبات تُقرأ حين تلزم
  const pend = forAdmin ? base.filter((p) => gradeWait(cap.get(p.id))?.kind === 'second').map((p) => p.id) : [];
  const requests = pend.length ? await import('./capstone-second.ts').then((m) => m.liveRequestsOf(pend)).catch(() => new Map<string, any>()) : new Map<string, any>();
  const rows = base.map((p) => {
    const c = cap.get(p.id) || null;
    const cfg = sponsorCfg.get(p.id) || null;
    const stage = initiativeStageKey(c || { status: null, has_card: card.has(p.id) }, cfg);
    const a = adv?.get(p.id);
    const expert = a ? a.expert : undefined;
    // حساب الاختبار بلا مراجع لا يُعدّ «بلا مراجع»: يُعرض مجهولًا كما في قاعدة العد
    const raw = adv ? reviewerState(expert) : null;
    const state = raw === 'none' && p.is_test ? null : raw;
    const cardOf = stage === 'card' ? cardRow.get(p.id) || null : null;
    const grade = forAdmin ? gradeWait(c, requests.get(p.id)) : null;
    const wait = grade ? gradeWaitOf(grade, now) : waitOf(stage, c, cardOf, cfg, now);
    return {
      participant_id: p.id, participants: p, cap: c, has_card: card.has(p.id),
      full_name: p.full_name || null, organization: p.organization_name || null, org_id: p.organization_id || null, scope: p.work_scope || null,
      cohort_id: a?.cohort_id || null, cohort: a ? a.cohort ?? null : undefined, initiative_stage: stage,
      // حالة البطاقة لكل من له بطاقة في أي مرحلة (المرحلة 3): للفلتر والعرض الجاهز. تفصيل «البطاقة» يعدّها في مرحلتها وحدها
      card_state: card.has(p.id) ? cardStateKey(cardRow.get(p.id)?.status ?? null) : null,
      reviewer: state ? { state, name: expert?.full_name || null } : null, reviewer_id: expert?.id || null,
      status: c ? c.status : card.has(p.id) ? 'draft' : null,
      readiness: c?.readiness ?? null, revisions: c?.revisions ?? 0, submitted_at: c?.submitted_at || null, reviewed_at: c?.reviewed_at || null,
      score: c?.score ?? null, sponsor_status: c?.sponsor_status || null, sponsor_state: c ? sponsorState(c) : null, approved_at: c?.approved_at || null,
      decided: !!c?.reviewed_by, decided_by: null as string | null,
      ...wait,
      ...(forAdmin ? { turn: turnOf({ stage, card_state: cardOf ? cardStateKey(cardOf.status ?? null) : null, at: (stage === 'card' ? cardOf : c)?.submitted_at || null,
        reviewer_id: raw === 'assigned' ? expert?.id || null : null, review_owner: stage === 'card' ? cardOf?.review_owner || null : null, supervisor: !!adv && !!sup && isCounted(p), grade: grade?.kind || null }, now), grade_wait: grade?.kind || null } : {}),
      // ما تُعاد منه قراءة الصف للمستقل (blindRow). enrichPage تسمي حقول الرد، فلا يخرجان
      ...(scope.kind === 'xp' ? { cfg, card_row: cardRow.get(p.id) || null } : {}),
      ...(roles ? { my_role: roles.get(p.id)?.role ?? null, can_decide: canDecide(roles.get(p.id)?.role ?? null),
        // النائب غير المعتمد: «بانتظار الاعتماد» حيث يقرّر النائب لو اعتُمد (مشارك على مستوى الدفعة) وحده، كـnotDeciderAr
        ...(roles.get(p.id)?.role === 'deputy' ? { deputy_waits: roles.get(p.id)?.via === 'cohort' } : {}) } : {}),
      // النائب غير المعتمد ينتظر الاعتماد ليقرّر فقط حين يقرّر قائد الدفعة (notDeciderAr في advisor.ts)
      ...(roles?.get(p.id)?.role === 'deputy' ? { deputy_waits: roles.get(p.id)?.via === 'cohort' } : {}),
    };
  });
  // الخبير: من بقي بلا دور (خارج المقرِّر والفريق، أو مجهول) لا يُعرض ولو كان في نطاقه القديم بالتبعية
  return { rows: roles ? rows.filter((r) => r.my_role != null || ownIds?.has(r.participant_id)) : rows, reviewersOk: !!adv };
}

// منذ متى ينتظر الصف ومن ينتظره
function waitOf(stage: string, c: Row | null, card: Row | null, cfg: unknown, now: number) {
  const since = waitingSince(stage, c, card);
  const waited = waitedDays(since, now);
  return { waiting_since: since, waited_days: waited, waiting: stage === 'card' ? cardWaitingFor(card, waited, cfg, now) : SLA_PARTY[stage] ? waitingFor(stage, waited, cfg) : null };
}

function gradeWaitOf(grade: { at: string | null }, now: number) {
  const waited = waitedDays(grade.at, now);
  return { waiting_since: grade.at, waited_days: waited, waiting: gradeWaitingFor(grade, waited, now) };
}

/** صف المبادرة كما يقرؤه المحكّم المستقل: الوثيقة المقيَّمة أو المعادة تُقرأ «قُدّمت» كما في الوثيقة نفسها (blind-doc.js)، وما يُشتق
 *  من قرار غيره يسقط أو يُعاد حسابه من التسليم وحده. الأصل لا يتغير (قد يكون في الذاكرة) */
// name وkey: من لا يصل المشارك إلا بفريق الدفعة لا يرى هويته ولا معرّفه (row_key مفتاح بنده) ولا أن وثيقته اعتُمدت، ومن يرشده يبقى
// اسمه عنده كما كان
function blindRow(r: Row, now: number, name: string | null, key = ''): Row {
  const c: Row | null = r.cap ? { ...r.cap, status: (name ? judgeStatus : blindStatus)(r.cap.status), ...(name ? { approved_at: null } : {}), score: null, scores: null, revisions: null, reviewed_at: null, reviewed_by: null,
    sponsor_status: null, sponsor_invited_at: null, sponsor_expires_at: null, approved_by: null, updated_at: null, doc_options: null } : null;
  const stage = initiativeStageKey(c || { status: null, has_card: r.has_card }, r.cfg);
  return { ...r, ...(name ? { full_name: name, row_key: key, participants: null, organization: null, org_id: null, scope: null, approved_at: null } : {}), cap: c, initiative_stage: stage, status: c ? c.status : r.status, revisions: null, reviewed_at: null, score: null,
    sponsor_status: null, sponsor_state: null, card_state: null, decided: false, decided_by: null,
    ...waitOf(stage, c, stage === 'card' && r.card_row ? blindSubmission(r.card_row) : null, r.cfg, now) };
}
// معرّف الصف كما يخرج في الرد: مفتاح بنده للمحجوب، ومعرّف المشارك لغيره
const rowId = (r: Row): string => (typeof r.row_key === 'string' ? r.row_key : String(r.participant_id));
// المحكّم المستقل على وثيقة لا يقرّرها، ورئيس لجنتها حتى يكتب ملخصها (panel-judge.ts blindScope). تُقرأ مهامه مع كل طلب، لا من ذاكرة القائمة
async function forIndependent(expertId: string, rows: Row[]): Promise<Row[]> {
  if (!rows.some((x) => x.can_decide !== true)) return rows;
  const { blindScope } = await import('./panel-judge.ts');
  const { independent, nameless } = await blindScope(expertId);
  if (!independent.size && !nameless.size) return rows;
  const now = Date.now();
  const hit = (x: Row) => (independent.has(x.participant_id) || nameless.has(x.participant_id)) && x.can_decide !== true;
  const faceless = rows.filter((x) => hit(x) && nameless.has(x.participant_id)).map((x) => x.participant_id as string);
  const [names, keys] = await Promise.all([blindNamesFor(expertId, faceless), blindKeysFor(expertId, faceless)]);
  return rows.map((x) => (!hit(x) ? x : nameless.has(x.participant_id) ? blindRow(x, now, names.get(x.participant_id) || BLIND_AR.unknown, keys.get(x.participant_id) || '') : blindRow(x, now, null)));
}

// الاسم من البطاقة: للمجموعة كلها حين يُبحث، وللصفحة وحدها في غيره
async function titlesFor(ids: string[]) {
  const got = ids.length ? await allFor(ids, () => charterQ('id, participant_id, answers, learning_models!inner(key)').order('id')) : [];
  return new Map(got.map((c: Row) => [c.participant_id, String(c.answers?.title || '').trim() || null]));
}

// cached: القائمة وحدها تقرأ المجموعة من ذاكرة النطاق (list-cache.ts)، والتنزيل والإجراءات الجماعية والحزمة من القاعدة.
// الصفوف المحفوظة لا تُعدَّل هنا إلا decided_by، ويُعاد حسابه لكل طلب يحتاجه
async function filtered(scope: ListScope, q: Record<string, string>, legacy: boolean, { cached = false, fresh = false } = {}) {
  const key = !legacy && cached && scope.kind !== 'ids' ? (scope.kind === 'xp' ? `xp:${scope.expertId}` : 'admin') : '';
  const { rows: all0, reviewersOk } = key ? await cachedScope(key, () => computed(scope, false), { fresh }) : await computed(scope, legacy);
  // قبل الفلاتر والترتيب والعد والتجميع، فلا يُستنتج منها ما لا يظهر في الصف
  const rows: Row[] = scope.kind === 'xp' ? await forIndependent(scope.expertId, all0) : all0;
  let titles: Map<string, string | null> | null = null;
  if (q.q) titles = await titlesFor(rows.map((r) => r.participant_id));
  // من قرر (الإدارة أو المستشار) من سجل القرار، للمجموعة حين يُطلب وحده
  if (q.decided === 'admin' || q.decided === 'advisor') {
    const kinds = await decidersOf(DECISION_ACTIONS, rows.filter((r) => r.decided).map((r) => r.participant_id)).catch(() => ({} as Record<string, string>));
    for (const r of rows) r.decided_by = kinds[r.participant_id] || null;
  }
  const needle = q.q ? norm(q.q) : '';
  const preds = predicates(q, { match: needle ? (x: Row) => norm([x.full_name, x.organization, titles?.get(x.participant_id)].filter(Boolean).join(' ')).includes(needle) : null });
  const hits = sortInitiatives(rows.filter((x) => Object.values(preds).every((f) => f(x))), q.sort);
  return { rows, hits, preds, titles, reviewersOk };
}

// خيارات الحقول من المجموعة كلها: الجهات والدفعات والمراجعون، كل منها بعدده
async function facetsOf(rows: Row[], reviewersOk: boolean) {
  const count = (key: (r: Row) => string | null, name: (r: Row) => string | null) => {
    const m = new Map<string, { id: string; name: string | null; n: number }>();
    for (const r of rows) { const k = key(r); if (!k) continue; const x = m.get(k) || { id: k, name: name(r), n: 0 }; x.n += 1; m.set(k, x); }
    return [...m.values()].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'));
  };
  // الأسماء من صفوف الدفعات التي قرأها resolveAdvisors نفسه، وما غاب يُقرأ (لا يحدث إلا إن تعذّر)
  const cname = new Map<string, string | null>(rows.filter((r) => r.cohort?.id).map((r) => [r.cohort.id, r.cohort.name || null]));
  const missing = [...new Set(rows.map((r) => r.cohort_id).filter((id) => id && !cname.has(id)))];
  if (missing.length) { const { data: cs } = await db.from('cohorts').select('id, name').in('id', missing); for (const c of (cs || []) as Row[]) cname.set(c.id, c.name || null); }
  return {
    orgs: count((r) => r.org_id, (r) => r.organization),
    cohorts: count((r) => r.cohort_id, (r) => cname.get(r.cohort_id) ?? null),
    reviewers: reviewersOk ? count((r) => r.reviewer_id, (r) => r.reviewer?.name || null) : [],
  };
}

// إثراء الصفحة: الاسم، والمتابعة للمعتمدة، وتعذّر الإشعار للمقدَّمة، ومن قرر، والجاهزية الحية لما قيد البناء، وحالة الإدارة.
// الصفوف تبقى بشكل capstones[] القديم (CAP_TABLE) ومعها الحقول الجديدة
// معرّفات أُرسل فرقها حديثًا إلى refreshReadiness (ذاكرة الدالة وحدها)، فلا يتكرر العمل في الخلفية مع كل عرض
const driftQueued = new Map<string, number>();
/** أسطر القرار وتعذّر الإشعار لمعرّفات الصفحة، بصفحات مرتبة حتى تنفد (audit_log_entity_action_idx) */
async function auditLinesFor(ids: string[]): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = (must(await db.from('audit_log').select('id, entity_id, action, actor, actor_type, after, created_at').in('action', [...DECISION_ACTIONS, CAPSTONE_MAIL_SKIPPED]).in('entity_id', ids).order('created_at').order('id').range(from, from + 999)) ?? []) as any[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

// completeness=false: بلا بناء للاكتمال (الوضع القديم بسقف 300 لمن لا يعرض العمود)، فلا يُبنى إلا ما قيد البناء كما كان
export async function enrichPage(page: Row[], { titles = null, adminStage = true, completeness = true }: { titles?: Map<string, string | null> | null; adminStage?: boolean; completeness?: boolean } = {}) {
  if (!page.length) return [];
  const ids = page.map((r) => r.participant_id);
  const title = titles || await titlesFor(ids);
  const caps = page.map((r) => r.cap).filter(Boolean);
  const approvedIds = page.filter((r) => r.status === 'approved').map((r) => r.participant_id);
  const subIds = page.filter((r) => r.status === 'submitted').map((r) => r.participant_id);
  const skippedAt: Record<string, string> = {};
  const lastActor: Record<string, { at: string; email: string }> = {};
  // صفوف المشاركين كاملة للصفحة مرة واحدة: الجاهزية الحية وحالة الإدارة تقرآنها معًا (المرحلة 3)
  const scored = caps.filter((c) => ['accepted', 'approved'].includes(String(c.status)) && c.score != null);
  // الاكتمال (docCompleteness، قرار المالك 2026-12-09) لكل صف له وثيقة أو بطاقة في الصفحة، ببناء واحد مع الجاهزية الحية
  const docIds = completeness ? page.filter((r) => r.cap || r.has_card).map((r) => r.participant_id) : [];
  const needPeople = adminStage && scored.length || docIds.length > 0 || page.some((r) => (r.cap ? LIVE_READINESS.includes(r.cap.status) : r.has_card));
  // counting-exempt: معرّفات صفوف الصفحة نفسها، والقراءة لحساب حالها لا للعد
  const people = needPeople ? ((must(await db.from('participants').select('*').in('id', ids)) ?? []) as Row[]) : [];
  const cohorts = new Map(page.filter((r) => r.cohort !== undefined).map((r) => [r.participant_id, r.cohort]));
  const [tr, decided, facts, stages] = await Promise.all([
    approvedIds.length ? db.from('capstones').select('participant_id, status, approved_at, snapshot').in('participant_id', approvedIds).then((r) => trackingFor((must(r) ?? []) as any[])) : Promise.resolve({} as Record<string, any>),
    // من قرر وتعذّر الإشعار من سجل التدقيق باستعلام واحد للصفحة (audit_log_entity_action_idx)، بقاعدة decidersFrom نفسها
    // بصفحات حتى تنفد (حد PostgREST 1000 صف)، فلا يُقطع تاريخ صفحة طويلة بصمت
    auditLinesFor(ids).then((rows) => {
      const reviewed = new Set(page.filter((x) => x.reviewed_at).map((x) => x.participant_id));
      const sub = new Set(subIds);
      for (const x of rows) if (x.action === CAPSTONE_MAIL_SKIPPED && sub.has(x.entity_id) && (!skippedAt[x.entity_id] || x.created_at > skippedAt[x.entity_id])) skippedAt[x.entity_id] = x.created_at;
      const lines = rows.filter((x) => x.action !== CAPSTONE_MAIL_SKIPPED && reviewed.has(x.entity_id));
      // بريد آخر من قرر لكل صف (للاسم في عمود «قرره»، المرحلة 4): يُستعمل للبحث عن اسم المستشار وحده ولا يخرج في الرد
      for (const x of lines) if (!lastActor[x.entity_id] || String(x.created_at || '') >= lastActor[x.entity_id].at) lastActor[x.entity_id] = { at: String(x.created_at || ''), email: String(x.actor || '').replace(/^expert:/, '').toLowerCase() };
      return decidersFrom(lines);
    }, () => ({} as Record<string, string>)),
    docFactsFor(caps, page.filter((r) => !r.cap && r.has_card).map((r) => r.participant_id), people, docIds),
    adminStage ? adminStagesOf(scored, { people, cohorts }).catch(() => ({} as Record<string, string>)) : Promise.resolve({} as Record<string, string>),
  ]);
  const live = facts.live;
  // الفرق بين الحي والمحفوظ لما قيد البناء: القراءة لا تكتب، وتُرسل الفرق إلى نقطة التحديث الواحدة بعد الرد، وتعرض الحي
  const drift = page.filter((r) => r.cap && LIVE_READINESS.includes(r.cap.status) && live[r.participant_id] != null
    && Math.round(Number(live[r.participant_id])) !== (r.cap.readiness == null ? null : Math.round(Number(r.cap.readiness)))).map((r) => r.participant_id);
  // لا يُعاد إرسال المعرّف نفسه في كل عرض: مرة كل 10 دقائق للمعرّف (إن بقي الفرق لتعذّر متكرر أو تقريب)
  const now = Date.now();
  // المفتاح المعرّف مع القيمة الحية: قيمة جديدة تُرسل فورًا، والقيمة نفسها مرة كل 10 دقائق
  const key = (id: string) => `${id}:${Math.round(Number(live[id]))}`;
  const due = drift.filter((id) => !(now - (driftQueued.get(key(id)) ?? -Infinity) < 600e3));
  for (const id of due) driftQueued.set(key(id), now);
  if (driftQueued.size > 5000) for (const [k, at] of driftQueued) if (now - at >= 600e3) driftQueued.delete(k);
  if (due.length) refreshReadinessForLater(due);
  // اسم المستشار الذي قرر (عمود «قرره»): الإدارة لا أسماء لها في المنظومة فتُعرض بصفتها وحدها، ولا يخرج بريد أحد
  const advEmails = [...new Set(Object.entries(lastActor).filter(([pid]) => decided[pid] && decided[pid] !== 'admin').map(([, v]) => v.email).filter(Boolean))];
  const nameOf = new Map<string, string>();
  if (advEmails.length) {
    // journey-guard: اسم المستشار الذي قرر لعرضه في عمود «قرره» بقائمة الإدارة، قراءة اسم لا خدمة رحلة
    const { data: ex } = await db.from('experts').select('email, full_name').in('email', [...new Set([...advEmails, ...advEmails.map((m) => String(m).toLowerCase())])]);
    for (const e of (ex || []) as Row[]) if (e.email && e.full_name) nameOf.set(String(e.email).toLowerCase(), e.full_name);
  }
  return page.map((r) => {
    const pid = r.participant_id;
    // الجاهزية بقاعدة capstoneState: الحية تغلب المحفوظة لما قيد البناء، والمحفوظة لما سواه
    const readiness = capstoneState(r.cap || null, live[pid] ?? null).readiness;
    return {
      reviewer: r.reviewer, reviewer_id: r.reviewer_id, decided_by: decided[pid] || null,
      decider_name: decided[pid] && decided[pid] !== 'admin' ? nameOf.get(String(lastActor[pid]?.email || '').toLowerCase()) || null : null,
      mail_skipped: r.status === 'submitted' && !!skippedAt[pid] && (!r.submitted_at || skippedAt[pid] >= r.submitted_at),
      participant_id: rowId(r), full_name: r.full_name, organization: r.organization, scope: r.scope,
      initiative: title.get(pid) ?? null, status: r.status || 'draft', readiness, revisions: r.revisions,
      submitted_at: r.submitted_at, reviewed_at: r.reviewed_at, score: r.score, sponsor_status: r.sponsor_status, sponsor_state: r.sponsor_state, approved_at: r.approved_at,
      tracking: tr[pid] || null,
      initiative_stage: r.initiative_stage, stage_label: stages[pid] || null, org_id: r.org_id, cohort_id: r.cohort_id,
      // المحاور الثلاثة منفصلة (قرار المالك 2026-12-09): حالة البطاقة في «البطاقة»، والاكتمال، و«مكتملة» بعد «معتمدة»
      card_state: r.card_state ?? null, completeness: facts.complete[pid] ?? null, fully_complete: fullyComplete(r.status, facts.complete[pid] ?? null),
      decided: r.decided, ...(r.turn ? { turn: r.turn } : {}), ...(r.grade_wait ? { grade_wait: r.grade_wait } : {}), waiting_since: r.waiting_since, waited_days: r.waited_days, waiting: r.waiting ?? null,
      ...('my_role' in r ? { my_role: r.my_role, can_decide: r.can_decide, ...('deputy_waits' in r ? { deputy_waits: r.deputy_waits } : {}) } : {}),
      ...('deputy_waits' in r ? { deputy_waits: r.deputy_waits } : {}),
    };
  });
}

/** القائمة: صفحة مرتبة بعداداتها الوجهية وخيارات حقولها. بلا page: الوضع القديم (capstones وcap وtruncated) */
export async function listInitiatives(scope: ListScope, b: Body = {}) {
  const legacy = b.page == null;
  const readyOn = await readinessBackfilled();
  const q = listQuery(scope.kind === 'admin' ? b : { ...b, org: undefined }, readyOn);
  // rows_only: صفحة أخرى للفلاتر نفسها، فالعدادات والخيارات عند الشاشة من ردها السابق ولا تُحسب ثانية
  const rowsOnly = !legacy && !!b.rows_only;
  const { rows, hits: sorted, preds, titles, reviewersOk } = await filtered(scope, q, legacy, { cached: true, fresh: !!b.fresh });
  const counts = rowsOnly ? null : facetCounts(rows, preds, q);
  // التجميع (المرحلة 4): المجموعات من المجموعة المفلترة كلها بعدّها، والصفوف بالمجموعة ثم بالترتيب. المراجع لا يُجمع إن تعذّر
  const by = !legacy && GROUP_KEYS.includes(q.group) && (q.group !== 'reviewer' || reviewersOk) ? q.group : '';
  const groups = by ? groupsOf(sorted, by) : null;
  const hits = by ? orderByGroup(sorted, by, groups!) : sorted;
  if (legacy) {
    const page = hits.slice(0, CAPSTONE_LIST_CAP);
    const out = await enrichPage(page, { titles, adminStage: false, completeness: false });
    return { success: true, cap: CAPSTONE_LIST_CAP, truncated: hits.length > page.length, total: hits.length, capstones: out, rows: out, page: 1, per: CAPSTONE_LIST_CAP, counts, ready_enabled: readyOn };
  }
  const per = Math.min(PER_MAX, Math.max(1, Math.floor(Number(b.per)) || PER_DEFAULT));
  const pages = Math.max(1, Math.ceil(hits.length / per));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(b.page)) || 1));
  const slice = hits.slice((page - 1) * per, page * per);
  const out = (await enrichPage(slice, { titles })).map((x, i) => (by ? { ...x, group_key: groupKeyOf(slice[i], by) } : x));
  // ids: ترتيب المعرّفات للمجموعة المفلترة كلها (معرّفات فقط)، لطابور «السابق والتالي» في صفحة المبادرة (المرحلة 2).
  // الترتيب نفسه الذي تُقطع منه الصفحات، فالتالي بعد آخر صف في صفحة هو أول صف في التي تليها. بسقف IDS_CAP صريح
  const idsOut = b.ids ? { ids: hits.slice(0, IDS_CAP).map(rowId), ids_truncated: hits.length > IDS_CAP } : {};
  const facetsOut = rowsOnly ? { rows_only: true } : { counts, facets: await facetsOf(rows, reviewersOk), ...(scope.kind === 'admin' ? { summary: turnSummary(rows) } : {}) };
  return { success: true, rows: out, capstones: out, total: hits.length, page, per, pages, sort: q.sort, ...facetsOut, ...(by ? { group: by, groups } : {}), ready_enabled: readyOn, ...idsOut };
}

// الفلاتر في سطر التدقيق: المفاتيح المعروفة وحدها، والبحث بطوله لا بنصه (أقل ما يلزم)
export function sanitizeFilters(q: Record<string, string>) {
  const out: Record<string, unknown> = {};
  for (const k of LIST_KEYS) if (k !== 'q' && q[k]) out[k] = q[k];
  if (q.q) out.q_len = String(q.q).length;
  return out;
}

/** التنزيل: الفلاتر نفسها، بسقف EXPORT_CAP صريح، والإثراء بصفحات من 200. سطر capstones.export ولو قُص.
 *  البريد للإدارة الكاتبة وحدها (contactFor)، ولا يصل الخبير */
export async function exportInitiatives(actor: { kind: 'admin'; admin: Admin } | { kind: 'xp'; expert: { id: string; email: string } }, b: Body = {}, cap = EXPORT_CAP) {
  const scope: ListScope = actor.kind === 'admin' ? { kind: 'admin' } : { kind: 'xp', expertId: actor.expert.id };
  const q = listQuery(actor.kind === 'admin' ? b : { ...b, org: undefined }, await readinessBackfilled());
  const { hits, titles } = await filtered(scope, q, false);
  const take = hits.slice(0, cap);
  const truncated = hits.length > take.length;
  let rows: Row[] = [];
  for (let i = 0; i < take.length; i += 200) rows.push(...await enrichPage(take.slice(i, i + 200), { titles }));
  if (actor.kind === 'admin' && canWrite(actor.admin)) {
    // counting-exempt: بريد صفوف التنزيل نفسها بمعرّفاتها، لا عدّ
    const got = await allFor(rows.map((r) => r.participant_id), () => db.from('participants').select('id, email').order('id'), 'id');
    const email = new Map(got.map((x: Row) => [x.id, x.email || null]));
    rows = rows.map((r) => ({ ...r, email: email.get(r.participant_id) ?? null }));
  }
  if (actor.kind === 'admin') rows = contactFor(actor.admin, rows);
  const after = { filters: sanitizeFilters(q), count: rows.length, truncated };
  if (actor.kind === 'admin') await audit('admin', actor.admin.email, 'capstones.export', 'capstones', null, null, after);
  else await audit('system', `expert:${actor.expert.email}`, 'capstones.export', 'capstones', null, null, { as: 'advisor', ...after });
  return { success: true, rows, total: hits.length, truncated, cap };
}

/** صفوف المبادرات المحسوبة لمعرّفات محددة (جدول التقدم الموحد): الحساب نفسه الذي تقرؤه القائمة، بلا فلتر ولا ترتيب */
export async function initiativeRowsFor(ids: string[]) {
  return (await computed({ kind: 'ids', ids }, false)).rows;
}

/** «تحديد كل نتائج الفلتر» (المرحلة 5): المعرّفات والأسماء بالفلاتر نفسها وقاعدة القائمة نفسها، والنطاق من الجلسة (xp بلا org) */
export async function filteredItems(scope: ListScope, filters: Body = {}) {
  const q = listQuery(scope.kind === 'admin' ? filters : { ...filters, org: undefined }, await readinessBackfilled());
  const { hits } = await filtered(scope, q, false);
  // key: ما يخرج في الرد بدل المعرّف للصف المحجوب
  return hits.map((r) => ({ id: String(r.participant_id), name: (r.full_name as string) || null, ...(typeof r.row_key === 'string' ? { key: r.row_key as string } : {}) }));
}

// أفعال الخبير (xp.capstones وxp.capstones-export): نطاقه من جلسته (e.id) وحده
export async function xpList(e: { id: string }, b: Body) { return await listInitiatives({ kind: 'xp', expertId: e.id }, b); }
export async function xpExport(e: { id: string; email: string }, b: Body) { return await exportInitiatives({ kind: 'xp', expert: { id: e.id, email: e.email } }, b); }

/** حزمة الوثائق من القائمة (docs-bundle.ts): صفوف النتائج بالفلاتر نفسها وقاعدة القائمة نفسها، مع عنوان المبادرة واسم الدفعة. للإدارة وحدها */
export async function bundleItems(filters: Body = {}) {
  const q = listQuery(filters, await readinessBackfilled());
  const { hits } = await filtered({ kind: 'admin' }, q, false);
  const titles = await titlesFor(hits.map((r) => r.participant_id));
  const cname = new Map<string, string | null>(hits.filter((r) => r.cohort?.id).map((r) => [r.cohort.id, r.cohort.name || null]));
  const missing = [...new Set(hits.map((r) => r.cohort_id).filter((id) => id && !cname.has(id)))];
  if (missing.length) { const { data: cs } = await db.from('cohorts').select('id, name').in('id', missing); for (const c of (cs || []) as Row[]) cname.set(c.id, c.name || null); }
  return { filters: sanitizeFilters(q), hits, titles, cohortName: (id: string | null) => (id ? cname.get(id) ?? null : null) };
}
