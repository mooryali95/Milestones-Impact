// @vitest-environment jsdom
// إعدادات الحكم: الحدود من الدوال المشتركة، والجملة لا تقول إلا ما يحسب به الخادم فعلًا، والصفحة تصمد للرد الناقص
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limitsOf, peopleValuesSay, replaced, RULE_FIELDS, rulesInUse, rulesSay, scaleOf } from './impact-rules.js';
import { overallChange, compareAssessments } from '../../supabase/functions/leaders-api/logic.js';

const net = vi.hoisted(() => ({ calls: [], reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), isSuperAdmin: () => net.boss, L: vi.fn((a, b) => { net.calls.push([a, b]); if (net.wait && a === 'admin.impact') return new Promise((ok) => net.wait.push(ok)); return Promise.resolve(net.reply[a] ?? { success: true }); }) }));
const { UIProvider } = await import('./ui.jsx');
const { default: Impact } = await import('./screens/Impact.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const saved = { rci_reliability: 0.75, rci_sd: 15, impact_min_n: 50, rater_threshold: 15, rci_practice: 0, min_behavior_items: 3 };
const model = { id: 1, ...saved, w_knowledge: 30, w_skill: 45, w_behavior: 25 };
const D = ['milestone', 'impact', 'leadership'];
const each = (v) => Object.fromEntries(D.map((d) => [d, v]));
const cfg = (n, over = {}) => ({ min_n: 50, reliability: {}, sd: {}, practice: {}, source: { ...each({ n, practice_n: 20 }), overall: { n } }, ...over });
const DATA = cfg(163, { reliability: { milestone: 0.86, impact: 0.79, leadership: 0.88 }, sd: { milestone: 12.4, impact: 17.2, leadership: 13 }, overall_reliability: 0.91, overall_sd: 12.3 });
const say = (draft, config, read = 'ok') => { const next = { ...saved, ...draft }; const n = Object.keys(draft).length; return rulesSay({ now: limitsOf(saved, config, model), next: limitsOf(next, config, model), changed: n, bad: 0, read }); };

describe('حدود الحكم', () => {
  it('الحدود المعتمدة في الصورة: 13.1 و20.8 بثبات 0.75، و11 و17.6 بثبات 0.82', () => {
    expect(limitsOf(saved, cfg(24), model)).toMatchObject({ overall: { up: [13.1, 13.1], down: [13.1, 13.1] }, dims: { up: [20.8, 20.8], down: [20.8, 20.8] } });
    expect(limitsOf({ ...saved, rci_reliability: 0.82 }, cfg(24), model)).toMatchObject({ overall: { up: [11, 11] }, dims: { up: [17.6, 17.6] } });
  });
  it('الحد نفسه الذي يحكم به الخادم على مشارك حقيقي: دونه غير موثوق وعنده موثوق', () => {
    const { cfg: c } = rulesInUse(saved, cfg(24)), up = limitsOf(saved, cfg(24), model).overall.up[0];
    const at = (diff) => overallChange(compareAssessments({ pre: each({ knowledge: 40, skill: 40, behavior: 40 }), post: each({ knowledge: 40 + diff, skill: 40 + diff, behavior: 40 + diff }), model, impact: c }), c);
    expect(at(up - 0.2).direction).toBe('flat');
    expect(at(up + 0.1).direction).toBe('up');
    expect(at(-up - 0.1).direction).toBe('down');
  });
  it('أثر التكرار يوسع جانب التحسن وحده', () => {
    const l = limitsOf({ ...saved, rci_practice: 5 }, cfg(24), model);
    expect(l.overall.up[0]).toBeGreaterThan(13.1);
    expect(l.overall.down).toEqual([13.1, 13.1]);
    expect(l.dims.down).toEqual([20.8, 20.8]);
    expect(say({ rci_practice: 5 }, cfg(24)).sub).toBe('لمن أعاد المواقف نفسها، ومن 13.1 لغيره');
  });
  it('الأطر المختلفة حدان لا رقم واحد، والرسم يتسع للحد البعيد', () => {
    const l = limitsOf(saved, DATA, model);
    expect(l.dims.up[0]).toBeLessThan(l.dims.up[1]);
    expect(scaleOf(l)).toBe(30);
    expect(scaleOf(limitsOf({ ...saved, rci_sd: 40 }, null, model))).toBeGreaterThan(55);
  });
  it('ثبات يصفّر خطأ المؤشر الكلي، وحد فوق المئة: لا يُقال إن تحسنًا يبلغه', () => {
    expect(say({ rci_reliability: 0.99 }, cfg(24))).toEqual({ line: 'لن يُعد أي تحسن موثوقًا بهذه القيم', sub: 'ثبات القياس أعلى مما يقبله حساب المؤشر الكلي' });
    expect(say({ rci_reliability: 0.01, rci_sd: 100 }, cfg(24)).sub).toMatch(/^الحد \d+(\.\d)? نقطة، والمؤشر من 100$/);
    // بلا رد الأثر لا يُدّعى أن هذه القيم هي المستعملة
    expect(say({ rci_reliability: 0.99 }, null, 'failed')).toEqual({ line: 'لا حد للتحسن الموثوق بالقيم الافتراضية', sub: 'ثبات القياس أعلى مما يقبله حساب المؤشر الكلي. لم تصل قيم المشاركين، وقد تكون هي المستعملة' });
    // أثر التكرار وحده يرفع الحد فوق المئة: غير المكرِّر ما زال له حد
    const far = say({ rci_reliability: 0.3, rci_sd: 50, rci_practice: 30 }, cfg(24));
    expect(far.line).toBe('لن يُعد أي تحسن موثوقًا بهذه القيم');
    expect(far.sub).toMatch(/^لمن أعاد المواقف نفسها، ومن [\d.]+ نقطة لغيره$/);
  });
});

describe('من أين تأتي القيم المستعملة', () => {
  it('دون العدد الكافي: القيم المحفوظة، والجملة بها', () => {
    expect(say({}, cfg(24))).toEqual({ line: 'التحسن موثوق من 13.1 نقطة فأكثر', sub: 'على المؤشر الكلي للمشارك' });
    expect(say({ rci_reliability: 0.82 }, cfg(24)).line).toBe('يصير التحسن موثوقًا من 11 نقطة بدل 13.1');
    expect(say({ rater_threshold: 10 }, cfg(24))).toEqual({ line: 'تعديل واحد ينتظر الحفظ', sub: 'يبقى التحسن موثوقًا من 13.1 نقطة على المؤشر الكلي' });
    expect(peopleValuesSay(cfg(24), {})).toEqual({ head: 'قيم المشاركين لم تكفِ بعد', lines: ['أكمل القياس المبدئي كاملًا 24 من 50'] });
  });
  it('قيم المشاركين مستعملة: الحد منها، وتعديل الثبات المحفوظ لا يغيره', () => {
    const now = limitsOf(saved, DATA, model).overall.up[0];
    expect(now).not.toBe(13.1);
    expect(say({}, DATA)).toEqual({ line: `التحسن موثوق من ${now} نقطة فأكثر`, sub: 'محسوب من قيم المشاركين' });
    expect(say({ rci_reliability: 0.5 }, DATA)).toEqual({ line: 'تعديل واحد ينتظر الحفظ', sub: `حد المؤشر الكلي محسوب من قيم المشاركين، فيبقى ${now} نقطة` });
    expect(peopleValuesSay(DATA, {}).head).toBe('قيم المشاركين هي المستعملة الآن');
    const { from } = rulesInUse(saved, DATA);
    expect([replaced('rci_reliability', from), replaced('rci_sd', from), replaced('rci_practice', from), replaced('impact_min_n', from)]).toEqual([true, true, false, false]);
  });
  it('رفع العدد الكافي فوقهم يعيد القيم المحفوظة، وخفضه إليهم لا يُعرف حده قبل الحفظ', () => {
    expect(say({ impact_min_n: 500 }, DATA).line).toMatch(/^يصير التحسن موثوقًا من 13.1 نقطة بدل /);
    expect(say({ impact_min_n: 20 }, cfg(24))).toEqual({ line: 'تعديل واحد ينتظر الحفظ', sub: 'العدد الكافي متحقق بعد الحفظ، فتحل قيم المشاركين محل الافتراضية إن كفت' });
    expect(limitsOf({ ...saved, impact_min_n: 20 }, cfg(24), model).open).toEqual({ overall: true, dims: true });
  });
  it('بلغوا العدد ولم يستعملها الخادم: ثباتهم لا يكفي، وخفض العدد لا يغير ذلك', () => {
    const weak = cfg(60, { source: { ...each({ n: 60, practice_n: 10 }), overall: { n: 60, alpha: 0.2 } } });
    expect(peopleValuesSay(weak, {})).toEqual({ head: 'عدد المشاركين كافٍ، وثبات قياسهم لا يكفي', lines: ['فتبقى القيم الافتراضية. ثباتهم 0.2'] });
    expect(limitsOf({ ...saved, impact_min_n: 40 }, weak, model).open.overall).toBe(false);
  });
  it('لم يصل رد الأثر: يُقال «الافتراضي» ولا يُدّعى أنه المستعمل', () => {
    expect(say({}, null, 'failed')).toEqual({ line: 'الحد الافتراضي للتحسن الموثوق 13.1 نقطة', sub: 'لم تصل قيم المشاركين، وقد تكون هي المستعملة' });
    expect(say({ rci_reliability: 0.82 }, null, 'loading')).toEqual({ line: 'يصير الحد الافتراضي للتحسن 11 نقطة بدل 13.1', sub: 'نقرأ قيم المشاركين' });
    expect(peopleValuesSay(null, {})).toBeNull();
  });
  it('المعدود يتفق مع العدد الكافي', () => {
    const { unit } = RULE_FIELDS.find((x) => x.k === 'impact_min_n');
    expect([5, 10, 50, 100, 105, 120].map(unit)).toEqual(['مشاركين', 'مشاركين', 'مشاركًا', 'مشارك', 'مشاركين', 'مشاركًا']);
  });
});

describe('صفحة إعدادات الحكم', () => {
  let host, root, reload;
  beforeEach(() => { net.calls.length = 0; net.boss = true; net.wait = null; net.reply = {}; window.history.replaceState(null, '', '/#/leaders/impact?tab=rules'); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); reload = vi.fn(); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const flush = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const show = async (impact, { catalog = { success: true, instruments: [], placement_model: [model] }, canWrite = true } = {}) => { net.reply['admin.impact'] = impact;
    await act(async () => root.render(<UIProvider><Impact orgs={[]} catalog={catalog} canWrite={canWrite} reload={reload} onTab={() => {}} onPerson={() => {}} /></UIProvider>)); await flush(); };
  const btn = (t) => [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t || b.textContent.trim() === t);
  const click = async (t) => { expect(btn(t), t).toBeTruthy(); await act(async () => btn(t).click()); await flush(); };
  const type = (k, v) => act(async () => { const el = host.querySelector(`input[name="${k}"]`); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
  const line = () => host.querySelector('#im-h').textContent;
  const full = (over) => ({ success: true, counts: { paired: 24 }, overall: { n: 24, verdicts: { confirmed: 14, emerging: 5, none: 4, decline: 1 } }, config: cfg(24), participants: [], ...over });

  it('الرد الناقص لا يُسقط الصفحة ولا يكتب رقمًا لم يصل', async () => {
    await show({ success: true });
    expect(line()).toBe('الحد الافتراضي للتحسن الموثوق 13.1 نقطة');
    expect(host.querySelector('.stg-side').textContent).toContain('لم يصل عدد من أكملوا القياسين');
    expect(host.querySelector('.ru-big')).toBeNull();
    expect(host.textContent).not.toMatch(/undefined|NaN|null/);
    await act(async () => root.render(null));
    await show({ success: false, message: 'مشغول' }, { catalog: { success: true } });
    expect(host.querySelector('.stg-side [role="alert"]').textContent).toContain('مشغول');
    expect(host.querySelectorAll('.ru-set > li')).toHaveLength(6);
    expect(host.textContent).not.toMatch(/undefined|NaN|null/);
  });
  it('رد قراءة سابقة يصل بعد قراءة الحفظ فلا يحل محلها', async () => {
    const late = []; net.wait = late;
    await show(full());
    await click('عدّل الانحراف المعياري للمؤشر'); await type('rci_sd', '12');
    await click('احفظ الإعدادات');
    expect(late).toHaveLength(2);
    await act(async () => { late[1](full({ counts: { paired: 25 } })); }); await flush();
    await act(async () => { late[0](full()); }); await flush();
    expect(host.querySelector('.ru-big b').textContent).toBe('25');
  });
  it('جهة مختارة: يُقال نطاق الأحكام ونطاق القيم ولو لم يصل اسمها', async () => {
    window.history.replaceState(null, '', '/#/leaders/impact?tab=rules&org=o9');
    await show(full());
    const side = host.querySelector('.stg-side').textContent;
    expect(side).toContain('مشاركو الجهة المختارة وحدهم');
    expect(side).toContain('من مشاركي الجهات كلها');
    expect(net.calls.find(([a]) => a === 'admin.impact')[1]).toEqual({ organization_id: 'o9' });
  });
  it('أحكام اليوم كما ردها الخادم، ومن لا مؤشر كليًا له يُذكر', async () => {
    await show(full({ counts: { paired: 26 } }));
    const side = host.querySelector('.stg-side').textContent;
    for (const x of ['26أكملوا القياسين', 'تغير مؤكد14', 'مؤشرات أولية5', 'لا دليل كافٍ4', 'تراجع يحتاج مراجعة1', 'بلا مؤشر كلي2', 'بالإعدادات المحفوظة', 'أكمل القياس المبدئي كاملًا 24 من 50']) expect(side).toContain(x);
  });
  it('تعديل ثم «أرجعه» ثم «تراجع»: الرسم والجملة يتبعان، والتركيز لا يضيع، ولا يُرسل شيء', async () => {
    await show(full());
    expect(btn('احفظ الإعدادات')).toBeUndefined();
    await click('عدّل ثبات القياس');
    expect(document.activeElement.name).toBe('rci_reliability');
    expect(document.activeElement.getAttribute('aria-label')).toBe('ثبات القياس');
    await type('rci_reliability', '0.82');
    expect(line()).toBe('يصير التحسن موثوقًا من 11 نقطة بدل 13.1');
    expect(host.querySelectorAll('.is-was')).toHaveLength(2);
    expect(host.querySelector('.ru-band .sr-only').textContent).toBe(': تحسن موثوق من 11، وتراجع موثوق من 11، وكان من 13.1');
    expect(host.textContent).toContain('كان 0.75');
    expect(host.textContent).toContain('تُعاد بعد الحفظ');
    await click('أرجع ثبات القياس');
    expect(document.activeElement).toBe(btn('عدّل ثبات القياس'));
    expect(line()).toBe('التحسن موثوق من 13.1 نقطة فأكثر');
    await click('عدّل أثر تكرار الأسئلة'); await type('rci_practice', '4');
    await click('عدّل عبارات الممارسة المجابة'); await type('min_behavior_items', '2');
    await click('تراجع');
    expect(host.querySelectorAll('.ru-set input')).toHaveLength(0);
    expect(document.activeElement.id).toBe('im-h');
    expect(net.calls.filter(([a]) => a === 'admin.save')).toEqual([]);
  });
  it('حفظ ناجح يعيد القراءة ويغلق الأسطر، ورفض الخادم يبقي ما كُتب', async () => {
    await show(full());
    await click('عدّل الانحراف المعياري للمؤشر'); await type('rci_sd', '12');
    net.reply['admin.save'] = { success: false, message: 'مرفوض' };
    await click('احفظ الإعدادات');
    expect(host.querySelector('input[name="rci_sd"]').value).toBe('12');
    expect(reload).not.toHaveBeenCalled();
    net.reply['admin.save'] = { success: true };
    await click('احفظ الإعدادات');
    expect(net.calls.filter(([a]) => a === 'admin.save').map(([, b]) => b.row)).toEqual([{ id: 1, rci_sd: 12 }, { id: 1, rci_sd: 12 }]);
    expect(reload).toHaveBeenCalledOnce();
    expect(net.calls.filter(([a]) => a === 'admin.impact')).toHaveLength(2);
    expect(host.querySelector('[data-k="rci_sd"] .ru-v').textContent).toBe('12');
    expect(document.activeElement.id).toBe('im-h');
  });
  it('دفعة جارية: السبب للمدير العام، وغيره يُقال له من يعدّل، والقراءة فقط بلا أزرار', async () => {
    const catalog = { success: true, placement_model: [model], running_cohort: 'دفعة سفراء' };
    await show(full(), { catalog });
    expect(host.querySelector('[role="note"]').textContent).toBe('«دفعة سفراء» جارية، فالحفظ بسبب مكتوب');
    net.boss = false;
    await act(async () => root.render(null)); await show(full(), { catalog, canWrite: false });
    expect(host.querySelector('[role="note"]').textContent).toContain('إلا المدير العام');
    expect(host.querySelectorAll('.ru-set button')).toHaveLength(0);
    expect(host.querySelectorAll('.ru-set > li')).toHaveLength(6);
  });
  it('لا رأس أثر ولا تبويباته هنا، والرجوع إلى قياس الأثر، وتعذّر القائمة يُقال ويُعاد', async () => {
    await show(full());
    expect(host.querySelector('.stg-tabs')).toBeNull();
    expect(host.querySelectorAll('.metrics-glossary')).toHaveLength(1);
    // ومدخلها واحد أسفل الصفحة، فلا يتكرر رابطها في الرأس
    expect(host.textContent.split('تعريفات الأرقام')).toHaveLength(2);
    await click('الأثر والتحليل');
    expect(window.location.hash).toBe('#/leaders/impact');
    await act(async () => root.render(null));
    window.history.replaceState(null, '', '/#/leaders/impact?tab=rules');
    await show(full(), { catalog: { success: false, message: 'الخادم مشغول' } });
    expect(line()).toBe('تعذّرت قراءة إعدادات الحكم');
    await click('حاول مرة أخرى');
    expect(reload).toHaveBeenCalledOnce();
  });
});
