// @vitest-environment jsdom
// التقييم بشكل الأسطر (DecisionStage) عرض لنموذج القرار الواحد: يبدأ بالتقييم، ولا يحفظ مسودة لم يكتبها أحد، والإعادة لا تضيع الدرجات
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import DecisionStage from './DecisionStage.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const rubric = ['أ', 'ب'].map((t, i) => ({ key: `k${i}`, title: `البُعد ${t}`, anchors: ['واحد', 'اثنان', 'ثلاثة', 'أربعة'] }));
let root, host, sent;
const q = (t) => host.querySelector(`[data-testid="${t}"]`);
const all = (t) => [...host.querySelectorAll(`[data-testid="${t}"]`)];
const click = (el) => act(async () => { el.click(); });
const mount = () => act(async () => root.render(<DecisionForm role="admin" view={(x) => <DecisionStage {...x} />} pid="p1" rubric={rubric}
  submit={async (b) => { sent.push(b); return { success: true }; }} confirm={async () => true} onDone={() => {}} />));
beforeEach(async () => { sessionStorage.clear(); sent = []; host = document.createElement('div'); document.body.append(host); root = createRoot(host); await mount(); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); });

describe('DecisionStage', () => {
  it('يبدأ بالتقييم، والاعتماد مقفل يقول ما بقي، ولا مسودة من مجرد الفتح', async () => {
    expect(all('rubric-levels').length).toBe(2);
    expect(q('decision-send').disabled).toBe(true);
    expect(q('decision-why').textContent).toBe('قيّم بُعدين لتعتمد');
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(sessionStorage.length).toBe(0);
  });
  it('الدرجة المختارة وحدها مؤشَّرة، وتبقى بعد فتح الإعادة والرجوع منها', async () => {
    await click(all('rubric-levels')[0].querySelectorAll('[role="radio"]')[2]);
    const on = () => [...all('rubric-levels')[0].querySelectorAll('[aria-checked="true"]')].map((x) => x.getAttribute('aria-label'));
    expect(on()).toEqual(['3. متقن: ثلاثة']);
    expect(q('decision-why').textContent).toBe('قيّم بُعدًا واحدًا لتعتمد');
    await click(q('decision-return'));
    expect(q('review-note')).toBeTruthy();
    await click(q('decision-accept'));
    expect(on()).toEqual(['3. متقن: ثلاثة']);
    await click(all('rubric-levels')[1].querySelectorAll('[role="radio"]')[1]);
    expect(q('decision-send').disabled).toBe(false);
    await click(q('decision-send'));
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ decision: 'accept', scores: { k0: 3, k1: 2 } });
  });
});
