// شكل صفحات القراءة (تصور «شكل يناسب كل صفحة»، المرحلة 4أ): تقرير 360 أسطر، واسم القسم كما يُعرض، والوثائق لا يُمس ملفها
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Report360 from '../../src/lib/Report360.jsx';
import { sectionLabel } from './screens/BookText.jsx';

const ROOT = join(__dirname, '../..');
const report = (o = {}) => ({
  releasable: true, response: { invited: 8, submitted: 7 }, scale: ['نادرًا', '', '', '', 'دائمًا'], gap_points: 0.5,
  columns: [{ key: 'manager', label_ar: 'المدير المباشر', n: 1 }, { key: 'peer', label_ar: 'الزملاء ومن ضُمّ إليهم', n: 5, merged: ['أصحاب المصلحة'] }, { key: 'all', label_ar: 'كل المقيّمين', n: 6 }],
  dims: [{ dimension: 'milestone', self: 4, cells: { manager: { avg: 3 }, peer: null, all: { avg: 3.46 } }, prev: null }],
  items: [], strengths: [], blind: [{ id: 'x', text: 'يفوّض القرار', self: 4.5, others: 3.2, spread: null }], top: [], bottom: [], comments: {}, ...o,
});
const html = (r, audience) => renderToStaticMarkup(React.createElement(Report360, { data: { report: r, cycle: { wave: 't1' } }, audience }));
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('تقرير 360 للمشارك', () => {
  it('أسطر بلا جدول: «أنت 4 مديرك 3»، ومن لم يبلغ حد الإخفاء لا يظهر في السطر', () => {
    const h = html(report(), 'participant');
    expect(h).not.toContain('<table');
    // الصفحة عنوانها h1 «تقريرك»، فأقسام التقرير h2 تحته بلا قفز
    expect(h.match(/<h[1-6]/)[0]).toBe('<h2');
    expect(text(h)).toMatch(/أنت 4 مديرك 3 الجميع 3\.5/);
    expect(h.slice(h.indexOf('أنت والآخرون'), h.indexOf('ما قالوه'))).not.toContain('ضُمّ إليهم');
    expect(text(h)).toContain('ضُمّ «أصحاب المصلحة» لأنه دون حد الإخفاء');
  });
  it('ما يهمه قبل المقارنة، والتنبيه حين يقل المقيّمون', () => {
    const h = html(report({ gap_firm: false, gap_firm_min: 5 }), 'participant');
    expect(h.indexOf('فرق يستحق النقاش: تقديرك أعلى')).toBeLessThan(h.indexOf('أنت والآخرون'));
    expect(h).toContain('لا نتيجة مؤكدة');
    expect(h).not.toContain('نقطة عمياء');
  });
  it('دون الحد لا تقرير، والمستشار والإدارة على جدولهما', () => {
    expect(html(report({ releasable: false, need: 2 }), 'participant')).toContain('ينقص 2');
    expect(html(report(), 'advisor')).toContain('<table');
  });
});

describe('الكتاب والوثائق', () => {
  it('اسم القسم بلا وسم المستوى ورقم الظهور، والأقواس التي من العنوان تبقى', () => {
    expect(sectionLabel('تركيزك في هذا الإطار · للتأسيسي فقط')).toBe('تركيزك في هذا الإطار');
    expect(sectionLabel('إعادة التعريف (2)')).toBe('إعادة التعريف');
    expect(sectionLabel('القيمة المكتسبة (EVM)')).toBe('القيمة المكتسبة (EVM)');
    expect(sectionLabel(null)).toBe('');
  });
  it('معينات القراءة في ملف مستقل: Legal.jsx تُحسب عليه بصمة الموافقة', () => {
    expect(readFileSync(join(ROOT, 'leaders-app/src/screens/Legal.jsx'), 'utf8')).not.toMatch(/LegalGuide|في هذه الصفحة/);
    expect(readFileSync(join(ROOT, 'leaders-app/src/App.jsx'), 'utf8')).toMatch(/<Legal \/><Suspense fallback=\{null\}><LegalGuide \/><\/Suspense>/);
  });
});
