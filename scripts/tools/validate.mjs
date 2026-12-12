// ════════════════════════════════════════════════════════════════
// قواعد فحص صفحات الأدوات (تصور استقبال الأدوات v2، المرحلة T1، اعتمده المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد للقواعد: يستوردها سكربت التحميل في المستودع الخاص (حيث نص الأدوات)، ويختبر بها هذا المستودع أداته
// المصطنعة وحدها (fixtures/T-FIXTURE.md). نص الأدوات الحقيقي لا يدخل هذا المستودع العام أبدًا.
//
// صيغة الملف: ترويسة بين سطري --- ثم ثمانية عناوين ## بمراسٍ ثابتة بالترتيب. عمق المستوى بكتل :::min= و:::only= نفسها
// التي في الكتاب، فيُرشَّح بـ filterHandbookMd القائم. الإحالات: [[sec:هوية-قسم]] إلى الكتاب، و[[tool:هوية-أداة]] إلى أداة.
// الأرقام في بند المثال موسومة: {=9:copied} منقول من المثال المحلول، {=6.5:derived=9-2.5} محسوب، {=40:illus} توضيحي.
import { filterHandbookMd, lintHandbookMd } from '../../supabase/functions/leaders-api/logic.js';
import { sectionById, sectionVisible } from '../../supabase/functions/leaders-api/section-refs.js';

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const SCOPES = ['project', 'program', 'portfolio'];
export const DIMENSIONS = ['milestone', 'impact', 'leadership'];
const DIM_PREFIX = { milestone: 'M', impact: 'I', leadership: 'L' };
const RANK = { beginner: 0, intermediate: 1, advanced: 2 };

// البنود الثمانية بترتيبها، والمرساة هدف زر الحقل فلا تتغير بتغير صياغة العنوان
export const ANCHORS = ['what', 'flow', 'how', 'example', 'mistakes', 'good', 'consult', 'source'];
// بنود لا تفرغ في أي نسخة يظهر فيها فصل من فصول الأداة
export const CORE = ['what', 'how', 'mistakes'];
export const RELEASE_KEYS = ['expert_review', 'sources', 'legal'];
export const BEGINNER_WORDS_TARGET = 250;
export const BEGINNER_WORDS_WARN = 300;

const TOOL_ID_RE = /^([MIL])-T-[a-z][a-z0-9-]*$/;
const FIXTURE_ID = 'T-FIXTURE';
const NUM_TAG_RE = /\{=([0-9٠-٩.,٫٬]+)(?:%)?:(copied|derived|illus)(?:=([^}]+))?\}/g;
const REF_RE = /\[\[(sec|tool):([^\]]+)\]\]/g;
const DIGIT_RE = /[0-9٠-٩]/;

const toLatin = (s) => String(s).replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, ',');
const num = (s) => Number(toLatin(s).replace(/,/g, ''));

/** يقرأ ترويسة YAML بسيطة (مفتاح: قيمة، وقوائم [أ, ب]، وكائن release بمستوى واحد) بلا مكتبة */
export function parseTool(text, file = '') {
  const src = String(text || '').replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { file, meta: null, body: src, error: 'لا ترويسة: الملف يبدأ بسطر --- ثم الترويسة ثم ---' };
  const meta = {};
  let parent = null;
  for (const raw of m[1].split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const nested = /^\s{2,}/.test(raw);
    const kv = raw.trim().match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, k, v] = kv;
    const val = parseScalar(v);
    if (nested && parent) { meta[parent][k] = val; continue; }
    if (v === '') { meta[k] = {}; parent = k; } else { meta[k] = val; parent = null; }
  }
  return { file, meta, body: m[2] };
}

function parseScalar(v) {
  const s = v.trim();
  if (s === '') return '';
  if (s === 'true' || s === 'false') return s === 'true';
  if (s === 'null') return null;
  if (s.startsWith('[') && s.endsWith(']')) return s.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  return s.replace(/^["']|["']$/g, '');
}

/** البنود بمراسيها: [{ anchor, title, text }] بالترتيب الوارد في المتن */
export function sectionsOf(body) {
  const out = [];
  let cur = null;
  for (const line of String(body || '').split('\n')) {
    const h = line.match(/^##\s+(.+?)\s*\{#([a-z]+)\}\s*$/);
    if (h) { cur = { anchor: h[2], title: h[1], lines: [] }; out.push(cur); continue; }
    if (/^##\s/.test(line)) { cur = { anchor: null, title: line.replace(/^##\s+/, ''), lines: [] }; out.push(cur); continue; }
    if (cur) cur.lines.push(line);
  }
  return out.map(({ anchor, title, lines }) => ({ anchor, title, text: lines.join('\n') }));
}

/** نص الأداة كما يراه المشارك بمستواه في إطار الأداة ونطاقه ومستوياته في الأطر الثلاثة */
export function filterTool(body, level, scope, levels) {
  return filterHandbookMd(body, level, scope, levels);
}

const words = (s) => String(s || '').replace(NUM_TAG_RE, '$1').replace(REF_RE, ' ').replace(/[#*>|`:\-_]/g, ' ').split(/\s+/).filter(Boolean).length;

/** هل نشرت الأداة؟ البنود الثلاثة في release لكل منها اسم وتاريخ */
export function releaseState(meta) {
  const r = meta?.release && typeof meta.release === 'object' ? meta.release : {};
  const missing = RELEASE_KEYS.filter((k) => !/^.+\s*\|\s*\d{4}-\d{2}-\d{2}$/.test(String(r[k] || '').trim()));
  return { published: missing.length === 0, missing };
}

// كل التركيبات: مستوى في كل إطار (27) × نطاق (3)
export function combos() {
  const out = [];
  for (const m of LEVELS) for (const i of LEVELS) for (const l of LEVELS) for (const scope of SCOPES)
    out.push({ levels: { milestone: m, impact: i, leadership: l }, scope });
  return out;
}

/**
 * يفحص أداة واحدة. ctx: { chapters: مفاتيح فصول الوثيقة (anatomy.json)، example: { [chapterKey]: نص قيم الحقول في المثال المحلول الحكومي },
 * published: هويات الأدوات المنشورة (لإحالات [[tool:]]) }
 * يعيد { id, errors: [{msg, where}], warnings: [...], published, missing, beginnerWords, illus: [...] }
 */
export function validateTool(tool, ctx = {}) {
  const errors = [];
  const warnings = [];
  const err = (msg, where = '') => errors.push({ msg, where });
  const warn = (msg, where = '') => warnings.push({ msg, where });
  const res = { id: tool?.meta?.tool_id || tool?.file || '?', errors, warnings, published: false, missing: RELEASE_KEYS, beginnerWords: null, illus: [] };
  if (tool?.error || !tool?.meta) { err(tool?.error || 'لا ترويسة'); return res; }
  const { meta, body } = tool;

  // ── الترويسة
  const fixture = meta.fixture === true;
  const id = meta.tool_id;
  if (fixture) { if (id !== FIXTURE_ID) err(`الأداة المصطنعة هويتها ${FIXTURE_ID} وحدها`, 'tool_id'); }
  else if (!TOOL_ID_RE.test(String(id || ''))) err('tool_id مثل M-T-charter: حرف الإطار ثم -T- ثم اسم لاتيني صغير', 'tool_id');
  if (!DIMENSIONS.includes(meta.dimension)) err(`dimension واحد من ${DIMENSIONS.join(' و')}`, 'dimension');
  else if (!fixture && TOOL_ID_RE.test(id) && id[0] !== DIM_PREFIX[meta.dimension]) err('حرف الهوية لا يطابق إطار الأداة', 'tool_id');
  if (!meta.title) err('title مطلوب', 'title');
  if (!LEVELS.includes(meta.min_level)) err(`min_level واحد من ${LEVELS.join(' و')}`, 'min_level');
  if (typeof meta.program_only !== 'boolean') err('program_only true أو false', 'program_only');
  const chapters = Array.isArray(meta.chapters) ? meta.chapters : [];
  if (!chapters.length) err('chapters: فصل واحد على الأقل من فصول الوثيقة', 'chapters');
  if (ctx.chapters) for (const c of chapters) if (!ctx.chapters.includes(c)) err(`فصل غير معروف في وثيقة المبادرة: ${c}`, 'chapters');
  const rel = releaseState(meta);
  res.published = rel.published && !fixture;
  res.missing = rel.missing;
  if (fixture && rel.published) err('الأداة المصطنعة لا تُنشر', 'release');

  // ── البنية: ثمانية بنود بمراسيها بالترتيب
  const secs = sectionsOf(body);
  const anchors = secs.map((s) => s.anchor);
  if (anchors.join(',') !== ANCHORS.join(',')) err(`البنود الثمانية بمراسيها بالترتيب: ${ANCHORS.map((a) => `{#${a}}`).join(' ')}. الموجود: ${anchors.map((a) => a ? `{#${a}}` : '(بلا مرساة)').join(' ')}`, 'body');
  const head = String(body).split(/\n##\s/)[0].trim();
  if (head && !/^##\s/.test(String(body).trim())) warn('نص قبل أول بند: لا يظهر تحت أي مرساة', 'body');

  // ── الكتل: أخطاء الكتب نفسها تمنع
  for (const l of lintHandbookMd(body, LEVELS.includes(meta.min_level) ? meta.min_level : 'beginner')) {
    (l.level === 'error' ? err : warn)(l.msg.replace(/"[^"]*"/g, '(السطر)'), `سطر ${l.line} من المتن`);
  }

  // ── الإحالات بصيغتها
  for (const [, kind, ref] of String(body).matchAll(REF_RE)) {
    if (kind === 'sec' && !sectionById(ref)) err(`إحالة إلى قسم غير موجود في الكتاب: ${ref}`, 'refs');
    if (kind === 'tool' && ref === id) warn('الأداة تحيل إلى نفسها', 'refs');
  }
  // إحالة نصية إلى باب في الكتاب لا يحرسها الفحص
  if (/(?:^|\s)(?:انظر|راجع)\s+(?:الباب|الفصل)\s/.test(body) || /في\s+الباب\s+(?:ال)?[^\s]+\s+من\s+الكتاب/.test(body))
    warn('إحالة نصية إلى باب في الكتاب: اكتبها [[sec:هوية]] فيحرسها الفحص بمستوى القارئ', 'refs');

  // ── التركيبات: لكل تركيبة يظهر فيها فصل من فصول الأداة (مستوى إطارها ≥ min_level)
  const minRank = RANK[meta.min_level] ?? 0;
  const published = new Set(ctx.published || []);
  const seenErr = new Set();
  const once = (key, msg, where) => { if (!seenErr.has(key)) { seenErr.add(key); err(msg, where); } };
  for (const { levels, scope } of combos()) {
    const level = levels[meta.dimension];
    if (!level || RANK[level] < minRank) continue;
    if (meta.program_only && scope === 'project') continue;
    const view = filterTool(body, level, scope, levels);
    const vs = sectionsOf(view);
    const tag = `${meta.dimension}=${level}، ${Object.entries(levels).filter(([d]) => d !== meta.dimension).map(([d, v]) => `${d}=${v}`).join('، ')}، النطاق ${scope}`;
    for (const a of CORE) {
      const s = vs.find((x) => x.anchor === a);
      if (!s || !s.text.trim()) once(`core:${a}:${level}`, `البند {#${a}} فارغ لمستوى ${level}`, tag);
    }
    for (const a of ANCHORS) if (!vs.some((x) => x.anchor === a)) once(`anchor:${a}:${level}`, `المرساة {#${a}} تغيب لمستوى ${level}: زر الحقل يهبط إليها`, tag);
    for (const [, kind, ref] of view.matchAll(REF_RE)) {
      if (kind === 'sec' && sectionById(ref) && !sectionVisible(ref, levels, scope))
        once(`sec:${ref}:${level}:${scope}:${levels[sectionById(ref).dim]}`, `إحالة إلى قسم محجوب عن هذه النسخة: ${ref}. لفّها بكتلة المستوى الذي يراه`, tag);
      if (kind === 'tool' && ref !== id && !published.has(ref))
        once(`tool:${ref}:${level}`, `إحالة إلى أداة غير منشورة: ${ref}`, tag);
    }
  }

  // ── طول ما يراه التأسيسي (تنبيه: قرار تحريري للجنة لا شرط هندسي)
  if (minRank === 0) {
    const lv = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
    res.beginnerWords = words(filterTool(body, 'beginner', 'project', lv));
    if (res.beginnerWords > BEGINNER_WORDS_WARN)
      warn(`التأسيسي يرى ${res.beginnerWords} كلمة، والهدف ${BEGINNER_WORDS_TARGET} أو أقل: انقل التفاصيل إلى كتل المتوسط`, 'length');
  }

  // ── أرقام المثال: كل رقم موسوم، والمنقول يطابق المثال المحلول، والمحسوب تُعاد حسبته
  const ex = secs.find((s) => s.anchor === 'example');
  if (ex) {
    const exampleText = chapters.map((c) => ctx.example?.[c] || '').join('\n');
    const exampleNums = new Set([...toLatin(exampleText).matchAll(/\d+(?:[.,]\d+)*/g)].map((x) => num(x[0])));
    for (const [, v, kind, expr] of ex.text.matchAll(NUM_TAG_RE)) {
      const n = num(v);
      if (!Number.isFinite(n)) { err(`رقم موسوم غير صالح: ${v}`, 'example'); continue; }
      if (kind === 'copied' && ctx.example && !exampleNums.has(n)) err(`الرقم ${v} موسوم منقولًا ولا يوجد في المثال المحلول لفصول الأداة`, 'example');
      if (kind === 'derived') {
        const r = evalExpr(expr);
        if (r === null) err(`حسبة الرقم ${v} غير صالحة: ${expr || '(فارغة)'}`, 'example');
        else if (Math.abs(r - n) > Math.max(0.01, Math.abs(n) * 0.005)) err(`الرقم ${v} محسوب ${expr} = ${round(r)} لا ${v}`, 'example');
      }
      if (kind === 'illus') res.illus.push(v);
    }
    const bare = ex.text.replace(NUM_TAG_RE, ' ').replace(REF_RE, ' ').replace(/^:::.*$/gm, ' ');
    const untagged = [...bare.matchAll(/[0-9٠-٩](?:[0-9٠-٩.,٫٬]*[0-9٠-٩])?/g)].map((x) => x[0]);
    if (untagged.length) err(`أرقام في المثال بلا وسم (منقول أو محسوب أو توضيحي): ${[...new Set(untagged)].slice(0, 12).join('، ')}${untagged.length > 12 ? '…' : ''}`, 'example');
  }
  return res;
}

const round = (x) => Math.round(x * 100) / 100;

/** حسبة آمنة: أرقام و+ - * / والأقواس وحدها */
export function evalExpr(expr) {
  const s = toLatin(String(expr || '')).replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '').trim();
  if (!s || !/^[\d.+\-*/()\s]+$/.test(s)) return null;
  let i = 0;
  const peek = () => s.slice(i).trimStart()[0];
  const skip = () => { while (s[i] === ' ') i++; };
  const atom = () => {
    skip();
    if (s[i] === '(') { i++; const v = sum(); skip(); if (s[i] !== ')') throw 0; i++; return v; }
    if (s[i] === '-') { i++; return -atom(); }
    const m = s.slice(i).match(/^\d+(?:\.\d+)?/);
    if (!m) throw 0;
    i += m[0].length;
    return Number(m[0]);
  };
  const prod = () => { let v = atom(); for (;;) { skip(); const c = s[i]; if (c === '*') { i++; v *= atom(); } else if (c === '/') { i++; v /= atom(); } else return v; } };
  const sum = () => { let v = prod(); for (;;) { skip(); const c = s[i]; if (c === '+') { i++; v += prod(); } else if (c === '-') { i++; v -= prod(); } else return v; } };
  try { const v = sum(); skip(); return i === s.length && Number.isFinite(v) && peek() === undefined ? v : null; } catch { return null; }
}

/** نص قيم حقول كل فصل في مثال محلول (sectors/<sector>.json) */
export function exampleIndex(sector) {
  const out = {};
  for (const s of sector?.sections || []) {
    const vals = [];
    const walk = (v) => { if (v == null) return; if (typeof v === 'object') Object.values(v).forEach(walk); else vals.push(String(v)); };
    for (const f of s.fields || []) walk(f.value);
    out[s.key] = vals.join('\n');
  }
  return out;
}

/** يفحص مجموعة أدوات معًا: الهويات فريدة، وإحالات [[tool:]] إلى المنشور منها وحده */
export function validateAll(tools, ctx = {}) {
  const results = [];
  const ids = new Map();
  for (const t of tools) {
    const id = t?.meta?.tool_id;
    if (id) ids.set(id, (ids.get(id) || 0) + 1);
  }
  const published = tools.filter((t) => t?.meta && releaseState(t.meta).published && t.meta.fixture !== true).map((t) => t.meta.tool_id);
  for (const t of tools) {
    const r = validateTool(t, { ...ctx, published: ctx.published || published });
    if (r.id && ids.get(r.id) > 1) r.errors.push({ msg: `هوية مكررة: ${r.id}`, where: 'tool_id' });
    results.push(r);
  }
  return { ok: results.every((r) => !r.errors.length), results };
}

export { DIGIT_RE };
