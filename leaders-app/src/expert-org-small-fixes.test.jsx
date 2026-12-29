// عيوب صغيرة في شاشات الخبير والجهة: صيغ العدد، وترتيب المراحل، والاتصال المنقطع، وما كُتب في طلب الانضمام، ونتيجة الحفظ بجانب المفتاح
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

let reply = {};
vi.mock('./api.js', async (orig) => ({ ...(await orig()), call: async (a, b) => (typeof reply[a] === 'function' ? reply[a](b) : reply[a] || { success: true }) }));
const { default: ExpertOffer } = await import('./screens/ExpertOffer.jsx');
const { default: Outcome } = await import('./screens/Outcome.jsx');
const { default: ExpertApply } = await import('./screens/ExpertApply.jsx');
const { default: MessageCenter } = await import('./screens/MessageCenter.jsx');
const { OrgAsks } = await import('./screens/OrgBoard.jsx');
const { queueItemsFor } = await import('../../supabase/functions/leaders-api/peer.js');
const { COORD_COHORTS_AR } = await import('../../supabase/functions/leaders-api/labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = () => {};
let host, root;
const show = async (el) => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); await act(async () => { root.render(el); }); await act(async () => {}); };
const press = async (el) => { await act(async () => { el.click(); }); await act(async () => {}); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));
const type = (el, v) => act(async () => { Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
const closing = () => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove(); root = null; reply = {}; history.replaceState(null, '', '/'); });

const offer = (h) => ({ success: true, offer: { expert: 'سارة', role_ar: 'موجّه', participant: 'نورة', status: 'offered', expires_at: new Date(Date.now() + h * 36e5).toISOString() } });

describe('العرض وتأكيد الأثر', () => {
  it.each([[1, 'ساعة واحدة'], [2, 'ساعتان'], [3, '3 ساعات'], [12, '12 ساعة']])('المهلة %i بصيغتها', async (h, text) => {
    reply['offer.get'] = offer(h);
    await show(<ExpertOffer />);
    expect([...host.querySelectorAll('dd')].at(-1).textContent).toBe(text);
  });
  it.each([['offer.get', ExpertOffer, 'العرض غير متاح'], ['outcome.get', Outcome, 'الرابط غير متاح']])('%s: انقطاع الشبكة يُعاد من مكانه ولا يُقال إن الرابط انتهى', async (action, Screen, dead) => {
    let n = 0;
    reply[action] = () => { n += 1; return n === 1 ? { success: false, code: 'network', message: 'لا اتصال' } : { success: false, message: 'انتهى' }; };
    await show(<Screen />);
    expect(host.textContent).not.toContain(dead);
    await press(btn('حاول مرة أخرى'));
    expect(n).toBe(2);
    expect(host.textContent).toContain(dead);
  });
});

describe('طلب الانضمام', () => {
  it('ما كُتب يبقى إن عاد إلى المسارين، ويحذّر المتصفح قبل إغلاق الصفحة، ولا يحذّر بعد الإرسال', async () => {
    history.replaceState(null, '', '/expert');
    await show(<ExpertApply />);
    await press(btn('خبير رحلة'));
    expect(closing()).toBe(false);
    await type(host.querySelector('input[autocomplete="name"]'), 'ليلى');
    await press(btn('المساران'));
    expect(closing()).toBe(true);
    await press(btn('خبير محتوى'));
    expect(host.querySelector('input[autocomplete="name"]').value).toBe('');
    await press(btn('المساران'));
    await press(btn('خبير رحلة'));
    expect(host.querySelector('input[autocomplete="name"]').value).toBe('ليلى');
    reply['expert.apply'] = { success: true };
    await act(async () => { host.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(host.textContent).toContain('وصل طلبك');
    expect(closing()).toBe(false);
  });
});

describe('رسائل الخبير', () => {
  it('نتيجة حفظ المفتاح في صفه وحده', async () => {
    const list = { success: true, items: [], unread: 0, muted: [], categories: [{ key: 'a', label: 'أ', hint: '' }, { key: 'b', label: 'ب', hint: '' }] };
    const call = async (a, b) => (a === 'list' ? list : { success: true, muted: b.muted });
    await show(<MessageCenter call={call} actions={{ list: 'list', read: 'read', prefs: 'prefs', done: 'done' }} focus="" />);
    await press(host.querySelector('#pref-b'));
    const rows = [...host.querySelectorAll('#prefs li')].map((li) => li.querySelector('[role="status"]').textContent);
    expect(rows[0]).toBe('');
    expect(rows[1]).not.toBe('');
  });
});

describe('صيغ العدد والتكرار', () => {
  const texts = (src) => queueItemsFor(src).map((x) => x.text);
  it('بنود الخبير بصيغتها', () => {
    const subs = (n) => Array.from({ length: n }, () => ({ status: 'submitted', gate: false }));
    expect(texts({ submissions: subs(1) })).toEqual(['تسليم واحد بانتظار تقييمك']);
    expect(texts({ submissions: subs(2) })).toEqual(['تسليمان بانتظار تقييمك']);
    expect(texts({ milestones: [{ done: true }] })).toEqual(['مَعلم منجز بلا تقييم بالمعيار']);
    expect(texts({ peerAnswers: Array(3).fill({ status: 'pending' }) })).toEqual(['3 إجابات من زملائه بانتظار تأكيدك']);
    expect(texts({ sessions: Array(11).fill({ to_rate: true }) })).toEqual(['11 جلسة بانتظار تقديرك']);
  });
  it('التذكير يخاطب بصيغة من يصلهم', () => {
    expect([1, 2, 3].map(COORD_COHORTS_AR.remindHint)).toEqual(['يصله بريد باسم جهتك فيه خطوته التالية.', 'يصلهما بريد باسم جهتك فيه خطوتهما التالية.', 'يصلهم بريد باسم جهتك فيه خطوتهم التالية.']);
  });
  it('موعد اليوم الحي مرة واحدة، ويبقى حين لا يذكره الطلب', async () => {
    const a = { cohort_id: 'c', cohort: 'الخريف', state: 'now', title: 'البناء', ask: '', from: '2026-12-20', to: '2027-01-10', day: '2026-12-29' };
    await show(<OrgAsks asks={[{ ...a, need: 'فرّغ مشاركيك يوم الثلاثاء، 29 ديسمبر لليوم الحي.' }]} />);
    expect(host.textContent.match(/29 ديسمبر/g)).toHaveLength(1);
    await act(async () => root.render(<OrgAsks asks={[{ ...a, need: 'أتح لهم وقتًا.' }]} />));
    expect(host.textContent.match(/29 ديسمبر/g)).toHaveLength(1);
  });
});
