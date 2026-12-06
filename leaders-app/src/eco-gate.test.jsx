// بوابة المنظومة في القادة بمواصفة الأدوات (EcoGate.jsx): لوحة الأدوات («أنت هنا» أولًا، والاسم اللاتيني معزول، والمصفوفة هادئة
// أخيرًا، والأسهم وEscape)، والعبور (نبض المعيّن ونص القارئ الآلي وجملة الفشل)، ومشهد الدخول (كامل في أول مرة ثم مضغوط
// بمعامل واحد، ويُتخطى بEscape أو بضغطة، ومع تخفيف الحركة بلا مشهد).
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ECO_EXIT_MS, ECO_HERE_NOTE, ECO_NOTE, SCENE_BASE_MS, SCENE_FULL_MS, SCENE_SHORT_MS, hubRows, markSceneSeen, sceneScale, sceneSeen } from './eco.js';
import { ECO_EXIT_MS as TOOL_EXIT_MS, ECO_TEXT } from '../../SSPDF/src/lib/ecoHub.js';

const call = vi.fn();
vi.mock('./api.js', () => ({ call: (...a) => call(...a) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const src = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const T = 'A'.repeat(43);
const APPS = [
  { key: 'matrix', name: 'المصفوفة', about: '', url: 'https://m', gate: 'subscription', sso: false },
  { key: 'leaders', name: 'القادة', about: '', url: 'https://l', gate: 'home', sso: false },
  { key: 'planner', name: 'المخطِّط', about: '', url: 'https://p', gate: 'program', sso: true },
  { key: 'sspdf', name: 'SSPDF', about: '', url: 'https://s', gate: 'program', sso: true, latin: true },
  { key: 'notes', name: 'المذكرات', about: '', url: 'https://n', gate: 'free', sso: false }];
const MEMBER = { success: true, ready: true, member: true, joined_at: '2026-11-20T08:00:00Z', eligible: true, found: {}, links: ['leaders', 'planner'], apps: APPS };
const ME = { participant: { full_name: 'سارة الأحمد' } };

// Web Animations غائبة عن jsdom: بديل يسجل كل حركة بمددها، وينتهي فورًا إلا ما أُمسك
let anims, reduced, root, doorBtn, closed, states;
const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
async function open(eco = MEMBER, me = ME) {
  const { default: EcoGate } = await import('./EcoGate.jsx');
  const host = document.createElement('div'); document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root.render(<EcoGate me={me} eco={eco} door={() => doorBtn.firstElementChild} onState={(s) => states.push(s)} onClose={() => { closed += 1; }} />); });
}
const $ = (q) => document.querySelector(q);
const $$ = (q) => [...document.querySelectorAll(q)];
const rows = () => $$('.eco-panel [role="menu"] > [role="menuitem"]');
const row = (k) => $(`.eco-panel [data-key="${k}"]`);
const key = (k, target = window) => act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });
const click = (n) => act(async () => { n.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const sceneCalls = () => anims.filter((a) => !a.skipFade).map((a) => ({ at: a.target.className?.baseVal ?? a.target.className, duration: a.opts.duration, delay: a.opts.delay }));

beforeEach(() => {
  anims = []; reduced = false; closed = 0; states = [];
  localStorage.clear(); call.mockReset();
  history.replaceState(null, '', '/');
  document.body.innerHTML = '<div id="root"></div><button class="eco-door" aria-label="منظومة Milestone Impact"><i></i></button>';
  doorBtn = $('.eco-door');
  window.matchMedia = (q) => ({ matches: reduced && /reduce/.test(q), addEventListener() {}, removeEventListener() {} });
  Element.prototype.scrollTo = () => {};
  Element.prototype.animate = function animate(frames, opts) {
    const a = { target: this, frames, opts, effect: { target: this }, paused: false, cancelled: false, finished: Promise.resolve(),
      skipFade: opts.duration === 200 && frames.length === 2 && frames[1].opacity === 0 && this.classList.contains('eco-intro') && !('offset' in frames[1]),
      pause() { a.paused = true; }, cancel() { a.cancelled = true; } };
    anims.push(a);
    return a;
  };
});
afterEach(async () => { if (root) await act(async () => { root.unmount(); }); root = null; vi.restoreAllMocks(); });

describe('لوحة الأدوات في صفحة المنظومة: مواصفة الأدوات', () => {
  beforeEach(() => { reduced = true; });
  it('الصفوف: القادة أولًا «أنت هنا»، ثم السجل بترتيبه، والمصفوفة هادئة أخيرًا، والحال كما هي', () => {
    const r = hubRows(MEMBER);
    expect(r.map((t) => t.key)).toEqual(['leaders', 'planner', 'sspdf', 'notes', 'matrix']);
    expect(r[0]).toMatchObject({ here: true, note: 'أنت هنا' });
    expect(r.map((t) => t.note).slice(1)).toEqual(['مفتوح لك', 'مفتوح لك', 'مفتوح لك', 'بعضوية المصفوفة']);
    expect(r[4]).toMatchObject({ quiet: true, open: false });
    // سجل لا يذكر القادة، وقائمة ما قبل السجل: الصف الحالي أول دائمًا، والاسم اللاتيني معزول
    expect(hubRows({ apps: [APPS[2]] }).map((t) => t.key)).toEqual(['leaders', 'planner']);
    expect(hubRows({}).map((t) => [t.key, t.latin])).toEqual([['leaders', false], ['planner', false], ['sspdf', true], ['matrix', false]]);
    expect(ECO_HERE_NOTE).toBe(ECO_TEXT.here);
  });
  it('الصف الحالي أول بمعيّن ممتلئ وaria-current ولا يُضغط، والبقية بحالها', async () => {
    await open();
    const list = $('.eco-panel [role="menu"]');
    expect(list.getAttribute('aria-label')).toBe(ECO_TEXT.label);
    expect(rows().map((n) => n.dataset.key)).toEqual(['leaders', 'planner', 'sspdf', 'notes', 'matrix']);
    const here = rows()[0];
    expect([here.tagName, here.getAttribute('aria-current'), here.getAttribute('aria-disabled'), here.className]).toEqual(['DIV', 'true', 'true', 'eco-row is-here']);
    expect(here.querySelector('.eco-name').textContent).toBe('القادة');
    expect(here.querySelector('.eco-sub').textContent).toBe('أنت هنا');
    expect(here.querySelector('i.eco-mark').getAttribute('aria-hidden')).toBe('true');
    // الشبكة: في كل معيّن رمز أداته (ومفتاح لا يعرفه الجدول بالمعيّن البسيط)، والحال بالشكل ومعها اسم للقارئ الآلي
    expect(rows().map((n) => n.querySelectorAll('i.eco-mark > svg[aria-hidden="true"] > path').length)).toEqual([2, 3, 5, 1, 4]);
    expect([row('sspdf').querySelector('svg').getAttribute('stroke-width'), row('sspdf').querySelector('svg path:last-child').getAttribute('stroke-width'), row('notes').querySelector('svg path').getAttribute('d')])
      .toEqual(['1.9', '1.5', 'M12 6l6 6-6 6-6-6z']);
    expect(rows().map((n) => n.getAttribute('aria-label'))).toEqual(['القادة، أنت هنا', 'المخطِّط، مفتوح لك', 'SSPDF، مفتوح لك', `${row('notes').querySelector('.eco-name').textContent}، مفتوح لك`, `${row('matrix').querySelector('.eco-name').textContent}، بعضوية المصفوفة`]);
    expect(row('planner').querySelector('.eco-sub').textContent).toBe('مفتوح لك');
    expect($('.eco-panel .eco-dia')).toBeNull();
    expect(rows().filter((n) => n.getAttribute('aria-current')).length).toBe(1);
    // التي تستقبل التذكرة زر، والتي تُفتح بدخولها رابط في تبويب جديد، وغير المفتوحة صف للاطلاع
    expect([row('planner').tagName, row('sspdf').tagName]).toEqual(['BUTTON', 'BUTTON']);
    expect([row('notes').tagName, row('notes').getAttribute('href'), row('notes').getAttribute('target'), row('notes').getAttribute('rel')]).toEqual(['A', 'https://n', '_blank', 'noopener noreferrer']);
    expect([row('matrix').tagName, row('matrix').getAttribute('aria-disabled'), row('matrix').className]).toEqual(['DIV', 'true', 'eco-row is-quiet is-off']);
    expect(row('matrix').querySelector('.eco-sub').textContent).toBe('بعضوية المصفوفة');
    // الاسم اللاتيني وحده معزول الاتجاه
    expect($$('.eco-panel bdi').map((b) => [b.textContent, b.getAttribute('lang')])).toEqual([['SSPDF', 'en']]);
    expect($('.eco-panel .eco-head').textContent).toBe('Milestone Impact');
    // «من أنا»: بلا بريد لا سطر
    expect($('.eco-panel .eco-who')).toBeNull();
    // ما للقادة وحده باقٍ: البطاقة والأعداد والخروج
    expect($$('.eco-ledger li b').map((b) => b.textContent)).toEqual(['2', '4', '5']);
    expect($('.eco-pass').textContent).toContain('سارة الأحمد');
    expect($$('.eco-foot button').map((b) => b.textContent)).toEqual(['الخروج من المنظومة']);
  });
  it('«من أنا»: سطر تحت رأس اللوحة ببريد الحساب الداخل، معزول الاتجاه', async () => {
    await open(MEMBER, { participant: { full_name: 'سارة الأحمد', email: 'sara@example.com' } });
    const who = $('.eco-panel .eco-who');
    expect(who.previousElementSibling.className).toBe('eco-head');
    expect(who.textContent).toBe('داخل بحساب sara@example.com');
    expect([who.hasAttribute('title'), who.querySelector('bdi').getAttribute('dir'), who.querySelector('bdi').textContent]).toEqual([false, 'ltr', 'sara@example.com']);
  });
  it('الأسهم وHome وEnd بين الصفوف التي تُضغط وحدها، وتدور عند الطرفين', async () => {
    await open();
    const list = $('.eco-panel [role="menu"]');
    const at = () => document.activeElement?.dataset?.key;
    row('planner').focus();
    await key('ArrowDown', list); expect(at()).toBe('sspdf');
    await key('ArrowDown', list); expect(at()).toBe('notes');
    await key('ArrowDown', list); expect(at()).toBe('planner');
    await key('ArrowUp', list); expect(at()).toBe('notes');
    await key('Home', list); expect(at()).toBe('planner');
    await key('End', list); expect(at()).toBe('notes');
    // الصفحة عربية: السهم الأيسر إلى التالية والأيمن إلى السابقة
    await key('Home', list);
    await key('ArrowLeft', list); expect(at()).toBe('sspdf');
    await key('ArrowRight', list); expect(at()).toBe('planner');
  });
  it('Escape يغلق: خروج بخفوت قصير ثم تُزال، والتركيز يعود إلى المعيّن', async () => {
    expect(ECO_EXIT_MS).toBe(TOOL_EXIT_MS);
    await open();
    expect(history.state?.eco).toBe(true);
    await key('Escape');
    expect($('.eco-root').className).toBe('eco-root is-leaving');
    expect(closed).toBe(0);
    await tick(ECO_EXIT_MS + 60);
    expect(closed).toBe(1);
    // إعادة التركيز عند الإغلاق في App.jsx، والخروج في الأنماط خفوت 100 مللي ثانية
    expect(src('leaders-app/src/App.jsx')).toContain('const closeEco = useCallback(() => { setEcoOpen(false); requestAnimationFrame(() => ecoDoor.current?.focus({ preventScroll: true })); }, []);');
    expect(src('leaders-app/src/eco.css')).toContain('.eco-root.is-leaving .eco-hub { pointer-events: none; animation: eco-out .1s linear forwards; }');
  });
  it('العبور: وهج المعيّن يثبت متسعًا ونص القارئ الآلي «جارٍ العبور»، ثم يهدأ عند النجاح', async () => {
    let done;
    call.mockImplementation(() => new Promise((ok) => { done = ok; }));
    const tab = { opener: {}, close: vi.fn(), location: { replace: vi.fn() } };
    vi.spyOn(window, 'open').mockReturnValue(tab);
    await open();
    const live = $('.eco-hub .sr-only[role="status"]');
    expect(live.textContent).toBe('');
    await click(row('planner'));
    expect(window.open).toHaveBeenCalledWith('', '_blank');
    expect(call.mock.calls[0].slice(0, 2)).toEqual(['eco.ticket', { app: 'planner' }]);
    expect(doorBtn.classList.contains('is-crossing')).toBe(true);
    expect($('.eco-brand').classList.contains('is-crossing')).toBe(true);
    expect(live.textContent).toBe('جارٍ العبور');
    // ومعيّن الخانة نفسها يثبت مضيئًا ما دام العبور جاريًا
    expect([row('planner').className, row('sspdf').className]).toEqual(['eco-row is-crossing', 'eco-row']);
    // ضغطة ثانية أثناء العبور لا تفتح تبويبًا ثانيًا
    await click(row('sspdf'));
    expect(window.open).toHaveBeenCalledTimes(1);
    await act(async () => { done({ success: true, ticket: T, url: 'https://planner.example' }); });
    expect(tab.location.replace).toHaveBeenCalledWith(`https://planner.example/#eco=${T}`);
    expect(doorBtn.classList.contains('is-crossing')).toBe(false);
    expect(live.textContent).toBe('');
    expect(row('planner').className).toBe('eco-row');
    expect($('.eco-panel .eco-err')).toBeNull();
  });
  it('أداة أذن الخادم بعبورها المباشر (hop): التبويب يُفتح على «#eco-go=leaders» بلا طلب تذكرة، والنبض يهدأ بعد لحظة', async () => {
    const tab = { opener: {}, close: vi.fn(), location: { replace: vi.fn() } };
    vi.spyOn(window, 'open').mockReturnValue(tab);
    await open({ ...MEMBER, apps: APPS.map((a) => ({ ...a, url: `${a.url}.example`, hop: a.key === 'sspdf' })) });
    await click(row('sspdf'));
    expect(window.open).toHaveBeenCalledWith('https://s.example#eco-go=leaders', '_blank');
    expect(call).not.toHaveBeenCalled();
    expect(doorBtn.classList.contains('is-crossing')).toBe(true);
    await tick(950);
    expect(doorBtn.classList.contains('is-crossing')).toBe(false);
    expect([tab.opener, tab.close.mock.calls.length, tab.location.replace.mock.calls.length]).toEqual([null, 0, 0]);
    expect($('.eco-panel .eco-err')).toBeNull();
    // أداة بلا إذن في الحال نفسها تعبر بالتذكرة كما كانت
    call.mockResolvedValue({ success: true, ticket: T, url: 'https://planner.example' });
    await click(row('planner'));
    await tick();
    expect(window.open).toHaveBeenLastCalledWith('', '_blank');
    expect(call.mock.calls[0].slice(0, 2)).toEqual(['eco.ticket', { app: 'planner' }]);
  });
  it('فشل العبور: يُغلق التبويب وتُعرض جملة الخادم حين يرفض', async () => {
    call.mockResolvedValue({ success: false, message: 'محاولات كثيرة. انتظر قليلًا ثم حاول' });
    const tab = { opener: {}, close: vi.fn(), location: { replace: vi.fn() } };
    vi.spyOn(window, 'open').mockReturnValue(tab);
    await open();
    await click(row('planner'));
    await tick();
    expect(tab.close).toHaveBeenCalledTimes(1);
    expect(tab.location.replace).not.toHaveBeenCalled();
    const err = $('.eco-panel .eco-err');
    expect([err.getAttribute('role'), err.textContent]).toEqual(['alert', 'محاولات كثيرة. انتظر قليلًا ثم حاول']);
    expect(doorBtn.classList.contains('is-crossing')).toBe(false);
  });
  it('الأنماط: ألوان الأدوات ومقاساتها، وهدف اللمس 44، وضغطة الصف، وثبات وهج العبور، وثلاثة أنفاس ثم سكون', () => {
    const css = src('leaders-app/src/eco.css'), brand = src('shared/css/brand.css');
    expect(brand).toContain('--brand-ink: #061318;');
    expect(brand).toContain('--brand-copper: #C79A4B;');
    expect(css).toContain('.eco-panel { --eco-petrol: var(--brand-ink); --eco-copper: var(--brand-copper);');
    // شبكة المعيّنات (قرار المالك 2026-12-03): عمودان على الهاتف وأربعة على الواسعة، والخانة 128 بحافة 16 وهدف لمس 44
    expect(css).toContain('.eco-panel .eco-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }');
    expect(css).toMatch(/@media \(min-width: 641px\) \{\s*\.eco-panel \{ max-width: 720px; \}\s*\.eco-panel \.eco-list \{ grid-template-columns: repeat\(4, minmax\(0, 1fr\)\); \}\s*\}/);
    expect(css).toMatch(/\.eco-panel \.eco-row \{[^}]*flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 128px; min-height: 44px;[^}]*border-radius: 16px;/);
    // الحال بالشكل: المفتوح معيّن 44 ممتلئ ورمزه بلون البترولي، والحالي بحافة مضيئة، وغير المفتوح مفرّغ، و«مفتوح لك» لا تُرى
    expect(css).toMatch(/\.eco-panel \.eco-mark \{[^}]*width: 44px; height: 44px;[^}]*rotate: 45deg; border-radius: 6px; background: linear-gradient\(135deg, [^;]*var\(--eco-copper\)\); color: var\(--eco-petrol\);[^}]*transition: scale var\(--dur-fast\), box-shadow var\(--dur-fast\); \}/);
    expect(css).toContain('.eco-panel .eco-mark svg { display: block; width: 24px; height: 24px; rotate: -45deg; }');
    expect(css).toMatch(/\.eco-panel \.eco-row\.is-here \.eco-mark, \.eco-panel \.eco-row\.is-crossing \.eco-mark \{ box-shadow: 0 0 0 1px /);
    expect(css).toContain('.eco-panel .eco-row.is-off .eco-mark { border: 1.5px solid color-mix(in srgb, var(--eco-mute) 55%, transparent); background: none; box-shadow: none; color: var(--eco-mute); }');
    expect(css).toContain('.eco-panel .eco-row:not(.is-here, .is-off) .eco-sub { visibility: hidden; }');
    // تحويم الخانة نحاس 10% وضغطتها 22% ومعيّنها ينضغط، والخانة التي لا تُضغط لا تتغير
    expect(css).toContain('.eco-panel .eco-row:hover, .eco-panel .eco-row:focus-visible { background: color-mix(in srgb, var(--eco-copper) 10%, transparent); }');
    expect(css).toContain('.eco-panel .eco-row:active { background: color-mix(in srgb, var(--eco-copper) 22%, transparent); }');
    expect(css).toContain('.eco-panel .eco-row:not([aria-disabled="true"]):active .eco-mark { scale: .94; }');
    // قواعد الشبكة هي قواعد كتلة الأدوات حرفًا بعد إزالة المسافات (عدا مدد الانتقال: رموز الحركة هنا)
    const tools = src('SSPDF/src/index.css'), tight = (x) => x.replace(/\s+/g, '').replace(/;}/g, '}');
    for (const sel of ['.eco-panel .eco-row:hover, .eco-panel .eco-row:focus-visible', '.eco-panel .eco-row:active', '.eco-panel .eco-mark svg', '.eco-panel .eco-row.is-off .eco-mark', '.eco-panel .eco-row.is-crossing .eco-mark', '.eco-panel .eco-row.is-here .eco-sub', '.eco-panel .eco-row.is-off .eco-name']) {
      const rule = css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)) + 1);
      expect(rule.length, sel).toBeGreaterThan(sel.length + 4);
      expect(tight(tools), sel).toContain(tight(rule));
    }
    expect(css.indexOf('.eco-panel .eco-row:active {')).toBeLessThan(css.indexOf('.eco-panel .eco-row[aria-disabled="true"] { background: none;'));
    // العبور: الوهج يثبت عند 1.6 بلا نبض متكرر
    expect(css).toContain('.eco-door.is-crossing::before { opacity: 1; scale: 1.6; animation: none; }');
    expect(css).toContain('.eco-brand.is-crossing .d { scale: 1.18; }');
    expect(css).not.toMatch(/eco-cross/);
    // التنفس: ست أنصاف دورات (ثلاثة أنفاس) بطور من الساعة، ثم سكون عند نصف الشدة بلا قفزة. ولمعة واحدة 900 مللي ثانية
    expect(css).toContain('.eco-door::before { animation: eco-breath calc(var(--dur-reveal) * 5) var(--ease-soft) 6 alternate forwards, eco-rest var(--dur-reveal) var(--ease-soft) forwards; animation-delay: var(--eco-t, 0ms), calc(var(--dur-reveal) * 30 + var(--eco-t, 0ms)); }');
    expect(css).toContain('@keyframes eco-rest { to { opacity: .5; scale: 1; } }');
    expect(css).toContain('animation: eco-glint .9s var(--ease-soft) both; }');
    expect(css).not.toMatch(/infinite/);
    expect(src('shared/css/motion-tokens.css')).toMatch(/--dur-reveal:\s*0?\.8s/);
    const calm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).not.toMatch(/eco-breath|eco-glint|eco-rest/);
    expect(src('shared/css/motion-tokens.css')).toMatch(/--ease-soft:\s*cubic-bezier\(0?\.4, 0, 0?\.2, 1\)/);
  });
  it('على الهاتف الأدوات أولًا بالترتيب البصري وحده: قاعدة الشاشة الضيقة قائمة، وقواعد سطح المكتب والمستند كما هي', () => {
    const css = src('leaders-app/src/eco.css'), gate = src('leaders-app/src/EcoGate.jsx');
    const at = css.indexOf('@media (max-width: 640px) {'), end = css.indexOf('\n}\n', at);
    expect(at).toBeGreaterThan(-1);
    expect(css.indexOf('@media (max-width: 640px)', at + 1)).toBe(-1);
    const narrow = css.slice(at, end);
    expect(narrow).toContain('.eco-hall, .eco-hall > .eco-rv:first-child { display: contents; }');
    expect(narrow).toContain('.eco-main > .eco-sec, .eco-main > .eco-panel { order: 1; }');
    expect(narrow).toContain('.eco-pass { order: 2; }');
    expect(narrow).toContain('.eco-foot { order: 3; }');
    // سطح المكتب: القواعد بنصها، ولا ترتيب بصري خارج قاعدة الشاشة الضيقة
    const wide = css.slice(0, at) + css.slice(end);
    expect(wide).not.toMatch(/[\s{;]order:|display: contents/);
    expect(wide).toContain('.eco-main { display: grid; gap: 34px; padding-block: 44px 28px; }');
    expect(wide).toContain('.eco-hall { display: grid; gap: 28px; align-items: center; grid-template-columns: repeat(auto-fit, minmax(min(290px, 100%), 1fr)); }');
    expect(wide).toContain('.eco-hall > div { display: grid; gap: 14px; min-width: 0; }');
    // العدّاد لا يُعرض (قرار المالك 2026-12-03): بلا أنماط له، وأرقامه باقية للقارئ الآلي وحده
    expect(css).not.toContain('.eco-ledger');
    expect(gate).toContain('<ul className="eco-ledger sr-only" aria-label="ملفك في المنظومة">');
    expect(src('leaders-app/src/styles.css')).toContain('.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }');
    expect(wide).toContain('.eco-sec { display: flex; align-items: center; gap: 14px; color: var(--e-muted); font-size: 14px; margin: 0; font-weight: 400; }');
    // المستند: الترحيب فالسجل فالبطاقة فالأدوات، ولا ما يُركَّز عليه في السجل أو البطاقة
    const order = ['<h1>', 'className="eco-ledger sr-only"', 'className="eco-pass eco-rv"', 'className="eco-sec eco-rv"', 'className="eco-panel eco-rv"', 'className="eco-foot"'].map((t) => gate.indexOf(t));
    expect(order.every((n) => n > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(gate.slice(order[1], order[3])).not.toMatch(/<button|<a |tabIndex|<input/);
  });
  it('النصوص: نصوص الأدوات للحالات نفسها، وبلا شرطات', () => {
    const gate = src('leaders-app/src/EcoGate.jsx'), app = src('leaders-app/src/App.jsx');
    // المعيّن بلا كلمة: الاسم للقارئ الآلي وحده، ولا تلميح يظهر عند التحويم (قرار المالك)
    expect(app).toContain(`className="eco-door" ref={ecoDoorRef} aria-label="${ECO_TEXT.label}" aria-haspopup="dialog"`);
    expect(app).not.toMatch(/eco-door"[^>]*title=/);
    for (const t of [ECO_TEXT.label, ECO_TEXT.join, ECO_TEXT.joining, ECO_TEXT.joinFail]) expect(gate, t).toContain(t);
    expect(gate).not.toContain('جارٍ الدخول…');
    const said = [...gate.matchAll(/[>'"]([^<>'"{}]*[؀-ۿ][^<>'"{}]*)[<'"]/g)].map((m) => m[1]).filter((t) => !/^\s*\/[/*]/.test(t));
    expect(said.length).toBeGreaterThan(15);
    for (const t of said) expect(t, t).not.toMatch(/[-‐-―−]/);
  });
});

describe('مشهد الدخول: كامل في أول مرة ثم مضغوط، ويُتخطى', () => {
  it('المعامل واحد على الطول الأصلي 6.19: نحو 3.2 ثانية في أول مرة، وبعدها نحو 700 مللي ثانية', () => {
    expect([SCENE_BASE_MS, SCENE_FULL_MS, SCENE_SHORT_MS]).toEqual([6190, 3200, 700]);
    expect(sceneScale(true)).toBeCloseTo(3200 / 6190, 10);
    expect(sceneScale(false)).toBeCloseTo(700 / 6190, 10);
    expect(sceneSeen()).toBe(false);
    markSceneSeen();
    expect(sceneSeen()).toBe(true);
    // تخزين متعذّر: لا يرمي، والمشهد يُعرض كاملًا
    const real = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    try { expect(sceneSeen()).toBe(false); expect(() => markSceneSeen()).not.toThrow(); } finally { Object.defineProperty(window, 'localStorage', real); }
  });
  it('أول مرة نحو 3.2 ثانية، وبعدها الخطوات نفسها بالترتيب نفسه وكل مدة وتأخير مضروب في المعامل', async () => {
    const waits = [];
    const realSet = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn, ms, ...a) => { waits.push(ms); return realSet(fn, ms > 50 ? 1 : ms, ...a); });
    const play = async () => { anims = []; waits.length = 0; await open(); await tick(5); await tick(5); const c = sceneCalls(), w = waits.filter((ms) => ms > 50); await act(async () => { root.unmount(); }); root = null; return { c, w }; };
    const full = await play();
    expect(localStorage.getItem('mi_eco_scene_seen')).toBe('1');
    const short = await play();
    // أول مرة: خطوات المشهد الأصلي بترتيبها، وكل مدة وتأخير مضروب في معامل أول مرة، والمجموع 3.2 ثانية
    const kf = SCENE_FULL_MS / SCENE_BASE_MS;
    const near = (a, b) => expect(a).toBeCloseTo(b, 6);
    [{ at: 'eco-veil', duration: 560, delay: 0 }, { at: 'eco-glow', duration: 1100, delay: 180 }, { at: 'eco-gem', duration: 620, delay: 200 }, { at: 'eco-gem', duration: 1150, delay: 620 }]
      .forEach((b, i) => { expect(full.c[i].at).toBe(b.at); near(full.c[i].duration, b.duration * kf); near(full.c[i].delay, b.delay * kf); });
    const cap = (x) => x.c.find((a) => a.at === 'eco-cap');
    const fade = (x) => x.c.filter((a) => a.at === 'eco-intro').pop();
    near(cap(full).delay + cap(full).duration, 4110 * kf); near(full.w[0], 760 * kf); near(fade(full).duration, 1320 * kf);
    expect(full.w.length).toBe(1);
    near(cap(full).delay + cap(full).duration + full.w[0] + fade(full).duration, SCENE_FULL_MS);
    // بعدها: العدد والترتيب والعناصر كما هي، والمجموع 700 مللي ثانية
    const k = SCENE_SHORT_MS / SCENE_FULL_MS;
    expect(short.c.length).toBe(full.c.length);
    expect(full.c.length).toBeGreaterThan(15);
    short.c.forEach((a, i) => {
      expect(a.at).toBe(full.c[i].at);
      expect(a.duration).toBeCloseTo(full.c[i].duration * k, 6);
      expect(a.delay).toBeCloseTo(full.c[i].delay * k, 6);
    });
    expect(short.w[0]).toBeCloseTo(full.w[0] * k, 6);
    expect(cap(short).delay + cap(short).duration + short.w[0] + fade(short).duration).toBeCloseTo(SCENE_SHORT_MS, 6);
  });
  it('المشهد ينتهي وحده إلى صفحة المنظومة، والتركيز إلى شعارها', async () => {
    markSceneSeen();
    await open();
    expect($('.eco-intro')).toBeTruthy();
    expect($('.eco-hub').hidden).toBe(true);
    await tick(400);
    expect($('.eco-intro')).toBeNull();
    expect($('.eco-hub').hidden).toBe(false);
    expect(document.activeElement).toBe($('.eco-brand'));
  });
  it('Escape يتخطى في أي لحظة: حركات المشهد تقف، والصفحة في حالها الأخيرة، ثم الإغلاق متاح فورًا', async () => {
    await open();
    const skip = $('.eco-intro .eco-skip');
    expect([skip.tagName, skip.textContent, skip.getAttribute('type')]).toEqual(['BUTTON', 'تخطَّ المشهد', 'button']);
    expect(document.activeElement).toBe(skip);
    expect($('.eco-intro').getAttribute('aria-hidden')).toBeNull();
    expect($$('.eco-intro > :not(.eco-skip)').every((n) => n.getAttribute('aria-hidden') === 'true')).toBe(true);
    const before = anims.length;
    await key('Escape');
    expect(closed).toBe(0);
    expect(anims.slice(0, before).every((a) => a.paused)).toBe(true);
    expect(anims.filter((a) => a.skipFade).length).toBe(1);
    await tick();
    expect($('.eco-intro')).toBeNull();
    expect($('.eco-hub').hidden).toBe(false);
    expect(rows().length).toBe(5);
    // لا خطوة من المشهد تبدأ بعد التخطي
    const after = anims.length;
    await tick(900);
    expect(anims.length).toBe(after);
    // Escape ثانية تغلق: الإغلاق لا ينتظر نهاية المشهد
    await key('Escape');
    await tick(20);
    expect(closed).toBe(1);
  });
  it('ضغطة في أي مكان تتخطى، وزر التخطي كذلك', async () => {
    await open();
    await click($('.eco-veil'));
    await tick();
    expect($('.eco-intro')).toBeNull();
    expect($('.eco-hub').hidden).toBe(false);
    await act(async () => { root.unmount(); }); root = null; anims = [];
    await open();
    await click($('.eco-skip'));
    expect(anims.filter((a) => a.skipFade).length).toBe(1);
    await tick();
    expect($('.eco-intro')).toBeNull();
    expect(closed).toBe(0);
  });
  it('مع تخفيف الحركة: الحال الأخيرة بلا مشهد وبخفوت قصير، ولا تُحسب مشاهدة', async () => {
    reduced = true;
    await open();
    expect($('.eco-intro')).toBeNull();
    expect($('.eco-hub').hidden).toBe(false);
    expect(anims.length).toBe(0);
    expect(sceneSeen()).toBe(false);
    expect(src('leaders-app/src/eco.css')).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.eco-hub \{ animation: eco-soft \.2s linear; \}/);
  });
  it('من لم ينضم: السؤال أولًا ثم المشهد نفسه، وEscape في السؤال يغلق', async () => {
    const eco = { ...MEMBER, member: false, joined_at: null, links: [], found: { planner: true } };
    call.mockResolvedValue({ ...MEMBER });
    await open(eco);
    expect($('[role="dialog"] h2').textContent).toBe('ادخل المنظومة');
    expect($('.eco-intro')).toBeNull();
    await click($('.eco-cta'));
    await tick();
    expect(call).toHaveBeenCalledWith('eco.join', { links: ['planner'] });
    expect(states.length).toBe(1);
    expect($('.eco-intro')).toBeTruthy();
  });
});
