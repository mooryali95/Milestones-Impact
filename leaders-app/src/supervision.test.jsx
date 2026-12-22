// @vitest-environment jsdom
// «الإشراف» في بوابة الخبير: عدد الرأس من البنود المعروضة، وما راجعه المشرف نفسه «عندك»، وقرار لم يُحفظ بعد مغادرة الصفحة يُقال، والمستقل بلا قرار
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { overviewOf, slimPeople } from '../../supabase/functions/leaders-api/supervisor-view.js';
import { XP_COUNTS_AR, XP_SUP_AR as T } from '../../supabase/functions/leaders-api/labels.js';

const reply = {};
vi.mock('./api.js', async (orig) => ({ ...(await orig()), xpCall: (action, body) => Promise.resolve(reply[action]?.(body) || { success: true }) }));
const { default: SupervisorOverview } = await import('./screens/SupervisorOverview.jsx');
const { holderText } = await import('./screens/SupervisorDecision.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ago = (d) => new Date(Date.now() - d * 864e5 - 6e4).toISOString();
// p1 بلا محكّم (المشرف يغطيه)، وp2 من دفعة المشرف نفسه مستشارها، وp3 عند مراجع آخر
const PEOPLE = [{ id: 'p1', name: 'سالم', judge_id: 'fb', judge: 'المشرف العام', judge_fallback: true }, { id: 'p2', name: 'نورة', judge_id: 'fb', judge: 'د. سارة' }, { id: 'p3', name: 'هند', judge_id: 'j1', judge: 'د. منى' }];
const ITEMS = [{ kind: 'model_gate', id: 'g2', participant_id: 'p2', at: ago(1) }, { kind: 'model_gate', id: 'g3', participant_id: 'p3', at: ago(1) }, { kind: 'guidance', id: 'q1', participant_id: 'p3', at: ago(1) }];
const view = () => ({ success: true, supervisor: true, me: 'fb', ...overviewOf({ items: ITEMS, people: PEOPLE }), people: slimPeople(PEOPLE) });

let root, host;
const at = (id) => document.querySelector(`[data-testid="${id}"]`);
const row = (key) => document.querySelector(`[data-xs-row="${key}"]`);
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const props = (o) => ({ onOpen() {}, onClose() {}, onMine() {}, onDecision() {}, onFile() {}, onLost: vi.fn(), ...o });
const show = async (p) => { await act(async () => { root.render(<SupervisorOverview {...p} />); }); await settle(); };
beforeEach(() => {
  globalThis.CSS ||= { escape: (s) => s };
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  reply['xp.overview'] = view;
  reply['xp.overview-item'] = (b) => ({ success: true, mine: false, history: [], item: view().items.find((x) => x.id === b.id), content: { type: 'submission', submission: { id: b.id, answers: {}, fields: [] } } });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); for (const k of Object.keys(reply)) delete reply[k]; });

describe('الإشراف', () => {
  it('«للعلم» في الرأس بعدد بنوده المعروضة، لا بمن بلا محكّم', async () => {
    expect(view().fyi).toBe(2);
    await show(props());
    expect(at('xs-total').textContent).toContain(XP_COUNTS_AR.fyi(1));
    expect(at('xs-total').textContent).not.toContain(XP_COUNTS_AR.fyi(2));
    expect(at('xs-g-fyi').querySelectorAll('[data-testid="xs-row"]')).toHaveLength(1);
  });
  it('ما راجعه المشرف نفسه «عندك الآن»، وما عند غيره باسمه، والاستشارة لخبيرها', async () => {
    await show(props());
    expect(row('model_gate:g2').textContent).toContain(T.holder.supervisor);
    expect(row('model_gate:g3').textContent).toContain(T.holder.reviewer('د. منى'));
    const own = { owner: 'reviewer', judge_id: 'fb', judge: 'د. سارة' };
    expect(holderText({ ...own, kind: 'consultation' }, 'fb')).toBe(T.holder.reviewer(''));
    expect(holderText({ ...own, kind: 'model_gate', owner: 'admin' }, 'fb')).toBe(T.holder.admin);
    expect(holderText({ kind: 'model_gate', owner: 'reviewer', judge: 'أ' }, undefined)).toBe(T.holder.reviewer('أ'));
  });
  const decideThenLeave = async (result) => {
    reply['xp.overview-act'] = vi.fn(() => result);
    const p = props({ openKey: 'model_gate:g3' });
    await show(p);
    await act(async () => at('xs-return').click());
    const note = at('xs-note');
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(note, 'حدّد المؤشر'); note.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => at('xs-confirm').click());
    expect(reply['xp.overview-act']).not.toHaveBeenCalled();
    await act(async () => root.render(null));
    await settle();
    expect(reply['xp.overview-act']).toHaveBeenCalledTimes(1);
    return p.onLost;
  };
  it('قرار أُرسل بمغادرة الصفحة ورفضه الخادم: يُقال باسم المشارك وسببه', async () => {
    const lost = await decideThenLeave({ success: false, code: 'decided', message: T.decided });
    expect(lost).toHaveBeenCalledTimes(1);
    expect(lost.mock.calls[0][0]).toBe(T.lost('هند', T.decided));
  });
  it('وما حُفظ لا يُقال عنه شيء', async () => { expect(await decideThenLeave({ success: true })).not.toHaveBeenCalled(); });
  it('المحكّم المستقل: سطر بالسبب بلا زر قرار ولا تاريخ ولا قيمة فارغة للختامي', async () => {
    reply['xp.overview-item'] = () => ({ success: true, mine: false, blind: true, history: [], item: { ...view().items.find((x) => x.id === 'g3'), actions: [] }, content: { type: 'final', blind: true } });
    await show(props({ openKey: 'model_gate:g3' }));
    expect(at('xs-bar').textContent).toBe(T.independent);
    expect(at('xs-bar').querySelectorAll('button')).toHaveLength(0);
    expect(at('xs-history')).toBeNull();
    expect(at('xs-panel').textContent).not.toContain(T.noValue);
  });
});
