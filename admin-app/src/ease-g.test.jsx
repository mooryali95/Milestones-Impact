// @vitest-environment jsdom
// سهولة اللوحة، مجموعة المحتوى والأدوات: المستويات والمصفوفة والمختبر وكاتون وبنك المحتوى والمساعد والمسارات والمنظومة
import React, { act } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({ L: {}, call: {}, sent: [], texts: [] }));
const reply = (map, action, body) => { srv.sent.push([action, body]); const r = map[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); };
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: (a, b) => reply(srv.L, a, b) }));
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: (a, b) => reply(srv.call, a, b) }));
vi.mock('../../src/lib/api.js', async (orig) => ({ ...(await orig()), publicRead: (q) => Promise.resolve(q.startsWith('app_content') ? srv.texts : []) }));
vi.mock('./screens/ItemQuality.jsx', () => ({ default: ({ tool, onBack }) => <div><h2>جودة</h2>{tool}<button onClick={onBack}>أسئلة القياس</button></div> }));
const { UIProvider } = await import('./ui.jsx');
const { Assessment, Levels } = await import('./screens/Methodology.jsx');
const { default: Matrix } = await import('./screens/Matrix.jsx');
const { SITE_TEXT_AR } = await import('./matrix.js');
const { useRoute } = await import('./route.js');
const { default: Lab } = await import('./screens/Lab.jsx');
const { default: KatonBank } = await import('./screens/Katon.jsx');
const { default: ContentBank } = await import('./screens/ContentBank.jsx');
const { RulesEditor } = await import('./screens/GuidanceAdmin.jsx');
const { default: Ecosystem } = await import('./screens/Ecosystem.jsx');
const { default: EcoTool } = await import('./screens/EcoTool.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  srv.L = {}; srv.call = {}; srv.sent = []; srv.texts = [];
  sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '#/leaders/x');
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const show = async (el) => { act(() => root.render(<UIProvider>{el}</UIProvider>)); await tick(); };
const all = (s) => [...host.querySelectorAll(s)];
const btn = (t, scope = host) => [...scope.querySelectorAll('button')].find((b) => b.textContent.trim() === t || b.getAttribute('aria-label') === t);
const click = async (t) => { const b = typeof t === 'string' ? btn(t) : t; expect(b, String(t)).toBeTruthy(); await act(async () => { b.click(); }); await tick(); };
const type = (el, v) => act(() => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const go = async (to) => { await act(async () => { const oldURL = window.location.href; window.history.pushState(null, '', to); window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href })); }); await tick(); };
const dialog = () => host.querySelector('.mid-box');
const sentOf = (a) => srv.sent.filter(([x]) => x === a).map(([, b]) => b);

const MODEL = { id: 1, w_knowledge: 30, w_skill: 45, w_behavior: 25, min_intermediate: 55, min_advanced: 80, floor_intermediate: 25, floor_advanced: 50, borderline: 5 };
describe('المستويات ومعيار التسكين', () => {
  const field = (name) => host.querySelector(`input[aria-label="${name}"]`);
  const CELLS = [{ dimension: 'milestone', level: 'beginner', path_title_ar: 'أساس المعالم', description_ar: 'بداية' }, { dimension: 'impact', level: 'advanced', path_title_ar: 'قيادة الأثر' }];
  const levels = (o = {}) => show(<Levels catalog={{ grid_cells: CELLS, placement_model: [MODEL], ...o.catalog }} reload={o.reload || (() => {})} canWrite={o.canWrite ?? true} />);
  const status = () => host.querySelector('.lv-out[role="status"]').textContent;
  const gold = () => all('.stg-go').map((b) => b.textContent.trim());

  it('خطأ الحد تحت خانته حتى يتغير، ومعه التركيز، ولا حفظ', async () => {
    await levels();
    type(field('المؤشر للاحترافي من 100'), '40');
    await click('احفظ المعيار');
    const input = field('المؤشر للاحترافي من 100');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby')).textContent).toContain('أعلى من حد المتوسط');
    expect(sentOf('admin.save')).toEqual([]);
    type(input, '85');
    expect(field('المؤشر للاحترافي من 100').getAttribute('aria-invalid')).toBeNull();
    expect(host.querySelector('.lv-err')).toBeNull();
  });
  it('الحقل المفرّغ لا يُحفظ صفرًا', async () => {
    await levels();
    type(field('الحد الأدنى للمتوسط'), '');
    await click('احفظ المعيار');
    expect(document.activeElement).toBe(field('الحد الأدنى للمتوسط'));
    expect(host.querySelector('.lv-err').textContent).toBe('اكتب رقمًا من 0 إلى 100');
    expect(sentOf('admin.save')).toEqual([]);
  });
  it('لا حفظ بلا تغيير ويُقال ذلك، والمغادرة بتغيير تسأل، وبعد الحفظ لا تسأل', async () => {
    window.history.replaceState(null, '', '#/leaders/levels');
    await levels();
    expect(btn('احفظ المعيار')).toBeUndefined();
    expect(host.textContent).toContain('لا تعديل بعد');
    expect(gold()).toEqual(['احسب']);
    type(field('وزن المواقف'), '10');
    expect(host.textContent).toContain('تعديلات لم تُحفظ');
    expect(gold()).toEqual(['احفظ المعيار']);
    await go('#/leaders/certificates');
    expect(dialog().textContent).toContain('في معيار التسكين');
    expect(window.location.hash).toBe('#/leaders/levels');
    await click('إلغاء');
    await click('احفظ المعيار');
    expect(sentOf('admin.save')[0].row.w_skill).toBe(10);
    // زر الحفظ يزول مع نجاحه، فالتركيز في سطره لا في لا مكان
    expect(document.activeElement.textContent).toContain('لا تعديل بعد');
    await go('#/leaders/certificates');
    expect(dialog()).toBeNull();
  });
  it('نتيجة التجربة بلا فاصلين متتاليين، وعلاماتها ظاهرة', async () => {
    await levels();
    type(field('المعرفة بالمئة'), '90'); type(field('المواقف بالمئة'), '90'); type(field('الممارسة بالمئة'), '20');
    expect(status()).toBe('تغيّرت الأرقام، فاحسب من جديد');
    await click('احسب');
    expect(status()).toContain('المؤشر المركّب');
    expect(status()).toContain('المستوى');
    expect(status()).toContain('اختبار مرتفع وممارسة ذاتية منخفضة');
    expect(status()).not.toMatch(/·|undefined|NaN/);
    type(field('المعرفة بالمئة'), '900');
    await click('احسب');
    expect(status()).toBe('أدخل نسبًا صحيحة من 0 إلى 100');
  });
  it('التجربة بالمكتوب قبل حفظه ويُقال ذلك، والصدر من المحفوظ', async () => {
    await levels();
    expect(host.textContent).not.toContain('قبل حفظها');
    type(field('المؤشر للمتوسط من 100'), '20');
    type(field('الحد الأدنى للمتوسط'), '10');
    await click('احسب');
    expect(host.textContent).toContain('بالأرقام المكتوبة الآن، قبل حفظها');
    expect(status()).toContain('متوسط');
    expect(host.querySelector('.stg-line').textContent).toBe('المتوسط من 55، والاحترافي من 80');
    expect(host.querySelector('.lv-ax').textContent).toContain('20 متوسط');
  });
  it('أوزان مجموعها غير 100 تُقبل ويُقال كيف تُحسب', async () => {
    await levels();
    type(field('وزن المواقف'), '130');
    type(field('وزن المواقف'), '95');
    expect(host.textContent).toContain('مجموعها 150، فيُحسب كل وزن بنسبته منه');
    await click('احفظ المعيار');
    expect(sentOf('admin.save')[0].row.w_skill).toBe(95);
  });
  it('جدول المعاني: العنوان يفتح النموذج نفسه، والغائب له نصه، وما يراه المشارك مذكور', async () => {
    await levels();
    expect(all('.lv-cell')).toHaveLength(9);
    expect(host.textContent).toContain('بلا عنوان مسار');
    expect(host.textContent).toContain('بلا وصف بعد');
    expect(host.textContent).toContain('ولا يراه المشارك');
    await click('أساس المعالم، إدارة المشروعات، تأسيسي');
    expect(document.querySelector('[role="dialog"]').textContent).toContain('وصف المستوى (مرجع الفريق، لا يظهر للمشارك)');
    expect(document.querySelector('[role="dialog"] input').value).toBe('أساس المعالم');
  });
  it('من لا يملك التحرير يقرأ كل شيء ويجرّب، ولا حقل معيار ولا حفظ', async () => {
    await levels({ canWrite: false, catalog: { running_cohort: 'نوفمبر' } });
    expect(all('.lv-cols input, .lv-cell button')).toEqual([]);
    expect(host.querySelector('.lv-cols').textContent).toContain('55');
    expect(host.textContent).toContain('أساس المعالم');
    expect(host.querySelector('[role="note"]').textContent).toContain('دفعة «نوفمبر» جارية');
    expect(host.textContent).not.toContain('لا تعديل بعد');
    expect(btn('احسب')).toBeTruthy();
  });
  it('بعد الحفظ تبقى الحقول مقفلة حتى يصل الكتالوج، فلا يضيع ما يُكتب قبله', async () => {
    let arrive;
    await levels({ reload: () => new Promise((r) => { arrive = r; }) });
    type(field('المؤشر للمتوسط من 100'), '60');
    await click('احفظ المعيار');
    expect(sentOf('admin.save')).toHaveLength(1);
    expect(field('المؤشر للمتوسط من 100').readOnly).toBe(true);
    await act(async () => { arrive(); });
    expect(field('المؤشر للمتوسط من 100').readOnly).toBe(false);
  });
  it('وزن فارغ لا يُقرأ لقارئ الشاشة صفرًا', async () => {
    await levels();
    expect(host.textContent).toContain('نصيب كل جانب من المؤشر: المواقف 45%، المعرفة 30%، الممارسة 25%');
    type(field('وزن المعرفة'), '');
    expect(host.textContent).not.toMatch(/نصيب كل جانب|المعرفة 0%|مجموعها/);
  });
  it('رد {success:true} وحده لا يُسقط الصفحة ولا يعرض افتراضيًا كأنه المحفوظ', async () => {
    const reload = vi.fn();
    await show(<Levels catalog={{ success: true }} reload={reload} canWrite />);
    expect(host.textContent).toContain('لم يصل معيار التسكين');
    expect(host.textContent).toContain('لم تصل معاني المستويات');
    expect(host.textContent).not.toMatch(/undefined|NaN|المتوسط من/);
    expect(all('input')).toEqual([]);
    // فعل واحد لإعادة القراءة: الكتالوج واحد
    expect(btn('حاول مرة أخرى')).toBeUndefined();
    await click('أعد القراءة');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('أسئلة القياس', () => {
  const catalog = {
    instruments: [{ id: 'i1', key: 'base-v2', kind: 'baseline', version: 2, title_ar: 'القبلي', active: true }, { id: 'i2', key: 'post-v2', kind: 'post', version: 2, title_ar: 'البعدي', active: true }],
    locked_instruments: [], questions: [{ id: 'q1', instrument_id: 'i2', dimension: 'impact', tier: 'knowledge', code: 'I-K1', text_ar: 'سؤال الأثر', sort: 1, active: true, options: [] }],
  };
  const page = () => show(<Assessment catalog={catalog} reload={() => {}} canWrite />);
  it('الأداة والإطار والعرض في العنوان، ويعود إليها من فتح الرابط', async () => {
    window.history.replaceState(null, '', '#/leaders/assessment');
    await page();
    type(host.querySelector('select'), 'i2');
    await click(all('.stg-tabs button')[1]);
    await click('راجع جودة الأسئلة');
    expect(window.location.hash).toBe('#/leaders/assessment?tool=post-v2&dim=impact&view=quality');
    act(() => root.render(null));
    await page();
    expect(host.querySelector('select').value).toBe('i2');
    expect(host.querySelector('h2').textContent).toBe('جودة');
    await click('أسئلة القياس');
    expect(window.location.hash).toBe('#/leaders/assessment?tool=post-v2&dim=impact');
    expect(host.querySelector('select').value).toBe('i2');
    expect(host.querySelector('.stg-tabs [aria-pressed="true"]').textContent).toContain('تحويل المشروع إلى أثر');
    expect(host.textContent).toContain('سؤال الأثر');
    await click('سؤال الأثر');
    expect(btn('اكتب تلميحًا')).toBeTruthy();
    expect(host.querySelector('[role="note"]').textContent).toContain('لجنة القياس');
    expect(host.querySelector('[role="note"]').textContent).not.toMatch(/supabase|ترحيل|المستودع/);
  });
});

describe('مصفوفة التأثير', () => {
  const REG = { id: 1, name: 'هيئة التطوير', registeredAt: '2026-10-01', updatedAt: '2026-10-28', submitted: true, reopenRequested: true, dates: { 'creation-1': '2026-11-01' }, confirmed: {} };
  const App = () => { const r = useRoute(); return <Matrix canWrite tab={r.tab} id={r.id} />; };
  const open = async (hash) => { window.history.replaceState(null, '', hash); srv.call['list-regs'] = () => ({ success: true, registrations: [{ ...REG }] }); await show(<App />); };

  it('رفض إعادة الفتح يسأل باسم الجهة، ولا يمحو موعدًا لم يُحفظ', async () => {
    await open('#/matrix/regs/1');
    type(all('input[type=date]')[1], '2026-12-05');
    await click('ارفض الطلب');
    expect(dialog().textContent).toContain('هيئة التطوير');
    expect(sentOf('update-reg')).toEqual([]);
    await click('رفض الطلب');
    expect(sentOf('update-reg')[0].fields).toEqual({ reopenRequested: false });
    expect(all('input[type=date]')[1].value).toBe('2026-12-05');
  });
  it('الرجوع بموعد لم يُحفظ يسأل، وبعد الحفظ يعود مباشرة', async () => {
    await open('#/matrix/regs/1');
    type(all('input[type=date]')[1], '2026-12-05');
    await go('#/matrix/regs');
    expect(dialog().textContent).toContain('في المواعيد');
    await click('إلغاء');
    expect(all('input[type=date]')[1].value).toBe('2026-12-05');
    await click('احفظ المواعيد');
    await go('#/matrix/regs');
    expect(dialog()).toBeNull();
    expect(host.querySelector('.mx-table')).toBeTruthy();
  });
  it('القسم الداخلي في العنوان، والتسجيل غير الموجود يقال', async () => {
    await open('#/matrix/regs/1');
    await click('الشبكة');
    expect(window.location.hash).toBe('#/matrix/regs/1?part=network');
    act(() => root.render(null));
    await open('#/matrix/regs/1?part=network');
    expect(btn('الشبكة').className).toContain('on');
    expect(window.location.hash).toBe('#/matrix/regs/1?part=network');
    await go('#/matrix/regs/999');
    expect(host.textContent).toContain('هذا التسجيل غير موجود');
    expect(host.querySelector('.mx-table')).toBeNull();
    expect(btn('→ كل التسجيلات')).toBeTruthy();
  });
  it('المحتوى: تبديل القسم أو العملية بنص لم يُحفظ يسأل', async () => {
    srv.texts = [{ key: 'welcome_hint', value: 'أ' }, { key: 'my_key', value: 'ب' }];
    await open('#/matrix/content');
    await click(all('.la-reqs .la-link')[0]);
    type(host.querySelector('.mx-edit textarea'), 'بصيرة');
    await click('نصوص الموقع');
    expect(dialog().textContent).toContain('في المحتوى');
    await click('إلغاء');
    expect(host.querySelector('.mx-edit textarea').value).toBe('بصيرة');
    await click(all('.la-reqs .la-link')[1]);
    expect(dialog()).toBeTruthy();
    await click('إلغاء');
    await click('احفظ العملية');
    await click('نصوص الموقع');
    expect(dialog()).toBeNull();
    expect(window.location.hash).toBe('#/matrix/content?part=texts');
    // اسم عربي وموضع لما يُعرف، والرمز لما لا اسم له وحده
    expect(host.querySelector('textarea[aria-label="عنوان البداية المقترحة"]')).toBeTruthy();
    expect(all('.mx-text code').map((x) => x.textContent)).toEqual(['my_key']);
    type(host.querySelector('textarea[aria-label="my_key"]'), 'ج');
    await go('#/matrix/overview');
    expect(dialog()).toBeTruthy();
    await click('إلغاء');
    expect(window.location.hash).toBe('#/matrix/content?part=texts');
  });
  it('لكل نص يقرؤه تطبيق المصفوفة اسم عربي', () => {
    const dir = `${process.cwd()}/src/`;
    const files = readdirSync(dir, { recursive: true }).filter((f) => /\.jsx?$/.test(f)).map((f) => readFileSync(dir + f, 'utf8')).join('\n');
    const used = [...new Set([...files.matchAll(/appContent\.([a-z_]+)/g)].map((m) => m[1]))].sort();
    expect(used.length).toBeGreaterThan(5);
    expect(Object.keys(SITE_TEXT_AR).sort()).toEqual(used);
  });
  it('التبعيات مربعات: النقرة تضيف واحدة ولا تمسح غيرها', async () => {
    await open('#/matrix/content');
    await click(all('.la-reqs .la-link')[0]);
    expect(host.querySelector('select[multiple]')).toBeNull();
    const boxes = () => [...host.querySelectorAll('.mx-deps')[0].querySelectorAll('input')];
    await click(boxes()[0]); await click(boxes()[4]);
    expect(boxes().filter((x) => x.checked)).toHaveLength(2);
    await click('احفظ العملية');
    expect(sentOf('save-process')[0].updates.feeds).toHaveLength(2);
  });
});

describe('مختبر القائد', () => {
  const ITEM = { id: 't1', title_ar: 'خريطة', kind: 'tool', dimension: 'milestone', min_level: 'beginner', minutes: 5, points: 10, audience: 'approved', active: true, stats: { people: 1, attempts: 2, avg_best: 50, mastered: 0 } };
  let item;
  beforeEach(() => {
    item = { ...ITEM };
    srv.L['admin.lab'] = () => ({ success: true, orgs: [], grants: [], mastery: 80, audiences: { approved: 'لكل المعتمدين', granted: 'بمنح' }, items: [{ ...item }] });
    srv.L['admin.lab-item'] = (b) => { const { id, ...p } = b; if (id) item = { ...item, ...p }; return { success: true }; };
    srv.L['admin.lab-preview'] = { success: true, spec: { steps: [] } };
  });
  it('الحفظ يُقال في الصف ومعه تراجع يعيد القيمة، والتعذّر في الصف نفسه', async () => {
    await show(<Lab canWrite />);
    await click(host.querySelector('.lt-on input'));
    expect(sentOf('admin.lab-item')[0]).toEqual({ id: 't1', active: false });
    expect(host.querySelector('.lt-acts').textContent).toContain('حُفظ');
    await click('تراجع عن تعديل خريطة');
    expect(sentOf('admin.lab-item')[1]).toEqual({ id: 't1', active: true });
    expect(host.querySelector('.lt-on input').checked).toBe(true);
    srv.L['admin.lab-item'] = { success: false, message: 'الخادم مشغول' };
    type(host.querySelector('.lt-aud select'), 'granted'); await tick();
    expect(host.querySelector('.lt-acts [role="alert"]').textContent).toContain('الخادم مشغول');
    expect(host.querySelector('.lt-aud select').value).toBe('approved');
  });
  it('المعاينة تأخذ التركيز إلى عنوانها، والإغلاق يعيده إلى زرها', async () => {
    await show(<Lab canWrite />);
    await click('عاين خريطة كمشارك');
    expect(document.activeElement.textContent).toContain('معاينة كمشارك');
    await click('إغلاق');
    expect(document.activeElement).toBe(btn('عاين خريطة كمشارك'));
  });
});

describe('بنك كاتون', () => {
  const topic = (x) => ({ id: 't1', title_ar: 'القيمة', status: 'published', layers: {}, sentences: [{ id: 's1', question: 'what', key: 'true', text_ar: 'جملة', answers: 72, distribution: {} }], issues: [], ...x });
  const bank = async (t) => { srv.L['admin.katon'] = { success: true, points: { right: { 1: 1, 2: 2, 3: 3 }, wrong: { 1: 0, 2: -2, 3: -6 } }, stances: [], topics: [t] }; await show(<KatonBank canWrite />); };
  it('الإيقاف يسأل باسم الموضوع ويقول ما يحدث لإجاباته', async () => {
    await bank(topic());
    await click('إيقاف');
    expect(sentOf('admin.katon-topic-save')).toEqual([]);
    expect(dialog().textContent).toContain('القيمة');
    expect(dialog().textContent).toContain('72 إجابة');
    await click(btn('إيقاف', dialog()));
    expect(sentOf('admin.katon-topic-save')[0].row.status).toBe('draft');
  });
  it('الموضوع الناقص بلا «نشر»: زره يفتح جمله', async () => {
    await bank(topic({ status: 'draft', issues: ['ينقصه جملتان خاطئتان'] }));
    expect(btn('نشر')).toBeUndefined();
    expect(host.textContent).toContain('ينقصه جملتان خاطئتان');
    await click('أكمل الجمل');
    expect(host.querySelector('ol.la-reqs').textContent).toContain('جملة');
    expect(document.activeElement).toBe(host.querySelector('ol.la-reqs'));
  });
  it('الذهبي لموضوع جديد وحده، و«نشر» نص في السطر', async () => {
    await bank(topic({ status: 'draft' }));
    expect(all('.dy-gold, .stg-go').map((b) => b.textContent.trim())).toEqual(['موضوع جديد']);
    await click('نشر');
    expect(sentOf('admin.katon-topic-save')[0].row.status).toBe('published');
  });
  it('المؤرشف: النشر أهدأ من الإعادة، والإعادة مسودة بلا سؤال', async () => {
    await bank(topic({ status: 'archived' }));
    expect(btn('نشر').classList.contains('quiet')).toBe(true);
    expect(btn('أعده مسودة').classList.contains('quiet')).toBe(false);
    await click('أعده مسودة');
    expect(dialog()).toBeNull();
    expect(sentOf('admin.katon-topic-save')[0].row.status).toBe('draft');
  });
});

describe('بنك المحتوى', () => {
  const catalog = { tracks: [{ key: 'M1I2L1', title_ar: 'مسار الأثر' }], content_items: [{ id: 'c1', kind: 'link', title_ar: 'مقال', url: 'https://x.co', dimension: null, active: false, required: true, sort: 1, track_keys: ['M1I1L1'] }] };
  it('الموقوفة تقول ذلك وأزرارها بلا شطب، والمسارات تُختار بأسمائها', async () => {
    await show(<ContentBank catalog={catalog} reload={() => {}} canWrite />);
    const row = host.querySelector('.bk-sec li.is-off');
    expect(row.textContent).toContain('موقوفة');
    expect(row.classList.contains('off')).toBe(false);
    await click('أفعال أخرى: مقال');
    await click([...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent === 'تحرير'));
    const set = all('.la-multi')[0];
    expect(set.querySelectorAll('input[type=checkbox]')).toHaveLength(27);
    type(set.querySelector('input[type=search]'), 'الأثر');
    // المطابق، ومعه المختار
    expect([...set.querySelectorAll('.la-check')].map((x) => x.textContent.trim())).toEqual(['M1I1L1', 'مسار الأثر · M1I2L1']);
    await click(set.querySelectorAll('input[type=checkbox]')[1]);
    await click('حفظ');
    expect(sentOf('admin.save')[0].row).toMatchObject({ id: 'c1', track_keys: ['M1I1L1', 'M1I2L1'], exclude_tracks: [] });
  });
});

describe('توجيهات المساعد', () => {
  it('المغادرة بنص لم يُحفظ تسأل، وبعد الحفظ لا', async () => {
    window.history.replaceState(null, '', '#/leaders/ai/guidance');
    await show(<RulesEditor d={{ settings: { extra_rules: '' } }} canWrite onSaved={() => {}} />);
    type(host.querySelector('textarea'), 'استعمل «المعلم»');
    expect(host.textContent).toContain('تعديلات لم تُحفظ');
    await go('#/leaders/ai/access');
    expect(dialog().textContent).toContain('في توجيهات المساعد');
    await click('إلغاء');
    await click('احفظ التوجيهات');
    await go('#/leaders/ai/access');
    expect(dialog()).toBeNull();
  });
});

describe('المنظومة وأدواتها', () => {
  const OK = { success: true, ready: true };
  const FAIL = { success: false, message: 'الخادم مشغول' };
  it('تعذّر الصفحة: لا أصفار ولا جدول، ورسالة واحدة', async () => {
    srv.call = { 'eco-overview': FAIL, 'eco-apps': FAIL, 'eco-grants': FAIL, 'eco-upgrades': FAIL };
    await show(<Ecosystem />);
    expect(host.querySelector('.eco-facts')).toBeNull();
    expect(host.querySelector('table')).toBeNull();
    expect(all('[role="alert"]')).toHaveLength(1);
  });
  it('تعذّر قسم وحده يبقي عنوانه وسببه، والإعادة تحمّله', async () => {
    srv.call = { 'eco-overview': { ...OK, people: [] }, 'eco-apps': FAIL, 'eco-grants': FAIL, 'eco-upgrades': FAIL };
    await show(<Ecosystem />);
    const names = () => all('section').filter((s) => s.querySelector('[role="alert"]')).map((s) => s.getAttribute('aria-label'));
    expect(names()).toEqual(['طلبات الترقية', 'منح المنصات', 'المنصات']);
    srv.call['eco-upgrades'] = { ...OK, requests: [{ id: 'r', email: 'a@x.sa', app: 'planner', status: 'pending', requested_at: '2026-12-01' }] };
    await click(btn('حاول مرة أخرى', host.querySelector('section[aria-label="طلبات الترقية"]')));
    expect(names()).toEqual(['منح المنصات', 'المنصات']);
    expect(host.textContent).toContain('a@x.sa');
  });
  it('«امنح» المعطل يقول ما ينقص حتى يصح البريد', async () => {
    srv.call = { 'eco-overview': { ...OK, people: [] }, 'eco-grants': { ...OK, grants: [{ email: 'b@x.sa', app: 'planner', active: true }], can_manage: true }, 'eco-apps': { ...OK, apps: [{ key: 'planner', name: 'المخطِّط', connected: true, sso: true, gate: 'entitled', links: 0 }], can_manage: true } };
    await show(<Ecosystem />);
    const form = host.querySelector('.eco-grant');
    expect(form.textContent).toContain('يلزم بريد صحيح أولًا');
    type(form.querySelector('input'), 'sara@x.sa');
    expect(form.textContent).not.toContain('يلزم بريد');
    expect(btn('امنح', form).disabled).toBe(false);
  });
  it.each(['planner', 'sspdf'])('%s: تعذّر التحميل بلا مجاميع ولا بحث ولا جدول', async (app) => {
    srv.call = { 'eco-tool': FAIL };
    await show(<EcoTool app={app} />);
    expect(host.querySelector('[role="alert"]').textContent).toContain('الخادم مشغول');
    expect(host.querySelector('.eco-facts, table, input')).toBeNull();
    srv.call = { 'eco-tool': { ...OK, people: [], totals: {} } };
    await click('حاول مرة أخرى');
    expect(host.querySelector('.eco-facts')).toBeTruthy();
    expect(host.querySelector('table')).toBeTruthy();
  });
});
