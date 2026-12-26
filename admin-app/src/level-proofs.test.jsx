// @vitest-environment jsdom
// «إثبات المستوى» في لوحة الإدارة: القائمة بتبويباتها، والقراءة بعد إقرار عدم الاطلاع، والحديث والاعتراض، ومفتاح البداية،
// وأن من مستواه مبدئي لا يُعتمد من بطاقة المستوى ولا من القائمة
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {}, asked = [], agree = true;
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: (m) => { asked.push(m); return Promise.resolve(agree); }, prompt: () => Promise.resolve('') }),
  useUnsavedGuard: (dirty, onClose) => () => { asked.push(dirty); if (!dirty) onClose(); } }));

const { default: LevelProofs, inTab, OPENING_AR } = await import('./screens/LevelProofs.jsx');
const { default: LevelCard } = await import('./screens/LevelCard.jsx');
const { changesPending } = await import('./leaders.js');
const { isProvisional, statusAr } = await import('./people-line.js');
const { inboxOf } = await import('../../supabase/functions/leaders-api/inbox.js');
const { NAV_GROUPS, TAB_LABEL } = await import('./leaders-tabs.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
const click = async (el) => { await act(async () => el.click()); await flush(); };
const type = async (el, v) => { await act(async () => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }); };
const src = (p) => readFileSync(resolve(__dirname, p), 'utf8');

const person = (id, name, dims, extra = {}) => ({ participant: { id, full_name: name }, submitted_at: '2026-12-20T08:00:00Z', waiting_since: '2026-12-20T08:00:00Z', organization_name: 'جهة أ', dims: dims.map(([dimension, work]) => ({ id: `${id}-${dimension}`, dimension, work })), ...extra });
const ITEMS = [person('p1', 'سارة', [['impact', 'talk'], ['milestone', 'read']]), person('p2', 'خالد', [['milestone', 'objection']]), person('p3', 'منى', [['milestone', 'waiting_answer']], { organization_name: null })];
const RUBRIC = { beginner: 'وصف الأول', intermediate: 'وصف الثاني', advanced: 'وصف الثالث' };
const dim = (dimension, extra = {}) => ({ id: `d-${dimension}`, dimension, status: 'submitted', ask: 'ما الذي غيّرته في مبادرتك؟', variant: 'own', answer: 'إجابة طويلة عن مبادرته', rubric: RUBRIC, ...extra });
const view = (dims) => ({ success: true, participant: { id: 'p1', full_name: 'سارة' }, initiative_title: 'مبادرة الشحن', talk_ask: 'احكِ لي عن قرار اتخذته', dims });

beforeEach(() => {
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  calls.length = 0; asked = []; agree = true; window.location.hash = '#/leaders/proofs';
  reply = { 'admin.proofs': { success: true, mode: 'approval', items: ITEMS }, 'admin.level-opening': { success: true, mode: 'approval', ready: true } };
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
const $ = (s) => host.querySelector(s);
const $$ = (s) => [...host.querySelectorAll(s)];
const btn = (t) => $$('button').find((b) => b.textContent.includes(t));

describe('قائمة «إثبات المستوى»', () => {
  it('خمسة تبويبات بأعدادها، وصفوف كل تبويب بما ينتظره، والصف يفتح صاحبه', async () => {
    const onOpen = vi.fn();
    await mount(<LevelProofs canWrite onOpen={onOpen} onPerson={() => {}} />);
    expect($$('[role=tab]').map((t) => t.textContent.trim())).toEqual(['ينتظر قراءة 1', 'ينتظر حديثًا 1', 'اعتراضات 1', 'ينتظر رده على العرض', 'لم يجب بعد 1']);
    expect($$('.lp-open b').map((b) => b.textContent)).toEqual(['سارة']);
    await click($$('[role=tab]')[4]);
    expect($$('.lp-open b').map((b) => b.textContent)).toEqual(['منى']);
    expect($('.lp-open').textContent).toContain('بلا جهة');
    expect(window.location.hash).toContain('view=waiting_answer');
    await click($('.lp-open'));
    expect(onOpen).toHaveBeenCalledWith('p3');
    expect(inTab(ITEMS, 'talk').map((x) => x.participant.id)).toEqual(['p1']);
  });
  it('تُفتح على أول تبويب فيه عمل، والخطأ يُقال بزر إعادة', async () => {
    reply['admin.proofs'] = { success: true, mode: 'approval', items: [ITEMS[1]] };
    await mount(<LevelProofs canWrite onOpen={() => {}} onPerson={() => {}} />);
    expect($('[role=tab][aria-selected=true]').textContent).toContain('اعتراضات');
    reply['admin.proofs'] = { success: false, message: 'تعذّر الاتصال' };
    await act(async () => root.unmount()); root = createRoot(host);
    await mount(<LevelProofs canWrite onOpen={() => {}} onPerson={() => {}} />);
    expect(host.textContent).toContain('تعذّر الاتصال');
  });
});

describe('القراءة والحديث والاعتراض', () => {
  const open = (props = {}) => mount(<LevelProofs canWrite personId="p1" onOpen={() => {}} onPerson={() => {}} {...props} />);
  it('لا تُحفظ قراءة قبل إقرار «لم أطّلع على نتيجة قياسه»، ثم تظهر النتيجة بعد الحفظ', async () => {
    reply['admin.proof'] = view([dim('milestone')]);
    reply['admin.proof-read'] = view([dim('milestone', { status: 'talk', talk_reason: 'below', read_level: 'beginner', exam_level: 'advanced', provisional_level: 'intermediate' })]);
    await open();
    expect(calls.find(([a]) => a === 'admin.proof')[1]).toEqual({ participant_id: 'p1' });
    expect($('[data-testid=proof-facts]')).toBeNull();
    expect($$('.pfr-level span span').map((x) => x.textContent)).toEqual(['وصف الأول', 'وصف الثاني', 'وصف الثالث']);
    await click($('[data-testid=proof-read] input[type=radio]'));
    await click(btn('احفظ القراءة'));
    expect(calls.some(([a]) => a === 'admin.proof-read')).toBe(false);
    expect($('[role=alert]').textContent).toContain('لم تطّلع');
    await click($('.pfr-blind input'));
    await click(btn('احفظ القراءة'));
    expect(calls.find(([a]) => a === 'admin.proof-read')[1]).toEqual({ id: 'd-milestone', level: 'beginner', note: '', blind: true });
    expect($('[data-testid=proof-facts]').textContent).toContain('احترافي');
    expect($('[data-testid=proof-talk]')).toBeTruthy();
    expect(host.textContent).toContain('احكِ لي عن قرار اتخذته');
  });
  it('الحديث: دون ما بدأ به يلزمه سبب مكتوب، والرد القديم يقترح التحديث', async () => {
    reply['admin.proof'] = view([dim('impact', { status: 'talk', talk_reason: 'below', read_level: 'beginner', exam_level: 'advanced', provisional_level: 'intermediate' })]);
    reply['admin.proof-talk'] = { success: false, code: 'stale', message: 'تغيّر حاله' };
    await open();
    await click($('[data-testid=proof-talk] input[value=beginner]'));
    await click(btn('احفظ نتيجة الحديث'));
    expect(calls.some(([a]) => a === 'admin.proof-talk')).toBe(false);
    await type($('[data-testid=proof-talk] textarea'), 'لم يذكر قرارًا بنفسه');
    await click(btn('احفظ نتيجة الحديث'));
    expect(calls.find(([a]) => a === 'admin.proof-talk')[1]).toEqual({ id: 'd-impact', level: 'beginner', note: 'لم يذكر قرارًا بنفسه' });
    expect($('[role=alert]').textContent).toContain('تغيّر حاله');
    expect(btn('حدّث')).toBeTruthy();
    expect($('[data-testid=proof-talk] textarea').value).toBe('لم يذكر قرارًا بنفسه');
  });
  it('من لم يجب: مسودته لا تُعرض، ويُبدأ حديث بعد تأكيد', async () => {
    reply['admin.proof'] = view([dim('milestone', { status: 'open', answer: 'مسودة لم تُرسل' })]);
    reply['admin.proof-start'] = view([dim('milestone', { status: 'talk', answer: '', talk_reason: 'no_proof' })]);
    await open();
    expect(host.textContent).not.toContain('مسودة لم تُرسل');
    await click($('[data-testid=proof-start]'));
    expect(calls.some(([a]) => a === 'admin.proof-start')).toBe(false);
    await click(btn('ابدأ الحديث'));
    expect(calls.find(([a]) => a === 'admin.proof-start')[1]).toEqual({ participant_id: 'p1', dimension: 'milestone' });
    expect($('[data-testid=proof-talk]')).toBeTruthy();
  });
  it('الاعتراض: نصه ظاهر، وحسمه بمستوى وسبب', async () => {
    reply['admin.proof'] = view([dim('milestone', { status: 'confirmed', final_level: 'beginner', read_level: 'beginner', exam_level: 'beginner', objection: 'قدت مبادرتين', objected_at: '2026-12-22T00:00:00Z', objection_at: null })]);
    reply['admin.proof-objection'] = { success: false, code: 'same_person', message: 'يحسمه غير من قرأ' };
    await open();
    expect(host.textContent).toContain('قدت مبادرتين');
    await click($('[data-testid=proof-objection] input[value=intermediate]'));
    await click(btn('احسم الاعتراض'));
    expect(calls.some(([a]) => a === 'admin.proof-objection')).toBe(false);
    await type($('[data-testid=proof-objection] textarea'), 'مبادرتاه موثقتان');
    await click(btn('احسم الاعتراض'));
    expect(calls.find(([a]) => a === 'admin.proof-objection')[1]).toEqual({ id: 'd-milestone', level: 'intermediate', note: 'مبادرتاه موثقتان' });
    expect($('[role=alert]').textContent).toContain('يحسمه غير من قرأ');
  });
  it('المغادرة بقراءة لم تُحفظ تمر بحارس التعديلات', async () => {
    reply['admin.proof'] = view([dim('milestone')]);
    const onOpen = vi.fn();
    await open({ onOpen });
    await click(btn('رجوع إلى القائمة'));
    expect(onOpen).toHaveBeenCalledWith(null);
    await click($('[data-testid=proof-read] input[type=radio]'));
    await click(btn('رجوع إلى القائمة')); await click(btn('ملف المشارك'));
    expect(asked).toEqual([false, true, true]);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
  it('من لا يكتب لا يُطلب له الإثبات', async () => {
    await open({ canWrite: false });
    expect(calls.some(([a]) => a === 'admin.proof')).toBe(false);
  });
  it('أفعالها تحدّث ما ينتظر الإدارة', () => {
    for (const a of ['admin.proof-read', 'admin.proof-talk', 'admin.proof-start', 'admin.proof-objection']) expect(changesPending(a)).toBe(true);
    expect(changesPending('admin.proof')).toBe(false);
  });
});

describe('«كيف تبدأ الرحلة»', () => {
  const radios = () => $$('[data-testid=opening-switch] input');
  it('التأكيد يقول من يمسه التغيير، والرفض لا يحفظ', async () => {
    await mount(<LevelProofs canWrite onOpen={() => {}} onPerson={() => {}} />);
    expect(radios().map((r) => r.checked)).toEqual([true, false]);
    agree = false; await click(radios()[1]);
    expect(asked[0]).toContain(OPENING_AR.who.provisional);
    expect(calls.some(([a]) => a === 'admin.level-opening-save')).toBe(false);
    agree = true; await click(radios()[1]);
    expect(calls.find(([a]) => a === 'admin.level-opening-save')[1]).toEqual({ mode: 'provisional' });
  });
  it('قبل جاهزية القاعدة لا يُختار المبدئي ويُقال السبب، ومن لا يكتب يقرأ وحده', async () => {
    reply['admin.level-opening'] = { success: true, mode: 'approval', ready: false };
    await mount(<LevelProofs canWrite={false} onOpen={() => {}} onPerson={() => {}} />);
    expect(radios()[1].disabled).toBe(true);
    expect($('.lp-mode').disabled).toBe(true);
    expect(host.textContent).toContain(OPENING_AR.notReady);
  });
});

describe('المبدئي في بطاقة المستوى والقائمة', () => {
  const prof = (provisional) => ({ approved: false, provisional, track: { key: 'M1I1L1', title: 'مسار' }, dimensions: ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, level: 'intermediate', approved: false })) });
  const latest = { submitted_at: '2026-12-20', assessment_results: [{ dimension: 'milestone', evaluation: { level: 'advanced', composite: 88, flags: [] } }] };
  const base = { latest, model: null, effort: { level: 'low', note: 'أسرع من المعتاد' }, canWrite: true, levels: { milestone: 'advanced' }, setLevels() {}, notes: {}, setNotes() {}, currentLevel: () => 'intermediate', blocker: null, onApprove() {}, onApproveNext() {}, onAnswers() {} };
  it('قبل القراءة: النتيجة والجهد والمسار مطوية، ولا اعتماد، ورابط الإثبات', async () => {
    await mount(<LevelCard {...base} prof={prof(true)} proof={{ hidden: true }} personId="p1" />);
    expect($('.lc-rows')).toBeNull(); expect($('.lc-effort')).toBeNull(); expect($('.lc-track')).toBeNull();
    expect(host.textContent).not.toContain('88');
    expect($('.lc-approve')).toBeNull();
    expect($('a').getAttribute('href')).toBe('#/leaders/proofs/p1');
    expect($('.lc-status').textContent).toBe('مستوى مبدئي');
    await click(btn('اعرض النتيجة'));
    expect($('.lc-rows')).toBeTruthy();
    expect($('.lc-approve')).toBeNull(); expect($('.lc-rows select')).toBeNull();
    expect($('.lc-rows .lc-level').textContent).toBe('متوسط');
  });
  it('بعد القراءة لا طي، وغير المبدئي كما كان', async () => {
    await mount(<LevelCard {...base} prof={prof(true)} personId="p1" />);
    expect($('[data-testid=lc-folded]')).toBeNull(); expect($('.lc-rows')).toBeTruthy();
    await mount(<LevelCard {...base} prof={prof(false)} personId="p1" />);
    expect($('.lc-approve')).toBeTruthy(); expect($('[data-testid=lc-provisional]')).toBeNull();
    expect(host.textContent).toContain('مبدئي، بانتظارك');
  });
  it('القائمة: يُعرف من مصدر تسكينه، وحالته «مستوى مبدئي» لا «معتمد»', () => {
    const pl = (source, approved_at = null) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, level: 'beginner', source, approved_at }));
    expect(isProvisional({ placements: pl('provisional') })).toBe(true);
    expect(isProvisional({ placements: pl('auto') })).toBe(false);
    expect(isProvisional({ placements: pl('provisional', '2026-12-01') })).toBe(false);
    expect(statusAr({ status: 'placed', placements: pl('provisional') })).toBe('مستوى مبدئي');
    expect(statusAr({ status: 'enrolled', placements: pl('provisional') })).not.toBe('مستوى مبدئي');
    expect(statusAr({ status: 'placed', placements: pl('admin', '2026-12-01') })).not.toBe('مستوى مبدئي');
    expect(src('./screens/Participants.jsx')).toMatch(/p\.status === 'pending_approval'\)\.map/);
    expect(src('../../supabase/functions/leaders-api/admin.ts')).toMatch(/is_test, merged_into, placements\(' \+ PLACEMENT_COLS/);
  });
  it('بند الصندوق يفتح إثبات صاحبه لا ملفه', () => {
    const it0 = inboxOf({ level_proof: [{ id: 'x', participant_id: 'p1', title: 'سارة', at: '2026-12-20T08:00:00Z' }] }).items[0];
    expect(it0.to).toEqual({ tab: 'proofs', id: 'p1' });
  });
  it('الشاشة في القائمة بعد «المستويات والتسكين»', () => {
    const keys = NAV_GROUPS.flatMap(([, k]) => k);
    expect(keys[keys.indexOf('levels') + 1]).toBe('proofs');
    expect(TAB_LABEL.proofs).toBe('إثبات المستوى');
  });
});
