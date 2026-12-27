// @vitest-environment jsdom
// المرحلة 19 من تصور الشاشات الخمس: الرحلة (الشريط المتمرر، والبلاطات بأسمائها والتفاصيل الملاصقة، وحال الرحلة)
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action) => Promise.resolve(reply[action] ?? { success: true })),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true), prompt: () => Promise.resolve('') }) }));

const { Journey } = await import('./screens/Methodology.jsx');
const { default: JourneyTimeline } = await import('../../shared/ui/JourneyTimeline.jsx');
const { journeyTimeline, tickShortAr, weekShortAr } = await import('../../supabase/functions/leaders-api/journey-timeline.js');
const { journeyCoherence } = await import('../../supabase/functions/leaders-api/journey.js');
const { issuesAr } = await import('./program-journey.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
const src = (p) => readFileSync(resolve(__dirname, p), 'utf8');

const stages = [
  { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', sort: 1, duration_days: 0, duration_label: 'دقائق', active: true },
  { key: 'training', title_ar: 'التدريب', phase: 'qualification', sort: 2, duration_days: 28, active: true },
  { key: 'support', title_ar: 'الدعم', phase: 'impact', sort: 3, duration_days: 60, active: true },
];
const reqs = [
  { id: 'r1', code: 'P-PROF', stage_key: 'profile', kind: 'form', required: true, title_ar: 'أكمل ملفك', sort: 1, active: true },
  { id: 'r2', code: 'T-READ', stage_key: 'training', kind: 'reading', required: true, title_ar: 'قراءة الباب الأول من كل إطار', sort: 1, active: true },
];
const model = () => journeyTimeline({ stages, requirements: reqs }, { title: 'رحلة البرنامج' });

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

describe('محور الأسابيع المختصر', () => {
  it('weekShortAr وtickShortAr: «أ» والرقم بالأرقام المشرقية، والنموذج لا يتغير', () => {
    expect([1, 2, 12].map(weekShortAr)).toEqual(['أ١', 'أ٢', 'أ١٢']);
    expect(tickShortAr('الأسبوع 3')).toBe('أ٣');
    expect(tickShortAr('البداية')).toBeNull();
    expect(tickShortAr('2 نوفمبر')).toBeNull();
    expect(model().ticks.some((t) => t.label.startsWith('الأسبوع'))).toBe(true);
    for (const t of model().ticks) expect(Object.keys(t).sort()).toEqual(['at', 'label']);
  });
  it('المسطرة تكتب المختصر وتضع الكامل في title', async () => {
    await mount(<JourneyTimeline model={model()} pop />);
    const span = [...host.querySelectorAll('.jt-ruler span')].find((x) => x.title);
    expect(span.textContent).toMatch(/^أ[٠-٩]+$/);
    expect(span.title).toMatch(/^الأسبوع /);
  });
});

describe('الشريط المتمرر', () => {
  it('حاوية tabindex=0 بـaria-label، وزرا تمرير اسمهما المقروء يطابق title بلا aria-label', async () => {
    await mount(<JourneyTimeline model={model()} pop />);
    const sc = host.querySelector('.jt-scroll');
    expect(sc.getAttribute('tabindex')).toBe('0');
    expect(sc.getAttribute('aria-label')).toBeTruthy();
    const nudges = host.querySelectorAll('.jt-nudge');
    expect(nudges.length).toBe(2);
    for (const b of nudges) {
      expect(b.hasAttribute('aria-label')).toBe(false);
      expect(b.querySelector('.jt-sr').textContent).toBe(b.title);
    }
  });
  it('CSS: تدرج على الحافتين بالخصائص المنطقية، وscroll-snap', () => {
    const css = src('../../shared/css/journey-timeline.css');
    expect(css).toMatch(/\.jt-scroll \{ scroll-snap-type: x proximity/);
    expect(css).toMatch(/\.jt-slot \{ scroll-snap-align: start/);
    expect(css).toMatch(/\.jt-scrollbox::before \{ inset-inline-start: 0/);
    expect(css).toMatch(/\.jt-scrollbox::after \{ inset-inline-end: 0/);
  });
});

describe('البلاطات والتفاصيل الملاصقة', () => {
  it('البلاطة زر بـaria-expanded واسمه تحت الأيقونة، وaria-label يبدأ بالنص المرئي', async () => {
    await mount(<JourneyTimeline model={model()} pop onOpen={() => {}} openLabel={() => 'افتحه في القائمة'} />);
    const tiles = host.querySelectorAll('.jt-desk .jt-tile');
    expect(tiles.length).toBe(2);
    for (const t of tiles) {
      expect(t.tagName).toBe('BUTTON');
      expect(t.getAttribute('aria-expanded')).toBe('false');
      const name = t.querySelector('.jt-tile-name').textContent;
      expect(name.length).toBeGreaterThan(0);
      expect(t.getAttribute('aria-label').startsWith(name)).toBe(true);
    }
    expect(host.querySelector('.jt-panel')).toBeNull();
  });
  it('النقر يفتح التفاصيل ويأخذها التركيز، وEsc يغلقها ويعيد التركيز إلى البلاطة', async () => {
    await mount(<JourneyTimeline model={model()} pop />);
    const tile = host.querySelector('[data-act] .jt-tile-name').closest('button');
    await act(async () => { tile.click(); });
    await flush();
    const pop = host.querySelector('.jt-pop');
    expect(pop).not.toBeNull();
    expect(tile.getAttribute('aria-expanded')).toBe('true');
    expect(tile.getAttribute('aria-controls')).toBe(pop.id);
    expect(document.activeElement).toBe(pop);
    await act(async () => { pop.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await flush();
    expect(host.querySelector('.jt-pop')).toBeNull();
    expect(document.activeElement).toBe(tile);
  });
  it('بلا pop تبقى لوحة الدفعة كما اعتُمدت', async () => {
    await mount(<JourneyTimeline model={model()} />);
    expect(host.querySelector('.jt-tile')).toBeNull();
    expect(host.querySelector('.jt-foot .jt-panel')).not.toBeNull();
  });
  it('الهاتف: التفاصيل درج سفلي ثابت باستعلام الحاوي نفسه الذي يخفي .jt-desk', () => {
    expect(src('../../shared/css/journey-timeline.css')).toMatch(/@container \(max-width: 640px\) \{\n {2}\.jt-pop \{ position: fixed; inset: auto 0 0 0/);
  });
  it('التفاصيل خارج .jt-desk فتظهر على الهاتف، وزر «التفاصيل» في بطاقة الهاتف يفتحها وEsc يعيد التركيز إليه', async () => {
    await mount(<JourneyTimeline model={model()} pop />);
    const btn = host.querySelector('[data-act-m]');
    expect(btn).not.toBeNull();
    await act(async () => { btn.click(); });
    await flush();
    const pop = host.querySelector('.jt-pop');
    expect(pop).not.toBeNull();
    expect(pop.closest('.jt-desk')).toBeNull();
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-controls')).toBe(pop.id);
    expect(document.activeElement).toBe(pop);
    await act(async () => { pop.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    await flush();
    expect(host.querySelector('.jt-pop')).toBeNull();
    expect(document.activeElement).toBe(btn);
  });
});

// سطر الحالة صار مشهد الصفحة وقسم «المنشور الآن» وقائمة «ملاحظات الرحلة» (التصميم المعتمد 2026-12-26)، والأقوال نفسها تُثبت فيها
describe('حال الرحلة: المشهد والمنشور والملاحظات', () => {
  const program = { id: 'p1', name: 'أ', requirements: 3, versions: [{ id: 'v1', number: 1, created_at: '2026-11-20T10:00:00Z' }], draft_changed: true };
  const catalog = { program_id: 'p1', assessment_minutes: 20, learning_models: [], lab_links: [], journey_stages: stages, stage_requirements: reqs };
  const open = async (programs, extra = {}) => {
    reply = { 'admin.programs': programs, 'admin.milestones': { success: true, milestones: [] } };
    await mount(<Journey catalog={{ ...catalog, ...extra }} reload={() => {}} canWrite onProgram={() => {}} />);
  };
  const say = () => host.querySelector('.stg-line').textContent;
  const ok = (cohorts, p = program) => ({ success: true, programs: [p], cohorts });
  const pinned = [{ id: 'c1', name: 'دفعة', program_id: 'p1', status: 'running', program_version_id: 'v1', members: 4 }];
  const issuesBtn = () => host.querySelector('[data-panel="issues"]');
  it('المسودة من versionState في «المنشور الآن»، والمثبتة لا يصلها التعديل، والاتساق صامت', async () => {
    await open(ok(pinned), { stage_requirements: [reqs[1]] });
    expect(say()).toBe('تعديلات محفوظة تنتظر النشر');
    const pub = host.querySelector('[aria-labelledby="jp-pub-h"]');
    expect(pub.textContent).toContain('النسخة 1');
    expect(pub.textContent).toContain('بعدها تعديلات محفوظة لم تُنشر');
    expect(host.querySelector('.jp-panel')).toBeNull();
    expect(host.textContent).not.toContain('متسقة');
    expect(issuesBtn()).toBeNull();
  });
  it('دفعة غير مثبتة: يُقال إن التعديل يصل فورًا، ومعه رابط تثبيتها', async () => {
    await open(ok([{ id: 'c2', name: 'المفتوحة', program_id: 'p1', status: 'running', members: 9 }]));
    expect(say()).toBe('تعديلك يصل فورًا إلى 9 مشاركين');
    const a = host.querySelector('.stg-sub a');
    expect(a.textContent).toBe('ثبّتها أولًا');
    expect(a.getAttribute('href')).toBe('#/leaders/programs/c2?view=setup');
  });
  it('قبل وصول الدفعات أو عند تعذرها: لا يُقال إن التعديل لا يصل أحدًا، والقراءة تُعاد', async () => {
    reply = { 'admin.programs': new Promise(() => {}), 'admin.milestones': { success: true, milestones: [] } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    expect(say()).toBe('نقرأ من يصله التعديل');
    await act(async () => root.render(null));
    await open({ success: false, message: 'انقطع' });
    expect(say()).toBe('تعذّرت قراءة من يصله التعديل');
    reply['admin.programs'] = ok(pinned, { ...program, draft_changed: false });
    await act(async () => { [...host.querySelectorAll('.stg-acts button')].find((b) => b.textContent === 'أعد القراءة').click(); });
    await flush();
    expect(say()).toBe('تعديلك لا يصل أحدًا حتى تنشره');
  });
  it('عدد الملاحظات زر يفتح قائمتها، ولكل ملاحظة زر ينقل إلى نشاطها أو مرحلتها ويضع التركيز فيها', async () => {
    const bad = [stages[0], { ...stages[1], description_ar: 'أنجز {sessions:X-OLD}' }, stages[2]];
    const more = [...reqs, { id: 'r9', code: 'P-XTRA', stage_key: 'profile', kind: 'upload', required: true, title_ar: 'ارفع هويتك', sort: 2, active: true }];
    await open(ok(pinned), { journey_stages: bad, stage_requirements: more });
    const n = journeyCoherence(bad, more, { readyMin: 80, assessmentMinutes: 20 }).length;
    expect(n).toBeGreaterThan(1);
    expect(issuesBtn().textContent).toBe(issuesAr(n));
    await act(async () => { issuesBtn().click(); });
    expect(issuesBtn().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement.textContent).toBe('ملاحظات الرحلة');
    const links = [...host.querySelectorAll('.jp-issues button')];
    expect(links.length).toBe(n);
    await act(async () => { links.find((b) => b.textContent.startsWith('«ارفع هويتك»')).click(); });
    expect(document.activeElement.id).toBe('jreq-r9');
    // والملاحظة مكتوبة عند صاحبها أيضًا، بلا تكرار اسمه
    expect(host.querySelector('#jreq-r9 .jp-warn, #jreq-r9 .stg-late').textContent).not.toContain('ارفع هويتك');
    await act(async () => { host.querySelector('.jp-panel h2').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(host.querySelector('.jp-panel')).toBeNull();
    expect(document.activeElement).toBe(issuesBtn());
  });
  it('الصفحة بمشهدها، والخط بالبلاطات خلف «الأنشطة على الزمن»، ولا شارة «الرحلة متسقة» الدائمة', async () => {
    await open(ok([]));
    expect(host.querySelector('.stg.jp-scene')).not.toBeNull();
    expect(host.querySelector('.jt')).toBeNull();
    await act(async () => { host.querySelector('[data-panel="time"]').click(); });
    expect(host.querySelector('.jt-popmode .jt-tile')).not.toBeNull();
    expect(host.textContent).not.toContain('الرحلة متسقة');
  });
  it('«من يصله التعديل»: صف لكل دفعة قائمة برابطها، ولوحة واحدة مفتوحة في المرة', async () => {
    await open(ok([...pinned, { id: 'c2', name: 'المفتوحة', program_id: 'p1', status: 'running', members: 9 }]));
    await act(async () => { host.querySelector('[data-panel="key"]').click(); });
    await act(async () => { host.querySelector('[data-panel="who"]').click(); });
    expect(host.querySelectorAll('.jp-panel').length).toBe(1);
    expect([...host.querySelectorAll('.jp-who li')].map((li) => li.querySelector('a').textContent)).toEqual(['المفتوحة', 'دفعة']);
    expect(host.querySelector('.jp-who').textContent).toContain('على النسخة 1');
  });
});
