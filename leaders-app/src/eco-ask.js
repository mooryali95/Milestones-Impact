// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: القادة مصدر للعبور الذي تبدؤه الوجهة (المرحلة 5ب، محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// بمواصفة الأدوات نفسها (SSPDF/src/lib/ecoSso.js · takeEcoHop وconsumeEcoHop، جهة المصدر):
//   أ) القادة يفتح الأداة على «#eco-go=leaders» بلا تذكرة (eco-cross.js).
//   ب) الأداة تولّد سرًّا يبقى في متصفحها، وتعيده إلى هنا على «#eco-ask=<الأداة>&c=<بصمة السر>».
//   ج) هنا: يُمسح الطلب من العنوان قبل أول رسم، وبجلسة المشارك وعضويته تُطلب تذكرة مربوطة بالبصمة (eco.ticket)،
//      ويُوجَّه المتصفح إلى عنوان الأداة الذي يعيده الخادم على «#eco=<تذكرة>». العنوان من الخادم وحده، لا من الرابط.
// القادة لا يصدر التذكرة إلا لطلب بدأ من ضغطة في لوحته: نيّة العبور (eco-cross.js · saveEcoIntent) تُقرأ وتُحذف هنا أولًا،
// لمرة واحدة أيًّا كانت النتيجة. بلا نيّة حديثة للأداة نفسها: لا إطار ولا طلب من الخادم ولا كلمة، والإقلاع المعتاد.
// بنيّة صالحة: بلا جلسة يكمل إقلاعه بلا كلمة، وعند تعذّر الإصدار (حساب تجريبي، غير عضو، غير مستحق، عطل) ينفتح الإطار
// بحركته المعتادة ثم يُقال السبب: جملة الخادم إن أجاب بها، وإلا الجملة العامة (takeEcoNotice وonEcoNotice، يعرضها App.jsx).
// توجيه واحد على الأكثر في تحميل الصفحة، ومحاولة واحدة بلا إعادة.
import { send, session } from './api.js';
import { ECO_CROSS_FAIL, takeEcoIntent } from './eco-cross.js';
import { holdEcoTheme, openEcoFrame, paintEcoFrame, restoreEcoTheme } from './eco-frame.js';

export const ECO_ASK_TIMEOUT = 4000;
export const ECO_ASK_LEAVE_MS = 6000; // إن لم تغادر الصفحة بعد التوجيه يُزال الإطار ويبقى القادة كما هو
const HOME = 'leaders';
const APP_RE = /^[a-z][a-z0-9_]{1,30}$/;
const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;
const TICKET_RE = /^[A-Za-z0-9_-]{43}$/;
const httpsUrl = (u) => (typeof u === 'string' && /^https:\/\/[^/#?\s]+/.test(u) ? u.replace(/#.*$/, '') : null);

// يفصل طلب العبور «eco-ask=<الأداة>&c=<البصمة>» عن بقية جزء #. الفاسد الشكل يُمسح ولا يُستعمل، و«c» لا تُمسح إلا معه.
// الطلب المكرر، أو المجتمع مع «eco-go=»، فاسد. و«eco-go=» وحده ليس للقادة (ليس وجهة عبور) فيبقى كما هو
export function takeEcoAsk(hash) {
  const parts = String(hash || '').replace(/^#/, '').split('&').filter(Boolean);
  const val = (p, k) => { try { return decodeURIComponent(p.slice(k.length)); } catch { return ''; } };
  const asking = parts.some((p) => p.startsWith('eco-ask='));
  if (!asking) return { app: null, challenge: null, found: false, rest: parts.join('&') };
  let app = null, challenge = null, n = 0, cs = 0;
  const rest = parts.filter((p) => {
    if (p.startsWith('eco-ask=')) { app = val(p, 'eco-ask='); n += 1; return false; }
    if (p.startsWith('eco-go=')) { n += 1; return false; }
    if (p.startsWith('c=')) { challenge = val(p, 'c='); cs += 1; return false; }
    return true;
  });
  const ok = n === 1 && cs === 1 && APP_RE.test(app || '') && app !== HOME && CHALLENGE_RE.test(challenge || '');
  return { app: ok ? app : null, challenge: ok ? challenge : null, found: true, rest: rest.join('&') };
}

// لون شريط المتصفح يعود مع زوال الإطار (eco-frame.js · restoreEcoTheme)
const dropFrame = (layer) => { try { if (layer) restoreEcoTheme(layer.ownerDocument); layer?.remove(); } catch { /* لا شيء يُزال */ } };

let _ask = null;
let _frame = null;
let _left = false; // توجيه واحد على الأكثر في تحميل الصفحة

// سطر تعذّر الإصدار: يُحفظ بعد زوال الإطار ويُؤخذ مرة واحدة. onEcoNotice يُبلَّغ حين يُحفظ، ويعيد دالة تلغي التبليغ
const NOTICE_MAX = 200;
let _notice = null;
const _heard = new Set();
export function takeEcoNotice() {
  const m = _notice;
  _notice = null;
  return m;
}
export function onEcoNotice(fn) {
  _heard.add(fn);
  return () => { _heard.delete(fn); };
}
const tell = (m) => { _notice = m; for (const fn of [..._heard]) { try { fn(); } catch { /* مستمع لا يُسقط الإقلاع */ } } };

// يُستدعى عند تحميل الوحدة قبل أول رسم (main.jsx): يمسح الطلب من العنوان، ويأخذ نيّة العبور ويحذفها. وإن صحّ شكله وكانت
// النيّة صالحة وفي الجهاز جلسة مشارك يرسم إطار العبور فوق الصفحة فلا يرى العابر شاشة القادة تومض. يعيد true إن صحّ الطلب
export function stashEcoAsk(win = window, { token = () => session.get(), now = () => Date.now() } = {}) {
  let got;
  try { got = takeEcoAsk(win.location.hash); } catch { return false; }
  if (!got.found) return false;
  try {
    const l = win.location;
    win.history.replaceState(win.history.state, '', l.pathname + l.search + (got.rest ? `#${got.rest}` : ''));
  } catch { /* بيئة بلا history */ }
  if (!got.app || _left) return false;
  _ask = { app: got.app, challenge: got.challenge, meant: takeEcoIntent(win, got.app, now()) };
  if (_ask.meant && token()) { _frame = paintEcoFrame(win.document); if (_frame) holdEcoTheme(win.document); }
  return true;
}

const NET = { net: { timeout: ECO_ASK_TIMEOUT, budget: 0 } };
// send لا call: جلسة منتهية هنا لا تُخرج أحدًا، فالإقلاع المعتاد (App.jsx · me) هو من يعالجها برسالته
const viaSession = (action, body, opts) => send(action, session.get(), body, opts);

// يعيد: none بلا طلب · stay يكمل القادة إقلاعه (بلا نيّة صالحة، بلا جلسة، تعذّر الإصدار) · left وُجّه المتصفح إلى الأداة.
// لا يرمي. عند left يبقى الإطار إلى أن تغادر الصفحة، وإن بقيت بعد المهلة (متصفح منع التوجيه) يُزال.
// عند stay ينفتح الإطار بحركته المعتادة لا بقطع، وبعد زواله يُحفظ سطر التعذّر إن كان.
// الحساب التجريبي وغير العضو يرفضهما الخادم في إصدار التذكرة نفسه، فلا يُسأل عن الحال قبله
export async function consumeEcoAsk({ win = window, ask = viaSession, token = () => session.get(),
  sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), leaveMs = ECO_ASK_LEAVE_MS, setTimer = setTimeout } = {}) {
  const hop = _ask, frame = _frame;
  _ask = null; _frame = null;
  if (!hop || _left) { dropFrame(frame); return 'none'; }
  let left = false, why = null;
  // رفض الخادم بجوابه يُقال بجملته. الانقطاع والمهلة والرد غير الصالح بالجملة العامة
  const unsent = (r) => {
    const m = r && r.success === false && r.code !== 'network' && typeof r.message === 'string' ? r.message.trim().slice(0, NOTICE_MAX) : '';
    why = m || ECO_CROSS_FAIL;
    return 'stay';
  };
  try {
    if (!hop.meant || !token()) return 'stay';
    let r = null;
    try { r = await ask('eco.ticket', { app: hop.app, challenge: hop.challenge }, NET); } catch { return unsent(null); }
    const dest = r && r.success === true && TICKET_RE.test(r.ticket || '') ? httpsUrl(r.url) : null;
    if (!dest) return unsent(r);
    if (_left) return 'stay';
    _left = true; left = true;
    win.location.replace(`${dest}#eco=${r.ticket}`);
    return 'left';
  } catch { return 'stay'; } finally {
    if (!left) openEcoFrame(frame, { win, setTimer, after: () => { if (why) tell(why); } });
    else Promise.resolve().then(() => sleep(leaveMs)).then(() => dropFrame(frame)).catch(() => {});
  }
}

// للاختبار
export const _resetEcoAsk = () => { _ask = null; dropFrame(_frame); _frame = null; _left = false; _notice = null; _heard.clear(); };
