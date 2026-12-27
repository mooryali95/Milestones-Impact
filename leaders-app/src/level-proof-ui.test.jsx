// @vitest-environment jsdom
// إثبات المستوى في شاشات المشارك (تصور 2026-12-24، المرحلة أ2): البوابات تقرأ opened، و«معتمد» من approved وحده، ولا نص انتظار
// لمن فُتحت رحلته بمستوى مبدئي. وشاشة الأسئلة: حفظ وإرسال وحالات واعتراض. الخادم مُحاكى، ونصوص الأسئلة من level-proof.js نفسه.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moments, program, TRACKS } from '../../e2e/support/sprint-scene.js';
import { PROOF_ASKS, PROOF_MIN, proofForMe } from '../../supabase/functions/leaders-api/level-proof.js';

const calls = [];
let reply = {};
vi.mock('./api.js', () => ({
  call: vi.fn((action, body, opts) => { calls.push([action, body, opts]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: false, code: 'test' }); }),
  bootPreload: { take: () => undefined }, lastRead: { get: () => null }, nextSeen: { get: () => null, set() {} },
  welcomeSeen: { get: () => null, set() {} }, uploadFile: vi.fn(), watchCall: () => () => {},
}));
const { answersOf, canAnswer, keepAnswers, opensProvisional, openedOf, proofCard, proofLeads, provesAr, provisionalOf, restoreAnswers } = await import('./level-state.js');
const { default: LevelProof } = await import('./screens/LevelProof.jsx');
const { default: Journey } = await import('./screens/Journey.jsx');
await import('./screens/SprintHome.jsx');   // قطعة السبرنتات الكسولة جاهزة قبل الرسم
const { default: Paywall } = await import('./screens/Paywall.jsx');
const { nextAction } = await import('./participant-next.js');
const { onboardingStep, OnboardingWelcome } = await import('./Onboarding.jsx');
const { labKey } = await import('./lab-key.js');
const { consultShown } = await import('./consult.js');
const { demoBarState } = await import('./DemoBar.jsx');
const { sprintMap } = await import('./sprint-view.js');
const { dimOf } = await import('./labels.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let root, host;
const flush = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const mount = async (el) => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); await act(async () => root.render(el)); await flush(); return host; };
const drop = () => { if (root) act(() => root.unmount()); host?.remove(); root = null; };
const btn = (text) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(text));
const click = async (el) => { await act(async () => el.click()); await flush(); };
const type = (el, value) => act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); });
beforeEach(() => { calls.length = 0; reply = {}; sessionStorage.clear(); localStorage.clear(); window.scrollTo = () => {}; Element.prototype.scrollIntoView = () => {}; });
afterEach(drop);

const PROV = { opened: true, provisional: true, approved: false, dimensions: [], track: { title: 'مسار التنفيذ' } };
const stage = (key, title_ar, status, items = [], extra = {}) => ({ key, title_ar, phase: 'admission', status, items, done: 0, total: 0, ...extra });
const JOURNEY = [
  stage('profile', 'الملف الشخصي', 'done', [{ id: 'i0', code: 'P-INFO', kind: 'auto', status: 'done' }]),
  stage('assessment', 'تحديد المستوى', 'done', [{ id: 'i1', code: 'A-DONE', kind: 'auto', status: 'done' }]),
];
const row = (dimension, status, extra = {}) => proofForMe({ dimension, status, variant: 'own', answer: null, ...extra });
const DIMS = ['milestone', 'impact', 'leadership'];
const ALL_OPEN = DIMS.map((d) => row(d, 'open'));
const long = (s = 'إجابة') => s.padEnd(PROOF_MIN + 5, 'ه');
const mine = (state, dims, due_at = null) => ({ success: true, ready: true, state, due_at, dims });
const meOf = (profile = PROV, extra = {}) => ({
  success: true, participant: { id: 'p1', full_name: 'سارة الأحمد', email: 's@x.sa', status: 'placed' }, profile, journey: JOURNEY, progress: 20, milestones: [], ...extra,
});
const NOW = Date.parse('2027-01-10T08:00:00Z');

describe('البوابة والتسمية', () => {
  it('opened يفتح، والرد الأقدم بلا opened يُقرأ من approved', () => {
    expect([PROV, { approved: true }, { approved: false }, { opened: false, approved: false }, null, undefined].map(openedOf)).toEqual([true, true, false, false, false, false]);
    expect([PROV, { opened: true, approved: true }, { approved: true }, { approved: false }].map(provisionalOf)).toEqual([true, false, false, false]);
  });
  it('كل بوابة خارج الشاشات تفتح للمبدئي: المختبر والاستشارة ومعالج البداية وشريط العرض', () => {
    const shut = meOf({ approved: false });
    expect(labKey(meOf())).not.toBe(labKey(shut));
    expect(consultShown(meOf(), { inJourney: true })).toBe(true);
    expect(consultShown(shut, { inJourney: true })).toBe(false);
    expect(onboardingStep(meOf(), { welcomeSeen: true, nextSeen: false })).toBeNull();
    expect(onboardingStep(shut, { welcomeSeen: true, nextSeen: false })?.key).toBe('next');
    expect(demoBarState(meOf()).allOpen).toBe(true);
  });
  it('السطر بجانب «مبدئي» باسم الوحدة كما سمّاها البرنامج، وبلا سبرنتات لا يذكر سبرنتًا', () => {
    expect(provesAr([{ sprint: { unit: 'سبرنت', n: 1 } }])).toBe('يثبت مستواك من عملك في نهاية السبرنت الأول');
    expect(provesAr([{ sprint: { unit: 'دورة', n: 1 } }])).toBe('يثبت مستواك من عملك في نهاية الدورة الأولى');
    expect(provesAr(JOURNEY)).toBe('يثبت مستواك من عملك في مبادرتك');
  });
  it('الخريطة لا تقول «اعتُمد مسارك» للمبدئي', () => {
    const j = [...JOURNEY, { ...stage('s1', 'الجدوى', 'active'), phase: 'qualification', sprint: { unit: 'سبرنت', n: 1, of: 3 } }];
    expect(sprintMap(j, { approved: true, provisional: true })[0].sub).toBe('يثبت مستواك من عملك في نهاية السبرنت الأول');
    expect(sprintMap(j, { approved: true })[0].sub).toBe('اعتُمد مسارك');
  });
  it('قبل الفتح: نص الترحيب يتبع مفتاح الخادم، وبلا مفتاح يبقى نص الاعتماد', async () => {
    const step = { index: 0, n: 1, total: 4, title: 'أهلًا بك', steps: [] };
    expect([opensProvisional({ profile: null }), opensProvisional({ level_opening: 'provisional' }), opensProvisional(meOf())]).toEqual([false, true, true]);
    await mount(<OnboardingWelcome me={meOf(null)} step={step} onStart={() => {}} />);
    expect(host.textContent).toContain('اعتماد مسارك');
    drop();
    await mount(<OnboardingWelcome me={meOf(null, { level_opening: 'provisional' })} step={step} onStart={() => {}} />);
    expect(host.textContent).not.toContain('اعتماد مسارك');
    expect(host.textContent).toContain('يثبت مستواك من عملك');
  });
});

describe('البطاقة وما يلي', () => {
  const j = [{ key: 's1', sprint: { unit: 'سبرنت' } }, { key: 's2', sprint: { unit: 'سبرنت' } }];
  const at = (key) => ({ stage: { key }, item: { title_ar: 'بند', status: 'pending' } });
  const open = { state: 'open', dims: ALL_OPEN, due_at: '2027-01-20T09:00:00Z' };
  it('تظهر للأسئلة المفتوحة والعرض والحديث وحدها', () => {
    expect(['none', 'later', 'sent', 'done', undefined].map((state) => proofCard({ state, dims: [] }, NOW))).toEqual([null, null, null, null, null]);
    expect(proofCard(null)).toBeNull();
    expect(proofCard(open, NOW).text).toBe('3 أسئلة عن مبادرتك أنت. أرسل إجابتك قبل 20 يناير، ورحلتك مستمرة.');
    expect(proofCard({ ...open, due_at: '2027-01-01T09:00:00Z' }, NOW).text).toContain('ما زال الإرسال متاحًا');
    expect(proofCard({ state: 'open', dims: [ALL_OPEN[0], row('impact', 'submitted')] }, NOW).text).toMatch(/^سؤال واحد عن/);
    expect(['offer', 'talk'].map((state) => proofCard({ state, dims: [] }).state)).toEqual(['offer', 'talk']);
  });
  it('تسبق خطوته بعد السبرنت الأول وفي المهلة، ولا تسبق عمله في السبرنت الأول ولا بعد فوات المهلة', () => {
    expect(proofLeads(open, at('s2'), j, NOW)).toBe(true);
    expect(proofLeads(open, null, j, NOW)).toBe(true);
    expect(proofLeads(open, at('s1'), j, NOW)).toBe(false);
    expect(proofLeads({ ...open, due_at: '2027-01-01T09:00:00Z' }, at('s2'), j, NOW)).toBe(false);
    expect(proofLeads({ state: 'offer', dims: [] }, at('s2'), j, NOW)).toBe(true);
    expect(proofLeads({ state: 'talk', dims: [] }, null, j, NOW)).toBe(false);
  });
  it('الشريط: زر واحد، ولا «بانتظار اعتماد مسارك» لمن فُتحت رحلته، ولا بطاقة لمن لم تُفتح', () => {
    const proof = proofCard(open, NOW);
    expect(nextAction({ next: at('s2'), approved: true, proof, proofFirst: true })).toEqual({ kind: 'proof', label: 'أجب عن الأسئلة' });
    expect(nextAction({ next: at('s2'), approved: true, proof })).toMatchObject({ kind: 'item' });
    expect(nextAction({ approved: true, proof })).toMatchObject({ kind: 'proof' });
    expect(nextAction({ approved: true })).toBeNull();
    expect(nextAction({ approved: false, proof, proofFirst: true })).toMatchObject({ kind: 'wait' });
  });
});

describe('رحلته بمستوى مبدئي', () => {
  const WAITING = /قيد المراجعة|بانتظار اعتماد|يعتمد مسارك|بعد اعتماد مسارك|ماذا يحدث الآن|ابدأ بالفصل الأول|معتمد/;
  it('مفتوحة بلا نص انتظار، وشارة «مبدئي» وسطرها، والبطاقة تفتح الأسئلة', async () => {
    const onProof = vi.fn();
    const props = { onUpdate() {}, onEditProfile() {}, onHandbook() {}, onImpact() {}, onCapstone() {}, onLab() {}, onLabItem() {}, onProof };
    await mount(<Journey me={meOf(PROV, { level_proof: mine('open', ALL_OPEN, '2999-01-01T00:00:00Z') })} {...props} />);
    expect(host.querySelector('h1').textContent).toContain('خطوتك الآن: أثبت مستواك من عملك');
    expect(host.textContent).not.toMatch(WAITING);
    expect(host.querySelector('.track-head .chip.warn').textContent).toBe('مبدئي');
    expect(host.querySelector('[data-testid="proves-line"]').textContent).toBe('يثبت مستواك من عملك في مبادرتك.');
    // زر الخطوة في الشريط وحده، والبطاقة تشرح
    // هو الخطوة نفسها: عنوان الصفحة ونصه تحته، فلا بطاقة تعيده
    expect(host.querySelector('[data-testid="home-line"]').textContent).toContain('ورحلتك مستمرة');
    expect(host.querySelector('[data-testid="proof-card"]')).toBeNull();
    await click(host.querySelector('[data-testid="next-bar"] button'));
    expect(onProof).toHaveBeenCalledTimes(1);
  });
  it('في رحلة السبرنتات: البطاقة فوق سؤالي السبرنت، وتؤجلهما حتى يرسل أسئلته، والحديث لا يؤجلهما', async () => {
    const sc = moments(TRACKS.four, program()).two;
    const first = sc.journey.find((s) => s.sprint);
    // سلّم سبرنته الأول، فيُسأل عنه عادةً (pulseTarget)
    const journey = sc.journey.map((s) => (s === first ? { ...s, status: 'done', items: s.items.map((i) => ({ ...i, status: 'done' })) } : s));
    reply['sprint.pulse'] = { success: true, ready: true, answers: {} };
    vi.useFakeTimers({ now: new Date(sc.now), toFake: ['Date'] });
    try {
      const show = async (level_proof) => { drop(); await mount(<Journey me={meOf(PROV, { journey, level_proof })} onUpdate={() => {}} onHandbook={() => {}} onCapstone={() => {}} onProof={() => {}} />); for (let i = 0; i < 40 && !host.querySelector('.spr-hero'); i += 1) await flush(); await flush(); };
      await show(mine('open', ALL_OPEN, '2999-01-01T00:00:00Z'));
      expect(host.querySelector('.spr-hero')).toBeTruthy();
      expect(host.querySelector('.j-main > [data-testid="proof-card"]')).toBeTruthy();
      expect(host.querySelector('[data-testid="sprint-pulse"]')).toBeNull();
      expect(host.querySelector('[data-node="admission"]').textContent).toContain('يثبت مستواك من عملك في نهاية السبرنت الأول');
      expect(host.textContent).not.toMatch(/اعتُمد مسارك|قيد المراجعة|يتحدد العدد بعد/);
      await show(mine('talk', DIMS.map((d) => row(d, 'talk', { talk_reason: 'below' }))));
      // لحظة الإتمام وحدها أولًا، والسؤالان بعد أن يغلقها (لا يُفتحان معًا)
      expect(host.querySelector('[data-testid="sprint-pulse"]')).toBeNull();
      await click(btn('عد إلى رحلتي'));
      for (let i = 0; i < 40 && !host.querySelector('[data-testid="sprint-pulse"]'); i += 1) await act(async () => { await Promise.resolve(); });
      const [card, pulse] = ['proof-card', 'sprint-pulse'].map((id) => host.querySelector(`[data-testid="${id}"]`));
      expect(card.compareDocumentPosition(pulse) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });
  it('بعد أن يثبت: «معتمد» بلا سطر ولا بطاقة، ويبقى رابط حالته واعتراضه', async () => {
    await mount(<Journey me={meOf({ ...PROV, provisional: false, approved: true }, { level_proof: mine('done', DIMS.map((d) => row(d, 'confirmed', { final_level: 'intermediate' }))) })} onUpdate={() => {}} onHandbook={() => {}} onProof={() => {}} />);
    expect(host.querySelector('.track-head .chip.ok').textContent).toBe('معتمد');
    expect(host.querySelector('[data-testid="proves-line"]')).toBeNull();
    expect(host.querySelector('[data-testid="proof-card"]')).toBeNull();
    expect(host.querySelector('[data-testid="proof-link"]')).toBeTruthy();
  });
  it('من ينتظر الاعتماد كما كان: نصوص الانتظار، ولا بطاقة إثبات', async () => {
    await mount(<Journey me={meOf({ approved: false, opened: false, provisional: false, dimensions: [] }, { level_proof: null })} onUpdate={() => {}} onHandbook={() => {}} onProof={() => {}} />);
    expect(host.textContent).toContain('ماذا يحدث الآن؟');
    expect(host.querySelector('[data-testid="proof-card"]')).toBeNull();
    expect(host.querySelector('[data-testid="proves-line"]')).toBeNull();
  });
  it('طلبت الإدارة إعادة قياسه: نص الخادم وزر يفتح القياس، والرحلة مفتوحة', async () => {
    const onRetake = vi.fn();
    await mount(<Journey me={meOf(PROV, { retake: { title: 'نحتاج منك إعادة قياس', text: 'رحلتك مفتوحة.' } })} onUpdate={() => {}} onHandbook={() => {}} onRetake={onRetake} />);
    expect(host.querySelector('[data-testid="retake-open"]').textContent).toContain('نحتاج منك إعادة قياس');
    await click(btn('أعد القياس'));
    expect(onRetake).toHaveBeenCalledTimes(1);
  });
  it('الدفع: «مبدئي» لا «معتمد»، ولمن اعتُمد نصه كما كان', async () => {
    await mount(<Paywall item="program" me={meOf()} onUpdate={() => {}} />);
    expect(host.textContent).toContain('ظهر مستواك المبدئي.');
    expect(host.textContent).toContain('مسارك المبدئي');
    expect(host.textContent).not.toMatch(/اعتُمد|المعتمد/);
    drop();
    await mount(<Paywall item="program" me={meOf({ approved: true, track: { title: 'مسار' } })} onUpdate={() => {}} />);
    expect(host.textContent).toContain('اعتُمد مسارك بعد مراجعة المستشار.');
    expect(host.textContent).toContain('مسارك المعتمد');
  });
});

describe('المسودة', () => {
  const saved = answersOf([row('milestone', 'open', { answer: 'أول' }), row('impact', 'submitted', { answer: 'لا' })]);
  it('للأسئلة المفتوحة وحدها، والعرض لا يغلق ما بقي مفتوحًا', () => {
    expect(saved).toEqual({ milestone: { variant: 'own', answer: 'أول' } });
    expect(canAnswer(mine('open', ALL_OPEN))).toBe(true);
    expect(canAnswer(mine('later', ALL_OPEN))).toBe(false);
    expect(canAnswer(mine('offer', [ALL_OPEN[0], row('impact', 'offer')], '2027-01-20T00:00:00Z'))).toBe(true);
    expect(canAnswer(mine('sent', [row('impact', 'submitted')]))).toBe(false);
  });
  it('تعود النسخة إن بقي المحفوظ كما كان، ولا تغلب ما كُتب بعدها', () => {
    const answers = { milestone: { variant: 'case', answer: 'أحدث' } };
    expect(restoreAnswers({ base: { milestone: { variant: 'own', answer: 'أول ' } }, answers }, saved)).toEqual(answers);
    expect(restoreAnswers({ base: { milestone: { variant: 'own', answer: 'أقدم' } }, answers }, saved)).toBeNull();
    expect(restoreAnswers(null, saved)).toBeNull();
    expect(keepAnswers({ impact: { variant: 'own', answer: 'زال سؤاله' } }, saved)).toBeNull();
  });
});

describe('شاشة الأسئلة', () => {
  const open = async (r, props = {}) => { reply = { 'proof.mine': r, 'proof.save': { success: true }, me: meOf(), ...reply }; return mount(<LevelProof me={meOf()} onUpdate={() => {}} onBack={() => {}} {...props} />); };
  const area = (d) => host.querySelector(`textarea[data-dimension="${d}"]`);
  const until = async (fn) => { for (let i = 0; i < 100; i += 1) { const x = fn(); if (x) return x; await act(async () => { await new Promise((r) => setTimeout(r, 10)); }); } throw new Error(`لم يتحقق: ${fn}`); };
  // زر الشاشة التالية لا يعمل أول لحظة (calm.jsx)، فالنقر بعد أن يُفتح
  const press = async (text) => click(await until(() => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(text) && !b.hasAttribute('data-held'))));
  /** يمر على الأسئلة بالترتيب ويكتب ما أُعطي لكل إطار، ثم يقف عند المراجعة */
  const walk = async (text) => { for (const d of DIMS) { if (text[d]) await type(area(d), text[d]); await press(d === DIMS.at(-1) ? 'راجع ما كتبته' : 'التالي'); } };
  const full = Object.fromEntries(DIMS.map((d) => [d, long(d)]));
  const golds = () => [...host.querySelectorAll('.btn.gold')].map((b) => b.textContent);
  it('سؤال في كل شاشة بحقل مسمّى، والتبديل يعرض الحالة الموحدة ويبقي ما كُتب', async () => {
    await open(mine('open', ALL_OPEN));
    for (const [i, d] of DIMS.entries()) {
      expect([...host.querySelectorAll('textarea')]).toEqual([area(d)]);
      expect(host.querySelector('[data-testid="step-at"]').textContent).toBe(`السؤال ${i + 1} من 3 · ${dimOf(d).title}`);
      expect(host.querySelector(`label[for="${area(d).id}"]`).textContent).toBe(PROOF_ASKS[d].own);
      expect(document.getElementById(area(d).getAttribute('aria-describedby')).textContent).toContain(`الحد الأدنى ${PROOF_MIN}`);
      if (i < 2) await press('التالي');
    }
    await press('السابق');
    await type(area('impact'), 'ما كتبته');
    const sw = host.querySelector('[data-testid="proof-ask-impact"] input[role="switch"]');
    expect(host.querySelector(`label[for="${sw.id}"]`).textContent).toBe('لم يمر بي هذا الموقف');
    await click(sw);
    expect(sw.checked).toBe(true);
    expect(host.querySelector(`label[for="${area('impact').id}"]`).textContent).toBe(PROOF_ASKS.impact.case);
    expect(area('impact').value).toBe('ما كتبته');
  });
  it('«التالي» لا يُمنع، والناقص تسمّيه المراجعة ويأخذ حقله التركيز عند الإرسال، ولا يُرسل شيء', async () => {
    await open(mine('open', ALL_OPEN));
    await walk({ milestone: long() });
    const short = [...host.querySelectorAll('section')].filter((x) => x.querySelector('.wr-warn')).map((x) => [x.querySelector('h3').textContent, x.querySelector('.wr-warn').textContent]);
    expect(short).toEqual(['impact', 'leadership'].map((d) => [dimOf(d).title, `أكمل إجابتك إلى ${PROOF_MIN} حرفًا على الأقل.`]));
    await press('أرسل إجاباتك');
    expect(calls.some(([a]) => a === 'proof.submit')).toBe(false);
    expect([...host.querySelectorAll('[aria-invalid="true"]')]).toEqual([area('impact')]);
    expect(document.activeElement).toBe(area('impact'));
    const said = area('impact').getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent);
    expect(said.at(-1)).toContain(`أكمل إجابتك إلى ${PROOF_MIN}`);
    // اكتمل فزالت علامته والحقل مكانه، والناقص الثاني معلّم في شاشته
    await type(area('impact'), long());
    expect(area('impact').hasAttribute('aria-invalid')).toBe(false);
    expect(document.activeElement).toBe(area('impact'));
    await press('التالي');
    expect(area('leadership').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(area('leadership'));
  });
  it('المراجعة: كل سؤال وما كُتب فيه، ومن يقرؤه، و«عدّل» يعود إلى سؤاله بنصه', async () => {
    await open(mine('open', ALL_OPEN, '2999-01-20T00:00:00Z'));
    expect(host.textContent).toContain('رحلتك مستمرة، ولا يوقفها شيء هنا.');
    expect(host.textContent).toContain('أرسل إجابتك قبل');
    await walk(full);
    for (const d of DIMS) expect(host.textContent).toContain(PROOF_ASKS[d].own);
    expect([...host.querySelectorAll('.wr-text')].map((x) => x.textContent)).toEqual(DIMS.map(long));
    expect(host.querySelector('.wr-warn')).toBeNull();
    expect(host.textContent).toContain('بعد الإرسال لا تُعدَّل الإجابات. يقرؤها من لم يطلع على نتيجة قياسك.');
    expect(golds()).toEqual(['أرسل إجاباتك']);
    await click(host.querySelector(`button[aria-label="عدّل: ${dimOf('impact').title}"]`));
    expect(area('impact').value).toBe(long('impact'));
    expect(document.activeElement.textContent).toBe(PROOF_ASKS.impact.own);
  });
  it('الإرسال يحمل إجاباته كلها، ثم حالة كل إطار، ويُقرأ الحساب من جديد', async () => {
    const onUpdate = vi.fn();
    await open(mine('open', ALL_OPEN), { onUpdate });
    await walk(full);
    reply['proof.submit'] = mine('sent', DIMS.map((d) => row(d, 'submitted', { answer: long(d) })));
    await press('أرسل إجاباتك');
    expect(calls.find(([a]) => a === 'proof.submit')[1].answers).toEqual(Object.fromEntries(DIMS.map((d) => [d, { variant: 'own', answer: long(d) }])));
    expect([...host.querySelectorAll('[data-status="submitted"] [data-state-word]')].map((c) => c.textContent)).toEqual(['قيد القراءة', 'قيد القراءة', 'قيد القراءة']);
    await until(() => host.querySelector('[role="status"]').textContent.includes('وصلت إجاباتك'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(document.activeElement.tagName).toBe('H1');
  });
  it('رفض الإرسال: ما كتبه باقٍ والرسالة ظاهرة', async () => {
    await open(mine('open', ALL_OPEN));
    await walk(full);
    reply['proof.submit'] = { success: false, code: 'network', message: 'لا اتصال' };
    await press('أرسل إجاباتك');
    expect(host.querySelector('.calm-note[role="alert"]').textContent).toContain('لا اتصال');
    expect([...host.querySelectorAll('.wr-text')].map((x) => x.textContent)).toEqual(DIMS.map(long));
    await click(host.querySelector(`button[aria-label="عدّل: ${dimOf('impact').title}"]`));
    expect(area('impact').value).toBe(long('impact'));
  });
  it('غادر قبل الحفظ: يُرسل ما كتبه، وإن لم يصل عاد من نسخته', async () => {
    reply['proof.save'] = { success: false, code: 'network' };
    await open(mine('open', ALL_OPEN));
    await press('التالي');
    await type(area('impact'), 'لم يصل بعد');
    drop();
    const [, body, opts] = calls.findLast(([a]) => a === 'proof.save');
    expect([body.answers.impact.answer, opts]).toEqual(['لم يصل بعد', { keepalive: true }]);
    await open(mine('open', ALL_OPEN));
    await press('التالي');
    expect(area('impact').value).toBe('لم يصل بعد');
  });
  it('يعود إلى أول سؤال لم يكتمل، ومن أكمل كلها إلى المراجعة', async () => {
    await open(mine('open', [row('milestone', 'open', { answer: long() }), row('impact', 'open'), row('leadership', 'open')]));
    expect(area('impact')).toBeTruthy();
    drop();
    reply = {};
    await open(mine('open', DIMS.map((d) => row(d, 'open', { answer: long(d) }))));
    expect(host.querySelector('textarea')).toBeNull();
    expect(btn('أرسل إجاباتك')).toBeTruthy();
  });
  it('لم تُفتح بعد: يعرف متى، ولا حقل', async () => {
    await open(mine('later', ALL_OPEN));
    expect(host.querySelector('textarea')).toBeNull();
    expect(host.textContent).toContain('تُفتح لك قرب نهاية');
  });
  it('العرض: قبول أو إبقاء، بلا مستوى قياسه', async () => {
    await open(mine('offer', [row('milestone', 'offer', { offer_level: 'intermediate', exam_level: 'beginner' })]));
    expect(host.textContent).toContain('متوسط');
    reply['proof.offer'] = mine('done', [row('milestone', 'confirmed', { final_level: 'intermediate' })]);
    await click(btn('اقبل المستوى الأعلى'));
    expect(calls.find(([a]) => a === 'proof.offer')[1]).toEqual({ dimension: 'milestone', accept: true });
    expect(host.querySelector('[data-status="confirmed"]').textContent).toContain('مستواك المثبت: متوسط');
  });
  it('الإبقاء، والحديث بسببه من الخادم', async () => {
    await open(mine('offer', [row('milestone', 'offer', { offer_level: 'intermediate' }), row('impact', 'talk', { talk_reason: 'sample' })]));
    expect(host.querySelector('[data-status="talk"]').textContent).toContain('حديث قصير مطلوب');
    expect(host.querySelector('[data-status="talk"]').textContent).toContain('اختيار عشوائي لواحد من كل عشرة');
    reply['proof.offer'] = mine('talk', [row('milestone', 'confirmed', { final_level: 'beginner' }), row('impact', 'talk', { talk_reason: 'sample' })]);
    await click(btn('أبقِ مستواي كما هو'));
    expect(calls.find(([a]) => a === 'proof.offer')[1].accept).toBe(false);
  });
  it('زر بارز واحد مع عروض عدة، وأسئلته المفتوحة سطر تحته لا زر ثانٍ', async () => {
    const offers = ['milestone', 'impact'].map((d) => row(d, 'offer', { offer_level: 'intermediate' }));
    await open(mine('offer', [...offers, row('leadership', 'open')], '2999-01-20T00:00:00Z'));
    expect([...host.querySelectorAll('button')].filter((b) => b.textContent === 'اقبل المستوى الأعلى')).toHaveLength(2);
    expect(golds()).toEqual(['اقبل المستوى الأعلى']);
    await click(btn('أجب عن الأسئلة'));
    expect(area('leadership')).toBeTruthy();
    expect(golds()).toEqual(['راجع ما كتبته']);
  });
  it('اعتراض واحد بسبب، ثم لا يُعرض زره', async () => {
    await open(mine('done', [row('milestone', 'confirmed', { final_level: 'beginner' })]));
    await click(btn('أعترض على هذا المستوى'));
    expect(btn('أرسل الاعتراض').disabled).toBe(true);
    const box = host.querySelector('textarea');
    expect(document.activeElement).toBe(box);
    await type(box, 'قصير');
    await until(() => !host.querySelector('[data-held]'));
    expect(btn('أرسل الاعتراض').disabled).toBe(true);
    await type(box, 'أدرت ثلاثة مشاريع كبيرة');
    reply['proof.object'] = mine('done', [row('milestone', 'confirmed', { final_level: 'beginner', objected_at: '2027-01-10T00:00:00Z' })]);
    await press('أرسل الاعتراض');
    expect(calls.find(([a]) => a === 'proof.object')[1]).toEqual({ dimension: 'milestone', text: 'أدرت ثلاثة مشاريع كبيرة' });
    expect(host.querySelector('[data-testid="proof-objecting"]')).toBeTruthy();
    expect(btn('أعترض')).toBeUndefined();
    await until(() => host.querySelector('[role="status"]').textContent.includes('وصل اعتراضك'));
    expect(document.activeElement.tagName).toBe('H1');
  });
  it('إلغاء الاعتراض: لا يُرسل شيء، والتركيز إلى زر إطاره، وما كُتب لا يبقى', async () => {
    await open(mine('done', ['milestone', 'impact'].map((d) => row(d, 'confirmed', { final_level: 'beginner' }))));
    const opener = () => host.querySelector('[data-testid="proof-state-impact"] [data-object]');
    await click(opener());
    await type(host.querySelector('textarea'), 'أدرت ثلاثة مشاريع كبيرة');
    await press('إلغاء');
    expect(host.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(opener());
    expect(calls.some(([a]) => a === 'proof.object')).toBe(false);
    await click(opener());
    expect(host.querySelector('textarea').value).toBe('');
  });
  it('اعترض وله أسئلة مفتوحة: يعود إلى الحالات ويُقال له إنه وصل', async () => {
    const at = (extra) => mine('open', [row('milestone', 'confirmed', { final_level: 'beginner', ...extra }), row('impact', 'open')], '2999-01-20T00:00:00Z');
    await open(at());
    await press('راجع ما كتبته');
    await press('حالة بقية الأطر');
    await press('أعترض على هذا المستوى');
    await type(host.querySelector('textarea'), 'أدرت ثلاثة مشاريع كبيرة');
    reply['proof.object'] = at({ objected_at: '2027-01-10T00:00:00Z' });
    await press('أرسل الاعتراض');
    await until(() => [...host.querySelectorAll('[role="status"]')].some((x) => x.textContent.includes('وصل اعتراضك')));
    expect(host.querySelector('[data-testid="proof-objecting"]')).toBeTruthy();
    expect(document.activeElement.tagName).toBe('H1');
  });
  it('قرر غيره قبله: الرسالة ثم الحال الجديد', async () => {
    await open(mine('offer', [row('milestone', 'offer', { offer_level: 'intermediate' })]));
    reply['proof.offer'] = { success: false, code: 'stale', message: 'تغيّرت الحالة قبل حفظك.' };
    reply['proof.mine'] = mine('done', [row('milestone', 'confirmed', { final_level: 'intermediate' })]);
    await click(btn('اقبل المستوى الأعلى'));
    expect(host.querySelector('[role="alert"]').textContent).toContain('تغيّرت الحالة');
    expect(host.querySelector('[data-status="confirmed"]')).toBeTruthy();
  });
  // رد الحفظ أثناء التنقل يكشف الحال الجديد، أو رد الإرسال إن لم يصل الحفظ قبله
  it.each([['عند الحفظ', false], ['عند الإرسال', true]])('أُرسلت من جهاز آخر وهو يكتب، %s: السبب ظاهر، ونصه الذي لم يُحفظ باقٍ لينسخه', async (_, onSend) => {
    await open(mine('open', [row('milestone', 'open')], '2999-01-01T00:00:00Z'));
    const text = 'نص كتبته ولم يُحفظ بعد '.repeat(12);
    const stale = { success: false, code: 'stale', message: 'تغيّرت الحالة قبل حفظك.' };
    await type(host.querySelector('textarea'), text);
    reply['proof.save'] = onSend ? { success: false, code: 'network' } : stale;
    reply['proof.submit'] = stale;
    reply['proof.mine'] = mine('sent', [row('milestone', 'submitted', { answer: 'ما أُرسل من هناك' })]);
    await press('راجع ما كتبته');
    if (onSend) {
      expect(host.querySelector('.calm-note[role="alert"]').textContent).toContain('ما كتبته باقٍ في هذه الصفحة');
      await press('أرسل إجاباتك');
    }
    expect(calls.some(([x]) => x === 'proof.submit')).toBe(onSend);
    expect(host.querySelector('[role="alert"]').textContent).toContain('تغيّرت الحالة');
    expect(host.querySelector('[data-testid="proof-lost"]').textContent).toContain(text.trim());
    expect(host.querySelector('textarea')).toBeNull();
  });
  it('لا شرطة ولا «معتمد» في نصوص الشاشة قبل القرار', async () => {
    await open(mine('open', ALL_OPEN, '2999-01-01T00:00:00Z'));
    for (const next of ['التالي', 'التالي', 'راجع ما كتبته', '']) {
      expect(host.textContent).not.toMatch(/[–—]| - |معتمد/);
      if (next) await press(next);
    }
  });
});
