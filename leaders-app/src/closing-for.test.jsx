// closing_for (تصور رحلة السبرنتات 2026-12-22): تقرير الأثر وقصة التحول بعد التنفيذ للتأسيسي وحده (الافتراض)، أو لكل المستويات.
// المستويات الثلاثة بالاتجاهين على القواعد الصافية، وشاشة الإعداد. المسار كاملًا في supabase/functions/leaders-api/closing_for_test.ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CAPSTONE_DEFAULTS, capstoneConfig, capstoneModels, capstoneSettingsDiff, CLOSING_CHAPTERS, closingEditable, closingExcluded, closingLevel, closingLock, closingOpened,
  closingState, docMinutes, isClosingChapter, trackProject,
} from '../../supabase/functions/leaders-api/capstone.js';
import { applyPreset, CAPSTONE_PRESETS } from '../../supabase/functions/leaders-api/doc-loop.js';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';

const ALL = capstoneConfig({ closing_for: 'all' });
const DEF = capstoneConfig(null);
const day = (s) => Date.parse(`${s}T00:00:00Z`);
const END = day('2027-03-27');
const model = (key, dimension, capstone_sort) => ({ id: key, key, title_ar: key, dimension, min_level: 'beginner', active: true, capstone_sort, scopes: [], fields: [{ key: 'a', label: 'أ', type: 'textarea' }] });
// قصة التحول قبل المخاطر في الترتيب الخام، فيُرى أن الختامي وحده ينتقل إلى الآخر
const MODELS = [model('initiative-charter', 'milestone', 10), model('impact-report', 'impact', 20), model('transformation-story', 'leadership', 30), model('raid', 'milestone', 100)];
const levels = (l) => ({ milestone: l, impact: l, leadership: l });

describe('الإعداد', () => {
  it('الافتراض للتأسيسي وحده، ويُخزَّن all وحده، والقيمة المجهولة هي الافتراض', () => {
    expect(CAPSTONE_DEFAULTS.closing_for).toBe('beginner');
    for (const raw of [null, {}, { closing_for: 'x' }, { closing_for: true }, { closing_for: 'beginner' }]) {
      expect(capstoneConfig(raw).closing_for).toBe('beginner');
      expect(capstoneSettingsDiff(raw)).toEqual({});
    }
    expect(capstoneSettingsDiff({ closing_for: 'all' })).toEqual({ closing_for: 'all' });
  });
  it('القوالب الجاهزة لا تمس الاختيار', () => {
    for (const p of CAPSTONE_PRESETS) expect(applyPreset(ALL, p.key).closing_for).toBe('all');
  });
  it('قالب السبرنتات يكتب القيمة نفسها التي يقرؤها الإعداد', () => {
    expect(String(sprintProgram)).toContain("closing_for: 'all'");
  });
});

describe.each(['beginner', 'intermediate', 'advanced'])('المستوى %s', (level) => {
  it.each([['الافتراض', DEF, level === 'beginner'], ['بلا إعداد', null, level === 'beginner'], ['لكل المستويات', ALL, true]])('%s: قاعدة واحدة في كل دالة', (_n, cfg, on) => {
    for (const k of CLOSING_CHAPTERS) {
      expect(isClosingChapter(k, level, cfg)).toBe(on);
      expect(closingExcluded(k, level, null, cfg)).toBe(on);
      expect(closingExcluded(k, level, 'approved', cfg)).toBe(false);
      expect(closingState(k, level, END, day('2027-03-01'), null, cfg)).toEqual(on ? { deferred: true, opens_at: '2027-03-14' } : { deferred: false, opens_at: null });
      expect(closingState(k, level, END, day('2027-03-14'), null, cfg).deferred).toBe(false);
      expect(closingState(k, level, null, Date.now(), 'draft', cfg).deferred).toBe(on);
      expect(closingState(k, level, null, Date.now(), 'approved', cfg).deferred).toBe(false);
      expect(closingLock(k, level, null, Date.now(), 'draft', cfg) !== null).toBe(on);
      expect(closingLock(k, level, null, Date.now(), 'approved', cfg)).toBeNull();
      expect(closingEditable(k, level, 'approved', cfg)).toBe(on);
      expect(closingEditable(k, level, 'submitted', cfg)).toBe(false);
      expect(closingEditable(k, level, 'approved', { ...(cfg || {}), post_approval_edits: 'off' })).toBe(false);
    }
    // فصل الجوهر لا يصير ختاميًا في أي إعداد
    expect(isClosingChapter('raid', level, cfg)).toBe(false);
    expect(closingState('raid', level, null, Date.now(), 'draft', cfg).deferred).toBe(false);
    expect(closingEditable('raid', level, 'approved', cfg)).toBe(false);
  });
  it('الترتيب والوقت وبطاقة المسار والتنبيه', () => {
    const lv = levels(level), base = level === 'beginner';
    const keys = (cfg) => capstoneModels(MODELS, lv, 'project', null, cfg).map((m) => m.key);
    expect(keys(ALL).slice(-2)).toEqual([...CLOSING_CHAPTERS]);
    expect(keys(DEF)).toEqual(capstoneModels(MODELS, lv, 'project').map((m) => m.key));
    if (base) expect(keys(ALL)).toEqual(keys(DEF));
    const min = (cfg) => docMinutes(MODELS, lv, 'project', null, null, null, Date.now(), cfg);
    expect(min(DEF)).toBe(docMinutes(MODELS, lv, 'project', null, null, null));
    expect(min(ALL)).toBe(min(DEF) / (base ? 1 : 2));
    const card = (cfg) => trackProject(MODELS, lv, 'project', null, null, cfg);
    expect([card(ALL).chapters, card(ALL).closing]).toEqual([2, 2]);
    expect(card(ALL).text).toContain('فصلين وفصلين ختاميين بعد التنفيذ');
    expect([card(DEF).chapters, card(DEF).closing]).toEqual(base ? [2, 2] : [4, 0]);
    const open = (cfg) => closingOpened(MODELS, lv, END, day('2027-03-20'), 'draft', cfg).map((m) => m.key);
    expect(open(ALL)).toEqual([...CLOSING_CHAPTERS]);
    expect(open(DEF)).toEqual(base ? [...CLOSING_CHAPTERS] : []);
    expect(closingOpened(MODELS, lv, END, day('2027-03-01'), 'draft', ALL)).toEqual([]);
  });
});

it('closingLevel: مستوى المشارك كما هو في الافتراض، وقاعدة التأسيسي للجميع مع all', () => {
  expect(['beginner', 'intermediate', 'advanced', null].map((l) => closingLevel(l, DEF))).toEqual(['beginner', 'intermediate', 'advanced', null]);
  expect(['beginner', 'advanced'].map((l) => closingLevel(l, ALL))).toEqual(['beginner', 'beginner']);
});

describe('شاشة إعداد الوثيقة', () => {
  const src = readFileSync('admin-app/src/screens/CapstoneSettings.jsx', 'utf8');
  it('اختيار واحد بنصه', () => {
    expect(src).toContain('label="تقرير الأثر وقصة التحول بعد التنفيذ"');
    expect(src).toContain("{ beginner: 'للتأسيسي وحده', all: 'لكل المستويات' }");
    expect(src).toContain('data-testid="closing-for"');
  });
});
