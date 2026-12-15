// قواعد تحكم الإدارة من تبويب «الرحلة» (المرحلة 6): خالصة يشترك فيها الخادم (journey-controls.ts) والواجهة (PersonJourney)
import { JOURNEY_CONTROLS_AR as T } from './labels.js';

// السبب المكتوب: الحد نفسه في إجراءات البطاقة (CARD_ACTION_REASON_MIN) والنقل وإغلاق اللجنة
export const JC_REASON_MIN = 10;
// stage: موعد مرحلة لهذا المشارك وحده (participant_due_extensions)، وchange: طلب تعديل الوثيقة (قيده يرخّص بتأخير موعده
// ما دام مفتوحًا، 20261215100000). وقبل تطبيق الترحيل يرد كل منهما برسالة بلا أثر
export const DUE_EXTEND_KINDS = Object.freeze(['second', 'panel', 'change', 'stage']);
// أقصى تمديد من اليوم: لا موعد مفتوحًا بلا حد
export const DUE_EXTEND_MAX_DAYS = 90;

// تاريخ الرياض لموعد: date يبقى كما هو، وtimestamptz يُحوَّل (+3 ساعات) قبل القطع، فلا يظهر يوم UTC
export const riyadhDay = (x) => {
  const v = String(x || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v);
  return Number.isNaN(t) ? v.slice(0, 10) : new Date(t + 3 * 3600e3).toISOString().slice(0, 10);
};
const day = riyadhDay;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const today = (now) => new Date(now + 3 * 3600e3).toISOString().slice(0, 10); // تاريخ الرياض

/** هل يجوز التمديد؟ رسالة الرفض بالعربية أو null. الموعد الجديد بعد الحالي وبعد اليوم ولا يتجاوز الحد، والسبب مكتوب */
export function dueExtendBlock(current, next, reason, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(next || '')) || Number.isNaN(Date.parse(`${next}T00:00:00Z`))) return T.badDate;
  const t = today(now);
  if (next <= t) return T.past;
  if (current && next <= day(current)) return T.notLater;
  if (next > addDays(t, DUE_EXTEND_MAX_DAYS)) return T.tooFar(DUE_EXTEND_MAX_DAYS);
  if (String(reason || '').trim().length < JC_REASON_MIN) return T.reason;
  return null;
}
