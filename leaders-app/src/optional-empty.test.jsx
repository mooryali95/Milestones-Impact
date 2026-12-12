// البند 2 (2026-12-11): الحقل الاختياري الفارغ يُقال إنه «اختياري، لم يُكتب» عند الخبير، والمطلوب الفارغ «لم يُكتب» (N3) لا «·»
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnswerVal, isOptionalField, OPTIONAL_EMPTY_AR } from './screens/ModelAnswers.jsx';
import { NOT_WRITTEN_AR } from '../../supabase/functions/leaders-api/labels.js';

const html = (field, value) => renderToStaticMarkup(<AnswerVal field={field} value={value} />);

describe('الحقل الاختياري الفارغ في عرض الخبير', () => {
  it('اختياري في تعريفه أو «تعمّق إن شئت»', () => {
    expect(isOptionalField({ required: false })).toBe(true);
    expect(isOptionalField({ deepen_after: '2026-11-30T00:00:00Z' })).toBe(true);
    expect(isOptionalField({ required: true })).toBe(false);
    expect(isOptionalField({})).toBe(false);
  });
  it('نص وجدول فارغان اختياريان: «اختياري، لم يُكتب»', () => {
    expect(html({ key: 'a', type: 'textarea', required: false }, '')).toContain(OPTIONAL_EMPTY_AR);
    expect(html({ key: 't', type: 'table', columns: ['أ', 'ب'], required: false }, [])).toContain(OPTIONAL_EMPTY_AR);
  });
  it('المطلوب الفارغ «لم يُكتب» لا «·»، والمكتوب يظهر كما هو', () => {
    expect(html({ key: 'a', type: 'text', required: true }, '')).toContain(NOT_WRITTEN_AR);
    expect(html({ key: 'a', type: 'text', required: true }, '')).not.toContain('·');
    expect(isOptionalField({ required: true, deepen: true })).toBe(true);
    expect(html({ key: 'a', type: 'text', required: false }, 'نص')).toBe('نص');
  });
  it('خانة جدول فارغة «لم يُكتب» لا «·» (معيار القبول، N3)', () => {
    const out = html({ key: 'deliverables', type: 'table', columns: ['المخرج', 'معيار القبول'], required: true }, [['تقرير', '']]);
    expect(out).toContain('تقرير');
    expect(out).toContain(NOT_WRITTEN_AR);
    expect(out).not.toMatch(/<td>·<\/td>/);
  });
});
