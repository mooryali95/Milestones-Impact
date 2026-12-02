// المرحلة 0 من تصور صفحة المبادرات (اعتمدها المالك 2026-12-02): صدق الأرقام وطابور الأقدم أولًا
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { capSort, CapTruncated } from './screens/Capstones.jsx';

describe('ترتيب القائمة', () => {
  it('طابور المراجعة بلا فرز مختار: الأقدم تسليمًا أولًا', () => expect(capSort({ view: 'submitted' })).toBe('at'));
  it('اختيار المدير مقدَّم دائمًا', () => expect(capSort({ view: 'submitted', sort: '-ready' })).toBe('-ready'));
  it('بقية العروض بترتيب الخادم', () => { expect(capSort({ view: 'all' })).toBe(''); expect(capSort({})).toBe(''); });
});

describe('القص المعلن', () => {
  it('التنبيه يذكر السقف والعدد الحقيقي', () => {
    const html = renderToStaticMarkup(<CapTruncated cap={300} total={1000} />);
    expect(html).toContain('300'); expect(html).toContain('1000'); expect(html).toContain('جزئية');
  });
  // المرحلة 1أ: القائمة على الخادم (initiative-list.ts) والغلاف adminList يبقي الرد القديم؛ العد من المجموعة كاملة بصفحات حتى تنفد
  it('الخادم يعيد العد الحقيقي وعلامة القص، ولا يجلب البريد في القائمة', () => {
    const cap = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
    expect(cap.slice(cap.indexOf('export async function adminList'), cap.indexOf('export async function liveFor'))).toContain("listInitiatives({ kind: 'admin' }, b)");
    const src = readFileSync('supabase/functions/leaders-api/initiative-list.ts', 'utf8');
    const body = src.slice(src.indexOf('export async function listInitiatives'), src.indexOf('// الفلاتر في سطر التدقيق'));
    expect(body).toMatch(/cap: CAPSTONE_LIST_CAP, truncated: hits\.length > page\.length, total: hits\.length/);
    expect(body).not.toMatch(/\bemail\b/);
    expect(src.match(/const P_COLS = '([^']+)'/)[1]).not.toMatch(/\bemail\b/);
    expect(src).toMatch(/all\(\(f, t\) => listed\(db\.from\('participants'\)\.select\(P_COLS\)\)\.order\('id'\)\.range\(f, t\)/);
  });
});
