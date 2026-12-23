// ════════════════════════════════════════════════════════════════
// شاشة «وثيقة المبادرة» في البرنامج (تصور الوثيقة الموحد 4.6، م5)
// ════════════════════════════════════════════════════════════════
// تقرأ وتحفظ programs.capstone_settings (ما يختلف عن الافتراض وحده، capstoneSettingsDiff)، وتجمّده النسخة التالية
// للبرنامج (programs.ts snapshotVersion). المهلة بعد انتهاء الدفعة مصدرها إعداد التقييم النهائي (final_eval) وحده،
// فتُحفظ عبر F.config بقفله نفسه أثناء الدفعة الجارية. المعاينة بالمستويات الثلاثة: الوقت المحسوب (docMinutes) والمستهدف.
import { audit, db, Fail, must } from './core.ts';
import { BLOCKABLE_CHECKS, CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff, cleanRubricDef, DOC_TARGET_MINUTES, docMinutes, docOverTarget, effectiveRubric, RUBRIC_LEVEL_NAMES_AR, RUBRIC_MAX_CRITERIA, RUBRIC_MIN_CRITERIA } from './capstone.js';
import { cleanCohortPass, cohortCapstoneOverride, RUBRIC_LOCK_KINDS, RUBRIC_LOCK_SKIP, RUBRIC_REASON_MIN, rubricChanged, rubricLockCheck } from './pass-settings.js';
import { AI_AR } from './capstone-ai.js';
import { cohortDays, passBasis, passFloorState, passFormulaOf, PASS_V2_FROM, SHORT_COHORT_DAYS, weightsPreview } from './pass.js';
import { passPreview } from './final.ts';
import { finalConfig } from './final.js';
import { finalEvalOfCohort } from './programs.ts';
import { config as finalConfigSave } from './final.ts';
import { DIMENSIONS, LEVELS } from './logic.js';
import type { Actor } from './admin.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const MODEL_COLS = 'id, key, dimension, sort, min_level, active, scopes, capstone_sort, title_ar, fields';

async function programRow(id: unknown) {
  if (!isUuid(id)) throw new Fail('اختر البرنامج');
  const pr = must(await db.from('programs').select('*').eq('id', String(id)).maybeSingle()) as any;
  if (!pr) throw new Fail('البرنامج غير موجود', 404);
  return pr;
}

/** المعاينة: لكل مستوى ونطاق الوقت المحسوب للتقديم الأول والمستهدف وهل تجاوزه بأكثر من 20% */
// config: إعداد البرنامج، فمن يؤجَّل له الختاميان (closing_for) لا يُحسبان في وقته
export async function preview(config: unknown = null) {
  const models = (must(await db.from('learning_models').select(MODEL_COLS).not('capstone_sort', 'is', null)) || []) as any[];
  const since = new Date().toISOString();
  return LEVELS.map((level: string) => {
    const levels = Object.fromEntries(DIMENSIONS.map((d: string) => [d, level]));
    const by = Object.fromEntries((['project', 'program', 'portfolio'] as const).map((scope) => [scope, docMinutes(models, levels, scope, null, since, null, Date.now(), config)]));
    const max = Math.max(...Object.values(by));
    return { level, minutes: by, target: (DOC_TARGET_MINUTES as Record<string, number>)[level], over: docOverTarget(max, level) };
  });
}

export async function get(b: Body) {
  const pr = await programRow(b.program_id);
  return {
    success: true,
    settings: capstoneConfig(pr.capstone_settings), custom: capstoneSettingsDiff(pr.capstone_settings),
    defaults: CAPSTONE_DEFAULTS, blockable: BLOCKABLE_CHECKS,
    // المعيار الأصل قالبًا للتخصيص، وحدود عدد المعايير، وأسماء المستويات الأربعة (المرحلة هـ)
    rubric_base: effectiveRubric(null).map((r: any) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: r.anchors })),
    rubric_limits: { min: RUBRIC_MIN_CRITERIA, max: RUBRIC_MAX_CRITERIA }, rubric_levels: RUBRIC_LEVEL_NAMES_AR,
    // قفل المعيار بعد أول تقييم في دفعة ترث معيار البرنامج (الخيار أ)
    rubric_lock: await programRubricLock(pr.id),
    // معاينة فرق الأوزان حين تخرج الوثيقة منها في الصيغة المركّبة
    weights_preview: weightsPreview(finalConfig(pr.final_eval).weights),
    grace_days: finalConfig(pr.final_eval).capstone_grace_days,
    preview: await preview(capstoneConfig(pr.capstone_settings)),
    // بوابة الرأي الآلي: آخر اختبار توافق وحكمه، فتعرف الإدارة قبل التفعيل
    ai_gate: await import('./capstone-ai.ts').then((A) => A.gateNow()).catch(() => null),
  };
}

export async function save(a: Actor, b: Body) {
  const pr = await programRow(b.program_id);
  if (!('capstone_settings' in pr)) throw new Fail('إعداد الوثيقة لم يُفعَّل بعد في قاعدة البيانات', 409, 'not_migrated');
  // المعيار المخصص يُرفض بخطئه مسمًّى، لا يسقط بصمت إلى الأصل. الإطار شرط لمعيار جديد أو معدَّل وحده (المحفوظ قبله يُعاد كما هو)
  try { cleanRubricDef(b.settings?.rubric, { strict: rubricChanged(pr.capstone_settings?.rubric, b.settings?.rubric) }); } catch (e) { throw new Fail((e as Error).message, 400, 'rubric'); }
  const next = capstoneSettingsDiff(b.settings);
  const prev = capstoneSettingsDiff(pr.capstone_settings);
  // قفل المعيار: دفعة ترث معيار البرنامج الحي (غير مثبتة على نسخة) وقُيِّم فيها عضو، فلا يتغير إلا بسبب مكتوب ويُسجَّل التجاوز
  // ببصمتيه. المثبتة على نسخة تقرأ لقطتها، ويُفحص قفلها عند ترقيتها (programs.ts cohortUpgrade). كل الفحوص قبل أي كتابة
  let lock: any;
  try { lock = rubricLockCheck({ locked: (await programRubricLock(pr.id)).locked, before: capstoneConfig(pr.capstone_settings).rubric, after: capstoneConfig(next).rubric, reason: b.rubric_reason }); }
  catch (e) { throw new Fail((e as Error).message, 409, 'rubric_locked'); }
  // الرأي الآلي (الوثيقة الحية، المرحلة الثالثة): لا يُفعَّل إلا بعد اختبار توافق ناجح للنموذج والتعليمات الحاليين. الإطفاء متاح دائمًا
  if (next.ai_suggest === true && prev.ai_suggest !== true) {
    const AI = await import('./capstone-ai.ts');
    AI.resetAiGate();
    const g = await AI.gateNow();
    if (!g.ok) throw new Fail(`${AI_AR.gateBlocked}. ${g.message || ''}`.trim(), 409, 'ai_gate');
  }
  // المهلة: حقل في إعداد التقييم النهائي، يُحفظ بمساره وقفله (F.config) حين يتغير فقط، بعد نجاح كل الفحوص وقبل الإعداد،
  // فلا يُحفظ نصف الطلب إن رده قفل الدفعة الجارية
  let graceSaved = false;
  if (b.grace_days != null && b.grace_days !== '') {
    const cur = finalConfig(pr.final_eval);
    const g = Math.round(Number(b.grace_days));
    if (Number.isFinite(g) && g !== cur.capstone_grace_days) { await finalConfigSave(a, { program_id: pr.id, config: { ...cur, capstone_grace_days: g }, reason: b.reason }); graceSaved = true; }
  }
  if (JSON.stringify(next) !== JSON.stringify(prev)) {
    const res = await db.from('programs').update({ capstone_settings: next, updated_at: new Date().toISOString() }).eq('id', pr.id);
    // لا يُحفظ نصف الطلب: إن رُد الإعداد تُعاد المهلة كما كانت ويُسجَّل ذلك
    if (res.error && graceSaved) {
      await db.from('programs').update({ final_eval: pr.final_eval }).eq('id', pr.id);
      await audit('admin', a.email, 'program.capstone-settings.rollback', 'programs', pr.id, null, { final_eval: 'restored' });
    }
    must(res);
    await audit('admin', a.email, 'program.capstone-settings', 'programs', pr.id, { capstone_settings: prev }, { capstone_settings: next });
    if (lock.override) await audit('admin', a.email, 'rubric.lock-override', 'programs', pr.id, { rubric_fingerprint: lock.before }, { rubric_fingerprint: lock.after, reason: lock.reason });
    // العتبة والفحوص تغيّر الجاهزية: صفوف البرنامج قيد البناء تُحدَّث في الخلفية (6 معًا) من النقطة الواحدة (المرحلة 1ب)
    import('./capstone.ts').then((X) => X.refreshProgramReadinessLater(pr.id)).catch(() => {});
  }
  return get({ program_id: pr.id });
}

// ── إعداد الاجتياز للدفعة (المرحلة هـ): cohorts.delivery.pass ──
const PREVIEW_MAX = 300;
async function cohortRow(id: unknown) {
  if (!isUuid(id)) throw new Fail('اختر الدفعة');
  const c = must(await db.from('cohorts').select('*').eq('id', String(id)).maybeSingle()) as any;
  if (!c) throw new Fail('الدفعة غير موجودة', 404);
  return c;
}
// قفل إعفاء حد المعيار (P-04 ش4): أي تقييم ختامي مجمَّد (مرفوع أو معتمد) لعضو في الدفعة يحمل حكم الحد، فلا يتغير بأثر رجعي
async function floorLockedOf(cohortId: string) {
  const enr = (must(await db.from('enrollments').select('participant_id').eq('cohort_id', cohortId)) || []) as any[];
  const ids = enr.map((e) => e.participant_id).filter(Boolean);
  if (!ids.length) return false;
  const fe = (must(await db.from('final_evaluations').select('participant_id').in('participant_id', ids).in('status', ['pending', 'approved']).limit(1)) || []) as any[];
  return fe.length > 0;
}
// قفل المعيار بعد أول تقييم رسمي (الخيار أ): تقييم خبير أو رأي ثانٍ أو تظلم أو لجنة لعضو في الدفعة.
// دفعة دفعة، وأعضاء كل دفعة بدفعات معرّفات محدودة، فلا يتجاوز الطلب حد طول الرابط في برنامج كبير، ويقف عند أول قفل
const LOCK_CHUNK = 150;
async function assessedIn(cohortId: string) {
  const enr = (must(await db.from('enrollments').select('participant_id').eq('cohort_id', cohortId)) || []) as any[];
  const ids = [...new Set(enr.map((e) => e.participant_id).filter(Boolean))] as string[];
  for (let i = 0; i < ids.length; i += LOCK_CHUNK) {
    const rows = (must(await db.from('capstone_assessments').select('id').in('participant_id', ids.slice(i, i + LOCK_CHUNK)).in('kind', RUBRIC_LOCK_KINDS as unknown as string[])
      .not('decision', 'in', `(${RUBRIC_LOCK_SKIP.join(',')})`).limit(1)) || []) as any[];
    if (rows.length) return true;
  }
  return false;
}
async function assessedAny(cohortIds: string[]) {
  for (const id of cohortIds) if (await assessedIn(id)) return true;
  return false;
}
/** قفل معيار الدفعة: قُيِّم فيها عضو تقييمًا رسميًا */
export async function cohortRubricLock(cohortId: string) {
  return { locked: await assessedAny([cohortId]), reason_min: RUBRIC_REASON_MIN };
}
/** قفل معيار البرنامج الحي: دفعة منه ترثه (بلا معيار خاص بها، وغير مثبتة على نسخة تقرأ لقطتها) قُيِّم فيها عضو */
export async function programRubricLock(programId: string) {
  const cs = (must(await db.from('cohorts').select('id, delivery, program_version_id').eq('program_id', programId)) || []) as any[];
  const inherit = cs.filter((c) => !c.program_version_id && !cohortCapstoneOverride(c).rubric).map((c) => c.id);
  return { locked: await assessedAny(inherit), reason_min: RUBRIC_REASON_MIN };
}
/** إعداد الوثيقة الذي ترثه الدفعة من مصدره الواحد (programs.ts capstoneSettingsFrom): لقطة نسختها المثبتة، وإلا البرنامج الحي */
async function inheritedSettings(c: any) {
  if (c.program_version_id) {
    const v = must(await db.from('program_versions').select('data').eq('id', c.program_version_id).maybeSingle()) as any;
    if (v) return v.data?.capstone_settings || null;
  }
  if (!c.program_id) return null;
  return ((must(await db.from('programs').select('capstone_settings').eq('id', c.program_id).maybeSingle()) as any)?.capstone_settings) || null;
}
const startedOf = (c: any) => !!c.starts_on && String(c.starts_on).slice(0, 10) <= new Date().toISOString().slice(0, 10);

/** الحال والمعاينة: الصيغة النافذة وأساسها، وفرق الأوزان، ولكل مشارك نتيجته المقترحة بالصيغتين (المجمَّد يبقى كما هو) */
export async function cohortPassGet(b: Body) {
  const c = await cohortRow(b.cohort_id);
  const pr = c.program_id ? must(await db.from('programs').select('id, capstone_settings').eq('id', c.program_id).maybeSingle()) as any : null;
  const rules = c.program_id ? await finalEvalOfCohort(c) : null;
  const formula = passFormulaOf(c);
  const days = cohortDays(c);
  const out: any = {
    success: true, cohort: { id: c.id, name: c.name, starts_on: c.starts_on, ends_on: c.ends_on, started: startedOf(c) },
    formula, default_formula: passFormulaOf({ ...c, delivery: { ...(c.delivery || {}), pass: {} } }), v2_from: PASS_V2_FROM,
    basis: passBasis({ formula: 2, days }), days, short_days: SHORT_COHORT_DAYS,
    settings: c.delivery?.pass || {}, program_threshold: capstoneConfig(pr?.capstone_settings).doc_threshold,
    weights_preview: weightsPreview(finalConfig(rules).weights),
    floor: { ...passFloorState(c), locked: await floorLockedOf(c.id) },
    rubric_lock: await cohortRubricLock(c.id), program_rubric: capstoneConfig(await inheritedSettings(c)).rubric,
  };
  if (b.preview === true) {
    const enr = (must(await db.from('enrollments').select('participant_id, status').eq('cohort_id', c.id)) || []) as any[];
    const ids = enr.filter((e) => e.status !== 'withdrawn').map((e) => e.participant_id).slice(0, PREVIEW_MAX);
    // counting-exempt: معاينة إدارية لأعضاء دفعة بعينها (الإلحاق)، لا عدّ يُعرض؛ كل صف يُحسب منفردًا بمصادره
    const people = ids.length ? (must(await db.from('participants').select('*').in('id', ids)) || []) as any[] : [];
    const rows: any[] = [];
    for (const p of people) {
      try { rows.push({ name: p.full_name, ...(await passPreview(p)) }); }
      catch (e) { rows.push({ participant_id: p.id, name: p.full_name, error: (e as Error).message }); }
    }
    out.preview = { rows, changed: rows.filter((r) => r.changed).length, frozen: rows.filter((r) => r.frozen).length, truncated: enr.length > PREVIEW_MAX };
  }
  return out;
}

/** الحفظ: الدفعة الجارية لا تنتقل إلى المركّبة إلا بتأكيد بعد معاينة، ويُسجَّل من نقلها. النتائج المجمدة لا تُمس */
export async function cohortPassSave(a: Actor, b: Body) {
  const c = await cohortRow(b.cohort_id);
  let pass: any;
  try { pass = cleanCohortPass(b.pass, c, { by: a.email, started: startedOf(c), confirm: b.confirm === true, floorLocked: await floorLockedOf(c.id) }); }
  catch (e) { throw new Fail((e as Error).message, 400, 'cohort_pass'); }
  // قفل المعيار: المعيار النافذ للدفعة (تخصيصها، وإلا ما ترثه من لقطة نسختها أو برنامجها) قبل الحفظ وبعده
  const inherited = capstoneConfig(await inheritedSettings(c)).rubric;
  const before = cohortCapstoneOverride(c).rubric || inherited;
  const after = pass.rubric || inherited;
  let lock: any;
  try { lock = rubricLockCheck({ locked: (await cohortRubricLock(c.id)).locked, before, after, reason: b.rubric_reason }); }
  catch (e) { throw new Fail((e as Error).message, 409, 'rubric_locked'); }
  const delivery = { ...(c.delivery || {}), pass };
  if (!Object.keys(pass).length) delete delivery.pass;
  // كتابة مشروطة بآخر تحديث مقروء، فلا يطمس حفظ متزامن من محرر الدفعة إعداد الرحلة أو العكس
  let q = db.from('cohorts').update({ delivery, updated_at: new Date().toISOString() }).eq('id', c.id);
  if (c.updated_at) q = q.eq('updated_at', c.updated_at);
  const saved = must(await q.select('id')) as any[];
  if (!saved?.length) throw new Fail('تغيّر إعداد الدفعة للتو، حدّث الصفحة وأعد الحفظ', 409, 'conflict');
  await audit('admin', a.email, 'cohort.pass', 'cohorts', c.id, { pass: c.delivery?.pass || null }, { pass });
  if (lock.override) await audit('admin', a.email, 'rubric.lock-override', 'cohorts', c.id, { rubric_fingerprint: lock.before }, { rubric_fingerprint: lock.after, reason: lock.reason });
  return cohortPassGet({ cohort_id: c.id });
}
