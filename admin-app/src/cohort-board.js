// ════════════════════════════════════════════════════════════════
// «البرامج والدفعات»: من يسير الآن ومن يأتي بعده، وموضع كل دفعة على خط الأشهر (منطق خالص بلا واجهة)
// ════════════════════════════════════════════════════════════════
import { isRunning } from '../../supabase/functions/leaders-api/cohort-running.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { dayOnly, monthName } from './dates.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

const DAY = 864e5;
const ts = (d) => Date.parse(`${String(d).slice(0, 10)}T00:00:00Z`);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
export const todayIso = (now = Date.now()) => iso(now);
export const endOf = (c) => (c.ends_on ? String(c.ends_on).slice(0, 10) : c.line?.end || null);

/** current: الجارية ثم القادمة بتاريخها ثم ما يستقبل بلا تاريخ، وpast: المغلقة ومن انتهت مدتها */
export function splitCohorts(cohorts = [], today = todayIso()) {
  const over = (c) => c.status === 'closed' || (c.ends_on && String(c.ends_on).slice(0, 10) < today);
  const start = (c) => (c.starts_on ? String(c.starts_on).slice(0, 10) : '9999');
  const rank = (c) => (isRunning(c, today) ? 0 : c.starts_on && start(c) > today ? 1 : 2);
  const current = cohorts.filter((c) => !over(c)).sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? (endOf(a) || '9999').localeCompare(endOf(b) || '9999') : start(a).localeCompare(start(b))));
  return { current, past: cohorts.filter(over), running: current.filter((c) => rank(c) === 0), next: current.find((c) => rank(c) === 1) || null };
}

export const inDaysAr = (n) => (n === 1 ? 'تبدأ غدًا' : n === 2 ? 'تبدأ بعد يومين' : `تبدأ بعد ${n} ${unitAr(n, 'أيام', 'يومًا')}`);
/** أيام حتى البداية، أو null لما بدأ أو لا بداية له */
export function startsIn(c, today = todayIso()) {
  const n = c.starts_on ? Math.round((ts(c.starts_on) - ts(today)) / DAY) : 0;
  return n > 0 ? n : null;
}

/** جملة الرأس من الدفعات وحدها */
export function boardSay({ programs, cohorts, running, next }) {
  if (!programs) return 'ابدأ ببناء برنامجك الأول';
  if (!cohorts) return 'لا دفعات بعد';
  const n = running.length;
  const say = !n ? 'لا دفعة تسير الآن' : n === 2 ? 'دفعتان تسيران الآن' : `${countAr(n, 'دفعة واحدة', '', 'دفعات', 'دفعة')} تسير الآن`;
  return next ? `${say}، و«${next.name}» تبدأ ${dayOnly(next.starts_on)}` : say;
}

/** خط الأشهر: من شهر أقدم بداية إلى شهر أبعد نهاية، وموضع كل دفعة ومحطاتها بالنسبة المئوية. بلا دفعة مؤرخة: null */
export function monthsFigure(cohorts = [], today = todayIso(), max = 8) {
  const rows = cohorts.filter((c) => c.starts_on && !c.is_default).slice(0, max);
  if (!rows.length) return null;
  // دفعة طويلة لا تضغط غيرها: الخط لا يرجع أكثر من ستة أشهر ولا يتقدم أكثر من عشرة
  const months = (t, n) => { const d = new Date(t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1); };
  const now = ts(today);
  const from = Math.max(months(Math.min(now, ...rows.map((c) => ts(c.starts_on))), 0), months(now, -6));
  const to = Math.min(months(Math.max(now, ...rows.map((c) => ts(endOf(c) || c.starts_on))), 1), months(now, 11));
  const pc = (t) => Math.round(Math.min(100, Math.max(0, ((t - from) / (to - from)) * 100)) * 100) / 100;
  const cols = [];
  for (let t = from; t < to; t = months(t, 1)) cols.push({ key: iso(t).slice(0, 7), at: pc(t), label: monthName(iso(t)) });
  return {
    months: cols, now: pc(now),
    rows: rows.map((c) => {
      const end = endOf(c), s = pc(ts(c.starts_on)), e = end ? pc(ts(end) + DAY) : 100;
      const marks = (c.line?.marks || []).filter((m) => ts(m.from) >= from && ts(m.from) < to)
        .map((m) => ({ at: pc(ts(m.from)), title: `${m.title}، ${dayOnly(m.from)}`, state: m.to < today ? 'full' : m.from <= today ? 'half' : 'empty' }))
        // محطتان متلاصقتان تُقرآن واحدة: تبقى الأولى، والاسم كله في ملف الدفعة
        .reduce((out, m) => (out.length && m.at - out.at(-1).at < 2.4 ? out : [...out, m]), []);
      return { id: c.id, name: c.name, s, e: Math.max(e, s), g: Math.max(0, Math.min(pc(now), e) - s), marks };
    }),
  };
}
