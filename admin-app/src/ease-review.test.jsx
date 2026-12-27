// @vitest-environment jsdom
// مراجعة إصلاحات سهولة الاستخدام: ما كُتب لا يضيع ولا يُرسل مرتين، والرد الضائع لا يُقال فيه غير ما يُعرف
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [], reply: {} }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { net.calls.push([a, b]); const r = net.reply[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: false, message: `بلا رد: ${a}` }); }) }));
const { UIProvider, useUI } = await import('./ui.jsx');
const { useLeaveGuard } = await import('./leave-guard.js');
const { navigate } = await import('./route.js');
const { FinalEvalCard } = await import('./screens/FinalEval.jsx');
const { default: Broadcast } = await import('./screens/Broadcast.jsx');
const { default: BulkApprove } = await import('./screens/BulkApprove.jsx');
const { default: ParticipantAlerts } = await import('./screens/ParticipantAlerts.jsx');
const { default: Lab } = await import('./screens/Lab.jsx');
const { CardReopenAdmin } = await import('./screens/Capstones.jsx');
const { SETTINGS } = await import('../../supabase/functions/leaders-api/settings.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
const later = (ms = 30) => act(async () => { await new Promise((r) => { setTimeout(r, ms); }); });
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await flush(); };
const btn = (t, within = document) => [...within.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => { (typeof el === 'string' ? btn(el) : el).click(); }); await flush(); };
const type = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); await flush(); };
const sent = (a) => net.calls.filter(([x]) => x === a).map(([, b]) => b);
const box = () => document.querySelector('.mid-box');

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); window.scrollTo = () => {}; Element.prototype.scrollIntoView = vi.fn();
  Object.assign(net, { calls: [], reply: {} });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); delete Element.prototype.scrollIntoView; });

describe('سؤال المغادرة وسجل المتصفح', () => {
  function Page() { const { confirm } = useUI(); useLeaveGuard(true, confirm, 'في الأسعار'); return <button onClick={() => { confirm('سؤال آخر؟'); }}>غيره</button>; }
  const hash = async (h) => { window.location.hash = h; await later(); };
  it('الرجوع يُسأل عنه، والبقاء يحفظ الصفحة السابقة في السجل، والمغادرة تذهب إليها', async () => {
    await hash('#/leaders/people'); await hash('#/leaders/payments');
    await show(<Page />);
    window.history.back(); await later();
    expect(window.location.hash).toBe('#/leaders/payments');
    expect(box().textContent).toContain('في الأسعار');
    await click('إلغاء'); await later();
    window.history.back(); await later();
    await click('مغادرة دون حفظ'); await later();
    expect(window.location.hash).toBe('#/leaders/people');
    await show(<i />);
    window.history.forward(); await later();
    expect(window.location.hash).toBe('#/leaders/payments');
  });
  it('الأسهم بين الأقسام (استبدال العنوان) تسأل كما يسأل النقر', async () => {
    await hash('#/leaders/ai/guide');
    await show(<Page />);
    await act(async () => { navigate({ ctx: 'leaders', tab: 'ai', id: 'report' }, { replace: true }); });
    expect(window.location.hash).toBe('#/leaders/ai/guide');
    await click('مغادرة دون حفظ');
    expect(window.location.hash).toContain('report');
  });
  it('سؤال حلّ محل سؤال المغادرة لا يعطّل السؤال التالي', async () => {
    await hash('#/leaders/orgs'); await hash('#/leaders/payments');
    await show(<Page />);
    await hash('#/leaders/people');
    expect(box().textContent).toContain('في الأسعار');
    await act(async () => { btn('غيره').click(); }); await flush(); await later();
    expect(box().textContent).toContain('سؤال آخر');
    await click('إلغاء');
    await hash('#/leaders/people');
    expect(box()?.textContent).toContain('في الأسعار');
    await click('إلغاء'); await later();
    expect(window.location.hash).toBe('#/leaders/payments');
  });
});

describe('التقييم الختامي بعد حفظ غيرك', () => {
  const live = { components: [{ key: 'book', label: 'الكتاب', source: 'الكتاب', weight: 20, auto: 70, reason: 'قرأ' }], score: 70, auto_score: 70, coverage: 100, suggested: 'pass', config: { large_adjust: 15, approval: 'expert' } };
  const cell = () => host.querySelector('[aria-label="قيمة معدلة لـالكتاب"]');
  let rec;
  beforeEach(() => { rec = { status: 'draft', adjust: { components: {} } }; net.reply['admin.final-eval'] = () => ({ success: true, program: { name: 'ب' }, record: rec, live, approval: { yes: 0, need: 1 } }); });
  const other = (value) => { rec = { status: 'draft', adjust: { components: { book: { value, reason: 'زميل' } } } }; };
  it('المسودة القديمة لا تحجب المحفوظ: يظهر، ولا يُحفظ شيء قبل الاختيار', async () => {
    await show(<FinalEvalCard participantId="p1" canWrite />);
    await click('عدّل');
    await type(cell(), '88'); await show(<i />);
    other('75');
    await show(<FinalEvalCard participantId="p1" canWrite />);
    expect(host.querySelector('[data-testid="final-older"]')).not.toBeNull();
    expect(cell()).toBeNull(); expect(btn('حفظ مسودة')).toBeUndefined();
    await click('استعمل مسودتي');
    expect(cell().value).toBe('88');
  });
  it('رد «سبقك غيرك» يعرض ما حُفظ لا ما كُتب', async () => {
    await show(<FinalEvalCard participantId="p1" canWrite />);
    await click('عدّل');
    await type(cell(), '88');
    net.reply['admin.final-eval-save'] = () => { other('75'); return { success: false, code: 'stale', message: 'سبقك غيرك' }; };
    await click('حفظ مسودة');
    expect(host.textContent).toContain('سبقك غيرك');
    await click('احذف مسودتي');
    expect(cell().value).toBe('75');
  });
  it('إفراغ قيمة محفوظة لا يزيل حقلها من تحت الكتابة', async () => {
    other('70'); rec.adjust.notes_to_participant = 'أحسنت';
    await show(<FinalEvalCard participantId="p1" canWrite />);
    const note = host.querySelector('.fe-form textarea');
    for (const el of [cell(), note]) {
      el.focus(); await type(el, '');
      expect(document.activeElement).toBe(el);
      expect(host.contains(el)).toBe(true);
    }
    await type(note, 'أعد'); expect(note.value).toBe('أعد');
  });
});

describe('التنبيه: الإرسال مرة واحدة', () => {
  const title = () => document.getElementById('bc-title');
  const fill = async () => {
    await show(<Broadcast canWrite />);
    await type(title(), 'موعد الجلسة'); await type(document.getElementById('bc-body'), 'نص');
    await type(document.getElementById('bc-who'), 'سارة'); await click(host.querySelector('.bc-hits button'));
  };
  const look = async () => { await click('عاين قبل الإرسال'); await click('أرسل إلى 1'); };
  beforeEach(() => {
    net.reply['admin.broadcast-log'] = { success: true, items: [], ready: true };
    net.reply['admin.broadcast-options'] = { success: true, people: [{ id: '11111111-1111-4111-8111-111111111111', name: 'سارة' }], cohorts: [], groups: [], orgs: [] };
    net.reply['admin.broadcast-preview'] = { success: true, count: 1, names: ['سارة'], skipped: [], muted: 0, bounced: 0, mails: 1, later: 0, html: '' };
    net.reply['admin.broadcast-send'] = { success: false, message: 'انقطع الاتصال' };
  });
  it('انقطع الرد ثم خرج وعاد: المفتاح نفسه يُرسل، وبعد النجاح لا يبقى شيء', async () => {
    await fill(); await look();
    await show(<i />); await show(<Broadcast canWrite />);
    net.reply['admin.broadcast-send'] = { success: true, count: 1 };
    await look();
    const [a, b] = sent('admin.broadcast-send').map((x) => x.request_id);
    expect(a).toBe(b);
    await show(<i />); await show(<Broadcast canWrite />);
    expect(title().value).toBe(''); expect(host.querySelector('.bc-picked')).toBeNull();
  });
  it('عُدّل النص بعد محاولة وصلت: لا يُقال إن الجديد أُرسل، ويبقى مكتوبًا بمفتاح جديد', async () => {
    await fill(); await look();
    await click('عدّل').catch(() => {});
    await type(title(), 'موعد جديد');
    net.reply['admin.broadcast-send'] = { success: true, count: 1, repeated: true };
    await look();
    expect(host.textContent).toContain('أُرسل هذا التنبيه في المحاولة السابقة بنصه الأول');
    expect(title().value).toBe('موعد جديد');
    net.reply['admin.broadcast-send'] = { success: true, count: 1 };
    await look();
    const ids = sent('admin.broadcast-send').map((x) => x.request_id);
    expect(ids[1]).toBe(ids[0]); expect(ids[2]).not.toBe(ids[0]);
  });
});

it('الاعتماد الجماعي بلا رد: لا يُقال «لم يُعتمد أحد»، والإغلاق يعيد قراءة القائمة', async () => {
  const closed = vi.fn();
  net.reply['admin.approve-bulk'] = (b) => (b.dry_run ? { success: true, ready: [{ id: 'a', full_name: 'أ', levels: {} }], held: [], mail: null } : Promise.reject(new Error('net')));
  await show(<BulkApprove ids={['a']} onClose={closed} onPerson={() => {}} />);
  await click('اعتمد 1');
  expect(host.querySelector('[role="alert"]').textContent).toContain('تعذّر التأكد من الاعتماد');
  await click('إغلاق');
  expect(closed).toHaveBeenCalledWith(true);
});

it('فتح البطاقة بنجاح رسالة نجاح لا تعذّر', async () => {
  net.reply['admin.card-request'] = { success: true, request: { status: 'pending', reason: 'س', created_at: '2026-12-01' } };
  net.reply['admin.card-reopen'] = { success: true, message: 'فُتحت البطاقة' };
  await show(<CardReopenAdmin pid="p1" canWrite />);
  await click('افتح البطاقة للتعديل');
  expect(document.querySelector('[data-testid="toast-error"]')).toBeNull();
  expect(document.querySelector('.toast').textContent).toBe('فُتحت البطاقة');
});

it('تنبيهات المشارك: كتابة الرقم المحفوظ نفسه ليست تعديلًا', async () => {
  const values = structuredClone(SETTINGS.participant_alerts.defaults ?? Object.fromEntries(Object.entries(SETTINGS.participant_alerts.fields).map(([k, f]) => [k, f.default])));
  await show(<ParticipantAlerts alerts={{ values, can_edit: true }} days={30} ready onSaved={() => {}} />);
  const n = host.querySelector('input[type="number"], input[inputmode="numeric"]');
  const was = n.value;
  // الحفظ يظهر مع أول تعديل ويغيب بزواله
  expect(host.querySelector('button[type="submit"]')).toBeNull();
  await type(n, `${Number(was) + 1}`);
  expect(host.querySelector('button[type="submit"]').textContent).toBe('احفظ التنبيهات');
  expect(host.querySelector('button[type="submit"]').disabled).toBe(false);
  await type(n, was);
  expect(host.querySelector('button[type="submit"]')).toBeNull();
  expect(host.textContent).toContain('لا تعديل بعد');
});

it('المختبر: تعديل صف ثان والأول يُحفظ لا يضيع', async () => {
  const item = (id) => ({ id, title_ar: id, kind: 'tool', dimension: 'think', min_level: 'L1', minutes: 1, points: 1, audience: 'all', active: false, stats: { people: 0, attempts: 0, avg_best: null, mastered: 0 } });
  net.reply['admin.lab'] = { success: true, items: [item('أ'), item('ب')], audiences: { all: 'الكل' }, mastery: 80, grants: [], orgs: [] };
  const done = [];
  net.reply['admin.lab-item'] = () => new Promise((r) => { done.push(() => r({ success: true })); });
  await show(<Lab canWrite />);
  const box2 = (t) => host.querySelector(`[aria-label="تفعيل ${t}"]`);
  await click(box2('أ')); expect(box2('أ').disabled).toBe(true);
  await click(box2('ب'));
  expect(sent('admin.lab-item').map((x) => x.id)).toEqual(['أ', 'ب']);
  await act(async () => { done.forEach((f) => f()); }); await flush();
  expect(host.textContent.match(/حُفظ/g)).toHaveLength(2);
});

it('ملف الدفعة: رابط إلى الدفعة نفسها لا يمحو مدد الرحلة قبل السؤال', async () => {
  const src = (await import('node:fs')).readFileSync(`${__dirname}/screens/CohortPage.jsx`, 'utf8');
  const eff = src.slice(src.indexOf('const read = () => { setTab('), src.indexOf('}, [route, c.id]);'));
  expect(eff).toMatch(/!dirty\.current\) \{ read\(\); return; \}/);
  expect(eff).toContain('leave().then((ok) => { if (ok) read(); else writeQuery(tabQuery(tab, stage)); })');
});

it('ملف الخبير: من يخدمهم الآن يصل من الخادم مع تكليفاته', async () => {
  const src = (await import('node:fs')).readFileSync(`${__dirname}/../../supabase/functions/leaders-api/index.ts`, 'utf8');
  expect(src).toMatch(/'admin\.expert':.*assignmentsOf\(String\(b\.id \|\| ''\), \{ withCounts: true \}\)/);
});
