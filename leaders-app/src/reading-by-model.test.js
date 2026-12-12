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

describe('readingList oldest (بوابة الخبير): ترتيب واحد، الأطول انتظارًا أولًا', () => {
  const items = [sub('1', 'p1', 'a', '2026-11-03'), sub('2', 'p2', 'a', '2026-11-01'), sub('3', 'p1', 'b', '2026-11-02'), sub('5', 'p3', 'initiative-charter', '2026-11-04'), sub('6', 'p4', 'initiative-charter', '2026-10-30')];
  it('groups by their oldest waiting item, items and gates ascending', () => {
    const { groups, gates } = readingList(items, undefined, 'oldest');
    expect(groups.map((g) => g.id)).toEqual(['p2', 'p1']);
    expect(groups[1].items.map((x) => x.id)).toEqual(['3', '1']);
    expect(groups[1].first).toBe('2026-11-02');
    expect(groups[1].last).toBe('2026-11-03');
    expect(gates.map((x) => x.id)).toEqual(['6', '5']);
  });
  it('the default (admin handbook) stays newest first', () => {
    expect(readingList(items).groups.map((g) => g.id)).toEqual(['p1', 'p2']);
  });
});

describe('readCapAr', () => {
  it('is null when all shown', () => { expect(readCapAr(5, 5)).toBe(null); expect(readCapAr(5, undefined)).toBe(null); });
  it('says shown of total, honestly per list with its own cap (المرحلة 3: سقفان منفصلان)', () => {
    const read = readCapAr(200, 1234);
    expect(read).toContain('يظهر أقدم 200 من 1,234 تسليمًا للقراءة');
    expect(read).toBe(readCapAr(200, 1234, 'read'));
    expect(read).not.toContain('حين تقرأ ما فوقه');
    // البطاقات والوثائق صفحات الطابور: لا تشارك القراءة سقفها، والباقي يُحمَّل بـ«اعرض المزيد»
    const gates = readCapAr(100, 140, 'gates');
    expect(gates).toContain('يظهر 100 من 140 قرارًا');
    expect(gates).toContain('اعرض المزيد');
    expect(gates).not.toContain('بين البطاقات وما للقراءة');
  });
  it('names test accounts in the total so the header (counted) and the line agree', () => {
    expect(readCapAr(200, 230, 'read', 4)).toContain('منها 4 في حسابات اختبار لا تُعدّ');
    expect(readCapAr(200, 230, 'read', 0)).not.toContain('اختبار');
  });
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
  const body = src.slice(src.indexOf('export async function reviews'), src.indexOf('async function cohortsOfPeople'));
  it('reads submitted only with exact totals per list, no silent 200 (المرحلة 3: سقفان منفصلان)', () => {
    // القراءة بسقفها وحدها، بلا البطاقة
    expect(body).toContain(".order('submitted_at', { ascending: true }).limit(READ_CAP)");
    expect(body).toContain("not('model_id', 'in'");
    // الطابور صفحات بإزاحة وعدد دقيق لكل نوع
    expect(body).toContain("count: 'exact'");
    expect(body).toContain('gates_total');
    expect(body).toContain('read_total');
    expect(body).toContain('capstones_total');
    expect(body).toContain('mergeQueuePage');
    expect(body).not.toContain('limit(200)');
  });
  it('subtracts team-owned inside the query, and sends a light list', () => {
    expect(body).toContain("review_owner.is.null,review_owner.not.eq.team");
    const sel = /REVIEW_LIST_SEL = '([^']+)'/.exec(src)[1];
    expect(sel).not.toContain('answers');
    expect(sel).not.toContain('fields');
    expect(sel).toContain('is_test');
  });
});
