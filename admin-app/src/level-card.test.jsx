// «المستوى في الأبعاد الثلاثة»: ما يُقرأ في السطر، ومتى يُفتح ويُعتمد، والإسناد أسطر بفعل واحد
// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const reply = {}, calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { calls.push([a, b]); return Promise.resolve(reply[a] ?? { success: true }); }) }));
const { default: LevelCard } = await import('./screens/LevelCard.jsx');
const { ExpertAssign } = await import('./screens/ExpertMatch.jsx');
const { Gains } = await import('./screens/PersonStage.jsx');
const { UIProvider } = await import('./ui.jsx');
const { flagLine } = await import('./placement-card.js');

let host, root;
beforeEach(() => { calls.length = 0; for (const k of Object.keys(reply)) delete reply[k]; host = document.body.appendChild(document.createElement('div')); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); await settle(); };
const btn = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent === t);
const click = async (el) => { await act(async () => { el.click(); }); await settle(); };

const DIMS3 = ['milestone', 'impact', 'leadership'];
const ev = (d) => ({ level: 'beginner', composite: 52, reason: 'سبب', borderline: d === 'milestone', flags: [], items_to_flip: 2 });
const latest = { submitted_at: '2026-11-15T09:00:00Z', assessment_results: DIMS3.map((dimension) => ({ dimension, behavior_pct: 62, skill_pct: 55, knowledge_pct: 60, evaluation: ev(dimension) })) };
const prof = (approved) => ({ approved, track: { key: 'M1I1L1', title: 'التنفيذ المؤثر', summary: 'ملخص' }, dimensions: DIMS3.map((dimension) => ({ dimension, level: 'beginner', approved })) });
const Card = (p) => {
  const [levels, setLevels] = React.useState(Object.fromEntries(DIMS3.map((d) => [d, 'beginner'])));
  const [notes, setNotes] = React.useState({});
  return <LevelCard prof={prof(true)} latest={latest} model={null} canWrite approvedAt="2026-11-16T09:00:00Z" levels={levels} setLevels={setLevels} notes={notes} setNotes={setNotes} currentLevel={() => 'beginner'} blocker={null} onApprove={() => calls.push(['approve'])} onAnswers={() => {}} {...p} />;
};
const open = () => [...host.querySelectorAll('.lc-sum')].map((x) => x.getAttribute('aria-expanded'));

describe('سطر البُعد', () => {
  it('العلامات بالكلام وبعددها، ولا يُقال شيء عمّا لم يُقيَّم', () => {
    expect(flagLine(null)).toBe('');
    expect(flagLine({ level: 'beginner', flags: [] })).toBe('بلا علامات');
    expect(flagLine({ level: 'beginner', borderline: true, flags: [] })).toBe('علامة واحدة: قريب من المتوسط');
    expect(flagLine({ level: 'intermediate', borderline: true, flags: [{ key: 'x', reason_ar: 'سبب آخر' }] })).toBe('علامتان: قريب من الاحترافي، سبب آخر');
  });
  it('الجوانب بأسمائها، ورمز المسار لا يُكتب، والحال وتاريخاه بجوار العنوان', async () => {
    await show(<Card />);
    expect(host.querySelector('.lc-tiers').textContent).toBe('ممارسة62مواقف55معرفة60');
    expect(host.textContent).not.toContain('M1I1L1');
    expect(host.querySelector('.lc-status').textContent).toMatch(/^معتمد 16 نوفمبر، والقياس 15 نوفمبر/);
  });
  it('المعتمد مطوي حتى يُطلب تعديله، فتُفتح أبعاده ويظهر تحديث الاعتماد', async () => {
    await show(<Card />);
    expect(open()).toEqual(['false', 'false', 'false']);
    expect(btn('تحديث الاعتماد')).toBeUndefined();
    await click(btn('عدّل المستوى واعتمده'));
    expect(open()).toEqual(['true', 'true', 'true']);
    await click(btn('تحديث الاعتماد'));
    expect(calls).toEqual([['approve']]);
  });
  it('بعد الاعتماد يعود إلى القراءة: لا زر اعتماد ثانٍ على ما اعتُمد الآن', async () => {
    await show(<Card />);
    await click(btn('عدّل المستوى واعتمده'));
    expect(btn('تحديث الاعتماد')).toBeDefined();
    await show(<Card approvedAt="2026-11-20T09:00:00Z" />);
    expect(btn('تحديث الاعتماد')).toBeUndefined();
    expect(open()).toEqual(['false', 'false', 'false']);
  });
  it('قبل الاعتماد يُفتح المعلَّم وحده، والذهبي حين لا ذهبي في الرأس', async () => {
    await show(<Card prof={prof(false)} gold />);
    expect(open()).toEqual(['true', 'false', 'false']);
    expect([...host.querySelectorAll('.stg-go')].map((b) => b.textContent)).toEqual(['اعتماد المسار وفتح البرنامج']);
    await show(<Card prof={prof(false)} />);
    expect(host.querySelector('.stg-go')).toBeNull();
    expect(btn('اعتماد المسار وفتح البرنامج')).toBeTruthy();
  });
  it('من لا يكتب يقرأ التفاصيل بلا اعتماد ولا اختيار', async () => {
    await show(<Card canWrite={false} onAnswers={null} />);
    await click(host.querySelector('.lc-sum'));
    expect(host.querySelector('.lc-det').textContent).toContain('المستوى: تأسيسي');
    expect(host.querySelector('select')).toBeNull();
    expect(btn('عدّل المستوى واعتمده')).toBeUndefined();
    expect(host.textContent).toContain('إجابات القياس للمدير وحده');
  });
});

describe('التغيّر تحت البطاقة', () => {
  it('بلا بعدي سطر واحد بلا درجات، والتعذّر يُقال بمحاولة', async () => {
    reply['admin.impact'] = { success: true, list: [] };
    await show(<Gains id="p1" latest={latest} once />);
    expect(host.textContent).toBe('يظهر التغيّر هنا حين يصل القياس البعدي.');
    reply['admin.impact'] = { success: false, message: 'x' };
    await show(<Gains key="2" id="p2" latest={latest} once />);
    expect(host.textContent).toContain('التغيّر في القياس');
    expect(host.querySelector('button')).toBeTruthy();
  });
});

describe('ترشيح الخبير', () => {
  it('بعد ظهور المرشحين يغيب «أسند للأنسب»، ولكل سطر إسناده، والأول «الأنسب»', async () => {
    const c = (id, full_name, total) => ({ id, full_name, title: 'خبير', weekly_hours: 4, load: { requests: 1, upcoming: 0 }, match: { total, parts: { specialty: 20 } } });
    reply['admin.expert-requests'] = { success: true, requests: [] };
    reply['admin.expert-match'] = { success: true, need: { role: 'mentor' }, candidates: [c('e1', 'سارة', 86), c('e2', 'منى', 71)] };
    await show(<ExpertAssign participantId="p1" canWrite />);
    expect(btn('أسند للأنسب')).toBeTruthy();
    await click(btn('اعرض الترشيح'));
    expect(btn('أسند للأنسب')).toBeUndefined();
    expect([...host.querySelectorAll('.xm-cand')].map((li) => li.textContent.includes('الأنسب'))).toEqual([true, false]);
    await click(host.querySelector('[aria-label="لماذا سارة"]'));
    expect(host.querySelectorAll('.xm-why > div').length).toBeGreaterThan(1);
    expect(host.querySelector('.xm-why').textContent).not.toMatch(/NaN|undefined/);
    await click(host.querySelector('[aria-label="أسند إلى منى"]'));
    const said = document.querySelector('.mid-box')?.textContent || '';
    expect(said + JSON.stringify(calls)).toMatch(/منى|e2/);
  });
});
