// تبويب «لجنة التحكيم» في فريق الدفعة: يُرسم بعد وصول بياناته، ولا خطاف بعد خروج مبكر في أي شاشة
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const reply = { current: null, other: { success: true } };
const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(a === 'admin.panel-get' ? reply.current : reply.other); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true) }) }));
const { default: CohortPanel } = await import('./screens/CohortPanel.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = async (props) => {
  await act(async () => root.render(<CohortPanel cohort={{ id: 'c1', name: 'دفعة' }} {...props} />));
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
};
const settings = { enabled: true, seats: 3, per_initiative: 2, review_days: 7, brief_note: '' };

describe('تبويب لجنة التحكيم', () => {
  it('يُرسم بعد وصول البيانات', async () => {
    reply.current = { success: true, settings, line: 'مفعّلة', states: {}, members: [], accepted: 0, seats_left: 3, pool: [], call_allowed: true };
    await show();
    expect(host.querySelector('[data-testid="cohort-panel"]').dataset.enabled).toBe('1');
    expect(host.querySelector('[data-testid="panel-settings"]')).toBeTruthy();
  });
  it('تعذر القراءة يظهر برسالته', async () => {
    reply.current = { success: false, message: 'تعذرت القراءة' };
    await show();
    expect(host.textContent).toContain('تعذرت القراءة');
    expect(host.querySelector('[role="alert"] button').textContent).toBe('حاول مرة أخرى');
  });
});

describe('أفعال اللجنة كلها في شكلها الجديد', () => {
  const M = (id, status, x = {}) => ({ expert_id: id, status, expert: { full_name: id }, assigned: 0, submitted: 0, late: 0, unopened: 0, ...x });
  const full = (x = {}) => ({ success: true, settings, warnings: [], states: { closed: 2, open: 1, late: 1 }, items: 4, judged: 2, initiatives: 6, accepted: 2, capacity: 6, load: { max: 4, min: 1 }, seats_left: 1, call: 'open', call_allowed: true, pool: [{ id: 'n', full_name: 'منال' }],
    members: [M('خالد', 'accepted', { assigned: 4, submitted: 2, late: 1, unopened: 1, chair: true }), M('ماجد', 'accepted', { assigned: 1 }), M('هند', 'volunteered')], ...x });
  const press = async (el) => { await act(async () => { el.click(); }); await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
  const button = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent === t);
  const label = (t) => host.querySelector(`[aria-label="${t}"]`);
  const gold = () => [...host.querySelectorAll('.stg-go')].map((b) => b.textContent);
  beforeEach(() => { calls.length = 0; reply.other = { success: true }; });

  it('المتأخر أولًا، وعلامة لكل مبادرة بحالها، وما لم يُسند', async () => {
    reply.current = full();
    await show();
    expect(host.querySelector('[data-testid="panel-line"] h2').textContent).toBe('تأخر تحكيم مبادرة واحدة');
    expect([...host.querySelectorAll('[data-testid="panel-states"] li')].map((l) => [l.dataset.n, l.className])).toEqual([['2', 'is-t0'], ['1', 'is-t2'], ['1', 'is-bad'], ['2', 'is-none']]);
    expect(host.querySelector('[data-testid="panel-members"]').textContent).toContain('سلّم 2 من 4، تأخر في 1، لم يفتح 1');
    expect(host.querySelector('[data-testid="panel-load"]').textContent).toContain('أكثرهم حملًا عليه 4 مبادرات، وأقلهم مبادرة واحدة');
    expect(host.textContent).not.toMatch(/undefined|NaN|·/);
  });
  it('القبول والرفض والرئاسة والإزالة والترشيح', async () => {
    reply.current = full();
    await show();
    await press(label('اقبل هند')); await press(label('ارفض هند'));
    await press(label('إجراءات ماجد')); await press(button('اجعله الرئيس')); await press(label('أزل ماجد من اللجنة'));
    const sel = label('رشّح خبيرًا من فريق الدفعة');
    await act(async () => { sel.value = 'n'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    await press(button('رشّح'));
    expect(calls.filter(([a]) => a === 'admin.panel-member').map(([, b]) => [b.member_action, b.expert_id])).toEqual([['accept', 'هند'], ['decline', 'هند'], ['chair', 'ماجد'], ['remove', 'ماجد'], ['invite', 'n']]);
  });
  it('المعاينة قبل التطبيق، والتطبيق بالخطة نفسها، والذهبي واحد', async () => {
    reply.current = full({ members: [M('خالد', 'accepted')], states: {}, items: 0, judged: 0 });
    reply.other = { success: true, docs: 1, short: 1, plan: [{ version_id: 'v1', expert_id: 'خالد', participant: 'نورة', expert: 'خالد' }], assigned: 1 };
    await show();
    expect(gold()).toEqual(['عاين التوزيع الآلي']);
    await press(host.querySelector('[data-testid="panel-dry"]'));
    expect(calls.at(-2)).toEqual(['admin.panel-assign', { cohort_id: 'c1', mode: 'auto', dry_run: true }]);
    expect(host.querySelector('[data-testid="panel-plan"]').textContent).toContain('نورةيحكّمه خالد');
    expect(gold()).toEqual(['طبّق التوزيع']);
    await press(button('طبّق التوزيع'));
    expect(calls.find(([, b]) => b.dry_run === false)[1].expect_plan).toEqual([{ version_id: 'v1', expert_id: 'خالد' }]);
  });
  it('الإعدادات تُحفظ أرقامًا، والدعوة تُعلن، والإطفاء، والتصدير يُحضَّر', async () => {
    reply.current = full({ call_allowed: true });
    await show();
    await act(async () => { host.querySelector('[data-testid="panel-settings"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    await press(host.querySelector('[data-testid="panel-call"]'));
    await press(button('أطفئ اللجنة'));
    await press(button('حضّر التصدير'));
    expect(calls).toContainEqual(['admin.panel-set', { cohort_id: 'c1', seats: 3, per_initiative: 2, review_days: 7, brief_note: '' }]);
    expect(calls).toContainEqual(['admin.panel-set', { cohort_id: 'c1', enabled: false }]);
    expect(calls.map(([a]) => a)).toEqual(expect.arrayContaining(['admin.panel-call', 'admin.panel-export']));
  });
  it('إعدادات لم تُحفظ تبقى بعد قبول متطوع يعيد القراءة، والمعتذر لا يُعدّ محكّمًا', async () => {
    reply.current = full({ members: [...full().members, M('فهد', 'declined')] });
    await show();
    expect(host.querySelector('#ct-judges').textContent).toBe('المحكّمون 3');
    expect([...host.querySelectorAll('.tm-judge')].at(-1).textContent).toBe('فهدمعتذر أو مرفوض');
    const seats = host.querySelector('[data-testid="panel-settings"] input');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(seats, '5'); seats.dispatchEvent(new Event('input', { bubbles: true })); });
    await press(label('اقبل هند'));
    expect(calls.filter(([a]) => a === 'admin.panel-get')).toHaveLength(2);
    expect(host.querySelector('[data-testid="panel-settings"] input').value).toBe('5');
  });
  it('مطفأة: فعل واحد يفعّلها. وللقراءة وحدها لا فعل يكتب', async () => {
    reply.current = full({ settings: { ...settings, enabled: false }, members: [], states: {}, items: 0, accepted: 0 });
    await show();
    expect(gold()).toEqual(['فعّل اللجنة']);
    await press(button('فعّل اللجنة'));
    expect(calls).toContainEqual(['admin.panel-set', { cohort_id: 'c1', enabled: true }]);
    reply.current = full();
    await show({ canWrite: false, cohort: { id: 'c2', name: 'دفعة' } });
    expect(host.querySelectorAll('button')).toHaveLength(0);
    expect(host.querySelectorAll('input:not(:disabled), textarea:not(:disabled)')).toHaveLength(0);
  });
});

// كل خطاف قبل أول خروج مبكر من المكوّن: خطاف بعده يغيّر عدد الخطافات بين رسمتين فتسقط الشاشة
const HOOK = /^ {2}(const .*= )?(React\.)?use[A-Z]\w*\(/;
const lateHooks = (src) => {
  let left = false; const out = [];
  src.split('\n').forEach((l, i) => {
    if (/^(export |default |async )*(function|const) |^\}/.test(l)) left = false;
    if (/^ {2}(if \(.*\) )?return\b/.test(l)) left = true;
    else if (left && HOOK.test(l)) out.push(i + 1);
  });
  return out;
};
describe('ترتيب الخطافات', () => {
  it('الحارس يلتقط الخطاف المتأخر', () => {
    expect(lateHooks('function A() {\n  if (!d) return null;\n  const [x] = useState(1);\n}')).toEqual([3]);
    expect(lateHooks('function A() {\n  const [x] = useState(1);\n  if (!d) return null;\n}')).toEqual([]);
  });
  it('لا خطاف بعد خروج مبكر في شاشات الإدارة والقادة', () => {
    const bad = [];
    for (const dir of [__dirname, join(__dirname, '../../leaders-app/src')]) {
      for (const f of readdirSync(dir, { recursive: true })) {
        if (!f.endsWith('.jsx') || f.includes('.test.')) continue;
        for (const n of lateHooks(readFileSync(join(dir, f), 'utf8'))) bad.push(`${f}:${n}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
