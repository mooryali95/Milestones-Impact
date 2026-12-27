// كتابة الفصل سؤالًا سؤالًا (تصور «شكل يناسب كل صفحة»، المرحلة 3): منطق خالص بلا واجهة.
// المطلوب لا يتغير: الحقول وأعمدتها والحد الأدنى للصفوف من تعريف الفصل بمستوى المشارك (fieldsFor في الخادم)، والحكم على الاكتمال
// من filledOf في Models.jsx وfieldFilled في logic.js. هنا ترتيب الشاشات وحده، وصيغة سؤال الصف، وما يُعرض في المعاينة.
import { columnKind } from '../../supabase/functions/leaders-api/doc-quality.js';

// ── اختيار المستخدم على جهازه: سؤالًا سؤالًا هو الأصل على الهاتف، والفصل كاملًا هو الأصل على الحاسوب ──
export const WRITE_VIEW_KEY = 'mi_leaders_write_view';
export function readWriteView(phone) {
  try { const v = localStorage.getItem(WRITE_VIEW_KEY); if (v === 'step' || v === 'full') return v; } catch { /* التخزين محجوب: الأصل */ }
  return phone ? 'step' : 'full';
}
export function saveWriteView(v) { try { localStorage.setItem(WRITE_VIEW_KEY, v); } catch { /* الاختيار لهذه الزيارة وحدها */ } }

const txt = (v) => String(v ?? '').trim();
const bare = (c) => txt(c).replace(/\s*\([^)]*\)\s*$/, '');
const CODE = /^(ال)?رمز/;
const OPEN = /^(ما|ماذا|لماذا|كيف|من|متى|أين)\s/;
const SCALE = /\(1 إلى 5\)/;

/** خيارات العمود المكتوبة في اسمه: «النوع (خطر، افتراض، اعتمادية، قضية)». بلا قائمة: null */
export function choicesOf(column) {
  const list = (/\(([^)]*،[^)]*)\)\s*$/.exec(txt(column))?.[1] || '').split('،').map(txt).filter(Boolean);
  return list.length > 1 && list.length < 7 ? list : null;
}

/** أجزاء الصف كما يراها المشارك: { ci, label, kind, pick, scale, code }، والأول ما يُسأل عنه الصف */
export function rowParts(f) {
  const cols = f.columns || [];
  const view = Array.isArray(f.cols_view) ? f.cols_view : cols.map((_, i) => i);
  const parts = view.map((ci) => { const label = bare(f.col_labels?.[ci] || cols[ci]), open = OPEN.test(label); return { ci, column: cols[ci], label, kind: columnKind(cols[ci], ci, f),
    // عنوان المستوى قد يحوّل العمود إلى سؤال مفتوح («الاهتمام (عالٍ، منخفض)» يصير «ما يهمه»): يُكتب ولا يُختار
    code: CODE.test(txt(cols[ci])), pick: open ? null : choicesOf(cols[ci]), scale: !open && SCALE.test(txt(cols[ci])), extra: Array.isArray(f.cols_req) && !f.cols_req.includes(ci) }; });
  // «الجدارة (رأسية، أفقية…)»: موضوع الصف يُكتب نصًا ولو حمل اسمه أنواعًا، ما لم يكن في الصف نص غيره يصفه («المستوى» ثم «الوصف»)
  const main = parts.find((p) => !p.code && !p.pick && !p.scale && p.kind === 'text' && p.ci <= 2 && !/^النوع/.test(p.label) && !(parts.find((x) => !x.code)?.pick && bare(p.column) !== 'الوصف' && !/^النوع/.test(parts.find((x) => !x.code).label)))
    || parts.find((p) => !p.code) || parts[0];
  return { main: main && { ...main, pick: null }, rest: parts.filter((p) => p !== main && p.ci !== main?.ci) };
}

/** اسم الواحد من صفوف الجدول: «المعلم»، «المنفعة»، و«البند» حيث لا اسم */
export function unitOf(f) {
  const n = txt(rowParts(f).main?.label).split(/ أو | وال?/)[0];
  return !n || /[؟?]$/.test(n) || n === 'الوصف' || OPEN.test(n) ? 'البند' : n;
}
const NTH = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const NTH_F = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
const feminine = (unit) => /ة$/.test(unit.split(' ')[0]);
/** سؤال الصف: «ما المعلم الثالث؟»، و«من صاحب المصلحة الثاني؟» */
export function rowQuestion(f, ri) {
  const unit = unitOf(f);
  const nth = (feminine(unit) ? NTH_F : NTH)[ri] || `رقم ${ri + 1}`;
  return `${/^(صاحب|الشخص|الفئة)/.test(unit) ? 'من' : 'ما'} ${unit} ${nth}؟`;
}

const rowsOf = (f, v) => (Array.isArray(v) ? v : []);
export const rowStarted = (r) => Array.isArray(r) && r.some((c) => txt(c));
/** موضوع الصف كما يُذكر في سطر: نص عمود السؤال، وإلا أول ما كُتب */
export const rowTitle = (f, r) => txt(r?.[rowParts(f).main?.ci]) || (Array.isArray(r) ? r.map(txt).find(Boolean) : '') || '';
/** سطر الصف في القوائم: برقمه، وحيث يشير صف إلى صف (يعتمد على) برمزه الذي يُشار به إليه */
export const rowLine = (f, r, ri) => {
  const c = rowParts(f).rest.find((p) => p.code);
  const code = c && (f.columns || []).some((x) => /يعتمد/.test(x)) ? txt(r?.[c.ci]) : '';
  const title = rowTitle(f, r);
  return code && code !== title ? `${code} · ${title}` : `${ri + 1}. ${title}`;
};
/** أجزاء بدأ صفها ولم تُكتب: تنبيه لا منع، والمطلوب من الأعمدة وحده */
export const rowGaps = (f, r) => {
  const { main, rest } = rowParts(f), all = [main, ...rest].filter(Boolean);
  // الإجمالي يُحسب من الكمية وسعر الوحدة حين يُكتبان، فلا يُطلب
  const at = (re) => all.some((p) => re.test(p.label) && txt(r?.[p.ci]));
  const summed = at(/^الكمية/) && at(/^سعر/);
  return all.filter((p) => !p.extra && !txt(r?.[p.ci]) && !/يعتمد/.test(p.column || '') && !(summed && /^(الإجمالي|المجموع)/.test(p.label)));
};
/** هل يُحسب الصف مكتوبًا؟ عموده المفتاح كما تحكم به القاعدة (key_col في fieldFilled) */
export const rowCounts = (f, r) => !!txt(r?.[f.key_col || 0]);

/** رمز الصف التالي من رمز ما قبله («R2» ثم «R3»، و«1.1» ثم «1.2»). رمز الحزمة في التكلفة إشارة إلى صف آخر، فلا يُملأ */
export function nextCode(f, rows, ri, modelKey) {
  const { rest } = rowParts(f);
  const c = rest.find((p) => p.code);
  if (!c || !/^الرمز$/.test(txt(c.column)) || txt(rows[ri]?.[c.ci])) return null;
  const used = new Set(rows.map((r) => txt(r?.[c.ci])).filter(Boolean));
  const prev = rows.slice(0, ri).map((r) => txt(r?.[c.ci])).filter(Boolean).pop();
  const m = /^(.*?)(\d+)$/.exec(prev || '');
  const lead = m ? m[1] : modelKey === 'raid' ? 'R' : modelKey === 'schedule' ? 'A' : '';
  let n = m ? Number(m[2]) + 1 : prev ? NaN : 1;
  if (!Number.isFinite(n)) return null;
  while (used.has(`${lead}${n}`)) n += 1;
  return { ci: c.ci, value: `${lead}${n}` };
}

// ما يُقرأ من البطاقة لا يُسأل عنه هنا: يظهر في المعاينة
const asked = (f) => !['initiative', 'sponsor', 'objective'].includes(f.bind);

/** الرمز الذي مُلئ وحده يذهب مع صفه: صف لم يبق فيه غيره يعود فارغًا، فلا يُحسب مكتوبًا. وما كتبه المشارك بيده يبقى */
export function dropAutoCode(f, rows, ri, ci, modelKey) {
  const c = rowParts(f).rest.find((p) => p.code), r = rows[ri];
  if (!c || c.ci === ci || !txt(r?.[c.ci]) || r.some((x, j) => j !== c.ci && txt(x))) return rows;
  const bare = rows.map((x, i) => (i === ri ? x.map((y, j) => (j === c.ci ? '' : y)) : x));
  return nextCode(f, bare, ri, modelKey)?.value === txt(r[c.ci]) ? bare : rows;
}

/** الشاشات بترتيبها. list: الحقول مرتبة، at: موضع أول «تعمّق إن شئت» أو -1، scope: يُسأل عن النطاق أولًا، extra: صف زائد فُتح { key, ri } */
export function chapterSteps({ list, at = -1, answers = {}, scope = false, extra = null }) {
  const out = scope ? [{ id: 'scope', kind: 'scope' }] : [];
  list.forEach((f, i) => {
    const deep = at >= 0 && i >= at;
    if (deep && !out.some((x) => x.kind === 'deep')) out.push({ id: 'deep', kind: 'deep' });
    if (!asked(f)) return;
    if (f.type !== 'table') { out.push({ id: `f:${f.key}`, kind: 'field', f, deep }); return; }
    const n = Math.max(f.min_rows || 1, rowsOf(f, answers[f.key]).length, extra?.key === f.key ? extra.ri + 1 : 0);
    for (let ri = 0; ri < n; ri++) out.push({ id: `r:${f.key}:${ri}`, kind: 'row', f, ri, n, deep });
  });
  if (out.at(-1)?.kind === 'deep') out.pop();
  out.push({ id: 'end', kind: 'end' });
  return out;
}

/** أول ما بقي من المطلوب: شاشة الحقل، أو أول صف لم يُكتب موضوعه في الجدول الناقص. لا شيء: null */
export function firstOpen(steps, answers, filled) {
  for (const s of steps) {
    if (s.kind === 'scope') return s.id;
    if (!s.f || s.f.required === false || filled(s.f)) continue;
    if (s.kind === 'field') return s.id;
    if (!rowCounts(s.f, rowsOf(s.f, answers[s.f.key])[s.ri])) return s.id;
  }
  return null;
}
/** شاشة الحقل من مفتاحه، وللجدول أول صف لم يُكتب ثم الأول */
export const stepOf = (steps, key, answers = {}) => (steps.find((s) => s.f?.key === key && (s.kind === 'field' || !rowCounts(s.f, rowsOf(s.f, answers[key])[s.ri]))) || steps.find((s) => s.f?.key === key))?.id || null;

/** «السؤال 3 من 9» بعدد الأسئلة لا الشاشات، والجدول سؤال واحد */
export function questionPos(steps, id) {
  const cur = steps.find((s) => s.id === id);
  const keys = [...new Set(steps.filter((s) => s.kind === 'scope' || (s.f && !!s.deep === !!cur?.deep)).map((s) => s.f?.key || s.id))];
  return { n: keys.indexOf(cur?.f?.key || cur?.id) + 1, total: keys.length };
}

/** ترتيب الحقول على الشاشة: ما ليس من نواة التأسيسي (deepen من fieldsFor) ينتقل إلى أول «تعمّق إن شئت». at: موضع أوله، أو -1 */
export function orderFields(fields) {
  const base = fields.filter((f) => !f.deepen), deep = fields.filter((f) => f.deepen);
  const g = base.findIndex((f) => f.group);
  const list = g < 0 ? [...base, ...deep] : [...base.slice(0, g), ...deep, ...base.slice(g)];
  return { list, at: g < 0 ? (deep.length ? base.length : -1) : g, title: base[g]?.group || 'تعمّق إن شئت', first: base[g] || null };
}
