// @vitest-environment jsdom
// إثبات المستوى عند المستشار: بنده في «صندوقك»، وصفحة القراءة، وما يُقال قبل القراءة في ملفه وعرضه
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./api.js', async (orig) => ({ ...(await orig()), xpCall: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action] ?? { success: true }); }) }));
const { default: ProofInbox } = await import('./ProofInbox.jsx');
const { default: LevelProofs } = await import('./screens/LevelProofs.jsx');
const { parseXpRoute, xpProofPath } = await import('./xp-route.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
let host, root;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); calls.length = 0; reply = {}; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
const click = async (el) => { await act(async () => el.click()); await flush(); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));

const RUBRIC = { beginner: 'وصف الأول', intermediate: 'وصف الثاني', advanced: 'وصف الثالث' };
const row = (extra = {}) => ({ id: 'd1', dimension: 'milestone', status: 'submitted', ask: 'السؤال هنا', variant: 'own', answer: 'إجابته', rubric: RUBRIC, ...extra });
const view = (d) => ({ success: true, participant: { id: 'p1', full_name: 'سارة' }, initiative_title: null, talk_ask: 'اسأله عن قرار', dims: [d] });

describe('بند «إثبات المستوى» في صندوق المستشار', () => {
  it('لا يظهر بلا أحد، ويظهر بالاسم وما ينتظره كل إطار ويفتح صفحته', async () => {
    reply['xp.proofs'] = { success: true, items: [] };
    await mount(<ProofInbox onOpen={() => {}} />);
    expect(host.textContent).toBe('');
    reply['xp.proofs'] = { success: true, items: [{ participant: { id: 'p1', full_name: 'سارة' }, waiting_since: new Date().toISOString(), dims: [{ id: 'd1', dimension: 'milestone', work: 'read' }, { id: 'd2', dimension: 'impact', work: 'talk' }] }] };
    const onOpen = vi.fn(), onCount = vi.fn();
    await act(async () => root.unmount()); root = createRoot(host);
    await mount(<ProofInbox onOpen={onOpen} onCount={onCount} />);
    expect(host.textContent).toMatch(/سارة.*: قراءة · .*: حديث/);
    expect(onCount).toHaveBeenLastCalledWith(1);
    await click(btn('افتح'));
    expect(onOpen).toHaveBeenCalledWith('p1');
  });
  it('من الطلب المجمّع: يُعرض بلا طلب ثانٍ، وما أُرجئ يطلب نفسه', async () => {
    const given = { success: true, items: [{ participant: { id: 'p1', full_name: 'سارة' }, waiting_since: null, dims: [{ id: 'd1', dimension: 'milestone', work: 'read' }] }] };
    await mount(<ProofInbox initial={given} onOpen={() => {}} />);
    expect(host.textContent).toContain('سارة');
    expect(calls).toHaveLength(0);
    reply['xp.proofs'] = { success: true, items: [] };
    await act(async () => root.unmount()); root = createRoot(host);
    await mount(<ProofInbox initial={undefined} onOpen={() => {}} />);
    expect(calls).toHaveLength(1);
  });
  it('خارج أعداد الرأس كما في البريد اليومي، ويُعرض مع الكل', () => {
    const portal = read('./screens/ExpertPortal.jsx');
    expect(portal).toMatch(/<div hidden=\{!!inboxK \|\| !!cohort\}><Guard title=\{ITEM_KIND_AR\.level_proof\.name\}><ProofInbox /);
    expect(read('./xp-inbox.js')).not.toContain('proof');
  });
});

describe('صفحة القراءة /x/l/<مشارك>', () => {
  it('المسار', () => {
    expect(xpProofPath('p1')).toBe('/x/l/p1');
    expect(parseXpRoute('/x/l/p1', '')).toMatchObject({ file: null, decide: null, card: null, proof: 'p1' });
    expect(parseXpRoute('/x/p/p1', '').proof).toBeUndefined();
  });
  it('السؤال والإجابة والسلم بلا إقرار إداري، والنتيجة بعد الحفظ وحده', async () => {
    reply['xp.proof'] = view(row());
    reply['xp.proof-read'] = view(row({ status: 'confirmed', read_level: 'intermediate', exam_level: 'intermediate', final_level: 'intermediate' }));
    await mount(<LevelProofs id="p1" onBack={() => {}} backLabel="رجوع" />);
    expect(calls[0]).toEqual(['xp.proof', { participant_id: 'p1' }]);
    expect(host.textContent).toContain('السؤال هنا'); expect(host.textContent).toContain('إجابته');
    expect(host.querySelector('.pfr-blind')).toBeNull();
    expect(host.querySelector('[data-testid=proof-facts]')).toBeNull();
    await click(host.querySelector('input[value=intermediate]'));
    await click(btn('احفظ القراءة'));
    expect(calls.at(-1)).toEqual(['xp.proof-read', { id: 'd1', level: 'intermediate', note: '' }]);
    expect(host.querySelector('[data-testid=proof-facts]').textContent).toContain('مستوى القياس');
    expect(host.querySelector('form')).toBeNull();
  });
  it('الحديث بسؤاله وسببه، والاعتراض تحسمه الإدارة فلا نموذج له هنا', async () => {
    reply['xp.proof'] = view(row({ status: 'talk', talk_reason: 'below', read_level: 'beginner', exam_level: 'advanced', provisional_level: 'intermediate' }));
    await mount(<LevelProofs id="p1" onBack={() => {}} backLabel="رجوع" />);
    expect(host.querySelector('[data-testid=proof-talk]')).toBeTruthy();
    expect(host.textContent).toContain('اسأله عن قرار');
    reply['xp.proof'] = view(row({ status: 'confirmed', final_level: 'beginner', objection: 'اعتراضي', objected_at: '2026-12-22' }));
    await mount(<LevelProofs id="p2" onBack={() => {}} backLabel="رجوع" />);
    expect(host.querySelector('form')).toBeNull();
    expect(host.textContent).toContain('تحسم الإدارة اعتراضه');
  });
  // السؤال نفسه في اللوحة (mayLeave) لكل طريق خروج، لا للرجوع وحده: e2e/leaders-expert-proof.spec.js
  it('اختيار لم يُحفظ يصل إلى اللوحة فتسأل، وبلا اختيار لا يصل، ويزول بمغادرة الصفحة', async () => {
    reply['xp.proof'] = view(row());
    const onBack = vi.fn(), onDirty = vi.fn();
    await mount(<LevelProofs id="p1" onBack={onBack} backLabel="رجوع" onDirty={onDirty} />);
    expect(onDirty).toHaveBeenLastCalledWith(false); expect(onDirty).not.toHaveBeenCalledWith(true);
    await click(host.querySelector('input[value=beginner]'));
    expect(onDirty).toHaveBeenLastCalledWith(true);
    await click(btn('رجوع'));
    expect(onBack).toHaveBeenCalledTimes(1);
    await mount(<p />);
    expect(onDirty).toHaveBeenLastCalledWith(false);
    // وكل طرق الخروج في اللوحة تمر بالسؤال: الرسائل والمكتبة والكتاب والخروج والرجوع، وزر الجهاز
    const portal = read('./screens/ExpertPortal.jsx');
    for (const way of ['openMsgs()', 'openLib()', 'openBook()', 'closePage()']) expect(portal, way).toContain(`if (await mayLeave()) ${way};`);
    expect(portal).toContain('if (holdBack()) return;');
    expect(portal).toContain('onDirty={onReading}');
  });
});

describe('صفحة القراءة على الهاتف: إطار واحد في كل مرة', () => {
  const screen = { phone: true, on: new Set() };
  const turn = (phone) => act(async () => { screen.phone = phone; screen.on.forEach((f) => f()); });
  beforeEach(() => { screen.phone = true; screen.on.clear(); globalThis.requestAnimationFrame = (f) => f();
    window.matchMedia = (q) => ({ get matches() { return q.includes('620') && screen.phone; }, addEventListener: (_, f) => screen.on.add(f), removeEventListener: (_, f) => screen.on.delete(f) }); });
  afterEach(() => { delete window.matchMedia; });
  const three = (a = {}, b = {}, c = {}) => ({ ...view(row(a)), dims: [row(a), row({ id: 'd2', dimension: 'impact', ...b }), row({ id: 'd3', dimension: 'leadership', ...c })] });
  const tabs = () => [...host.querySelectorAll('[role=tab]')];
  const on = () => host.querySelector('[role=tab][aria-selected=true]').id;
  const page = (p = {}) => mount(<LevelProofs id="p1" onBack={() => {}} backLabel="رجوع" {...p} />);
  const next = () => host.querySelector('[data-testid=proof-next]');

  it('يفتح أول ما ينتظر قراءته بحال كل إطار تحت اسمه، والأطر كلها مركّبة', async () => {
    reply['xp.proof'] = three({ status: 'saved', read_level: 'beginner' });
    await page();
    expect(tabs().map((t) => t.textContent)).toEqual(['المشروعات قُرئت', 'الأثر ينتظر قراءتك', 'القيادة ينتظر قراءتك']);
    expect(on()).toBe('lpx-tab-impact');
    expect(host.querySelector('[role=tabpanel]').dataset.now).toBe('impact');
    expect(host.querySelectorAll('.pfr-card')).toHaveLength(3);
    // نموذج القراءة أمامه، فلا زر ذهبي ثانٍ ينافسه
    expect(next()).toBeNull();
  });
  it('الحفظ ثم زر يفتح التالي، ثم لا شيء ينتظره', async () => {
    reply['xp.proof'] = three({}, { status: 'open', answer: null });
    await page();
    reply['xp.proof-read'] = three({ status: 'saved', read_level: 'intermediate' }, { status: 'open', answer: null });
    await click(host.querySelector('[data-testid=proof-card-milestone] input[value=intermediate]'));
    await click(host.querySelector('[data-testid=proof-card-milestone] [type=submit]'));
    expect(on()).toBe('lpx-tab-milestone');
    expect(next().textContent).toBe('افتح تمكين القائد');
    await click(next());
    await act(async () => { await new Promise((ok) => setTimeout(ok, 5)); });
    expect(on()).toBe('lpx-tab-leadership');
    expect(document.activeElement.id).toBe('lpx-tab-leadership');
    reply['xp.proof-read'] = three({ status: 'confirmed', final_level: 'intermediate' }, { status: 'open', answer: null }, { status: 'confirmed', final_level: 'beginner' });
    await click(host.querySelector('[data-testid=proof-card-leadership] input[value=beginner]'));
    await click(host.querySelector('[data-testid=proof-card-leadership] [type=submit]'));
    expect(next()).toBeNull();
    expect(host.querySelector('[data-testid=proof-none]')).toBeTruthy();
  });
  it('اعتراض تحسمه الإدارة لا يُعرض فعلًا على الخبير', async () => {
    reply['xp.proof'] = three({ status: 'confirmed', final_level: 'beginner' }, { status: 'confirmed', final_level: 'beginner', objection: 'اعتراضي', objected_at: '2026-12-22' }, { status: 'confirmed', final_level: 'beginner' });
    await page();
    expect(next()).toBeNull();
    expect(host.querySelector('[data-testid=proof-none]')).toBeTruthy();
  });
  it('ما يُكتب فيه والأطر كلها ظاهرة هو الذي يبقى أمامه حين يعود الهاتف قائمًا', async () => {
    reply['xp.proof'] = three();
    screen.phone = false;
    await page();
    const field = host.querySelector('[data-testid=proof-card-leadership] textarea');
    await act(async () => field.focus());
    await turn(true);
    expect(on()).toBe('lpx-tab-leadership'); expect(document.activeElement).toBe(field);
  });
  it('مسودة إطار تبقى مع الانتقال وتدوير الجهاز، والخروج يسأل عنها ولو كان إطارها مخفيًا', async () => {
    reply['xp.proof'] = three();
    const onDirty = vi.fn();
    await page({ onDirty });
    await click(host.querySelector('[data-testid=proof-card-milestone] input[value=advanced]'));
    await click(tabs()[2]);
    const kept = () => host.querySelector('[data-testid=proof-card-milestone] input[value=advanced]').checked;
    expect(kept()).toBe(true);
    await turn(false);
    expect(tabs()).toHaveLength(0); expect(host.querySelector('.page').className).toBe('page wide stack xpf'); expect(kept()).toBe(true);
    await turn(true);
    expect(on()).toBe('lpx-tab-leadership'); expect(kept()).toBe(true);
    expect(calls.filter(([a]) => a === 'xp.proof')).toHaveLength(1);
    expect(onDirty).toHaveBeenLastCalledWith(true);
  });
});

describe('قبل القراءة لا يُقال «بلا قياس» بل «يظهر بعد قراءة دليله»', () => {
  it('ملفه وصفه وعرض الإسناد', () => {
    expect(read('./screens/ExpertFile.jsx')).toMatch(/d\.level_hidden \? <p[^>]*>مستواه \{LEVEL_HIDDEN_AR\}/);
    expect(read('./screens/ExpertOffer.jsx')).toContain('o.level_ar || LEVEL_HIDDEN_AR');
    expect(read('./screens/ExpertPortal.jsx').match(/x\.level_hidden \? `مستواه \$\{LEVEL_HIDDEN_AR\}`/g)).toHaveLength(2);
  });
});
