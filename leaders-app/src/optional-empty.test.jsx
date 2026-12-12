// البند 2 (2026-12-11): الحقل الاختياري الفارغ يُقال إنه «اختياري، لم يُكتب» عند الخبير، والمطلوب الفارغ يبقى «·»
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AnswerVal, isOptionalField, OPTIONAL_EMPTY_AR } from './screens/ModelAnswers.jsx';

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
  it('المطلوب الفارغ يبقى «·»، والمكتوب يظهر كما هو', () => {
    expect(html({ key: 'a', type: 'text', required: true }, '')).toBe('·');
    expect(html({ key: 'a', type: 'text', required: false }, 'نص')).toBe('نص');
  });
});
