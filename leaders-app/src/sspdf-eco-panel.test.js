// المعيّن واللوحة في SSPDF بالمواصفة الواحدة (المرحلة 3، SSPDF/src/lib/ecoHub.js): «أنت هنا» أولًا، والاسم اللاتيني معزول الاتجاه،
// والخروج 160 ثم الإخفاء، وEscape يعيد التركيز، والأسهم بين الصفوف، وتعذّر السؤال لا يزيل المعيّن.
// الاختبار هنا لأن مجلد SSPDF بلا مشغّل اختبارات.
import { beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';
import { ECO_EXIT_MS, ECO_GLINT_KEY, ECO_HERE, ECO_NOTE, ECO_PANEL_EDGE, ECO_TEXT, ECO_WIDE_FROM, _resetEcoHub, ecoGlint, hubRows, mountEcoHub } from '../../SSPDF/src/lib/ecoHub.js';

const T = 'A'.repeat(43);
const APPS = [
  { key: 'matrix', name: 'المصفوفة', url: 'https://m', gate: 'subscription', open: false, cross: false },
  { key: 'leaders', name: 'القادة', url: 'https://l', gate: 'home', open: true, cross: false },
  { key: 'planner', name: 'المخطِّط', url: 'https://p', gate: 'program', open: true, cross: true, hop: true }];
// حال بلا عنوان للأداة: يجري العبور القديم بالتذكرة
const OLD = { success: true, ready: true, member: true, apps: APPS.map((a) => (a.key === 'planner' ? { ...a, url: undefined } : a)) };
const MEMBER = { success: true, ready: true, member: true, apps: APPS };
const down = () => { throw new TypeError('Failed to fetch'); };
// مؤقّتات محقونة: الوقت يُقدَّم باليد فلا ينتظر الاختبار شيئًا
function clock() {
  let t = 0, id = 0;
  const q = new Map();
  return { setTimer: (fn, ms) => { id += 1; q.set(id, { fn, at: t + ms }); return id; }, clearTimer: (i) => { q.delete(i); },
    tick(ms) { t += ms; for (const [i, x] of [...q]) if (x.at <= t && q.delete(i)) x.fn(); }, pending: () => q.size };
}
// state/ticket/join: جسم الرد، أو رقم حالة HTTP، أو دالة ترمي. تُبدَّل أثناء الاختبار.
function env({ uid = 'u1', email = 'Sara@Example.com' } = {}) {
  const win = new JSDOM('<!doctype html><html dir="rtl"><body><div id="host"></div><button id="other">x</button></body></html>', { url: 'https://sspdf.example/' }).window;
  const doc = win.document;
  const c = clock();
  const e = { win, doc, c, host: doc.getElementById('host'), state: MEMBER, ticket: { success: true, ticket: T, url: 'https://planner.example/' }, join: MEMBER, asked: [], replaced: [], opened: [] };
  const tab = { opener: {}, close() {}, location: { replace: (u) => e.replaced.push(u) } };
  win.open = (u) => { e.opened.push(u); try { e.intentAtOpen = JSON.parse(win.localStorage.getItem('eco.intent')); } catch { e.intentAtOpen = null; } return tab; };
  // النبض بعد فتح الوجهة يُمسك باليد
  e.pulse = async () => {};
  e.client = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: uid, email } } } }) } };
  e.opts = { url: 'https://proj.supabase.co', key: 'ANON', sleep: async () => {}, pulse: (ms) => e.pulse(ms), setTimer: c.setTimer, clearTimer: c.clearTimer,
    fetchImpl: async (_u, o) => {
      const action = JSON.parse(o.body).action; e.asked.push(action);
      const s = action === 'eco.tool.ticket' ? e.ticket : action === 'eco.tool.join' ? e.join : e.state;
      if (typeof s === 'function') return s();
      if (typeof s === 'number') return { status: s, json: async () => ({ success: false }) };
      return { status: 200, json: async () => s };
    } };
  e.mount = () => mountEcoHub(e.host, e.client, e.opts);
  e.door = () => doc.getElementById('btnEco');
  e.panel = () => doc.getElementById('ecoMenu');
  e.items = () => [...e.panel().querySelector('[role="menu"]').children];
  e.key = (k) => doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  e.settle = async (until) => { for (let i = 0; i < 50 && !until(); i += 1) await new Promise((r) => setTimeout(r, 0)); };
  return e;
}
const read = (p) => readFileSync(join(process.cwd(), p), 'utf8');

describe('SSPDF: المعيّن واللوحة بالمواصفة الواحدة', () => {
  beforeEach(() => _resetEcoHub());

  it('الصفوف: الحالية أولًا ثم ما أعاده الخادم بترتيبه، والمصفوفة هادئة أخيرًا، ولا يُخترع شيء', () => {
    const r = hubRows({ apps: APPS });
    expect(r.map((a) => a.key)).toEqual(['sspdf', 'leaders', 'planner', 'matrix']);
    expect([r[0].here, r[0].latin, r[3].quiet, r[1].quiet]).toEqual([true, true, true, undefined]);
    expect([r[3].open, r[3].gate, r[2].cross]).toEqual([false, 'subscription', true]);
    expect(hubRows({ apps: [] }).length).toBe(1);
    expect(hubRows(null).length).toBe(1);
    expect(hubRows({ apps: [{ key: 'sspdf', name: 'x' }, APPS[1]] }).map((a) => a.key)).toEqual(['sspdf', 'leaders']);
    expect(ECO_HERE).toEqual({ key: 'sspdf', name: 'SSPDF', latin: true });
  });

  it('المعيّن زر حقيقي باسم وحال معلنة، واللوحة قائمة باسمها', async () => {
    const e = env();
    expect(await e.mount().ready).toBe(true);
    const btn = e.door();
    expect([btn.tagName, btn.type, btn.getAttribute('aria-label'), btn.getAttribute('aria-haspopup'), btn.getAttribute('aria-expanded'), btn.getAttribute('aria-controls')])
      .toEqual(['BUTTON', 'button', 'منظومة Milestone Impact', 'menu', 'false', 'ecoMenu']);
    expect(e.panel().classList.contains('show')).toBe(false);
    btn.click();
    expect([e.panel().className, btn.getAttribute('aria-expanded')]).toEqual(['eco-panel show', 'true']);
    const list = e.panel().querySelector('[role="menu"]');
    expect(list.getAttribute('aria-label')).toBe('منظومة Milestone Impact');
    expect(e.items().map((x) => x.getAttribute('role'))).toEqual(['menuitem', 'menuitem', 'menuitem', 'menuitem']);
  });

  it('الصف الأول «أنت هنا»: SSPDF بـaria-current ولا يُضغط، والمصفوفة أخيرة هادئة مقفلة كما قال الخادم', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    const [here, leaders, planner, matrix] = e.items();
    expect([here.dataset.key, here.getAttribute('aria-current'), here.getAttribute('aria-disabled'), here.tagName, here.className])
      .toEqual(['sspdf', 'true', 'true', 'DIV', 'eco-row is-here']);
    expect(here.querySelector('.eco-sub').textContent).toBe('أنت هنا');
    expect(e.panel().querySelectorAll('[aria-current]').length).toBe(1);
    expect(e.items().every((x) => x.querySelectorAll('i.eco-mark[aria-hidden="true"]').length === 1)).toBe(true);
    // الشبكة: في كل معيّن رمز أداته، والحال بالشكل ومعها اسم للقارئ الآلي (الاسم، ثم الحال). «مفتوح لك» باقية في الخانة ولا تُرى
    expect(e.items().map((x) => x.querySelectorAll('i.eco-mark > svg[aria-hidden="true"] > path').length)).toEqual([5, 2, 3, 4]);
    expect(e.items().map((x) => x.getAttribute('aria-label'))).toEqual(['SSPDF، أنت هنا', 'القادة، مفتوح لك', 'المخطِّط، مفتوح لك', 'المصفوفة، بعضوية المصفوفة']);
    expect([leaders.querySelector('.eco-sub').textContent, planner.querySelector('.eco-sub').textContent]).toEqual([ECO_NOTE.open, ECO_NOTE.open]);
    expect(e.items().map((x) => x.style.getPropertyValue('--eco-i'))).toEqual(['0', '1', '2', '3']);
    expect([e.panel().querySelector('.eco-dia'), e.panel().querySelector('[role="menu"]').hasAttribute('data-cols')]).toEqual([null, false]);
    expect([matrix.dataset.key, matrix.className, matrix.getAttribute('aria-disabled'), matrix.tagName, matrix.querySelector('.eco-sub').textContent])
      .toEqual(['matrix', 'eco-row is-quiet is-off', 'true', 'DIV', 'بعضوية المصفوفة']);
    // بدخوله المعتاد رابط في تبويب جديد بلا opener، وبالعبور زر
    expect([leaders.tagName, leaders.getAttribute('href'), leaders.getAttribute('target'), leaders.getAttribute('rel')]).toEqual(['A', 'https://l', '_blank', 'noopener noreferrer']);
    expect([planner.tagName, planner.type]).toEqual(['BUTTON', 'button']);
  });

  it('الاسم اللاتيني معزول الاتجاه بـ<bdi>، والعربي بلا عزل', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    const [here, leaders] = e.items();
    const iso = here.querySelector('.eco-name > bdi');
    expect([iso.textContent, iso.getAttribute('lang'), iso.hasAttribute('dir')]).toEqual(['SSPDF', 'en', false]);
    expect(leaders.querySelector('bdi')).toBe(null);
    expect(leaders.querySelector('.eco-name').textContent).toBe('القادة');
    // في الشبكة الاسم تحت معيّنه في وسط الخانة: الكتلة لا تثبّت يسارًا ولا يمينًا
    expect(read('SSPDF/src/index.css')).toMatch(/\.eco-panel \.eco-row-text\{[^}]*align-items:center;[^}]*text-align:center/);
    expect(read('SSPDF/src/index.css')).not.toMatch(/\.eco-panel[^{]*\{[^}]*text-align:(left|right)/);
  });

  it('«من أنا»: سطر تحت رأس اللوحة ببريد الجلسة نفسها، معزول الاتجاه، ولا سطر بلا بريد', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    const who = e.panel().querySelector('.eco-who');
    expect(who.previousElementSibling.className).toBe('eco-head');
    expect(who.textContent).toBe('داخل بحساب sara@example.com');
    expect([who.hasAttribute('title'), who.querySelector('bdi').getAttribute('dir')]).toEqual([false, 'ltr']);
    expect(read('SSPDF/src/index.css')).toMatch(/\.eco-panel \.eco-who\{[^}]*overflow-wrap:anywhere/);
    // «كل المنصات» (المرحلة د2): رابط عادي أسفل اللوحة إلى صفحة المنصات، خارج قائمة العبور
    const more = e.panel().querySelector('a.eco-all');
    expect(more.textContent).toBe(ECO_TEXT.all);
    expect(more.getAttribute('href')).toBe('https://mi.sunkvalue.com/platforms/');
    expect(more.getAttribute('target')).toBe('_blank');
    expect(more.closest('[role="menu"]')).toBe(null);
    expect(e.panel().lastElementChild).toBe(more);
    _resetEcoHub();
    const b = env({ email: undefined });
    b.client = { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }) } };
    await b.mount().ready; b.door().click();
    expect(b.panel().querySelector('.eco-who')).toBe(null);
  });

  it('الفتح ينقل التركيز إلى أول صف يُضغط، والأسهم تنتقل بين ما يُضغط وحده وتدور', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    const [, leaders, planner] = e.items();
    expect(e.doc.activeElement).toBe(leaders);
    e.key('ArrowDown'); expect(e.doc.activeElement).toBe(planner);
    e.key('ArrowDown'); expect(e.doc.activeElement).toBe(leaders);
    e.key('ArrowUp'); expect(e.doc.activeElement).toBe(planner);
    e.key('Home'); expect(e.doc.activeElement).toBe(leaders);
    e.key('End'); expect(e.doc.activeElement).toBe(planner);
    // السهمان الأفقيان بحسب اتجاه الصفحة: في العربية الأيسر إلى التالية، وفي غيرها الأيمن
    e.key('Home');
    e.key('ArrowLeft'); expect(e.doc.activeElement).toBe(planner);
    e.key('ArrowRight'); expect(e.doc.activeElement).toBe(leaders);
    e.doc.documentElement.setAttribute('dir', 'ltr');
    e.key('ArrowRight'); expect(e.doc.activeElement).toBe(planner);
    e.key('ArrowLeft'); expect(e.doc.activeElement).toBe(leaders);
  });

  it('من خمس أدوات ثلاثة أعمدة، ومفتاح لا يعرفه جدول الرموز يأخذ المعيّن البسيط', async () => {
    const e = env();
    e.state = { ...MEMBER, apps: [...APPS, { key: 'notes', name: 'الملاحظات', url: 'https://n', gate: 'free', open: true, cross: false }] };
    await e.mount().ready; e.door().click();
    expect([ECO_WIDE_FROM, e.items().length, e.panel().querySelector('[role="menu"]').dataset.cols]).toEqual([5, 5, '3']);
    expect([...e.panel().querySelectorAll('[data-key="notes"] svg path')].map((n) => n.getAttribute('d'))).toEqual(['M12 6l6 6-6 6-6-6z']);
  });

  it('Escape يغلق ويعيد التركيز إلى المعيّن، والخروج بفئة is-leaving ثم الإخفاء بعد 160', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    e.key('Escape');
    expect(e.doc.activeElement).toBe(e.door());
    expect(e.door().getAttribute('aria-expanded')).toBe('false');
    expect(e.panel().className).toBe('eco-panel show is-leaving');
    expect(ECO_EXIT_MS).toBe(160);
    e.c.tick(159); expect(e.panel().classList.contains('show')).toBe(true);
    e.c.tick(1); expect(e.panel().className).toBe('eco-panel');
    expect(e.c.pending()).toBe(0);
  });

  it('خروج التركيز من المعيّن ولوحته يغلقها، وبين الزر واللوحة لا، وبعد الإزالة لا مستمع', async () => {
    const e = env();
    const hub = e.mount(); await hub.ready; e.door().click();
    const out = (from, to) => from.dispatchEvent(new e.win.FocusEvent('focusout', { bubbles: true, relatedTarget: to }));
    const row = e.panel().querySelector('[data-key="planner"]');
    // من الصف إلى الزر، ومن الزر إلى الصف: داخل المعيّن
    out(row, e.door()); out(e.door(), row);
    expect(e.panel().className).toBe('eco-panel show');
    // التركيز غادر النافذة كلها (تبويب آخر): لا هدف جديد، فلا إغلاق
    out(row, null);
    expect(e.panel().className).toBe('eco-panel show');
    // Tab إلى عنصر خارج المعيّن: تُغلق، والتركيز لا يُسحب إلى الزر
    e.doc.getElementById('other').focus();
    out(row, e.doc.getElementById('other'));
    expect([e.panel().className, e.door().getAttribute('aria-expanded'), e.doc.activeElement.id]).toEqual(['eco-panel show is-leaving', 'false', 'other']);
    e.c.tick(ECO_EXIT_MS); expect(e.panel().className).toBe('eco-panel');
    // Escape والضغط خارجها كما كانا
    e.door().click(); e.key('Escape');
    expect(e.panel().className).toBe('eco-panel show is-leaving');
    e.c.tick(ECO_EXIT_MS);
    // المغلقة لا يحرّكها خروج التركيز، وبعد الإزالة لا يبقى مستمع على الحاضن
    out(e.door(), e.doc.getElementById('other'));
    expect([e.panel().className, e.c.pending()]).toEqual(['eco-panel', 0]);
    hub.destroy();
    expect(() => out(e.host, e.doc.getElementById('other'))).not.toThrow();
    const hubSrc = read('SSPDF/src/lib/ecoHub.js');
    expect(hubSrc).toContain('host.addEventListener("focusout", onBlur);');
    expect(hubSrc).toContain('host.removeEventListener("focusout", onBlur);');
  });

  it('المعيّن بلا كلمة: اسمه للقارئ الآلي وحده ولا تلميح عند التحويم، وتخفيف الحركة يوقف انتقالاته', async () => {
    const e = env();
    await e.mount().ready;
    expect([e.door().getAttribute('aria-label'), e.door().hasAttribute('title'), e.door().textContent]).toEqual([ECO_TEXT.label, false, '']);
    expect(read('SSPDF/src/lib/ecoHub.js')).not.toMatch(/\.title\s*=|"title"/);
    const css = read('SSPDF/src/index.css');
    const block = css.slice(css.indexOf('/* eco-hub:start */'), css.indexOf('/* eco-hub:end */'));
    // القاعدة داخل الكتلة المشتركة الآن، فيحملها المخطِّط أيضًا، وتغطي كل ما له انتقال
    expect(block).toContain('@media (prefers-reduced-motion: reduce){\n  .eco-door::before,.eco-door i,.eco-panel .eco-row,.eco-panel .eco-mark{transition:none}\n}');
    const moving = [...block.matchAll(/(\.eco-[^,{]*)\{[^}]*transition:[^n]/g)].map((m) => m[1]);
    expect(moving).toEqual(['.eco-door::before', '.eco-door i', '.eco-panel .eco-row', '.eco-panel .eco-mark']);
  });

  it('الضغط خارج اللوحة يغلقها، والفتح أثناء الخروج يلغيه', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    e.panel().dispatchEvent(new e.win.Event('pointerdown', { bubbles: true }));
    expect(e.panel().className).toBe('eco-panel show');
    e.doc.getElementById('other').dispatchEvent(new e.win.Event('pointerdown', { bubbles: true }));
    expect(e.panel().className).toBe('eco-panel show is-leaving');
    e.door().click();
    expect([e.panel().className, e.c.pending(), e.door().getAttribute('aria-expanded')]).toEqual(['eco-panel show', 0, 'true']);
    e.c.tick(500); expect(e.panel().classList.contains('show')).toBe(true);
  });

  it('تعذّر السؤال يُبقي المعيّن كما كان بآخر حال صالح، ولا يزيله إلا جواب ناجح يقول ألّا يظهر', async () => {
    const e = env();
    const hub = e.mount();
    expect(await hub.ready).toBe(true);
    e.state = down;
    expect(await hub.refresh()).toBe(true);
    expect(e.door()).not.toBe(null);
    e.state = 503;
    expect(await hub.refresh()).toBe(true);
    e.door().click();
    expect(e.items().map((x) => x.dataset.key)).toEqual(['sspdf', 'leaders', 'planner', 'matrix']);
    // إعادة التركيب (عودة الترويسة) والخادم متعذّر: يبقى لصاحب الجلسة نفسه
    hub.destroy();
    expect(e.door()).toBe(null);
    const again = e.mount();
    expect(await again.ready).toBe(true);
    expect(e.door()).not.toBe(null);
    // وجواب ناجح بلا عضوية ولا دعوة يزيله
    e.state = { success: true, ready: true, member: false, invite: false };
    expect(await again.refresh()).toBe(false);
    expect([e.door(), e.panel(), e.doc.querySelector('[role="status"]')]).toEqual([null, null, null]);
    e.state = down;
    expect(await again.refresh()).toBe(false);
    expect(e.door()).toBe(null);
  });

  it('تعذّر قبل أي حال صالح لا يُظهر شيئًا، ولا يُعرض حال مستخدم على غيره، ويُسأل ثانية عند عودة الاتصال', async () => {
    const a = env();
    await a.mount().ready;
    const b = env({ uid: 'u2' });
    b.state = down;
    const hub = b.mount();
    expect(await hub.ready).toBe(false);
    expect(b.door()).toBe(null);
    expect(b.host.children.length).toBe(0);
    b.state = MEMBER;
    const n = b.asked.length;
    b.win.dispatchEvent(new b.win.Event('online'));
    await b.settle(() => !!b.door());
    expect([!!b.door(), b.asked.length]).toEqual([true, n + 1]);
    // وبعد جواب صالح لا يُسأل ثانية بلا داعٍ
    b.win.dispatchEvent(new b.win.Event('online'));
    await new Promise((r) => setTimeout(r, 0));
    expect(b.asked.length).toBe(n + 1);
  });

  it('العبور (5أ): الوجهة تُفتح بطلب العبور في لحظة الضغط بلا تذكرة، والمعيّن ينبض لحظة ثم يهدأ وتخرج اللوحة', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    let gate, asked = null;
    const held = new Promise((r) => { gate = r; });
    e.pulse = async (ms) => { asked = ms; await held; };
    const before = e.asked.length;
    e.panel().querySelector('[data-key="planner"]').click();
    // التبويب فُتح في الضغطة نفسها، قبل أي انتظار
    expect(e.opened).toEqual(['https://p#eco-go=sspdf']);
    // ونيّة العبور كُتبت قبل فتح التبويب: المصدر لا يصدر تذكرة لطلب لم يبدأ من ضغطة هنا
    expect(e.intentAtOpen).toMatchObject({ app: 'planner' });
    expect(Date.now() - e.intentAtOpen.t).toBeLessThan(5000);
    await e.settle(() => asked !== null);
    const live = e.host.querySelector('[role="status"]');
    expect([e.door().classList.contains('is-crossing'), live.textContent, asked > 0]).toEqual([true, 'جارٍ العبور', true]);
    // ومعيّن الخانة نفسها يثبت مضيئًا ما دام العبور جاريًا
    expect(e.panel().querySelector('[data-key="planner"]').className).toBe('eco-row is-crossing');
    gate();
    await e.settle(() => !e.door().classList.contains('is-crossing'));
    expect([live.textContent, e.asked.length - before, e.replaced, e.panel().classList.contains('is-leaving')]).toEqual(['', 0, [], true]);
    expect(e.panel().querySelector('[data-key="planner"]').className).toBe('eco-row');
  });

  it('العبور بتخزين محجوب: لا نيّة فلا مسار مباشر، ويجري العبور القديم بالتذكرة', async () => {
    const e = env();
    await e.mount().ready; e.door().click();
    Object.defineProperty(e.win, 'localStorage', { configurable: true, get() { throw new Error('blocked'); } });
    const before = e.asked.length;
    e.panel().querySelector('[data-key="planner"]').click();
    expect(e.opened).toEqual(['']);
    await e.settle(() => e.replaced.length > 0);
    expect([e.asked.slice(before), e.replaced]).toEqual([['eco.tool.ticket'], ['https://planner.example/#eco=' + T]]);
  });

  it('اللوحة داخل الشاشة بهامش 16: على 360 تُزاح بقدر ما خرج منها، وعلى الواسعة لا تُزاح، ويُعاد القياس عند تغيّر العرض', async () => {
    expect(ECO_PANEL_EDGE).toBe(16);
    const e = env();
    await e.mount().ready;
    let left = -24;
    const width = 280;
    Object.defineProperty(e.win, 'innerWidth', { configurable: true, get: () => e.vw });
    e.vw = 360;
    e.door().click();
    const panel = e.panel();
    // القياس بلا الإزاحة السابقة دائمًا
    panel.getBoundingClientRect = () => { expect(panel.style.transform).toBe(''); return { left, width }; };
    e.door().click(); e.c.tick(ECO_EXIT_MS); e.door().click();
    expect(panel.style.transform).toBe('translateX(40px)');
    // خرجت من الجهة الأخرى
    left = 100; e.win.dispatchEvent(new e.win.Event('resize'));
    expect(panel.style.transform).toBe('translateX(-36px)');
    // داخل الشاشة: بلا إزاحة
    e.vw = 1280; left = 400; e.win.dispatchEvent(new e.win.Event('resize'));
    expect(panel.style.transform).toBe('');
    // بعد الإغلاق والإزالة لا يُعاد القياس
    e.door().click(); e.c.tick(ECO_EXIT_MS);
    left = -24; e.vw = 360; e.win.dispatchEvent(new e.win.Event('resize'));
    expect(panel.style.transform).toBe('');
    // الكتلة المشتركة لم تُمس: الموضع خارجها، والإزاحة بـtransform لأن حركة الدخول والخروج فيها تحرّك translate
    const css = read('SSPDF/src/index.css');
    const block = css.slice(css.indexOf('/* eco-hub:start */'), css.indexOf('/* eco-hub:end */'));
    expect(block).toContain('translate:0 -6px');
    expect(block).not.toMatch(/[;{]transform\s*:/);
  });

  it('العبور: المعيّن ينبض والنص في منطقة حالة مخفية خارج اللوحة، وتعذّره بالجملة الموحّدة في تنبيه', async () => {
    const e = env();
    e.state = OLD;
    await e.mount().ready; e.door().click();
    let gate;
    const held = new Promise((r) => { gate = r; });
    e.ticket = async () => { await held; return { status: 200, json: async () => ({ success: true, ticket: T, url: 'https://planner.example/' }) }; };
    e.panel().querySelector('[data-key="planner"]').click();
    await e.settle(() => e.door().classList.contains('is-crossing'));
    const live = e.host.querySelector('[role="status"]');
    expect([e.door().classList.contains('is-crossing'), live.className, live.textContent, e.panel().contains(live)]).toEqual([true, 'sr-only', 'جارٍ العبور', false]);
    gate();
    await e.settle(() => !e.door().classList.contains('is-crossing'));
    expect([live.textContent, e.replaced, e.panel().classList.contains('is-leaving')]).toEqual(['', ['https://planner.example/#eco=' + T], true]);
    e.c.tick(ECO_EXIT_MS);

    e.door().click();
    e.ticket = down;
    e.panel().querySelector('[data-key="planner"]').click();
    await e.settle(() => !!e.panel().querySelector('.eco-err')?.textContent);
    const err = e.panel().querySelector('.eco-err');
    expect([err.getAttribute('role'), err.textContent, e.panel().querySelector('[role="menu"]').contains(err), e.panel().className])
      .toEqual(['alert', 'لم يكتمل العبور، أعد المحاولة بعد لحظة', false, 'eco-panel show']);
  });

  it('غير العضو: نص العرض وزر الدخول وحده، و«جارٍ الدخول» ثم الجملة الموحّدة عند التعذّر', async () => {
    const e = env();
    e.state = { success: true, ready: true, member: false, invite: true };
    await e.mount().ready; e.door().click();
    const join = e.panel().querySelector('.eco-join');
    expect([e.panel().querySelector('.eco-note').textContent, join.textContent, join.getAttribute('role'), join.getAttribute('aria-describedby'), e.panel().querySelectorAll('.eco-row').length])
      .toEqual([ECO_TEXT.pitch, 'ادخل المنظومة', 'menuitem', 'ecoNote', 0]);
    expect(e.doc.activeElement).toBe(join);
    let gate;
    const held = new Promise((r) => { gate = r; });
    e.join = async () => { await held; return { status: 200, json: async () => ({ success: false }) }; };
    join.click();
    await e.settle(() => e.asked.includes('eco.tool.join'));
    expect([join.disabled, join.textContent]).toEqual([true, 'جارٍ الدخول']);
    gate();
    await e.settle(() => !join.disabled);
    expect([join.textContent, e.panel().querySelector('.eco-err').textContent]).toEqual(['ادخل المنظومة', 'تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل']);
    // ونجاحه يرسم الصفوف
    e.join = MEMBER;
    join.click();
    await e.settle(() => e.panel().querySelectorAll('.eco-row').length > 0);
    expect(e.items()[0].getAttribute('aria-current')).toBe('true');
  });

  it('الإزالة تأخذ كل شيء معها: لا عنصر ولا مستمع ولا مؤقّت', async () => {
    const e = env();
    const hub = e.mount();
    await hub.ready; e.door().click();
    e.doc.getElementById('other').dispatchEvent(new e.win.Event('pointerdown', { bubbles: true }));
    expect(e.c.pending()).toBe(1);
    hub.destroy();
    expect([e.host.children.length, e.c.pending()]).toEqual([0, 0]);
    e.key('Escape'); e.win.dispatchEvent(new e.win.Event('online'));
    await new Promise((r) => setTimeout(r, 0));
    expect(e.host.children.length).toBe(0);
  });

  it('النصوص الموحّدة بلا شرطة من أي نوع، وهي نصوص المخطِّط حرفًا بحرف', () => {
    const src = read('SSPDF/src/lib/ecoHub.js');
    const all = [...Object.values(ECO_TEXT), 'لم يكتمل العبور، أعد المحاولة بعد لحظة', 'مفتوح لك', 'بعضوية المصفوفة', 'يُفتح لك عند اعتماد مسارك'];
    for (const gone of ['يُفتح بحسابك مباشرة', 'يُفتح بدخوله المعتاد', 'باشتراك', 'تعذّر العبور الآن، حاول بعد قليل']) expect(src).not.toContain(gone);
    for (const x of all) { expect(src).toContain('"' + x + '"'); expect(x.replace('Milestone Impact', '')).not.toMatch(/[—–-]/); }
    expect(ECO_TEXT).toEqual({ label: 'منظومة Milestone Impact', here: 'أنت هنا',
      pitch: 'حسابك واحد في أدوات Milestone Impact كلها. ادخل المنظومة لتنتقل بينها بلا تسجيل دخول جديد.',
      join: 'ادخل المنظومة', joining: 'جارٍ الدخول', joinFail: 'تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل', crossing: 'جارٍ العبور', who: 'داخل بحساب', all: 'كل المنصات' });
    const planner = join(process.cwd(), '../planner/src/ui/eco.js');
    if (existsSync(planner)) { const other = readFileSync(planner, 'utf8'); for (const x of all) expect(other).toContain("'" + x + "'"); }
  });

  it('الأنماط: كتلة واحدة برموز الألوان، بترولية ونحاسية، 44 للمس، وخروج 160 وخفوت وحده عند تخفيف الحركة', () => {
    const css = read('SSPDF/src/index.css');
    expect(css).toContain(':root { --eco-petrol: #061318; --eco-copper: #C79A4B; --eco-ink: #F4EFE4; --eco-soft: #C9D3D8; --eco-mute: #8FA0A8; --eco-warn: #F0C9A0; }');
    const block = css.slice(css.indexOf('/* eco-hub:start */'), css.indexOf('/* eco-hub:end */'));
    expect(block.length).toBeGreaterThan(2000);
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(block).toContain('.eco-door{position:relative;display:grid;place-items:center;width:44px;height:44px;');
    expect(block).toContain('.eco-door i{grid-area:1/1;width:10px;height:10px;rotate:45deg;background:var(--eco-copper);');
    // اللوحة شبكة (قرار المالك 2026-12-03): بترولية بحافة نحاسية 20، عرضها 296 ثم 344 بثلاثة أعمدة، وهامشها عن الشاشة 16
    expect(block).toMatch(/\.eco-panel\{[^}]*width:296px;max-width:calc\(100vw - 32px\);[^}]*padding:20px 16px 12px;[^}]*border:1px solid color-mix\(in srgb,var\(--eco-copper\) 22%,transparent\);border-radius:20px;background:radial-gradient\([^;]*var\(--eco-petrol\) 62%\);color:var\(--eco-ink\)/);
    expect(block).toContain('.eco-panel:has(.eco-list[data-cols="3"]){width:344px}');
    expect(block).toContain('.eco-panel .eco-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;');
    expect(block).toContain('.eco-panel .eco-list[data-cols="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}');
    expect(block).toMatch(/\.eco-panel \.eco-row\{[^}]*flex-direction:column;align-items:center;justify-content:center;width:100%;height:128px;min-height:44px;[^}]*border-radius:16px;/);
    // الحال بالشكل: المفتوح معيّن 44 ممتلئ نحاسًا ورمزه بلون البترولي، والحالي بحافة مضيئة، وغير المفتوح مفرّغ بخط خافت
    expect(block).toMatch(/\.eco-panel \.eco-mark\{[^}]*width:44px;height:44px;[^}]*rotate:45deg;border-radius:6px;background:linear-gradient\(135deg,[^;]*var\(--eco-copper\)\);color:var\(--eco-petrol\);/);
    expect(block).toContain('.eco-panel .eco-mark svg{display:block;width:24px;height:24px;rotate:-45deg}');
    expect(block).toMatch(/\.eco-panel \.eco-row\.is-here \.eco-mark,\.eco-panel \.eco-row\.is-crossing \.eco-mark\{box-shadow:0 0 0 1px /);
    expect(block).toContain('.eco-panel .eco-row.is-off .eco-mark{border:1.5px solid color-mix(in srgb,var(--eco-mute) 55%,transparent);background:none;box-shadow:none;color:var(--eco-mute)}');
    expect(block).toMatch(/\.eco-panel \.eco-name\{font-size:14px;font-weight:600;/);
    expect(block).toContain('.eco-panel .eco-sub{display:block;height:17px;font-size:11px;');
    expect(block).toContain('.eco-panel .eco-row:not(.is-here,.is-off) .eco-sub{visibility:hidden}');
    expect(block).toMatch(/\.eco-panel \.eco-join\{grid-column:1\/-1;[^}]*min-height:44px/);
    expect(block).toContain('.eco-door:focus-visible i{outline:2px solid currentColor;outline-offset:3px}');
    expect(block).toContain('.eco-panel .eco-row:focus-visible{outline:2px solid var(--eco-copper);outline-offset:-2px');
    const at = block.indexOf('@media (prefers-reduced-motion: no-preference)');
    const still = block.slice(0, at), motion = block.slice(at);
    expect(motion).toContain('.eco-panel.is-leaving{animation:eco-panel-out .16s cubic-bezier(.4,0,1,1) forwards}');
    expect(motion).toContain('@keyframes eco-panel-out{to{opacity:0;translate:0 -4px}}');
    expect(still).toContain('.eco-panel.is-leaving{pointer-events:none;animation:eco-panel-fade .1s linear forwards}');
    expect(still).toContain('@keyframes eco-panel-fade{to{opacity:0}}');
    expect(still).not.toMatch(/translate|eco-panel-in|eco-breath|eco-gem-in/);
    // الدخول 180 من جهة المعيّن، والمعيّنات تتتابع بفارق 40 وتنتهي قبل 280. ومع تخفيف الحركة خفوت وحده بلا تتابع
    expect(motion).toContain('.eco-panel{animation:eco-panel-in .18s cubic-bezier(.22,1,.36,1)}');
    expect(motion).toContain('@keyframes eco-panel-in{from{opacity:0;translate:0 -6px;scale:.96}}');
    expect(motion).toContain('.eco-panel .eco-mark{animation:eco-gem-in .16s cubic-bezier(.22,1,.36,1) backwards;animation-delay:calc(min(var(--eco-i,0),3)*40ms)}');
    expect(motion).toContain('@keyframes eco-gem-in{from{opacity:0;scale:.6}}');
    expect(3 * 40 + 160).toBeLessThanOrEqual(280);
    expect(still).toMatch(/\.eco-panel\{[^}]*animation:eco-panel-show \.18s linear\}/);
    expect(still).toContain('@keyframes eco-panel-show{from{opacity:0}}');
    const planner = join(process.cwd(), '../planner/src/styles/theme.css');
    if (existsSync(planner)) { const o = readFileSync(planner, 'utf8'); expect(o.slice(o.indexOf('/* eco-hub:start */'), o.indexOf('/* eco-hub:end */'))).toBe(block); }
  });

  it('المكوّن يركّب عند الدخول ويزيل عند الخروج، بلا سكربت مضمّن', () => {
    const jsx = read('SSPDF/src/components/EcoHub.jsx');
    expect(jsx).toContain('if (!client || !active || !host.current) return undefined;');
    expect(jsx).toContain('return () => hub.destroy();');
    expect(jsx).toContain('<div className="eco-host" ref={host} />');
    expect(read('SSPDF/src/lib/ecoHub.js')).not.toMatch(/innerHTML|createElement\(["']script/);
  });
});

// التهذيب (قرار المالك 2026-12-03): لمعة واحدة أول مرة على الجهاز، وطور التنفس لحظة ظهور المعيّن، وضغطة الصف
describe('SSPDF: لمعة المعيّن الأولى وضغطة الصف', () => {
  beforeEach(() => _resetEcoHub());
  it('اللمعة: أول ظهور على الجهاز وحده، بعلامة واحدة في localStorage، ولا تعود', async () => {
    const e = env();
    expect([ECO_GLINT_KEY, e.win.localStorage.getItem('eco.glint')]).toEqual(['eco.glint', null]);
    const first = e.mount(); await first.ready;
    expect([e.door().classList.contains('is-glint'), e.win.localStorage.getItem('eco.glint')]).toEqual([true, '1']);
    expect(e.door().style.getPropertyValue('--eco-t')).toMatch(/^-?\d+ms$/);
    first.destroy();
    await e.mount().ready;
    expect(e.door().classList.contains('is-glint')).toBe(false);
    expect(Object.keys(e.win.localStorage)).toEqual(['eco.glint']);
  });
  it('اللمعة: مع تخفيف الحركة تُكتب العلامة بلا لمعة، ومع تخزين محجوب لا لمعة ولا رمي', () => {
    const calm = env().win;
    calm.matchMedia = () => ({ matches: true });
    expect([ecoGlint(calm), calm.localStorage.getItem('eco.glint'), ecoGlint(calm)]).toEqual([false, '1', false]);
    const moving = env().win;
    moving.matchMedia = () => ({ matches: false });
    expect([ecoGlint(moving), ecoGlint(moving)]).toEqual([true, false]);
    expect(ecoGlint({ get localStorage() { throw new Error('blocked'); } })).toBe(false);
    expect(ecoGlint({})).toBe(false);
  });
  it('الأنماط: لمعة 900 مرة واحدة داخل قاعدة الحركة، وتحويم الخانة نحاس 10% وضغطتها 22% ومعيّنها ينضغط في 200', () => {
    const css = read('SSPDF/src/index.css');
    const block = css.slice(css.indexOf('/* eco-hub:start */'), css.indexOf('/* eco-hub:end */'));
    const motion = block.slice(block.indexOf('@media (prefers-reduced-motion: no-preference)'), block.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(motion).toContain('.eco-door.is-glint i::after{');
    expect(motion).toContain('animation:eco-glint .9s cubic-bezier(.4,0,.2,1) both}');
    expect(motion).toContain('@keyframes eco-glint{from{translate:-110% 0}to{translate:110% 0}}');
    expect(block.replace(motion, '')).not.toMatch(/eco-glint|is-glint/);
    expect(block).toContain('.eco-panel .eco-row:active{background:color-mix(in srgb,var(--eco-copper) 22%,transparent)}');
    expect(block.indexOf('.eco-panel .eco-row:active{')).toBeLessThan(block.indexOf('.eco-panel .eco-row[aria-disabled="true"]{background:none'));
    expect(block).toContain('.eco-panel .eco-row:hover,.eco-panel .eco-row:focus-visible{background:color-mix(in srgb,var(--eco-copper) 10%,transparent)}');
    expect(block).toMatch(/\.eco-panel \.eco-row\{[^}]*transition:background-color \.2s\}/);
    expect(block).toMatch(/\.eco-panel \.eco-mark\{[^}]*transition:scale \.2s,box-shadow \.2s\}/);
    expect(block).toContain('.eco-panel .eco-row:not([aria-disabled="true"]):active .eco-mark{scale:.94}');
  });
});
