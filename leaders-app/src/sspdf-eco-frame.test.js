// لحظة العبور الواحدة في SSPDF (SSPDF/src/lib/ecoFrame.js): الإطار نفسه في التبويب المغادر وعند الوصول، بلا كلمة ولا سكربت،
// يبقى 400 على الأقل و8000 على الأكثر ثم ينفتح ويزول. وحال العبور من ecoSso.js. الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { ECO_EARLY_CLASS, ECO_FRAME_BG, ECO_FRAME_CSS, ECO_FRAME_MAX, ECO_FRAME_MIN, ecoFrameHold, endEcoEarly, openEcoFrame, paintEcoFrame, paintEcoTab } from '../../SSPDF/src/lib/ecoFrame.js';
import { hubCross } from '../../SSPDF/src/lib/ecoHub.js';

const T = 'A'.repeat(43);
const page = () => new JSDOM('<!doctype html><html><head></head><body><div id="root"></div></body></html>').window;
// مؤقّتات محقونة: الوقت يُقدَّم باليد فلا ينتظر الاختبار شيئًا
function clock() {
  let t = 0, id = 0;
  const q = new Map();
  return { now: () => t, setTimer: (fn, ms) => { id += 1; q.set(id, { fn, at: t + ms }); return id; }, clearTimer: (i) => { q.delete(i); },
    tick(ms) { t += ms; for (const [i, x] of [...q]) if (x.at <= t && q.delete(i)) x.fn(); }, pending: () => q.size };
}
const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

describe('SSPDF: لحظة العبور الواحدة', () => {
  it('المغادرة: الإطار يُرسم في التبويب بلا نص ولا سكربت', () => {
    const doc = page().document;
    doc.body.textContent = '';
    const layer = paintEcoTab({ document: doc });
    expect(doc.title).toBe('Milestone Impact');
    expect(doc.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#061318');
    expect(doc.documentElement.style.background).toMatch(/6, 19, 24|#061318/i);
    expect(doc.body.style.background).toMatch(/6, 19, 24|#061318/i);
    expect(doc.querySelectorAll('.eco-frame').length).toBe(1);
    expect([layer.children.length, layer.children[0].tagName, layer.getAttribute('aria-hidden')]).toEqual([1, 'I', 'true']);
    expect(doc.body.textContent.trim()).toBe('');
    expect(doc.querySelectorAll('style').length).toBe(1);
    expect(doc.querySelector('style').textContent).toBe(ECO_FRAME_CSS);
    expect(doc.querySelectorAll('script').length).toBe(0);
  });
  it('تبويب محجوب أو لا يُوصل إليه: لا رمي ولا تغيير', () => {
    expect(paintEcoTab(null)).toBe(null);
    expect(paintEcoTab({})).toBe(null);
    expect(paintEcoTab({ get document() { throw new Error('cross-origin'); } })).toBe(null);
    expect(paintEcoFrame(null)).toBe(null);
  });
  it('العبور يرسم التبويب قبل وصول التذكرة، والفشل يغلقه كما كان', async () => {
    const mk = (reply) => {
      const log = { replaced: [], closed: 0, framesAtFetch: -1 };
      const tab = { document: page().document, opener: {}, close: () => { log.closed += 1; }, location: { replace: (u) => log.replaced.push(u) } };
      const client = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } };
      const fetchImpl = async () => { log.framesAtFetch = tab.document.querySelectorAll('.eco-frame').length; return { json: async () => reply }; };
      return { log, tab, client, opts: { fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON', win: { open: () => tab, location: { assign: () => {} } } } };
    };
    const a = mk({ success: true, ticket: T, url: 'https://planner.example/' });
    expect(await hubCross(a.client, { key: 'planner' }, a.opts)).toEqual({ ok: true });
    expect([a.log.framesAtFetch, a.tab.opener, a.log.replaced]).toEqual([1, null, ['https://planner.example/#eco=' + T]]);
    const b = mk({ success: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect(await hubCross(b.client, { key: 'planner' }, b.opts)).toEqual({ ok: false, message: 'هذه الأداة ليست مفتوحة لك بعد' });
    expect([b.log.framesAtFetch, b.log.closed, b.log.replaced.length]).toEqual([1, 1, 0]);
    // تبويب محجوب (null): العبور في النافذة نفسها كما كان
    const c = mk({ success: true, ticket: T, url: 'https://planner.example/' });
    const assigned = [];
    c.opts.win = { open: () => null, location: { assign: (u) => assigned.push(u) } };
    expect(await hubCross(c.client, { key: 'planner' }, c.opts)).toEqual({ ok: true });
    expect(assigned).toEqual(['https://planner.example/#eco=' + T]);
  });
  it('قيم الإطار: بترولي ومعيّن 10 ووهج 26 يتنفس وحده، ويعمق مرة بعد 3 ثوانٍ', () => {
    const css = ECO_FRAME_CSS;
    expect(css).toContain('.eco-frame{position:fixed;inset:0;z-index:2147483647;');
    expect(css).toContain('background:#061318');
    expect(css).toContain('.eco-frame i{grid-area:1/1;width:10px;height:10px;rotate:45deg;background:#C79A4B}');
    expect(css).toContain('width:26px;height:26px;border-radius:50%;background:radial-gradient(closest-side,rgba(199,154,75,.5),rgba(199,154,75,0))');
    expect(css).toContain('.eco-frame::before{animation:eco-frame-breath 4s cubic-bezier(.4,0,.2,1) infinite alternate,eco-frame-deepen .8s cubic-bezier(.2,0,0,1) 3s forwards}');
    expect(css).toContain('@keyframes eco-frame-breath{from{opacity:.3;scale:.8}to{opacity:.9;scale:1.2}}');
    expect(css).toContain('.eco-frame.is-open i{animation:eco-frame-open .6s cubic-bezier(.05,.7,.1,1) forwards}');
    expect(css).toContain('@keyframes eco-frame-open{to{scale:2.4;opacity:0}}');
    expect(css).toContain('.eco-frame.is-open{animation:eco-frame-out .45s linear .15s forwards}');
    expect(css).toContain('.eco-frame.is-open{pointer-events:none}');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.eco-frame.is-open{animation:eco-frame-out .2s linear forwards}');
    expect(reduced).not.toMatch(/breath|deepen|eco-frame-open/);
    expect(css).not.toMatch(/content:"[^"]/);
    expect(css).not.toMatch(/[؀-ۿ]/);
  });
  it('الوصول بلا وميض أبيض: ملف مبكر من الموقع نفسه يلوّن الخلفية من أول رسم، للعابر وحده، ولا تعلق فئته', () => {
    const code = read('SSPDF/public/eco-arrive.js');
    // يُشغَّل الملف نفسه في صفحة: العنوان والمؤقّت محقونان
    const run = (hash) => {
      const win = page(), timers = [];
      new Function('location', 'document', 'setTimeout', code)({ hash }, win.document, (fn, ms) => timers.push({ fn, ms }));
      return { root: win.document.documentElement, timers, win };
    };
    for (const h of [`#eco=${T}`, '#eco-go=leaders', '#eco-ask=planner.abc']) {
      const r = run(h);
      expect(r.root.classList.contains(ECO_EARLY_CLASS), h).toBe(true);
      // مهلة واحدة لا تزيد على أقصى بقاء الإطار، وبعدها تزول الفئة ولو لم تصل الحزمة
      expect(r.timers.length).toBe(1);
      expect(r.timers[0].ms).toBeLessThanOrEqual(ECO_FRAME_MAX);
      r.timers[0].fn();
      expect(r.root.classList.contains(ECO_EARLY_CLASS)).toBe(false);
    }
    for (const h of ['', '#', '#eco', '#project=1', '#x&eco=1', '#eco-other=1', '#ECO=1']) {
      const r = run(h);
      expect([r.root.className, r.timers.length], h).toEqual(['', 0]);
    }
    // صفحة لا يُوصل إلى مستندها: لا يرمي
    expect(() => new Function('location', 'document', 'setTimeout', code)({ hash: '#eco=x' }, null, () => {})).not.toThrow();
    // الحزمة تزيلها في كل حال، قبل React
    const r = run('#eco-go=leaders');
    endEcoEarly(r.win);
    expect(r.root.classList.contains(ECO_EARLY_CLASS)).toBe(false);
    expect(() => endEcoEarly(null)).not.toThrow();
    const main = read('SSPDF/src/main.jsx');
    expect(main).toMatch(/mountEcoArrival\(window\);\n[^\n]*\nendEcoEarly\(window\);/);
    expect(main.indexOf('endEcoEarly(window);')).toBeLessThan(main.indexOf('createRoot('));
    // الربط: سكربت من الموقع نفسه في الرأس قبل الحزمة (السياسة تمنع المضمَّن وتسمح بالنمط المضمَّن)، ولون الإطار نفسه
    const html = read('SSPDF/index.html'), headers = read('SSPDF/public/_headers');
    expect(html).toContain('<script src="/eco-arrive.js"></script>');
    expect(html.indexOf('/eco-arrive.js')).toBeLessThan(html.indexOf('</head>'));
    expect(html.indexOf('/eco-arrive.js')).toBeLessThan(html.indexOf('/src/main.jsx'));
    expect(html).toContain(`html.${ECO_EARLY_CLASS}, html.${ECO_EARLY_CLASS} body { background: ${ECO_FRAME_BG}; }`);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(headers).toMatch(/script-src 'self'[ ;]/);
    expect(headers).toMatch(/style-src 'self' 'unsafe-inline'/);
    expect(code).toContain(`"${ECO_EARLY_CLASS}"`);
    expect(code).not.toMatch(/fetch|XMLHttpRequest|localStorage|sessionStorage|cookie|innerHTML/);
  });
  it('البقاء: لا ينفتح قبل 400، وينفتح مرة واحدة', () => {
    const c = clock();
    const reveal = vi.fn();
    const h = ecoFrameHold({ ...c, reveal });
    c.tick(100); h.release(); h.release();
    c.tick(299);
    expect(reveal).toHaveBeenCalledTimes(0);
    c.tick(1);
    expect(reveal).toHaveBeenCalledTimes(1);
    h.release(); c.tick(ECO_FRAME_MAX);
    expect([reveal.mock.calls.length, c.pending(), ECO_FRAME_MIN]).toEqual([1, 0, 400]);
    // من تأخر عن الحد الأدنى ينفتح فورًا
    const late = vi.fn();
    const g = ecoFrameHold({ ...c, reveal: late });
    c.tick(900); g.release(); c.tick(0);
    expect(late).toHaveBeenCalledTimes(1);
  });
  it('الحد الأقصى 8000 يفتح وحده أيًّا كان الحال', () => {
    const c = clock();
    const reveal = vi.fn();
    const h = ecoFrameHold({ ...c, reveal });
    c.tick(7999);
    expect(reveal).toHaveBeenCalledTimes(0);
    c.tick(1);
    expect(reveal).toHaveBeenCalledTimes(1);
    h.release(); c.tick(1000);
    expect([reveal.mock.calls.length, c.pending(), ECO_FRAME_MAX]).toEqual([1, 0, 8000]);
  });
  it('الانفتاح يزيل الطبقة من المستند: بعد 600، أو 200 بحركة مخففة', () => {
    for (const [reduce, ms] of [[false, 600], [true, 200]]) {
      const win = page();
      win.matchMedia = () => ({ matches: reduce });
      const c = clock();
      const layer = paintEcoFrame(win.document);
      openEcoFrame(layer, { win, setTimer: c.setTimer });
      expect(layer.classList.contains('is-open')).toBe(true);
      c.tick(ms - 1);
      expect(win.document.querySelectorAll('.eco-frame').length).toBe(1);
      c.tick(1);
      expect(win.document.querySelectorAll('.eco-frame').length).toBe(0);
    }
    expect(() => openEcoFrame(null)).not.toThrow();
  });
  it('after: يُستدعى مرة واحدة بعد زوال الطبقة لا قبله، وفورًا إن لم تكن طبقة', () => {
    const win = page();
    const c = clock();
    const after = vi.fn();
    openEcoFrame(paintEcoFrame(win.document), { win, setTimer: c.setTimer, after });
    c.tick(599);
    expect(after).not.toHaveBeenCalled();
    c.tick(1);
    expect([after.mock.calls.length, win.document.querySelectorAll('.eco-frame').length]).toEqual([1, 0]);
    const now = vi.fn();
    openEcoFrame(null, { after: now });
    expect(now).toHaveBeenCalledTimes(1);
  });
  it('الوصول مع after: بلا إطار يُقال عند release، وبإطار بعد زواله، ومرة واحدة في الحالين', async () => {
    vi.resetModules();
    let frame = await import('../../SSPDF/src/lib/ecoFrame.js');
    const none = vi.fn();
    frame.releaseEcoArrival({ after: none });
    frame.releaseEcoArrival({ after: none });
    expect(none).toHaveBeenCalledTimes(1);
    vi.resetModules();
    frame = await import('../../SSPDF/src/lib/ecoFrame.js');
    const win = page();
    const c = clock();
    const after = vi.fn();
    frame.mountEcoArrival(win, c);
    frame.releaseEcoArrival({ after });
    c.tick(400); c.tick(599);
    expect([after.mock.calls.length, win.document.querySelectorAll('.eco-frame').length]).toEqual([0, 1]);
    c.tick(1);
    expect([after.mock.calls.length, win.document.querySelectorAll('.eco-frame').length]).toEqual([1, 0]);
    frame.releaseEcoArrival({ after });
    expect(after).toHaveBeenCalledTimes(1);
    // الحد الأقصى فتح الإطار قبل release: ما يُقال يُقال عند release
    vi.resetModules();
    frame = await import('../../SSPDF/src/lib/ecoFrame.js');
    const w2 = page(), c2 = clock(), late = vi.fn();
    frame.mountEcoArrival(w2, c2);
    c2.tick(8000); c2.tick(600);
    expect(w2.document.querySelectorAll('.eco-frame').length).toBe(0);
    frame.releaseEcoArrival({ after: late });
    expect(late).toHaveBeenCalledTimes(1);
  });
  it('الوصول: يُركَّب قبل React، وينفتح حين يُعرف حال الدخول', async () => {
    vi.resetModules();
    const frame = await import('../../SSPDF/src/lib/ecoFrame.js');
    const win = page();
    const c = clock();
    expect(() => frame.releaseEcoArrival()).not.toThrow();
    expect(frame.mountEcoArrival(win, c)).toBe(true);
    expect(frame.mountEcoArrival(win, c)).toBe(true);
    expect(win.document.querySelectorAll('body > .eco-frame').length).toBe(1);
    frame.releaseEcoArrival();
    c.tick(399);
    expect(win.document.querySelector('.eco-frame').classList.contains('is-open')).toBe(false);
    c.tick(1);
    expect(win.document.querySelector('.eco-frame').classList.contains('is-open')).toBe(true);
    c.tick(600);
    expect([win.document.querySelectorAll('.eco-frame').length, c.pending()]).toEqual([0, 0]);
  });
});

describe('SSPDF: حال العبور لمن يرسم', () => {
  const env = (hash, { redeem, verify, session = null } = {}) => {
    const win = { location: { hash, pathname: '/', search: '' }, history: { state: null, replaceState: () => {} } };
    const client = { auth: { getSession: async () => ({ data: { session } }), verifyOtp: async () => verify || { data: { session: { user: {} } }, error: null } } };
    const fetchImpl = async () => ({ json: async () => redeem || { success: true, ok: true, token_hash: 'TH' } });
    return { client, opts: { win, fetchImpl, url: 'https://proj.supabase.co/', key: 'ANON' } };
  };
  const fresh = async () => { vi.resetModules(); return import('../../SSPDF/src/lib/ecoSso.js'); };

  it('النتيجة: none بلا تذكرة، ok بالدخول، kept بجلسة قائمة، failed بما سواها', async () => {
    let sso = await fresh();
    expect(sso.ecoOutcome()).toBe('none');
    let e = env('#p=1');
    expect(await sso.consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(sso.ecoOutcome()).toBe('none');

    e = env('#eco=' + T);
    expect(await sso.consumeEcoSso(e.client, e.opts)).toBe(true);
    expect(sso.ecoOutcome()).toBe('ok');
    // نداء ثانٍ بلا تذكرة لا يمحو النتيجة
    expect(await sso.consumeEcoSso(e.client, { ...e.opts, stashed: true })).toBe(false);
    expect(sso.ecoOutcome()).toBe('ok');

    sso = await fresh();
    e = env('#eco=' + T, { session: { user: { id: 'u1' } } });
    expect(await sso.consumeEcoSso(e.client, e.opts)).toBe(false);
    expect(sso.ecoOutcome()).toBe('kept');

    const failures = [
      () => env('#eco=' + T, { redeem: { success: true, ok: false } }),
      () => env('#eco=' + T, { verify: { data: null, error: { message: 'x' } } }),
      () => env('#eco=bad'),
      () => { const x = env('#eco=' + T); x.opts.fetchImpl = async () => { throw new TypeError('x'); }; return x; },
      () => { const x = env('#eco=' + T); x.client = null; return x; },
    ];
    for (const make of failures) {
      sso = await fresh();
      e = make();
      expect(await sso.consumeEcoSso(e.client, e.opts)).toBe(false);
      expect(sso.ecoOutcome()).toBe('failed');
      expect(sso.ecoRedeeming()).toBe(false);
    }
  });
  it('علامة الاستبدال صحيحة أثناءه وحده، ومن اللحظة نفسها', async () => {
    const sso = await fresh();
    expect(sso.ecoRedeeming()).toBe(false);
    const e = env('#eco=' + T);
    const seen = [];
    let gate;
    const held = new Promise((r) => { gate = r; });
    e.opts.fetchImpl = async () => { seen.push(sso.ecoRedeeming()); await held; return { json: async () => ({ success: true, ok: true, token_hash: 'TH' }) }; };
    e.client.auth.verifyOtp = async () => { seen.push(sso.ecoRedeeming()); return { data: { session: { user: {} } }, error: null }; };
    const going = sso.consumeEcoSso(e.client, e.opts);
    expect(sso.ecoRedeeming()).toBe(true);
    gate();
    expect(await going).toBe(true);
    expect(seen).toEqual([true, true]);
    expect(sso.ecoRedeeming()).toBe(false);
    // بلا تذكرة لا استبدال
    const n = env('#p=1');
    const idle = sso.consumeEcoSso(n.client, n.opts);
    expect(sso.ecoRedeeming()).toBe(false);
    await idle;
    // والمهلة تنهيه
    const t = env('#eco=' + T);
    t.opts.fetchImpl = () => new Promise(() => {});
    expect(await sso.consumeEcoSso(t.client, { ...t.opts, timeoutMs: 15 })).toBe(false);
    expect([sso.ecoRedeeming(), sso.ecoOutcome()]).toEqual([false, 'failed']);
  });
  it('الربط: الإطار قبل React، وشاشة الدخول لا تومض، والفشل سطر واحد، والمعيّن ينبض بلا كلمة', () => {
    const main = read('SSPDF/src/main.jsx');
    expect(main).toContain('const ecoHop = stashEcoHop(window);');
    expect(main).toContain('if (stashEcoTicket(window) || ecoHop) mountEcoArrival(window);');
    // طلب العبور يُلتقط قبل التذكرة: من جاء بالاثنين فالتذكرة أولى
    expect(main.indexOf('stashEcoHop(window)')).toBeLessThan(main.indexOf('stashEcoTicket(window)'));
    expect(main.indexOf('mountEcoArrival(window)')).toBeLessThan(main.indexOf('createRoot('));
    const app = read('SSPDF/src/App.jsx');
    expect(app).toContain('else if (ecoRedeeming()) return;');
    expect(app).toContain('if (ecoOutcome() === "failed") setAuthError("تعذّر الدخول من المنظومة، ادخل بالرمز");');
    // الإطار يبقى في كل محطة: لا ينفتح قبل أن يستقر العبور، والمغادر لا يرى شاشة الدخول إلا إن بقيت الصفحة بعد المهلة
    expect(app).toContain('if (authState === "checking" || !ecoSettled) return;');
    // وسطر تعذّر الإصدار عند المصدر يُقال بعد زوال الإطار: سطر شاشة الدخول، أو السطر الهادئ لمن هو داخل (sspdf-eco-notice.test.js)
    expect(app).toContain('releaseEcoArrival({ after: () => { const m = takeEcoNotice(); if (!m) return; if (ready) showEcoNotice(m); else setAuthError(m); } });');
    expect(app).toContain('consumeEcoHop(supabase, { stashed: true }).catch(() => "none").then((hop) => (hop === "left" ? ecoLinger() : null))');
    expect(app).toContain('.finally(() => setEcoSettled(true));');
    // المعيّن ينبض بفئة is-crossing، والنص في منطقة حالة مخفية وحدها (lib/ecoHub.js يبنيهما، واختبارهما في sspdf-eco-panel.test.js)
    const hub = read('SSPDF/src/lib/ecoHub.js');
    expect(hub).toContain('if (btn) btn.classList.toggle("is-crossing", on);');
    expect(hub).toContain('if (live) live.textContent = on ? ECO_TEXT.crossing : "";');
    expect(hub.match(/جارٍ العبور/g).length).toBe(1);
    expect(read('SSPDF/src/components/EcoHub.jsx')).toContain('mountEcoHub(host.current, client)');
    const css = read('SSPDF/src/index.css');
    expect(css).toContain('.eco-door.is-crossing::before{opacity:1;scale:1.9;animation:none}');
    expect(css).toContain('.eco-door.is-crossing::before{animation:eco-cross .6s cubic-bezier(.4,0,.2,1) infinite alternate}');
    expect(css).toContain('@keyframes eco-cross{from{opacity:1;scale:1.4}to{opacity:1;scale:1.9}}');
  });
});
