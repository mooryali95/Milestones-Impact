// @vitest-environment jsdom
// شريط المحددين في «المشاركون» ونوافذه: فعل ذهبي واحد، والعدد مكتوب صحيحًا، ولا تُغلق نافذة قبل أن يتم فعلها
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {}, yes = true;
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }),
}));
const toast = vi.fn(), confirm = () => Promise.resolve(yes), prompt = () => Promise.resolve('سبب مكتوب بوضوح كافٍ');
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast, confirm, prompt }) }));

const { default: Participants } = await import('./screens/Participants.jsx');
const { default: BulkApprove, resultAr, willAr } = await import('./screens/BulkApprove.jsx');
const { default: DupCompare } = await import('./screens/DupCompare.jsx');
const { EnrollDialog, Names, StatusDialog } = await import('./BulkPeople.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = () => act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); });
const show = async (el) => { await act(async () => root.render(el)); await flush(); };
const btn = (t, el = document) => [...el.querySelectorAll('button')].find((b) => b.textContent.trim() === t);
const click = async (el) => { await act(async () => el.click()); await flush(); };
const choose = (el, v) => act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('change', { bubbles: true })); });
const sent = (a) => calls.filter(([x]) => x === a).map(([, b]) => b);
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; reply = {}; yes = true; toast.mockClear(); sessionStorage.clear(); });
afterEach(() => { act(() => root.unmount()); host.remove(); window.location.hash = ''; localStorage.clear(); });

describe('نصوص الاعتماد', () => {
  it('العدد بصيغته: لا أحد، وواحد، واثنان، وأكثر', () => {
    expect(willAr(0, 0)).toBe('لا أحد ينتظر الاعتماد');
    expect(willAr(0, 1)).toBe('لا أحد جاهز للاعتماد، ويبقى واحد لمراجعتك');
    expect(willAr(1, 1)).toBe('سيُعتمد واحد، ويبقى واحد لمراجعتك');
    expect(willAr(2, 0)).toBe('سيُعتمد 2');
    expect(willAr(12, 3)).toBe('سيُعتمد 12، ويبقى 3 لمراجعتك');
    expect(resultAr(0, 1, 0)).toBe('لم يُعتمد أحد، وتعذّر واحد');
    expect(resultAr(5, 0, 2)).toBe('اعتُمد 5، وبقي 2 لمراجعتك');
  });
});

describe('نافذة الاعتماد', () => {
  it('المستوى مكتوب، ومن يبقى يُفتح ملفه، و«بمستوى محدد» للمدير العام وحده', async () => {
    const onPerson = vi.fn();
    reply['admin.approve-bulk'] = { success: true, ready: [{ id: 'a', full_name: 'سارة', levels: { milestone: 'beginner', impact: 'intermediate', leadership: 'advanced' } }], held: [{ id: 'b', full_name: 'لمى', holds: [{ text: 'أجاب باستعجال' }] }], mail: { now: 1, queued: 0 }, mail_read: true };
    await show(<BulkApprove ids={['a', 'b']} onClose={() => {}} onPerson={onPerson} />);
    expect(host.querySelector('h2').textContent).toBe('سيُعتمد واحد، ويبقى واحد لمراجعتك');
    expect(host.textContent).toContain('تأسيسي في المشروعات، متوسط في الأثر، احترافي في القيادة');
    expect(host.querySelector('.ba-held .dy-warn').textContent).toBe('أجاب باستعجال');
    expect([...host.querySelectorAll('.dy-gold')].map((b) => b.textContent)).toEqual(['اعتمد 1']);
    expect(btn('بمستوى محدد')).toBeUndefined();
    await click(host.querySelector('[aria-label="افتح الملف: لمى"]'));
    expect(onPerson).toHaveBeenCalledWith('b');
  });
});

describe('الأسماء الكثيرة', () => {
  it('يظهر 12 ثم الكل بضغطة', async () => {
    await show(<Names rows={Array.from({ length: 15 }, (_, i) => ({ id: `${i}`, name: `اسم ${i}` }))} />);
    expect(host.querySelectorAll('li')).toHaveLength(12);
    await click(btn('اعرض الكل (15)'));
    expect(host.querySelectorAll('li')).toHaveLength(15);
    expect(btn('اعرض الكل (15)')).toBeUndefined();
  });
});

describe('الحالة والدفعة', () => {
  const onDone = vi.fn(), onClose = vi.fn();
  const cohorts = [{ id: 'c1', name: 'دفعة الخريف', status: 'open' }];
  beforeEach(() => { onDone.mockClear(); onClose.mockClear(); });

  it('الحالة: التراجع عن التأكيد يبقي النافذة باختيارها، والنجاح يغلقها', async () => {
    reply['admin.status'] = { success: true, done: 2 };
    await show(<StatusDialog ids={['a', 'b']} onDone={onDone} onClose={onClose} />);
    expect(btn('غيّر الحالة').disabled).toBe(true);
    await choose(host.querySelector('select'), 'suspended');
    yes = false;
    await click(btn('غيّر الحالة'));
    expect(sent('admin.status')).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
    expect(host.querySelector('select').value).toBe('suspended');
    yes = true;
    await click(btn('غيّر الحالة'));
    expect(sent('admin.status')).toEqual([{ participant_ids: ['a', 'b'], status: 'suspended', reason: 'سبب مكتوب بوضوح كافٍ' }]);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it('أكثر من 50: النافذة تقول الحد ولا ترسل', async () => {
    await show(<StatusDialog ids={Array.from({ length: 51 }, (_, i) => `${i}`)} onDone={onDone} onClose={onClose} />);
    await choose(host.querySelector('select'), 'enrolled');
    expect(host.querySelector('[role="note"]').textContent).toContain('الحد 50');
    expect(btn('غيّر الحالة').disabled).toBe(true);
  });
  it('النقل المتوقف في منتصفه يحدّث القائمة ويبقي النافذة ليُنقل الباقون', async () => {
    reply['admin.cohort-enroll'] = { success: false, code: 'partial_move', message: 'نُقل 1 من 2 ثم تعذّر الباقي', moved: 1, total: 2 };
    await show(<EnrollDialog ids={['a', 'b']} cohorts={cohorts} onDone={onDone} onClose={onClose} />);
    await choose(host.querySelector('select'), 'c1');
    await click(btn('انقلهم'));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    reply['admin.cohort-enroll'] = { success: true, enrolled: 1 };
    await click(btn('انقلهم'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('المقارنة', () => {
  const p = (id) => ({ id, full_name: `اسم ${id}`, email: `${id}@example.org`, status: 'enrolled', created_at: '2026-12-01' });
  it('غير الموسومين يُقارنان بلا دمج، والموسومان فعلهما الذهبي «دمج»', async () => {
    const screen = (flagged) => <DupCompare a={p('a')} b={p('b')} orgName={() => ''} cohortName={() => ''} canWrite flagged={flagged} onClose={() => {}} />;
    await show(screen(false));
    expect(btn('دمج')).toBeUndefined();
    expect(btn('ليس مكررًا')).toBeUndefined();
    expect(host.querySelector('.dy-gold').textContent).toBe('إغلاق');
    await show(screen(true));
    expect(host.querySelector('.dy-gold').textContent).toBe('دمج');
    expect(btn('ليس مكررًا')).toBeTruthy();
  });
});

describe('شريط المحددين', () => {
  const row = (id, status, x = {}) => ({ id, full_name: id, email: `${id}@example.org`, status, created_at: '2026-12-01T00:00:00Z', placements: [], ...x });
  const screen = (canWrite = true) => <Participants orgs={[]} canWrite={canWrite} onOpen={() => {}} />;
  const dock = () => host.querySelector('[data-testid="picked-dock"]');
  const pick = (n) => click(host.querySelector(`[aria-label="تحديد ${n}"]`));
  const items = () => [...dock().querySelectorAll('.dy-menu button')].map((b) => b.textContent);
  beforeEach(() => {
    reply['admin.participants'] = { success: true, participants: [row('سارة', 'pending_approval'), row('فهد', 'enrolled'), row('لمى', 'enrolled')], track_titles: {} };
    reply['admin.programs'] = { success: true, cohorts: [{ id: 'c1', name: 'دفعة', status: 'open' }] };
  });

  it('ذهبي واحد يتبع المحددين: «ذكّر»، ثم «اعتمد الجاهز» حين يكون بينهم من ينتظر', async () => {
    await show(screen());
    expect(dock()).toBeNull();
    await pick('فهد');
    const gold = () => [...dock().querySelectorAll('.stg-go')].map((b) => b.textContent);
    expect(gold()).toEqual(['ذكّر']);
    await pick('سارة');
    expect(gold()).toEqual(['اعتمد الجاهز']);
    expect(btn('ذكّر', dock())).toBeTruthy();
    expect(dock().querySelector('[role="status"]').textContent).toBe('2 محددان');
  });
  it('البقية خلف «إجراءات أخرى»، والمقارنة لاثنين وحدهما', async () => {
    await show(screen());
    await pick('فهد'); await pick('لمى');
    expect(items()).toEqual(expect.arrayContaining(['أرسل تنبيهًا', 'انقل إلى جهة', 'انقل إلى دفعة أخرى', 'غيّر الحالة', 'قارن بينهما']));
    await pick('سارة');
    expect(items()).not.toContain('قارن بينهما');
    await click(btn('غيّر الحالة', dock()));
    expect(document.querySelector('[data-testid="status-dialog"] h2').textContent).toBe('غيّر حالة 3 مشاركين');
  });
  it('من لا يكتب لا يحدد أحدًا', async () => {
    await show(screen(false));
    expect(host.querySelector('td.col-pick input')).toBeNull();
    expect(dock()).toBeNull();
  });
});
