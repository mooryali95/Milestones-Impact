// المرحلة 5 من تصور الهاتف (الكثافة والمعمارية): حراسة البنية دون حذف أي وظيفة
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

describe('الكثافة على الهاتف', () => {
  it('شريط السياق: كل السياقات السبعة باقية، وزر توسيع يطويها على الهاتف وحده', () => {
    const app = src('./App.jsx');
    const css = src('./admin.css');
    for (const k of ['contacts', 'leaders', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem']) expect(app).toContain(`['${k}', `);
    expect(app).toMatch(/className="ctx-more" aria-expanded=\{ctxOpen\}/);
    expect(css).toMatch(/\.ctx-bar:not\(\.open\) > \.ctx-tab:not\(\.active\) \{ display: none; \}/);
    expect(css).toMatch(/^\.ctx-more \{ display: none;/m);
  });
  it('نموذج الجهة: الأساسيات أولًا، والنادرة مطوية ومحتواها باقٍ، وتُفتح عند الخطأ', () => {
    const f = src('./screens/OrgForm.jsx');
    const order = ['<h4>بيانات الجهة</h4>', '<h4>منسق الجهة</h4>', '<h4>الدعوة والانتساب</h4>', '<h4>البرنامج والدفعة', 'title="الهوية"', 'title="العقد والقيمة"', 'title="المرافق الذكي"', 'title="شهادة الجهة"'];
    const at = order.map((s) => f.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(f).toMatch(/force=\{foldErr\('contract'\)\}/);
    expect(f).toMatch(/const shown = open \|\| force;/);
  });
  it('البرنامج والدفعة لجهة قائمة للقراءة برابط ملف الدفعة', () => {
    const f = src('./screens/OrgForm.jsx');
    expect(f).toContain('للقراءة، ويُحرَّر من ملف الدفعة');
    expect(f).toContain('افتح ملف الدفعة');
  });
});
