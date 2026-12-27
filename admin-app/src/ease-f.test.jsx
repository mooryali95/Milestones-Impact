// @vitest-environment jsdom
// سهولة الاستخدام، المجموعة «و»: البريد والأثر والشهادات والتواصل والزيارات والإعدادات والدخول
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [], reply: {}, wide: true }));
const answer = (action, body) => { net.calls.push([action, body]); const r = net.reply[action]; return r instanceof Error ? Promise.reject(r) : Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); };
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(answer) }));
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: vi.fn(answer) }));
vi.mock('./passkey.js', () => ({ passkeySupported: () => false, passkeyGet: vi.fn(), passkeyCancelled: () => false }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useWide: () => net.wide }));
vi.mock('./ops-watch.js', async (orig) => ({ ...(await orig()), useOpsHealth: () => ({ data: { slack: { configured: true }, alerts: {} }, failed: false }) }));

const { UIProvider, useUI } = await import('./ui.jsx');
const { RatersQueue, default: Impact } = await import('./screens/Impact.jsx');
const { Settings } = await import('./screens/ImpactRules.jsx');
const { default: SusPanel } = await import('./screens/SusPanel.jsx');
const { default: NotifyRouting } = await import('./screens/NotifyRouting.jsx');
const { default: MailGallery } = await import('./screens/MailGallery.jsx');
const { default: Broadcast } = await import('./screens/Broadcast.jsx');
const { default: Certificates } = await import('./screens/Certificates.jsx');
const { CertPreview } = await import('./cert.jsx');
const { default: Contacts } = await import('./screens/Contacts.jsx');
const { rowState } = await import('./contacts.js');
const AS = await import('./screens/AppSettings.jsx');
const Vis = await import('./screens/Visits.jsx');
const { default: Login } = await import('./screens/Login.jsx');
const { MetricsGlossary } = await import('./MetricInfo.jsx');
const { SCORECARD_AR } = await import('../../supabase/functions/leaders-api/labels.js');
const { DEFAULTS } = await import('../../supabase/functions/leaders-api/settings.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.CSS ||= { escape: String };
window.HTMLElement.prototype.scrollIntoView = () => {};
let host, root;
beforeEach(() => {
  net.calls.length = 0; net.reply = {}; net.wide = true;
  sessionStorage.clear(); localStorage.clear(); window.history.replaceState(null, '', '/#/');
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); });
const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await flush(); };
const at = (hash) => window.history.replaceState(null, '', hash);
const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (x) => { const b = typeof x === 'string' ? btn(x) : x; expect(b, String(x)).toBeTruthy(); await act(async () => { b.click(); }); await flush(); };
const type = (el, v) => act(async () => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
});
const sent = (a) => net.calls.filter(([x]) => x === a).map(([, b]) => b);
const qs = () => new URLSearchParams(window.location.hash.split('?')[1] || '');
const popped = () => act(async () => { await new Promise((r) => { window.addEventListener('popstate', () => setTimeout(r, 0), { once: true }); window.history.back(); }); });

describe('إعدادات الحكم بالتغير (130)', () => {
  const model = { rci_sd: 10, rci_reliability: 0.8, impact_min_n: 30, rater_threshold: 5, rci_practice: 3 };
  const field = (k) => host.querySelector(`input[name="${k}"]`);
  // كل إعداد سطر، و«عدّل» يفتح حقله مكانه
  const edit = (name) => click(host.querySelector(`button[aria-label="عدّل ${name}"]`));
  it('الحقل المفرَّغ يُرفض تحته ولا يُرسل صفرًا، والخارج عن مداه كذلك', async () => {
    await show(<Settings model={model} canWrite onSaved={() => {}} />);
    expect(btn('احفظ الإعدادات')).toBeUndefined();
    await edit('فرق تقدير المدير والذاتي');
    expect(document.activeElement).toBe(field('rater_threshold'));
    await type(field('rater_threshold'), '');
    expect(document.getElementById('im-d-rater_threshold').textContent).toContain('القيمة الافتراضية 15');
    await click('احفظ الإعدادات');
    expect(sent('admin.save')).toEqual([]);
    expect(document.activeElement).toBe(field('rater_threshold'));
    expect(field('rater_threshold').getAttribute('aria-describedby').split(' ')[0]).toBe('im-e-rater_threshold');
    await type(field('rater_threshold'), '5');
    await edit('ثبات القياس');
    await type(field('rci_reliability'), '1.4');
    await click('احفظ الإعدادات');
    expect(document.getElementById('im-e-rci_reliability').textContent).toContain('بين 0 و1');
    expect(sent('admin.save')).toEqual([]);
  });
  it('يُرسل ما تغيّر وحده، وما لا قيمة له يعرض الافتراضي ولا يُحفظ عنه شيء', async () => {
    const onSaved = vi.fn();
    await show(<Settings model={model} canWrite onSaved={onSaved} />);
    expect(document.getElementById('im-d-min_behavior_items')).not.toBeNull();
    await edit('العدد الكافي من المشاركين');
    await type(field('impact_min_n'), '40');
    await click('احفظ الإعدادات');
    expect(sent('admin.save')).toEqual([{ entity: 'placement_model', row: { id: 1, impact_min_n: 40 } }]);
    expect(onSaved).toHaveBeenCalledOnce();
    expect(btn('احفظ الإعدادات')).toBeUndefined();
  });
});

describe('الأثر والتحليل (42 و167 و170)', () => {
  it('تعذّر المقيّمين وسهولة الاستخدام يُقال ويُعاد، ولا يختفي القسم بصمت', async () => {
    net.reply['admin.raters-awaiting'] = { success: false }; net.reply['admin.sus'] = new Error('شبكة');
    await show(<><RatersQueue canWrite /><SusPanel /></>);
    const alerts = () => [...host.querySelectorAll('[role="alert"]')].map((x) => x.textContent);
    expect(alerts()).toHaveLength(2);
    expect(alerts()[0]).toContain('تعذّرت قراءة المقيّمين المنتظرين');
    net.reply['admin.raters-awaiting'] = { success: true, raters: [] };
    await click(host.querySelector('[role="alert"] button'));
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toContain('سهولة الاستخدام');
  });
  const props = { orgs: [{ id: 'o1', name: 'جهة أ' }, { id: 'o2', name: 'جهة ب' }], catalog: { success: true, instruments: [] }, canWrite: true, reload: () => {}, onTab: () => {} };
  const impact = { success: true, counts: { baseline: 1, post: 0, paired: 0 }, metrics: {}, participants: [{ id: 'p1', full_name: 'سارة', baseline_at: '2026-01-01' }] };
  it('الجهة من العنوان تصل الطلب وتبقى في التبويب التالي، واسم المشارك زر', async () => {
    net.reply['admin.impact'] = impact; net.reply['admin.raters-awaiting'] = { success: true, raters: [] }; net.reply['admin.outcomes'] = { success: false, message: 'x' };
    at('#/leaders/impact?org=o2');
    const onPerson = vi.fn();
    await show(<Impact {...props} onPerson={onPerson} />);
    expect(sent('admin.impact')).toEqual([{ organization_id: 'o2' }]);
    const name = host.querySelector('.im-name button');
    expect(name.textContent).toBe('سارة');
    expect(name.closest('li').hasAttribute('tabindex')).toBe(false);
    await click(name);
    expect(onPerson.mock.calls).toEqual([['p1']]);
    const tab = [...host.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('أثر المبادرات') || b.textContent.trim().startsWith('المبادرات'));
    await click(tab);
    expect(qs().get('org')).toBe('o2');
  });
});

describe('البريد (132 و157 و158 و160 و162)', () => {
  const routing = (over) => ({ success: true, owner: true, ready: true, settings: { preset: 'balanced', rows: {}, digest_hour: 8 }, saved: true, counts: {}, days: 7, decision_queue: { values: DEFAULTS.decision_queue, experts: [] }, ...over });
  it('التوجيه: تعذّر بزر إعادة، وتعديل لم يُحفظ يسأل قبل المغادرة', async () => {
    net.reply['admin.notify-routing'] = { success: false, message: 'الخادم مشغول' };
    at('#/leaders/email?view=routing');
    await show(<NotifyRouting />);
    expect(host.textContent).toContain('الخادم مشغول');
    net.reply['admin.notify-routing'] = routing();
    await click(host.querySelector('.la-err button, [role="alert"] button'));
    await type(host.querySelector('select[aria-label^="ساعة الملخص"]'), '10');
    const oldURL = window.location.href;
    await act(async () => { window.history.pushState(null, '', '#/leaders/orgs'); window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL, newURL: window.location.href })); });
    expect(document.querySelector('.mid-box').textContent).toContain('في قواعد التنبيهات');
    expect(window.location.hash).toBe('#/leaders/email?view=routing');
    await click('إلغاء');
    expect(host.querySelector('select[aria-label^="ساعة الملخص"]').value).toBe('10');
  });
  it('القوالب: القالب في العنوان، والتعذّر يُعاد', async () => {
    net.reply['admin.mail-gallery'] = { success: false, message: 'مشغول' };
    at('#/leaders/email?view=templates&key=b');
    await show(<MailGallery canWrite />);
    net.reply['admin.mail-gallery'] = { success: true, mails: [{ key: 'a', label: 'أولى', family: 'journey', subject: 'س1', html: '' }, { key: 'b', label: 'ثانية', family: 'journey', subject: 'س2', html: '' }] };
    await click(host.querySelector('.la-err button, [role="alert"] button'));
    expect(host.querySelector('section[aria-label]').getAttribute('aria-label')).toBe('معاينة: ثانية');
    await click('أولى');
    expect(qs().get('key')).toBe('a'); expect(qs().get('view')).toBe('templates');
  });
  it('التنبيه: ما كُتب يعود بعد المغادرة، والمنع تحت حقله', async () => {
    net.reply['admin.broadcast-log'] = { success: true, items: [], ready: true };
    net.reply['admin.broadcast-options'] = { success: true, people: [{ id: '11111111-1111-4111-8111-111111111111', name: 'سارة' }], cohorts: [], groups: [], orgs: [] };
    await show(<Broadcast canWrite />);
    await type(document.getElementById('bc-title'), 'موعد الجلسة');
    await click('عاين قبل الإرسال');
    expect(document.getElementById('bc-who').getAttribute('aria-describedby')).toBe('bc-e-who');
    expect(document.activeElement.id).toBe('bc-who');
    await type(document.getElementById('bc-who'), 'سارة');
    await click(host.querySelector('.bc-hits button'));
    await click('عاين قبل الإرسال');
    expect(document.activeElement.id).toBe('bc-body');
    expect(sent('admin.broadcast-preview')).toEqual([]);
    await show(<i />);
    await show(<Broadcast canWrite />);
    expect(document.getElementById('bc-title').value).toBe('موعد الجلسة');
    expect(host.querySelector('.bc-picked').textContent).toContain('سارة');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('11111111-1111-4111-8111-111111111111');
    await click('ابدأ من جديد');
    expect(document.getElementById('bc-title').value).toBe('');
    expect(host.querySelector('.bc-picked')).toBeNull();
  });
});

describe('الشهادات (163 و164 و165)', () => {
  it('نافذة الإلغاء: زر الإبقاء باسمه، والسبب مطلوب قبل إغلاقها', async () => {
    let got = 'لم يُجب';
    function Ask() { const { prompt } = useUI(); return <button onClick={async () => { got = await prompt('سبب؟', '', { danger: true, ok: 'إلغاء الشهادة', no: 'أبقِها سارية', need: 'اكتب السبب أولًا' }); }}>اسأل</button>; }
    await show(<Ask />);
    await click('اسأل'); await click('إلغاء الشهادة');
    expect(got).toBe('لم يُجب');
    expect(document.getElementById('mid-need').textContent).toBe('اكتب السبب أولًا');
    await type(document.querySelector('.mid-in'), 'خطأ في الاسم');
    await click('إلغاء الشهادة');
    expect(got).toBe('خطأ في الاسم');
    await click('اسأل'); await click('أبقِها سارية');
    expect(got).toBeNull();
  });
  it('زر حفظ النموذج يظهر حين يتغير شيء وحده', async () => {
    net.reply['admin.cert-settings'] = { success: true, settings: { enabled: true, program_ar: 'برنامج', program_en: '' }, held: [] };
    net.reply['admin.certificates'] = { success: true, certificates: [], checks: 0 };
    net.reply['admin.cert-preview'] = { success: false, message: 'x' };
    await show(<Certificates canWrite onPerson={() => {}} />);
    await click(document.getElementById('ce-tab-model'));
    expect(btn('احفظ النموذج')).toBeUndefined();
    await type(host.querySelector('.ce-grid input'), 'برنامج جديد');
    expect(btn('احفظ النموذج')).toBeTruthy();
  });
  it('تعذّر المعاينة: جملة عربية وزر، بلا نص الخطأ التقني', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    net.reply['admin.cert-preview'] = new Error('Failed to fetch dynamically imported module');
    await show(<CertPreview body={{ a: 1 }} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
    expect(host.textContent).toContain('تعذّرت المعاينة الآن');
    expect(host.textContent).not.toContain('Failed');
    const n = net.calls.length;
    await click('حاول مرة أخرى');
    await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
    expect(net.calls.length).toBeGreaterThan(n);
  });
});

describe('طلبات التواصل (154 و155 و156)', () => {
  const rows = Array.from({ length: 3 }, (_, i) => ({ id: i + 1, name: `شخص ${i + 1}`, email: `a${i}@x.sa`, status: 'read', created_at: `2026-12-0${i + 1}T10:00:00Z`, message: 'م' }));
  beforeEach(() => { net.reply['list-contacts'] = { success: true, contacts: rows }; at('#/contacts'); });
  it('الطلب المفتوح في العنوان ويُفتح من رابطه', async () => {
    await show(<Contacts />);
    await click(host.querySelector('[data-ct-id="2"].ct-open, [data-ct-id="2"] .ct-open'));
    expect(qs().get('open')).toBe('2');
    await show(<i />);
    at('#/contacts?open=1');
    await show(<Contacts />);
    expect(host.querySelector('.ct-reader, .ct-read, aside')?.textContent || host.textContent).toContain('شخص 1');
    expect(qs().get('open')).toBe('1');
  });
  it('الهاتف: الرجوع يغلق الطلب ولا يغادر القائمة', async () => {
    net.wide = false;
    await show(<Contacts />);
    await click(host.querySelector('[data-ct-id="2"].ct-open, [data-ct-id="2"] .ct-open'));
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await popped(); await flush();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(window.location.hash.startsWith('#/contacts')).toBe(true);
  });
  it('رابط لطلب غير موجود يُقال', async () => {
    at('#/contacts?open=99');
    await show(<Contacts />);
    expect(document.querySelector('[data-testid="toast-error"]').textContent).toContain('لم نجد هذا الطلب');
    expect(qs().get('open')).toBeNull();
  });
  it('المهلة تقول ما بقي لا مدة بلا معنى', () => {
    expect(rowState({ status: 'new', created_at: '2026-11-26T06:00:00Z' }, new Date('2026-11-26T09:00:00Z')).text).toBe('بقيت ساعة');
  });
});

describe('الإعدادات العامة (230 و231)', () => {
  const values = () => JSON.parse(JSON.stringify(DEFAULTS));
  const page = async () => { net.reply['admin.settings'] = { success: true, ready: true, values: values(), updated: {}, options: {} }; await show(<AS.default canWrite isSuper />); };
  const field = () => document.getElementById('sx-answer_review-fast_ratio');
  it('النسبة تُعرض وتُكتب مئوية، ويصل الخادم الكسر كما كان', async () => {
    at('#/leaders/settings');
    await page();
    expect(field().value).toBe('30');
    expect(field().parentElement.textContent).toContain('٪');
    expect(document.getElementById('sx-answer_review-effort_low_share').value).toBe('25');
    net.reply['admin.settings-save'] = (b) => { const v = values(); Object.assign(v[b.group], b.values); return { success: true, ready: true, values: v, updated: {}, options: {} }; };
    await type(field(), '35');
    await act(async () => { field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await flush();
    expect(sent('admin.settings-save')).toEqual([{ group: 'answer_review', values: { fast_ratio: 0.35 } }]);
    expect(field().value).toBe('35');
    await type(field(), '95');
    await act(async () => { field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await flush();
    expect(sent('admin.settings-save')).toHaveLength(1);
    expect(field().closest('.sx-row').querySelector('[role="alert"]').textContent).toBe('بين 5 و90');
  });
  it('التحويل ذهابًا وإيابًا لا يغيّر المخزون', () => {
    for (const v of [0.05, 0.15, 0.25, 0.3, 0.35, 0.55, 0.9]) expect(AS.fromPercent(String(AS.toPercent(v)))).toBe(v);
    expect(AS.fromPercent('')).toBe(''); expect(AS.fromPercent('س')).toBe('س');
  });
  it('الرؤية: قفز إلى كل قسم وبجانبه كم مفتاحًا مطفأ', async () => {
    await page();
    const jumps = [...document.querySelectorAll('.sx-jump button')];
    expect(jumps.map((b) => b.childNodes[0].textContent.trim())).toEqual(['المستشار', 'الخبير', 'مسؤول الجهة', 'المشارك']);
    expect(jumps[0].textContent).toContain('مفتاحان مطفآن');
    expect(jumps[1].textContent).toContain('لا مفتاح مطفأ');
    await click(jumps[3]);
    expect(document.activeElement).toBe(document.getElementById('sx-sec-participant'));
  });
});

describe('الزيارات (226 و228)', () => {
  const D = (over = {}) => ({
    success: true, v: 2, days: 30, edge_since: '2026-11-01T00:00:00Z', from: '2026-11-06T21:00:00.000Z', to: '2026-12-06T21:00:00.000Z', prevFrom: '2026-10-07T21:00:00.000Z', prevTo: '2026-11-06T10:00:00.000Z',
    filters: { class: 'likely_human' }, dropped: [], totals: { visits: 40, views: 90, visitors: 30, engaged: 10, engage_known: 20 }, prev: { visits: 30, views: 70 }, daily: [], prev_daily: [], pages: [], landing: [{ label: '/', visits: 40, engaged: 8 }],
    dims: { channel: [{ label: 'search', visits: 30 }, { label: 'direct', visits: 10 }], device: [] }, prev_by: { channel: {}, source: {}, campaign: {}, landing: {}, pages: {} },
    classes: [], bots: [], bot_pages: [], reasons: [], rejections: [], rejections_daily: [], datacenter: [], anomalies: [], dwell: [], events: [], ...over,
  });
  const open = async (hash, d) => { for (const a of ['admin.site-visits', 'admin.visits', 'site-visits']) net.reply[a] = d; at(hash); await show(<Vis.default />); };
  it('النقر على قناة خطوة في السجل: الرجوع يلغي الترشيح والصفحة باقية', async () => {
    await open('#/visits?tab=acquisition', D());
    const step = vi.spyOn(window.history, 'pushState');
    await click(host.querySelector('.vs-pick'));
    expect(qs().get('channel')).toBeTruthy();
    expect(step).toHaveBeenCalledOnce();
    const n = net.calls.length;
    await popped(); await flush();
    expect(qs().get('channel')).toBeNull(); expect(qs().get('tab')).toBe('acquisition');
    expect(net.calls.length).toBeGreaterThan(n);
    expect(net.calls.at(-1)[1].channel).toBeFalsy();
  });
  it('الأمان والآليون: الجواب أولًا، والشرح مطوي', async () => {
    await open('#/visits?tab=security', D({ rejections: [{ label: 'origin', n: 6 }] }));
    expect(host.querySelector('[data-testid="vs-answer"]').textContent).toBe('6 طلبات مرفوضة ولا ساعات شاذة');
    expect([...host.querySelectorAll('.vs-more summary')].map((s) => s.textContent)).toContain('كيف يعمل؟');
    expect(Vis.securityAnswer(D(), true)).toContain('لا شيء غير معتاد');
    expect(Vis.securityAnswer(D({ anomalies: [{}] }), false)).toBe('ساعة شاذة واحدة، والطلبات المرفوضة تُعدّ بعد تفعيل الجامع');
    expect(Vis.botsAnswer(D(), true)).toBe('لا بوت معلن الاسم في هذه المدة');
    expect(Vis.botsAnswer(D({ bots: [{ label: 'GPTBot', class: 'ai', views: 4 }] }), true)).toMatch(/^بوت معلن واحد/);
    // تعذّر سجل الزحف لا يصير «لا أحد»
    expect(Vis.botsAnswer(D({ crawl: { since: '2026-11-01', error: true } }), true)).not.toContain('لا بوت');
    expect(Vis.botsAnswer(D({ bots: [{ label: 'GPTBot', class: 'ai', views: 4 }], crawl: { since: '2026-11-01', error: true } }), true)).not.toContain('ولا أحد');
  });
});

describe('التحليل العام (41)', () => {
  it('معدود النقاط عربي، وأعمدة النتائج معرَّفة في «تعريفات الأرقام»', async () => {
    expect(SCORECARD_AR.points(9)).toBe('+9 نقاط');
    expect(SCORECARD_AR.points(-3)).toBe('-3 نقاط');
    expect(SCORECARD_AR.points(4.5)).toBe('+4.5 نقطة');
    expect(SCORECARD_AR.points(25)).toBe('+25 نقطة');
    await show(<MetricsGlossary board />);
    for (const def of Object.values(SCORECARD_AR.defs)) expect(host.textContent).toContain(def);
    await show(<MetricsGlossary />);
    expect(host.textContent).not.toContain(SCORECARD_AR.defs.completion);
  });
});

describe('الدخول (45 و46)', () => {
  const submit = async () => { await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); await flush(); };
  it('الخانة الناقصة تُعلَّم ويُربط بها خطؤها ويصلها التركيز، وتزول العلامة بالكتابة', async () => {
    await show(<Login onSignedIn={() => {}} />);
    const email = document.getElementById('loginEmail');
    btn('أرسل رمز الدخول').focus();
    await submit();
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(email.getAttribute('aria-describedby')).textContent).toContain('بريد إلكتروني صحيح');
    await type(email, 'a@x.sa');
    expect(email.getAttribute('aria-invalid')).not.toBe('true');
    net.reply['login-send'] = { success: true };
    await submit(); await submit();
    const code = document.getElementById('loginCode');
    expect(document.activeElement).toBe(code);
    expect(code.getAttribute('aria-describedby')).toBe('login-err');
  });
  it('شاشة الرمز بلا رقاقات ولا أسهم، وطلب الاستعادة الناجح ليس خطأ', async () => {
    net.reply['login-send'] = { success: true };
    await show(<Login onSignedIn={() => {}} initialEmail="a@x.sa" />);
    await submit();
    expect(host.querySelector('.code-hint')).toBeNull();
    expect(host.querySelector('form').textContent).not.toMatch(/[←✉]/u);
    net.reply['recovery-request'] = { success: true, message: 'أُبلغ المالك' };
    await click('فقدت مفتاح المرور أو تطبيق المصادقة؟');
    expect(host.querySelector('.lgn-note[role="status"]').textContent).toBe('أُبلغ المالك');
    expect(host.querySelector('.login-error')).toBeNull();
    net.reply['recovery-request'] = { success: false, message: 'محاولات كثيرة' };
    await click('فقدت مفتاح المرور أو تطبيق المصادقة؟');
    expect(host.querySelector('.login-error').textContent).toBe('محاولات كثيرة');
    expect(host.querySelector('.lgn-note').textContent).toBe('');
  });
  it('رد الإرسال يُعرض كما قاله الخادم ولا تقول الشاشة «أرسلناه» من عندها، فمن دخوله بمفتاح المرور وحده لا يصله رمز', async () => {
    const neutral = 'إن كان البريد مسجّلًا فسيصله رمز الدخول خلال دقيقة';
    net.reply['login-send'] = { success: true, message: neutral };
    await show(<Login onSignedIn={() => {}} initialEmail="a@x.sa" />);
    await submit();
    expect(host.querySelector('.lgn-note[role="status"]').textContent).toBe(neutral);
    expect(host.querySelector('.lgn-sub').textContent).toContain('a@x.sa');
    expect(host.textContent).not.toMatch(/أرسلناه|تم الإرسال|تم إرسال/);
  });
  it('الرد أو الخطأ بعد طلب الاستعادة يُمرَّر إلى الشاشة، وخطأ الرمز لا يحرّكها', async () => {
    const seen = [], was = window.HTMLElement.prototype.scrollIntoView;
    window.HTMLElement.prototype.scrollIntoView = function to() { seen.push(this.id || this.className); };
    try {
      net.reply['login-send'] = { success: true, message: 'رد' };
      await show(<Login onSignedIn={() => {}} initialEmail="a@x.sa" />);
      await submit(); await submit();
      expect(seen).toEqual([]);
      net.reply['recovery-request'] = { success: true, message: 'أُبلغ المالك' };
      await click('فقدت مفتاح المرور أو تطبيق المصادقة؟');
      expect(seen).toEqual(['lgn-note']);
      net.reply['recovery-request'] = { success: false, message: 'محاولات كثيرة' };
      await click('فقدت مفتاح المرور أو تطبيق المصادقة؟');
      expect(seen).toEqual(['lgn-note', 'login-err']);
    } finally { window.HTMLElement.prototype.scrollIntoView = was; }
  });
  it('المساعدة تدل كل حالة على ما ينفعها في الخطوتين، ومن فقد بريده إلى المالك لا إلى الاستعادة', async () => {
    net.reply['login-send'] = { success: true };
    await show(<Login onSignedIn={() => {}} initialEmail="a@x.sa" />);
    const help = () => host.querySelector('.lgn-help p').textContent;
    expect(help()).toContain('وإن فقدت مفتاح المرور أو تطبيق المصادقة فاطلب الاستعادة من شاشة الرمز بعد إدخال بريدك.');
    expect(help()).toMatch(/وإن فقدت بريدك نفسه فتواصل مع مالك اللوحة\.$/);
    await submit();
    expect(host.querySelector('.lgn-help summary').textContent).toBe('لم يصلك الرمز؟');
    expect(help()).toContain('الرسائل غير المرغوبة');
    expect(help()).toContain('ومن فعّل تطبيق المصادقة يُدخل رمزه بعد رمز البريد');
    expect(help()).not.toContain('شاشة الرمز');
    expect(help()).toMatch(/وإن فقدت بريدك نفسه فتواصل مع مالك اللوحة\.$/);
  });
  it('عنوان الشاشة وسببها ممن فتحها كما هما، وبلا سبب يبقى عنوان الدخول بلا تنبيه', async () => {
    await show(<Login onSignedIn={() => {}} title="انتهت جلستك" notice="نص السبب كما هو." />);
    const alert = host.querySelector('[role="alert"]');
    expect(alert.querySelector('h2').textContent).toBe('انتهت جلستك');
    expect(alert.querySelector('.lgn-sub').textContent).toBe('نص السبب كما هو.');
    await show(<Login onSignedIn={() => {}} notice="سبب آخر." />);
    expect(host.querySelector('[role="alert"]').textContent).toBe('تسجيل الدخولسبب آخر.');
    await show(<Login onSignedIn={() => {}} />);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.querySelector('h2').textContent).toBe('تسجيل الدخول');
  });
});
