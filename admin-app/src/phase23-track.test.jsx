// @vitest-environment jsdom
// المرحلة 23 من تصور الرحلة والمسار: تكميل سطر الحالة (البند 19) وصفحة المسار الأولى
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  L: vi.fn((action) => Promise.resolve(reply[action] ?? { success: true })),
}));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: () => Promise.resolve(true) }) }));

const { Journey } = await import('./screens/Methodology.jsx');
const { default: Tracks } = await import('./screens/Tracks.jsx');
const { PUBLISH_DRAFT_AR, publishLine } = await import('./program-state.js');
const { readPersonQueue } = await import('./review-queue.js');
const { sameJourney, cardFrameworks, trackRequirements } = await import('./track-page.js');
const { trackManifest } = await import('../../supabase/functions/leaders-api/track-manifest.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const mount = async (el) => { await act(async () => root.render(el)); await flush(); };
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });

const v2 = { id: 'v2', number: 2, created_at: '2026-11-20T10:00:00Z' };
const v1 = { id: 'v1', number: 1, created_at: '2026-10-01T10:00:00Z' };

describe('publishLine: جملة النشر من versionState وadmin.programs', () => {
  it('المسودة والمحفوظ والدفعات على نسخة أقدم', () => {
    const p = { id: 'pa', requirements: 3, versions: [v2, v1], draft_changed: true };
    const cohorts = [
      { id: 'a', program_id: 'pa', status: 'running', program_version_id: 'v1' },
      { id: 'b', program_id: 'pa', status: 'running', program_version_id: 'v1' },
      { id: 'c', program_id: 'pa', status: 'closed', program_version_id: 'v1' },
      { id: 'd', program_id: 'pa', status: 'running', program_version_id: 'v2' },
      { id: 'e', program_id: 'pb', status: 'running', program_version_id: 'x' },
    ];
    expect(publishLine(p, cohorts)).toMatchObject({ state: 'draft', title: 'النسخة 2', note: PUBLISH_DRAFT_AR, older: 2, older_ar: 'دفعتان على نسخة أقدم' });
    expect(publishLine({ ...p, draft_changed: false }, [], (d) => d.slice(0, 10))).toMatchObject({ title: 'النسخة 2', text: 'منشورة بتاريخ 2026-11-20', note: '', older: 0 });
    expect(publishLine({ id: 'pa', requirements: 3, versions: [] })).toMatchObject({ state: 'no_version', title: 'لا نسخة منشورة بعد', text: '' });
  });
  it('«المنشور الآن»: الجملة وزر «إلى النشر» للمسودة، ولا زر للمحفوظ', async () => {
    const programs = [{ id: 'pa', name: 'أ', requirements: 3, versions: [v2, v1], draft_changed: true }];
    const cohorts = [{ id: 'c1', name: 'دفعة', program_id: 'pa', status: 'running', program_version_id: 'v1', members: 4 }];
    const page = async (data) => { reply = { 'admin.programs': { success: true, ...data } }; await act(async () => root.render(null)); await mount(<Journey catalog={{ program_id: 'pa', journey_stages: [], stage_requirements: [] }} reload={() => {}} canWrite />); };
    const pub = () => host.querySelector('[aria-labelledby="jp-pub-h"]');
    await page({ programs, cohorts });
    expect(pub().textContent).toContain(PUBLISH_DRAFT_AR);
    expect(pub().textContent).toContain('دفعة واحدة على نسخة أقدم');
    const btn = pub().querySelector('button');
    expect(btn.textContent).toBe('إلى النشر');
    expect(btn.getAttribute('aria-label').startsWith('إلى النشر')).toBe(true);
    await act(async () => { btn.click(); });
    expect(window.location.hash).toContain('/leaders/programs');
    await page({ programs: [{ ...programs[0], draft_changed: false }], cohorts: [] });
    expect(pub().textContent).toMatch(/منشورة بتاريخ /);
    expect(pub().querySelector('button')).toBeNull();
    expect(pub().textContent).not.toContain('نسخة أقدم');
  });
});

const K = 'M2I1L3';
const man = trackManifest(K);
const fw = man.card.journey.by_framework;
const stages = [
  { key: 's1', title_ar: 'التأهيل', phase: 'qualification', sort: 1, duration_days: 28, active: true },
  { key: 's2', title_ar: 'التطبيق', phase: 'impact', sort: 2, duration_days: 30, active: true },
];
const reqs = [
  { id: 'r1', code: fw.milestone.requirements[0], stage_key: 's1', kind: 'reading', required: true, title_ar: 'سجل المعالم', active: true, dimension: 'milestone', level: 'intermediate' },
  { id: 'r2', code: 'X-OTHER', stage_key: 's1', kind: 'reading', required: true, title_ar: 'خاص بمستوى آخر', active: true, dimension: 'milestone', level: 'advanced' },
  { id: 'r3', code: 'C-ALL', stage_key: 's2', kind: 'form', required: true, title_ar: 'للجميع', active: true },
];
const catalog = { success: true, program_id: 'p1', journey_stages: stages, stage_requirements: reqs, lab_links: [{ key: fw.milestone.labs[0], title_ar: 'مختبر أول' }], handbook_modules: [] };

describe('رحلة المسار: من بطاقة المسار ومراحل البرنامج', () => {
  it('المتطلبات المنطبقة على مستويات المسار وحدها', () => {
    expect(trackRequirements(catalog, K).map((r) => r.id)).toEqual(['r1', 'r3']);
  });
  it('صف لكل إطار بمستواه، والبند باسمه ومرحلته ورابط مرحلته، وأبوابه في الكتاب، والتعمق على إطار الأولوية', () => {
    const rows = cardFrameworks(man, catalog, [{ id: 'h1', dimension: 'milestone', title: 'باب المعالم' }, { id: 'h2', dimension: 'impact', title: 'باب الأثر' }]);
    expect(rows.map((r) => r.dimension)).toEqual(['milestone', 'impact', 'leadership']);
    expect(rows.map((r) => r.level)).toEqual(['intermediate', 'beginner', 'advanced']);
    expect(rows.filter((r) => r.deep).map((r) => r.dimension)).toEqual([man.priority]);
    const it0 = rows[0].items[0];
    expect(it0).toMatchObject({ title: 'سجل المعالم', stage: 'التأهيل', stage_key: 's1', href: '#/leaders/journey/p1?stage=s1' });
    expect(rows[0].items[1]).toMatchObject({ stage: null, href: null });
    expect(rows[0].labs[0].title).toBe('مختبر أول');
    expect(rows.map((r) => r.chapters.map((c) => c.title))).toEqual([['باب المعالم'], ['باب الأثر'], []]);
  });
  it('sameJourney: يطابق نص الملف بعد التقليم', () => {
    expect(sameJourney({ journey_ar: ' أ\nب ' }, { journey_ar: 'أ\nب' })).toBe(true);
    expect(sameJourney({ journey_ar: 'أ' }, { journey_ar: 'ب' })).toBe(false);
    expect(sameJourney({ journey_ar: 'أ' }, null)).toBe(false);
  });
});

describe('صفحة المسار', () => {
  const track = {
    success: true, track: { key: K, title_ar: 'مسار داخلي', summary_ar: 'وصف داخلي', focus_ar: '1. أولى\n2. ثانية', journey_ar: 'الكتاب\nالمختبر' },
    levels: man.levels, participants: [], handbook: [], project: { text: 'مشروع' }, strengths: 'أقوى أطرك: القيادة.',
    profile: { title_ar: 'ملف المسار', title_en: 'Profile', summary_ar: 'أولويتك الآن إدارة المشروعات', journey_ar: 'الكتاب\nالمختبر' },
  };
  const page = (over = {}) => mount(<Tracks catalog={catalog} reload={() => {}} canWrite trackKey={K} onOpen={() => {}} onPerson={() => {}} {...over} />);
  const tabs = () => [...host.querySelectorAll('[role="tab"]')];
  const go = async (label) => { await act(async () => { tabs().find((t) => t.textContent.startsWith(label)).click(); }); };
  beforeEach(() => { window.location.hash = `#/leaders/tracks/${K}`; reply = { 'admin.track': track }; });
  it('أربعة تبويبات، واللوحة الظاهرة لوحة تبويبها، والتبويب في الرابط', async () => {
    await page();
    expect(tabs().map((t) => t.textContent)).toEqual(['ما يراه المشارك', 'الرحلة', 'الكتاب 0', 'المشاركون 0']);
    for (const [label, key] of [['الرحلة', 'journey'], ['الكتاب', 'book'], ['المشاركون', 'people'], ['ما يراه المشارك', 'seen']]) {
      await go(label);
      const panels = host.querySelectorAll('[role="tabpanel"]');
      expect(panels.length).toBe(1);
      expect(panels[0].id).toBe(`trk-panel-${key}`);
      expect(tabs().find((t) => t.getAttribute('aria-selected') === 'true').getAttribute('aria-controls')).toBe(panels[0].id);
      expect(window.location.hash).toBe(key === 'seen' ? `#/leaders/tracks/${K}` : `#/leaders/tracks/${K}?tab=${key}`);
    }
  });
  it('ما يراه المشارك: نص الملف مرة واحدة، والحقول الداخلية للإدارة وحدها، وأين يُحرَّر كل جزء', async () => {
    await page();
    expect(host.querySelector('.stg').textContent).toContain('داخلي');
    expect(host.querySelector('.stg').textContent).toContain('يراه المشارك باسم «ملف المسار»');
    expect(host.querySelector('.trk-st3 .deep').textContent).toContain('ومنه يبدأ تعمّقه');
    expect(host.textContent.split('أولويتك الآن').length - 1).toBe(1);
    expect(host.textContent).toContain('أقوى أطرك: القيادة.');
    expect([...host.querySelectorAll('#trk-panel-seen h2')].map((h) => h.textContent)).toEqual(['كيف تتوجه رحلته', 'أولويات التطوير', 'المشروع التطبيقي']);
    expect([...host.querySelectorAll('.trk-num li')].map((x) => x.textContent)).toEqual(['أولى', 'ثانية']);
    expect(host.querySelector('.stg-side [role="note"]').textContent).toContain('هذه الحقول داخلية؛ المشارك يرى نص الملف «ملف المسار»');
    // توجيه المسار المطابق لنص الملف يُطوى باسمه ولا يتكرر ظاهرًا
    expect(host.querySelector('.stg-side details summary').textContent).toBe('توجيه الرحلة المخصص');
    expect(host.querySelectorAll('.trk-wh li').length).toBe(5);
    expect(host.querySelector('.trk-wh').textContent).not.toContain('.json');
  });
  it('الرحلة: عارض البطاقة الواحد بثلاثة أطر، والبند يفتح مرحلته', async () => {
    await page(); await go('الرحلة');
    const j = host.querySelector('#trk-panel-journey');
    expect(j.querySelector('.jt-act')).toBeNull();
    expect(j.querySelectorAll('.trk-fw-row').length).toBe(3);
    expect(j.textContent).toContain('أبوابه في الكتاب');
    expect(j.textContent).toContain('يبدأ تعمّقه من');
    expect(j.textContent).toContain('الإطار الأولى بالتطوير في مستوياته');
    expect(j.textContent).toContain(`الجهد التقديري ${man.card.support.estimate_hours[0]} إلى ${man.card.support.estimate_hours[1]} ساعة`);
    const link = j.querySelector('.trk-fw a');
    expect(link.getAttribute('href')).toBe('#/leaders/journey/p1?stage=s1');
    expect(link.getAttribute('aria-label').startsWith(link.textContent)).toBe(true);
  });
  it('الكتاب: فهرس بأبوابه يقفز إلى الباب، وتعديل الباب لمن له الكتابة', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    reply = { 'admin.track': { ...track, handbook: [{ id: 'h1', dimension: 'milestone', title: 'باب المعالم', md: 'نص' }, { id: 'h2', dimension: 'impact', title: 'باب الأثر', md: '' }] } };
    await page(); await go('الكتاب');
    const nav = host.querySelector('nav[aria-label="أبواب الكتاب"]');
    const items = [...nav.querySelectorAll('button')];
    expect(items.map((b) => b.textContent)).toEqual(['باب المعالم', 'باب الأثر']);
    await act(async () => { items[1].click(); });
    expect(document.activeElement.id).toBe('hb-h2');
    expect(host.textContent).toContain('هذا الباب بلا محتوى بعد.');
    expect(host.querySelectorAll('[aria-label^="تعديل الباب"]').length).toBe(2);
    await page({ canWrite: false });
    expect(host.querySelectorAll('[aria-label^="تعديل الباب"]').length).toBe(0);
  });
  it('المشاركون: فتح الملف يحمل ترتيب أعضاء المسار والرجوع إلى تبويبهم', async () => {
    const onPerson = vi.fn();
    reply = { 'admin.track': { ...track, participants: [{ id: 'a', full_name: 'أول', email: 'a@x.sa', status: 'enrolled', approved: true }, { id: 'b', full_name: 'ثان', email: 'b@x.sa', status: 'placed', approved: false }] } };
    await page({ onPerson }); await go('المشاركون');
    expect(host.textContent).toContain('مشاركان، المعتمد منهم 1');
    expect(host.querySelectorAll('.trk-not').length).toBe(1);
    await act(async () => { host.querySelector('[data-pid="b"]').click(); });
    expect(onPerson).toHaveBeenCalledWith('b');
    const q = readPersonQueue();
    expect(q).toMatchObject({ ids: ['a', 'b'], back: `#/leaders/tracks/${K}?tab=people` });
  });
  it('القارئ بلا صلاحية كتابة: لا حقول إدارة ولا تحرير، والاسم من هوية المسار', async () => {
    reply = { 'admin.track': { ...track, profile: null } };
    await page({ canWrite: false });
    expect(host.querySelector('.trk-in')).toBeNull();
    expect(host.querySelector('.stg-go')).toBeNull();
    expect(host.querySelector('.stg').textContent).toContain('يراه المشارك بهذا الاسم');
    expect(host.textContent).toContain('وصف داخلي');
  });
  it('رد ناقص {success:true}: كل تبويب يقول ما لم يصل، ولا يُفتح نموذج فارغ فوق هوية قائمة', async () => {
    reply = { 'admin.track': { success: true } };
    await page();
    expect(host.textContent).toContain('لم تصل هوية المسار');
    expect(host.querySelector('.stg-go')).toBeNull();
    await go('الرحلة'); expect(host.querySelectorAll('.trk-fw-row').length).toBe(3);
    await go('الكتاب'); expect(host.textContent).toContain('لم تصل أبواب الكتاب');
    await go('المشاركون'); expect(host.textContent).toContain('لم تصل قائمة المشاركين');
    expect(host.textContent).not.toMatch(/undefined|NaN/);
  });
  it('رمز ليس من المسارات في الرابط: رسالة الخادم وإعادة المحاولة، ولا سقوط', async () => {
    reply = { 'admin.track': { success: false, message: 'رمز مسار غير صالح' } };
    await page({ trackKey: 'ZZZ' });
    expect(host.textContent).toContain('رمز مسار غير صالح');
    expect(host.querySelector('.trk-st3')).toBeNull();
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'حاول مرة أخرى')).toBe(true);
  });
  it('مسار بلا هوية في القاعدة: زر الإنشاء، والتعذر برسالته وإعادة المحاولة', async () => {
    reply = { 'admin.track': { success: true, track: { key: K }, levels: man.levels, profile: null, participants: [], handbook: [], project: null } };
    await page();
    expect(host.querySelector('.stg-go').textContent).toBe('أنشئ هوية المسار');
    expect(host.textContent).toContain('مسار بلا هوية بعد');
    await act(async () => root.render(null));
    reply = { 'admin.track': { success: false, message: 'انقطع' } };
    await page();
    expect(host.textContent).toContain('انقطع');
    reply = { 'admin.track': track };
    await act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent === 'حاول مرة أخرى').click(); });
    await flush();
    expect(tabs().length).toBe(4);
  });
});
