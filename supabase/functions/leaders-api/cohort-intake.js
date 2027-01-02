// ════════════════════════════════════════════════════════════════
// الدفعة هي الوحدة الوحيدة (ترحيل 20261128160000): منطق خالص مشترك بين الخادم (cohort-intake.ts) ولوحة الإدارة
// ════════════════════════════════════════════════════════════════
// لكل جهة دفعة استقبال واحدة (cohorts.is_intake)، ولمن لا جهة له «المنصة العامة» وهي الدفعة المفتوحة القائمة (is_default).
// الإلحاق نفسه ذري في القاعدة (place_participant)، وهنا ما يُحسب بلا قاعدة: مصدر الإلحاق، ومن لا دفعة له وإلى أين يُلحق
// (معاينة أداة الإلحاق)، وبصمة الخطة، وقائمة انتظار الجهة.

export const PLACEMENT_SOURCES = ['link', 'code', 'platform', 'manual'];
export const PLACEMENT_SOURCE_AR = { link: 'رابط تسجيل الجهة', code: 'رمز رعاية', platform: 'المنصة العامة', manual: 'الإدارة' };
export const INTAKE_SUFFIX_AR = 'الاستقبال';
export const PLATFORM_NAME_AR = 'المنصة العامة';

/** مصدر الإلحاق عند التسجيل أو الربط: رمز رعاية، أو جهة بلا رمز (رابطها أو نطاق بريدها)، أو المنصة العامة */
export function placementSource({ organization_id = null, sponsor_code = null } = {}) {
  if (!organization_id) return 'platform';
  return sponsor_code ? 'code' : 'link';
}

const active = (e) => e && e.status !== 'withdrawn';

// ترتيب place_participant نفسه: coalesce(starts_on::timestamptz, created_at) تنازليًا
const stamp = (c) => { const t = Date.parse(c?.starts_on || c?.created_at || ''); return Number.isNaN(t) ? -Infinity : t; };
/** دفعة الجهة الجارية كما يختارها place_participant للمسجل الجديد (وorgCohort في logic.js): أحدث دفعة مفتوحة أو جارية، لا المفتوحة العامة ولا الاستقبال
 * @param {any[]} cohorts @param {string|null} orgId */
export function orgCurrentCohort(cohorts = [], orgId = null) {
  if (!orgId) return null;
  return (cohorts || []).filter((c) => c.organization_id === orgId && !c.is_default && !c.is_intake && (c.status === 'open' || c.status === 'running'))
    .sort((a, b) => stamp(b) - stamp(a))[0] || null;
}
/** سبب البقاء في المنصة العامة (cohort_placements.reason) */
export const WAIT_REASON_AR = { full: 'دفعته ممتلئة', closed: 'دفعته مغلقة', no_intake: 'تعذّر إنشاء دفعة استقبال (الجهة موقوفة أو برنامجها بلا نسخة)',
  // 20261212160000: دفعة الجهة على برنامج غير برنامج المنصة وله إنجاز، فلا يُنقل آليًا
  program_differs: 'برنامج مختلف: يحتاج قرارًا' };

/** لماذا لم يدخل دفعة جهته بعد فعل من الإدارة: أسباب الإلحاق أعلاه، وما يُعرف من الرعاية والحساب */
export const STAY_REASON_AR = { ...WAIT_REASON_AR, held: 'رعايته تنتظر قرارك في الطلبات', out: 'خارج البرنامج', test: 'حساب اختبار', private: 'في دفعة بلا جهة',
  other_org: 'في دفعة جهة أخرى', domain: 'رُبط بنطاق بريده: يحتاج قرارًا', pending: 'لم يُلحق بعد' };

/**
 * هل تتفق جهة الشخص مع دفعته؟ الحكم الواحد الذي تقرؤه القائمة والملف وقائمة الانتظار ونتيجة النقل:
 * match دفعة جهته، waiting له جهة وهو في المنصة العامة، mismatch في دفعة جهة وجهته غيرها أو بلا جهة، private له جهة وهو في
 * دفعة خاصة بلا جهة (جمع جهات مختلفة، مقصود)، والفارغ: لا دفعة، أو لا جهة له ولا لدفعته.
 * @param {string|null|undefined} orgId @param {{ organization_id?: string|null, is_default?: boolean }|null|undefined} cohort
 * @returns {'match'|'waiting'|'mismatch'|'private'|''}
 */
export function orgCohortState(orgId, cohort) {
  if (!cohort) return '';
  if (cohort.is_default) return orgId ? 'waiting' : '';
  if (!cohort.organization_id) return orgId ? 'private' : '';
  return cohort.organization_id === orgId ? 'match' : 'mismatch';
}

/** المعرّفات التي لها إلحاق قائم (غير منسحب) @param {{ participant_id: string, status?: string }[]} enrollments */
export function enrolledIds(enrollments = []) {
  return new Set((enrollments || []).filter(active).map((e) => e.participant_id));
}

/**
 * خطة إلحاق من لا دفعة له: لكل مشارك حقيقي بلا إلحاق قائم دفعته المستهدفة، استقبال جهته أو المنصة العامة.
 * target_id null: الدفعة تُنشأ عند التطبيق (لا استقبال للجهة بعد، أو لا منصة عامة)، ويُسمّى ما سيُنشأ.
 * @param {{ participants?: any[], enrollments?: any[], cohorts?: any[], orgs?: any[] }} world
 */
export function cohortlessPlan({ participants = [], enrollments = [], cohorts = [], orgs = [] } = {}) {
  const has = enrolledIds(enrollments);
  const intake = new Map((cohorts || []).filter((c) => c.is_intake && c.organization_id).map((c) => [c.organization_id, c]));
  const platform = (cohorts || []).find((c) => c.is_default) || null;
  const orgName = new Map((orgs || []).map((o) => [o.id, o.name || '']));
  return (participants || [])
    .filter((p) => p && !p.is_demo && !has.has(p.id))
    .map((p) => {
      if (p.organization_id) {
        const name = orgName.get(p.organization_id) || '';
        // دفعة الجهة الجارية أولًا (من كان يمر بها بلا إلحاق لا تتغير رحلته)، والاستقبال حين لا دفعة جارية
        const cur = orgCurrentCohort(cohorts, p.organization_id);
        if (cur) return { participant_id: p.id, full_name: p.full_name || '', organization_id: p.organization_id, organization: name, kind: 'org', target_id: cur.id, target: cur.name || '', creates: false };
        const c = intake.get(p.organization_id);
        return { participant_id: p.id, full_name: p.full_name || '', organization_id: p.organization_id, organization: name,
          kind: 'intake', target_id: c?.id || null, target: c?.name || `${name} · ${INTAKE_SUFFIX_AR}`, creates: !c };
      }
      return { participant_id: p.id, full_name: p.full_name || '', organization_id: null, organization: '',
        kind: 'platform', target_id: platform?.id || null, target: platform?.name || PLATFORM_NAME_AR, creates: !platform };
    })
    .sort((a, b) => String(a.participant_id).localeCompare(String(b.participant_id)));
}

/** نص البصمة: سطر لكل مشارك بدفعته المستهدفة، بترتيب ثابت، فأي تغيّر في من لا دفعة له أو في وجهته يغيّرها */
export const planHashInput = (rows = []) => (rows || [])
  .map((r) => `${r.participant_id}:${r.kind}:${r.target_id || `new:${r.organization_id || 'platform'}`}`)
  .sort().join('\n');

/** ملخص الخطة لكل دفعة مستهدفة */
export function planSummary(rows = []) {
  const by = new Map();
  for (const r of rows || []) {
    const k = r.target_id || `new:${r.organization_id || 'platform'}`;
    if (!by.has(k)) by.set(k, { target_id: r.target_id, target: r.target, kind: r.kind, creates: r.creates, organization: r.organization, count: 0 });
    by.get(k).count += 1;
  }
  return [...by.values()].sort((a, b) => b.count - a.count);
}

/**
 * قائمة انتظار الجهة: أعضاؤها الذين إلحاقهم القائم في دفعة ليست للجهة (بقوا في المنصة العامة لأن دفعتها امتلأت أو أُغلقت،
 * أو سجّلوا بلا رمز ثم ربطتهم جهتهم، فلا يُنقلون آليًا). النقل منها بـ«نقل إلى دفعة» في ملف المشارك.
 * من خرج من البرنامج وحساب الاختبار ليسا منها، كما في مرشح «جهته غير دفعته». held: من ينتظر طلب رعايته قرارًا
 * @param {{ members?: any[], enrollments?: any[], cohorts?: any[], placements?: any[], held?: string[] }} world @param {string} orgId
 */
export function waitingList({ members = [], enrollments = [], cohorts = [], placements = [], held = [] } = {}, orgId) {
  // آخر سطر إلحاق لكل مشارك: سبب بقائه في المنصة العامة
  const why = new Map();
  for (const r of [...(placements || [])].sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')))) why.set(r.participant_id, r.reason || null);
  const byId = new Map((cohorts || []).map((c) => [c.id, c]));
  const current = new Map();
  for (const e of [...(enrollments || [])].filter(active).sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))) {
    if (!current.has(e.participant_id)) current.set(e.participant_id, e);
  }
  return (members || []).filter((p) => p && !p.is_demo && !p.is_test && !['withdrawn', 'suspended'].includes(p.status) && p.organization_id === orgId).map((p) => {
    const e = current.get(p.id);
    const c = e ? byId.get(e.cohort_id) : null;
    return { p, c, e };
  }).map((x) => ({ ...x, state: orgCohortState(orgId, x.c) })).filter(({ c, state }) => c && state !== 'match')
    .map(({ p, c, e, state }) => {
      // سبب الإلحاق المسجل لمن في المنصة العامة، وإلا فمن نطاق بريده؛ ومن في دفعة خاصة أو دفعة جهة أخرى يُسمّى وضعه
      const reason = state === 'waiting' ? (held.includes(p.id) ? 'held' : null) || why.get(p.id) || (p.org_via === 'domain' ? 'domain' : null) : state === 'private' ? 'private' : 'other_org';
      return { participant_id: p.id, full_name: p.full_name || '', email: p.email || '', cohort_id: c.id, cohort: c.name || '', since: e.created_at || null, state,
        reason, reason_ar: STAY_REASON_AR[reason] || '' };
    });
}
