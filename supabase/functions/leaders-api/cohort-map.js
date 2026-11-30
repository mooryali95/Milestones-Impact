// ════════════════════════════════════════════════════════════════
// خريطة الدفعة عند الخبير (H14، تصور المرحلة 4): منطق خالص بلا واجهة، يقرؤه الخادم (file.ts: last_activity_at)
// والواجهة (ExpertPortal: CohortMap). المصدر: عناصر xp.participants نفسها، فلا قراءة ثانية ولا عدّ مختلف
// الصفوف المراحل، والأعمدة الدول أو جهات العمل، والخلية عدد ملوّن بالخطر. والخطر من stuck_days وحده، وهو delayOf
// (milestones.js) بتعريفه الواحد للتأخير (H1)، فلا يُخلط بعدد المعالم المتأخرة ولا بفاصل التذكير
// ════════════════════════════════════════════════════════════════
import { countryName } from './countries.js';

// عالق: تأخر البوابة العالقة أسبوعين فأكثر؛ متأخر: دون ذلك؛ وإلا في موعده
export const STUCK_MIN_DAYS = 14;
// «بلا دولة» و«بلا جهة عمل» مصدر واحد هنا، وroster-facets.js يقرؤهما منه
export const NO_COUNTRY_AR = 'بلا دولة';
export const NO_EMPLOYER_AR = 'بلا جهة عمل';
export const NO_STAGE_AR = 'لم تبدأ بعد';
export const RISK_AR = { ok: 'في موعده', late: 'متأخر', stuck: 'عالق' };
export const COLUMN_BY_AR = { country: 'الدول', employer: 'جهات العمل' };

export function riskOf(x) {
  const d = Number(x?.stuck_days) || 0;
  return d >= STUCK_MIN_DAYS ? 'stuck' : d > 0 ? 'late' : 'ok';
}

// آخر نشاط للمشارك من طوابع موجودة (بلا عمود جديد): الدخول، وإكمال الملف، والتسليمات، وإنجاز المعالم، والتقييم الختامي.
// يُرجع ISO أو null. ما لا يُقرأ تاريخًا يُتجاهل
export function lastActivityAt(...stamps) {
  let best = null, bestT = -Infinity;
  for (const s of stamps.flat(Infinity)) {
    if (!s) continue;
    const t = Date.parse(s);
    if (Number.isFinite(t) && t > bestT) { bestT = t; best = new Date(t).toISOString(); }
  }
  return best;
}

const colKey = (x, by) => (by === 'employer' ? String(x.employer || '').trim() : x.country || '');
const colLabel = (k, by) => (k ? (by === 'employer' ? k : countryName(k)) : by === 'employer' ? NO_EMPLOYER_AR : NO_COUNTRY_AR);
const stageKey = (x) => x.stage || '';

// الدفعات الموجودة في القائمة (مبدّل الدفعة)، مرتبة بالاسم. من لا دفعة له لا يُعرض فيه
export function cohortsOf(items = []) {
  const m = new Map();
  for (const x of items) if (x.cohort_id && !m.has(x.cohort_id)) m.set(x.cohort_id, x.cohort || '');
  return [...m].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));
}

// الصفوف المعدودة في دفعة (حساب الاختبار والعرض خارج الخريطة والتصدير، كما هما خارج عدد «مشاركوك»)
export function countedIn(items = [], cohortId = '') {
  return items.filter((x) => !x.is_test && !x.is_demo && (!cohortId || x.cohort_id === cohortId));
}

/** المصفوفة: { rows: [{key,label}], cols: [{key,label,n}], cells: {`${row}|${col}`: {n, late, stuck, risk}}, total }
 *  المراحل بترتيب متوسط الإنجاز (الأبكر أولًا) و«لم تبدأ بعد» أولًا؛ الأعمدة بالأكثر ثم بالاسم و«بلا …» آخرًا.
 *  لون الخلية أسوأ خطر فيها: عالق إن وُجد عالق، وإلا متأخر إن وُجد متأخر */
export function cohortMatrix(items = [], by = 'country') {
  const rowsM = new Map(), colsM = new Map(), cells = {};
  for (const x of items) {
    const r = stageKey(x), c = colKey(x, by), risk = riskOf(x);
    const row = rowsM.get(r) || { key: r, label: r || NO_STAGE_AR, sum: 0, n: 0 };
    row.sum += Number(x.progress) || 0; row.n += 1; rowsM.set(r, row);
    colsM.set(c, (colsM.get(c) || 0) + 1);
    const k = `${r}|${c}`;
    const cell = cells[k] || (cells[k] = { n: 0, late: 0, stuck: 0, risk: 'ok' });
    cell.n += 1;
    if (risk !== 'ok') cell[risk] += 1;
    cell.risk = cell.stuck ? 'stuck' : cell.late ? 'late' : 'ok';
  }
  const rows = [...rowsM.values()].sort((a, b) => (!!a.key) - (!!b.key) || a.sum / a.n - b.sum / b.n || a.label.localeCompare(b.label, 'ar'))
    .map(({ key, label, n }) => ({ key, label, n }));
  const cols = [...colsM].map(([key, n]) => ({ key, label: colLabel(key, by), n }))
    .sort((a, b) => (!a.key) - (!b.key) || b.n - a.n || a.label.localeCompare(b.label, 'ar'));
  // optional-exempt: items هنا مشاركون معدودون (countedIn) لا أنشطة ولا ورش
  return { rows, cols, cells, total: items.length };
}

// من في خلية (النقر يفتح قائمتهم). row/col مفتاحان من cohortMatrix؛ null في أحدهما لا يصفّي به
export function cellPeople(items = [], by = 'country', row = null, col = null) {
  return items.filter((x) => (row == null || stageKey(x) === row) && (col == null || colKey(x, by) === col));
}

// خلية جدول لا تُقرأ معادلة في Excel (حقن CSV): ما يبدأ بـ = + - @ أو مسافة تحكم يُسبق بفاصلة عليا
const safe = (v) => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; };
const day = (iso) => (iso ? String(iso).slice(0, 10) : '');

export const CSV_HEAD_AR = ['الاسم', 'الدفعة', 'المرحلة', 'الإنجاز ٪', 'الحالة', 'أيام التأخر', 'الدولة', 'جهة العمل', 'المسمى الوظيفي', 'المسار', 'آخر نشاط'];

/** صفوف التصدير بعناوين عربية (المعدودون وحدهم؛ countedIn يُطبَّق هنا أيضًا فلا يتسرب حساب اختبار من مستدعٍ) */
export function rosterCsvRows(items = []) {
  return countedIn(items).map((x) => [x.name, x.cohort || '', x.stage || NO_STAGE_AR, x.progress ?? '', RISK_AR[riskOf(x)], Number(x.stuck_days) || 0,
    x.country ? countryName(x.country) : '', x.employer || '', x.title || '', x.level || '', day(x.last_activity_at)].map(safe));
}
