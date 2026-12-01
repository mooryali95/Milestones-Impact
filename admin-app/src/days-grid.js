// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): نموذج عرض نقي لـscreens/DaysGrid.jsx
// ════════════════════════════════════════════════════════════════
// المجموعات صفوف والأيام (مفاتيحها) أعمدة. المصدر: admin.days-grid وحده، والكتابة بـadmin.days-generate وadmin.days-copy
// وadmin.days-edit (ونقل اليوم وإلغاؤه بمعاينة من يتأثر وما يتعارض). لا يُحسب تاريخ هنا إلا للعرض بتوقيت الرياض.
import { riyadhWhen } from './dates.js';
import { conflictAr, DAY_MODE_AR, daysAr, dayOrder, WEEKDAYS_AR } from '../../supabase/functions/leaders-api/nadwa-days.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export { DAY_MODE_AR, daysAr, WEEKDAYS_AR };
export const dayWhenAr = (iso) => (iso ? riyadhWhen(iso) : 'يُحدد لاحقًا');

/** خلية الشبكة: حالتها بكلمة واحدة */
export function cellState(s, now = Date.now()) {
  if (!s) return { tone: 'empty', label: 'لا يوم' };
  if (s.active === false) return { tone: 'cancelled', label: 'ملغى' };
  if (!s.starts_at) return { tone: 'undated', label: 'بلا موعد' };
  if (Date.parse(s.ends_at || s.starts_at) < now) return { tone: 'past', label: s.attended ? `حضر ${s.attended}` : 'انتهى' };
  return { tone: 'upcoming', label: s.capacity ? `السعة ${s.capacity}` : 'قادم' };
}

/** الشبكة من رد admin.days-grid: { columns: مفاتيح مرتبة، rows: [{ group, cells: { key: يوم } }] } */
export function gridModel(r) {
  const days = Array.isArray(r?.days) ? r.days : [];
  const columns = [...new Set(days.map((d) => d.day_key))].sort((a, b) => dayOrder(a) - dayOrder(b));
  const rows = (r?.groups || []).map((g) => {
    const cells = {};
    for (const d of days.filter((x) => x.group_id === g.id)) {
      // مفتاح واحد لكل مجموعة (الفهرس الفريد)، والقائم أولى من الملغى إن وُجدا
      if (!cells[d.day_key] || cells[d.day_key].active === false) cells[d.day_key] = d;
    }
    const live = Object.values(cells).filter((d) => d.active !== false);
    return { group: g, cells, count: live.length };
  });
  return { columns, rows, empty: !days.length };
}

/** جسم المولّد من قيم نموذجه. الأهداف سطر لكل يوم */
export function generatorBody(v, base) {
  return {
    ...base,
    group_id: v.group_id, start: v.start, weekdays: (v.weekdays || []).map(Number), count: Number(v.count), time: v.time || '09:00',
    minutes: Math.round(Number(v.hours || 6) * 60), mode: v.mode === 'online' ? 'online' : 'in_person', location_ar: v.location_ar || '',
    join_url: v.join_url || '', capacity: v.capacity === '' || v.capacity == null ? null : Number(v.capacity), expert_id: v.expert_id || null,
    title: v.title || '', goals: String(v.goals || '').split('\n').map((x) => x.trim()),
  };
}

/** أقرب أحد بعد اليوم بصيغة yyyy-mm-dd (افتراضي المولد) */
export function nextSunday(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
}

const riyadh = (iso) => new Date(Date.parse(iso) + 3 * 36e5);
/** نموذج «أعد التوليد» من أيام المجموعة القائمة، فالحفظ بلا تعديل لا يغير شيئًا. بلا أيام: الافتراضي */
export function generatorFromDays(groupId, days, now = new Date()) {
  const base = { group_id: groupId, start: nextSunday(now), weekdays: [0], count: 3, time: '09:00', hours: 6, mode: 'in_person', capacity: '', title: 'يوم التدريب', goals: '' };
  const live = (days || []).filter((d) => d.group_id === groupId && d.day_key && d.active !== false).sort((a, b) => dayOrder(a.day_key) - dayOrder(b.day_key));
  if (!live.length) return base;
  const dated = live.filter((d) => d.starts_at && d.ends_at);
  const first = dated[0] || live[0];
  const out = {
    ...base, count: live.length, mode: first.mode === 'online' ? 'online' : 'in_person', join_url: first.join_url || '', location_ar: first.location_ar || '',
    capacity: first.capacity == null ? '' : String(first.capacity), expert_id: first.expert_id || '',
    title: String(first.title_ar || '').replace(/\s*\d+$/, '') || base.title, goals: live.map((d) => d.day_goal_ar || '').join('\n').replace(/\n+$/, ''),
  };
  if (dated.length) {
    const s = riyadh(dated[0].starts_at);
    out.start = s.toISOString().slice(0, 10);
    out.time = s.toISOString().slice(11, 16);
    out.hours = Math.round(((Date.parse(dated[0].ends_at) - Date.parse(dated[0].starts_at)) / 36e5) * 2) / 2 || base.hours;
    out.weekdays = [...new Set(dated.map((d) => riyadh(d.starts_at).getUTCDay()))].sort();
  }
  return out;
}

// ── نقل اليوم وإلغاؤه (المرحلة د): سطور المعاينة قبل التأكيد ──
const SKIP_AR = Object.freeze({
  unannounced: 'لم تُرسل دعوته بعد، فلا بريد الآن',
  undated: 'بلا موعد، فلا بريد',
  ended: 'انتهى موعده، فلا بريد',
  inactive: 'ملغى أصلًا، فلا بريد',
  general: 'ليس لدفعة بعينها، فلا بريد',
  invited: 'دُعي إليه من قبل',
});
/** من يتأثر: عدد المشاركين ومدرب اليوم، أو سبب ألا بريد */
export function affectedAr(mail) {
  if (!mail) return null;
  if (!mail.notify) return SKIP_AR[mail.skipped] || 'لا بريد';
  const n = Number(mail.notify.members) || 0;
  const who = n ? countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا') : 'لا مشارك';
  return `يتأثر ${who}${mail.notify.trainer ? ` والمدرب ${mail.notify.trainer}` : ''}`;
}
/** سطور النافذة: من يتأثر، ثم كل تعارض بتفاصيله (تنبيه) */
export function previewLines(pv) {
  const lines = [];
  const who = affectedAr(pv?.mail);
  if (who) lines.push(who);
  for (const c of pv?.conflicts || []) lines.push({ text: `تعارض: ${conflictAr(c, dayWhenAr)}${c.day_key ? ` (${c.day_key})` : ''}`, tone: 'warn' });
  return lines;
}
/** هل يُعرض اختيار البريد؟ حين يصل البريد أحدًا */
export const mailAsk = (pv) => !!pv?.mail?.notify && Number(pv.mail.notify.members || 0) + (pv.mail.notify.trainer ? 1 : 0) > 0;
/** نتيجة البريد بعد الحفظ بكلمات المدير */
export function mailDoneAr(mail) {
  if (!mail || mail.error) return mail?.error ? 'حُفظ، وتعذّر البريد' : '';
  const r = mail.change || mail.invite || mail;
  if (r.skipped === 'opted_out') return 'بلا بريد';
  if (r.skipped) return '';
  const n = (Number(r.sent) || 0) + (Number(r.queued) || 0);
  return n ? `أُبلغ ${countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا')}` : '';
}
