// @vitest-environment jsdom
// مساحة القرار: الوثيقة لصاحبها وحده ولو تأخر ردها، والقائمة والتركيز يبقيان بين بند وآخر، وما أُرسل بعد مغادرة النموذج
// يُقال إن لم يُحفظ، وما قُرّر لا يعود منتظرًا من قراءة سبقت حفظه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { XP_QUEUE_AR, XP_SUP_AR } from '../../supabase/functions/leaders-api/labels.js';
import { draftKey, packDraft } from '../../supabase/functions/leaders-api/decision-form.js';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import { createSettled } from './xp-queue.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const asked = [];
const docs = new Map();
const NAMES = { a: 'سارة', b: 'ماهر' };
const QUEUE = { success: true, items: [], capstones: Object.entries(NAMES).map(([pid, full_name]) => ({ participant_id: pid, submitted_at: '2026-12-01T09:00:00Z', participants: { full_name } })) };
vi.mock('./api.js', async (orig) => ({
  ...(await orig()),
  xpCall: vi.fn((action, b) => {
    if (action === 'xp.capstone-doc') return new Promise((res) => { asked.push(b.participant_id); docs.set(b.participant_id, () => res({ success: true, rubric: [{ key: `k-${b.participant_id}`, title: `معيار ${b.participant_id}`, anchors: ['1', '2', '3', '4'] }], doc: { meta: { status: 'submitted', participant: { name: NAMES[b.participant_id] } } } })); });
    if (action === 'xp.reviews') return Promise.resolve(QUEUE);
    return Promise.resolve({ success: true });
  }),
}));
vi.mock('./capstone-render.js', async (orig) => ({ ...(await orig()), capstoneEmbedHtml: () => Promise.resolve({ html: '<p>x</p>' }) }));
const { default: ExpertDecision } = await import('./screens/ExpertDecision.jsx');

window.scrollTo = () => {};
let host, root;
beforeEach(() => { asked.length = 0; docs.clear(); sessionStorage.clear(); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const show = (x) => act(async () => { root.render(x); });
const answer = (pid) => act(async () => { docs.get(pid)(); await Promise.resolve(); });
const q = (s) => host.querySelector(s);

describe('الوثيقة لصاحبها وحده', () => {
  const page = (pid, o = {}) => <ExpertDecision pid={pid} onBack={() => {}} onOpen={() => {}} {...o} />;
  it('رد الأول بعد الثاني: يبقى الثاني باسمه ومعياره، ولا نموذج قبل وصول وثيقته', async () => {
    await show(page('a'));
    await show(page('b'));
    expect(asked).toEqual(['a', 'b']);
    // وصل رد من غادره أولًا: لا يُعرض ولا يُبنى به نموذج
    await answer('a');
    expect(q('.dz')).toBeNull();
    expect(q('h1').textContent).toContain('ماهر');
    await answer('b');
    expect(q('.dz')).not.toBeNull();
    await act(async () => { q('[data-testid="decision-accept"]').click(); });
    expect(host.textContent).toContain('معيار b');
    expect(host.textContent).not.toContain('معيار a');
  });
  it('والعكس: رد الثاني ثم الأول المتأخر لا يستبدله', async () => {
    await show(page('a'));
    await show(page('b'));
    await answer('b');
    await answer('a');
    await act(async () => { q('[data-testid="decision-accept"]').click(); });
    expect(q('h1').textContent).toContain('ماهر');
    expect(host.textContent).toContain('معيار b');
    expect(host.textContent).not.toContain('معيار a');
  });
  it('القائمة باقية والوثيقة تُحمَّل، والتركيز إلى عنوان الجديد لا في أول فتح', async () => {
    await show(page('a'));
    await answer('a');
    const list = q('[data-testid="xw-list"]');
    expect(document.activeElement).toBe(document.body);
    await show(page('b'));
    expect(q('[data-testid="xw-list"]')).toBe(list);
    expect(document.activeElement).toBe(q('h1'));
    expect(q('h1').textContent).toContain('ماهر');
  });
  it('ما قُرّر في هذه الزيارة لا يعود في القائمة، ويعود إن لم يُحفظ', async () => {
    const settled = createSettled();
    settled.hold('doc:a');
    await show(page('b', { settled }));
    expect(q('[data-testid="xw-list"]')).toBeNull();
    settled.drop('doc:a');
    await show(page('b', { settled }));
    expect(q('[data-testid="xw-list"]').textContent).toContain('سارة');
  });
});

describe('createSettled', () => {
  it('يُخفى من قراءة بدأت قبل الحفظ، ويظهر مما بعده (بطاقة أُعيدت ثم سُلّمت)', () => {
    const s = createSettled();
    expect(s.hides('gate:1', 5)).toBe(false);
    s.hold('gate:1');
    expect(s.hides('gate:1', 1e15)).toBe(true);
    s.done('gate:1', 100);
    expect([s.hides('gate:1', 90), s.hides('gate:1', 101)]).toEqual([true, false]);
    s.drop('gate:1');
    expect(s.hides('gate:1', 90)).toBe(false);
  });
});

describe('قرار الوثيقة بعد مغادرة نموذجه', () => {
  const NOTE = 'أعد صياغة الأثر بقيمة حالية ومستهدفة';
  const leave = async (reply) => {
    const on = { onLost: vi.fn(), onTrack: vi.fn(), onDone: vi.fn() };
    sessionStorage.setItem(draftKey('expert', 'a'), packDraft({ decision: 'return', note: NOTE }));
    await show(<DecisionForm role="expert" pid="a" rubric={[]} confirm={async () => true} undoMs={10_000} submit={async () => reply} {...on} />);
    await act(async () => { q('[data-testid="decision-send"]').click(); });
    expect(on.onTrack).toHaveBeenLastCalledWith('wait', { left: false });
    await show(<p>صفحة أخرى</p>);
    await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
    return on;
  };
  it('لم يُحفظ: يُبلَّغ (onLost) وتبقى مسودته', async () => {
    const on = await leave({ success: false, message: 'تعذّر الحفظ' });
    expect(on.onLost).toHaveBeenCalledWith({ success: false, message: 'تعذّر الحفظ' });
    expect(on.onTrack).toHaveBeenLastCalledWith('failed', { left: true });
    expect(sessionStorage.getItem(draftKey('expert', 'a'))).toContain(NOTE);
    expect(XP_SUP_AR.lost('سارة', XP_QUEUE_AR.retry)).toContain('سارة');
  });
  it('حُفظ: لا رسالة، ويُبلَّغ الطابور وتُمسح المسودة', async () => {
    const on = await leave({ success: true });
    expect(on.onLost).not.toHaveBeenCalled();
    expect(on.onDone).not.toHaveBeenCalled();
    expect(on.onTrack).toHaveBeenLastCalledWith('saved', { left: true });
    expect(sessionStorage.getItem(draftKey('expert', 'a'))).toBeNull();
  });
});
