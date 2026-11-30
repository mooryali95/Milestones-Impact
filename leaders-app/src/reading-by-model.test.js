// H12/NEW-2/H8/NUM-1: قائمة القراءة حسب النموذج، وسطر السقف، وجدول القارئ، وتنسيق الأرقام
import { describe, expect, it } from 'vitest';
import { fmtNum, readCapAr, readerTable, readingByModel, readingList } from '../../supabase/functions/leaders-api/model-review.js';
import { columnKind } from '../../supabase/functions/leaders-api/doc-quality.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const sub = (id, pid, key, at, extra = {}) => ({ id, participant_id: pid, status: 'submitted', submitted_at: at, participants: { full_name: pid }, learning_models: { key, title_ar: key, capstone_sort: key === 'b' ? 1 : 2 }, ...extra });

describe('readingByModel', () => {
  const items = [sub('1', 'p1', 'a', '2026-11-03'), sub('2', 'p2', 'a', '2026-11-01'), sub('3', 'p1', 'b', '2026-11-02'), sub('4', 'p2', 'a', '2026-11-05', { status: 'reviewed' })];
  it('groups by model, oldest first, ordered by capstone_sort', () => {
    const m = readingByModel(items);
    expect(m.map((x) => x.key)).toEqual(['b', 'a']);
    expect(m[1].items.map((x) => x.id)).toEqual(['2', '1']);
  });
  it('counts the same as by participant', () => {
    const n = readingList(items).groups.reduce((s, g) => s + g.items.length, 0);
    expect(readingByModel(items).reduce((s, m) => s + m.items.length, 0)).toBe(n);
  });
});

describe('readCapAr', () => {
  it('is null when all shown', () => { expect(readCapAr(5, 5)).toBe(null); expect(readCapAr(5, undefined)).toBe(null); });
  it('says shown of total', () => { expect(readCapAr(200, 1234)).toContain('يظهر 200 من 1,234'); });
});

describe('fmtNum', () => {
  it('groups thousands with latin digits', () => {
    expect(fmtNum(1500000)).toBe('1,500,000');
    expect(fmtNum('٢٥٠٠٠')).toBe('25,000');
    expect(fmtNum('12,500.5')).toBe('12,500.5');
  });
  it('leaves text and empty alone', () => { expect(fmtNum('غير محدد')).toBe('غير محدد'); expect(fmtNum('')).toBe(''); });
});

describe('readerTable', () => {
  const f = { type: 'table', columns: ['البند', 'التكلفة (ريال)', 'مخفي'], cols_view: [0, 1], col_labels: ['البند المعروض'] };
  it('uses field columns, labels, view, and formats amounts', () => {
    const t = readerTable(f, [['أجهزة', '250000', 'x'], ['', '', ''], ['تدريب', '', '']], columnKind);
    expect(t.head).toEqual(['البند المعروض', 'التكلفة (ريال)']);
    expect(t.rows).toEqual([['أجهزة', '250,000'], ['تدريب', '']]);
  });
  it('is null for non-table fields', () => { expect(readerTable({ type: 'textarea' }, 'x')).toBe(null); });
});

describe('server reading query', () => {
  const src = readFileSync(join(__dirname, '../../supabase/functions/leaders-api/advisor.ts'), 'utf8');
  const body = src.slice(src.indexOf('export async function reviews'), src.indexOf('export async function review('));
  it('reads submitted only with an exact total, no silent 200', () => {
    expect(body).toContain("eq('status', 'submitted').order('submitted_at', { ascending: true }).limit(READ_CAP)");
    expect(body).toContain("count: 'exact'");
    expect(body).toContain('pending_total');
    expect(body).not.toContain('limit(200)');
  });
});
