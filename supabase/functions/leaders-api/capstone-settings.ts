// ════════════════════════════════════════════════════════════════
// شاشة «وثيقة المبادرة» في البرنامج (تصور الوثيقة الموحد 4.6، م5)
// ════════════════════════════════════════════════════════════════
// تقرأ وتحفظ programs.capstone_settings (ما يختلف عن الافتراض وحده، capstoneSettingsDiff)، وتجمّده النسخة التالية
// للبرنامج (programs.ts snapshotVersion). المهلة بعد انتهاء الدفعة مصدرها إعداد التقييم النهائي (final_eval) وحده،
// فتُحفظ عبر F.config بقفله نفسه أثناء الدفعة الجارية. المعاينة بالمستويات الثلاثة: الوقت المحسوب (docMinutes) والمستهدف.
import { audit, db, Fail, must } from './core.ts';
import { BLOCKABLE_CHECKS, CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff, DOC_TARGET_MINUTES, docMinutes, docOverTarget } from './capstone.js';
import { finalConfig } from './final.js';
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
export async function preview() {
  const models = (must(await db.from('learning_models').select(MODEL_COLS).not('capstone_sort', 'is', null)) || []) as any[];
  const since = new Date().toISOString();
  return LEVELS.map((level: string) => {
    const levels = Object.fromEntries(DIMENSIONS.map((d: string) => [d, level]));
    const by = Object.fromEntries((['project', 'program', 'portfolio'] as const).map((scope) => [scope, docMinutes(models, levels, scope, null, since, null)]));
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
    grace_days: finalConfig(pr.final_eval).capstone_grace_days,
    preview: await preview(),
  };
}

export async function save(a: Actor, b: Body) {
  const pr = await programRow(b.program_id);
  if (!('capstone_settings' in pr)) throw new Fail('إعداد الوثيقة لم يُفعَّل بعد في قاعدة البيانات', 409, 'not_migrated');
  // المهلة: حقل في إعداد التقييم النهائي، يُحفظ بمساره وقفله (F.config) حين يتغير فقط، وقبل الإعداد فلا يُحفظ نصف الطلب إن رده قفل الدفعة الجارية
  let graceSaved = false;
  if (b.grace_days != null && b.grace_days !== '') {
    const cur = finalConfig(pr.final_eval);
    const g = Math.round(Number(b.grace_days));
    if (Number.isFinite(g) && g !== cur.capstone_grace_days) { await finalConfigSave(a, { program_id: pr.id, config: { ...cur, capstone_grace_days: g }, reason: b.reason }); graceSaved = true; }
  }
  const next = capstoneSettingsDiff(b.settings);
  const prev = capstoneSettingsDiff(pr.capstone_settings);
  if (JSON.stringify(next) !== JSON.stringify(prev)) {
    const res = await db.from('programs').update({ capstone_settings: next, updated_at: new Date().toISOString() }).eq('id', pr.id);
    // لا يُحفظ نصف الطلب: إن رُد الإعداد تُعاد المهلة كما كانت ويُسجَّل ذلك
    if (res.error && graceSaved) {
      await db.from('programs').update({ final_eval: pr.final_eval }).eq('id', pr.id);
      await audit('admin', a.email, 'program.capstone-settings.rollback', 'programs', pr.id, null, { final_eval: 'restored' });
    }
    must(res);
    await audit('admin', a.email, 'program.capstone-settings', 'programs', pr.id, { capstone_settings: prev }, { capstone_settings: next });
  }
  return get({ program_id: pr.id });
}
