// ════════════════════════════════════════════════════════════════
// شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»): نموذج عرض نقي لـscreens/DaysGrid.jsx
// ════════════════════════════════════════════════════════════════
// المجموعات صفوف والأيام (مفاتيحها) أعمدة. المصدر: admin.days-grid وحده، والكتابة بـadmin.days-generate وadmin.days-copy
// وadmin.days-edit. لا يُحسب تاريخ هنا إلا للعرض بتوقيت الرياض.
import { riyadhWhen } from './dates.js';
import { DAY_MODE_AR, dayOrder, WEEKDAYS_AR } from '../../supabase/functions/leaders-api/nadwa-days.js';

export { DAY_MODE_AR, WEEKDAYS_AR };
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
