// @vitest-environment jsdom
// قرار الإدارة على درجة وثيقة (screens/GradeDecision.jsx، تصور 2026-12-29): يتصدر القسم حين ينتظر، ومن أعطى الدرجة لا يحسم
// التظلّم، والقرار واحد حين يجتمع التظلّم والرأي الثاني، والزر الذهبي للقرار وحده
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capPath, capTurn } from './screens/CapHead.jsx';
import { stateOf } from './screens/CapStage.jsx';
import { CAP_FLAGS, turnOf, turnSummary } from '../../supabase/functions/leaders-api/capstone-views.js';
import { pendingKindAr } from '../../supabase/functions/leaders-api/labels.js';

const calls = [], asked = [];
let answer = () => ({ success: true, capstone: { status: 'approved' } });
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async (a, b) => { calls.push([a, b]); return answer(a, b); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: async (m) => { asked.push(m); return true; } }) }));
const { HomeQueue } = await import('./screens/HomeStage.jsx');
const { PassPanel, SecondOpinionPanel } = await import('./screens/GradeDecision.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { sessionStorage.clear(); host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; asked.length = 0; answer = () => ({ success: true, capstone: { status: 'approved' } }); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const q = (id) => host.querySelector(`[data-testid="${id}"]`);
const type = (el, v) => act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
const click = (el) => act(async () => { el.click(); });

const RUBRIC = [{ key: 'a', title: 'القيمة', anchors: ['و1', 'و2', 'و3', 'و4'] }, { key: 'b', title: 'الخطة', anchors: ['خ1', 'خ2', 'خ3', 'خ4'] }];
const wait = (o = {}) => ({ kind: 'appeal', at: '2026-12-20T00:00:00Z', waited_days: 9, waiting: { over: true, limit: 3 }, ...o });
const same = (state, part = 'grade') => ({ state, part });
const D = (o = {}) => ({ participant_id: 'p1', rubric: RUBRIC, capstone: { status: 'accepted', score: 55, scores: { a: 2, b: 3 } }, grade_wait: wait(),
  pass: { score_line: 'درجة الوثيقة: 55 من 100', threshold: 60, below: true, resubmit: {}, appeal: { status: 'open', reason: 'لم تُحتسب مؤشرات الفصل الثالث' } }, ...o });
const show = (el) => act(async () => { root.render(el); });

describe('التظلّم', () => {
  it('السبب والدرجة والعتبة أولًا، والقرار بتعليل، والذهبي حين يصير ممكنًا', async () => {
    const ready = [], saved = [];
    await show(<PassPanel d={D()} canWrite now onReady={(r) => ready.push(r)} onSaved={(r) => saved.push(r)} />);
    expect(q('pass-panel').dataset.grade).toBe('now');
    expect(host.textContent).toContain('لم تُحتسب مؤشرات الفصل الثالث');
    expect(host.textContent).toContain('والعتبة 60، وهي دونها');
    expect(q('grade-waited').className).toContain('stg-late');
    expect(q('appeal-decide-go').disabled).toBe(true);
    expect(ready.at(-1)).toEqual({ label: 'احسم التظلّم', send: false });
    await type(q('appeal-note'), 'راجعنا الأدلة والدرجة تعكسها');
    expect(q('appeal-decide-go').className).toBe('stg-go');
    expect(ready.at(-1).send).toBe(true);
    await click(q('appeal-decide-go'));
    expect(calls).toEqual([['admin.capstone-appeal', { participant_id: 'p1', decision: 'uphold', note: 'راجعنا الأدلة والدرجة تعكسها' }]]);
    expect(saved).toHaveLength(1);
  });
  it('إعادة التقييم تبدأ من الدرجات القائمة، ومن رأي الخبير الثاني إن وصل، وترسل ما اختير', async () => {
    await show(<PassPanel d={D({ second: { request: { status: 'submitted' }, opinion: { scores: { a: 1 } } } })} canWrite now onSaved={() => {}} />);
    await click([...host.querySelectorAll('[role="radio"]')].find((b) => b.textContent === 'أعد التقييم'));
    expect(host.textContent).toContain('بدأت الدرجات من رأي الخبير الثاني');
    await click(host.querySelector('[aria-label^="الخطة: "][role="radio"]:last-child'));
    await type(q('appeal-note'), 'أُعيد تقييم بُعد الخطة بأدلته');
    await click(q('appeal-decide-go'));
    expect(calls[0][1]).toMatchObject({ decision: 'rescore', scores: { a: 1, b: 4 } });
  });
  it('رأي طلب حُسم قبل التظلّم لا يغلب الدرجة القائمة، ورأي وصل واللوحة مفتوحة يدخل ولا يمحو ما اختير', async () => {
    const again = () => click([...host.querySelectorAll('[role="radio"]')].find((b) => b.textContent === 'أعد التقييم'));
    const on = (title) => host.querySelector(`[aria-label^="${title}: "][aria-checked="true"]`)?.getAttribute('aria-label');
    await show(<PassPanel d={D({ second: { request: { status: 'decided' }, opinion: { scores: { a: 1 } } } })} canWrite now onSaved={() => {}} />);
    await again();
    expect(host.textContent).not.toContain('بدأت الدرجات');
    const was = on('القيمة');
    await click(host.querySelector('[aria-label^="الخطة: "][role="radio"]:last-child'));
    const mine = on('الخطة');
    await show(<PassPanel d={D({ second: { request: { status: 'submitted' }, opinion: { scores: { a: 1, b: 1 } } } })} canWrite now onSaved={() => {}} />);
    expect(on('القيمة')).not.toBe(was);
    expect(on('الخطة')).toBe(mine);
  });
  it('الأسهم تنقل بين الخيارين ولا تصل إلى التنقل بين المبادرات', async () => {
    await show(<PassPanel d={D()} canWrite now onSaved={() => {}} />);
    const [keep, again] = host.querySelectorAll('.dz-seg [role="radio"]');
    keep.focus();
    const e = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    await act(async () => { keep.dispatchEvent(e); });
    expect([e.defaultPrevented, again.getAttribute('aria-checked'), document.activeElement === again]).toEqual([true, 'true', true]);
  });
  it('يحمل القرار الدرجة التي قُرئت، وما كُتب يبقى بعد مغادرة الصفحة ويُمسح بعد الحفظ، وإن تغيّرت الدرجة بعده قيل ذلك', async () => {
    const leave = () => { act(() => root.unmount()); root = createRoot(host); };
    const type = (v) => act(async () => { const el = q('appeal-note'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); });
    await show(<PassPanel d={D({ grade_seen: 'g1' })} canWrite now onSaved={() => {}} />);
    await type('راجعنا الأدلة والدرجة تعكسها');
    leave();
    await show(<PassPanel d={D({ grade_seen: 'g2' })} canWrite now onSaved={() => {}} />);
    expect(q('appeal-note').value).toBe('راجعنا الأدلة والدرجة تعكسها');
    expect(host.textContent).toContain('لنسخة سابقة');
    answer = () => ({ success: false, code: 'stale_seen', message: 'وصلت نسخة أحدث' });
    const stale = vi.fn();
    await show(<PassPanel d={D({ grade_seen: 'g2' })} canWrite now onSaved={() => {}} onStale={stale} />);
    await click(q('appeal-decide-go'));
    expect(calls.at(-1)[1]).toMatchObject({ seen: 'g2' });
    expect([stale.mock.calls.length, q('appeal-note').value]).toEqual([1, 'راجعنا الأدلة والدرجة تعكسها']);
    answer = () => ({ success: true, capstone: { status: 'approved' } });
    await click(q('appeal-decide-go'));
    leave();
    await show(<PassPanel d={D({ grade_seen: 'g2' })} canWrite now onSaved={() => {}} />);
    expect(q('appeal-note').value).toBe('');
  });
  it('من أعطى الدرجة: لا نموذج ولا زر، ويُقال له من يحسم', async () => {
    const ready = [];
    await show(<PassPanel d={D({ grade_same: same('blocked') })} canWrite now onReady={(r) => ready.push(r)} onSaved={() => {}} />);
    expect(q('appeal-same').textContent).toContain('يحسم التظلّم مدير غيرك');
    expect(q('appeal-decide')).toBeNull();
    expect(ready.at(-1)).toEqual({ label: null, send: false });
  });
  it('لا مدير غيره: يُسأل ثم يُعاد الطلب نفسه بتأكيده', async () => {
    answer = (a, b) => (b.confirm_same ? { success: true } : { success: false, code: 'same_person_confirm', message: 'أنت من أعطى هذه الدرجة' });
    const saved = [];
    await show(<PassPanel d={D({ grade_same: same('alone') })} canWrite now onSaved={(r) => saved.push(r)} />);
    expect(q('appeal-alone')).not.toBeNull();
    await type(q('appeal-note'), 'راجعت الأدلة مرة ثانية');
    await click(q('appeal-decide-go'));
    expect(asked).toEqual(['أنت من أعطى هذه الدرجة']);
    expect(calls.map((c) => c[1].confirm_same)).toEqual([undefined, true]);
    expect(saved).toHaveLength(1);
  });
  it('ما حُسم يبقى سطرًا، والعرض وحده لا يقرر', async () => {
    await show(<PassPanel d={D({ grade_wait: null, pass: { score_line: 'x', resubmit: {}, appeal: { status: 'rescored', previous_score: 55 } } })} canWrite onSaved={() => {}} />);
    expect(host.textContent).toContain('أُعيد التقييم، وكانت 55');
    expect(q('appeal-decide')).toBeNull();
    await show(<PassPanel d={D()} canWrite={false} now onSaved={() => {}} />);
    expect(q('appeal-decide').disabled).toBe(true);
  });
});

describe('الرأي الثاني', () => {
  const second = { eligible: true, pending: true, triggers: [], can_decide: true, compare: [], experts: [] };
  it('مع تظلّم مفتوح لا يُعرض قرار ثانٍ: قرار التظلّم يحسمه', async () => {
    await show(<SecondOpinionPanel d={D({ second: { ...second, appeal_open: true } })} canWrite onSaved={() => {}} />);
    expect(q('second-decide')).toBeNull();
    expect(q('second-by-appeal')).not.toBeNull();
  });
  it('الإسناد يعيد قراءة الصفحة، وإعادة ضغط «عدّل» لا تمحو ما اختير', async () => {
    const read = [];
    answer = () => ({ success: true, second: { ...second, request: { status: 'open', expert: { name: 'منى' } } } });
    await show(<SecondOpinionPanel d={D({ grade_wait: wait({ kind: 'second' }), second: { ...second, can_request: true, experts: [{ id: 'e1', name: 'منى' }] } })} canWrite now onReload={async () => { read.push(1); return { success: false }; }} onSaved={() => {}} />);
    await act(async () => { const s = q('second-expert'); s.value = 'e1'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await click(q('second-assign').querySelector('button'));
    expect(read).toEqual([1]);
    expect(q('second-request').textContent).toContain('منى');
    await show(<SecondOpinionPanel key="b" d={D({ grade_wait: wait({ kind: 'second' }), second: { ...second, request: { status: 'submitted' }, opinion: { scores: { a: 1, b: 1 } } } })} canWrite now onSaved={() => {}} />);
    const adjust = host.querySelectorAll('.dz-seg [role="radio"]')[1];
    await click(adjust);
    await click(host.querySelector('[aria-label^="الخطة: "][role="radio"]:last-child'));
    await click(adjust);
    expect(host.querySelector('[aria-label^="الخطة: "][role="radio"]:last-child').getAttribute('aria-checked')).toBe('true');
  });
  it('اللوحة الباقية بين جولتين تبدأ من درجات الجولة القائمة، لا من سابقتها', async () => {
    const page = (scores) => D({ capstone: { status: 'accepted', score: 62, scores }, grade_wait: wait({ kind: 'second' }), second });
    await show(<SecondOpinionPanel d={page({ a: 1, b: 1 })} canWrite now onSaved={() => {}} />);
    await show(<SecondOpinionPanel d={page({ a: 3, b: 2 })} canWrite now onSaved={() => {}} />);
    await click(host.querySelectorAll('.dz-seg [role="radio"]')[1]);
    await click(host.querySelector('[aria-label^="الخطة: "][role="radio"]:last-child'));
    await type(q('second-note'), 'عُدّل بُعد الخطة بأدلته');
    await click(q('second-decide-go'));
    expect(calls[0][1]).toMatchObject({ decision: 'adjust', scores: { a: 3, b: 4 } });
  });
  it('من أعطى الدرجة أو كتب الرأي: لا نموذج ولا زر، ويُقال له من يحسم، ولو كان الرأي ما زال عند خبيره', async () => {
    const ready = [];
    await show(<SecondOpinionPanel d={D({ grade_wait: wait({ kind: 'second' }), grade_same: same('blocked', 'opinion'), second })} canWrite now onReady={(r) => ready.push(r)} onSaved={() => {}} />);
    expect(q('second-same').textContent).toBe('أنت من كتب الرأي الثاني، فيحسمه مدير غيرك.');
    expect(q('second-decide')).toBeNull();
    expect(ready.at(-1)).toEqual({ label: null, send: false });
    await show(<SecondOpinionPanel d={D({ grade_wait: null, grade_same: same('blocked'), second })} canWrite onSaved={() => {}} />);
    expect(q('second-same').textContent).toBe('أنت من أعطى هذه الدرجة، فيحسم الرأي الثاني مدير غيرك.');
  });
  it('لا مدير غيره: يُسأل ثم يُعاد الطلب نفسه بتأكيده', async () => {
    answer = (a, b) => (b.confirm_same ? { success: true } : { success: false, code: 'same_person_confirm', message: 'أنت من أعطى هذه الدرجة' });
    const saved = [];
    await show(<SecondOpinionPanel d={D({ grade_wait: wait({ kind: 'second' }), grade_same: same('alone'), second })} canWrite now onSaved={(r) => saved.push(r)} />);
    expect(q('second-alone')).not.toBeNull();
    await type(q('second-note'), 'الدرجة تعكس الوثيقة');
    await click(q('second-decide-go'));
    expect(asked.at(-1)).toBe('أنت من أعطى هذه الدرجة');
    expect(calls.map((c) => c[1].confirm_same)).toEqual([undefined, true]);
    expect(saved).toHaveLength(1);
  });
  it('وحده: يتصدر القسم ويقرر بسبب مكتوب', async () => {
    const ready = [];
    await show(<SecondOpinionPanel d={D({ grade_wait: wait({ kind: 'second' }), second })} canWrite now onReady={(r) => ready.push(r)} onSaved={() => {}} />);
    expect(ready.at(-1)).toEqual({ label: 'احسم الرأي الثاني', send: false });
    await type(q('second-note'), 'الدرجة تعكس الوثيقة');
    await click(q('second-decide-go'));
    expect(calls[0]).toEqual(['admin.capstone-second-decide', { participant_id: 'p1', decision: 'keep', note: 'الدرجة تعكس الوثيقة' }]);
  });
});

describe('المشهد والقائمة', () => {
  it('المشهد يقول إنها عندك ولو كانت مقيَّمة أو معتمدة', () => {
    const at = new Date(Date.now() - 4 * 864e5).toISOString();
    for (const stage of ['accepted', 'approved']) expect(capTurn({ decision_state: { stage, waiting_on: 'participant', since: at }, grade_wait: { kind: 'appeal', at } })).toMatchObject({ hot: true, text: 'التظلّم من درجتها ينتظر قرارك منذ أربعة أيام' });
    expect(capTurn({ grade_wait: { kind: 'appeal', at }, grade_same: same('blocked') }).text).toBe('التظلّم من درجتها ينتظر شخصًا آخر من الإدارة منذ أربعة أيام');
    expect(capPath({ path: [{ key: 'accepted', label: 'المراجعة', state: 'current' }], grade_wait: { kind: 'appeal', at }, grade_same: same('blocked') })[0].note).toBe('عند شخص آخر من الإدارة');
    expect(capTurn({ grade_wait: { kind: 'second', at } }).text).toBe('رأيها الثاني ينتظر قرارك منذ أربعة أيام');
  });
  it('الصف: العلامة بلفظها، ولا يُذكر المراجع لأن القرار ليس قراره', () => {
    const t = (o) => stateOf({ status: 'approved', initiative_stage: 'approved', turn: 'mine', reviewer: { state: 'assigned', name: 'خبير' }, ...o }).notes.map((n) => n.t);
    expect(t({ grade_wait: 'appeal' })).toEqual(['تظلّم مفتوح']);
    expect(t({ grade_wait: 'second' })).toEqual([pendingKindAr('capstone_second')]);
  });
  it('الدور والفلتر والملخص من حقل واحد', () => {
    expect(turnOf({ stage: 'approved', status: 'approved', grade: 'appeal' })).toBe('mine');
    expect(turnOf({ stage: 'approved', status: 'approved', grade: null })).not.toBe('mine');
    const f = CAP_FLAGS.find((x) => x.key === 'appeal');
    expect([f.test({ grade_wait: 'appeal' }), f.test({ grade_wait: 'second' }), f.test({})]).toEqual([true, false, false]);
    expect(turnSummary([{ turn: 'mine', waited_days: 9, waiting: { over: true }, participant_id: 'p1', initiative_stage: 'approved' }])).toMatchObject({ late: 1, oldest: { id: 'p1', days: 9 } });
  });
});

describe('الرئيسية', () => {
  const item = (id, kind = 'capstone_appeal') => ({ id, kind, title: `قائد ${id}`, sub: '', at: '2026-12-20T00:00:00Z', days: 9, to: { tab: 'capstones', id, query: 'at=grade' } });
  const box = (items) => ({ success: true, items, counts: Object.fromEntries([...new Set(items.map((i) => i.kind))].map((k) => [k, items.filter((i) => i.kind === k).length])), total: items.length });
  const href = () => host.querySelector('.home-row').getAttribute('href');
  it('تظلّم واحد أو أكثر: القرار في شاشة المراجعة والوثيقة بجواره', async () => {
    await show(<HomeQueue d={box([item('p1')])} canWrite onPerson={() => {}} />);
    expect(href()).toBe('#/leaders/review?kind=capstone_appeal');
    await show(<HomeQueue d={box([item('p1'), item('p2')])} canWrite onPerson={() => {}} />);
    expect(href()).toContain('kind=capstone_appeal');
  });
});
