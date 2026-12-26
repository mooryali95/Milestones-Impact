// «عند غيرك» في صندوق «ينتظرني» (سلّم الملكية): ظاهر بصاحبه ومدته وموعد وصوله، يُفتح كبنود الصندوق، ولا يدخل عددًا
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: async () => ({ success: true, submitted: [] }) }));
let reply;
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: vi.fn(), confirm: vi.fn() }) }));
vi.mock('./pending.js', async (orig) => ({ ...(await orig()), useInbox: () => [reply, () => {}] }));
const { default: Inbox } = await import('./screens/Inbox.jsx');
const { badgesOf } = await import('./pending.js');
const { todayNumbers } = await import('./today.js');
const { ladderInbox } = await import('../../supabase/functions/leaders-api/inbox-ladder.js');
const { INBOX_LADDER_AR: T, QUEUE_KIND_AR } = await import('../../supabase/functions/leaders-api/labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const mount = async () => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(<Inbox canWrite />)); return host; };
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.location.hash = ''; });
const ago = (d) => new Date(Date.now() - d * 864e5 - 36e5).toISOString();
const row = (id, d, x = {}) => ({ id, participant_id: `p-${id}`, person: `p-${id}`, title: `قائد ${id}`, at: ago(d), ...x });
const who = new Map(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((k) => [`p-${k}`, { reviewer_id: 'e1', reviewer: 'خالد العتيبي', supervisor: true }]));
const box = (src) => ({ success: true, skipped: [], ...ladderInbox(src, who) });
const away = () => host.querySelector('[data-testid="inbox-away"]');

describe('«عند غيرك»', () => {
  it('الصاحب والمدة وموعد الوصول، والأعداد في كل مكان مما عند الإدارة وحده', async () => {
    reply = box({ model_gate: [row('a', 1), row('b', 5), row('c', 8)] });
    const el = await mount();
    expect(el.querySelector('#inbox-h').textContent).toBe('قرار واحد ينتظرك');
    expect(el.querySelector('.wt-list').textContent).toContain(T.why.late);
    const li = [...away().querySelectorAll('li')].map((x) => x.textContent);
    expect(li).toHaveLength(2);
    expect(li[0]).toContain('عند المشرف العام، تجاوز مهلته، يصل الإدارة بعد يومين');
    expect(li[1]).toContain('عند خالد العتيبي، يصل الإدارة بعد 6 أيام');
    expect(away().querySelector('.is-late, .stg-late')).toBe(null);
    expect([badgesOf(reply).total, badgesOf(reply).late, todayNumbers(reply, null).waiting.n, todayNumbers(reply, null).late]).toEqual([1, 1, 1, 1]);
  });
  it('نوع بلغ حد قراءته يُقال باسمه، وبلا حد لا سطر', async () => {
    reply = { ...box({ model_gate: [row('a', 1)] }), capped: ['model', 'model_gate'] };
    const el = await mount();
    expect(el.querySelector('[data-testid="inbox-capped"]').textContent).toBe(T.capped([QUEUE_KIND_AR.model, QUEUE_KIND_AR.model_gate]));
    act(() => root.unmount()); el.remove();
    reply = box({ model_gate: [row('a', 1)] });
    expect((await mount()).querySelector('[data-testid="inbox-capped"]')).toBe(null);
  });
  it('لا شيء عند الإدارة: القسم باقٍ، والبند يُفتح إلى وجهته نفسها', async () => {
    reply = box({ capstone: [row('a', 1)] });
    const el = await mount();
    expect(el.textContent).toContain('لا شيء ينتظرك');
    await act(async () => away().querySelector('li button').click());
    expect(window.location.hash).toBe('#/leaders/participants/p-a');
  });
  it('«اعرض الكل» يعرض الباقي ويضيّق بالنوع، وخادم أقدم بلا elsewhere: لا قسم', async () => {
    reply = box({ model_gate: ['a', 'b', 'c', 'd', 'e'].map((k) => row(k, 1)), model: [row('f', 9), row('g', 9)] });
    const el = await mount();
    expect(away().querySelectorAll('li')).toHaveLength(5);
    await act(async () => [...away().querySelectorAll('button')].find((b) => b.textContent === T.showAll(7)).click());
    expect(away().querySelectorAll('li')).toHaveLength(7);
    const pick = away().querySelector('select');
    expect(pick.getAttribute('aria-label')).toBe(T.kinds);
    expect([...pick.options].map((o) => o.textContent)).toContain(`${QUEUE_KIND_AR.model} (2)`);
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(pick, 'model'); pick.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(away().querySelectorAll('li')).toHaveLength(2);
    expect(away().textContent).toContain(T.reaches(null));
    act(() => root.unmount()); el.remove();
    reply = { success: true, items: [], counts: {}, total: 0 };
    await mount();
    expect(away()).toBe(null);
  });
});
