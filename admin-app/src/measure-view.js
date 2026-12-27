// أسئلة القياس وجودتها: قواعد العرض وحدها (الجمل، والرسمان، ومعاني العلامات)، بلا رسم. الأرقام كما ردها الخادم (logic.js وevidence.js)
import { countAr, TIER_AR } from '../../supabase/functions/leaders-api/labels.js';
import { FORMS, forForm, usesForms } from '../../supabase/functions/leaders-api/logic.js';
import { DIM, DIMS } from './leaders.js';

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const list = (x) => (Array.isArray(x) ? x : []);

// ── العدّ ──
/** «102 سؤال» و«103 أسئلة» و«34 سؤالًا»: ما بعد المئة يتبع آخر رقمين */
export const questionsAr = (n) => { const r = n % 100; return n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : `${n} ${r >= 3 && r <= 10 ? 'أسئلة' : r >= 11 ? 'سؤالًا' : 'سؤال'}`; };
const fromAr = (n) => countAr(n, 'قياس مرسل واحد', 'قياسين مرسلين', 'قياسات مرسلة', 'قياسًا مرسلًا');
const answersAr = (n) => countAr(n, 'إجابة واحدة', 'إجابتان', 'إجابات', 'إجابة');

// ── الأداة ──
/** اسم الأداة بلا مفتاحها: الإصدارات تحمل العنوان نفسه، وهو طويل يُقص في القائمة المغلقة، فحالها ورقم إصدارها أولًا */
export const toolAr = (i, all = []) => {
  const name = i.title_ar || (i.kind === 'post' ? 'القياس البعدي' : 'القياس القبلي');
  const twin = i.active && all.some((x) => x !== i && x.active && x.title_ar === i.title_ar);
  const lead = [i.active && 'يعمل الآن', (!i.active || twin) && i.version != null && `الإصدار ${i.version}`].filter(Boolean).join('، ');
  return lead ? `${lead}: ${name}` : name;
};

/**
 * كم سؤالًا يجيب المشارك فعلًا، بقاعدة الخادم نفسها (assessmentGet: المفعّل، ثم forForm لصيغة المشارك).
 * null حيث لا يُعرف بيقين: البعدي يتبع المستوى المعتمد والصيغة القصيرة، وصيغتان بعددين مختلفين
 */
export function servedCount(kind, active) {
  if (kind !== 'baseline' || active.some((q) => q.form === undefined)) return null;
  if (!usesForms(active)) return active.length;
  const [a, b] = FORMS.map((f) => forForm(active, f).length);
  return a === b ? a : null;
}

export function toolSay(inst, qs) {
  const active = qs.filter((q) => q.active), n = active.length;
  if (!n) return qs.length ? 'أسئلة هذه الأداة كلها موقوفة' : 'لا أسئلة في هذه الأداة بعد';
  const served = servedCount(inst.kind, active), all = questionsAr(n);
  if (served == null || (served === n && !inst.active)) return `${all} في هذه الأداة`;
  if (served === n) return `${all}، ${n === 1 ? 'يجيبه المشارك' : n === 2 ? 'يجيبهما المشارك' : 'يجيبها المشارك كلها'}`;
  return inst.active ? `${all}، يجيب المشارك ${served} منها` : `${all}، في الصيغة الواحدة ${served} منها`;
}
/** ما يختلف به نصيب المشارك من البعدي، حين لا يُقال عدده */
export function postNote(inst, qs) {
  if (inst.kind !== 'post') return '';
  const active = qs.filter((q) => q.active), by = [usesForms(active) && 'صيغته', active.some((q) => q.min_level) && 'مستواه'].filter(Boolean);
  return by.length ? `ما يُعرض على المشارك منها يتبع ${by.join(' و')}` : '';
}

// أسماء الجوانب قصيرة في التبويبات والرسم، وما يخص انتقال التعلم يُقال تحته
export const TIER_TAB = { ...TIER_AR, transfer: 'انتقال التعلم' };
export const TRANSFER_NOTE = 'يُسأل في القياس البعدي وحده، ولا يدخل في درجته.';

/** بناء الأداة: صف لكل إطار وعمود لكل جانب فيه سؤال مفعّل، وعرض العمود أكبر أعداده */
export function bankFig(qs) {
  const active = qs.filter((q) => q.active);
  const at = (d, t) => active.filter((q) => q.dimension === d && q.tier === t).length;
  const tiers = Object.keys(TIER_TAB).map((t) => ({ t, label: TIER_TAB[t], max: Math.max(...DIMS.map((d) => at(d, t))) })).filter((x) => x.max > 0);
  const rows = DIMS.map((d) => ({ d, label: DIM[d], cells: tiers.map((x) => at(d, x.t)) }));
  const width = tiers.reduce((a, x) => a + x.max, 0);
  return {
    tiers, rows, dense: width > 160 ? 'is-dense2' : width > 60 ? 'is-dense' : '',
    alt: `عدد الأسئلة: ${rows.map((r) => `${r.label} ${tiers.map((x, i) => `${x.label} ${r.cells[i]}`).join(' و')}`).join('، ')}`,
  };
}

/** أسئلة الجانب مجموعة بجدارتها بترتيب أول ظهور. أداة لا تسمي جداراتها: مجموعة واحدة بلا عنوان */
export function byCompetency(qs) {
  const groups = new Map();
  for (const q of qs) { const k = q.competency_ar || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  const bare = groups.get('');
  groups.delete('');
  return [...[...groups].map(([title, list]) => ({ title, qs: list })), ...(bare ? [{ title: '', qs: bare }] : [])];
}

/** درجة الخيار: السالبة علامة «لا ينطبق» في مقياس التكرار، فلا تدخل حسابًا */
export const scoreAr = (o) => (o?.na === true || Number(o?.score) < 0 ? 'لا تُحسب' : o?.score == null || num(Number(o.score)) == null ? 'بلا درجة' : String(o.score));
export const topScore = (options) => Math.max(0, ...list(options).map((o) => num(Number(o?.score)) ?? 0));

// ── الجودة ──
export const FLAG = {
  easy: ['سهل جدًا', 'يكاد يجيبه الجميع، فلا يفرّق بين المستويات'],
  hard: ['صعب جدًا', 'يخطئه الجميع تقريبًا، فتُراجع صياغته أو مفتاح إجابته'],
  low_discrimination: ['تمييز ضعيف', 'لا يسير مع بقية أسئلة إطاره'],
  dead_option: ['خيار مهمل', 'خيار خاطئ لا يكاد يختاره أحد، فلا يعمل مشتِّتًا'],
  length_cue: ['يُعرف بطوله', 'الخيار الصحيح أطول من الخطأ بوضوح، فيُصاب بالتخمين لا بالفهم. وازن أطوال الخيارات'],
};
export const flagsOf = (x) => list(x?.flags);
export const flagAr = (f) => { const [name, why] = FLAG[f] || ['يحتاج مراجعة', '']; return why ? `${name}: ${why}` : name; };

// حدود الحكم كما في itemAnalysis وevidence.js: يحرس تطابقها measure-view.test.js
export const LIMIT = { discrimination: 0.2, alpha: 0.7, overlap: 0.7, corrected: 0.85, answers: 10, first: 30 };

export const pct = (x) => (num(x) == null ? null : `${Math.round(x * 100)}%`);
export const val = (x) => (num(x) == null ? null : String(x));
// السالب داخل جملة عربية تنقلب علامته إلى آخره، فيُعزل باتجاهه
const signed = (x) => (x < 0 ? `\u2066${x}\u2069` : String(x));

export function qualitySay(d) {
  const items = d.items, k = items.filter((x) => flagsOf(x).length).length, n = items.length, r = num(d.respondents);
  const early = items.filter((x) => (num(x.n) ?? 0) < LIMIT.answers).length;
  const need = num(d.evidence?.gates?.first?.need) ?? LIMIT.first;
  const say = !n ? 'لا أسئلة تُحلَّل في هذه الأداة'
    : k ? `${questionsAr(k)} من ${n} ${k === 1 ? 'يحتاج' : k === 2 ? 'يحتاجان' : 'تحتاج'} مراجعة`
      : early === n ? 'لا إجابات تكفي للحكم بعد' : early ? 'لا علامة مراجعة حتى الآن' : 'لا سؤال يحتاج مراجعة الآن';
  const sub = r == null ? 'لم يصل عدد القياسات'
    : !r ? (k ? 'لا قياس مرسلًا بعد، فالعلامات من نص الخيارات وحده' : 'لا قياس مرسلًا بعد')
      : `من ${fromAr(r)}${r < need ? `، والأرقام أولية حتى ${need}` : ''}`;
  return { say, sub, k, n, first: r != null && r < need, early: r && early ? `أسئلة لم تبلغ ${LIMIT.answers} إجابات بعد: ${early}` : '' };
}

/** نقطة لكل سؤال حُسب متوسطه وتمييزه: x من يخطئه الجميع إلى يجيبه الجميع، وy التمييز. نسب داخل الرسم */
export function scatter(items) {
  const pts = items.filter((x) => num(x.p) != null && num(x.discrimination) != null);
  if (!pts.length) return null;
  const ds = pts.map((x) => x.discrimination);
  const lo = Math.min(0, ...ds), hi = Math.max(0.6, ...ds);
  const f1 = (v) => Math.round(v * 10) / 10;
  const y = (v) => f1(5 + (90 * (v - lo)) / (hi - lo)), x = (p) => f1(2 + 96 * Math.min(1, Math.max(0, p)));
  const weak = ds.filter((v) => v < LIMIT.discrimination).length, flagged = pts.filter((q) => flagsOf(q).length).length, out = items.length - pts.length;
  return {
    line: y(LIMIT.discrimination), out,
    points: pts.map((q) => ({ id: q.id, x: x(q.p), y: y(q.discrimination), flag: !!flagsOf(q).length, title: `${q.text}\nمتوسط الدرجة ${pct(q.p)}، والتمييز ${signed(q.discrimination)}` })).sort((a, b) => a.flag - b.flag),
    alt: `رسم نقاط، نقطة لكل سؤال بمتوسط درجته وتمييزه. في الرسم ${questionsAr(pts.length)}، ومتوسط الدرجة من ${pct(Math.min(...pts.map((q) => q.p)))} إلى ${pct(Math.max(...pts.map((q) => q.p)))}. عددها دون حد التمييز ${LIMIT.discrimination}: ${weak}، وعدد ما يحتاج مراجعة: ${flagged}.${out ? ` خارج الرسم لنقص إجاباته: ${out}.` : ''} أرقام كل سؤال في تبويب «كل الأسئلة».`,
  };
}

/** الثبات بكلمته، وللضعيف والمقبول نبرة */
export const alphaNote = (a) => (num(a) == null ? ['لم يُحسب', ''] : a >= LIMIT.alpha ? ['جيد', ''] : a >= 0.6 ? ['مقبول', 'warn'] : ['ضعيف', 'bad']);
export const completeAr = (n) => (num(n) == null ? 'ولم يصل عدد من أجابوا كل أسئلته' : n === 0 ? 'ولم يجب أحد كل أسئلته' : n === 1 ? 'وواحد أجاب كل أسئلته' : n === 2 ? 'واثنان أجابا كل أسئلته' : `و${n} أجابوا كل أسئلته`);

/** الفصل بين إطارين: «متداخلان» كما حكم الخادم، و«منفصلان» حين يكفي العدد وحده */
export function pairNote(c) {
  const more = `${num(c.corrected) == null ? '' : `، وبعد تصحيح الثبات ${signed(c.corrected)}`}${num(c.n) == null ? '' : `، من ${countAr(c.n, 'مشارك واحد', 'مشاركين', 'مشاركين', 'مشاركًا')}`}`;
  if (c.overlap) return { text: `متداخلان${more}`, tone: 'warn' };
  if (num(c.r) == null) return { text: 'لم يُحسب', tone: '' };
  return { text: `${(num(c.n) ?? 0) < LIMIT.answers ? 'العدد لا يكفي للحكم' : 'منفصلان'}${more}`, tone: '' };
}

const CLASS_AR = { B: 'فرق متوسط', C: 'فرق كبير' };
/** عدالة الأسئلة: ما ينقصها من عدد، أو ما يُراجع منها بنصه لا برمزه */
export function fairnessSay(f, items = []) {
  if (!f) return { say: 'عدالة الأسئلة لم تُحسب.', rows: [] };
  const who = f.split_ar ? ` (${f.split_ar})` : '', ref = num(f.n_ref) ?? 0, focal = num(f.n_focal) ?? 0;
  if (!f.ready) {
    if (num(f.need) == null) return { say: `عدالة الأسئلة${who} لم تُحسب بعد.`, rows: [] };
    return { say: ref + focal < f.need ? `عدالة الأسئلة${who} تُحسب من ${f.need} قياس، والآن ${ref + focal}.` : `عدالة الأسئلة${who} تلزمها ${f.need / 2} قياسًا من كل فئة، والآن ${focal} و${ref}.`, rows: [] };
  }
  const by = new Map(items.map((x) => [x.id, x.text]));
  const rows = list(f.items).map((x) => ({ id: x.id || x.code, code: x.code, text: by.get(x.id) || DIM[x.dimension] || 'سؤال', note: [CLASS_AR[x.cls], num(x.delta) != null && `دلتا ${signed(x.delta)}`].filter(Boolean).join('، ') }));
  return { say: rows.length ? `عدالة الأسئلة${who}: ما يُراجع منها.` : `عدالة الأسئلة${who}: لا سؤال يميل لفئة.`, rows };
}
export const formsSay = (gates) => (num(gates?.forms?.need) == null ? '' : `مقارنة الصيغتين يُحكم عليها من ${gates.forms.need} قياسًا لكل صيغة.`);
export const answeredAr = (x) => `في ${DIM[x.dimension] || 'إطاره'}${num(x.n) == null ? '، ولم يصل عدد إجاباته' : x.n ? `، ووصلته ${answersAr(x.n)}` : '، بلا إجابات بعد'}`;
