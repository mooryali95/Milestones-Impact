// ════════════════════════════════════════════════════════════════
// جاهزية الإطلاق: مصدر واحد للأحكام والنصوص
// ════════════════════════════════════════════════════════════════
// تقرؤه حالة النظام في اللوحة وتقرير الأسبوع (system.ts) وبوابات المراحل (scripts/ops/stage-gates.mjs)، كلٌّ بقراءته
// من القاعدة (الدالة بالعميل، والبوابات بالاستعلام المباشر)، ثم الحكم هنا على الصفوف نفسها. كانت اللوحة تعرض «3 من 4»
// والبوابات «1 من 8» (لا تعرف اللوحة مستشار الدفعة ولا المواعيد ولا الإعداد الختامي ولا إصدار المحتوى ولا قناة
// التنبيه)، وكانت تطلب تطبيق ترحيل مؤجل بقرار. منطق نقي بلا قاعدة، فيُختبر في vitest.

// أسرار الدالة التي لا قيمة افتراضية آمنة لها: بلا مفتاح التوقيع لا تصدر شهادة، وبلا قناة التنبيه (ALERT_CHANNELS) لا إنذار بغير البريد.
// البقية لها افتراضي آمن في docs/SECRETS.md. البوابة تشترطها بأسمائها، وحالة النظام تفحص قيمها
import { sessionsFor, sessionsReady, undatedAr } from './cohort-setup.js';
import { isRunning, LIVE } from './cohort-running.js';

export const REQUIRED_SECRETS = ['LEADERS_CERT_SIGNING_KEY'];

// قناة التنبيه بغير البريد: بوت سلاك (سرّاه معًا) أو رابط الويب، وأيهما ضُبط يكفي. كلاهما يحمل التنبيه نفسه
// (alertWebhook في _shared/mail.ts ينشر في سلاك ثم يرسل إلى الرابط)، فضبطهما معًا يوصل إلى قناتين لا مرتين إلى قناة.
export const ALERT_CHANNELS = [['LEADERS_SLACK_BOT_TOKEN', 'LEADERS_SLACK_CHANNEL'], ['LEADERS_ALERT_WEBHOOK']];
// اسم البند الناقص حين لا تُضبط أي منهما (يظهر في حالة النظام وتقرير الأسبوع وبوابات المراحل)
export const ALERT_CHANNEL_KEY = 'LEADERS_SLACK_BOT_TOKEN+LEADERS_SLACK_CHANNEL أو LEADERS_ALERT_WEBHOOK';

/** هل ضُبطت قناة تنبيه بغير البريد @param {(name: string) => boolean} has */
export const alertChannelOk = (has) => ALERT_CHANNELS.some((group) => group.every((n) => has(n)));

/** الأسرار المشترطة الناقصة بأسمائها، وقناة التنبيه بندًا واحدًا @param {(name: string) => boolean} has */
export function missingRequiredSecrets(has) {
  return [...REQUIRED_SECRETS.filter((n) => !has(n)), ...(alertChannelOk(has) ? [] : [ALERT_CHANNEL_KEY])];
}

// ── الترحيلات ──
// الوسم من سطور الترحيل الأولى (gateOf في scripts/ops/pending-migrations.mjs، مولَّد في migrations.js بـ migrations-list.mjs):
//   blocking  يُطبَّق بسير migrate.yml قبل نشر الدوال
//   tolerant  الدوال تعمل قبله وبعده، فيُطبَّق في أقرب نافذة
//   deferred  مؤجل بقرار مسمّى في سطره، ولا تعتمد عليه الدوال، فلا يُطبَّق قبل رفع التأجيل
// بوابة النشر تعدّ فوق ذلك ما في بيان المطبّق (applied-manifest.json) حاجبًا، وهو مطبّق على الإنتاج فلا يظهر هنا
export const MIGRATION_GATE_AR = { blocking: 'حاجب', tolerant: 'متسامح', deferred: 'مؤجل بقرار' };

/** ما لم يُطبَّق بترتيب المجلد، بوسمه وملاحظته
 * @param {string[]} names @param {Iterable<string>} applied @param {Record<string, string[]>} [gates] الوسم وملاحظته */
export function pendingMigrations(names, applied, gates = {}) {
  const done = new Set(applied);
  return names.filter((n) => !done.has(n)).map((name) => {
    const [gate, note] = gates[name] || ['blocking', ''];
    return { name, gate: MIGRATION_GATE_AR[gate] ? gate : 'blocking', note: note || '' };
  });
}

/** سطر واحد بالمجموعات الثلاث (سبب بوابة المراحل وتقرير الأسبوع) @param {{ name: string, gate: string }[]} pending */
export function migrationsSummary(pending) {
  return ['blocking', 'tolerant', 'deferred']
    .map((g) => [g, pending.filter((p) => p.gate === g).map((p) => p.name)])
    .filter(([, list]) => list.length)
    .map(([g, list]) => `${MIGRATION_GATE_AR[g]}: ${list.join('، ')}`)
    .join('؛ ');
}

// ── إعدادات اللوحة قبل أول دفعة ──
const newestOf = (list, kind) => list.filter((x) => x.kind === kind)
  .sort((a, b) => (b.version ?? 0) - (a.version ?? 0) || String(b.created_at).localeCompare(String(a.created_at)))[0];

/** بنود الإعداد: القياسان والبرنامج الافتراضي والشهادة، ونسخ البرامج إن قُرئت. where تبويب ضبطه في اللوحة
 * @param {{ instruments?: any[], certificate?: any, defaultPrograms?: number, programs?: any[] | null }} rows
 *   programs: id, name, archived_at, versions (عدد نسخه). غيابها (قراءة تعذّرت) يُسقط البند بدل أن يحكم بلا صفوف */
export function setupReadiness({ instruments = [], certificate = null, defaultPrograms = 0, programs = null } = {}) {
  const active = (kind) => instruments.find((x) => x.kind === kind && x.active);
  const base = active('baseline'), latest = newestOf(instruments, 'baseline'), post = active('post');
  const c = certificate || {};
  return [
    { key: 'baseline', ok: !!base && base.key === latest?.key, where: 'assessment',
      label: base ? (base.key === latest?.key ? `القياس القبلي المفعّل ${base.key}` : `المفعّل ${base.key} وأحدث نسخة ${latest.key}`) : 'لا قياس قبلي مفعّل' },
    { key: 'post', ok: !!post, where: 'assessment',
      label: post ? `القياس البعدي المفعّل ${post.key}` : 'القياس البعدي غير مفعّل، فلا يُقاس الأثر في نهاية البرنامج' },
    { key: 'program', ok: defaultPrograms > 0, where: 'programs', label: defaultPrograms ? 'برنامج افتراضي محدد' : 'لا برنامج افتراضي، فالدفعات الجديدة بلا قالب' },
    { key: 'certificate', ok: c.enabled !== false && !!c.signatory?.name && !!c.hours, where: 'certs',
      label: c.enabled === false ? 'الشهادات معطلة' : !c.signatory?.name ? 'الشهادة بلا موقّع' : !c.hours ? 'الشهادة بلا عدد ساعات' : 'الشهادة مكتملة الإعداد' },
    ...(programs ? [programVersions(programs)] : []),
  ];
}
// كل برنامج فعّال له نسخة محفوظة: الدفعة تُثبَّت على نسخة، والبرنامج بلا نسخة لا تُنشأ عليه دفعة حتى تُحفظ له
// (تُنشأ تلقائيًا من متطلباته، والبرنامج بلا متطلبات يبقى هنا حتى تُبنى رحلته)
function programVersions(programs) {
  const bare = programs.filter((p) => !p.archived_at && !(Number(p.versions) > 0));
  return { key: 'program-versions', ok: !bare.length, where: 'programs',
    label: bare.length ? `برامج فعّالة بلا نسخة محفوظة: ${bare.map((p) => p.name).join('، ')}` : 'لكل برنامج فعّال نسخة محفوظة',
    ...(bare.length ? { refs: bare.map((p) => ({ kind: 'program', id: p.id, name: p.name })) } : {}) };
}

// ── الإطلاق التجريبي (م2): الجهات ودفعاتها ──
// موعد قادم أو حديث (آخر 14 يومًا)، والجلسة بلا دفعة تعمّ الدفعات
const missingIn = (rows) => rows.filter((r) => !r.has).map((r) => (r.note ? `${r.name} (${r.note})` : r.name));
// ما ينقص بمعرّفه ونوعه (جهة أو دفعة): تفتح اللوحة ملف كلٍّ منها مباشرة. لا يدخل الحكم ولا النص، فالبوابات لا تتأثر
const refsIn = (rows) => rows.filter((r) => !r.has && r.id).map((r) => ({ kind: r.kind, id: r.id, name: r.name }));
// jsonb يصل كائنًا من العميل، وقد يصل نصًا من الاستعلام المباشر للبوابات
const asJson = (v) => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch { return v; } };
// «هل رُتبت جلسات الدفعة؟» من sessionsReady في cohort-setup.js وحده: الحكم نفسه في ملف الدفعة وصفحة الجهة وهنا. ورحلة السبرنتات
// تصل بخطتها على صف الدفعة (session_plan)، يقرؤها النظام بـwithSessionPlans والبوابات بـsessionPlans على الصفوف نفسها

/** بنود م2 الآلية من صفوف القاعدة. check معرّف نقطة البوابة، وwhere تبويب ضبطه في اللوحة (null: يُضبط خارجها)
 * @param {{ organizations?: any[], cohorts?: any[], sessions?: any[], finalEval?: unknown, advisors?: string[] | null }} rows
 *   organizations: id, name, status · cohorts: id, name, organization_id, status, is_default, advisor_expert_id, content_release, program_version_id, delivery
 *   (ومعها session_plan أو session_plan_failed) · sessions: cohort_id, active, starts_at, ends_at · finalEval: programs.final_eval للبرنامج الافتراضي
 *   advisors: معرّفات المستشارين الذين يخدمون في الرحلة فعلًا (journeyApproved)؛ غيابها يكتفي بوجود الإسناد */
export function launchReadiness({ organizations = [], cohorts = [], sessions = [], finalEval = null, advisors = null } = {}, now = Date.now()) {
  const orgCohorts = cohorts.filter((c) => c.organization_id && LIVE.has(c.status));
  const perOrg = organizations.filter((o) => o.status === 'active')
    .map((o) => ({ kind: 'org', id: o.id, name: o.name, has: cohorts.some((c) => c.organization_id === o.id && LIVE.has(c.status)) }));
  const advisor = orgCohorts.map((c) => ({ kind: 'cohort', id: c.id, name: c.name, has: !!c.advisor_expert_id && (!advisors || advisors.includes(c.advisor_expert_id)) }));
  const dated = orgCohorts.map((c) => ({ kind: 'cohort', id: c.id, name: c.name, has: sessionsReady(c, sessionsFor(c, sessions, now)), unread: !!c.session_plan_failed,
    planned: !!c.session_plan, note: c.session_plan ? `${c.session_plan.total - c.session_plan.missing.length} من ${c.session_plan.total}` : '' }));
  // الجلسة غير المؤرخة تُعد (قرار المالك: «يُحدد لاحقًا» لا يمنع الإطلاق) ويظهر عددها في السطر
  // كل جلسة مرة واحدة: الجلسة بلا دفعة تعم الدفعات، وجمع undatedFor لكل دفعة كان يعدها مرة لكل دفعة
  const undated = sessions.filter((w) => w.active !== false && !w.starts_at
    && orgCohorts.some((c) => !w.cohort_id || w.cohort_id === c.id)).length;
  // «جارية» بالتعريف الواحد (cohort-running.js، P10): بالتاريخ، لا بالحالة المحفوظة
  const running = cohorts.filter((c) => isRunning(c, now)).map((c) => ({ kind: 'cohort', id: c.id, name: c.name, has: !!c.content_release }));
  // نسخة البرنامج: كل دفعة مفتوحة أو جارية، والدفعة المفتوحة العامة أيًا كانت حالتها، مثبتة على نسخة (ترحيل 20261116110000)
  const pinned = cohorts.filter((c) => c.is_default || LIVE.has(c.status)).map((c) => ({ kind: 'cohort', id: c.id, name: c.name, has: !!c.program_version_id }));
  const fe = asJson(finalEval);
  const finalSaved = fe != null && JSON.stringify(fe) !== '{}';
  const noOrgCohort = 'لا دفعة جهة مفتوحة أو جارية بعد';
  const judge = (rows, empty, bad, good) => {
    if (!rows.length) return { ok: false, label: empty };
    const miss = missingIn(rows);
    return { ok: !miss.length, label: miss.length ? `${bad}: ${miss.join('، ')}` : good(rows.length), ...(miss.length ? { refs: refsIn(rows) } : {}) };
  };
  // دفعة تعذّرت قراءة خطة مواعيدها: لا تُعد ناقصة ولا مرتبة. إن لم ينقص غيرها فالبند «لم يُفحص» (unchecked)، وبوابته «تعذّر الفحص»
  const read = dated.filter((r) => !r.unread), unread = dated.filter((r) => r.unread).map((r) => r.name).join('، ');
  const plans = read.some((r) => r.planned);
  const datedJudge = unread && read.every((r) => r.has)
    ? { ok: false, unchecked: true, label: `تعذّرت قراءة مواعيد هذه الدفعات، فلم يُفحص البند: ${unread}` }
    : judge(read, noOrgCohort, plans ? 'دفعات جهات لم تكتمل مواعيدها' : 'دفعات جهات بلا مواعيد قادمة ولا صيغة الكتاب',
      () => `${plans ? 'لكل دفعة جهة مواعيدها المطلوبة' : 'لكل دفعة جهة مواعيد قادمة'} أو صيغة الكتاب${undated ? `، و${undatedAr(undated)}` : ''}`);
  return [
    { key: 'cohort-per-org', check: 'm2.cohort-per-org', where: 'programs',
      ...judge(perOrg, 'لا جهة فعّالة بعد', 'جهات فعّالة بلا دفعة مفتوحة أو جارية', (n) => `${n} جهة فعّالة، ولكلٍّ دفعة`) },
    { key: 'advisor', check: 'm2.advisor', where: 'programs',
      ...judge(advisor, noOrgCohort, 'دفعات جهات بلا مستشار', (n) => `${n} دفعة جهة، ولكلٍّ مستشار`) },
    { key: 'sessions', check: 'm2.sessions', where: 'activities',
      ...datedJudge },
    { key: 'final-eval', check: 'm2.final-eval', where: 'programs',
      ok: finalSaved, label: finalSaved ? 'إعداد التقييم الختامي محفوظ للبرنامج الافتراضي' : 'إعداد التقييم الختامي لم يُحفظ بعد للبرنامج الافتراضي' },
    // الإصدار يُقطع ويُثبَّت بترحيل من أداة إصدار المحتوى، لا من اللوحة
    { key: 'release-pinned', check: 'm2.release-pinned', where: null,
      ...judge(running, 'لا دفعة جارية بعد', 'دفعات جارية بلا إصدار محتوى مثبّت (يُثبَّت بترحيل إصدار المحتوى)', () => 'كل دفعة جارية بإصدار محتوى مثبّت') },
    // تُثبَّت بترحيل التثبيت للقائم، وكل دفعة تُنشأ بعده مثبتة؛ والدفعة الباقية تُرقّى من ملفها
    { key: 'version-pinned', check: 'm2.version-pinned', where: 'programs',
      ...judge(pinned, 'لا دفعة مفتوحة أو جارية بعد', 'دفعات تتبع البرنامج كما هو بلا نسخة مثبتة', (n) => `${n} دفعة مفتوحة أو جارية، وكلٌّ على نسخة مثبتة`) },
  ];
}
