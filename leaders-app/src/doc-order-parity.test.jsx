// @vitest-environment jsdom
// تقرير المالك 2026-12-06، المرحلة ب وترتيب الفصول (الخيار أ):
//   1) ملاحظات التحسين من مصدر واحد: ما تعدّه شارة الفصل في خط المشارك هو ما يظهر داخل الفصل، وما يراه الخبير على الفصل نفسه،
//      ومن قائمة الفحوص المعروضة نفسها في صفحة الوثيقة (كثافة الصفحة)
//   2) أرقام الفصول على الخط كانت خارج الترتيب داخل الوحدات (14 تحت الوحدة الثالثة، و9 قبل 8) لأن الوحدات تجمع بالعدسة والأرقام
//      بترتيب الوثيقة. الآن ترتيب الوثيقة نفسه يتبع الوحدات (doc-order.js)، فيتفق الخط والشريط والسابق والتالي والتصدير
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Spine } from './screens/InitiativeMap.jsx';
import ChapterChecks from './screens/ChapterChecks.jsx';
import { chapterNavOf } from './ChapterNav.jsx';
import { ExpertSpine } from '../../admin-app/src/screens/Capstones.jsx';
import { UIProvider } from '../../admin-app/src/ui.jsx';
import { capstoneChecks, capstoneModels, displayJoins, isClosingChapter } from '../../supabase/functions/leaders-api/capstone.js';
import { chapterCheckGroups, chapterChecks, unitsFor, whereOf } from '../../supabase/content/initiative-guide/v1/spine.js';
import { chapterPosition } from '../../supabase/functions/leaders-api/doc-summary.js';
import { docOrder } from '../../supabase/functions/leaders-api/doc-order.js';
import { CHECK_CHAPTERS } from '../../supabase/functions/leaders-api/stuck.js';
import { capstoneReport } from '../../src/lib/brand/capstone.js';
import LENS from '../../supabase/content/initiative-guide/v1/lens.json';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const roots = [];
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); roots.push([r, div]); act(() => r.render(el)); return div; };
afterEach(() => { for (const [r, div] of roots.splice(0)) { act(() => r.unmount()); div.remove(); } });
const read = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

// ── 1) ملاحظات التحسين: الصفحة والخط والفصل والخبير ──
const sql = read('supabase/migrations/20261029120000_leaders_capstone.sql');
const MODELS = {};
for (const m of sql.matchAll(/\('(\w+)', '([a-z-]+)', \d+, \$q\$[^$]*\$q\$[\s\S]*?\$q\$(\[[\s\S]*?\])\$q\$::jsonb\)/g)) MODELS[m[2]] = { key: m[2], dimension: m[1], fields: JSON.parse(m[3]) };
MODELS['benefits-register'] = { key: 'benefits-register', dimension: 'impact', fields: [{ key: 'benefits', type: 'table', columns: ['المنفعة', 'المؤشر وطريقة القياس', 'خط الأساس', 'المستهدف', 'المالك بعد التسليم'] }] };
const KEYS = ['initiative-charter', 'options-analysis', 'benefits-register', 'governance', 'wbs', 'schedule', 'cost-plan'];
// المبرر والحوكمة والهيكل بدأت، وسجل المنافع لم يبدأ وفحص مالك المنفعة فاشل عليه
const STARTED = { 'initiative-charter': 'submitted', 'options-analysis': 'submitted', governance: 'draft', wbs: 'draft' };
const SECTIONS = KEYS.map((k, i) => ({ id: `m${i + 1}`, key: k, title: `فصل ${k}`, n: i + 1, complete: !!STARTED[k], status: STARTED[k] || null, updated_at: STARTED[k] ? '2026-12-01T00:00:00Z' : null, sub_id: `s${i + 1}` }));
const answers = { 'initiative-charter': { title: 'مبادرة', start: '2026-01-01', end: '2026-12-31' }, 'options-analysis': { options: [['منصة موحدة', '', '', '', '']] } };
// فحص مانع واحد (تغطية المصفوفة) والباقي تنبيه: كثافة «المانع وحده» تعرض المانع وحده في القائمة
const CHECKS = capstoneChecks({ scope: 'project', models: Object.fromEntries(KEYS.map((k) => [k, MODELS[k]])), answers })
  .map((c) => ({ ...c, blocking: c.key === 'raci-cover' }));
// قاعدة الصفحة نفسها (Capstone.jsx shownChecks)
const shownOf = (density) => (density === 'blocking' ? CHECKS.filter((x) => x.blocking) : CHECKS);

const mapCount = (el, key) => { const c = el.querySelector(`[data-chapter="${key}"] .sp-check`); return c ? (c.textContent.match(/^(\d+) ملاحظات/) ? Number(RegExp.$1) : 1) : 0; };
const inside = (shown, s) => { const el = render(<ChapterChecks sections={SECTIONS} checks={shown} current={s.id} items={chapterCheckGroups(shown, s, SECTIONS)} />); return Number(el.querySelector('[data-chapter-checks]')?.getAttribute('data-chapter-checks') || 0); };
const expertOf = (shown) => render(<UIProvider><ExpertSpine sections={SECTIONS} checks={shown} canWrite={false} onSaved={() => {}} /></UIProvider>);
// سطر «فحص: كذا، وكذا» تحت الفصل (التصميم المعتمد 2026-12-26)، بدل الشارة وتلميحها
const expertKeys = (el, key) => { const c = el.querySelector(`[data-chapter="${key}"] [data-testid="chapter-checks-text"]`); return c ? c.textContent.replace(/^[^:]+: /, '').split('، ') : []; };

describe('ملاحظات التحسين من مصدر واحد: الصفحة والخط والفصل والخبير', () => {
  it.each(['all', 'blocking'])('كثافة %s: عدد الشارة في الخط = ما داخل الفصل = ما يراه الخبير على الفصل', (density) => {
    const shown = shownOf(density);
    const map = render(<Spine sections={SECTIONS} checks={shown} status="draft" onOpen={() => {}} />);
    const xp = expertOf(shown);
    for (const s of SECTIONS) {
      const want = chapterChecks(shown, s, SECTIONS);
      expect(mapCount(map, s.key), `الخط ${s.key}`).toBe(want.length);
      expect(inside(shown, s), `الفصل ${s.key}`).toBe(want.length);
      expect(expertKeys(xp, s.key), `الخبير ${s.key}`).toEqual(want.map((c) => c.title));
    }
  });
  it('الخبير لا يضع «فحص» على فصل لم يبدأ (كان checksOn وحده يضعه)', () => {
    const xp = expertOf(CHECKS);
    expect(CHECKS.find((c) => c.key === 'benefit-owner').ok).toBe(false);
    expect(expertKeys(xp, 'benefits-register')).toEqual([]);
    expect(expertKeys(xp, 'options-analysis')).toEqual([CHECKS.find((c) => c.key === 'do-nothing').title]);
  });
  it('كل فحص في قائمة الصفحة يجده المشارك داخل فصله (نشطًا أو منتظرًا)، بكثافة الصفحة نفسها', () => {
    for (const density of ['all', 'blocking']) {
      const shown = shownOf(density);
      for (const c of shown.filter((x) => !x.ok)) {
        const first = SECTIONS.find((s) => (CHECK_CHAPTERS[c.key] || []).includes(s.key));
        if (!first) continue;
        const g = chapterCheckGroups(shown, first, SECTIONS);
        expect([...g.active, ...g.waiting.map((w) => w.check)].map((x) => x.key), `${density} ${c.key}`).toContain(c.key);
      }
      // ولا يظهر في الخط ولا في الفصل فحص ليس في القائمة
      for (const s of SECTIONS) for (const c of chapterChecks(shown, s, SECTIONS)) expect(shown).toContain(c);
    }
  });
  it('فصل خارج طلب التعديل المفتوح: لا شارة في الخط ولا داخل الفصل ولا عند الخبير، والخادم يرسل علم outside للخبير بقاعدة المشارك', () => {
    const secs = SECTIONS.map((s) => (s.key === 'options-analysis' ? { ...s, outside: true } : s));
    expect(chapterChecks(CHECKS, SECTIONS.find((s) => s.key === 'options-analysis'), SECTIONS).length).toBeGreaterThan(0);
    const map = render(<Spine sections={secs} checks={CHECKS} status="returned" onOpen={() => {}} />);
    const xp = render(<UIProvider><ExpertSpine sections={secs} checks={CHECKS} canWrite={false} onSaved={() => {}} /></UIProvider>);
    expect(mapCount(map, 'options-analysis')).toBe(0);
    expect(expertKeys(xp, 'options-analysis')).toEqual([]);
    const api = read('supabase/functions/leaders-api/capstone.ts');
    // الثالثة شريحة الفصل بعد إجراء عليه (adminChapterSlice، المرحلة د) بالقاعدة نفسها
    expect(api.match(/\.\.\.outsideOf\((openReq|adminReq), x\.key\)/g)).toHaveLength(3);
    expect(api).toMatch(/c\?\.status === 'returned' \? openChangeRequestOf\(p\.id\) : Promise\.resolve\(null\),\n    c\?\.status === 'approved' \? coreUpdateFor/);
    expect(api).toMatch(/const adminReqP = later\(c\?\.status === 'returned' \? openChangeRequestOf\(p\.id\) : Promise\.resolve\(null\)\);/);
    expect(api).toMatch(/adminReqP\.then\(\(adminReq\) => withNoteBy\(/);
  });
  it('صفحة الوثيقة تمرر الفحوص المعروضة نفسها إلى الخط في مواضعه الثلاثة وإلى الفصل، وتفصيل القائمة بقاعدة الفصل', () => {
    const ui = read('leaders-app/src/screens/Capstone.jsx');
    expect(ui).not.toMatch(/<Spine[^>]*checks=\{d\.checks\}/);
    expect(ui.match(/<Spine [^>]*checks=\{shownChecks\}/g)).toHaveLength(3);
    expect(ui).toMatch(/checks: chapterCheckGroups\(shownChecks, d\.sections\.find\(\(x\) => x\.id === id\), d\.sections\)/);
    expect(ui).toMatch(/checkDetailAr\(x\.detail\) && <small>\{isoLtr\(checkDetailAr\(x\.detail\)\)\}<\/small>/);
    expect(ui).toContain('وكل فحص مفتوح يظهر داخل فصله حين تفتحه.');
    expect(ui).toContain('وكل منها يظهر داخل فصله حين تفتحه.');
    expect(ui).not.toMatch(/يظهر (أيضًا )?على فصله في الخط/);
    const admin = read('admin-app/src/screens/Capstones.jsx');
    expect(admin).toMatch(/chapterCheck\(chapterChecks\(checks, x, sections, CHECK_CHAPTERS\), st\)/);
  });
});

// ── 2) ترتيب الفصول: وثيقة بمستويات مختلفة ──
// النماذج بمواضعها في الإنتاج (capstone_sort بعد الترحيلات كلها)، وحقل مطلوب واحد يكفي للترتيب
const SORTS = [['initiative-charter', 'milestone', 'beginner', 10], ['options-analysis', 'impact', 'beginner', 20], ['value-for-money', 'impact', 'advanced', 25], ['wbs', 'milestone', 'intermediate', 30],
  ['milestone-register', 'milestone', 'beginner', 40], ['schedule', 'milestone', 'beginner', 45], ['cost-plan', 'milestone', 'beginner', 50], ['impact-report', 'impact', 'beginner', 55],
  ['portfolio-review', 'milestone', 'advanced', 56, ['portfolio']], ['governance', 'leadership', 'intermediate', 60], ['stakeholder-map', 'leadership', 'beginner', 70], ['raid', 'milestone', 'beginner', 80],
  ['stage-gate', 'milestone', 'intermediate', 85], ['theory-of-change', 'impact', 'beginner', 90], ['benefits-register', 'impact', 'beginner', 95], ['evidence-plan', 'impact', 'beginner', 100],
  ['procurement', 'milestone', 'intermediate', 105], ['change-sustain', 'leadership', 'beginner', 110], ['development-plan', 'leadership', 'intermediate', 120], ['transformation-story', 'leadership', 'beginner', 130]];
const CATALOG = SORTS.map(([key, dimension, min_level, capstone_sort, scopes = []], i) => ({ id: `id-${key}`, key, dimension, min_level, capstone_sort, scopes, sort: i, active: true, title_ar: `عنوان ${key}`, fields: [{ key: 'a', label: 'أ', type: 'textarea', required: true }] }));
// المعالم متوسط، والأثر تأسيسي (تقرير الإصدار الختامي فصل ختامي)، والقيادة احترافي
const MIXED = { milestone: 'intermediate', impact: 'beginner', leadership: 'advanced' };
// الفصول كما يرسلها الخادم (sectionView): بترتيب capstoneModels، والمستوى والختامي من القاعدة نفسها
const sectionsOf = (levels) => capstoneModels(CATALOG, levels, 'project').map((m) => ({ id: m.id, key: m.key, title: m.title_ar, dimension: m.dimension, level: levels[m.dimension], status: null, ...(isClosingChapter(m.key, levels[m.dimension]) ? { closing: true } : {}) }));

describe('ترتيب الفصول بوحدات المستوى: الخط والشريط والسابق والتالي والتصدير', () => {
  const secs = sectionsOf(MIXED);
  const keys = secs.map((s) => s.key);
  it('ترتيب الوثيقة يتبع الوحدات: فصول كل وحدة متتالية، والختامي آخرها', () => {
    expect(keys).toEqual(['initiative-charter', 'options-analysis', 'theory-of-change', 'wbs', 'schedule', 'milestone-register', 'stage-gate', 'cost-plan', 'procurement',
      'governance', 'stakeholder-map', 'raid', 'benefits-register', 'evidence-plan', 'change-sustain', 'development-plan', 'transformation-story', 'impact-report']);
    // الترتيب ثابت: إعادة ترتيب المرتب لا تغيّره
    expect(docOrder(secs, { level: (s) => s.level, closing: (s) => !!s.closing }).map((s) => s.key)).toEqual(keys);
    // والوحدات على الخط فصولها متتالية بالترتيب نفسه
    expect(unitsFor(secs).flatMap((u) => u.items).map((s) => s.key)).toEqual(keys);
  });
  it('الخط: الأرقام متصاعدة من 1 بلا قفز، والختامي بلا رقم في آخره', () => {
    const el = render(<Spine sections={secs} checks={[]} status="draft" onOpen={() => {}} />);
    const nodes = [...el.querySelectorAll('[data-chapter]')];
    expect(nodes.map((x) => x.getAttribute('data-chapter'))).toEqual(keys);
    const nums = nodes.map((x) => x.querySelector('.sp-t').textContent.match(/^(\d+)\. /)?.[1]).map((x) => (x ? Number(x) : null));
    const core = secs.filter((s) => !s.closing);
    expect(nums).toEqual([...core.map((_, i) => i + 1), ...secs.filter((s) => s.closing).map(() => null)]);
  });
  it('الشريط «الفصل N من M» والسابق والتالي يطابقان رقم الخط وجاريه', () => {
    const units = unitsFor(secs);
    const flat = units.flatMap((u) => u.items);
    const core = secs.filter((s) => !s.closing);
    flat.forEach((x, i) => {
      const pos = chapterPosition(secs, x.id);
      if (x.closing) { expect(pos.closing).toBe(true); return; }
      expect(pos.n, x.key).toBe(x.n);
      expect(whereOf(secs, x.id)).toMatch(new RegExp(`^الفصل ${x.n} من ${core.length}`));
      const nav = chapterNavOf(secs, x.id);
      expect(nav.prev?.key ?? null, `السابق ${x.key}`).toBe(i > 0 ? flat[i - 1].key : null);
      expect(nav.next?.key ?? null, `التالي ${x.key}`).toBe(i < flat.length - 1 ? flat[i + 1].key : null);
    });
  });
  it('خط الخبير بالأرقام والترتيب نفسيهما', () => {
    const el = render(<UIProvider><ExpertSpine sections={secs} checks={[]} canWrite={false} onSaved={() => {}} /></UIProvider>);
    const nodes = [...el.querySelectorAll('[data-chapter]')];
    expect(nodes.map((x) => x.getAttribute('data-chapter'))).toEqual(keys);
    const core = secs.filter((s) => !s.closing);
    core.forEach((s, i) => expect(el.querySelector(`[data-chapter="${s.key}"] .chl-n`).textContent, s.key).toBe(`${i + 1}`));
  });
  it('التصدير (ملف العمل) يطبع الفصول بالترتيب نفسه، والصفحات المجمّعة متجاورة فيه', () => {
    const joins = displayJoins(secs, MIXED);
    expect(joins).toEqual({ 'theory-of-change': 'options-analysis', 'evidence-plan': 'benefits-register' });
    const doc = { meta: { status: 'draft', initiative: 'مبادرة' }, summary: '', checks: [], sections: secs.map((s) => ({ key: s.key, title: s.title, dimension: s.dimension, ...(joins[s.key] ? { joins: joins[s.key] } : {}), ...(s.closing ? { closing: true } : {}), fields: [{ key: 'a', label: 'أ', type: 'textarea', value: `نص ${s.key}` }] })) };
    const { body } = capstoneReport(doc);
    const order = [...body.matchAll(/id="ch-([a-z-]+)"/g)].map((m) => m[1]).filter((k, i, a) => keys.includes(k) && a.indexOf(k) === i);
    expect(order).toEqual(keys);
  });
  // مواضع الإنتاج (capstone_sort بعد الترحيلات): تقرير الأثر 55 ويسبق فصول الناس والعمل، فكان يجرّ وحدة «ماذا تحقق» إلى وسط الوثيقة
  const PROD = [['initiative-charter', 'milestone', 10], ['options-analysis', 'impact', 20], ['theory-of-change', 'impact', 30], ['benefits-register', 'impact', 40], ['evidence-plan', 'impact', 50],
    ['impact-report', 'impact', 55], ['stakeholder-map', 'leadership', 60], ['wbs', 'milestone', 70], ['milestone-register', 'milestone', 80], ['schedule', 'milestone', 90], ['cost-plan', 'milestone', 100],
    ['governance', 'leadership', 120], ['raid', 'milestone', 130], ['stage-gate', 'milestone', 140], ['change-sustain', 'leadership', 150], ['development-plan', 'leadership', 160], ['transformation-story', 'leadership', 170]]
    .map(([key, dimension, capstone_sort]) => ({ id: `p-${key}`, key, dimension, min_level: 'beginner', capstone_sort, scopes: [], active: true, title_ar: `عنوان ${key}`, fields: [{ key: 'a', label: 'أ', type: 'textarea', required: true }] }));
  it.each(['beginner', 'intermediate'])('مستوى %s بمواضع الإنتاج: الوحدات بترتيب العدسة، و«ماذا تحقق» وخطة التطوير وقصة التحول آخر الوثيقة', (lv) => {
    const levels = { milestone: lv, impact: lv, leadership: lv };
    const order = capstoneModels(PROD, levels, 'project').map((m) => m.key);
    const lensUnits = LENS.units[lv];
    const unitIdx = (k) => lensUnits.findIndex((u) => u.chapters.includes(k));
    const idx = order.map(unitIdx);
    expect(idx, order.join(' ')).toEqual([...idx].sort((a, b) => a - b));
    expect(order.slice(-3).sort()).toEqual(['development-plan', 'impact-report', 'transformation-story']);
    // الخطة قبل الناس في التأسيسي، والعمل قبل الحوكمة في المتوسط، كما في العدسة
    expect(order.indexOf('schedule')).toBeLessThan(order.indexOf('raid'));
    expect(order.indexOf('wbs')).toBeLessThan(order.indexOf('governance'));
  });
  it('الاحترافي بلا وحدات: ترتيب capstone_sort كما كان', () => {
    const levels = { milestone: 'advanced', impact: 'advanced', leadership: 'advanced' };
    expect(capstoneModels(PROD, levels, 'project').map((m) => m.key)).toEqual(PROD.map((m) => m.key));
  });
  it('التأسيسي والمتوسط بمستوى واحد: الترتيب نفسه على الخط وفي الوثيقة', () => {
    for (const lv of ['beginner', 'intermediate', 'advanced']) {
      const s = sectionsOf({ milestone: lv, impact: lv, leadership: lv });
      expect(unitsFor(s).flatMap((u) => u.items).map((x) => x.key), lv).toEqual(s.map((x) => x.key));
      const n = unitsFor(s).flatMap((u) => u.items).filter((x) => !x.closing).map((x) => x.n);
      expect(n, lv).toEqual(n.map((_, i) => i + 1));
    }
  });
});
