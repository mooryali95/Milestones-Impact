// ════════════════════════════════════════════════════════════════
// مكوّن القرار المشترك للمستشار والإدارة (تقرير خبراء الوثيقة، المرحلة 3): منطق خالص ونصوص من مصدر واحد
// ════════════════════════════════════════════════════════════════
// قرار الوثيقة واحد أيًا كان صاحبه، فتقرؤه الشاشتان من هنا: القرارات الثلاثة وملاحظة لكل بُعد فيها كلها، وما بقي من جولات
// التحسين قبل الاختيار، وجاهزية الإرسال وسببها، وجسم الطلب، ومسودة القرار في الجلسة، واختصارات لوحة المفاتيح.
// الخادم (capstone.ts adminReview) يتحقق من كل شيء كما كان؛ هذا يمنع إرسالًا يعرف مسبقًا أنه سيُرد، ويقول لماذا.
import { CHANGE_REQUEST_AR } from './capstone-change-request.js';
import { AI_AR, cleanReason, reasonsMissing } from './capstone-ai.js';
import { decisionSummaryAr } from './capstone.js';
import { countAr } from './labels.js';

export const DECISIONS = Object.freeze(['accept', 'return', 'request']);
// حد سبب الإعادة الاستثنائية، بحد الخادم نفسه (capstone.ts adminReview)
export const EXCEPTIONAL_MIN = 10;
export const CRIT_NOTE_MAX = 1500;
export const NOTE_MAX = 3000;

export const DECISION_FORM_AR = Object.freeze({
  group: 'القرار',
  pick: 'اختر قرارك',
  // أفعال القرار مربوطة بالحالة الناتجة (المرحلة 4، P7): «قيّم واعتمد» تنتج «معتمدة» أو «مقيَّمة» حين تبقى نافذة التحسين،
  // و«أعد للتحسين» تنتج «مطلوب تحسينها»، و«اطلب تعديلًا». الفعل نفسه عند الخبير والإدارة وفي سطر المشارك
  accept: 'قيّمها واعتمدها',
  return: 'أعدها للتحسين',
  returnExceptional: 'إعادة استثنائية',
  request: CHANGE_REQUEST_AR.action,
  acceptHint: 'تُقيَّم بالمعيار وتُعتمد بدرجتها',
  returnHint: 'تعود للمشارك بملاحظاتك ليحسّنها',
  requestHint: 'فصول بعينها بموعد، وما سواها يبقى مقفلًا',
  levels: 'مستويات هذا البعد',
  critNote: 'ملاحظتك على هذا البعد (اختيارية، تصل المشارك)',
  critNotes: 'ملاحظاتك لكل بُعد (اختيارية، تصل المشارك)',
  noteAccept: 'خلاصتك للمشارك (اختيارية)',
  noteReturn: 'ما الذي يحسّنه المشارك (إلزامي)',
  noteRequest: CHANGE_REQUEST_AR.reason,
  exWhy: 'سبب الإعادة الاستثنائية (إلزامي، عشرة أحرف على الأقل، يُسجَّل في سجل التدقيق)',
  sendAccept: 'قيّم واعتمد',
  acceptAdmin: 'قيّم واعتمد', acceptAdminNoSponsor: 'قيّم واعتمد دون راعٍ', acceptAdminEndorse: 'قيّم واطلب تأييد الراعي',
  doneAccept: 'قُيّمت الوثيقة بمعيارك، وتُحتسب درجتها في مكون المشروع.',
  sendReturn: 'أعدها بملاحظتك',
  sendRequest: CHANGE_REQUEST_AR.send,
  next: 'قرر ثم التالي',
  cancel: 'إلغاء',
  wait: 'لحظة…',
  needNote: 'اكتب للمشارك ما الذي يحسّنه',
  needWhy: 'اكتب سبب الإعادة الاستثنائية (عشرة أحرف على الأقل)',
  needScope: CHANGE_REQUEST_AR.chaptersRequired,
  needDue: CHANGE_REQUEST_AR.dueRequired,
  missing: 'قدّر كل الأبعاد قبل الاعتماد',
  draftOn: 'تُحفظ مسودة قرارك في هذه النافذة حتى ترسله، وتُمسح بإرساله أو بإغلاق النافذة',
  draftBack: 'استعدنا مسودة قرارك من هذه النافذة',
  draftClear: 'ابدأ من جديد',
  draftOld: 'ما كتبته كان لنسخة سابقة، فراجعه قبل الإرسال',
  aiTitle: 'الرأي الآلي المقترح لكل الأبعاد',
  aiInsert: 'أدرج الفجوات في ملاحظة البعد',
  aiInserted: 'أُدرجت الفجوات في ملاحظة البعد، فحرّرها قبل الإرسال',
  keysTitle: 'اختصارات لوحة المفاتيح',
  keysOpen: 'الاختصارات',
});

// الاختصارات كما تُعرض في ورقتها، بترتيب ثابت. الأرقام والحروف بموضعها في اللوحة (e.code) فتعمل باللوحة العربية كذلك
export const DECISION_KEYS_AR = Object.freeze([
  ['A', 'اختر القبول'],
  ['R', 'اختر الإعادة وانتقل إلى ملاحظتها'],
  ['1 إلى 4', 'مستوى البعد المحدد، ثم الانتقال إلى البعد التالي'],
  ['J و K', 'البعد التالي والسابق'],
  ['الأسهم', 'بين مستويات البعد وبين القرارات، باتجاه الصفحة'],
  ['Ctrl + Enter', 'أرسل القرار (بعد التأكيد)'],
  [']', 'الوثيقة التالية في قائمتك'],
  ['?', 'هذه الورقة'],
  ['Esc', 'أغلق هذه الورقة'],
]);

/**
 * ما بقي من جولات التحسين قبل الاختيار («بقيت جولة واحدة»)، من نوع الإعادة الذي يحسمه الخادم (returnKind) وعدّاده.
 * @param {{ kind?: string|null, revisions?: number, max?: number }|null} r
 */
export function roundLineAr(r) {
  if (!r || !r.kind || r.kind === 'unknown') return '';
  if (r.kind === 'sponsor_round') return 'هذه الإعادة بعد ملاحظات الراعي، فلا تُحسب من جولات التحسين';
  if (r.kind === 'exhausted' || r.kind === 'exceptional') return 'استُنفدت جولات التحسين، فالقرار تقييم بالمعيار أو إعادة استثنائية بسبب مكتوب';
  const left = Math.max(0, Number(r.max || 0) - Number(r.revisions || 0));
  if (left <= 0) return '';
  if (left === 1) return 'بقيت جولة واحدة للتحسين، وبعدها التقييم بالمعيار أو إعادة استثنائية بسبب مكتوب';
  return `بقيت ${countAr(left, 'جولة واحدة', 'جولتان', 'جولات', 'جولة')} للتحسين`;
}
/** هل الإعادة المتاحة الآن استثنائية بسبب مكتوب؟ */
export const exceptionalOnly = (r) => r?.kind === 'exhausted' || r?.kind === 'exceptional';

const lvl = (v) => (Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 9 ? Number(v) : null);
const str = (v, max) => String(v ?? '').slice(0, max);

/** ملاحظات الأبعاد منظفة: أبعاد المعيار وحدها، بلا فارغ، بحد الخادم */
export function cleanCritNotes(notes, rubric = []) {
  const keys = new Set((rubric || []).map((r) => r.key));
  return Object.fromEntries(Object.entries(notes || {})
    .filter(([k]) => keys.has(k))
    .map(([k, v]) => [k, String(v ?? '').trim().slice(0, CRIT_NOTE_MAX)])
    .filter(([, v]) => v));
}

/** طلب التعديل جاهز: نطاقه وموعده @param {any} q */
export const requestReady = (q) => !!q && !!q.due_date && (q.scope === 'whole' || (Array.isArray(q.chapters) && q.chapters.length > 0));

/**
 * جاهزية الإرسال وسببها بنص واحد للشاشتين. blocked: سبب إضافي من الشاشة (سبب الإعفاء من الراعي في الإدارة)
 * @param {{ decision?: string|null, rubric?: any[], scores?: any, note?: string, exceptional?: boolean, why?: string, req?: any, ai?: any, reasons?: any, first?: any, blocked?: string|null }} s
 * @returns {{ ready: boolean, why: string|null, missing: string[] }}
 */
export function decisionCheck(s) {
  const no = (why, missing = []) => ({ ready: false, why, missing });
  if (!s?.decision || !DECISIONS.includes(s.decision)) return no(DECISION_FORM_AR.pick);
  if (s.decision === 'accept') {
    const missing = (s.rubric || []).filter((r) => !lvl(s.scores?.[r.key])).map((r) => r.title);
    if (missing.length) return no(`${DECISION_FORM_AR.missing}: ${missing.join('، ')}`, missing);
    if (reasonsMissing(s.ai, s.scores, s.reasons, s.first).length) return no(AI_AR.reasonRequired);
    if (s.blocked) return no(s.blocked);
    return { ready: true, why: null, missing: [] };
  }
  if (!String(s.note || '').trim()) return no(s.decision === 'request' ? CHANGE_REQUEST_AR.reasonRequired : DECISION_FORM_AR.needNote);
  if (s.exceptional && String(s.why || '').trim().length < EXCEPTIONAL_MIN) return no(DECISION_FORM_AR.needWhy);
  if (s.decision === 'request') {
    if (!s.req?.due_date) return no(DECISION_FORM_AR.needDue);
    if (!requestReady(s.req)) return no(DECISION_FORM_AR.needScope);
  }
  return { ready: true, why: null, missing: [] };
}

/**
 * جسم القرار كما يقبله الخادم (admin.capstone-review وxp.capstone-review)، بلا معرف المشارك. ملاحظات الأبعاد في القرارات الثلاثة
 * @param {{ decision: string, rubric?: any[], scores?: any, notes?: any, note?: string, req?: any, exceptional?: boolean, why?: string, reasons?: any, first?: any }} s
 */
export function decisionBody(s) {
  const notes = cleanCritNotes(s.notes, s.rubric);
  const note = String(s.note || '').trim();
  if (s.decision === 'accept') {
    const scores = Object.fromEntries((s.rubric || []).map((r) => [r.key, lvl(s.scores?.[r.key])]).filter(([, v]) => v != null));
    const reasons = Object.fromEntries(Object.entries(s.reasons || {}).map(([k, v]) => [k, cleanReason(v)]).filter(([, v]) => v));
    return { decision: 'accept', scores, notes, note, ai_reasons: reasons, ai_first: { ...(s.first || {}) } };
  }
  const ex = s.exceptional ? { exceptional: true, exceptional_reason: String(s.why || '').trim() } : {};
  const req = s.decision === 'request' && s.req ? { scope: s.req.scope, chapters: s.req.scope === 'whole' ? [] : [...(s.req.chapters || [])], chapter_notes: { ...(s.req.chapter_notes || {}) }, due_date: s.req.due_date } : {};
  return { decision: s.decision, notes, note, ...req, ...ex };
}

/**
 * سطور ملخص التأكيد: الدرجات ومجموعها وما يصل المشارك (decisionSummaryAr، مصدر الإدارة نفسه)، ثم عدد ملاحظات الأبعاد وما بقي من الجولات
 * @param {{ decision: string, rubric?: any[], scores?: any, notes?: any, note?: string, priority?: string|null, by?: 'admin'|'expert', round?: any }} s
 */
export function decisionLinesAr(s) {
  const lines = decisionSummaryAr({ rubric: s.decision === 'accept' ? s.rubric : null, scores: s.scores || {}, note: s.note, priority: s.priority || null, by: s.by || 'admin' });
  const n = Object.keys(cleanCritNotes(s.notes, s.rubric)).length;
  if (n) lines.push(`ملاحظات الأبعاد: ${countAr(n, 'ملاحظة واحدة', 'ملاحظتان', 'ملاحظات', 'ملاحظة')} تصل المشارك`);
  if (s.decision !== 'accept') { const r = roundLineAr(s.round); if (r) lines.push(r); }
  return lines;
}

// ── مسودة القرار: في مخزن الجلسة وحده (تموت بإغلاق النافذة)، وتُمسح بالإرسال. لا شيء منها يصل الخادم ──
export const DRAFT_V = 1;
export const DRAFT_TTL_MS = 12 * 60 * 60 * 1000;
/** @param {'admin'|'expert'} role @param {string} pid */
export const draftKey = (role, pid) => `mi_decision_draft:${role}:${pid}`;

/** هل في الحالة ما يستحق الحفظ؟ */
export function draftWorth(s) {
  if (!s) return false;
  const any = (o) => Object.values(o || {}).some((v) => (typeof v === 'string' ? v.trim() : v != null));
  return !!s.decision || any(s.scores) || any(s.notes) || !!String(s.note || '').trim() || !!String(s.why || '').trim();
}

/** المسودة نصًا محفوظًا @param {any} s @param {number} [now] */
export function packDraft(s, now = Date.now()) {
  return JSON.stringify({
    v: DRAFT_V, at: now,
    decision: DECISIONS.includes(s.decision) ? s.decision : null,
    scores: s.scores || {}, notes: s.notes || {}, note: str(s.note, NOTE_MAX), why: str(s.why, 500),
    reasons: s.reasons || {}, first: s.first || {}, req: s.req || null, ...(s.version && { version: s.version }),
  });
}

/**
 * المسودة المحفوظة بعد تنظيفها على المعيار الحالي، أو null (تالفة، أو قديمة، أو من نسخة أخرى). الاختيار الأول أمام الرأي الآلي
 * يعود معها فلا تمحو إعادة التحميل ما ثُبّت.
 * @param {string|null} raw @param {any[]} rubric @param {number} [now]
 */
export function unpackDraft(raw, rubric = [], now = Date.now()) {
  let o;
  try { o = JSON.parse(raw || ''); } catch { return null; }
  if (!o || o.v !== DRAFT_V || !Number.isFinite(o.at) || now - o.at > DRAFT_TTL_MS || o.at > now + 60_000) return null;
  const keys = new Set((rubric || []).map((r) => r.key));
  const levels = (m) => Object.fromEntries(Object.entries(m || {}).filter(([k]) => keys.has(k)).map(([k, v]) => [k, lvl(v)]).filter(([, v]) => v != null));
  const texts = (m, max) => Object.fromEntries(Object.entries(m || {}).filter(([k]) => keys.has(k)).map(([k, v]) => [k, str(v, max)]).filter(([, v]) => v));
  const req = o.req && typeof o.req === 'object' ? {
    scope: o.req.scope === 'whole' ? 'whole' : 'chapters',
    chapters: Array.isArray(o.req.chapters) ? o.req.chapters.map(String).slice(0, 50) : [],
    chapter_notes: Object.fromEntries(Object.entries(o.req.chapter_notes || {}).map(([k, v]) => [String(k), str(v, CRIT_NOTE_MAX)]).filter(([, v]) => v)),
    due_date: /^\d{4}-\d{2}-\d{2}$/.test(String(o.req.due_date || '')) ? o.req.due_date : '',
  } : null;
  const out = {
    decision: DECISIONS.includes(o.decision) ? o.decision : null,
    scores: levels(o.scores), notes: texts(o.notes, CRIT_NOTE_MAX), note: str(o.note, NOTE_MAX), why: str(o.why, 500),
    reasons: texts(o.reasons, 300), first: levels(o.first), req, ...(o.version && { version: String(o.version) }),
  };
  return draftWorth(out) ? out : null;
}

/** الفجوات المقترحة لبعد نصًا يُضاف إلى ملاحظته، بلا تكرار ما أُدرج قبل. المراجع يحرره قبل الإرسال @param {string} note @param {string[]} gaps */
export function withGaps(note, gaps) {
  const cur = String(note || '');
  const add = (gaps || []).map((g) => String(g || '').trim()).filter((g) => g && !cur.includes(g));
  if (!add.length) return cur;
  return [cur.trim(), ...add.map((g) => `• ${g}`)].filter(Boolean).join('\n').slice(0, CRIT_NOTE_MAX);
}

// ── لوحة المفاتيح ──
const TYPING = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
/** هل الحدث من حقل يُكتب فيه؟ فلا تُقرأ الأرقام والحروف اختصارات */
export const typingIn = (t) => !!t && (TYPING.has(String(t.tagName || '').toUpperCase()) || t.isContentEditable === true);

/**
 * اختصار لوحة المفاتيح في صفحة القرار، بموضع المفتاح (code) أولًا فيعمل باللوحة العربية، ثم بالحرف.
 * @param {{ key?: string, code?: string, ctrlKey?: boolean, metaKey?: boolean, altKey?: boolean, shiftKey?: boolean, target?: any }} e
 * @returns {{ type: 'level', n: number }|{ type: 'move', d: 1|-1 }|{ type: 'submit' }|{ type: 'next' }|{ type: 'help' }|null}
 */
export function decisionKey(e) {
  if (!e || e.altKey) return null;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter')) return { type: 'submit' };
  if (e.ctrlKey || e.metaKey || typingIn(e.target)) return null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
  const n = digit ? Number(digit[1]) : '١٢٣٤٥٦٧٨٩'.indexOf(e.key) + 1 || (/^[1-9]$/.test(e.key || '') ? Number(e.key) : 0);
  if (n && !e.shiftKey) return { type: 'level', n };
  if (!e.shiftKey && (e.code === 'KeyA' || e.key === 'a' || e.key === 'A')) return { type: 'accept' };
  if (!e.shiftKey && (e.code === 'KeyR' || e.key === 'r' || e.key === 'R')) return { type: 'return' };
  if (e.code === 'KeyJ' || e.key === 'j' || e.key === 'J') return { type: 'move', d: 1 };
  if (e.code === 'KeyK' || e.key === 'k' || e.key === 'K') return { type: 'move', d: -1 };
  if (e.code === 'BracketRight' || e.key === ']') return { type: 'next' };
  if (e.key === '?' || e.key === '؟' || (e.code === 'Slash' && e.shiftKey)) return { type: 'help' };
  return null;
}

/**
 * خطوة السهم في مجموعة اختيار باتجاه الصفحة: في العربية اليسار إلى التالي واليمين إلى السابق، وأسفل وأعلى كما هما.
 * @param {string} key @param {boolean} [rtl] @returns {1|-1|'first'|'last'|0}
 */
export function arrowStep(key, rtl = true) {
  if (key === 'ArrowDown') return 1;
  if (key === 'ArrowUp') return -1;
  if (key === 'ArrowLeft') return rtl ? 1 : -1;
  if (key === 'ArrowRight') return rtl ? -1 : 1;
  if (key === 'Home') return 'first';
  if (key === 'End') return 'last';
  return 0;
}

// ── صفحة القرار ورابطها من البريد ──
/** مسار صفحة القرار في بوابة الخبير، مصدر واحد للبوابة (xp-route.js) وللبريد (capstone.ts) @param {string} pid */
export const decisionPath = (pid) => `/x/c/${encodeURIComponent(String(pid || ''))}`;
/** مسار قرار بطاقة المبادرة بمعرّف تسليمها، مصدر واحد للبوابة (xp-route.js) ولبريد البطاقة (model-digest.ts وexpert-daily.ts) @param {string} sid */
export const cardPath = (sid) => `/x/g/${encodeURIComponent(String(sid || ''))}`;
/** الوثيقة التالية في قائمة المستشار بعد الحالية (الأقدم أولًا كما يرتبها الخادم)، أو null @param {string[]} ids @param {string} cur */
export function nextInQueue(ids, cur) {
  const list = (ids || []).filter(Boolean);
  if (!list.length) return null;
  const i = list.indexOf(cur);
  const rest = i < 0 ? list : [...list.slice(i + 1), ...list.slice(0, i)];
  return rest.find((x) => x !== cur) || null;
}
