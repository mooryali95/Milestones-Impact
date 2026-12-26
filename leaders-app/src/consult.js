// ════════════════════════════════════════════════════════════════
// «استشارة» (تصور 2026-12-10، المرحلة م1): قواعد المدخل الواحد للعون، نقية تُختبر وحدها
// ════════════════════════════════════════════════════════════════
// المدخل لا يضيف مصدرًا: الطرق الثلاث ونتائجها من نقاطها القائمة (guide.state وexperts.suggest وpeer.list)،
// والشارة تُشتق من حالات قائمة (قبِل الخبير طلبك، أجاب زميل عن سؤالك)، فلا تتبع لفتح ولا سجل جديد.
// السياق يُحسب من الشاشة الحالية ويُكتب في أول نص الطلب، والمشارك يراه ويعدّله قبل أن يرسل: لا يُرسل شيء تلقائيًا.
import { useEffect, useState } from 'react';
import { accessOf, fieldQuestion } from './screens/Assistant.jsx';
import { pendingPeers } from './screens/Guidance.jsx';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { CONSULT_TEXT } from '../../supabase/functions/leaders-api/labels.js';
import { askNote } from '../../supabase/functions/leaders-api/stuck.js';
import { openedOf } from './level-state.js';

// من يرى المدخل: مشارك داخل حسابه، فُتحت رحلته، وهو فيها (بعد الملف والقياس والحق في البرنامج)، وليس أمامه شاشة
// تحجب الرحلة (الموافقة الأولى أو تجديدها، الترحيب، تسجيل الحضور). شاشات الخبير والجهة والعامة لا تمر بـParticipant أصلًا
/** @param {any} me @param {{ inJourney?: boolean, blocked?: boolean }} at */
export function consultShown(me, { inJourney = false, blocked = false } = {}) {
  return !!(me?.participant && openedOf(me.profile) && inJourney && !blocked);
}

// أسماء الأقسام كما في التنقل: شريحة «عن:» حين لا يُعرف موضع أدق
export const SECTION_AR = {
  handbook: 'كتابي', capstone: 'مبادرتي', impact: 'أثري', hall: 'القاعة', katon: 'كاتون', lab: 'المختبر',
};
// موضع كل قسم عند المساعد (CONTEXTS في guide.ts) وعند طلب الخبير (CONSULT_CONTEXT في labels.js)
const GUIDE_AT = { handbook: 'handbook', capstone: 'capstone' };
const EXPERT_AT = { capstone: 'capstone', impact: 'tracking' };

const chapterLabel = (s) => `${s.kind === 'section' ? 'الفصل' : 'الباب'}${s.n ? ` ${s.n}` : ''} · ${s.title}`;

/**
 * السياقات التي يختار بينها المشارك بـ«تغيير»: الموضع الدقيق إن نشرته الشاشة، ثم القسم، ثم «رحلتك كلها».
 * spot: ما تنشره الشاشة بـuseConsultSpot (الباب المفتوح في «كتابي»، والفصل المفتوح في «مبادرتي»)، ويُقبل لقسمه وحده.
 * @returns {{ key: string, label: string, prefill: string, guide: string, expert: string, chapterId: string|null, dimension: string }[]}
 */
export function consultChoices(view, spot = null) {
  const out = [];
  const guide = GUIDE_AT[view] || 'program';
  const expert = EXPERT_AT[view] || 'program';
  if (spot?.title && spot.view === view) {
    out.push({
      key: 'spot', label: chapterLabel(spot), guide, expert, dimension: spot.dimension || '',
      chapterId: spot.kind === 'chapter' ? spot.id || null : null,
      prefill: spot.kind === 'section' ? `في فصل «${spot.title}»: ` : `في باب «${spot.title}»: `,
    });
  }
  if (SECTION_AR[view]) out.push({ key: 'section', label: SECTION_AR[view], guide, expert, dimension: '', chapterId: null, prefill: `بخصوص «${SECTION_AR[view]}»: ` });
  out.push({ key: 'general', label: CONSULT_TEXT.general, guide: 'program', expert: 'program', dimension: '', chapterId: null, prefill: '' });
  return out;
}

// المعدود بالمطابقة العربية: «سؤالان»، «٣ أسئلة»، «١١ سؤالًا»
const questionsAr = (n) => countAr(n, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا');
export const leftAr = (n) => `بقي لك ${questionsAr(n)} اليوم`;
export const waitingAr = (n) => (n <= 0 ? '' : n === 1 ? 'سؤال واحد ينتظرك' : n === 2 ? 'سؤالان ينتظرانك' : n <= 10 ? `${n} أسئلة تنتظرك` : `${n} سؤالًا ينتظرك`);

/**
 * بطاقة المساعد: البوابة نفسها (accessOf في Assistant.jsx)، والحد المتبقي من guide.state.
 * hidden: لا بطاقة (لم يُفعَّل، التجربة، سبب عام). line: سبب يعالجه المشارك (الموافقة أو البداية). spent: بلغ الحد فتتجه
 * البطاقة إلى الخبير. open: فوري ومعه ما بقي اليوم.
 * @returns {{ kind: 'hidden'|'line'|'spent'|'open', message?: string }}
 */
export function aiCard({ demo = false, ai = false, state = null } = {}) {
  const a = accessOf({ demo, ai, gate: state?.gate || null });
  if (a.kind === 'hidden') return { kind: 'hidden' };
  if (a.kind === 'line') return { kind: 'line', message: a.message };
  const left = state?.left || { day: 0, month: 0 };
  if (Number(left.month) <= 0) return { kind: 'spent', message: CONSULT_TEXT.ai.spent_month };
  if (Number(left.day) <= 0) return { kind: 'spent', message: CONSULT_TEXT.ai.spent_day };
  return { kind: 'open', message: leftAr(Number(left.day)) };
}

// «ردّ جديد» من حالة قائمة وحدها: قبِل الخبير طلبك، أو أجاب زميل عن سؤالك ولم تحسمه (answered كما في pendingPeers)
export const freshExpert = (x) => x?.status === 'accepted';
export const freshPeer = (x) => !!x?.mine && x.status === 'answered';

/** النقطة على المدخل: رد جديد أو ما ينتظر المشارك في أسئلة الفريق. @returns {{ fresh: number, waiting: number, dot: boolean }} */
export function consultDot({ experts = null, peers = null } = {}) {
  const reqs = experts?.success && Array.isArray(experts.requests) ? experts.requests : [];
  const fresh = reqs.filter(freshExpert).length;
  const waiting = pendingPeers(peers);
  return { fresh, waiting, dot: fresh + waiting > 0 };
}

const ts = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };

/**
 * «متابعاتك»: طلبات الخبير (القائمة وما انتهى مؤخرًا) وأسئلتك للفريق وآخر رد للمساعد، الجديد أولًا ثم الأحدث.
 * طلب الخبير بلا تاريخ في ردّه، فيُعد القائم منه حاضرًا الآن، وما انتهى بعده.
 * @returns {{ key: string, kind: 'expert'|'peer'|'ai', title: string, text: string, status: string, fresh: boolean, at: number }[]}
 */
export function followUps({ experts = null, peers = null, guide = null } = {}, limit = 3, now = Date.now()) {
  const items = [];
  if (experts?.success) {
    for (const x of experts.requests || []) items.push({ key: `x${x.id}`, kind: 'expert', title: x.expert || x.role_ar, text: x.note || x.hint || '', status: x.status_ar, fresh: freshExpert(x), at: now });
    for (const x of experts.recent || []) items.push({ key: `x${x.id}`, kind: 'expert', title: x.expert || x.role_ar, text: x.note || x.hint || '', status: x.status_ar, fresh: false, at: now - 1 });
  }
  if (peers?.success && Array.isArray(peers.items)) {
    for (const r of peers.items.filter((x) => x.mine && x.status !== 'closed')) {
      items.push({ key: `p${r.id}`, kind: 'peer', title: CONSULT_TEXT.peer_item, text: r.text || '', status: r.status_ar || '', fresh: freshPeer(r), at: ts(r.at) });
    }
  }
  const last = guide?.success && Array.isArray(guide.messages) ? [...guide.messages].reverse().find((m) => m.role === 'assistant') : null;
  if (last) items.push({ key: `a${last.id}`, kind: 'ai', title: CONSULT_TEXT.ai.title, text: last.body || '', status: '', fresh: false, at: ts(last.created_at) });
  return items.sort((a, b) => Number(b.fresh) - Number(a.fresh) || b.at - a.at).slice(0, limit);
}

// وقت مختصر للمتابعة: اليوم، أمس، أو اليوم والشهر. طلب الخبير بلا وقت
export function whenShort(at, now = Date.now()) {
  if (!at) return '';
  const day = (t) => new Date(t).toDateString();
  if (day(at) === day(now)) return 'اليوم';
  if (day(at) === day(now - 864e5)) return 'أمس';
  return new Date(at).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long' });
}

// ── الموضع الحالي: تنشره الشاشة (الباب في «كتابي»، الفصل في «مبادرتي») ويقرؤه المدخل. في الذاكرة وحدها ──
let spotNow = null;
const subs = new Set();
export const consultSpot = () => spotNow;
export function setConsultSpot(s) { spotNow = s || null; subs.forEach((f) => f(spotNow)); }
export function useConsultSpotValue() {
  const [s, setS] = useState(spotNow);
  useEffect(() => { subs.add(setS); setS(spotNow); return () => { subs.delete(setS); }; }, []);
  return s;
}
/** تنشر الشاشة موضعها ما دامت تعرضه، ويزول بزوالها. @param {{ view: string, kind: 'chapter'|'section', id?: string, title: string, n?: number, dimension?: string } | null} s */
export function useConsultSpot(s) {
  const key = s ? `${s.view}|${s.kind}|${s.id || ''}|${s.title}|${s.n || ''}|${s.dimension || ''}` : '';
  useEffect(() => {
    if (!key) return undefined;
    setConsultSpot(s);
    return () => { if (spotNow && `${spotNow.view}|${spotNow.kind}|${spotNow.id || ''}|${spotNow.title}|${spotNow.n || ''}|${spotNow.dimension || ''}` === key) setConsultSpot(null); };
  }, [key]);
}

// سطر «أول مرة» يظهر حتى يُفتح المدخل مرة على هذا الجهاز: تفضيل عرض محلي لا يغادر الجهاز ولا يُسجَّل
const SEEN_KEY = 'mi_consult_seen';
export const consultSeen = {
  get: () => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return true; } },
  set: () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* يكفي العرض */ } },
};

// ════════════════════════════════════════════════════════════════
// م2 «توحيد المداخل»: openConsult يفتح المدخل الواحد من أي شاشة بسياقها
// ════════════════════════════════════════════════════════════════
// المداخل القائمة (زر «مبادرتي» وبطاقة التعثر وفحوصها وحقولها، ورابط «كتابي»، والنماذج، والمتابعة، و«رحلتي») تنادي
// openConsult بدل أسطحها المنفصلة. نسخة واحدة من المدخل تربط نفسها (bindConsult)، والثانية لا تُرسم. وإن لم يكن المدخل
// مركّبًا (من لا يراه بحكم consultShown) أعادت false، فيبقى المدخل القديم يعمل كما هو: لا يُحذف ما يعمل قبل بديله.
// السياق يُملأ في أول نص الطلب ويعدّله المشارك، ولا يُرسل شيء تلقائيًا.

/**
 * سياق مدخل: ما يظهر في شريحة «عن:» وما يُملأ في أول الطلب، وموضعه عند المساعد وعند طلب الخبير.
 * need: يُعرض اختيار نوع الحاجة (stuck.js NEED_TYPES) في طريق الخبير، كما في «عندي سؤال هنا».
 * @typedef {{ from: string, label: string, prefill?: string, guide?: string, expert?: string, chapterId?: string|null, dimension?: string, need?: boolean }} ConsultContext
 */
const PATHS = new Set(['home', 'ai', 'expert', 'team']);

/** السياق في شكل اختيارات «تغيير» نفسها (consultChoices)، بمفتاح entry. @param {ConsultContext|null} c */
export function entryChoice(c) {
  if (!c?.label) return null;
  return {
    key: 'entry', from: c.from || 'entry', label: c.label, prefill: c.prefill || '', guide: c.guide || 'program', expert: c.expert || 'program',
    chapterId: c.chapterId || null, dimension: c.dimension || '', need: !!c.need,
  };
}

// فصل الوثيقة من بطاقة التعثر أو فحص لم يتحقق أو نموذج الفصل: النص نفسه الذي كان يملؤه «عندي سؤال هنا» (askNote)
/** @returns {ConsultContext} */
export function askContext({ chapterTitle = '', detail = null, dimension = '', from = 'stuck' } = {}) {
  const t = String(chapterTitle || '').trim();
  return {
    from, label: detail ? `${t} · ${String(detail).slice(0, 80)}` : `الفصل · ${t}`, prefill: askNote(t, detail),
    guide: 'capstone', expert: 'capstone', dimension: dimension || '', need: true,
  };
}
// حقل في فصل من المبادرة: السؤال المملوء نفسه (fieldQuestion)، إلى المساعد مباشرة
/** @returns {ConsultContext} */
export function fieldContext(chapter = '', field = '') {
  const c = String(chapter || '').trim();
  const f = String(field || '').trim();
  return { from: 'field', label: [c, f].filter(Boolean).join(' · ') || SECTION_AR.capstone, prefill: fieldQuestion(c, f), guide: 'capstone', expert: 'capstone' };
}
// المتابعة: ما كتب القائد أنه يحتاجه في آخر تحديث يصير أول طلبه، كما كان في «اطلب خبيرًا لما تحتاجه»
/** @returns {ConsultContext} */
export function trackingContext(support = '') {
  const s = String(support || '').trim();
  return { from: 'tracking', label: s ? CONSULT_TEXT.entry.support : CONSULT_TEXT.entry.follow, prefill: s ? `${s} ` : '', guide: 'program', expert: 'tracking' };
}

let opener = null;
const readySubs = new Set();
const tell = () => readySubs.forEach((f) => f(!!opener));
/** يربط المدخل نفسه. نسخة ثانية لا تُربط (null) فلا تُرسم: مدخل واحد في الصفحة. @returns {(() => void) | null} */
export function bindConsult(fn) {
  if (opener && opener !== fn) return null;
  opener = fn; tell();
  return () => { if (opener === fn) { opener = null; tell(); } };
}
export const consultReady = () => !!opener;
/**
 * يفتح المدخل الواحد. بلا سياق: سياق الشاشة الحالية (useConsultSpot ثم القسم). path: الطريق الذي يُفتح عليه (home افتراضًا).
 * @param {{ context?: ConsultContext|null, path?: 'home'|'ai'|'expert'|'team' }} [o]
 * @returns {boolean} false إن لم يكن المدخل مركّبًا، فيبقى للمدخل القديم أن يعمل
 */
export function openConsult({ context = null, path = 'home' } = {}) {
  if (!opener) return false;
  opener({ context: context ? entryChoice(context) : null, path: PATHS.has(path) ? path : 'home' });
  return true;
}
/** هل المدخل الواحد مركّب الآن؟ تختار به الشاشة بين زر يفتحه ومدخلها القديم. */
export function useConsultReady() {
  const [r, setR] = useState(consultReady);
  useEffect(() => { readySubs.add(setR); setR(consultReady()); return () => { readySubs.delete(setR); }; }, []);
  return r;
}

// ما ينتظره في الاستشارة («ردّ جديد · سؤالان ينتظرانك»): يعلنه المدخل نفسه، وتعرضه أسطر «استشارة» على الهاتف حيث تختفي الحبة وشارتها
let news = '';
const newsSubs = new Set();
export const consultNewsAr = ({ fresh = 0, waiting = 0 } = {}) => [fresh > 0 ? CONSULT_TEXT.fresh : '', waitingAr(waiting)].filter(Boolean).join(' · ');
export function tellConsultNews(text) { if (text !== news) { news = text; newsSubs.forEach((f) => f(news)); } }
export function useConsultNews() {
  const [n, setN] = useState(news);
  useEffect(() => { newsSubs.add(setN); setN(news); return () => { newsSubs.delete(setN); }; }, []);
  return n;
}
