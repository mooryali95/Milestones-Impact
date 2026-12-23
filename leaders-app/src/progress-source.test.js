// توحيد المصدر (المرحلة 1 من تصور توحيد التقدم 2026-12-03): الحلقة = المنسق = الملخص المحفوظ = مدخل تنبيه التأخر = focus
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { journeyProgress } from '../../supabase/functions/leaders-api/logic.js';
import { focusProgress } from '../../supabase/functions/leaders-api/focus.js';
import { ringPercent, stagePercent } from './participant-next.js';
import { summarize } from './last-journey.js';

const journey = [
  { key: 'a', title_ar: 'أ', phase: 'qualification', status: 'done', done: 3, total: 3 },
  { key: 'b', title_ar: 'ب', phase: 'qualification', status: 'active', done: 3, total: 5 },
  { key: 'c', title_ar: 'ج', phase: 'qualification', status: 'locked', done: 0, total: 4 },
  { key: 't', title_ar: 'م', phase: 'qualification', lane: 'track', status: 'active', done: 1, total: 2 },
];
const src = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('مصدر واحد لنسبة الرحلة', () => {
  it('الحلقة والملخص المحفوظ وfocus تساوي journeyProgress الذي يرسله الخادم في me.progress', () => {
    const me = { journey, progress: journeyProgress(journey) };
    expect(me.progress).toBe(53);
    expect(ringPercent(me)).toBe(me.progress);
    expect(summarize(me).progress).toBe(me.progress);
    expect(focusProgress(journey).journey).toBe(me.progress);
  });
  it('stagePercent بديل عند غياب رقم الخادم فقط، ولا يزيد على journeyProgress', () => {
    expect(ringPercent({ journey })).toBe(stagePercent(journey));
    expect(journeyProgress(journey)).toBeGreaterThanOrEqual(stagePercent(journey));
  });
  it('الشاشة والمنسق والتنبيه يقرؤون الحقل نفسه', () => {
    const j = src('./screens/Journey.jsx');
    expect(j).toMatch(/<Ring value=\{ringPercent\(me\)\} \/>/);
    expect(j).not.toMatch(/stagePercent\(/);
    expect(j).toMatch(/<InitiativeNow progress=\{me\.progress\}/);
    expect(src('../../supabase/functions/leaders-api/coordinator.ts')).toMatch(/progressBy\[r\.id\] = v \? v\.progress : j\.progress/);
    expect(src('../../supabase/functions/leaders-api/participant.ts')).toMatch(/progress: journeyProgress\(journey\)/);
  });
});
