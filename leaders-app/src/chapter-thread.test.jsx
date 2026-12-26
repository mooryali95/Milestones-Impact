// @vitest-environment jsdom
// سلسلة ملاحظات الفصل (المرحلة 7، قرار المالك 2026-12-15): المشارك يرى الفريق بصفته وحدها ويرد على المفتوحة وحدها،
// وقبل الترحيل الملاحظة الواحدة بلا رد، والمدير يرى «تمت» وإعادة الفتح والردود في ExpertSpine.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = [];
vi.mock('./api.js', () => ({ call: vi.fn(async (a, b) => { calls.push([a, b]); return { success: true }; }), xpCall: vi.fn(async (a, b) => { calls.push([a, b]); return { success: true }; }) }));
const { default: ChapterThread, StaffThread } = await import('./ChapterThread.jsx');
const { ExpertSpine } = await import('../../admin-app/src/screens/Capstones.jsx');
const { UIProvider } = await import('../../admin-app/src/ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const roots = [];
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); roots.push([r, div]); act(() => r.render(el)); return div; };
afterEach(() => { for (const [r, div] of roots.splice(0)) { act(() => r.unmount()); div.remove(); } calls.length = 0; });
const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
const type = (el, v) => act(() => { const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });

const THREAD = [
  { id: 'n1', status: 'open', at: '2026-12-10T10:00:00Z', by: { kind: 'expert', label: 'مستشارك' }, body: 'أضف مالكًا لكل خطر', replies: [{ id: 'r1', at: '2026-12-11T10:00:00Z', by: { kind: 'participant', label: 'أنت' }, body: 'أضفته' }] },
  { id: 'n2', status: 'resolved', at: '2026-12-01T10:00:00Z', by: { kind: 'admin', label: 'فريق البرنامج' }, body: 'قديمة', replies: [] },
];

describe('ChapterThread للمشارك', () => {
  it('الصفة لا الاسم ولا البريد، والرد على المفتوحة وحدها', async () => {
    const sent = vi.fn();
    const el = render(<ChapterThread thread={THREAD} ready onSent={sent} />);
    expect(el.textContent).toContain('مستشارك');
    expect(el.textContent).not.toMatch(/@/);
    expect(el.querySelectorAll('[data-testid="participant-reply"]').length).toBe(1);
    click(el.querySelector('[data-testid="participant-reply"]'));
    type(el.querySelector('[data-testid="participant-reply-text"]'), 'رد جديد');
    await act(async () => { el.querySelector('[data-testid="participant-reply-send"]').click(); });
    expect(calls).toEqual([['capstone.chapter-reply', { note_id: 'n1', body: 'رد جديد' }]]);
    expect(sent).toHaveBeenCalled();
  });
  it('قبل الترحيل أو والوثيقة مقفلة: لا رد ولا حالة', () => {
    const fb = [{ id: null, synthetic: true, status: 'open', by: { label: 'مستشارك' }, body: 'ملاحظة', replies: [] }];
    const el = render(<ChapterThread thread={fb} ready={false} />);
    expect(el.textContent).toContain('ملاحظة');
    expect(el.querySelector('[data-testid="participant-reply"]')).toBeNull();
    expect(el.querySelector('[data-testid="participant-thread-status"]')).toBeNull();
    const el2 = render(<ChapterThread thread={THREAD} ready locked />);
    expect(el2.querySelector('[data-testid="participant-reply"]')).toBeNull();
  });
});

describe('ExpertSpine: سلسلة الفصل للمدير', () => {
  const sec = { id: 'm1', key: 'raid', title: 'سجل المخاطر', status: 'reviewed', complete: true, missing: 0, sub_id: 's1', chapter_note: true, note: 'أضف مالكًا لكل خطر', reviewed_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-09T10:00:00Z',
    threads_ready: true, thread: [{ ...THREAD[0], replies: [{ ...THREAD[0].replies[0], by: { kind: 'participant', label: 'المشارك' } }] }] };
  it('الردود و«تمت» والرد للكاتب، ولا شيء من ذلك لعرض فقط', () => {
    const el = render(<UIProvider><ExpertSpine sections={[sec]} checks={[]} canWrite onSaved={() => {}} /></UIProvider>);
    // السلسلة خلف «الملاحظات» في سطر الفصل (التصميم المعتمد 2026-12-26)
    click(el.querySelector('[data-testid="chapter-notes"]'));
    expect(el.querySelector('[data-testid="chapter-thread"]')).not.toBeNull();
    expect(el.textContent).toContain('المشارك');
    expect(el.querySelector('[data-testid="thread-resolve"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="thread-reply"]')).not.toBeNull();
    const ro = render(<UIProvider><ExpertSpine sections={[sec]} checks={[]} canWrite={false} onSaved={() => {}} /></UIProvider>);
    click(ro.querySelector('[data-testid="chapter-notes"]'));
    expect(ro.querySelector('[data-testid="thread-resolve"]')).toBeNull();
    expect(ro.querySelector('[data-testid="chapter-thread"]')).not.toBeNull();
  });
});

describe('المراجعة: التعديل والانتظار والمستشار', () => {
  const base = { id: 'm1', key: 'raid', title: 'سجل المخاطر', status: 'reviewed', complete: true, missing: 0, sub_id: 's1', chapter_note: true, note: 'أضف مالكًا لكل خطر', reviewed_at: '2026-12-10T10:00:00Z', updated_at: '2026-12-09T10:00:00Z' };
  it('مع السلسلة: «ملاحظة جديدة» بمربع فارغ، و«رد المشارك ينتظرك»', () => {
    const sec = { ...base, threads_ready: true, thread: [{ ...THREAD[0], awaiting: true }] };
    const el = render(<UIProvider><ExpertSpine sections={[sec]} checks={[]} canWrite onSaved={() => {}} /></UIProvider>);
    expect(el.querySelector('[data-testid="chapter-state"]').textContent).toBe('رد المشارك ينتظرك');
    click(el.querySelector('[data-testid="chapter-notes"]'));
    const btn = el.querySelector('[data-testid="note-edit"]');
    expect(btn.textContent).toBe('ملاحظة جديدة');
    click(btn);
    expect(el.querySelector('.xsp-edit textarea').value).toBe('');
    expect(el.querySelector('[data-testid="thread-awaiting"]')).not.toBeNull();
  });
  it('قبل الترحيل: الملاحظة الواحدة بكاتبها كما كانت و«عدّل الملاحظة» بنصها', () => {
    const sec = { ...base, threads_ready: false, thread: [{ id: null, synthetic: true, status: 'open', by: { label: 'مستشارك' }, body: base.note, replies: [] }] };
    const el = render(<UIProvider><ExpertSpine sections={[sec]} checks={[]} canWrite onSaved={() => {}} /></UIProvider>);
    expect(el.querySelector('[data-testid="chapter-thread"]')).toBeNull();
    expect(el.querySelector('[data-testid="chapter-note"]')).not.toBeNull();
    click(el.querySelector('[data-testid="note-edit"]'));
    expect(el.querySelector('.xsp-edit textarea').value).toBe(base.note);
  });
  it('StaffThread للمستشار: رد المشارك و«تمت» عبر xp.chapter-note-state', async () => {
    const changed = vi.fn();
    const el = render(<StaffThread thread={[{ ...THREAD[0], awaiting: true }]} ready onChanged={changed} />);
    expect(el.querySelector('[data-testid="xp-thread-awaiting"]')).not.toBeNull();
    await act(async () => { el.querySelector('[data-testid="xp-thread-state"]').click(); });
    expect(calls).toEqual([['xp.chapter-note-state', { note_id: 'n1', state: 'resolved' }]]);
    expect(changed).toHaveBeenCalled();
  });
  it('زر الإلغاء من labels', () => {
    const el = render(<ChapterThread thread={THREAD} ready />);
    click(el.querySelector('[data-testid="participant-reply"]'));
    expect(el.textContent).toContain('إلغاء');
  });
});
