// ════════════════════════════════════════════════════════════════
// المنظومة في تطبيق القادة: القادة مصدر للعبور الذي تبدؤه الوجهة (المرحلة 5ب، محض، بلا واجهة)
// ════════════════════════════════════════════════════════════════
// بمواصفة الأدوات نفسها (SSPDF/src/lib/ecoSso.js · takeEcoHop وconsumeEcoHop، جهة المصدر):
//   أ) القادة يفتح الأداة على «#eco-go=leaders» بلا تذكرة (eco-cross.js).
//   ب) الأداة تولّد سرًّا يبقى في متصفحها، وتعيده إلى هنا على «#eco-ask=<الأداة>&c=<بصمة السر>».
//   ج) هنا: يُمسح الطلب من العنوان قبل أول رسم، وبجلسة المشارك وعضويته تُطلب تذكرة مربوطة بالبصمة (eco.ticket)،
//      ويُوجَّه المتصفح إلى عنوان الأداة الذي يعيده الخادم على «#eco=<تذكرة>». العنوان من الخادم وحده، لا من الرابط.
// بلا جلسة، أو لحساب تجريبي أو غير عضو، أو عند تعذّر الإصدار: يُزال الإطار ويكمل القادة إقلاعه المعتاد بلا كلمة.
// توجيه واحد على الأكثر في تحميل الصفحة، ومحاولة واحدة بلا إعادة.
import { send, session } from './api.js';
import { paintEcoFrame } from './eco-frame.js';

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

const dropFrame = (layer) => { try { layer?.remove(); } catch { /* لا شيء يُزال */ } };

let _ask = null;
let _frame = null;
let _left = false; // توجيه واحد على الأكثر في تحميل الصفحة

// يُستدعى عند تحميل الوحدة قبل أول رسم (main.jsx): يمسح الطلب من العنوان، وإن صحّ شكله وفي الجهاز جلسة مشارك
// يرسم إطار العبور فوق الصفحة فلا يرى العابر شاشة القادة تومض. يعيد true إن صحّ الطلب
export function stashEcoAsk(win = window, { token = () => session.get() } = {}) {
  let got;
  try { got = takeEcoAsk(win.location.hash); } catch { return false; }
  if (!got.found) return false;
  try {
    const l = win.location;
    win.history.replaceState(win.history.state, '', l.pathname + l.search + (got.rest ? `#${got.rest}` : ''));
  } catch { /* بيئة بلا history */ }
  if (!got.app || _left) return false;
  _ask = { app: got.app, challenge: got.challenge };
  if (token()) _frame = paintEcoFrame(win.document);
  return true;
}

const NET = { net: { timeout: ECO_ASK_TIMEOUT, budget: 0 } };
// send لا call: جلسة منتهية هنا لا تُخرج أحدًا، فالإقلاع المعتاد (App.jsx · me) هو من يعالجها برسالته
const viaSession = (action, body, opts) => send(action, session.get(), body, opts);

// يعيد: none بلا طلب · stay يكمل القادة إقلاعه (بلا جلسة، تجريبي، غير عضو، تعذّر الإصدار) · left وُجّه المتصفح إلى الأداة.
// لا يرمي. عند left يبقى الإطار إلى أن تغادر الصفحة، وإن بقيت بعد المهلة (متصفح منع التوجيه) يُزال
export async function consumeEcoAsk({ win = window, ask = viaSession, token = () => session.get(),
  sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), leaveMs = ECO_ASK_LEAVE_MS } = {}) {
  const hop = _ask, frame = _frame;
  _ask = null; _frame = null;
  if (!hop || _left) { dropFrame(frame); return 'none'; }
  let left = false;
  try {
    if (!token()) return 'stay';
    // الحساب التجريبي ومن ليس عضوًا لا تُطلب لهما تذكرة: حال المنظومة من الخادم (eco.state) تقول ذلك
    const st = await ask('eco.state', {}, NET);
    if (!st || st.success !== true || st.ready !== true || st.member !== true) return 'stay';
    const r = await ask('eco.ticket', { app: hop.app, challenge: hop.challenge }, NET);
    const dest = r && r.success === true && TICKET_RE.test(r.ticket || '') ? httpsUrl(r.url) : null;
    if (!dest || _left) return 'stay';
    _left = true; left = true;
    win.location.replace(`${dest}#eco=${r.ticket}`);
    return 'left';
  } catch { return 'stay'; } finally {
    if (!left) dropFrame(frame);
    else Promise.resolve().then(() => sleep(leaveMs)).then(() => dropFrame(frame)).catch(() => {});
  }
}

// للاختبار
export const _resetEcoAsk = () => { _ask = null; dropFrame(_frame); _frame = null; _left = false; };
