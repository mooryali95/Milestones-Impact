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
  });
  it('ما يهمه قبل المقارنة، والتنبيه نفسه أيًّا كان عدد المقيّمين', () => {
    const [few, many] = [false, true].map((gap_firm) => html(report({ gap_firm, gap_firm_min: 5 }), 'participant'));
    expect(few).toBe(many);
    expect(few.indexOf('نقطة عمياء محتملة')).toBeLessThan(few.indexOf('أنت والآخرون'));
    expect(few).toContain('لا نتيجة مؤكدة');
    expect(html(report({ gap_firm: false, gap_firm_min: 5 }), 'advisor')).toContain('فرق يستحق النقاش');
  });
  it('المشارك لا يقرأ كم أرسل ولا من ضُمّ، ولو وصلت الأعداد إلى الشاشة', () => {
    const t = text(html(report({ items: [{ id: 'x', text: 'يفوّض القرار', self: 4, cells: { manager: { avg: 3 } }, na: 2 }] }), 'participant'));
    expect(t).not.toMatch(/أرسل \d|وأرسل|لم يستطع الحكم|أصحاب المصلحة/);
    const joined = report({ columns: [{ key: 'peer', label_ar: 'الزملاء', joined: true }], dims: [{ dimension: 'milestone', self: 4, cells: { peer: { avg: 3 } }, prev: null }] });
    // يُقال مرة واحدة فوق القائمة، لا في كل سطر
    expect(text(html(joined, 'participant')).match(/رقم «زملاؤك» قد يضم مجموعة أصغر/g)).toHaveLength(1);
    // المدير مستثنى من وعد السرية صراحة: تقديره معروض باسم دوره
    expect(text(html(joined, 'participant'))).toContain('تقدير مديرك يظهر باسم دوره');
    expect(text(html(report(), 'advisor'))).toContain('وقد لا تدخل تقديراتها في «كل المقيّمين»');
  });
  it('دون الحد لا تقرير، والمستشار والإدارة على جدولهما', () => {
    const none = html(report({ releasable: false, need: 2 }), 'participant');
    expect(none).toContain('لا تقرير لهذه الموجة');
    expect(text(none)).not.toMatch(/\d/);
    expect(html(report({ releasable: false, need: 2 }), 'advisor')).toContain('ينقص 2');
    expect(html({ releasable: false }, 'participant')).toContain('لا تقرير لهذه الموجة');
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
    expect(readFileSync(join(ROOT, 'leaders-app/src/App.jsx'), 'utf8')).toMatch(/<Legal \/><LegalGuide \/>/);
  });
});
