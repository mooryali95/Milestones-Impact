// @vitest-environment jsdom
// مواضع التعثر: المجرى لا يُرسم إلا إن ساوى مجموع محطاته المسجلين، والجمل من الأعداد وحدها، ولا رمز داخلي في السجل
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PIPELINE, PIPELINE_AR } from '../../supabase/functions/leaders-api/insight.js';
import { byAr, byDay, changesSay, demandAr, eventAr, areaAr, flowCheck, flowGap, flowWidths, loadSay, loadWidth, pipelineSay, registeredAr, reviewAr, servesAr, showStuckAr, STOP_AR, tallFlow, wideFlow, WIDE } from './insight-view.js';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r); }) }));
const { default: Insight } = await import('./screens/Insight.jsx');

const st = (o) => ({ ...Object.fromEntries(PIPELINE.map((k) => [k, 0])), ...o });
const sample = st({ profile: 4, assessment_todo: 2, assessment_doing: 1, approval: 6, placed: 2, enrolled: 36, completed: 1, out: 1 });

describe('المجرى', () => {
  it('يبدأ من مجموع محطاته، ولا يُرسم إن نقص عن المسجلين أو جُهل عددهم، والفرق يُقال بعدده', () => {
    expect(flowCheck(sample, 53)).toEqual({ ok: true, sum: 53 });
    // حسابات الاختبار والمدموجة في القائمة لا في المسجلين: المجرى بمجموعه، والفرق يُقال
    expect(flowCheck(sample, 51)).toEqual({ ok: true, sum: 53 });
    for (const n of [55, null, undefined, '53']) expect(flowCheck(sample, n).ok).toBe(false);
    // محطة ناقصة من الرد لا تُعد صفرًا
    expect(flowCheck({ ...sample, out: undefined }, 52)).toEqual({ ok: false, sum: null });
    expect(flowCheck(st({}), 0).ok).toBe(false);
    expect(flowGap(53, 51)).toBe('منهم 51 مسجلًا، والباقي حسابان للاختبار أو مدموجان');
    expect(flowGap(53, 52)).toBe('منهم 52 مسجلًا، والباقي حساب واحد للاختبار أو مدموج');
    expect(flowGap(53, 8)).toBe('منهم 8 مسجلين، والباقي حسابات للاختبار أو مدموجة');
    expect(flowGap(2, 0)).toBe('كلها حسابات للاختبار أو مدموجة');
    expect(flowGap(51, 53)).toContain('في المحطات 51، والمسجلون 53');
    expect(flowGap(53, 53)).toBe('');
    expect(flowGap(53, null)).toBe('');
  });
  it('السماكة بنسبة العدد، والصفر بلا فرع، والقليل يبقى مرئيًا، والمئات لا تتجاوز الحد', () => {
    const o = { band: 90, cap: 76 };
    const w = flowWidths([10, 20, 0, 30], o);
    expect(w[1] / w[0]).toBeCloseTo(2); expect(w[3] / w[0]).toBeCloseTo(3); expect(w[2]).toBe(0);
    const big = flowWidths([1, 900, 1500], o);
    expect(big[0]).toBe(2); expect(Math.max(...big)).toBeLessThanOrEqual(76);
    expect(flowWidths([0, 0], o)).toEqual([0, 0]);
    expect(Math.max(...flowWidths([5000], o))).toBeLessThanOrEqual(76);
  });
  it('فرع لكل محطة فيها أحد بترتيب الخط، على الحاسوب والهاتف، بلا قيمة غير عددية', () => {
    const shown = PIPELINE.filter((k) => sample[k]);
    for (const f of [wideFlow(sample), tallFlow(sample)]) {
      expect(f.paths.map((p) => p.key)).toEqual(shown);
      for (const p of f.paths) expect(p.d).not.toMatch(/NaN|undefined|Infinity/);
    }
    const few = tallFlow(st({ approval: 1 }));
    expect(few.paths).toHaveLength(1);
    // كل فرع ينزل إلى عمود محطته
    expect(wideFlow(st({ out: 1 })).paths[0].d).toContain(`H${WIDE.w - WIDE.first - 7 * WIDE.col}V`);
  });
  it('عدد المسجلين فوق فرع «بدأت دفعته» إن اتسع له، وإلا بجوار المجرى', () => {
    expect(wideFlow(sample).label.inside).toBe(true);
    expect(wideFlow(st({ profile: 30, enrolled: 1 })).label.inside).toBe(false);
  });
  it('أعمدة الصفحة على نسب الرسم نفسها في العرضين، فيقف كل فرع فوق رقمه', () => {
    const css = readFileSync(resolve(import.meta.dirname, 'insight.css'), 'utf8');
    const sets = [...css.matchAll(/--i-first: ([\d.]+)%; --i-col: ([\d.]+)%; --i-p1: ([\d.]+)%; --i-p2: ([\d.]+)%/g)].map((m) => m.slice(1).map(Number));
    const [grow, out] = [[...css.matchAll(/--i-wide: ([\d.]+)%/g)], [...css.matchAll(/--i-out: ([\d.]+)%/g)]].map((l) => l.map((m) => Number(m[1])));
    expect(sets).toHaveLength(2);
    sets.forEach(([first, col, p1, p2], i) => {
      expect(first + 8 * col + p1 + p2).toBeCloseTo(100, 1);
      // موضع أول محطة وآخرها في الرسم بعد مدّه وإزاحته
      for (const n of [0, 7]) expect(((WIDE.first + n * WIDE.col) / WIDE.w) * grow[i] - out[i]).toBeCloseTo(first + n * col, 1);
    });
  });
  it('الأسماء المختصرة لما ينتظر الإدارة وحده، والباقي كالخادم', () => {
    for (const k of PIPELINE) if (!['approval', 'placed'].includes(k)) expect(STOP_AR[k]).toBe(PIPELINE_AR[k]);
  });
});

describe('الجمل', () => {
  it('جملة المجرى من العددين وحدهما، والذهبي لما ينتظر الإدارة', () => {
    expect(pipelineSay({ total: 53, waiting: 8, stuck: 7 })).toEqual({ gold: '8 ينتظرون قرارك', rest: '، و7 لم يُنهوا القياس' });
    expect(pipelineSay({ total: 5, waiting: 1, stuck: 2 })).toEqual({ gold: 'واحد ينتظر قرارك', rest: '، واثنان لم يُنهيا القياس' });
    expect(pipelineSay({ total: 5, waiting: 2, stuck: 0 })).toEqual({ gold: 'اثنان ينتظران قرارك', rest: '' });
    expect(pipelineSay({ total: 5, waiting: 0, stuck: 1 })).toEqual({ rest: 'واحد لم يُنهِ القياس' });
    expect(pipelineSay({ total: 5, waiting: 0, stuck: 0 }).rest).toBe('لا أحد عند القياس الآن');
    // من ينتظر الإدارة لم يُعرف: لا يُنفى
    expect(pipelineSay({ total: 5, waiting: null, stuck: 0 }).rest).not.toContain('قرارك');
    expect(pipelineSay({ total: 0, waiting: 0, stuck: 0 }).rest).toBe('لا مشاركين بعد');
  });
  it('التمييز يطابق العدد', () => {
    expect([1, 2, 6, 11].map(reviewAr)).toEqual(['راجع المسار المنتظر', 'راجع المسارين المنتظرين', 'راجع المسارات المنتظرة الستة', 'راجع المسارات المنتظرة الـ11']);
    expect([1, 2, 7, 40].map(showStuckAr)).toEqual(['اعرض المشارك', 'اعرض الاثنين', 'اعرض السبعة', 'اعرض الـ40']);
    expect([1, 2, 4, 53].map(registeredAr)).toEqual(['مسجل', 'مسجلان', 'مسجلين', 'مسجلًا']);
    expect(servesAr(2)).toBe('يخدم مشاركَين'); expect(servesAr(0)).toBe('لا يخدم أحدًا الآن');
    expect(demandAr({ requests: 3, upcoming: 2 })).toBe('3 طلبات قائمة، جلستان قادمتان'); expect(demandAr({ requests: 0, upcoming: 0 })).toBe('لا طلبات ولا جلسات');
  });
  it('حِمل الخبراء: من لم تُحدَّد طاقته لا يُنفى أنه فوقها', () => {
    const e = (...s) => s.map((state) => ({ state }));
    expect(loadSay(e('over', 'free', 'free', 'busy'))).toBe('خبير واحد فوق طاقته، واثنان لديهما متسع');
    expect(loadSay(e('free'))).toBe('لا أحد فوق طاقته، وواحد لديه متسع');
    expect(loadSay(e('none', 'free'))).toBe('خبير واحد لم تُحدَّد طاقته، وواحد لديه متسع');
    expect(loadSay([])).toBe('لا خبراء نشطون');
    expect([0, 70, 140, 900].map(loadWidth)).toEqual(['0%', '50%', '100%', '100%']);
  });
});

describe('ماذا تغيّر', () => {
  const now = new Date(2026, 11, 26, 12).getTime(), at = (d, h) => new Date(2026, 11, 26 - d, h).toISOString();
  const c = (id, when, x = {}) => ({ id, at: when, area: 'participant', known: true, text: 'تغيّرت حالته', actor_type: 'admin', by: 'a@example.org', ...x });
  it('المجموعات بالأيام بترتيب الخادم', () => {
    const g = byDay([c(1, at(0, 10)), c(2, at(0, 1)), c(3, at(1, 23)), c(4, at(3, 9)), c(5, new Date(2025, 11, 26, 9).toISOString())], now);
    expect(g.map((x) => [x.name, x.rows.length])).toEqual([['اليوم', 2], ['أمس', 1], ['23 ديسمبر', 1], [expect.stringContaining('2025'), 1]]);
  });
  it('الجملة تعدّ أحداث اليوم مما وصل، ولا تجزم حين يبقى أقدم منها', () => {
    const today = [c(1, at(0, 10), { who: 'سارة' }), c(2, at(0, 9)), c(3, at(0, 8))];
    expect(changesSay(today, { now }).say).toBe('3 تغييرات اليوم');
    expect(changesSay(today, { now }).sub).toMatch(/^آخرها .+، سارة، تغيّرت حالته$/);
    expect(changesSay(today, { more: true, now }).say).toBe('أكثر من 3 تغييرات اليوم');
    expect(changesSay([...today, c(4, at(1, 9))], { more: true, now }).say).toBe('3 تغييرات اليوم');
    expect(changesSay([c(4, at(1, 9))], { now })).toMatchObject({ say: 'لا تغييرات اليوم', sub: expect.stringContaining('أمس') });
    expect(changesSay(today, { filtered: true, now }).say).toBe('3 تغييرات اليوم بهذه التصفية');
    expect(changesSay([], { now }).say).toBe('لا تغييرات في هذه المدة');
  });
  it('الحدث والمجال والفاعل غير المعروفين بنص عربي عام لا برموزها', () => {
    const odd = c(1, at(0, 1), { known: false, text: 'agent.settings-save', area: 'agent', actor_type: 'robot', by: 'robot' });
    expect(`${eventAr(odd)} ${areaAr(odd)} ${byAr(odd)}`).not.toMatch(/[a-z]/i);
    expect(eventAr({ ...odd, area: 'cohort' })).toBe('إجراء في الدفعات');
    expect(byAr(c(2, at(0, 1)))).toBe('a@example.org');
  });
});

describe('الشاشة', () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  let host, root;
  const flush = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); }); };
  const show = async () => { await act(async () => root.render(<Insight onPerson={() => {}} onExpert={() => {}} onTab={() => {}} />)); await flush(); };
  const click = async (el) => { await act(async () => el.click()); await flush(); };
  const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
  const group = (key, name, o, x = {}) => { const stages = st(o), total = Object.values(stages).reduce((a, b) => a + b, 0); return { key, name, total, stages, stuck: stages.profile + stages.assessment_todo + stages.assessment_doing, approved_pct: 50, active_pct: 20, completed_pct: 0, metrics: { registered: total, awaiting_admin: stages.approval + stages.placed }, ...x }; };
  const data = (x) => ({ success: true, by_org: { groups: [group('o1', 'جهة أولى', { profile: 1, enrolled: 5 }), group('o2', 'جهة ثانية', { profile: 3, approval: 1 })], total: group('all', 'الإجمالي', { profile: 4, approval: 1, enrolled: 5 }, x) }, by_cohort: { groups: [], total: group('all', 'الإجمالي', {}) }, experts: [{ id: 'e1', name: 'خبيرة أولى', roles: ['advisor', 'x_role'], hours: 4, requests: 1, upcoming: 0, people: 2, share: 25, state: 'free' }, { id: 'e2', name: 'خبير ثان', roles: [], hours: null, requests: 0, upcoming: 0, people: 0, share: null, state: 'none' }] });
  beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; sessionStorage.clear(); localStorage.clear(); window.location.hash = '#/leaders/insight'; reply = { 'admin.insight': data() }; });
  afterEach(() => { act(() => root.unmount()); host.remove(); window.location.hash = ''; });

  it('المجرى مرسوم والأعداد مساوية له', async () => {
    await show();
    expect(host.querySelectorAll('.ins-wide path')).toHaveLength(3);
    expect(host.querySelector('.ins-gap')).toBeNull();
    const sum = [...host.querySelectorAll('.ins-outs [data-k] b')].reduce((n, b) => n + Number(b.textContent), 0);
    expect(sum).toBe(Number(host.querySelector('[data-metric="registered"] b').textContent));
  });
  it('في القائمة حسابات اختبار: المجرى بمجموع محطاته، ويُقال كم منهم مسجل', async () => {
    reply['admin.insight'] = data({ metrics: { registered: 8, awaiting_admin: 1 } });
    await show();
    expect(host.querySelectorAll('.ins-wide path')).toHaveLength(3);
    expect(host.querySelector('.ins-src').textContent).toBe('10 في القائمة');
    // الرقم ليس «المسجلين»، فلا يحمل اسمهم
    expect(host.querySelector('.ins-src[data-metric]')).toBeNull();
    expect(host.querySelector('.ins-gap').textContent).toBe('منهم 8 مسجلين، والباقي حسابان للاختبار أو مدموجان');
    expect(host.querySelectorAll('.ins-outs a')).toHaveLength(3);
  });
  it('المحطات أقل من المسجلين: لا مجرى، والأعداد وروابطها والفرق ظاهرة', async () => {
    reply['admin.insight'] = data({ metrics: { registered: 12, awaiting_admin: 1 } });
    await show();
    expect(host.querySelector('.ins-flow svg')).toBeNull();
    expect(host.querySelector('.ins-src').textContent).toBe('12 مسجلًا');
    expect(host.querySelector('.ins-gap').textContent).toContain('في المحطات 10، والمسجلون 12');
    expect(host.querySelectorAll('.ins-outs a')).toHaveLength(3);
  });
  it('كل عمود يُرتَّب به من رأسه، ومن قائمة الهاتف، والعدد معلن ترتيبًا أولًا', async () => {
    await show();
    const names = () => [...host.querySelectorAll('tbody th a')].map((a) => a.textContent);
    const heads = [...host.querySelectorAll('thead tr:last-child th')];
    expect(heads).toHaveLength(11);
    for (const h of heads) expect(h.querySelector('button')).not.toBeNull();
    expect(heads[0].getAttribute('aria-sort')).toBe('descending');
    expect(names()).toEqual(['جهة أولى', 'جهة ثانية']);
    // تصاعديًا ثم تنازليًا
    await click(heads[1].querySelector('button'));
    expect(names()[0]).toBe('جهة أولى');
    await click(heads[1].querySelector('button'));
    expect(names()[0]).toBe('جهة ثانية');
    expect(heads[0].getAttribute('aria-sort')).toBe('none');
    const list = host.querySelector('select[aria-label="الترتيب"]');
    const keys = [...list.options].map((o) => o.value.replace('-', ''));
    for (const k of ['', 'total', 'name', ...PIPELINE, 'approved', 'active']) expect(keys).toContain(k);
    const choose = async (v) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(list, v); list.dispatchEvent(new Event('change', { bubbles: true })); }); await flush(); return names()[0]; };
    expect(await choose('-enrolled')).toBe('جهة أولى');
    expect(await choose('-profile')).toBe('جهة ثانية');
    expect(await choose('total')).toBe('جهة ثانية');
  });
  it('«اعرض من لديه متسع» يصفّي ثم يعيد الجميع في مكانه، ولا رمز دور غير معروف', async () => {
    window.location.hash = '#/leaders/insight?tab=experts';
    await show();
    expect(host.textContent).not.toContain('x_role');
    expect(host.querySelectorAll('.ins-load li')).toHaveLength(2);
    const go = btn('اعرض من لديه متسع');
    await click(go);
    expect(host.querySelectorAll('.ins-load li')).toHaveLength(1);
    expect(go.textContent).toBe('اعرض كل الخبراء');
    await click(go);
    expect(host.querySelectorAll('.ins-load li')).toHaveLength(2);
  });
  it('«حمّل الأقدم» يلحق ما وصل، وتعذره يُبقي المعروض ويُعاد من مكانه', async () => {
    const row = (id) => ({ id, at: '2026-12-01T09:00:00Z', area: 'participant', text: `حدث ${id}`, known: true, actor_type: 'system', by: 'النظام' });
    let ok = false;
    reply['admin.changes'] = (b) => (b.before ? (ok ? { success: true, changes: [row(2)], more: false } : { success: false, message: 'انقطع الاتصال' }) : { success: true, changes: [row(1)], more: true, next: 'n1' });
    window.location.hash = '#/leaders/insight?tab=changes';
    await show();
    await click(btn('حمّل الأقدم'));
    expect(host.querySelectorAll('.ins-day li')).toHaveLength(1);
    expect(host.textContent).toContain('تعذّر تحميل الأقدم');
    ok = true;
    await click(btn('حاول مرة أخرى'));
    expect(host.querySelectorAll('.ins-day li')).toHaveLength(2);
    expect(calls.at(-1)[1]).toMatchObject({ days: 7, before: 'n1' });
  });
  it('تغيّر الفلتر أثناء «حمّل الأقدم»: ما يصل بعده لا يُلحق بالقائمة الجديدة، ولا يظهر تعذره فوقها، ولا يعطل زرها', async () => {
    const row = (id) => ({ id, at: '2026-12-01T09:00:00Z', area: 'participant', text: `حدث ${id}`, known: true, actor_type: 'system', by: 'النظام' });
    for (const late of [{ success: true, changes: [row(2)], more: false }, { success: false, message: 'انقطع الاتصال' }]) {
      let done;
      reply['admin.changes'] = (b) => (b.before ? new Promise((r) => { done = r; }) : { success: true, changes: [row(b.area ? 9 : 1)], more: true, next: 'n1' });
      window.location.hash = '#/leaders/insight?tab=changes';
      await show();
      await click(btn('حمّل الأقدم'));
      const area = host.querySelector('select[aria-label="المجال"]');
      await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(area, 'cohort'); area.dispatchEvent(new Event('change', { bubbles: true })); });
      await flush();
      expect(btn('حمّل الأقدم').disabled).toBe(false);
      await act(async () => done(late));
      await flush();
      expect([...host.querySelectorAll('.ins-day li')].map((x) => x.textContent)).toEqual([expect.stringContaining('حدث 9')]);
      expect(host.textContent).not.toContain('تعذّر تحميل الأقدم');
      act(() => root.unmount()); root = createRoot(host); sessionStorage.clear();
    }
  });
  it('بلا مشاركين ولا خبراء: جملة واحدة في المشهد، وتحتها ما سيظهر، بلا مجرى ولا جدول', async () => {
    const none = group('all', 'الإجمالي', {});
    reply['admin.insight'] = { success: true, by_org: { groups: [], total: none }, by_cohort: { groups: [], total: none }, experts: [] };
    await show();
    expect(host.querySelector('.stg-line').textContent).toBe('لا مشاركين بعد');
    expect(host.querySelector('[role="tabpanel"]').textContent).toContain('حين يسجّل أولهم');
    expect(host.querySelector('.ins-flow, table')).toBeNull();
    await click(host.querySelector('#ins-tab-experts'));
    expect(host.querySelector('.stg-line').textContent).toBe('لا خبراء نشطون');
    expect(host.querySelector('[role="tabpanel"]').textContent).toContain('حِمل كل خبير معتمد');
  });
});

// الحارس نفسه في single-source.test.js على ما انقسمت إليه الشاشة: الأعداد من الخادم لا من هنا
it('ملفات الشاشة لا تعيد حساب أرقام القاموس', () => {
  for (const f of ['insight-view.js', 'screens/InsightFlow.jsx', 'screens/InsightMatrix.jsx', 'screens/InsightLoad.jsx', 'screens/InsightLog.jsx']) {
    const src = readFileSync(resolve(import.meta.dirname, f), 'utf8');
    for (const re of [/by_status/, /\bt\.waiting\b/, /\bmetricsOf\b/, /\bmetricsBy\b/, /\bMETRICS\b(?!_)/, /APPROVED_STATUSES/, /IN_PROGRAM/]) expect(src, `${f}: ${re}`).not.toMatch(re);
  }
});
