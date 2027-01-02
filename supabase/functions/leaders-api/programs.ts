// ════════════════════════════════════════════════════════════════
// البرامج (القوالب) ونسخها، والدفعات
// ════════════════════════════════════════════════════════════════
// البرنامج: المراحل والمتطلبات وإعداد كل نشاط، يُبنى مرة ويُحفظ بنسخ.
// الدفعة: جهة + برنامج + نسخة مثبتة + تواريخ + طريقة التنفيذ. كل دفعة تُثبَّت على نسخة عند إنشائها (ترحيل
// 20261116110000 ثبّت القائم)، فتعديل البرنامج يمس مسودته وحدها حتى تُحفظ نسخة وتُرقّى إليها كل دفعة بنفسها.
// رحلة المشارك تُبنى من دفعته، فكل ما يقرأ متطلبًا للمشارك يمر من هنا.
import { daysReady } from './nadwa-days.ts';
import { cleanFocus } from './focus.js';
import { approvalBlock, milestoneStatuses, OVERRIDE_MIN } from './milestones.js';
import { rubricVerdict } from './continuous.js';
import { all, allFor, audit, db, Fail, must } from './core.ts';
import { appSettings } from './settings.ts';
import { baselineMinutes } from './assessment-time.ts';
import { journeyApproved, PLACEMENT_COLS, canAdvise, cleanSupervision, cleanRubricScores, autoGroups, cohortsAfter, hideBreaksMessage, hideBreaksStage, enrollImpact, moveConfirmText, moveImpact, newlyBroken, programLockedText, cleanGroupSettings, cleanTeamIds, cleanStageModes, defaultWorkMode, contentLevels, cleanDelivery, cleanDueOverride, cleanMilestone, approvalOf, cohortDefinition, cohortDefinitionView, orgCohort, orgProgram, pickCohort, programDiff, programSnapshot, removedRequirementIds, renderJourney, restorePlan, stageRulesIssues, BLOCKING_RULES, postInTrack, POST_IN_TRACK_AR, postInService, POST_IN_SERVICE_AR, upgradePlan } from './logic.js';
import { capstoneConfig, capstoneSettingsDiff, CHARTER_KEY, programEnd, READY_MIN } from './capstone.js';
import { capstoneSettingsFor, cohortCapstoneOverride, rubricDefFingerprint, rubricLockCheck } from './pass-settings.js';
import { planUpgradeBlock } from './cohort-plan.js';
import { cohortSetup, sessionsFor, setupMissing, undatedFor } from './cohort-setup.js';
import type { Actor, Admin } from './admin.ts';
import { cleanProfile } from './certificates.ts';
import { recordOrgDecisions, seatsUsedByOrg } from './entitlements.ts';
import { afterCohortMove, contractTerm, formerTies, hasRoomNow, heldPins, type MoveOrg, orgForMove, partialMove, pinned, refuseInactive, refuseNoSeats, settleOrgChange, unsettled } from './org-move.ts';
import { features } from './features.ts';
import { featureHiddenCodes, featureHiddenFor } from './features.js';
import { managerPreAllowed } from './manager-rating.js';
import { isRunning, LIVE } from './cohort-running.js';
import { isMerged, isOrgVisible, listed } from './counting.ts';
import { demoCohortOf, refuseDemo, removeCohortDemo } from './demo-cohort.ts';
import { eachWorkshop } from './optional.js';
import { sessionCols } from './workshop-optional.ts';
import { cleanCardGate, cleanConfig, trackKey } from './logic.js';
import { isSprint, personalSprints, pinnedMilestones, receivedSprints, sprintIssues, sprintLayout, sprintRule, sprintSettings, sprintsMove } from './sprint.js';
import { gradingEnds } from './stage-windows.js';
import { liveSprintLoads, sprintLibrary } from './sprint-library.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { refuseOwn } from './own-work.ts';
import { finishedMovers, moveArchiver, needsInitiativeChoice } from './initiative-archive.ts';
import { INITIATIVE_MOVE_AR, orgMoveQuestion, participantsAr, RUBRIC_ONE_AR, SUPERVISOR_ALSO_JUDGE_AR, VERSION_HOLD_AR, VERSION_LOCK_AR } from './labels.js';
import { diffTouched, finalEvalFrom, milestonesSnapshot, rulesDiff, rulesSnapshot, versionDiff } from './version-rules.js';

type Body = Record<string, any>;

// كل الأعمدة لا قائمة صريحة: عمود مضاف في ترحيل لم يُطبَّق بعد (مثل supervision) كان يُفشل القراءة كلها (42703)
// فيفقد كل مشارك دفعته وتختفي الدفعات من اللوحة حتى يُطبَّق الترحيل. الأعمدة الغائبة تُقرأ undefined وتُعامل كافتراضي.
const COHORT_COLS = '*';
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));

// يُقرأ في كل طلب بلا تخزين: التخزين في الذاكرة يبقى على القيمة القديمة في بقية نسخ دالة الحافة بعد تغيير
// البرنامج الافتراضي، والقراءة استعلام واحد صغير (P4)
export async function defaultProgramId() {
  const { data } = await db.from('programs').select('id').eq('is_default', true).maybeSingle();
  if (!data) throw new Fail('لا يوجد برنامج افتراضي', 500);
  return data.id as string;
}

async function liveRows(programId: string) {
  const [st, rq] = await Promise.all([
    db.from('journey_stages').select('*').eq('program_id', programId).order('sort'),
    db.from('stage_requirements').select('*').eq('program_id', programId).order('sort'),
  ]);
  return { stages: must(st) ?? [], requirements: must(rq) ?? [] };
}

// أحدث نسخة للبرنامج بلا لقطتها. نسخ البرنامج قليلة فتُقرأ كلها ويُختار أكبرها رقمًا، فلا يتعلق الحكم بترتيب القراءة
async function latestVersion(programId: string): Promise<{ id: string; number: number; label: string; created_at?: string } | null> {
  const rows = (must(await db.from('program_versions').select('id, number, label, created_at').eq('program_id', programId)) || []) as any[];
  return rows.reduce((m: any, v: any) => (!m || Number(v.number) > Number(m.number) ? v : m), null);
}

// ما يمنع حفظ نسخة من البرنامج كما هو: برنامج بلا متطلب فعّال (نسخة فارغة تصير «أحدث نسخة» فتُثبَّت عليها دفعات بلا
// رحلة)، و«تبدأ مع» يُعاد فحصه، فمرجع صار بعدها بالترتيب أو مخفيًا أو محذوفًا يقفلها إلى الأبد. يقرؤه حفظ النسخة وإنشاء
// البرنامج وإنشاء نسخة الدفعة الأولى، فلا تُكتب نسخة فارغة ولا بقاعدة كاسرة من أي مدخل
async function versionBlock(live: { stages: any[]; requirements: any[] }): Promise<{ code: string; msg: string } | null> {
  if (!live.requirements.some((r: any) => r.active !== false)) return { code: 'program_empty', msg: 'البرنامج بلا متطلبات بعد، فلا تُحفظ له نسخة. ابنِ رحلته أولًا.' };
  // «تبدأ مع»، وطبيعة المسار المستمر وما يشترطه وحلقته (T1): كلها تقفل من يمر بها إلى الأبد
  const bad = stageRulesIssues(live.stages).find((x: any) => x.level === 'error' && BLOCKING_RULES.includes(x.rule));
  if (bad) return { code: 'rules', msg: `لا تُحفظ النسخة: ${bad.msg}` };
  if (postInTrack(live.stages, live.requirements)) return { code: 'rules', msg: `لا تُحفظ النسخة: ${POST_IN_TRACK_AR}` };
  if (postInService(live.stages, live.requirements)) return { code: 'rules', msg: `لا تُحفظ النسخة: ${POST_IN_SERVICE_AR}` };
  // السبرنتات: ما تمنع به لوحتها الحفظ يمنع النسخة أيضًا (تعديل من محرر الرحلة لا يمر باللوحة). برنامج بلا سبرنتات لا يقرأ المكتبة
  const sprints = sprintLayout(live.stages, live.requirements);
  if (!sprints.length) return null;
  const [library, loads] = await Promise.all([sprintLibrary(), liveSprintLoads()]);
  const { cap, unit } = sprintSettings(live.stages);
  const wrong = sprintIssues(sprints, { library: library as any, loads, cap, unit }).find((x) => x.level === 'error');
  return wrong ? { code: 'sprints', msg: `لا تُحفظ النسخة: ${wrong.msg}` } : null;
}

// النسخة الأولى لبرنامج وُلد للتو، أو null إن كان فيه ما يمنعها: تُنشأ عند أول دفعة بعد إصلاحه (cohortSave)
export async function firstVersion(a: Admin, programId: string, auto: string) {
  if (await versionBlock(await liveRows(programId))) return null;
  const v = await snapshotVersion(a, programId, 'النسخة 1');
  await audit('admin', a.email, 'program.version', 'program_versions', v.id, null, { number: v.number, label: v.label, auto });
  return v;
}

// ── للمشارك ──
// strict: خطأ القراءة يرمي بدل أن يُقرأ «بلا دفعة» (ختم الإصدار D02 لا يسقط بصمت)
// نهاية برنامج المشارك للفصلين الختاميين (closingState في capstone.js): مصدر واحد يقرؤه بناء الوثيقة وحفظ النموذج وبطاقة المسار.
// charter: إجابات البطاقة إن كانت بيد المستدعي، وإلا تُقرأ. تعذّر القراءة يعيد null (لا تأجيل ولا قفل)
export async function programEndOf(p: any, since: string | null, charter: any = undefined): Promise<number | null> {
  try {
    const [{ cohort }, card] = await Promise.all([
      cohortOf(p),
      charter !== undefined ? Promise.resolve(charter) : db.from('model_submissions').select('answers, learning_models!inner(key)').eq('participant_id', p.id)
        .eq('learning_models.key', CHARTER_KEY).maybeSingle().then((r: any) => r.data?.answers || {}),
    ]);
    return programEnd({ ends_on: cohort && !cohort.is_default ? cohort.ends_on : null, start: card?.start, end: card?.end, since });
  } catch { return null; }
}

// آخر يوم للتقييم لدفعة المشارك (gradingEnds): قبل نهاية الدفعة يكفي تاريخها، فلا تُقرأ مراحل نسختها إلا بعدها
export async function gradingEndOf(p: any): Promise<string | null> {
  const { cohort } = await cohortOf(p);
  const ends = cohort?.ends_on ? String(cohort.ends_on).slice(0, 10) : null;
  if (!ends || !cohort.program_version_id || new Date().toISOString().slice(0, 10) <= ends) return ends;
  const v = must(await db.from('program_versions').select('data').eq('id', cohort.program_version_id).maybeSingle()) as any;
  return gradingEnds((v?.data?.stages || []).filter((s: any) => s.active !== false), cohort);
}

export async function cohortOf(p: { id?: string | null; organization_id?: string | null }, { strict = false } = {}) {
  // حساب الدفعة التجريبي (demo-cohort.ts): دفعته من عموده وحده، كأنها إلحاق صريح، ولا صف له في enrollments. فيرى خطة
  // دفعته ونسختها ومواعيدها وما أُوقف من مراحلها كما يراها أعضاؤها، ولا تجده قراءة بالدفعة. دفعة لم تعد موجودة: القاعدة العامة
  const demoCohort = demoCohortOf(p as any);
  // تصور المرحلة 4 (البند 10): دفعة الإلحاق بعينها والمفتوحة العامة وحدهما، لا مسح جدول الدفعات كله
  const enr: any = p.id && !demoCohort ? await db.from('enrollments').select('cohort_id, status, created_at').eq('participant_id', p.id)
    : { data: [] as any[], error: null };
  if (strict) must(enr);
  const enrollments = demoCohort ? [{ cohort_id: demoCohort, status: 'active', created_at: '' }] : (enr.data || []).filter((e: any) => e.status !== 'withdrawn');
  const ids = [...new Set(enrollments.map((e: any) => e.cohort_id).filter(Boolean))] as string[];
  const [own, def]: any[] = await Promise.all([
    ids.length ? db.from('cohorts').select(COHORT_COLS).in('id', ids) : Promise.resolve({ data: [], error: null }),
    db.from('cohorts').select(COHORT_COLS).eq('is_default', true),
  ]);
  if (strict) { must(own); must(def); }
  const cohorts = { data: [...(own.data || []), ...(def.data || [])] };
  const picked = pickCohort({ enrollments, cohorts: cohorts.data || [] });
  // الاحتياط المعلن: مشارك حقيقي بلا إلحاق يرى المفتوحة العامة مؤقتًا، ويُسجَّل لتلتقطه أداة من لا دفعة له
  if (picked.via === 'fallback' && p.id && !demoCohort) console.warn('cohort fallback:', p.id);
  return picked;
}

// إصدار محتوى دفعة المشارك (D02): رقمه، وأبواب الكتاب فيه لحساب بند القراءة على إصدار الدفعة.
// null لدفعة لم يُقطع إصدارها وحدها، فيُحسب كل شيء على المحتوى الحي؛ وخطأ القراءة يرمي
export async function releaseOf(p: { id?: string | null; organization_id?: string | null }) {
  const { cohort } = await cohortOf(p, { strict: true });
  const id = (cohort as any)?.content_release || null;
  if (!id) return null;
  const data = must(await db.from('content_releases').select('id, manifest').eq('id', id).maybeSingle());
  const items = (data as any)?.manifest?.areas?.handbook_modules?.items;
  return { id, modules: items ? Object.values(items).map((x: any) => x.id).filter(Boolean) as string[] : null };
}

// تعريف رحلة المشارك: المراحل والمتطلبات كما تسري عليه بعد تخصيص دفعته
// forCohort: تعريف دفعة بعينها بلا مشارك (خريطة رحلة الدفعة في ملفها، adminCohortJourney)، بالحساب نفسه بعد اختيار الدفعة
// تعريف الرحلة مشتركًا في طلب واحد (قائمة «مشاركوك»، ملاحظة الخبير N2): التعريف (البرنامج ونسخته ومراحله وبنوده ومعالمه)
// واحد لكل أعضاء الدفعة، فيُبنى مرة لكل دفعة في الطلب لا مرة لكل مشارك. دفعة كل مشارك تُقرأ له وحده (cohortOf) كما كانت،
// وصفة إلحاقه (via) له. الذاكرة تعيش بعمر الطلب (يمررها المستدعي) فلا تتقادم
export type DefMemo = Map<string, Promise<any>>;
export async function sharedDefinition(p: { id?: string | null; organization_id?: string | null }, memo: DefMemo) {
  const resolved = await cohortOf(p);
  const k = resolved.cohort?.id || '';
  if (!memo.has(k)) memo.set(k, journeyDefinition(p, null, resolved));
  const def = await memo.get(k)!;
  return { ...def, via: resolved.via };
}

// resolved: دفعة المشارك مقروءة سلفًا (cohortOf)، لقوائم تشارك التعريف بين أعضاء الدفعة الواحدة (sharedDefinition، N2)
export async function journeyDefinition(p: { id?: string | null; organization_id?: string | null }, forCohort: any = null, resolved: { cohort: any; via: any } | null = null) {
  const { cohort, via } = resolved ?? (forCohort ? { cohort: forCohort, via: 'cohort' } : await cohortOf(p));
  const programId = cohort?.program_id || await defaultProgramId();
  let version: any = null;
  if (cohort?.program_version_id) {
    version = (await db.from('program_versions').select('id, number, label, data').eq('id', cohort.program_version_id).maybeSingle()).data;
  }
  // بعد ترحيل التثبيت لا تبقى دفعة بلا نسخة، فالقراءة الحية هنا ملاذ لما لم يُثبَّت بعد (أو بلا دفعة أصلًا)
  if (cohort && !cohort.program_version_id) console.warn('cohort without program version:', cohort.id);
  const live = version ? null : await liveRows(programId);
  const def = cohortDefinition({ live, version, cohort });
  // بنود أخفتها الدفعة: تختفي من رحلة أعضائها فورًا، ولا يُحذف ما أُنجز منها
  const cohortHidden = ((cohort as any)?.hidden_requirements || []) as string[];
  // وبنود يخفيها مفتاح ميزة مطفأ (تقدير المدير والزملاء مع 360): الطبقة نفسها، فلا تُمس النسخة ولا الصفوف وتعود حين يُظهَر
  // والقبلي لتقييم المدير يُخفى لدفعة جارية بدأت قبل إطلاقه (تصور المرحلة 3، القرار 2)
  const fh = featureHiddenFor({ stages: def.stages, requirements: def.requirements, cohortHidden, flags: await features(), breaks: hideBreaksStage, preAllowed: managerPreAllowed(cohort) });
  if (fh.kept.length) console.warn('feature-hidden kept to avoid a stuck stage:', fh.kept.join(','), cohort?.id || '');
  const hidden = new Set([...cohortHidden, ...fh.hidden]);
  if (hidden.size) def.requirements = def.requirements.filter((r: any) => !hidden.has(r.code));
  if (version) {
    // توفر الموجّه للاتصال الفوري حالة تشغيلية لا جزء من النسخة؛ تُقرأ من البرنامج الحالي
    const ids = def.requirements.filter((r: any) => r.kind === 'coaching').map((r: any) => r.id);
    if (ids.length) {
      const { data } = await db.from('stage_requirements').select('id, config').in('id', ids);
      // ومعها رابط الغرفة إن لم يكن في النسخة: توفر يُعلن على الصف الحي (activities.ts) لا يُرى بلا رابطه. رابط الدفعة أو النسخة أولى
      const live = new Map((data || []).map((r: any) => [r.id, r.config || {}]));
      def.requirements = def.requirements.map((r: any) => {
        const c: any = live.get(r.id);
        if (!c?.instant_until) return r;
        return { ...r, config: { ...r.config, instant_until: c.instant_until, ...(!r.config?.instant_url && c.instant_url ? { instant_url: c.instant_url } : {}) } };
      });
    }
  }
  // نصوص المراحل تُملأ رموزها من إعدادات المتطلبات، فلا يُكتب رقم في وصف
  const [marks, rules]: any[] = await Promise.all([
    Array.isArray(version?.data?.milestones) ? { data: [] } : db.from('program_milestones').select('*').eq('program_id', programId).eq('active', true).order('sort'),
    db.from('programs').select('final_eval').eq('id', programId).maybeSingle(),
  ]);
  const rendered = renderJourney(def, { readyMin: READY_MIN, assessmentMinutes: await baselineMinutes() });
  return {
    ...rendered, via, program_id: programId, program_version_id: (version?.id ?? null) as string | null, feature_hidden: fh.hidden,
    // الموقوفة في خطة الدفعة (R2b): خارج الرحلة، وتُعرض باهتة في خريطة ملف الدفعة
    stages_off: def.stages_off || [],
    requirements_off: (def as any).requirements_off || [],
    cohort: cohort ? { id: cohort.id, name: cohort.name, is_default: !!cohort.is_default, starts_on: cohort.starts_on, ends_on: cohort.ends_on, schedule: cohort.schedule || {},
      level_mode: cohort.level_mode || 'mixed', content_level: cohort.content_level || null, stage_modes: cohort.stage_modes || {}, project_mode: cohort.project_mode || 'individual',
      // محور الدفعة يصل إلى journeyFor (focusOf) وإلى معاينة الأدمن من هنا وحده
      focus: cohort.focus || null,
      // بوابة البطاقة (cardGateOf في logic.js): غيابها قبل الترحيل يعني provisional
      card_gate: cohort.card_gate || null } : null,
    milestones: pinnedMilestones(marks.data || [], version?.data),
    // قواعد التقييم السارية (finalEvalFrom): كل من يعرض وزنًا أو حدًا يقرؤها من هنا، لا من مسودة البرنامج
    final_eval: finalEvalFrom(version?.data, rules.data?.final_eval ?? null),
    version: version ? { id: version.id, number: version.number, label: version.label } : null,
  };
}

// تعريف الرحلة بسبرنتات المشارك نفسه (sprint.js): ما لا يتلقاه ينطوي محتواه فيما يتلقاه، بحسب مساره (المعتمد أو المبدئي) وتعديل المستشار.
// برنامج بلا سبرنتات يعود كما هو بلا أي استعلام. loaded: ما بيد المستدعي من المستويات والتدخلات (journeyFor)
export async function personalDefinition<T extends { stages: any[]; requirements: any[]; cohort?: any; program_id?: any }>(p: { id?: string | null }, def: T, loaded: { placements?: any[]; overrides?: any[] } = {}): Promise<T & { sprints_out?: string[] }> {
  if (!p?.id || !(def.stages || []).some(isSprint)) return def;
  const [pl, ov] = await Promise.all([
    loaded.placements ?? db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id).then((r: any) => (must(r) || []) as any[]),
    loaded.overrides ?? db.from('participant_stage_overrides').select('program_id, stage_key, action').eq('participant_id', p.id).then((r: any) => (must(r) || []) as any[]),
  ]);
  const { levels, opened } = approvalOf(pl as any[]);
  const mine = Object.fromEntries((ov as any[]).filter((o) => o.program_id === def.program_id).map((o) => [o.stage_key, o.action]));
  return personalSprints(def, opened ? trackKey(contentLevels(levels, def.cohort)) : null, { overrides: mine }) as any;
}

/** من لا يتلقى سبرنت هذا النشاط من هؤلاء: لا يُدعى إلى يومه ولا يُعد غائبًا عنه. نشاط خارج السبرنتات أو في سبرنت للجميع: مجموعة فارغة */
export async function sprintAbsent(requirementId: unknown, cohort: any, ids: string[]): Promise<Set<string>> {
  if (!requirementId || !ids.length) return new Set();
  const r = (await db.from('stage_requirements').select('id, stage_key, program_id').eq('id', String(requirementId)).maybeSingle()).data as any;
  if (!r?.program_id) return new Set();
  const live = (await db.from('journey_stages').select('key, sort, active, rules').eq('program_id', r.program_id)).data as any[] || [];
  if (!live.some(isSprint)) return new Set();
  // الدفعة على نسختها المثبتة، والجلسة العامة على البرنامج الحي
  const def: any = cohort ? await journeyDefinition({}, cohort) : { stages: live, requirements: [r] };
  const key = def.requirements.find((x: any) => x.id === r.id)?.stage_key || r.stage_key;
  const sprints = def.stages.filter((s: any) => s.active !== false && isSprint(s)).sort((a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0));
  if (!sprints.some((s: any) => s.key === key && sprintRule(s)?.for)) return new Set();
  const [pl, ov] = await Promise.all([
    db.from('placements').select(`participant_id, ${PLACEMENT_COLS}`).in('participant_id', ids).then((x: any) => (must(x) || []) as any[]),
    db.from('participant_stage_overrides').select('participant_id, program_id, stage_key, action').in('participant_id', ids).then((x: any) => (must(x) || []) as any[]),
  ]);
  return new Set(ids.filter((id) => {
    const { levels, opened } = approvalOf(pl.filter((x) => x.participant_id === id));
    const mine = Object.fromEntries(ov.filter((o) => o.participant_id === id && o.program_id === r.program_id).map((o) => [o.stage_key, o.action]));
    return !receivedSprints(sprints, opened ? trackKey(contentLevels(levels, cohort)) : null, mine).has(key);
  }));
}

// متطلب من رحلة المشارك نفسها، بإعداد دفعته
export async function requirementFor(p: any, id: unknown, kind?: string) {
  const def = await personalDefinition(p, await journeyDefinition(p));
  const r = def.requirements.find((x: any) => x.id === String(id || ''));
  if (!r || (kind && r.kind !== kind)) throw new Fail('النشاط غير موجود', 404);
  return { r, def };
}

// معرف متطلب برمزه في برنامج المشارك (E-MGR، E-CASE...)
export async function requirementIdByCode(p: any, code: string) {
  const def = await journeyDefinition(p);
  return def.requirements.find((x: any) => x.code === code)?.id || null;
}

// الدفعة وأعضاؤها الفعليون (pickCohort بالقاعدة نفسها التي تعدّ بها memberCounts)، بلا حساب العرض ولا حساب الاختبار
// كما تستبعدهما خريطة الجهة. للخريطة في ملف الدفعة (adminCohortJourney). null إن لم توجد الدفعة. وتختلف عن cohortMembers أدناه (القاعة والمجموعات) بأنها تعد أعضاء الدفعة المفتوحة ممن ليس لهم جهة
export async function cohortMemberIds(cohortId: string) {
  // المشاركون والإلحاقات بصفحات (all): القراءة الواحدة تقف عند max_rows (1000) بلا خطأ، فلا يسقط عضو بصمت كما في خريطة الجهة
  const [cohorts, enr, people] = await Promise.all([
    db.from('cohorts').select(COHORT_COLS).then((r: any) => must(r) as any[]),
    all((f, t) => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id').range(f, t)),
    all((f, t) => listed(db.from('participants').select('id, organization_id, is_test, full_name, merged_into')).order('id').range(f, t)),
  ]);
  const list = cohorts || [];
  const cohort = list.find((c: any) => c.id === cohortId) || null;
  if (!cohort) return null;
  const byP = new Map<string, any[]>();
  for (const e of enr) { if (!byP.has(e.participant_id)) byP.set(e.participant_id, []); byP.get(e.participant_id)!.push(e); }
  const inCohort = people.filter((p: any) => pickCohort({ enrollments: byP.get(p.id) || [], cohorts: list, organizationId: p.organization_id || null }).cohort?.id === cohortId);
  // الأعضاء بقاعدة الجهة (isOrgVisible): لا اختبار ولا حساب مدموج في غيره (merged_into)، والمدموجة عدد بلا أسماء
  const ids = inCohort.filter((p: any) => isOrgVisible(p)).map((p: any) => p.id as string);
  const merged = inCohort.filter((p: any) => isMerged(p)).length;
  // حسابات الاختبار في الدفعة: لا تُعدّ عضوًا، وتُسمّى في استثناء التصدير (cohort-export.ts) فيطابق مجتمعه قائمة المبادرات
  const tests = inCohort.filter((p: any) => p.is_test && !isMerged(p)).map((p: any) => ({ id: p.id as string, full_name: p.full_name || null, organization_id: p.organization_id || null }));
  // متى أُلحق كل عضو بهذه الدفعة (صف إلحاقه إن وُجد): لسطر «انضموا للدفعة» في «منذ آخر زيارة». من دخلها بجهته بلا إلحاق لا صف له
  const joined: Record<string, string> = {};
  for (const id of ids) { const e = (byP.get(id) || []).find((x: any) => x.cohort_id === cohortId); if (e?.created_at) joined[id] = e.created_at; }
  return { cohort, ids, joined, tests, merged };
}

// عدد أعضاء كل دفعة فعلًا، من قراءة واحدة لكل مصدر ثم pickCohort في الذاكرة
// keep: يُعدّ من الأعضاء من يحقق الشرط فقط (مثل بانتظار الاعتماد)، بالقاعدة نفسها فلا عدّ ثانٍ
export function memberCounts(participants: any[], enrollments: any[], cohorts: any[], keep: (p: any) => boolean = () => true) {
  const out: Record<string, number> = {};
  for (const id of Object.values(memberOf(participants, enrollments, cohorts, keep))) if (id) out[id] = (out[id] || 0) + 1;
  return out;
}
// دفعة كل مشارك بالقاعدة نفسها (pickCohort)، وهي ما تعدّه memberCounts: مكتب اليوم (today-desk.ts) يقرؤها من هنا
export function memberOf(participants: any[], enrollments: any[], cohorts: any[], keep: (p: any) => boolean = () => true) {
  const byP = new Map<string, any[]>();
  for (const e of enrollments) { if (!byP.has(e.participant_id)) byP.set(e.participant_id, []); byP.get(e.participant_id)!.push(e); }
  const out: Record<string, string | null> = {};
  for (const p of participants || []) {
    if (!keep(p)) continue;
    out[p.id] = pickCohort({ enrollments: byP.get(p.id) || [], cohorts, organizationId: p.organization_id || null }).cohort?.id || null;
  }
  return out;
}

// جاهزية الدفعة الفعلية لكل جهة (pickCohort ثم cohortSetup)، من قراءة واحدة لكل مصدر. المصدر الواحد لصفحة
// الجهة (adminJourney) وقائمة الجهات (admin.orgs ← سطر الجهة في النظرة العامة)، فلا تختلفان في حال الدفعة.
// orgIds: الجهات المطلوبة. يُرجع لكل جهة دفعتها بجاهزيتها، أو null إن لم تكن لها دفعة مفتوحة أو جارية.
export async function orgCohortSetups(orgIds: string[]) {
  const out: Record<string, any> = {};
  if (!orgIds.length) return out;
  const [cohorts, enr, people, team, sess, progs] = await Promise.all([
    db.from('cohorts').select(COHORT_COLS),
    all((f, t) => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id').range(f, t)),
    all((f, t) => listed(db.from('participants').select('id, organization_id, is_demo, is_test, merged_into')).order('id').range(f, t)),
    db.from('cohort_experts').select('cohort_id, expert_id'),
    db.from('workshop_sessions').select(await sessionCols('cohort_id, active, starts_at, ends_at')).eq('active', true).or(`starts_at.is.null,starts_at.gte.${new Date(Date.now() - 60 * 864e5).toISOString()}`).limit(5000),
    db.from('programs').select('id, name, archived_at'),
  ]);
  for (const r of [cohorts, team, sess]) if (r.error) throw r.error;
  const list = cohorts.data || [];
  const members = memberCounts(people, enr, list, isOrgVisible);
  const own: Record<string, any> = {};
  for (const id of orgIds) {
    const c: any = orgCohort(list, id).cohort;
    own[id] = c && c.organization_id === id ? c : null;
  }
  const advIds = [...new Set(Object.values(own).map((c: any) => c?.advisor_expert_id).filter(Boolean))] as string[];
  // journey-guard: اسم المستشار المعيَّن للعرض في قائمة الدفعات، والتعيين نفسه يحرسه journeyApproved عند الحفظ
  const advs = advIds.length ? must(await db.from('experts').select('id, full_name, status, roles').in('id', advIds)) as any[] : [];
  const advName = new Map(advs.map((x: any) => [x.id, x.full_name]));
  const serving = new Set(advs.filter(journeyApproved).map((x: any) => x.id));
  // خطة مواعيد رحلة السبرنتات (cohort-sessions.ts) على صف الدفعة، فيقرؤها cohortSetup كما في ملف الدفعة
  const { withSessionPlans } = await import('./cohort-sessions.ts');
  const plans = new Map((await withSessionPlans(Object.values(own).filter(Boolean) as any[])).map((c: any) => [c.id, c]));
  for (const id of orgIds) {
    const c = own[id];
    if (!c) { out[id] = null; continue; }
    const setup = cohortSetup({
      cohort: plans.get(c.id) || c, advisorName: advName.get(c.advisor_expert_id) || null, advisorServes: serving.has(c.advisor_expert_id),
      teamCount: (team.data || []).filter((t: any) => t.cohort_id === c.id).length,
      members: members[c.id] || 0, upcomingSessions: sessionsFor(c, (sess.data || []) as any[]), undatedSessions: undatedFor(c, (sess.data || []) as any[]),
    });
    // برنامج الجهة للقراءة (P4): مشتق بترتيب pickCohort نفسه (orgProgram)، وتعذّر قراءة البرامج يتركه فارغًا
    const op = progs.error ? null : orgProgram(list, progs.data || [], id);
    out[id] = { cohort: { id: c.id, name: c.name, status: c.status }, setup, setup_missing: setupMissing(setup),
      program: op ? { id: op.program_id, name: op.program_name, via: op.via, cohort_id: op.cohort_id, cohort_name: op.cohort_name } : null };
  }
  return out;
}

// ── للإدارة ──
// هل في مسودة كل برنامج ما لم يُحفظ في أحدث نسخه؟ بالفرق نفسه الذي يعرضه admin.program (unsaved)، من ثلاث قراءات
// للبرامج كلها لا قراءة لكل برنامج. تعذّر القراءة يترك الحكم فارغًا فلا تُعرض شارة خاطئة
async function draftChanges(programIds: string[], versions: any[]): Promise<Record<string, boolean>> {
  const latest = new Map<string, any>();
  for (const v of versions) if (programIds.includes(v.program_id) && (!latest.has(v.program_id) || v.number > latest.get(v.program_id).number)) latest.set(v.program_id, v);
  if (!latest.size) return {};
  try {
    const ids = [...latest.keys()];
    const [st, rq, data, ms, pr] = await Promise.all([
      allFor(ids, () => db.from('journey_stages').select('*').order('program_id').order('key'), 'program_id'),
      allFor(ids, () => db.from('stage_requirements').select('*').order('id'), 'program_id'),
      allFor([...latest.values()].map((v) => v.id), () => db.from('program_versions').select('id, program_id, data').order('id'), 'id'),
      allFor(ids, () => db.from('program_milestones').select('*').order('id'), 'program_id'),
      allFor(ids, () => db.from('programs').select('id, final_eval').order('id'), 'id'),
    ]);
    const of = (rows: any[], id: string) => rows.filter((x: any) => x.program_id === id);
    const out: Record<string, boolean> = {};
    for (const v of data) {
      const now = { ...programSnapshot(of(st, v.program_id), of(rq, v.program_id)), milestones: milestonesSnapshot(of(ms, v.program_id)), final_eval: rulesSnapshot(pr.find((x: any) => x.id === v.program_id)?.final_eval) };
      out[v.program_id] = diffTouched(versionDiff(v.data, now));
    }
    return out;
  } catch (e) { console.error('draftChanges:', (e as Error).message); return {}; }
}

// opt.desk لمكتب اليوم وحده (today-desk.ts): يضيف إلى الرد عضوية كل مشارك وصفوف الورش من القراءة نفسها، فلا يُعاد
// قراءة المشاركين والتسجيلات والدفعات والورش مرة ثانية. لا يصل إلى ردّ admin.programs
export async function list(_b: Body = {}, opt: { desk?: boolean } = {}) {
  const [programs, versions, cohorts, enr, orgs, reqs, stageRows] = await Promise.all([
    db.from('programs').select('*').order('created_at'),
    db.from('program_versions').select('id, program_id, number, label, created_by, created_at').order('number', { ascending: false }),
    db.from('cohorts').select(COHORT_COLS).order('created_at', { ascending: false }),
    all((f, t) => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id').range(f, t)).catch((e) => { console.error('programs enrollments', e); return null; }),
    db.from('organizations').select('id, name, short_name, delivery_default, invite_code, status, seats, contract_starts, contract_ends, default_advisor_expert_id').order('name'),
    db.from('stage_requirements').select('program_id, kind, active'),
    db.from('journey_stages').select('program_id, rules, active'),
  ]);
  // فريق خبراء كل دفعة (الترحيل 20261110190000 مطبّق على الإنتاج منذ 2026-11-10)
  const teamRows = must(await db.from('cohort_experts').select('cohort_id, expert_id')) as any[];
  const teams: Record<string, string[]> = {};
  for (const t of teamRows || []) (teams[t.cohort_id] ||= []).push(t.expert_id);
  // نائب بانتظار الاعتماد لكل دفعة (فرق الخبراء، المرحلة 1): قراءة واحدة متسامحة، وتعذّرها (العمود قبل الترحيل) يترك الحقل null
  const dpRes: any = await db.from('cohort_experts').select('cohort_id').eq('team_role', 'deputy').is('deputy_approved_at', null);
  const deputyPending: Set<string> | null = dpRes?.error ? null : new Set(((dpRes?.data || []) as any[]).map((x) => x.cohort_id));
  const count = (rows: any[], f: (r: any) => boolean) => rows.filter(f).length;
  const enrolled: Record<string, number> = {};
  const enrAll = enr || [];
  for (const e of enrAll) if (e.status !== 'withdrawn') enrolled[e.cohort_id] = (enrolled[e.cohort_id] || 0) + 1;
  // الأعضاء الفعليون بالقاعدة نفسها التي تعمل بها المجموعات والقاعة والفريق (pickCohort): المسجّل صراحة،
  // ومن يتبع الدفعة بجهته. عمود الجدول كان يعدّ التسجيل الصريح وحده فيُظهر صفرًا لدفعة فيها أعضاء.
  const people = await all((f, t) => listed(db.from('participants').select('id, organization_id, status, is_demo, is_test, merged_into')).order('id').range(f, t));
  // العدد كما تفتحه قائمة الدفعة: بلا حساب اختبار ولا حساب مدموج
  const members = memberCounts(people, enrAll, cohorts.data || [], isOrgVisible);
  // لملف الدفعة: من ينتظر الاعتماد فيها، وجلساتها القادمة، واسم مستشارها، من قراءة واحدة لكل مصدر
  // العدد يستبعد حساب الاختبار كما في صفحة الجهة والنظرة العامة (forStats)، والقائمة تعرضه بشارته
  const pending = memberCounts(people, enrAll, cohorts.data || [], (p) => p.status === 'pending_approval' && isOrgVisible(p));
  // ومعهم المستشار الافتراضي لكل جهة: اسمه وهل يخدم، لسطر «تأخذه الدفعة الجديدة» في معالج الدفعة
  const advIds = [...new Set([...(cohorts.data || []).map((c: any) => c.advisor_expert_id), ...(orgs.data || []).map((o: any) => o.default_advisor_expert_id)].filter(Boolean))] as string[];
  const [sess, advs] = await Promise.all([
    // الجلسات الفعّالة الحديثة والقادمة، وبلا دفعة كذلك (تعمّ الدفعات)، ثم sessionsFor لكل دفعة: القاعدة الواحدة
    db.from('workshop_sessions').select(await sessionCols('id, title_ar, cohort_id, active, starts_at, ends_at')).eq('active', true).or(`starts_at.is.null,starts_at.gte.${new Date(Date.now() - 60 * 864e5).toISOString()}`).limit(5000),
    // journey-guard: اسم المستشار المعيَّن للعرض، والتعيين نفسه يحرسه journeyApproved عند الحفظ
    advIds.length ? db.from('experts').select('id, full_name, status, roles').in('id', advIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const advisorName = new Map((advs.data || []).map((x: any) => [x.id, x.full_name]));
  // جاهزية «المستشار الأساسي» في ملف الدفعة (cohort-hub.js): يُحتسب من يخدم في الرحلة وحده
  const advisorServing = new Set((advs.data || []).filter(journeyApproved).map((x: any) => x.id));
  // المستشار الافتراضي للجهة يُعرض موروثًا لمن يحمل دور «مستشار» وحده (canAdvise)، كما يرثه cohortSave
  const advisorCanAdvise = new Set((advs.data || []).filter(canAdvise).map((x: any) => x.id));
  const seated = await seatsUsedByOrg().catch(() => null);
  // اتفاق التعلم (المرحلة 3): من سلّمه ومن أكّده مديره لكل دفعة، بقاعدة الأعضاء نفسها وبلا حساب الاختبار. أعداد بلا نص،
  // وتعذّر القراءة يترك الحقلين فارغين فلا يظهر رقم خاطئ
  const agree = await import('./agreement-counts.ts').then((A) => A.agreementSets()).catch((e) => { console.error('agreement counts', e); return null; });
  const agreeSub = agree ? memberCounts(people, enrAll, cohorts.data || [], (p) => isOrgVisible(p) && agree.submitted.has(p.id)) : null;
  const agreeOk = agree ? memberCounts(people, enrAll, cohorts.data || [], (p) => isOrgVisible(p) && agree.submitted.has(p.id) && agree.confirmed.has(p.id)) : null;
  // المقام بالقاعدة نفسها بلا حساب الاختبار، فيبلغ العدّاد التمام («سلّمه 20 من 20» لا «من 21»)
  const agreeOf = agree ? memberCounts(people, enrAll, cohorts.data || [], isOrgVisible) : null;
  const drafts = await draftChanges((programs.data || []).filter((p: any) => !p.archived_at).map((p: any) => p.id), versions.data || []);
  const { withSessionPlans } = await import('./cohort-sessions.ts');
  const planned = await withSessionPlans((cohorts.data || []) as any[]);
  // خط كل دفعة على جدولها لصفحة «البرامج والدفعات» وحدها، لا لمكتب اليوم
  const lines = opt.desk ? {} : await import('./cohort-lines.ts').then((M) => M.cohortLines((cohorts.data || []) as any[]));
  return {
    success: true,
    programs: (programs.data || []).map((pr: any) => {
      const vs = (versions.data || []).filter((v: any) => v.program_id === pr.id);
      // كم دفعة على كل نسخة، والجارية منها: «قيد الاستعمال» في قائمة النسخ
      const on = (vid: string, live = false) => (cohorts.data || []).filter((c: any) => c.program_version_id === vid && (!live || c.status === 'open' || c.status === 'running')).length;
      return {
        ...pr,
        requirements: count(reqs.data || [], (r) => r.program_id === pr.id && r.active !== false),
        // عدد سبرنتاته: يفتح زر الرحلة لوحتها. تعذّر القراءة يترك الحقل فارغًا فتقرؤه الشاشة وحدها
        sprints: stageRows.error ? null : count(stageRows.data || [], (s) => s.program_id === pr.id && s.active !== false && isSprint(s)),
        versions: vs.map((v: any) => ({ ...v, cohorts: on(v.id), live_cohorts: on(v.id, true) })),
        draft_changed: pr.id in drafts ? drafts[pr.id] : null,
        unpinned_cohorts: (cohorts.data || []).filter((c: any) => c.program_id === pr.id && !c.program_version_id).length,
      };
    }),
    cohorts: planned.map((c: any) => ({
      ...c, enrolled: enrolled[c.id] || 0, members: members[c.id] || 0, team_expert_ids: teams[c.id] || [], team_ready: true,
      deputy_pending: deputyPending ? deputyPending.has(c.id) : null,
      line: (lines as Record<string, unknown>)[c.id] || null,
      // قراءة لم تنجح تترك الحقل فارغًا، فلا يظهر في الملف بند خاطئ
      pending_approval: pending[c.id] || 0, upcoming_sessions: sess.error ? null : sessionsFor(c, (sess.data || []) as any[]), undated_sessions: sess.error ? null : undatedFor(c, (sess.data || []) as any[]),
      advisor_name: c.advisor_expert_id ? advisorName.get(c.advisor_expert_id) || null : null,
      advisor_serves: c.advisor_expert_id ? advisorServing.has(c.advisor_expert_id) : null,
      agreements: agreeSub && agreeOk && agreeOf ? { submitted: agreeSub[c.id] || 0, confirmed: agreeOk[c.id] || 0, of: agreeOf[c.id] || 0 } : null,
    })),
    // عقد الجهة مصدرًا لسطر المقاعد في نموذج دفعتها: الحد والمستهلك من العقد كله (seatsUsedByOrg)، والدفعة التي
    // يدخلها أعضاؤها الجدد الآن (pickCohort). تعذّر عد المقاعد يترك seats_used فارغًا فلا يُعرض رقم خاطئ
    organizations: (orgs.data || []).map((o: any) => {
      const auto = orgCohort(cohorts.data || [], o.id);
      const dflt = o.default_advisor_expert_id && advisorCanAdvise.has(o.default_advisor_expert_id) ? { id: o.default_advisor_expert_id, full_name: advisorName.get(o.default_advisor_expert_id) || null } : null;
      return { ...o, default_advisor: dflt, seats_used: seated ? seated[o.id] || 0 : null, auto_cohort: auto.cohort ? { id: auto.cohort.id, name: auto.cohort.name, via: auto.via } : null };
    }),
    // هل فريق خبراء الدفعة جاهز (الدالة منشورة والجدول مطبّق)؟ اللوحة لا تعرض حقله قبل ذلك حتى لا يُحفظ فريق يُتجاهل
    // team_ready باقٍ للوحة المنشورة التي تُظهر حقل الفريق به؛ الجدول مطبّق فهو صحيح دائمًا
    team_ready: true,
    ...(opt.desk ? { desk: {
      member_of: !enr || cohorts.error ? null : memberOf(people, enrAll, cohorts.data || []),
      workshops: sess.error ? null : sess.data || [],
    } } : {}),
  };
}

export async function program(b: Body) {
  const id = isUuid(b.id) ? String(b.id) : await defaultProgramId();
  const pr = must(await db.from('programs').select('*').eq('id', id).maybeSingle());
  if (!pr) throw new Fail('البرنامج غير موجود', 404);
  const live = await liveRows(id);
  const { data: last } = await db.from('program_versions').select('id, number, label, data').eq('program_id', id).order('number', { ascending: false }).limit(1);
  const latest = last?.[0] || null;
  // اسم مرحلة كل متطلب وقاعدتها معه: نموذج الدفعة يميز بها العناوين المتطابقة ويكشف الإخفاء الكاسر قبل الحفظ
  const stageOf = new Map(live.stages.map((st: any) => [st.key, st]));
  const requirements = live.requirements.map((r: any) => ({ ...r, stage_title_ar: stageOf.get(r.stage_key)?.title_ar || null, stage_rules: stageOf.get(r.stage_key)?.rules || {}, stage_active: stageOf.get(r.stage_key)?.active !== false }));
  return {
    success: true, program: pr, ...live, requirements,
    latest: latest ? { id: latest.id, number: latest.number, label: latest.label } : null,
    // ما تغيّر في المسودة منذ آخر نسخة محفوظة
    unsaved: latest ? versionDiff(latest.data, await withRules(id, programSnapshot(live.stages, live.requirements), pr)) : null,
    // إعداد الوثيقة تغيّر منذ آخر نسخة: لا يصل الدفعات حتى تُحفظ نسخة
    capstone_unsaved: latest ? JSON.stringify(capstoneSettingsDiff(latest.data?.capstone_settings)) !== JSON.stringify(capstoneSettingsDiff(pr.capstone_settings)) : false,
  };
}

/** هل المحفوظ في البرنامج هو المنشور نفسه؟ بمقارنة «راجع وانشر» نفسها. number صفر قبل أول نسخة */
export async function publishedState(pr: any, rows: { stages: any[]; requirements: any[] }): Promise<{ number: number; same: boolean }> {
  const last = (must(await db.from('program_versions').select('number, data').eq('program_id', pr.id).order('number', { ascending: false }).limit(1)) || []) as any[];
  if (!last[0]) return { number: 0, same: false };
  const moved = diffTouched(versionDiff(last[0].data, await withRules(pr.id, programSnapshot(rows.stages, rows.requirements), pr)))
    || JSON.stringify(capstoneSettingsDiff(last[0].data?.capstone_settings)) !== JSON.stringify(capstoneSettingsDiff(pr.capstone_settings));
  return { number: last[0].number, same: !moved };
}

// برنامج جديد: نسخة من برنامج قائم (الافتراضي إن لم يُحدَّد) أو من نسخة محفوظة منه
export async function programSave(a: Admin, b: Body) {
  const name = String(b.name || '').trim().slice(0, 120);
  const description_ar = b.description_ar == null ? undefined : String(b.description_ar).trim().slice(0, 2000) || null;
  if (isUuid(b.id)) {
    const patch: Body = { updated_at: new Date().toISOString() };
    if (name) patch.name = name;
    if (description_ar !== undefined) patch.description_ar = description_ar;
    // شهادة البرنامج: ما يختلف عن الإعداد العام فقط
    if (b.cert && typeof b.cert === 'object') patch.cert = cleanProfile(b.cert, true);
    const row = must(await db.from('programs').update(patch).eq('id', b.id).select('*').single());
    await audit('admin', a.email, 'program.save', 'programs', row.id, null, { ...patch, ...(patch.cert?.signatory ? { cert: { ...patch.cert, signatory: patch.cert.signatory.name } } : {}) });
    return { success: true, program: row };
  }
  if (!name) throw new Fail('اسم البرنامج مطلوب');
  let source: { stages: any[]; requirements: any[]; capstone_settings?: any; milestones?: any[]; final_eval?: any };
  let from: string;
  if (isUuid(b.from_version)) {
    const v = must(await db.from('program_versions').select('program_id, data').eq('id', b.from_version).maybeSingle());
    if (!v) throw new Fail('النسخة غير موجودة', 404);
    source = v.data;
    from = v.program_id;
  } else {
    from = isUuid(b.from) ? String(b.from) : await defaultProgramId();
    source = await liveRows(from);
  }
  // مع المراحل والبنود تُنقل معالم المصدر وإعداد تقييمه الختامي ونقاط كاتون وإعداد وثيقته، فلا تولد النسخة ببرنامج يخالف أصله بصمت.
  // من نسخة محفوظة: إعداد الوثيقة منها كما جُمِّد، وما لا تحمله النسخة من برنامجها. والشهادة لمن اختار برنامجًا بعينه كما كانت
  const [base, liveMarks] = await Promise.all([
    db.from('programs').select('*').eq('id', from).maybeSingle().then((r: any) => must(r) as any),
    db.from('program_milestones').select('*').eq('program_id', from).order('sort').then((r: any) => (must(r) || []) as any[]),
  ]);
  const capstone = isUuid(b.from_version) ? source.capstone_settings : base?.capstone_settings;
  const marks: any[] = isUuid(b.from_version) && Array.isArray(source.milestones) ? source.milestones : liveMarks;
  const rules = isUuid(b.from_version) ? finalEvalFrom(source, base?.final_eval) : base?.final_eval;
  const pr = must(await db.from('programs').insert({
    name, description_ar: description_ar ?? null, cert: (isUuid(b.from) && base?.cert) || {}, final_eval: rules || {}, katon_points: base?.katon_points || {},
    capstone_settings: capstone || {}, created_by: a.email,
  }).select('*').single());
  const strip = ({ program_id: _p, created_at: _c, updated_at: _u, ...r }: any) => r;
  if (source.stages.length) must(await db.from('journey_stages').insert(source.stages.map((s) => ({ ...strip(s), program_id: pr.id }))));
  if (source.requirements.length) {
    must(await db.from('stage_requirements').insert(source.requirements.map((r) => {
      const { id: _id, ...rest } = strip(r);
      return { ...rest, program_id: pr.id };
    })));
  }
  // معلم لمرحلة ليست في المصدر (نسخة أقدم من المعلم) لا يُنقل
  const stageKeys = new Set(source.stages.map((s) => s.key));
  const copied = marks.filter((m) => !m.stage_key || stageKeys.has(m.stage_key));
  if (copied.length) must(await db.from('program_milestones').insert(copied.map((m) => { const { id: _id, ...rest } = strip(m); return { ...rest, program_id: pr.id }; })));
  // كل برنامج يولد بنسخته الأولى، فأول دفعة عليه تُثبَّت على شيء محفوظ. برنامج بلا متطلبات أو بقاعدة «تبدأ مع»
  // كاسرة لا تُحفظ له نسخة الآن، وتُنشأ عند أول دفعة بعد إصلاحه (cohortSave)
  const version = await firstVersion(a, pr.id, 'program.create');
  await audit('admin', a.email, 'program.create', 'programs', pr.id, null, { from: b.from || null, from_version: b.from_version || null });
  return { success: true, program: pr, version };
}

export async function programArchive(a: Admin, b: Body) {
  const pr = must(await db.from('programs').select('*').eq('id', String(b.id || '')).maybeSingle());
  if (!pr) throw new Fail('البرنامج غير موجود', 404);
  const archive = b.archive !== false;
  if (archive && pr.is_default) throw new Fail('البرنامج الافتراضي لا يُؤرشف');
  if (archive) {
    const { count } = await db.from('cohorts').select('id', { count: 'exact', head: true }).eq('program_id', pr.id).neq('status', 'closed');
    if (count) throw new Fail(`للبرنامج ${count} دفعة غير مغلقة؛ أغلقها أو انقلها أولًا`, 409);
  }
  must(await db.from('programs').update({ archived_at: archive ? new Date().toISOString() : null }).eq('id', pr.id));
  await audit('admin', a.email, archive ? 'program.archive' : 'program.unarchive', 'programs', pr.id);
  return { success: true };
}

// لقطة من البرنامج كما هو برقم بعد أحدث نسخه. حفظان في اللحظة نفسها يأخذان الرقم نفسه فيرد القيد الفريد
// (program_id, number) الثاني: يُعاد بالرقم التالي مرتين، ثم رسالة بالعربية لا «تعذّر تنفيذ العملية».
// reuse: من يريد «أي نسخة من البرنامج» لا نسخة جديدة بعينها (النسخة 1 لأول دفعة) يأخذ النسخة التي سبقته بدل أن يكرر لقطتها
async function snapshotVersion(a: Admin, programId: string, label: string, { reuse = false, over = {} as Record<string, any> } = {}): Promise<any> {
  const live = await liveRows(programId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const last = await latestVersion(programId);
    if (reuse && last) return { ...last, reused: true };
    const number = (last?.number || 0) + 1;
    const res = await db.from('program_versions').insert({
      program_id: programId, number, label: label.slice(0, 160) || `النسخة ${number}`,
      data: { ...(await snapshotData(programId, live)), ...over }, created_by: a.email,
    }).select('id, number, label, created_at').single();
    if ((res.error as any)?.code === '23505') continue;
    return must(res);
  }
  throw new Fail('حُفظت نسخة أخرى لهذا البرنامج في اللحظة نفسها. أعد المحاولة.', 409, 'version_race');
}

/** لقطة النسخة كما ستُحفظ: مراحلها وبنودها وإعداد وثيقتها ومعالمها وقواعد تقييمها. يقرؤها الحفظ ومعاينة النشر، فلا تختلفان */
const snapshotData = async (programId: string, live: any) => withRules(programId, await withCapstone(programId, programSnapshot(live.stages, live.requirements)));

// إعداد الوثيقة يُجمَّد في النسخة مع مراحلها (م5): يُضاف للقطة حين يختلف عن الافتراض وحده، فلقطة برنامج بلا إعداد كما كانت
async function withCapstone(programId: string, snap: any) {
  const pr = must(await db.from('programs').select('*').eq('id', programId).maybeSingle()) as any;
  const cs = capstoneSettingsDiff(pr?.capstone_settings);
  return Object.keys(cs).length ? { ...snap, capstone_settings: cs } : snap;
}

// المعالم وقواعد التقييم تُجمَّد مع كل نسخة (version-rules.js)، فلا يتغير موعد ولا وزن على دفعة قبل النشر. ومواضع المعالم
// (milestone_stages) تبقى لنسخ السبرنتات كما كانت، فتقرؤها الدالة الأقدم أثناء النشر
async function withRules(programId: string, snap: any, program: any = null) {
  const [rows, pr] = await Promise.all([
    db.from('program_milestones').select('*').eq('program_id', programId).then((r: any) => (must(r) || []) as any[]),
    program ?? db.from('programs').select('final_eval').eq('id', programId).maybeSingle().then((r: any) => must(r) as any),
  ]);
  return {
    ...snap, milestones: milestonesSnapshot(rows), final_eval: rulesSnapshot(pr?.final_eval),
    ...((snap.stages || []).some(isSprint) ? { milestone_stages: Object.fromEntries(rows.map((m) => [m.id, m.stage_key || null])) } : {}),
  };
}

/** إعداد التقييم الختامي الساري على دفعة (finalEvalFrom): قواعد نسختها ومن يعتمد من البرنامج الحي. programId: برنامج
 *  التقييم، فإن خالف برنامج الدفعة (تقييم برنامج سابق) قُرئ ذلك البرنامج. خطأ القراءة يرمي: لا يُحسب قرار بأوزان غير مؤكدة */
export async function finalEvalOfCohort(cohort: any, programId: string | null = null): Promise<any> {
  const pid = programId || cohort?.program_id || await defaultProgramId();
  const vid = cohort?.program_id === pid ? cohort?.program_version_id || null : null;
  const [live, v] = await Promise.all([
    db.from('programs').select('final_eval').eq('id', pid).maybeSingle().then((r: any) => (must(r) as any)?.final_eval ?? null),
    vid ? db.from('program_versions').select('data').eq('id', vid).maybeSingle().then((r: any) => must(r) as any) : null,
  ]);
  return finalEvalFrom(v?.data, live);
}
/** والإعداد نفسه لمشارك بدفعته */
export const finalEvalOf = async (p: any, programId: string | null = null) => finalEvalOfCohort((await cohortOf(p)).cohort, programId);
/** ولعدة مشاركين بقراءات لا تكبر بعددهم: يرد دالة (المشارك، برنامج التقييم) */
export async function finalEvalMany(ps: any[]): Promise<(participantId: string, programId: string | null) => any> {
  const [picked, programs] = await Promise.all([cohortsMany(ps), db.from('programs').select('id, final_eval').then((r: any) => (must(r) || []) as any[])]);
  const vIds = [...new Set([...picked.values()].map((c) => c?.program_version_id).filter(Boolean))];
  const versions = vIds.length ? (must(await db.from('program_versions').select('id, data').in('id', vIds)) || []) as any[] : [];
  const live = new Map(programs.map((x: any) => [x.id, x.final_eval ?? null])), data = new Map(versions.map((v: any) => [v.id, v.data]));
  return (participantId, programId) => {
    const c = picked.get(participantId);
    const pid = programId || c?.program_id || '';
    return finalEvalFrom(c?.program_id === pid ? data.get(c?.program_version_id) : null, live.get(pid) ?? null);
  };
}

// قواعد التقييم على دفعة بدأت (D06): لا تتغير أثناءها إلا بقرار المدير العام وسبب مكتوب، أيًّا كان الباب
export const RULES_REASON_MIN = 10;
export function rulesLock(a: { role?: string }, reason: unknown, name = '') {
  const why = String(reason || '').trim();
  if ((a as any)?.role !== 'super_admin') throw new Fail(VERSION_HOLD_AR.rulesSuper(name), 409, 'cohort_running');
  if (why.length < RULES_REASON_MIN) throw new Fail(VERSION_HOLD_AR.rulesReason(RULES_REASON_MIN), 409, 'rules_locked');
  return why.slice(0, 500);
}
const startedCohort = (c: any) => !!c?.starts_on && String(c.starts_on).slice(0, 10) <= new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);

/** إعداد وثيقة المبادرة كما يسري على المشارك: من نسخة دفعته المجمدة، وإلا البرنامج الحي، والافتراض لما غاب (capstoneConfig) */
// خطأ القراءة يعيد الافتراض (capstoneConfig(null)) فلا تسقط صفحة المبادرة كلها بسبب الإعداد
// strict: لمن يعتمد بناءً عليه، فتعذّر القراءة يرمي ولا يُفترض
export async function capstoneSettingsOf(p: { id?: string | null; organization_id?: string | null }, { strict = false } = {}) {
  if (strict) return await capstoneSettingsRead(p, true);
  try { return await capstoneSettingsRead(p); } catch (e) { console.error('capstoneSettingsOf', (e as Error)?.message); return capstoneConfig(null); }
}

// القاعدة الواحدة للإعداد الساري: نسخة الدفعة المجمدة إن وُجدت، وإلا البرنامج الحي، وتخصيص الدفعة (المرحلة هـ،
// cohorts.delivery.pass: المعيار والعتبة) فوقه، وما لم تخصصه يبقى للبرنامج. يقرؤها الفرد (capstoneSettingsRead) والدفعة (capstoneSettingsMany)
function capstoneSettingsFrom(cohort: any, version: any | null, program: any | null) {
  // حد المعيار (P-04) يحمله الإعداد نفسه (pass_floor وfloor_rubric): pass-settings.js capstoneSettingsFor
  return capstoneSettingsFor(cohort, (version ? version.data?.capstone_settings : program?.capstone_settings) || null);
}

async function capstoneSettingsRead(p: { id?: string | null; organization_id?: string | null }, strict = false) {
  const { cohort } = await cohortOf(p, { strict });
  if ((cohort as any)?.program_version_id) {
    const v = must(await db.from('program_versions').select('data').eq('id', (cohort as any).program_version_id).maybeSingle()) as any;
    if (v) return capstoneSettingsFrom(cohort, v, null);
  }
  const id = (cohort as any)?.program_id || await defaultProgramId();
  const pr = must(await db.from('programs').select('*').eq('id', id).maybeSingle()) as any;
  return capstoneSettingsFrom(cohort, null, pr);
}

/** إعداد الوثيقة الساري لعدة مشاركين بقراءات معدودة (لا تزيد بعددهم): الإلحاقات بدفعات، والدفعات والبرامج والنسخ مرة.
 *  الدفعة بـpickCohort كما في cohortOf، والقاعدة capstoneSettingsFrom نفسها. تعذّر القراءة يرمي، والمستدعي يقرر الافتراض */
/** دفعة كل مشارك (cohortOf لعدة مشاركين) بقراءتين لا تكبران بعددهم إلا بدفعات المعرّفات: pickCohort نفسها والإلحاق التجريبي نفسه */
export async function cohortsMany(ps: any[]): Promise<Map<string, any>> {
  const people = ps.filter((p) => p?.id);
  if (!people.length) return new Map();
  const real = people.filter((p) => !demoCohortOf(p)).map((p) => p.id);
  const [enr, cohorts] = await Promise.all([
    real.length ? allFor(real, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id')) : Promise.resolve([] as any[]),
    must(await db.from('cohorts').select(COHORT_COLS)) as any[],
  ]);
  const enrBy = new Map<string, any[]>();
  for (const e of enr as any[]) if (e.status !== 'withdrawn') (enrBy.get(e.participant_id) || enrBy.set(e.participant_id, []).get(e.participant_id)!).push(e);
  return new Map(people.map((p) => {
    const d = demoCohortOf(p);
    return [p.id, (pickCohort({ enrollments: d ? [{ cohort_id: d, status: 'active', created_at: '' }] : enrBy.get(p.id) || [], cohorts: cohorts || [] }).cohort as any) || null];
  }));
}

export async function capstoneSettingsMany(ps: any[], cohorts: Map<string, any> | null = null): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  const people = ps.filter((p) => p?.id);
  if (!people.length) return out;
  const picked = cohorts || await cohortsMany(people);
  const vIds = [...new Set([...picked.values()].map((c) => c?.program_version_id).filter(Boolean))];
  const needDefault = [...picked.values()].some((c) => !c?.program_version_id && !c?.program_id);
  const [versions, programs, def] = await Promise.all([
    vIds.length ? must(await db.from('program_versions').select('id, data').in('id', vIds)) as any[] : [],
    must(await db.from('programs').select('*')) as any[],
    needDefault ? defaultProgramId().catch(() => null) : Promise.resolve(null),
  ]);
  const vBy = new Map((versions || []).map((v: any) => [v.id, v]));
  const prBy = new Map((programs || []).map((x: any) => [x.id, x]));
  // ذاكرة لكل نسخة برنامج محلولة (وتخصيص دفعتها): الإعداد يُنظَّف مرة لكل نسخة لا لكل صف (المرحلة 4)
  const memo = new Map<string, any>();
  for (const p of people) {
    const c = picked.get(p.id);
    const v = c?.program_version_id ? vBy.get(c.program_version_id) || null : null;
    const pr = v ? null : prBy.get(c?.program_id || def) || null;
    const key = `${v ? `v:${v.id}` : `p:${pr?.id || ''}`}|${JSON.stringify(cohortCapstoneOverride(c) || null)}`;
    if (!memo.has(key)) memo.set(key, capstoneSettingsFrom(c, v, pr));
    out.set(p.id, memo.get(key));
  }
  return out;
}

const UNPINNED_HELD = 'غير مثبتة على نسخة: اربطها بنسخة من ملفها بعد المعاينة';
// الدفعات التي يبلغها النشر: كل دفعة غير مغلقة ليست على النسخة نفسها
const publishCohorts = async (programId: string, versionId: string | null) =>
  ((must(await db.from('cohorts').select('*').eq('program_id', programId).order('starts_on')) || []) as any[]).filter((c) => c.status !== 'closed' && (!versionId || c.program_version_id !== versionId));
/** لماذا تبقى الدفعة على نسختها عند النشر، أو '' فتُرقّى تلقائيًا. قاعدة واحدة للنشر ومعاينته */
export function publishHold(pre: any): string {
  return (pre.version_locked ? VERSION_HOLD_AR.locked : '') || pre.blocked || (pre.rubric_locked ? RUBRIC_ONE_AR.lockedHeld : '') || (pre.affected ? `${pre.affected} من أعضائها لهم تقدم فيما يُحذف` : '') || (Object.values(pre.dropped || {}).some((x: any) => x?.length) ? `يسقط من إعدادها: ${(Object.values(pre.dropped) as string[][]).flat().join('، ')}` : '')
        || (pre.sprints_move ? 'بدأت، والتعديل يغيّر سبرنتاتها أو مواعيدها: راجع أثره ثم رقِّها من ملفها' : '')
        || (pre.rules_locked ? VERSION_HOLD_AR.rules : '') || (pre.marks_move ? VERSION_HOLD_AR.marks : '');
}

/** أثر النشر على كل دفعة قبل الضغط: من سيُرقّى ومن يبقى ولماذا. قراءة وحدها، بحساب الترقية نفسه (upgradeView) على اللقطة التي ستُحفظ */
export async function programPublishPreview(b: Body) {
  const id = String(b.id || '');
  if (!isUuid(id)) throw new Fail('اختر البرنامج');
  const live = await liveRows(id);
  const block = await versionBlock(live);
  if (block) return { success: true, blocked: block.msg, cohorts: [] };
  const last = await latestVersion(id);
  const to = { id: null, number: (last?.number || 0) + 1, label: '', data: await snapshotData(id, live) };
  const cohorts: any[] = [];
  for (const c of await publishCohorts(id, null)) {
    const row = { id: c.id, name: c.name, starts_on: c.starts_on || null };
    if (!c.program_version_id) { cohorts.push({ ...row, upgrades: false, reason: UNPINNED_HELD }); continue; }
    try {
      const { out } = await upgradeView(c, to);
      const reason = publishHold(out);
      cohorts.push({ ...row, upgrades: !reason, reason });
    } catch (e) {
      cohorts.push({ ...row, upgrades: false, reason: (e as any)?.message || 'تعذّر حساب الأثر' });
    }
  }
  return { success: true, number: to.number, cohorts };
}

// حفظ نسخة: لقطة ثابتة من البرنامج كما هو الآن
export async function programPublish(a: Admin, b: Body) {
  const id = String(b.id || '');
  if (!isUuid(id)) throw new Fail('اختر البرنامج');
  const block = await versionBlock(await liveRows(id));
  if (block) throw new Fail(block.msg, 400, block.code);
  const v = await snapshotVersion(a, id, String(b.label || '').trim());
  await audit('admin', a.email, 'program.version', 'program_versions', v.id, null, { number: v.number, label: v.label });
  // الترقية التلقائية (قرار المالك 2026-11-23): كل دفعة غير مغلقة مثبتة على نسخة أقدم تُرقّى إلى النسخة الجديدة إن كانت
  // آمنة: لا مانع، ولا أحد له تقدم فيما يُحذف، ولا إعداد للدفعة يسقط. غير ذلك يبقى للمدير بمعاينته وسببه. وغير المثبتة
  // (قبل ترحيل التثبيت) تُثبَّت يدويًا كما كانت، فلا تتغير رحلة أعضائها دون معاينة
  const upgraded: string[] = [];
  const held: { id: string; name: string; reason: string }[] = [];
  for (const c of await publishCohorts(id, v.id)) {
    if (!c.program_version_id) { held.push({ id: c.id, name: c.name, reason: UNPINNED_HELD }); continue; }
    try {
      // بلا version_id: الهدف أحدث نسخة، وهي التي حُفظت للتو
      const pre: any = await cohortUpgrade(a, { id: c.id });
      if (pre.unchanged) { upgraded.push(c.name); continue; }
      if (pre.to?.id !== v.id) { held.push({ id: c.id, name: c.name, reason: 'حُفظت نسخة أحدث في اللحظة نفسها: رقِّها من ملفها' }); continue; }
      const reason = publishHold(pre);
      if (reason) { held.push({ id: c.id, name: c.name, reason }); continue; }
      await cohortUpgrade(a, { id: c.id, confirm: true, auto: true });
      upgraded.push(c.name);
    } catch (e) {
      held.push({ id: c.id, name: c.name, reason: (e as any)?.message || 'تعذّرت الترقية' });
    }
  }
  return { success: true, version: v, behind: held.length, upgraded, held };
}

// استرجاع نسخة إلى البرنامج. يُحفظ الوضع الحالي نسخةً أولًا فلا يضيع شيء،
// وما ليس في النسخة المسترجعة يُعطَّل ولا يُحذف.
export async function programRestore(a: Admin, b: Body) {
  const v = must(await db.from('program_versions').select('*').eq('id', String(b.version_id || '')).maybeSingle());
  if (!v) throw new Fail('النسخة غير موجودة', 404);
  // قفل المعيار: الاسترجاع يكتب إعداد الوثيقة في البرنامج الحي الذي ترثه الدفعات غير المثبتة، فيمر بالقفل نفسه قبل أي كتابة
  const R = await import('./capstone-settings.ts');
  const curSettings = ((await db.from('programs').select('capstone_settings').eq('id', v.program_id).maybeSingle()).data as any)?.capstone_settings || null;
  let lock: any;
  try { lock = rubricLockCheck({ locked: (await R.programRubricLock(v.program_id)).locked, before: capstoneConfig(curSettings).rubric, after: capstoneConfig(v.data?.capstone_settings || null).rubric, reason: b.rubric_reason }); }
  catch (e) { throw new Fail((e as Error).message, 409, 'rubric_locked'); }
  // وقواعد التقييم: ما يُسترجع منها يصل فورًا إلى دفعة جارية تقرأ البرنامج الحي، فيمر بقفلها نفسه
  const curRules = (must(await db.from('programs').select('final_eval').eq('id', v.program_id).maybeSingle()) as any)?.final_eval ?? null;
  const nextRules = finalEvalFrom(v.data, curRules);
  const rulesMove = rulesDiff(curRules, nextRules).length > 0;
  const running = rulesMove ? await runningCohort(v.program_id, { live: true }) : null;
  const rulesWhy = running ? rulesLock(a, b.rules_reason, running) : null;
  const backup = await snapshotVersion(a, v.program_id, `قبل استرجاع النسخة ${v.number}`);
  const live = await liveRows(v.program_id);
  const plan = restorePlan(v.data, live);
  if (plan.stages.length) must(await db.from('journey_stages').upsert(plan.stages.map((s: any) => ({ ...s, program_id: v.program_id })), { onConflict: 'program_id,key' }));
  if (plan.disableStages.length) must(await db.from('journey_stages').update({ active: false }).eq('program_id', v.program_id).in('key', plan.disableStages));
  if (plan.requirements.length) must(await db.from('stage_requirements').upsert(plan.requirements.map((r: any) => ({ ...r, program_id: v.program_id }))));
  if (plan.disableRequirements.length) must(await db.from('stage_requirements').update({ active: false }).in('id', plan.disableRequirements));
  // والمعالم كما كانت في النسخة: ما فيها يُكتب، وما ليس فيها يُعطَّل ولا يُحذف. ونسخة أقدم تعيد مواضعها وحدها
  if (Array.isArray(v.data?.milestones)) {
    const back = (v.data.milestones as any[]).map((m) => ({ ...m, program_id: v.program_id, updated_at: new Date().toISOString() }));
    if (back.length) must(await db.from('program_milestones').upsert(back, { onConflict: 'id' }));
    const keep = new Set(back.map((m) => m.id));
    const extra = ((must(await db.from('program_milestones').select('id, active').eq('program_id', v.program_id)) || []) as any[]).filter((m) => m.active !== false && !keep.has(m.id)).map((m) => m.id);
    if (extra.length) must(await db.from('program_milestones').update({ active: false }).in('id', extra));
  } else for (const [mid, key] of Object.entries(v.data?.milestone_stages || {})) must(await db.from('program_milestones').update({ stage_key: key }).eq('id', mid).eq('program_id', v.program_id));
  // إعداد الوثيقة يعود كما كان في النسخة، وغيابه فيها يعني الافتراض
  if (JSON.stringify(capstoneSettingsDiff(v.data?.capstone_settings)) !== JSON.stringify(capstoneSettingsDiff(((await db.from('programs').select('*').eq('id', v.program_id).maybeSingle()).data as any)?.capstone_settings))) {
    must(await db.from('programs').update({ capstone_settings: capstoneSettingsDiff(v.data?.capstone_settings) }).eq('id', v.program_id));
  }
  if (rulesMove) must(await db.from('programs').update({ final_eval: { ...nextRules, version: (Number(curRules?.version) || 0) + 1, effective_from: new Date().toISOString() } }).eq('id', v.program_id));
  // المسترجع يُحفظ نسخةً أحدث من النسخة الاحتياطية: «أحدث نسخة» (الدفعة الجديدة، وتغيير البرنامج، وزر الترقية) تقرأ
  // ما اختار المدير الرجوع إليه، لا ما تراجع عنه. نسخة مسترجعة لا تُحفظ (فارغة أو بقاعدة كاسرة) تُترك للمسودة ويُقال ذلك
  const after = await liveRows(v.program_id);
  const block = await versionBlock(after);
  const restoredAs = block ? null : await snapshotVersion(a, v.program_id, `استرجاع النسخة ${v.number}`);
  if (restoredAs) await audit('admin', a.email, 'program.version', 'program_versions', restoredAs.id, null, { number: restoredAs.number, label: restoredAs.label, auto: 'program.restore' });
  await audit('admin', a.email, 'program.restore', 'program_versions', v.id, null, { number: v.number, backup: backup.number, restored_as: restoredAs?.number ?? null, ...(rulesWhy ? { rules_reason: rulesWhy, cohort: running } : {}) });
  if (lock.override) await audit('admin', a.email, 'rubric.lock-override', 'programs', v.program_id, { rubric_fingerprint: lock.before }, { rubric_fingerprint: lock.after, reason: lock.reason, restored: v.number });
  // الدفعات مثبتة على نسخها: الاسترجاع لا يصل إلى دفعة قائمة حتى تُرقّى إلى النسخة المسترجعة
  return { success: true, restored: v.number, backup, restored_as: restoredAs, ...(block ? { restored_note: block.msg } : {}) };
}

// الفرق بين نسخة والبرنامج الحالي
export async function programCompare(b: Body) {
  const v = must(await db.from('program_versions').select('program_id, number, label, data').eq('id', String(b.version_id || '')).maybeSingle());
  if (!v) throw new Fail('النسخة غير موجودة', 404);
  const live = await liveRows(v.program_id);
  return { success: true, version: { number: v.number, label: v.label }, diff: versionDiff(v.data, await withRules(v.program_id, programSnapshot(live.stages, live.requirements))) };
}

// ── الدفعات ──
const STATUSES = ['planned', 'open', 'running', 'closed'];
const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);

// حراس المشاركين الأحياء قبل أي كتابة: التقدم مربوط بمعرف المتطلب، فلا يُنقل أحد بين برنامجين بصمت،
// ولا يُترك إخفاء مرحلة بلا بند يكملها، ولا يتغير برنامج دفعة لأعضائها تقدم.
// كل قراءة بصفحات (all/allFor): القراءة الواحدة تقف عند max_rows بلا خطأ، والرابط بمعرفات كثيرة يتجاوز حده
async function liveWorld(scope: { orgs: (string | null)[]; cohortId: string | null; everyone: boolean }) {
  const cohorts = await all((f, t) => db.from('cohorts').select(COHORT_COLS).order('id').range(f, t));
  let ids: string[] | null = null;
  if (!scope.everyone) {
    const set = new Set<string>();
    if (scope.cohortId) {
      for (const e of await all((f, t) => db.from('enrollments').select('participant_id').eq('cohort_id', scope.cohortId).neq('status', 'withdrawn').order('id').range(f, t))) set.add(e.participant_id);
    }
    for (const o of new Set(scope.orgs.filter(Boolean))) {
      for (const r of await all((f, t) => listed(db.from('participants').select('id').eq('organization_id', o)).order('id').range(f, t))) set.add(r.id);
    }
    ids = [...set];
    if (!ids.length) return { cohorts, participants: [] as any[], enrollments: [] as any[], progress: [] as any[] };
  }
  const [participants, enrollments, progress] = await Promise.all([
    allFor(ids, () => listed(db.from('participants').select('id, organization_id')).order('id'), 'id'),
    allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id')),
    // يكفي وجود صف: من له صف تقدم واحد يفقده بالنقل
    allFor(ids, () => db.from('participant_requirements').select('participant_id').order('participant_id').order('requirement_id')),
  ]);
  return { cohorts, participants, enrollments, progress };
}
// تعريف الدفعة من مصدره الواحد: لقطة نسختها المثبتة، أو صفوف برنامجها الحية. منه يقرأ الحارس والجدول ووضع المراحل
// وتخصيص التنفيذ والمجموعات ونافذة admin.cohort-definition، فلا تعرض نافذة مراحل غير التي يتحقق بها الخادم (P5)
export const defOf = async (vid: string | null | undefined, programId: string) => vid
  ? ((await db.from('program_versions').select('data').eq('id', vid).single()).data?.data || { stages: [], requirements: [] })
  : await liveRows(programId);

// admin.cohort-definition: مراحل الدفعة ومتطلباتها كما تسري عليها، والمخفي بعلامة hidden لا محذوفًا.
// program_id وprogram_version_id اختياريان لما يختاره المحرر قبل الحفظ: 'latest' أحدث نسخة محفوظة (وبلا نسخة البرنامج
// كما هو، وهو ما تُنشأ منه نسخته الأولى عند الحفظ، كما في cohortSave)، و'' معاينة البرنامج كما هو الآن (المسودة)
export async function cohortDefinitionFor(b: Body) {
  const c = isUuid(b.cohort_id) ? must(await db.from('cohorts').select(COHORT_COLS).eq('id', b.cohort_id).maybeSingle()) : null;
  if (b.cohort_id && !c) throw new Fail('الدفعة غير موجودة', 404);
  const programId = isUuid(b.program_id) ? String(b.program_id) : c?.program_id || await defaultProgramId();
  let vid: string | null = 'program_version_id' in b ? (b.program_version_id || null) : (c && c.program_id === programId ? c.program_version_id || null : null);
  if (vid === 'latest') vid = (await latestVersion(programId))?.id || null;
  let version: any = null;
  if (vid) {
    if (!isUuid(vid)) throw new Fail('نسخة غير صالحة');
    version = must(await db.from('program_versions').select('id, number, label, data').eq('id', vid).eq('program_id', programId).maybeSingle());
    if (!version) throw new Fail('النسخة لا تخص هذا البرنامج');
  }
  const view = cohortDefinitionView({ live: version ? null : await liveRows(programId), version, cohort: c });
  // جلسات الدفعة لخطها الزمني (J1b): موعد كل جلسة جماعية أو «يُحدد لاحقًا»، قراءة فقط وبلا السر
  const wsIds = c ? view.requirements.filter((r: any) => r.kind === 'workshop' && r.id).map((r: any) => r.id) : [];
  const sessions = wsIds.length
    ? (must(await db.from('workshop_sessions').select(await sessionCols('id, requirement_id, cohort_id, title_ar, starts_at, ends_at, mode, active')).in('requirement_id', wsIds)) || [])
      .filter((s: any) => !s.cohort_id || s.cohort_id === c.id)
    : [];
  // خطة الدفعة كما هي الآن (R2a): يقرؤها تبويب «الرحلة» مع التعريف نفسه، فلا تعرض المعاينة خطة أقدم من قائمة الدفعات
  const cohort_plan = c ? { schedule: c.schedule || {}, starts_on: c.starts_on || null, ends_on: c.ends_on || null, is_default: !!c.is_default,
    status: c.status || null, program_version_id: c.program_version_id || null, updated_at: c.updated_at || null } : null;
  // الأيام المحجوبة (blackout.js): يقرؤها المعالج و«اقترح مددًا» فلا تختلف معاينتهما عن الخادم
  const blocked = (await appSettings()).blackout.ranges;
  return { success: true, program_id: programId, version: version ? { id: version.id, number: version.number, label: version.label } : null, ...view, sessions, cohort_plan, blocked };
}
async function guardLive(b: Body, row: Body, prev: any, programId: string) {
  const programChanged = !!(prev && row.program_id && row.program_id !== prev.program_id);
  const hidden = ('hidden_requirements' in row ? row.hidden_requirements : prev?.hidden_requirements) || [];
  const vid = 'program_version_id' in row ? row.program_version_id : prev?.program_version_id ?? null;
  const versionChanged = !!prev && vid !== (prev.program_version_id ?? null);
  if (hidden.length && ('hidden_requirements' in row || programChanged || versionChanged)) {
    const def = await defOf(vid, programId);
    // وما يخفيه مفتاح ميزة مطفأ الآن (بنود تقدير المدير والزملاء مع 360) يُحسب مع إخفاء الدفعة: بند يبقيه featureHiddenFor
    // ظاهرًا لئلا تفرغ مرحلته لا يكتمل ما دام المفتاح مطفأ، فلا يُسمح بإخفاء يجعله وحده ما يكمل مرحلة
    const fcodes = featureHiddenCodes(await features(), { preAllowed: managerPreAllowed({ ...(prev || {}), ...row }) });
    const broken = hideBreaksStage(def.stages || [], def.requirements || [], [...hidden, ...fcodes]);
    // يُرفض ما يزيد الكسر وحده: مجموعة قائمة كاسرة لم تُمس لا تمنع إغلاق الدفعة ولا تعديل اسمها، ولا كسر من شكل البرنامج والمفتاح وحدهما
    const was = !broken.length ? []
      : prev?.hidden_requirements?.length
        ? await defOf(prev.program_version_id, prev.program_id).then((d: any) => hideBreaksStage(d.stages || [], d.requirements || [], [...prev.hidden_requirements, ...fcodes]))
        : hideBreaksStage(def.stages || [], def.requirements || [], fcodes);
    const worse = newlyBroken(broken, was);
    if (worse.length) {
      const byFeature = fcodes.length && newlyBroken(worse, hideBreaksStage(def.stages || [], def.requirements || [], hidden)).length > 0;
      throw new Fail(hideBreaksMessage(worse) + (byFeature ? ' وتقدير الزملاء بعد البرنامج مخفي الآن مع تقييم 360، فلا يُحسب مما يكمل المرحلة.' : ''), 400, 'hide_breaks_stage', { stages: worse.map((s: any) => s.key) });
    }
  }
  const touched = !prev || ['status', 'organization_id', 'starts_on', 'program_id'].some((k) => k in row && row[k] !== prev[k]);
  // الدفعة المفتوحة ملاذ من لا دفعة له أيًا كانت حالتها (pickCohort)، فلا يتغير لأعضائها إلا البرنامج
  if (!touched || (prev?.is_default && !programChanged)) return;
  const next = { ...(prev || {}), ...row, id: prev?.id || 'new', created_at: prev?.created_at || new Date().toISOString() };
  // من قد تتغير دفعته: أعضاء الجهة قبل الحفظ وبعده، والملحقون بالدفعة، والجميع إن كانت الدفعة المفتوحة
  const w = await liveWorld({ orgs: [prev?.organization_id ?? null, next.organization_id ?? null], cohortId: prev?.id || null, everyone: !!next.is_default });
  const impact = moveImpact(w, w.cohorts, cohortsAfter(w.cohorts, next));
  if (programChanged && impact.stay) throw new Fail(programLockedText(impact.stay), 409, 'program_locked', { affected: impact.stay });
  if (b.confirm_move === true || !impact.moved) return;
  const extra = { affected: impact.moved, from: impact.from, to: impact.to };
  throw new Fail(`${moveConfirmText(extra)} أكّد النقل إن كان مقصودًا، أو أبقِ الدفعة على حالها حتى تُغلق السابقة.`, 409, 'confirm_move', extra);
}

// إعادة إشعار الوثائق اليتيمة بعد تعيين مراجع (capstone.ts renotifyOrphans): مرة لكل وثيقة ومراجع، وتعذّرها يُسجَّل ولا يرد الحفظ
async function renotify(cohortId: string, expertId: string | null = null) {
  const { renotifyOrphans } = await import('./capstone.ts');
  return renotifyOrphans({ cohortId, expertId }).catch((e) => { console.error('capstone renotify:', (e as Error)?.message || e); return null; });
}

// فريق الدفعة للتدقيق ({expert_id, team_role})، متسامح قبل ترحيل الأدوار. تعذّره لا يوقف الحفظ: null في السجل
async function teamSnapshot(cohortId: string): Promise<{ expert_id: string; team_role: string }[] | null> {
  const r: any = await db.from('cohort_experts').select('expert_id, team_role').eq('cohort_id', cohortId);
  if (!r.error) return ((r.data || []) as any[]).map((x) => ({ expert_id: x.expert_id, team_role: x.team_role || 'reviewer' }));
  if (!missingColumn(r.error)) return null;
  const old: any = await db.from('cohort_experts').select('expert_id').eq('cohort_id', cohortId);
  return old.error ? null : ((old.data || []) as any[]).map((x) => ({ expert_id: x.expert_id, team_role: 'reviewer' }));
}
// جهة الدفعة لا تتغير وفيها من ليس من الجهة الجديدة (تصور ربط الدفعة بالجهة): كان الحفظ يجعل أعضاءها كلهم مختلفين، ومقاعدهم على
// عقد الجديدة ورعايتهم من القديمة. وأعضاؤها كلهم من الجديدة: تصحيح مسموح إن اتسع عقدها. ودفعة الاستقبال لجهتها وحدها
async function guardCohortOrg(prev: any, to: string | null) {
  if (prev.is_intake) throw new Fail('دفعة الاستقبال تتبع جهتها، فلا تتغير جهتها.', 409, 'org_locked');
  const live = (await all((f, t) => db.from('enrollments').select('participant_id, status').eq('cohort_id', prev.id).order('id').range(f, t))).filter((e: any) => e.status !== 'withdrawn');
  const ids = [...new Set(live.map((e: any) => String(e.participant_id)))] as string[];
  if (!ids.length) return;
  const people = await allFor(ids, () => listed(db.from('participants').select('id, organization_id')).order('id'), 'id') as any[];
  const org = to ? await orgForMove(to) : null;
  const others = people.filter((p) => (p.organization_id ?? null) !== to).length;
  if (others) {
    const name = org ? `«${org.name}»` : null;
    throw new Fail(`لا تتغير جهة الدفعة: فيها ${participantsAr(others)} ${name ? `من غير ${name}` : 'لهم جهة'}. ${name ? `أنشئ دفعة لـ${name}` : 'أنشئ دفعة بلا جهة'} وانقلهم إليها.`, 409, 'org_locked', { affected: others });
  }
  if (org) await refuseNoSeats(org, ids, new Set(ids));
}
export async function cohortSave(a: Admin, b: Body) {
  const prev = isUuid(b.id) ? must(await db.from('cohorts').select('*').eq('id', b.id).maybeSingle()) : null;
  if (isUuid(b.id) && !prev) throw new Fail('الدفعة غير موجودة', 404);
  const row: Body = {};
  let fbInfo = '';
  if ('name' in b) row.name = String(b.name || '').trim().slice(0, 160);
  if (!prev && !row.name) throw new Fail('اسم الدفعة مطلوب');
  if ('organization_id' in b) {
    if (prev?.is_default && b.organization_id) throw new Fail('الدفعة المفتوحة لا ترتبط بجهة');
    row.organization_id = isUuid(b.organization_id) ? b.organization_id : null;
    row.track = row.organization_id ? 'institutional' : 'individual';
    if (prev && (prev.organization_id ?? null) !== row.organization_id) await guardCohortOrg(prev, row.organization_id);
  }
  if ('hidden_requirements' in b) {
    row.hidden_requirements = (Array.isArray(b.hidden_requirements) ? b.hidden_requirements : []).map((x: any) => String(x).trim()).filter((x: string) => /^[A-Z0-9-]{2,30}$/i.test(x)).slice(0, 100);
  }
  // المستشار الأساسي: خبير معتمد، أو لا أحد
  if ('advisor_expert_id' in b) {
    if (b.advisor_expert_id && !isUuid(b.advisor_expert_id)) throw new Fail('مستشار غير صالح');
    if (b.advisor_expert_id) {
      // خدمة الرحلة بدور «مستشار» (journeyApproved): عضو اللجنة بلا دور لا يُعيَّن مستشارًا
      const { data: e } = await db.from('experts').select('status, roles').eq('id', b.advisor_expert_id).maybeSingle();
      if (!journeyApproved(e)) throw new Fail('اختر خبيرًا معتمدًا في خدمة الرحلة مستشارًا للدفعة');
      if (!(e?.roles || []).includes('advisor')) throw new Fail('ليس في ملف هذا الخبير دور «مستشار». أضف الدور إلى ملفه من «الخبراء» ثم عيّنه');
      // المشرف العام محكّمًا صريحًا مسموح (قرار المالك 2026-11-30، م4): سطر إعلامي عند الحفظ، والإحالة تُشتق من المستوى
      const { fallbackAdvisorId } = await import('./fallback-advisor.ts');
      if ((await fallbackAdvisorId().catch(() => null)) === b.advisor_expert_id) fbInfo = SUPERVISOR_ALSO_JUDGE_AR;
    }
    // إفراغ مستشار قائم: تأكيد صريح بعدد من ينتقلون إلى المشرف الافتراضي (أو إلى لا أحد)
    if (!b.advisor_expert_id && prev?.advisor_expert_id && b.confirm_clear !== true) {
      const { advisorLossFor } = await import('./team.ts');
      const m = await advisorLossFor(prev, prev.advisor_expert_id);
      if (m.count) {
        const { lastAdvisorWarning } = await import('./logic.js');
        throw new Fail(lastAdvisorWarning(m.count, m.fallback), 409, 'confirm_needed', { moving: m.count, fallback: m.fallback });
      }
    }
    row.advisor_expert_id = b.advisor_expert_id || null;
  }
  // دفعة جديدة لجهة بلا مستشار مختار: تأخذ المستشار الافتراضي للجهة إن كان يخدم في الرحلة الآن (قيمة أولى وحدها،
  // والمصدر بعدها cohorts.advisor_expert_id). تعذّر القراءة لا يوقف الإنشاء: تبقى بلا مستشار كما كانت
  let inherited: string | null = null;
  if (!prev && row.organization_id && !b.advisor_expert_id) {
    const { data: o } = await db.from('organizations').select('default_advisor_expert_id').eq('id', row.organization_id).maybeSingle();
    const id = (o as any)?.default_advisor_expert_id || null;
    if (id) {
      const { data: e } = await db.from('experts').select('id, status, roles').eq('id', id).maybeSingle();
      if (canAdvise(e)) { row.advisor_expert_id = id; inherited = id; }
    }
  }
  // «ثبّت هذه الدفعة»: لا تنتقل إلى نسخة أحدث عند النشر، والترقية من ملفها باقية (publishHold). قبل الترحيل لا عمود فلا يُحفظ
  if ('version_locked' in b) {
    if (prev && !('version_locked' in prev)) throw new Fail(VERSION_LOCK_AR.notReady, 409, 'not_migrated');
    if (prev) row.version_locked = b.version_locked === true;
  }
  // نمط الإشراف في طلبات الأقران (المرحلة 8): الأقران ويؤكّد الخبير، أو الخبير وحده، أو معًا
  if ('supervision' in b) row.supervision = cleanSupervision(b.supervision);
  // محور الدفعة (focus.js): مفتاح «ركّز على المبادرة». الإلغاء يعيد الرحلة كما كانت، فالإنجاز في صفوفه لا يُمس
  if ('focus' in b) {
    try { row.focus = cleanFocus(b.focus); }
    catch (err) { throw new Fail((err as Error).message); }
  }
  // بوابة بطاقة المبادرة (cardGateOf في logic.js): provisional الأصل، approval تنتظر الرحلة اعتمادها
  if ('card_gate' in b) {
    try { row.card_gate = cleanCardGate(b.card_gate); }
    catch (err) { throw new Fail((err as Error).message); }
  }
  if ('program_id' in b || !prev) {
    const pid = isUuid(b.program_id) ? String(b.program_id) : await defaultProgramId();
    const pr = must(await db.from('programs').select('id, archived_at').eq('id', pid).maybeSingle());
    if (!pr || pr.archived_at) throw new Fail('اختر برنامجًا فعالًا');
    row.program_id = pid;
  }
  const programId = row.program_id || prev?.program_id;
  // النسخة: كل دفعة مثبتة على نسخة من برنامجها، ولا تُحفظ دفعة «تتبع آخر تعديل» (ترحيل 20261116110000).
  // الدفعة الجديدة وتغيير البرنامج: النسخة المسماة من البرنامج، وإلا أحدث نسخه، وبرنامج بلا نسخة تُنشأ نسخته الأولى من
  // حاله الآن بعد أن تمر الحراس (pinNew). الدفعة القائمة على برنامجها نفسه لا تتغير نسختها من هنا أبدًا: الانتقال إلى
  // نسخة أخرى (أو تثبيت غير المثبتة على نسخة قائمة) بالترقية وحدها (cohortUpgrade)، بمعاينة من له تقدم فيما يختفي وما يُسقط
  // من الجدول ووضع المراحل والتنفيذ. ما يرسله المحرر مع كل حفظ (نسختها نفسها، أو الفارغ لغير المثبتة) لا يغيّر شيئًا،
  // إلا غير المثبتة على برنامج بلا نسخة: تُنشأ نسخته الأولى من حاله الآن، وهو ما يمر به أعضاؤها بالضبط فلا فرق يُراجع.
  // وإن تعذّرت تلك النسخة (برنامج بلا متطلبات أو بقاعدة كاسرة) يُحفظ الباقي وتبقى غير مثبتة، فلا يقف تعديل لا صلة له
  const programChanged = !!(prev && row.program_id && row.program_id !== prev.program_id);
  const askedVersion = 'program_version_id' in b ? b.program_version_id : undefined;
  const asked = isUuid(askedVersion) ? String(askedVersion) : askedVersion === 'latest' ? 'latest' : askedVersion == null || askedVersion === '' ? '' : 'bad';
  let pinNew = false;
  const pinTo = async (strict: boolean) => {
    const latest = await latestVersion(programId);
    if (latest) { row.program_version_id = latest.id; return; }
    const block = await versionBlock(await liveRows(programId));
    if (block && strict) throw new Fail(block.code === 'program_empty' ? 'البرنامج بلا متطلبات بعد، فلا نسخة تُثبَّت عليها الدفعة. ابنِ رحلته أولًا.' : block.msg, 400, block.code);
    // الحراس والتعريف يقرؤون البرنامج كما هو، وهو ما تُكتب منه النسخة 1 بعدها
    if (!block) { row.program_version_id = null; pinNew = true; }
  };
  if (!prev || programChanged) {
    if (isUuid(asked)) {
      const { data } = await db.from('program_versions').select('id').eq('id', asked).eq('program_id', programId).maybeSingle();
      if (!data) throw new Fail('النسخة لا تخص هذا البرنامج');
      row.program_version_id = data.id;
    } else await pinTo(true);
  } else if (askedVersion !== undefined) {
    if (prev.program_version_id) {
      const same = asked === prev.program_version_id || (asked === 'latest' && (await latestVersion(programId))?.id === prev.program_version_id);
      if (asked === '' || asked === 'bad') throw new Fail('الدفعة مثبتة على نسخة من برنامجها ولا يُلغى تثبيتها. لتغيير ما يمر به أعضاؤها رقِّها إلى نسخة أحدث.', 400, 'version_required');
      if (!same) throw new Fail('نسخة الدفعة تتغير بالترقية من ملفها، بعد معاينة ما يتغير على أعضائها.', 400, 'use_upgrade');
    } else if (asked === '' || asked === 'latest') {
      if (await latestVersion(programId)) {
        if (asked === 'latest') throw new Fail('الدفعة غير مثبتة: اربطها بنسخة من ملفها بعد معاينة الفرق بين ما تمر به الآن والنسخة.', 400, 'use_upgrade');
      } else await pinTo(false);
    } else throw new Fail('الدفعة غير مثبتة: اربطها بنسخة من ملفها بعد معاينة الفرق بين ما تمر به الآن والنسخة.', 400, 'use_upgrade');
  }
  if ('starts_on' in b) row.starts_on = day(b.starts_on);
  if ('ends_on' in b) row.ends_on = day(b.ends_on);
  const s = row.starts_on ?? prev?.starts_on, e = row.ends_on ?? prev?.ends_on;
  if (s && e && e < s) throw new Fail('تاريخ النهاية قبل البداية');
  if ('capacity' in b) row.capacity = b.capacity === '' || b.capacity == null ? null : Math.max(0, Math.min(30000, Math.round(Number(b.capacity)) || 0));
  if ('status' in b) {
    if (!STATUSES.includes(b.status)) throw new Fail('حالة غير معروفة');
    if (prev?.is_default && b.status === 'closed') throw new Fail('الدفعة المفتوحة لا تُغلق؛ هي ملاذ من ليس له دفعة');
    row.status = b.status;
  }
  if ('notes_ar' in b) row.notes_ar = String(b.notes_ar || '').trim().slice(0, 2000) || null;
  // تعريف الدفعة بعد هذا الحفظ (برنامجها ونسختها)، يُقرأ مرة لما يحتاجه: التنفيذ والجدول ووضع المراحل
  const vidAfter = 'program_version_id' in row ? row.program_version_id : prev?.program_version_id;
  let defAfter: any = null;
  const def = async () => (defAfter ||= await defOf(vidAfter, programId));
  if ('delivery' in b) {
    try { row.delivery = cleanDelivery(b.delivery, (await def()).requirements || [], prev?.delivery); }
    catch (err) { throw new Fail((err as Error).message); }
  }
  // خطة المراحل كاتبها الوحيد تبويب «الرحلة» (admin.cohort-plan، القرار 23): الحفظ من هنا كان يمحو ما لا يعرفه من الخطة
  // (الفجوة 6أ)، فيُرفض برسالة تدل على التبويب بدل أن يُتجاهل بصمت
  if ('schedule' in b || 'distribute' in b) {
    throw new Fail('مواعيد المراحل ومددها تُضبط من تبويب «الرحلة» في ملف الدفعة، بمعاينة أثرها قبل الحفظ. لم يُحفظ شيء.', 400, 'use_cohort_plan');
  }
  // نمط المجموعة: تجانس المستوى ونمط المشروع، ونمط العمل لكل مرحلة
  try { Object.assign(row, cleanGroupSettings(b)); }
  catch (err) { throw new Fail((err as Error).message); }
  if ((row.level_mode ?? prev?.level_mode) === 'uniform' && !(row.content_level !== undefined ? row.content_level : prev?.content_level)) {
    throw new Fail('اختر مستوى المحتوى للدفعة المتجانسة');
  }
  if ('stage_modes' in b) {
    row.stage_modes = cleanStageModes(b.stage_modes, ((await def()).stages || []).map((x: any) => x.key));
  }
  // فريق خبراء الدفعة: خبراء معتمدون يُعرضون على مشاركيها أولًا. المستشار الأساسي يبقى في advisor_expert_id وحده
  let team: string[] | null = null;
  if ('team_expert_ids' in b) {
    try { team = cleanTeamIds(b.team_expert_ids, isUuid); }
    catch (err) { throw new Fail((err as Error).message); }
    if (team.length) {
      const ok = ((must(await db.from('experts').select('id, status, roles').in('id', team)) as any[]) || []).filter(journeyApproved);
      if (ok.length !== team.length) throw new Fail('في فريق الدفعة خبير لا يخدم في الرحلة (غير معتمد، أو عضو لجنة بلا دور). اختر من خبراء الرحلة المعتمدين');
    }
  }
  await guardLive(b, row, prev, programId);
  // تغيير قائد الدفعة يُسقط اعتماد النائب آليًا، والنائب الذي صار قائدًا يعود عضو اطلاع (فرق الخبراء، المرحلة 1).
  // قبل الكتابة: إن تعذّر الإسقاط لا يتغير القائد، فلا يبقى اعتماد أُعطي تحت قائد سابق
  if (prev && 'advisor_expert_id' in row && (row.advisor_expert_id || null) !== (prev.advisor_expert_id || null)) {
    const { onLeadChange } = await import('./team.ts');
    await onLeadChange(a, prev, row.advisor_expert_id || null);
  }
  let versionCreated: any = null;
  if (pinNew) {
    // حفظان متزامنان على برنامج بلا نسخة: الثاني يُثبَّت على النسخة التي أنشأها الأول، لا يرد بخطأ ولا يكرر لقطتها
    const v = await snapshotVersion(a, programId, 'النسخة 1', { reuse: true });
    if (!v.reused) {
      versionCreated = v;
      await audit('admin', a.email, 'program.version', 'program_versions', v.id, null, { number: v.number, label: v.label, auto: 'cohort.pin' });
    }
    row.program_version_id = v.id;
  }
  // دفعة بلا نسخة لا تُفتح (تصور المرحلة 4، م6، القرار 7): الإلحاق الصريح بها يعطي رحلة تتغير بتعديل البرنامج. يُمنع الانتقال
  // من حال غير حية إلى «التسجيل مفتوح» أو «جارية» وإنشاؤها كذلك، ولا يُمس ما سواه لدفعة غير مثبتة (اسمها أو إغلاقها أو حية أصلًا)
  const liveAfter = (s: unknown) => s === 'open' || s === 'running';
  const vidFinal = 'program_version_id' in row ? row.program_version_id : prev?.program_version_id ?? null;
  if (!vidFinal && liveAfter(row.status ?? prev?.status) && (!prev || ('status' in row && !liveAfter(prev.status)))) {
    if (versionCreated) await db.from('program_versions').delete().eq('id', versionCreated.id).then(() => {}, () => {});
    throw new Fail('لا تُفتح دفعة بلا نسخة من برنامجها: اربطها بنسخة من ملفها أولًا، فتبقى رحلة أعضائها ثابتة.', 400, 'version_required');
  }
  // قفل المعيار: نقل الدفعة إلى برنامج آخر يغيّر نسختها فمعيارها النافذ. إن تغيّر وفيها تقييم رسمي لزم سبب مكتوب ويُسجَّل التجاوز،
  // كالترقية وحفظ إعداد الدفعة
  let rubricLock: any = null;
  if (prev && programChanged) {
    const settingsOf = async (vid: string | null, pid: string) => vid
      ? ((await db.from('program_versions').select('data').eq('id', vid).maybeSingle()).data as any)?.data?.capstone_settings || null
      : ((await db.from('programs').select('capstone_settings').eq('id', pid).maybeSingle()).data as any)?.capstone_settings || null;
    const rubricBefore = capstoneSettingsFor(prev, await settingsOf(prev.program_version_id || null, prev.program_id)).rubric;
    const rubricAfter = capstoneSettingsFor({ ...prev, ...row }, await settingsOf(vidFinal, programId)).rubric;
    if (rubricDefFingerprint(rubricBefore) !== rubricDefFingerprint(rubricAfter)) {
      const R = await import('./capstone-settings.ts');
      try { rubricLock = rubricLockCheck({ locked: (await R.cohortRubricLock(prev.id)).locked, before: rubricBefore, after: rubricAfter, reason: b.rubric_reason }); }
      catch (e) {
        if (versionCreated) await db.from('program_versions').delete().eq('id', versionCreated.id).then(() => {}, () => {});
        throw new Fail((e as Error).message, 409, 'rubric_locked');
      }
    }
  }
  row.updated_at = new Date().toISOString();
  // نسخة أُنشئت لهذا الحفظ ثم رُفض حفظ الدفعة نفسه: تُحذف فلا تبقى نسخة بلا سبب (لم تُثبَّت عليها دفعة بعد)
  const writeCohort = async (q: any, msg?: string) => {
    const res = await q;
    if (res.error && versionCreated) {
      await db.from('program_versions').delete().eq('id', versionCreated.id).then(() => {}, () => {});
      versionCreated = null;
    }
    return must(res, msg);
  };
  const saved: any = prev
    ? await writeCohort(db.from('cohorts').update(row).eq('id', prev.id).select(COHORT_COLS).single())
    : await writeCohort(db.from('cohorts').insert(row).select(COHORT_COLS).single(), 'تعذّر إنشاء الدفعة');
  if (rubricLock?.override) await audit('admin', a.email, 'rubric.lock-override', 'cohorts', saved.id, { rubric_fingerprint: rubricLock.before }, { rubric_fingerprint: rubricLock.after, reason: rubricLock.reason, program_id: saved.program_id });
  let teamAudit: { before: any[] | null; after: any[] } | null = null;
  let keptDeputy: string | null = null;
  if (team) {
    // فرق لا استبدال (المرحلة 1): الجديد يُدرج عضو اطلاع ولا يُمس القائم (أدواره وadded_by وcreated_at)، ثم حذف واحد لمن ليس في
    // القائمة عدا النائب: حذفه بتأكيد من «الفريق» وحده (teamRemove). قبل الترحيل لا دور، فالحذف كما كان
    const before = await teamSnapshot(saved.id);
    if (team.length) must(await db.from('cohort_experts').upsert(team.map((expert_id) => ({ cohort_id: saved.id, expert_id, added_by: a.email })), { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر حفظ فريق الخبراء');
    const drop = () => { let q: any = db.from('cohort_experts').delete().eq('cohort_id', saved.id); if (team!.length) q = q.not('expert_id', 'in', `(${team!.join(',')})`); return q; };
    const del: any = await drop().neq('team_role', 'deputy');
    if (del.error && missingColumn(del.error)) must(await drop(), 'تعذّر حفظ فريق الخبراء');
    else must(del, 'تعذّر حفظ فريق الخبراء');
    const dep = (before || []).find((x) => x.team_role === 'deputy');
    if (dep && !team.includes(dep.expert_id)) keptDeputy = dep.expert_id;
    teamAudit = { before, after: (await teamSnapshot(saved.id)) || [] };
  }
  if (inherited) {
    must(await db.from('cohort_experts').upsert({ cohort_id: saved.id, expert_id: inherited, added_by: a.email }, { onConflict: 'cohort_id,expert_id', ignoreDuplicates: true }), 'تعذّر الإضافة إلى الفريق');
    await audit('admin', a.email, 'cohort.org-default-advisor', 'cohorts', saved.id, null, { advisor_expert_id: inherited, organization_id: row.organization_id });
  }
  await audit('admin', a.email, prev ? 'cohort.save' : 'cohort.create', 'cohorts', saved.id, teamAudit ? { team: teamAudit.before } : null, team ? { ...row, team_expert_ids: team, team: teamAudit?.after || [] } : row);
  // إغلاق الدفعة يحذف حسابها التجريبي ويلغي روابط تجربته (القرار 10 في تصور الحساب التجريبي). الدفعة حُفظت مغلقة قبله:
  // تعذّر الحذف لا يرد الحفظ، ويُعلن في الرد وفي السجل، والحساب الباقي لا يُفتح لدفعة مغلقة ويُحذف بإعادة ضبطه
  let demo: { removed: number; links: number } | { failed: true } | null = null;
  if (prev && prev.status !== 'closed' && saved.status === 'closed') {
    demo = await removeCohortDemo(a.email, saved.id, 'cohort-close').catch(async (e) => {
      console.error('cohort close demo cleanup:', (e as Error)?.message);
      await audit('admin', a.email, 'demo.cohort-close-failed', 'cohorts', saved.id, null, { error: String((e as Error)?.message || '').slice(0, 200) }).catch(() => {});
      return { failed: true as const };
    });
  }
  // مستشار جديد للدفعة: كل وثيقة مقدَّمة صار لها مراجع يصله بريدها مرة (renotifyOrphans)، وتعذّره لا يرد الحفظ
  const renotified = row.advisor_expert_id && row.advisor_expert_id !== prev?.advisor_expert_id ? await renotify(saved.id, row.advisor_expert_id) : null;
  return { success: true, cohort: { ...saved, team_expert_ids: team ?? undefined }, ...(keptDeputy ? { kept_deputy: keptDeputy } : {}), ...(renotified?.sent ? { renotified } : {}), ...(fbInfo ? { info: fbInfo } : {}), ...(inherited ? { inherited_advisor: inherited } : {}), ...(demo && ('failed' in demo || demo.removed || demo.links) ? { demo_closed: demo } : {}),
    ...(versionCreated ? { version_created: { id: versionCreated.id, number: versionCreated.number, label: versionCreated.label } } : {}) };
}

// ترقية دفعة إلى نسخة من برنامجها (أحدثها ما لم تُسمَّ version_id)، مع ما سيتغير على مشاركيها. بلا confirm معاينة:
// الفرق في المتطلبات والمراحل، وكم عضوًا له تقدم فيما يختفي، وما يُسقط من إعداد الدفعة، وما يمنع الترقية.
// بالتأكيد يمر الحارس نفسه الذي في cohortSave (الإخفاء الكاسر في النسخة الهدف)، ويُعاد ضبط التنفيذ والجدول ووضع
// المراحل على الهدف. التقدم لا يُحذف: ما أنجزه العضو من متطلب اختفى يبقى محفوظًا ويعود إن عاد المتطلب
export async function cohortUpgrade(a: Admin, b: Body) {
  const c = must(await db.from('cohorts').select('*').eq('id', String(b.id || '')).maybeSingle());
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  let toId: string | null;
  if (b.version_id != null && b.version_id !== '') {
    if (!isUuid(b.version_id)) throw new Fail('نسخة غير صالحة');
    toId = String(b.version_id);
  } else toId = (await latestVersion(c.program_id))?.id || null;
  if (!toId) throw new Fail('لا توجد نسخة محفوظة لهذا البرنامج');
  const to = must(await db.from('program_versions').select('id, number, label, data').eq('id', toId).eq('program_id', c.program_id).maybeSingle());
  if (!to) throw new Fail('النسخة لا تخص برنامج الدفعة');
  if (to.id === c.program_version_id) return { success: true, unchanged: true };
  const { out, plan, affected, rubricLocked, rubricBefore, rubricAfter } = await upgradeView(c, to);
  if (b.confirm !== true) return { ...out, preview: true };
  if (plan.blocked) throw new Fail(plan.blocked, 400, 'upgrade_blocked');
  // التلقائي يعيد فحص ما يبقيها على نسختها لحظة الكتابة: تثبيت أو تعديل وقع بعد معاينة النشر لا يُتجاوز
  const hold = b.auto === true ? publishHold(out) : '';
  if (hold) throw new Fail(hold, 409, rubricLocked ? 'rubric_locked' : out.rules_locked ? 'rules_locked' : 'held');
  let lock: any = null;
  if (rubricLocked) {
    try { lock = rubricLockCheck({ locked: true, before: rubricBefore, after: rubricAfter, reason: b.rubric_reason }); }
    catch (e) { throw new Fail((e as Error).message, 409, 'rubric_locked'); }
  }
  // قواعد التقييم تتغير على دفعة بدأت: قرار المدير العام بسبب مكتوب، ولا تنتقل وحدها
  let rulesWhy: string | null = null;
  if (out.rules_locked) rulesWhy = rulesLock(a, b.rules_reason, c.name);
  const fromN = c.program_version_id ? (await db.from('program_versions').select('number').eq('id', c.program_version_id).maybeSingle()).data?.number ?? null : null;
  must(await db.from('cohorts').update({ program_version_id: to.id, ...plan.patch, updated_at: new Date().toISOString() }).eq('id', c.id));
  await audit('admin', a.email, 'cohort.upgrade', 'cohorts', c.id, null, { from: fromN, to: to.number, affected, dropped: plan.dropped, ...(rulesWhy ? { rules_reason: rulesWhy, rules: out.diff.rules } : {}), ...(b.auto === true ? { auto: true } : {}) });
  if (lock?.override) await audit('admin', a.email, 'rubric.lock-override', 'cohorts', c.id, { rubric_fingerprint: lock.before }, { rubric_fingerprint: lock.after, reason: lock.reason, upgrade_to: to.number });
  return out;
}
/** مواعيد معالم الدفعة كما تحسبها نسخة، توقيعًا يُقارن */
const dueSig = (c: any, data: any) => JSON.stringify(milestoneStatuses(pinnedMilestones([], data) as any, { stages: data?.stages || [], cohort: c })
  .map((m: any) => [m.id, m.planned_due]).sort((x: any, y: any) => String(x[0]).localeCompare(String(y[0]))));
/** ما تفعله الترقية إلى نسخة (محفوظة أو ستُحفظ) بدفعة: قراءة وحدها. تقرؤه الترقية ومعاينة النشر */
async function upgradeView(c: any, to: { id: string | null; number: number; label: string; data: any }): Promise<any> {
  let from;
  if (c.program_version_id) from = (await db.from('program_versions').select('data').eq('id', c.program_version_id).single()).data?.data;
  else from = await snapshotData(c.program_id, await liveRows(c.program_id));
  // نسخة أقدم من ترحيل المعالم لا تحملها، فأعضاؤها على ما في البرنامج الحي: يُقارن به
  // والهدف كذلك: ترقية إلى نسخة لا تحملها تعني قراءة البرنامج الحي، فلا يفلت تغيير القواعد من المقارنة والقفل
  const full = (x: any) => Array.isArray(x?.milestones) && !!x?.final_eval;
  const live = full(from) && full(to.data) ? null : await withRules(c.program_id, {});
  if (!full(from)) from = { ...live, ...from };
  const target = full(to.data) ? to.data : { ...live, ...to.data };
  const plan = upgradePlan({ cohort: c, from, to: to.data });
  plan.diff = versionDiff(from, target);
  // مرحلة موقوفة لهذه الدفعة تصير محمية في النسخة الهدف (بند يحسمه النظام أو بوابة): الإيقاف يُسقط بندها من رحلة كل عضو،
  // فلا تُرقّى قبل أن يعيدها المدير من تبويب «الرحلة» بأثرها (الإعفاء أو الإعادة، القرار 12)
  const offBlocked = planUpgradeBlock({ stages: to.data?.stages || [], requirements: to.data?.requirements || [], schedule: plan.patch.schedule });
  if (offBlocked && !plan.blocked) plan.blocked = offBlocked;
  const affected = await progressOn(c, removedRequirementIds(from, to.data));
  // قفل المعيار بعد أول تقييم (الخيار أ): الدفعة المثبتة تقرأ معيارها من لقطة نسختها، فالترقية تغيّره. إن تغيّر المعيار النافذ
  // (بتخصيص الدفعة فوقه) والدفعة مقفلة: المعاينة تعلن ذلك، والتأكيد يلزمه سبب مكتوب ويُسجَّل التجاوز ببصمتيه
  const fromSettings = c.program_version_id ? from?.capstone_settings || null : ((await db.from('programs').select('capstone_settings').eq('id', c.program_id).maybeSingle()).data as any)?.capstone_settings || null;
  const R = await import('./capstone-settings.ts');
  const before = capstoneSettingsFor(c, fromSettings), after = capstoneSettingsFor(c, to.data?.capstone_settings || null);
  const rubricBefore = before.rubric, rubricAfter = after.rubric;
  // حد وثيقة المبادرة حد اجتياز كغيره، ويسكن إعداد الوثيقة: يُعرض ويُقفل مع قواعد التقييم
  if (before.doc_threshold !== after.doc_threshold) (plan.diff as any).rules = [...((plan.diff as any).rules || []), `حد وثيقة المبادرة من ${before.doc_threshold} إلى ${after.doc_threshold}`];
  const rubricMoves = rubricDefFingerprint(rubricBefore) !== rubricDefFingerprint(rubricAfter);
  const rubricLocked = rubricMoves && (await R.cohortRubricLock(c.id)).locked;
  const begun = startedCohort(c);
  // الموعد يتحرك أيضًا بمدة مرحلة أو إيقافها وإن لم يُمس المعلم: يُقارن الموعد المحسوب نفسه بالخطتين
  const marksMove = begun && ((plan.diff as any).milestones?.moves || dueSig(c, from) !== dueSig(plan.patch.schedule !== undefined ? { ...c, schedule: plan.patch.schedule } : c, target));
  const out = { success: true, to: { id: to.id, number: to.number, label: to.label }, diff: plan.diff, dropped: plan.dropped, affected, blocked: plan.blocked || null, ...(c.version_locked === true ? { version_locked: true } : {}),
    ...(begun && sprintsMove(from, to.data) ? { sprints_move: true } : {}), ...(marksMove ? { marks_move: true } : {}), ...(begun && (plan.diff as any).rules?.length ? { rules_locked: true } : {}), ...(rubricLocked ? { rubric_locked: true } : {}) };
  return { out, plan, affected, rubricLocked, rubricBefore, rubricAfter };
}

// ── المسار الموجّه: ورشة في مرحلة بلا نشاط حضور (قرار المالك 2026-11-21، تصور تشغيل الدفعة القسم 4.3 البند 6) ──
// الجلسة دليل لنشاط دائمًا، فلا جلسة حرة: يُضاف إلى برنامج الدفعة نشاط «ورش إضافية» في المرحلة (config.each، optional.js)،
// وتُحفظ نسخة به وتُثبَّت الدفعة عليها. النشاط خامد حتى تُضاف له ورشة إلزامية، فلا يغيّر عدًّا في هذه الدفعة ولا في دفعة
// أخرى تُرقّى إلى النسخة لاحقًا. «البرنامج قالب» محفوظ: التغيير يمر بنسخة، ولا تُحفظ النسخة إن كان في مسودة البرنامج
// تعديل آخر لم يُحفظ (فلا يُنشر تعديل لم يُرِده المدير)، ولا إن كانت الدفعة على نسخة أقدم (فلا تُرقّى بغير معاينتها).
// طلب معاد بعد انقطاع يجد النشاط في المسودة فيكمل من حيث وقف ولا ينشئ ثانيًا.
export const EXTRA_WORKSHOPS_TITLE = 'ورش إضافية';
const NO_GUIDED_STAGES = ['profile', 'assessment'];
/** نشاط الورش الإضافية لمرحلة في رحلة الدفعة. create=false قراءة وحدها: req فارغ إن لم يكن في نسختها بعد */
export async function extraWorkshopReq(a: Admin, cohortId: string, stageKey: string, { create = false, rubricReason = undefined as unknown } = {}): Promise<{ req: any | null; created?: any }> {
  const c = isUuid(cohortId) ? must(await db.from('cohorts').select('*').eq('id', cohortId).maybeSingle()) as any : null;
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const version = c.program_version_id ? must(await db.from('program_versions').select('id, number, label, data').eq('id', c.program_version_id).maybeSingle()) as any : null;
  if (!version) throw new Fail('الدفعة بلا نسخة مثبتة من برنامجها. اربطها بنسخة من ملفها أولًا', 409, 'cohort_unpinned');
  const active = (rows: any[]) => (rows || []).filter((r: any) => r.active !== false);
  const stage = active(version.data?.stages).find((s: any) => s.key === stageKey);
  if (!stage) throw new Fail('المرحلة ليست في رحلة هذه الدفعة', 404, 'stage_missing');
  if (NO_GUIDED_STAGES.includes(stageKey)) throw new Fail('مرحلتا الملف والقياس تكملهما شاشتاهما، فلا تُضاف إليهما ورشة. أضفها في مرحلة بعدهما', 400, 'stage_gate');
  const inStage = active(version.data?.requirements).filter((r: any) => r.stage_key === stageKey && r.kind === 'workshop');
  const pinned = inStage.find(eachWorkshop);
  if (pinned) return { req: pinned };
  if (inStage.length) throw new Fail('في هذه المرحلة نشاط حضور. أضف الورشة إليه من بطاقة المرحلة', 400, 'stage_has_attendance');
  if (!create) return { req: null };
  const latest = await latestVersion(c.program_id);
  if (latest && latest.id !== version.id) throw new Fail('الدفعة على نسخة أقدم من برنامجها. راجع أثر الترقية ورقِّها من ملفها، ثم أضف الورشة', 409, 'cohort_behind');
  const live = await liveRows(c.program_id);
  let req = active(live.requirements).find((r: any) => r.stage_key === stageKey && eachWorkshop(r)) || null;
  // مسودة البرنامج تطابق نسخة الدفعة، إلا نشاط الورش الإضافية نفسه إن بقي من طلب انقطع قبل حفظ نسخته
  // المراحل والبنود وحدها: معالم المسودة وقواعد تقييمها لا تمنع الورشة ولا تُنشر معها، فالنسخة الجديدة تأخذهما من نسخة الدفعة (over)
  const d = programDiff(version.data, programSnapshot(live.stages, live.requirements));
  const extra = d.added.filter((x: any) => x.code !== req?.code);
  if (diffTouched({ ...d, added: extra })) {
    throw new Fail('في رحلة البرنامج تعديلات لم تُحفظ نسخةً بعد. احفظها نسخة ورقِّ الدفعة إليها (أو تراجع عنها) من «البرامج»، ثم أضف الورشة', 409, 'program_draft');
  }
  // قفل المعيار: النسخة الجديدة تحمل إعداد الوثيقة الحي، فإن غيّر معيار الدفعة النافذ وهي مقفلة لزم سبب مكتوب ويُسجَّل التجاوز،
  // كالترقية (cohortUpgrade) تمامًا. programDiff لا يقارن إعداد الوثيقة، فيُقارن هنا
  const liveSettings = ((await db.from('programs').select('capstone_settings').eq('id', c.program_id).maybeSingle()).data as any)?.capstone_settings || null;
  const rubricBefore = capstoneSettingsFor(c, version.data?.capstone_settings || null).rubric;
  const rubricAfter = capstoneSettingsFor(c, liveSettings).rubric;
  let lock: any = null;
  if (rubricDefFingerprint(rubricBefore) !== rubricDefFingerprint(rubricAfter)) {
    const R = await import('./capstone-settings.ts');
    try { lock = rubricLockCheck({ locked: (await R.cohortRubricLock(c.id)).locked, before: rubricBefore, after: rubricAfter, reason: rubricReason }); }
    catch (e) { throw new Fail((e as Error).message, 409, 'rubric_locked'); }
  }
  if (!req) {
    const codes = new Set(live.requirements.map((r: any) => r.code));
    let n = 1;
    while (codes.has(`W-EXTRA-${n}`)) n += 1;
    const sort = Math.max(0, ...live.requirements.filter((r: any) => r.stage_key === stageKey).map((r: any) => Number(r.sort) || 0)) + 1;
    req = must(await db.from('stage_requirements').insert({
      program_id: c.program_id, stage_key: stageKey, code: `W-EXTRA-${n}`, title_ar: EXTRA_WORKSHOPS_TITLE, kind: 'workshop', required: true, needs_review: false, active: true, sort,
      help_ar: 'ورش يضيفها فريق البرنامج عند الحاجة. الإلزامية منها مطلوبة لإكمال المرحلة، والاختيارية لا تُحسب في تقدمك.',
      config: cleanConfig('workshop', { each: true, sessions_required: 1, verify: 'qr' }, {}),
    }).select('*').single(), 'تعذّرت إضافة نشاط الورش') as any;
    await audit('admin', a.email, 'requirement.create', 'stage_requirements', req.id, null, { code: req.code, stage_key: stageKey, auto: 'workshop.extra', cohort_id: c.id });
  }
  const after = await liveRows(c.program_id);
  const block = await versionBlock(after);
  if (block) throw new Fail(block.msg, 400, block.code);
  const over: Record<string, any> = {};
  for (const k of ['milestones', 'milestone_stages', 'final_eval']) if (version.data?.[k] !== undefined) over[k] = version.data[k];
  over.capstone_settings = capstoneSettingsDiff({ ...(liveSettings || {}), doc_threshold: capstoneConfig(version.data?.capstone_settings || null).doc_threshold });
  const v = await snapshotVersion(a, c.program_id, `${EXTRA_WORKSHOPS_TITLE} في «${stage.title_ar || stageKey}»`, { over });
  await audit('admin', a.email, 'program.version', 'program_versions', v.id, null, { number: v.number, label: v.label, auto: 'workshop.extra' });
  // النسخة الجديدة = نسخة الدفعة ومعها النشاط الخامد وحده، فالتثبيت لا يغيّر على أعضائها شيئًا ولا يُسقط من إعدادها شيئًا
  must(await db.from('cohorts').update({ program_version_id: v.id, updated_at: new Date().toISOString() }).eq('id', c.id));
  await audit('admin', a.email, 'cohort.upgrade', 'cohorts', c.id, null, { from: version.number, to: v.number, affected: 0, auto: 'workshop.extra' });
  if (lock?.override) await audit('admin', a.email, 'rubric.lock-override', 'cohorts', c.id, { rubric_fingerprint: lock.before }, { rubric_fingerprint: lock.after, reason: lock.reason, upgrade_to: v.number, auto: 'workshop.extra' });
  return { req, created: { id: v.id, number: v.number, label: v.label } };
}

// كم عضوًا في الدفعة له تقدم في متطلبات تختفي من رحلته: صفوف التقدم في هذه المتطلبات وحدها، ثم العضوية بقاعدة
// pickCohort نفسها التي تحدد دفعة كل مشارك، فلا يُعد من له تقدم فيها وهو في دفعة أخرى على البرنامج نفسه
async function progressOn(c: any, requirementIds: string[]) {
  if (!requirementIds.length) return 0;
  const rows = await allFor(requirementIds, () => db.from('participant_requirements').select('participant_id, requirement_id').order('participant_id').order('requirement_id'), 'requirement_id');
  const ids = [...new Set(rows.map((r: any) => r.participant_id))] as string[];
  if (!ids.length) return 0;
  const [cohorts, people, enrollments] = await Promise.all([
    all((f, t) => db.from('cohorts').select(COHORT_COLS).order('id').range(f, t)),
    allFor(ids, () => listed(db.from('participants').select('id, organization_id')).order('id'), 'id'),
    allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id')),
  ]);
  const byP = new Map<string, any[]>();
  for (const e of enrollments) { if (!byP.has(e.participant_id)) byP.set(e.participant_id, []); byP.get(e.participant_id)!.push(e); }
  return people.filter((p: any) => pickCohort({ enrollments: byP.get(p.id) || [], cohorts, organizationId: p.organization_id || null }).cohort?.id === c.id).length;
}

// تسجيل مشاركين في دفعة. تسجيلاتهم السابقة تُعلَّم منسحبة. التقدم يبقى داخل البرنامج نفسه (معرفات متطلباته ثابتة)،
// ويضيع بالنقل إلى دفعة على برنامج آخر، فذلك لا يمر إلا بتأكيد صريح (enrollImpact وconfirm_move).
// ومن أنهى برنامجه السابق وله مبادرة لا يُنقل بلا اختيار لها (initiative: new أو keep، initiative-archive.ts)، ولا يُعد فاقدًا لرحلته.
// والنقل اليدوي يتجاوز سعة دفعة الأفراد (capacity) عمدًا: السعة تحكم الإلحاق الآلي وحده (place_participant)، وتنبّه واجهة النقل حين تمتلئ.
// والدفعة التي لها جهة: من يدخلها تصير جهته جهتها (تصور ربط الدفعة بالجهة، قرار المالك 2026-12-24)، بتأكيد confirm_org يسمي
// الأثر، ولا يتجاوز النقل مقاعد عقدها: تُزاد المقاعد أولًا. ومن أراد جمع جهات مختلفة ينشئ دفعة بلا جهة.
export async function cohortEnroll(a: Admin, b: Body) {
  const c = must(await db.from('cohorts').select('id, name, program_id, organization_id').eq('id', String(b.cohort_id || '')).maybeSingle()) as any;
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const ids = [...new Set((Array.isArray(b.participant_ids) ? b.participant_ids : []).filter(isUuid))].slice(0, 500) as string[];
  if (!ids.length) throw new Fail('اختر مشاركًا واحدًا على الأقل');
  await refuseDemo(ids);
  const org = c.organization_id ? await orgForMove(c.organization_id) : null;
  // counting-exempt: جهات معرّفات اختارها المدير من قائمته (listFilter) لحارس النقل، لا عدّ
  const people = await allFor(ids, () => db.from('participants').select('id, organization_id').order('id'), 'id') as any[];
  const orgBefore = new Map<string, string | null>(people.map((p) => [String(p.id), p.organization_id ?? null]));
  const joining = org ? people.filter((p) => (p.organization_id ?? null) !== org.id).map((p) => String(p.id)) : [];
  if (org && joining.length) refuseInactive(org);
  const seats = org ? await refuseNoSeats(org, ids, new Set(ids)) : null;
  const { finished, graduates } = await finishedMovers(ids, c);
  const choose = needsInitiativeChoice(finished, b.initiative);
  const askOrg = joining.length > 0 && b.confirm_org !== true;
  // حارس النقل كما في حفظ الدفعة (P1): من له تقدم وتنقله الإلحاقة إلى دفعة على برنامج آخر يفقد رحلته، فلا يُنقل بصمت
  if (b.confirm_move !== true || choose || askOrg) {
    const [cohorts, enrollments, progress, finals] = await Promise.all([
      all((f, t) => db.from('cohorts').select(COHORT_COLS).order('id').range(f, t)),
      allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('id')),
      allFor(ids, () => db.from('participant_requirements').select('participant_id').order('participant_id').order('requirement_id')),
      // من أتم برنامج هذه الدفعة نفسه وليس فيها: يُنبَّه إليه قبل النقل (repeat في moveConfirmText)
      allFor(ids, () => db.from('final_evaluations').select('participant_id, decision').eq('status', 'approved').eq('program_id', c.program_id).order('participant_id')),
    ]);
    const here = new Set(enrollments.filter((e: any) => e.cohort_id === c.id && e.status !== 'withdrawn').map((e: any) => e.participant_id));
    const repeat = new Set(finals.filter((f: any) => f.decision !== 'extend' && !here.has(f.participant_id)).map((f: any) => f.participant_id)).size;
    const impact = enrollImpact({ participants: people.filter((p: any) => !finished.has(p.id)), enrollments, progress, cohorts }, cohorts.find((x: any) => x.id === c.id) || c);
    if (impact.moved || repeat || choose || askOrg) {
      const extra = { affected: impact.moved, from: impact.from, to: impact.to, ...(repeat ? { repeat } : {}), ...(choose ? { finished: finished.size } : {}), ...(askOrg ? { org: await orgMoveFacts(org!, c.name, joining, orgBefore, ids.length, seats) } : {}) };
      const text = [askOrg ? orgMoveQuestion(extra.org) : '', impact.moved || repeat ? moveConfirmText(extra, { enroll: true }) : '', choose ? `${INITIATIVE_MOVE_AR.finished(finished.size)} ${INITIATIVE_MOVE_AR.choose}` : 'أكّد النقل إن كان مقصودًا.'];
      throw new Fail(text.filter(Boolean).join(' '), 409, askOrg ? 'confirm_org' : 'confirm_move', extra);
    }
  }
  const initiatives = moveArchiver(a.email, finished, b.initiative, graduates);
  // من ينتقل فعلًا (إلحاق قائم في دفعة غير الهدف): تمديد مواعيد مراحله مُنح لنافذة دفعته السابقة، فيُلغى بعد النقل
  const movedFrom = await movingFrom(ids, c.id);
  const movedIds = new Set(movedFrom.keys());
  // من هو من الجهة سلفًا وبقي عليه إعفاء جهة سابقة أو طلبها من نقل لم يكتمل: يُسوّى مع هذا النقل
  const members = org ? ids.filter((id) => !joining.includes(id)) : [];
  const { stale, missing } = org ? await unsettled(members, org.id) : { stale: [] as string[], missing: new Map<string, string | null>() };
  // النقل الذري (تصور المرحلة 4، م4، ترحيل 20261129240000): لكل مشارك في معاملة واحدة جهته وسحب إلحاقاته وإلحاقه بالهدف وحذف
  // مجموعاته وأدواره في غيره وسطر cohort_placements. قبل الترحيل (لا دالة) تمضي الخطوات المتتابعة أدناه كما كانت
  const done: string[] = [];
  const decided = new Set<string>();
  let sequential = false, full = false;
  let broke: unknown = null;
  // على دفعات من عشرين: جهاتهم تُقرأ من جديد قبلها (نقل آخر قد يغيّر جهة أحدهم بعد السؤال)، والقرار يُسجَّل بعدها مباشرة، فالانقطاع
  // بعدها لا يترك من انتقل بلا قرار
  for (let i = 0; i < ids.length && !broke && !full && !sequential; i += 20) {
    const part = ids.slice(i, i + 20);
    const moved: string[] = [];
    try {
      // counting-exempt: جهات معرّفات النقل نفسه قبل كتابتها
      const now = org ? new Map((must(await db.from('participants').select('id, organization_id').in('id', part)) ?? []).map((p: any) => [p.id, p.organization_id ?? null])) : null;
      for (const pid of part) {
        if (now && now.get(pid) !== orgBefore.get(pid)) throw new Fail('تغيّرت جهة أحد المحددين للتو. حدّث الصفحة ثم أعد النقل.', 409, 'org_changed');
        // نقل آخر سبق إلى آخر مقعد بعد الفحص أعلاه: يتوقف هنا
        if (org && org.seats != null && !(await hasRoomNow(c.id, pid))) { full = true; break; }
        const joins = joining.includes(pid);
        const r = await db.rpc('transfer_participant', { p_participant: pid, p_actor: a.email, p_org: joins ? org!.id : null, p_set_org: joins, p_cohort: c.id });
        if (r.error) {
          if (!done.length && ['PGRST202', '42883'].includes(String((r.error as any).code))) { sequential = true; break; }
          throw r.error;
        }
        done.push(pid);
        if (joins) moved.push(pid);
        await initiatives.moved(pid);
      }
    } catch (e) { broke = e; }
    if (moved.length) {
      try { await recordOrgDecisions(a.email, moved, orgBefore, org!.id); for (const id of moved) decided.add(id); } catch (e) { broke ??= e; }
    }
  }
  if (sequential) {
    await enrollSequential(a, c, ids, joining);
    done.push(...ids);
    for (const pid of ids) await initiatives.moved(pid);
  }
  if (!done.length) {
    if (broke) throw broke;
    throw new Fail(`امتلأت مقاعد عقد «${org?.name || ''}» للتو، فلم يُنقل أحد. زد المقاعد من ملف الجهة ثم أعد النقل.`, 409, 'seats_full');
  }
  // من انتقل تُسوّى رعايته وأثر نقله ولو توقف الباقون، فلا يبقى أحد بين جهتين
  const joined = done.filter((id) => joining.includes(id));
  const again = done.filter((id) => missing.has(id));
  const s = joined.length || stale.length || again.length ? await settleOrgChange(a.email, [...joined, ...again], new Map([...orgBefore, ...missing]), org!.id, { stale: stale.filter((id) => done.includes(id)), decided })
    // التسوية تُعاد مع إعادة النقل (unsettled)، وأثر الانتقال لا يُعاد: من انتقل لا يُعد منتقلًا ثانية، فيُنفَّذ الآن
    .catch(async (e) => { await afterCohortMove(a, done.filter((id) => movedIds.has(id)), c.id, movedFrom); throw e; }) : null;
  await audit('admin', a.email, 'cohort.enroll', 'cohorts', c.id, null, { participants: done.length, ...(s ? { organization_id: org!.id, joined_org: joined.length, revoked_sponsor: s.revoked, pinned: pinned(s.pins), closed_requests: s.closed } : {}) });
  await afterCohortMove(a, done.filter((id) => movedIds.has(id)), c.id, movedFrom);
  if (broke || full) {
    if (broke) console.error('cohort enroll stopped:', broke);
    // تعذّر القرار أول مرة ثم سُجّل في التسوية: انتقلوا كلهم، فلا باقين يُعاد نقلهم
    if (done.length < ids.length) throw partialMove(done.length, ids.length, full);
  }
  return { success: true, enrolled: done.length, ...(joined.length ? { joined_org: joined.length, organization: org!.name, held: heldPins(s!.pins) } : {}), ...initiatives.result() };
}
// قبل دالة النقل الذري: الخطوات نفسها متتابعة
async function enrollSequential(a: Admin, c: any, ids: string[], joining: string[]) {
  const now = new Date().toISOString();
  if (joining.length) must(await db.from('participants').update({ organization_id: c.organization_id, org_via: 'admin', updated_at: now }).in('id', joining));
  must(await db.from('enrollments').update({ status: 'withdrawn', updated_at: now }).in('participant_id', ids).neq('cohort_id', c.id).neq('status', 'withdrawn'));
  // demo-member-exempt: cohortEnroll وحدها تستدعيها، بعد refuseDemo لهؤلاء أنفسهم
  must(await db.from('enrollments').upsert(ids.map((participant_id) => ({ participant_id, cohort_id: c.id, status: 'active', updated_at: now })), { onConflict: 'participant_id,cohort_id' }));
  // الوصول يتبع العلاقة الحالية (تصور المرحلة 1، البند 1): عضوية مجموعة المنقول ودوره في دفعاته الأخرى تُحذف، فلا يبقى
  // خبير مجموعته القديمة يراه. مراجعات السابق وملاحظاته تبقى في سجلاتها (model_submissions وaudit_log)
  must(await db.from('cohort_group_members').delete().in('participant_id', ids).neq('cohort_id', c.id));
  must(await db.from('cohort_roles').delete().in('participant_id', ids).neq('cohort_id', c.id));
  // سجل الإلحاق بمصدره (cohort_placements، ترحيل 20261128160000): النقل اليدوي «الإدارة». قبل الترحيل لا جدول فلا سطر
  const placed = await db.from('cohort_placements').insert(ids.map((participant_id) => ({ participant_id, cohort_id: c.id, wanted_cohort_id: c.id, organization_id: c.organization_id || null, source: 'manual', outcome: 'placed', actor: a.email })));
  if (placed.error && !missingTable(placed.error)) must(placed);
}

// حقائق نقل من ليس من جهة الدفعة، للسؤال: من أي جهة كل منهم وعددهم، والمقاعد، وما يُسحب ويُغلق. قراءة وحدها
async function orgMoveFacts(org: MoveOrg, cohort: string, joining: string[], before: Map<string, string | null>, total: number, seats: { need: number; room: number } | null) {
  const by = new Map<string, number>();
  for (const id of joining) { const o = before.get(id); if (o) by.set(o, (by.get(o) || 0) + 1); }
  const [names, ties] = await Promise.all([allFor([...by.keys()], () => db.from('organizations').select('id, name').order('id'), 'id'), formerTies(joining, org.id)]);
  return {
    id: org.id, name: org.name, cohort, joining: joining.length, total, none: joining.filter((id) => !before.get(id)).length,
    from: [...by].map(([id, n]) => ({ id, name: names.find((x: any) => x.id === id)?.name || 'جهة سابقة', n })),
    ...(seats ? { need: seats.need, room: seats.room } : {}),
    sponsored: ties.sponsored.size, requests: ties.requests, term: contractTerm(org),
  };
}

// من بين ids من له إلحاق قائم في دفعة غير الهدف (ينتقل فعلًا). تعذّر القراءة يعيد الجميع، فلا يبقى تمديد قديم بصمت
async function movingFrom(ids: string[], cohortId: string): Promise<Map<string, string | null>> {
  try {
    const rows = await allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status').order('id'));
    const moving = new Map<string, string | null>(rows.filter((e: any) => e.cohort_id !== cohortId && e.status !== 'withdrawn').map((e: any) => [e.participant_id, e.cohort_id]));
    return new Map(ids.filter((id) => moving.has(id)).map((id) => [id, moving.get(id) ?? null]));
  } catch { return new Map(ids.map((id) => [id, null])); }
}

// قرار المالك (2026-12-17): نقل المشارك إلى دفعة أخرى يُلغي تمديد مواعيد مراحله في برنامج الدفعة الهدف (participant_due_extensions)،
// فالتمديد مُنح لنافذة دفعته السابقة لا لنافذة الجديدة. سطر سجل على المشارك بما أُلغي. غياب الجدول (قبل الترحيل) لا شيء يُلغى،
// وتعذّر الإلغاء لا يُرجع النقل الذي تم (يُسجَّل في السجل التقني)
export async function clearStageExtensions(a: Admin, ids: string[], c: any) {
  if (!ids.length || !c?.program_id) return;
  const { DUE_EXT_TABLE } = await import('./due-extensions.js');
  try {
    const cur = await db.from(DUE_EXT_TABLE).select('participant_id, stage_key, due_until').in('participant_id', ids).eq('program_id', c.program_id).eq('requirement_code', '');
    if (cur.error) { if (!missingTable(cur.error)) console.error('due extensions read on move:', cur.error.message); return; }
    const rows = (cur.data || []) as any[];
    if (!rows.length) return;
    const del = await db.from(DUE_EXT_TABLE).delete().in('participant_id', [...new Set(rows.map((r) => r.participant_id))]).eq('program_id', c.program_id).eq('requirement_code', '');
    if (del.error) { console.error('due extensions clear on move:', del.error.message); return; }
    for (const pid of new Set(rows.map((r) => r.participant_id))) {
      const mine = rows.filter((r) => r.participant_id === pid).map((r) => ({ stage_key: r.stage_key, due_date: r.due_until }));
      await audit('admin', a.email, 'due.clear', 'participants', pid, { kind: 'stage', extensions: mine }, { reason: 'cohort.move', cohort_id: c.id });
    }
  } catch (e) { console.error('due extensions clear on move:', (e as Error)?.message || e); }
}

// ── المعالم ──
export async function milestones(b: Body) {
  const pid = isUuid(b.program_id) ? String(b.program_id) : await defaultProgramId();
  const { data } = await db.from('program_milestones').select('*').eq('program_id', pid).order('sort');
  // cohort_id: معالم الدفعة كما يراها أعضاؤها (من نسختها)، لا مسودة البرنامج
  const c = isUuid(b.cohort_id) ? must(await db.from('cohorts').select('program_id, program_version_id').eq('id', b.cohort_id).maybeSingle()) as any : null;
  const v = c?.program_id === pid && c.program_version_id ? must(await db.from('program_versions').select('data').eq('id', c.program_version_id).maybeSingle()) as any : null;
  return { success: true, program_id: pid, milestones: v ? pinnedMilestones(data || [], v.data) : data || [] };
}

export async function milestoneSave(a: Admin, b: Body) {
  const pid = isUuid(b.program_id) ? String(b.program_id) : await defaultProgramId();
  const { stages } = await liveRows(pid);
  let row: any;
  try { row = cleanMilestone(b.row || {}, stages.map((s: any) => s.key)); }
  catch (err) { throw new Fail((err as Error).message); }
  row.updated_at = new Date().toISOString();
  let saved;
  if (isUuid(b.row?.id)) {
    saved = must(await db.from('program_milestones').update(row).eq('id', b.row.id).eq('program_id', pid).select('*').single(), 'المَعلم غير موجود');
  } else {
    const { data: last } = await db.from('program_milestones').select('sort').eq('program_id', pid).order('sort', { ascending: false }).limit(1);
    saved = must(await db.from('program_milestones').insert({ ...row, program_id: pid, sort: (last?.[0]?.sort || 0) + 1 }).select('*').single());
  }
  await audit('admin', a.email, 'milestone.save', 'program_milestones', saved.id, null, row);
  return { success: true, row: saved };
}

// حذف معلم له سجلات مشاركين يمحوها؛ يُعطَّل بدلًا من ذلك
export async function milestoneDelete(a: Admin, b: Body) {
  const id = String(b.id || '');
  const { count } = await db.from('participant_milestones').select('milestone_id', { count: 'exact', head: true }).eq('milestone_id', id);
  // ومعلم في نسخة محفوظة يعمل به أعضاؤها: حذف صفه يمنع تسجيل إنجازه، فيُعطَّل في المسودة وحدها
  const own = count ? null : must(await db.from('program_milestones').select('program_id').eq('id', id).maybeSingle()) as any;
  const pinned = own && ((must(await db.from('program_versions').select('data').eq('program_id', own.program_id)) || []) as any[])
    .some((v) => (v.data?.milestones || []).some((m: any) => m.id === id) || (v.data?.milestone_stages && id in v.data.milestone_stages));
  if (count || pinned) {
    must(await db.from('program_milestones').update({ active: false, updated_at: new Date().toISOString() }).eq('id', id));
    await audit('admin', a.email, 'milestone.disable', 'program_milestones', id);
    return { success: true, disabled: true };
  }
  must(await db.from('program_milestones').delete().eq('id', id));
  await audit('admin', a.email, 'milestone.delete', 'program_milestones', id);
  return { success: true };
}

// لمشارك بعينه: اعتماد إنجاز المعلم أو إلغاؤه، أو تمديد موعده له وحده
export async function participantMilestone(a: Actor, b: Body) {
  const pid = String(b.participant_id || ''), mid = String(b.milestone_id || '');
  if (!isUuid(pid) || !isUuid(mid)) throw new Fail('بيانات ناقصة');
  await refuseOwn(a.email, pid);
  const prev = (await db.from('participant_milestones').select('*').eq('participant_id', pid).eq('milestone_id', mid).maybeSingle()).data;
  const rec: Body = { participant_id: pid, milestone_id: mid, by_email: a.email, updated_at: new Date().toISOString(), note: b.note ? String(b.note).slice(0, 1000) : prev?.note || null };
  const reason = (k: string) => String(b[k] || '').trim().slice(0, 1000);
  const wasDone = !!prev?.done_at;
  let override: string | null = null, blocked: string | null = null, needsRevision = false;
  // إلغاء الاعتماد (C3b): بمبرر مكتوب يُسجَّل في التدقيق
  if ('done' in b && !b.done && wasDone) {
    if (reason('reason').length < OVERRIDE_MIN) throw new Fail('اكتب سبب إلغاء الاعتماد (عشرة أحرف على الأقل)', 400, 'reason_required');
  }
  if ('done' in b && b.done && !wasDone) {
    // C3: لا اعتماد لمعلم لم يُفتح أو بلا تسليم في مرحلته، إلا بمبرر استثناء يُسجَّل في التدقيق.
    // استيراد متأخر لأن participant.ts يستورد هذا الملف
    const { journeyFor } = await import('./participant.ts');
    const p = (await db.from('participants').select('*').eq('id', pid).maybeSingle()).data;
    if (!p) throw new Fail('المشارك غير موجود', 404);
    const j: any = await journeyFor(p, { lite: true });
    const m = (j.milestones || []).find((x: any) => x.id === mid);
    if (!m) throw new Fail('المَعلم لا يسري على هذا المشارك', 404);
    blocked = approvalBlock(m, m.stage_key ? (j.journey || []).find((s: any) => s.key === m.stage_key) : null);
    if (blocked) {
      override = reason('override_reason');
      if (override.length < OVERRIDE_MIN) throw new Fail(`${blocked}. للاعتماد استثناءً اكتب مبرره (عشرة أحرف على الأقل)`, 409, 'milestone_blocked');
    }
  }
  if ('scores' in b) rec.scores = cleanRubricScores(b.scores);
  // C3b وNEW-3: الاعتماد بالمعيار كاملًا، وما دون مستوى الاستيفاء «يحتاج تعديلًا» لا «منجز»
  if (('done' in b && b.done) || ('scores' in b && (wasDone || b.done))) {
    const v = rubricVerdict(rec.scores ?? prev?.scores ?? {});
    if (!v.complete) throw new Fail(`أكمل تقييم كل بنود المعيار قبل الاعتماد: ${v.missing_ar.join('، ')}`, 400, 'rubric_incomplete');
    if (v.needs_revision) {
      // إعادة تقييم معلم معتمد دون «متقن» تُلغي اعتماده، فتلزمها كتابة السبب كإلغاء الاعتماد الصريح (C3b)
      if (wasDone && reason('reason').length < OVERRIDE_MIN) throw new Fail('التقييم دون «متقن» يُلغي اعتماد هذا المَعلم: اكتب سبب إلغاء الاعتماد (عشرة أحرف على الأقل)', 400, 'reason_required');
      needsRevision = true; rec.done_at = null;
    }
  }
  if ('done' in b && !needsRevision) rec.done_at = b.done ? (wasDone ? prev.done_at : new Date().toISOString()) : null;
  // فارغ يلغي التمديد صراحة؛ والتاريخ بأرقام عربية يُقبل، وغير الصالح يُرفض برسالة لا يُحفظ null بصمت
  if ('due_override' in b) {
    try { rec.due_override = cleanDueOverride(b.due_override); } catch (err) { throw new Fail((err as Error).message, 400, 'bad_date'); }
  }
  must(await db.from('participant_milestones').upsert({ ...(prev || {}), ...rec }));
  await audit(a.actor || 'admin', a.email, 'milestone.participant', 'participants', pid, null, { milestone: mid, done: b.done ?? null, due_override: rec.due_override ?? null, scores: rec.scores ?? null, note: rec.note,
    ...(override ? { override_reason: override, blocked_reason: blocked } : {}), ...(('done' in b && !b.done && wasDone) || (needsRevision && wasDone) ? { revoke_reason: reason('reason'), revoked: true, prev_done_at: prev.done_at } : {}), ...(needsRevision ? { needs_revision: true } : {}) });
  return needsRevision ? { success: true, needs_revision: true, message: 'حُفظ التقييم: المتوسط دون مستوى «متقن»، فالمَعلم يحتاج تعديلًا ولا يُحتسب منجزًا' } : { success: true };
}

// ── نمط المجموعة ──
// مستويات المحتوى للمشارك: مستواه من القياس، أو مستوى دفعته الموحد إن كانت متجانسة
export async function contentLevelsFor(p: any, levels: Record<string, string>) {
  const { cohort } = await cohortOf(p);
  return contentLevels(levels, cohort) as Record<string, string>;
}

// مشاركو الدفعة فعلًا: من سُجّل فيها، ومن تتبعها تلقائيًا بجهته (ما لم يُسجَّل في غيرها)
export async function cohortMembers(c: any) {
  const [enr, cohorts] = await Promise.all([
    allFor(null, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id')),
    db.from('cohorts').select(COHORT_COLS),
  ]);
  let ids = new Set(enr.filter((e: any) => e.cohort_id === c.id && e.status !== 'withdrawn').map((e: any) => e.participant_id));
  // counting-exempt: معرّفات تُصفّى بعد سطرين بـlisted قبل أن تُعاد
  const extra = c.organization_id ? ((await db.from('participants').select('id').eq('organization_id', c.organization_id)).data || []).map((r: any) => r.id) : [];
  const all = [...new Set([...ids, ...extra])] as string[];
  if (!all.length) return [];
  // حساب العرض ليس عضوًا في أي دفعة: لا يظهر في القاعة ولا المجموعات ولا الحضور
  const { data: ps } = await listed(db.from('participants').select('id, full_name, email, organization_id, organization_name, job_title, status, is_test').in('id', all));
  const byP = new Map<string, any[]>();
  for (const e of enr) { if (!byP.has(e.participant_id)) byP.set(e.participant_id, []); byP.get(e.participant_id)!.push(e); }
  const mine = (ps || []).filter((p: any) => pickCohort({ enrollments: byP.get(p.id) || [], cohorts: cohorts.data || [], organizationId: p.organization_id }).cohort?.id === c.id);
  const { data: pl } = await db.from('placements').select(`participant_id, ${PLACEMENT_COLS}`).in('participant_id', mine.map((p: any) => p.id));
  return mine.map((p: any) => {
    const a = approvalOf((pl || []).filter((x: any) => x.participant_id === p.id));
    // opened: فُتحت رحلته (approvalOf)، به تحصر القاعة أعضاءها فيمن تفتح له بوابة البرنامج (P1-04). وapproved: مستوياته مثبتة
    return { id: p.id, name: p.full_name, email: p.email, status: p.status, title: p.job_title || null, org: p.organization_name || null, levels: a.levels, opened: a.opened, approved: a.approved, is_test: !!p.is_test };
  });
}

export async function cohortGroups(b: Body) {
  const c = must(await db.from('cohorts').select(COHORT_COLS).eq('id', String(b.cohort_id || '')).maybeSingle());
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const [members, groups, links, live] = await Promise.all([
    cohortMembers(c),
    db.from('cohort_groups').select('*').eq('cohort_id', c.id).order('sort'),
    db.from('cohort_group_members').select('participant_id, group_id').eq('cohort_id', c.id),
    defOf(c.program_version_id, c.program_id),
  ]);
  const reqs = (live as any).requirements || [];
  const gOf = new Map((links.data || []).map((l: any) => [l.participant_id, l.group_id]));
  // الخبراء المعتمدون، وفريق الدفعة منهم أولًا في القائمة
  const [experts, team] = await Promise.all([
    // خبراء الرحلة المعتمدون (journeyApproved): عضو اللجنة بلا دور لا يُعرض خبيرًا للمجموعة
    db.from('experts').select('id, full_name, status, roles').in('status', ['active', 'paused']).order('full_name'),
    db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id),
  ]);
  const inTeam = new Set([c.advisor_expert_id, ...((team.data || []).map((t: any) => t.expert_id))].filter(Boolean));
  const list = (experts.data || []).filter(journeyApproved).map((e: any) => ({ id: e.id, full_name: e.full_name, team: inTeam.has(e.id) }));
  return {
    success: true, cohort: c,
    // group_advisor_ready باقٍ للوحة المنشورة التي تُظهر الاختيار به؛ العمود مطبّق فهو صحيح دائمًا
    group_advisor_ready: true,
    experts: [...list.filter((e: any) => e.team), ...list.filter((e: any) => !e.team)],
    stages: (((live as any).stages || []) as any[]).filter((s) => s.active !== false).sort((a, b) => a.sort - b.sort).map((s) => ({ key: s.key, title_ar: s.title_ar, default_mode: defaultWorkMode(s, reqs) })),
    groups: groups.data || [],
    members: members.map((m: any) => ({ ...m, group_id: gOf.get(m.id) || null })),
  };
}

export async function cohortGroupSave(a: Admin, b: Body) {
  const c = must(await db.from('cohorts').select('id').eq('id', String(b.cohort_id || '')).maybeSingle());
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  if (b.delete && isUuid(b.id)) {
    // أيام التدريب المربوطة بالمجموعة تمنع حذفها: الحذف يجعلها «للجميع» (on delete set null) فيختل عد الأيام وأثر الحضور
    if (await groupDaysExist(c.id, b.id)) throw new Fail('لهذه المجموعة أيام تدريب في شبكة الأيام. انقل أعضاءها إلى مجموعة أخرى وألغِ أيامها أو أبقها، بدل حذف المجموعة', 409, 'group_days');
    must(await db.from('cohort_groups').delete().eq('id', b.id).eq('cohort_id', c.id));
    await audit('admin', a.email, 'group.delete', 'cohorts', c.id, null, { group: b.id });
    return { success: true };
  }
  // خبير المجموعة: خبير معتمد، أو لا أحد فيعود أعضاؤها لمستشار الدفعة. يُحفظ وحده بلا تغيير الاسم
  if (isUuid(b.id) && 'advisor_expert_id' in b && !('name' in b)) {
    const adv = b.advisor_expert_id || null;
    if (adv && !isUuid(adv)) throw new Fail('خبير غير صالح');
    let info = '';
    if (adv) {
      const { data: e } = await db.from('experts').select('status, roles').eq('id', adv).maybeSingle();
      if (!journeyApproved(e)) throw new Fail('اختر خبيرًا معتمدًا في خدمة الرحلة لهذه المجموعة');
      // المشرف العام خبيرًا للمجموعة مسموح (م4): سطر إعلامي لا رفض
      const { fallbackAdvisorId } = await import('./fallback-advisor.ts');
      if ((await fallbackAdvisorId().catch(() => null)) === adv) info = SUPERVISOR_ALSO_JUDGE_AR;
    }
    // خبير المجموعة لا يكون نائبًا: نائب الدفعة الذي يُعيَّن هنا يعود عضو اطلاع ويسقط اعتماده (team.ts onGroupAdvisorSet)
    // بعد نجاح الحفظ وحده، فتعذّره لا يُسقط دور النائب واعتماده بلا تعيين
    const up = await db.from('cohort_groups').update({ advisor_expert_id: adv }).eq('id', b.id).eq('cohort_id', c.id).select('*').maybeSingle();
    if (up.error) throw new Fail('تعذّر حفظ خبير المجموعة الآن، حاول بعد قليل', 503, 'busy');
    if (!up.data) throw new Fail('المجموعة غير موجودة', 404);
    if (adv) { const { onGroupAdvisorSet } = await import('./team.ts'); await onGroupAdvisorSet(a, c, adv); }
    await audit('admin', a.email, 'group.advisor', 'cohorts', c.id, null, { group: b.id, advisor_expert_id: adv });
    const renotified = adv ? await renotify(c.id, adv) : null;
    return { success: true, group: up.data, ...(renotified?.sent ? { renotified } : {}), ...(info ? { info } : {}) };
  }
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) throw new Fail('اسم المجموعة مطلوب');
  const row = isUuid(b.id)
    ? must(await db.from('cohort_groups').update({ name }).eq('id', b.id).eq('cohort_id', c.id).select('*').single())
    : must(await db.from('cohort_groups').insert({ cohort_id: c.id, name, sort: ((await db.from('cohort_groups').select('id', { count: 'exact', head: true }).eq('cohort_id', c.id)).count || 0) + 1 }).select('*').single());
  await audit('admin', a.email, 'group.save', 'cohorts', c.id, null, { group: row.id, name });
  return { success: true, group: row };
}

// نقل مشارك إلى مجموعة، أو إخراجه منها (group_id فارغ)
export async function cohortGroupAssign(a: Admin, b: Body) {
  const cid = String(b.cohort_id || ''), pid = String(b.participant_id || '');
  if (!isUuid(cid) || !isUuid(pid)) throw new Fail('بيانات ناقصة');
  await refuseDemo([pid]);
  if (isUuid(b.group_id)) {
    const g = must(await db.from('cohort_groups').select('id').eq('id', b.group_id).eq('cohort_id', cid).maybeSingle());
    if (!g) throw new Fail('المجموعة لا تخص هذه الدفعة');
    must(await db.from('cohort_group_members').upsert({ cohort_id: cid, participant_id: pid, group_id: g.id }));
  } else {
    must(await db.from('cohort_group_members').delete().eq('cohort_id', cid).eq('participant_id', pid));
  }
  await audit('admin', a.email, 'group.assign', 'participants', pid, null, { cohort: cid, group: b.group_id || null });
  return { success: true };
}

// توزيع آلي: يستبدل مجموعات الدفعة بعدد جديد، متقاربة المستوى أو متنوعة
async function groupDaysExist(cohortId: string, groupId?: string) {
  if (!(await daysReady())) return false;
  // optional-exempt: وجود يوم مربوط بمجموعة أيًا كان وسمه يمنع إعادة التوزيع وحذف المجموعة، لا عدّ
  let q = db.from('workshop_sessions').select('id', { count: 'exact', head: true }).eq('cohort_id', cohortId);
  q = groupId ? q.eq('group_id', groupId) : q.not('group_id', 'is', null);
  const { count, error } = await q;
  if (error) throw new Fail('تعذّر التحقق من أيام المجموعة', 500);
  return (count || 0) > 0;
}
export async function cohortGroupsAuto(a: Admin, b: Body) {
  const c = must(await db.from('cohorts').select(COHORT_COLS).eq('id', String(b.cohort_id || '')).maybeSingle());
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  const n = Math.round(Number(b.count));
  if (!(n >= 1 && n <= 50)) throw new Fail('عدد المجموعات من 1 إلى 50');
  const members = await cohortMembers(c);
  if (!members.length) throw new Fail('لا مشاركين في هذه الدفعة بعد');
  const split = autoGroups(members, n, b.by === 'level' ? 'level' : 'mixed');
  // أيام تدريب مربوطة بمجموعات هذه الدفعة (شبكة الأيام): إعادة التوزيع الآلي تحذف المجموعات فتفك الأيام عنها. تُنقل الأعضاء يدويًا بدلها
  if (await groupDaysExist(c.id)) throw new Fail('لهذه الدفعة أيام تدريب مربوطة بمجموعاتها. انقل الأعضاء بين المجموعات يدويًا بدل إعادة التوزيع', 409, 'group_days');
  must(await db.from('cohort_groups').delete().eq('cohort_id', c.id));
  const groups = must(await db.from('cohort_groups').insert(split.map((_ids, i) => ({ cohort_id: c.id, name: `المجموعة ${i + 1}`, sort: i + 1 }))).select('id, sort')) as any[];
  const bySort = new Map(groups.map((g) => [g.sort, g.id]));
  const rows = split.flatMap((ids, i) => ids.map((pid: string) => ({ cohort_id: c.id, participant_id: pid, group_id: bySort.get(i + 1) })));
  // demo-member-exempt: الأعضاء من cohortMembers (listed)، والحساب التجريبي ليس منهم
  if (rows.length) must(await db.from('cohort_group_members').insert(rows));
  await audit('admin', a.email, 'group.auto', 'cohorts', c.id, null, { count: n, by: b.by === 'level' ? 'level' : 'mixed', members: rows.length });
  return { success: true, groups: n, members: rows.length };
}

// مجموعة المشارك في دفعته الحالية واسمها وعدد أعضائها
export async function groupOf(participantId: string, cohortId: string | null) {
  if (!cohortId) return null;
  const { data: link } = await db.from('cohort_group_members').select('group_id, cohort_groups(name, advisor_expert_id)').eq('cohort_id', cohortId).eq('participant_id', participantId).maybeSingle();
  if (!link) return null;
  const advId = (link as any).cohort_groups?.advisor_expert_id || null;
  const [{ count }, ex] = await Promise.all([
    db.from('cohort_group_members').select('participant_id', { count: 'exact', head: true }).eq('group_id', link.group_id),
    // journey-guard: اسم خبير عيّنه الأدمن للمجموعة يُعرض للعضو كما هو، والتعيين نفسه يمر بقائمة journeyApproved في cohortGroups
    advId ? db.from('experts').select('full_name').eq('id', advId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // خبير المجموعة (اسمه وحده) لسطر «مجموعتك» داخل المرحلة التي نمطها «في مجموعات»؛ بلا خبير لا يُذكر شيء
  return { id: link.group_id, name: (link as any).cohort_groups?.name || '', members: count || 1, expert: (ex as any)?.data?.full_name || null };
}

// دفعة جارية في البرنامج: بدأت ولم تنتهِ (يُقفل أثناءها ما يُقاس به)
// «جارية» بالتعريف الواحد (cohort-running.js، P10): الاستعلام يضيّق بالتاريخ، والحكم لـisRunning نفسه
// live: الجارية التي تقرأ قواعد التقييم من البرنامج الحي (بلا نسخة، أو نسختها أقدم من أن تحملها)، فتعديله يصلها فورًا
export async function runningCohort(programId: string | null, { live = false } = {}) {
  const today = new Date().toISOString().slice(0, 10);
  let q = db.from('cohorts').select('name, status, starts_on, ends_on, program_version_id').lte('starts_on', today).or(`ends_on.is.null,ends_on.gte.${today}`).in('status', [...LIVE]).limit(50);
  if (programId) q = q.eq('program_id', programId);
  const { data } = await q;
  const near = (data || []) as any[];
  if (!live) return near.find((c: any) => isRunning(c, today))?.name || null;
  const on = near.filter((c) => isRunning(c, today));
  const vIds = [...new Set(on.map((c) => c.program_version_id).filter(Boolean))];
  const held = new Set(vIds.length ? ((must(await db.from('program_versions').select('id, data').in('id', vIds)) || []) as any[]).filter((v) => v.data?.final_eval).map((v) => v.id) : []);
  return on.find((c) => !held.has(c.program_version_id))?.name || null;
}
