// ════════════════════════════════════════════════════════════════
// «صحة المنصة» في النظرة العامة للإدارة: خمسة فحوص تشغيلية بسطر علاج لكل منها (منطق خالص بلا قاعدة)
// ════════════════════════════════════════════════════════════════
// الخادم (system.ts platformHealth) يقرأ الحقائق، وهنا تُحكم وتُكتب بالعربية، فتقرؤها البطاقة (Overview.jsx) كما هي.
// level: ok (أخضر) أو warn (كهرماني) أو bad (أحمر) أو unknown (تعذّرت القراءة: لا يُقال «سليم» عما لم يُقرأ).
// لا يحمل قيمة سر: LEADERS_ALERT_EMAIL مضبوط أم لا فقط.

import { riyadhTime } from '../_shared/alert-copy.js';
import { EVENTS } from '../_shared/notify-routing.js';
import { countAr } from './labels.js';

export const PLATFORM_CRON_JOB = 'leaders-expert-offers';
// الملخص اليومي يخرج مرة في يوم الرياض بعد الثامنة (model-digest.ts): أقدم من يومين يعني أن المهمة الساعية متوقفة أو تفشل
export const DIGEST_STALE_HOURS = 48;

// المهمة الساعية تُطلق الدالة بطلب HTTP: cron.job_run_details يكتب «succeeded» حين يوضع الطلب، لا حين تتمه الدالة (سر خاطئ
// أو سقوط يبقيان أخضرين فيه). فالدليل على العمل أثر تكتبه الدالة نفسها في آخر تشغيلها: علامة الملخص اليومي أو ملخص النماذج،
// تُكتب مرة في يوم الرياض بعد مرور المسح كله. أقدم من CRON_PROOF_HOURS (يوم وهامش) يعني أن الدالة لا تتم تشغيلها.
// والسجل إشارة ثانوية: فشل الإطلاق، أو آخر إطلاق أقدم من CRON_FIRE_HOURS (المهمة في الدقيقة 17 من كل ساعة)
export const CRON_PROOF_HOURS = 30;
export const CRON_FIRE_HOURS = 3;
const HOUR = 36e5;
// آخر تشغيل ساعي انتهى (leaders.cron_runs): حكم واحد لصحة المنصة وللمراقب الخارجي (system.ping). ما لم يُقرأ أو لم يُسجَّل
// بعد «غير معروف» لا «متأخر»، فلا إنذار كاذب
/** @param {string|null|undefined} last @param {number} [now] @returns {'ok'|'late'|'unknown'} */
export function hourlyState(last, now = Date.now()) {
  const t = Date.parse(String(last || ''));
  return Number.isFinite(t) ? (now - t > CRON_FIRE_HOURS * HOUR ? 'late' : 'ok') : 'unknown';
}
const stamp = riyadhTime;
const row = (key, label, level, line, remedy = '') => ({ key, label, level, line, remedy: level === 'ok' ? '' : remedy });

/**
 * @param {{ migrations?: { ledger: boolean, missing: string[] } | null, alertEmail?: boolean,
 *   cron?: { readable: boolean, exists?: boolean, active?: boolean, last_status?: string | null, last_run?: string | null } | null,
 *   digest?: { readable: boolean, last?: string | null } | null,
 *   ran?: { readable: boolean, last?: string | null } | null,
 *   finished?: string | null,
 *   sponsors?: { readable: boolean, without: { id: string, name: string }[] } | null }} f
 * @param {number} [now]
 */
export function platformChecks(f, now = Date.now()) {
  const out = [];
  // 1) الترحيلات
  const m = f.migrations;
  if (!m || !m.ledger) out.push(row('migrations', 'ترحيلات القاعدة', 'unknown', 'تعذّرت قراءة سجل الترحيلات', 'تحقق من وصول الخادم إلى leaders.schema_migrations، ثم أعد فتح الصفحة.'));
  else if (!m.missing.length) out.push(row('migrations', 'ترحيلات القاعدة', 'ok', 'كل الترحيلات مطبّقة'));
  else out.push(row('migrations', 'ترحيلات القاعدة', 'bad', `${m.missing.length} لم ${m.missing.length === 1 ? 'يُطبَّق' : 'تُطبَّق'}: ${m.missing.slice(0, 3).join('، ')}${m.missing.length > 3 ? '…' : ''}`,
    'شغّل سير «migrate» في GitHub Actions لتطبيقها على الإنتاج.'));
  // 2) بريد التنبيه
  out.push(f.alertEmail
    ? row('alert_email', 'بريد التنبيه', 'ok', 'LEADERS_ALERT_EMAIL مضبوط')
    : row('alert_email', 'بريد التنبيه', 'bad', 'LEADERS_ALERT_EMAIL غير مضبوط', 'اضبطه في أسرار دوال Supabase، فبدونه لا يصل فريق البرنامج ملخص النماذج ولا التنبيهات.'));
  // 3) المهمة الساعية
  const c = f.cron;
  // متأخرة بسجلها: عطل أيًا كان ما تقوله الجدولة أو تعذّرت قراءته، فالسطر الذي يحيل إليه المراقب الخارجي يقول ما قاله
  const late = hourlyState(f.finished, now) === 'late';
  const lateAr = late ? `متوقفة، وآخر تشغيل اكتمل ${stamp(f.finished)}. ` : '';
  if (!c || !c.readable) out.push(row('cron', 'المهمة الساعية', late ? 'bad' : 'unknown', `${lateAr}تعذّرت قراءة حالة ${PLATFORM_CRON_JOB}`, 'طبّق ترحيل 20261128100000 أو راجع صلاحية قراءة cron.job من لوحة Supabase.'));
  else if (!c.exists) out.push(row('cron', 'المهمة الساعية', 'bad', `${PLATFORM_CRON_JOB} غير موجودة`, 'أعد تطبيق ترحيل المهمة (20261031110000) لجدولتها.'));
  else if (!c.active) out.push(row('cron', 'المهمة الساعية', 'bad', `${PLATFORM_CRON_JOB} موقوفة`, 'فعّلها من Database ← Cron في لوحة Supabase.'));
  else if (c.last_status && !['succeeded', 'running', 'starting'].includes(c.last_status)) out.push(row('cron', 'المهمة الساعية', late ? 'bad' : 'warn', `${lateAr}آخر تشغيل: ${c.last_status}${c.last_run ? ` (${stamp(c.last_run)})` : ''}`, 'افتح سجل تشغيلها في Database ← Cron وراجع الخطأ.'));
  else if (c.last_run && now - Date.parse(c.last_run) > CRON_FIRE_HOURS * HOUR) out.push(row('cron', 'المهمة الساعية', late ? 'bad' : 'warn', `آخر إطلاق مسجل ${stamp(c.last_run)}`, 'الجدولة لا تُطلقها كل ساعة: افتح سجلها في Database ← Cron، وتحقق من تفعيل pg_cron وpg_net.'));
  else if (late) out.push(row('cron', 'المهمة الساعية', 'bad', `متوقفة، وآخر تشغيل اكتمل ${stamp(f.finished)}`, 'الطلب يُرسل ولا يكتمل: راجع سجل الدالة leaders-api في لوحة Supabase، وطابق LEADERS_CRON_SECRET بين أسرار الدوال ومهمة الجدولة.'));
  else if (hourlyState(f.finished, now) === 'ok') out.push(row('cron', 'المهمة الساعية', 'ok', `تعمل، وآخر تشغيل اكتمل ${stamp(f.finished)}`));
  else {
    // «succeeded» في السجل لا يكفي: الحكم بأثر الدالة نفسها
    const r = f.ran;
    const last = r && r.readable && r.last ? Date.parse(r.last) : NaN;
    if (!r || !r.readable) out.push(row('cron', 'المهمة الساعية', 'unknown', 'الجدولة تُطلقها، وتعذّرت قراءة ما يثبت أن الدالة أتمّت تشغيلها', 'أعد فتح الصفحة بعد قليل؛ إن تكرر فراجع سجل الدالة leaders-api في لوحة Supabase.'));
    else if (!Number.isFinite(last)) out.push(row('cron', 'المهمة الساعية', 'warn', 'الجدولة تُطلقها، ولا أثر بعد لتشغيل أتمّته الدالة', 'أول أثر يُكتب بعد الثامنة صباحًا بتوقيت الرياض؛ إن مضى يوم فراجع LEADERS_CRON_SECRET وسجل الدالة leaders-api.'));
    else if (now - last > CRON_PROOF_HOURS * HOUR) out.push(row('cron', 'المهمة الساعية', 'bad', `الجدولة تُطلقها، والدالة لم تتم تشغيلًا منذ ${stamp(r.last)}`, 'الطلب يُرسل ولا يكتمل: راجع سجل الدالة leaders-api في لوحة Supabase، وطابق LEADERS_CRON_SECRET بين أسرار الدوال ومهمة الجدولة.'));
    else out.push(row('cron', 'المهمة الساعية', 'ok', `تعمل، وآخر تشغيل أتمّته الدالة ${stamp(r.last)}`));
  }
  // 4) آخر ملخص نماذج
  const d = f.digest;
  if (!d || !d.readable) out.push(row('digest', 'ملخص النماذج اليومي', 'unknown', 'تعذّرت قراءة آخر ملخص', 'أعد فتح الصفحة بعد قليل.'));
  else if (!d.last) out.push(row('digest', 'ملخص النماذج اليومي', 'warn', 'لم يُرسل ملخص بعد', 'يخرج بعد الثامنة صباحًا بتوقيت الرياض مع المهمة الساعية؛ إن مضى يوم تحقق منها.'));
  else if (now - Date.parse(d.last) > DIGEST_STALE_HOURS * HOUR) out.push(row('digest', 'ملخص النماذج اليومي', 'warn', `آخر ملخص ${String(d.last).slice(0, 10)}`, 'المهمة الساعية لم تُخرجه منذ يومين: تحقق منها ومن LEADERS_CRON_SECRET.'));
  else out.push(row('digest', 'ملخص النماذج اليومي', 'ok', `آخر ملخص ${String(d.last).slice(0, 10)}`));
  // 5) الجهات بلا رمز رعاية فعّال
  const s = f.sponsors;
  if (!s || !s.readable) out.push(row('sponsor_codes', 'رموز الرعاية', 'unknown', 'تعذّرت قراءة رموز الرعاية', 'إن لم يُطبَّق ترحيل رموز الرعاية (20261126100000) فطبّقه.'));
  else if (!s.without.length) out.push(row('sponsor_codes', 'رموز الرعاية', 'ok', 'لكل جهة نشطة رمز فعّال'));
  else out.push(row('sponsor_codes', 'رموز الرعاية', 'warn', `${countAr(s.without.length, 'جهة واحدة', 'جهتان', 'جهات', 'جهة')} بلا رمز فعّال: ${s.without.slice(0, 3).map((o) => o.name).join('، ')}${s.without.length > 3 ? '…' : ''}`,
    'أنشئ رمزًا من ملف الجهة ← رموز الرعاية، إن كانت الجهة ترشّح مشاركين.'));
  return out;
}

// الحكم العام: أسوأ الصفوف (bad ثم warn ثم unknown ثم ok)
export function platformLevel(checks) {
  const order = ['bad', 'warn', 'unknown', 'ok'];
  for (const l of order) if ((checks || []).some((c) => c.level === l)) return l;
  return 'ok';
}

// ── آخر 30 يومًا: أيام كل خدمة بلا تنبيه عطل ──
// المصدر سجل التنبيهات نفسه (system.alert في سجل التدقيق): يوم بتنبيه يوم فيه عطل رآه الخادم. لا نسبة تشغيل هنا: التوقف
// الكامل يرصده المراقب الخارجي وحده. ما ليس عطلًا (طلب حذف، تشغيل المساعد، دفعة جديدة) لا يدخل.
export const HISTORY_DAYS = 30;
export const HISTORY_LIMIT = 1000;
export const HEALTH_SERVICES = [
  { key: 'platform', label: 'المنصة', kinds: ['internal', 'client_boot_failures', 'audit_failed', 'captcha_unconfigured', 'edge_cap', 'edge_cap_day', 'erase_files_failed', 'erase_close_failed', 'erase_audit_failed'] },
  { key: 'mail', label: 'البريد', kinds: ['mail_failed', 'mail_unconfigured', 'mail_cap', 'mail_rejected', 'mail_counter_unavailable', 'mail_quota_70', 'mail_queue_stuck', 'mail_queue_carryover'] },
  { key: 'payments', label: 'المدفوعات', kinds: ['payment_mismatch', 'payment_unmatched', 'creem-webhook'] },
  { key: 'certificates', label: 'الشهادات', kinds: ['cert_key_missing', 'certificate_issue'] },
  { key: 'sessions', label: 'الجلسات والحجوزات', kinds: ['leaders-hooks', 'seat_check_unavailable'] },
  { key: 'agent', label: 'المساعد الذكي', kinds: ['agent_spend_cap', 'agent_spend_80', 'agent_ledger_error', 'agent_model_unknown', 'agent_model_config', 'agent_eval_stale'] },
];
const EVENT = new Map(EVENTS.map((e) => [e.key, e]));
const riyadhDayNo = (t) => Math.floor((t + 3 * HOUR) / (24 * HOUR));

/**
 * @param {{ entity_id: string|null, created_at: string }[]} rows أسطر system.alert في المدة، الأحدث أولًا
 * @param {number} [now]
 * @param {boolean} [truncated] بلغت القراءة حدها: ما قبل أقدم سطر لا يُعرف، فلا يُقال عنه «بلا تنبيه»
 * @returns {{ key: string, label: string, days: (0|1|2|null)[], clean: number, last: { label: string, at: string, critical: boolean } | null }[]} الأيام من الأقدم إلى اليوم: 0 بلا تنبيه، 1 تنبيه، 2 تنبيه حرج
 */
export function alertHistory(rows, now = Date.now(), truncated = false) {
  const first = riyadhDayNo(now) - HISTORY_DAYS + 1;
  const list = (rows || []).map((r) => ({ kind: String(r.entity_id || '').split(':')[0], at: r.created_at, day: riyadhDayNo(Date.parse(r.created_at)) - first }));
  const known = truncated && list.length ? Math.min(...list.map((r) => r.day)) + 1 : 0;
  return HEALTH_SERVICES.map((s) => {
    const mine = list.filter((r) => s.kinds.includes(r.kind) && r.day >= 0 && r.day < HISTORY_DAYS);
    const days = Array.from({ length: HISTORY_DAYS }, (_, i) => /** @type {0|1|2|null} */ (i < known ? null : 0));
    for (const r of mine) days[r.day] = EVENT.get(r.kind)?.tier === 'critical' ? 2 : days[r.day] || 1;
    const l = mine.reduce((m, r) => (!m || r.at > m.at ? r : m), /** @type {any} */ (null));
    return { key: s.key, label: s.label, days, clean: days.filter((d) => d === 0).length, last: l ? { label: EVENT.get(l.kind)?.label || l.kind, at: l.at, critical: EVENT.get(l.kind)?.tier === 'critical' } : null };
  });
}
