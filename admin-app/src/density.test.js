// المرحلة 5 من تصور الهاتف (الكثافة والمعمارية): حراسة البنية دون حذف أي وظيفة
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

describe('الكثافة على الهاتف', () => {
  it('القائمة الموحدة: كل السياقات السبعة باقية، وعلى الهاتف وحده تُطوى خلف «المزيد»', () => {
    const side = src('./Sidebar.jsx');
    const css = src('./mobile-ui.css');
    for (const k of ['contacts', 'leaders', 'matrix', 'planner', 'sspdf', 'visits', 'ecosystem']) expect(side + src('./leaders-tabs.js'), k).toMatch(new RegExp(`\\['${k}', |data-ctx="${k}"`));
    expect(side).toMatch(/\{phoneUi && !board && \(\s*<nav className="side-bottom"/);
    expect(side).toMatch(/className=\{`la-nav-toggle[^`]*`\} aria-expanded=\{open\} aria-controls="la-nav"/);
    expect(css).toContain(':root[data-mobile-ui="on"] .adm-side .side-menu { display: none; }');
    expect(css).toContain(':root[data-mobile-ui="on"] .adm-side.is-open .side-menu { display: block;');
  });
  it('نموذج الجهة: في طبقة الهاتف الأساسيات أولًا والنادرة مطوية، وخارجها الترتيب القديم بلا طي', () => {
    const f = src('./screens/OrgForm.jsx');
    expect(f).toContain('? <>{secCoord}{secInvite}{secProgram}{secAdvisor}{secIdentity}{secContract}{secCompanion}{secNudges}{secCert}</>');
    expect(f).toContain(': <>{secIdentity}{secNudges}{secCompanion}{secCert}{secProgram}{secAdvisor}{secContract}{secInvite}{secCoord}</>}');
    expect(f).toMatch(/\{phoneUi\n\s*\? <>\{secCoord\}/);
    expect(f).toMatch(/if \(!fold\) return <section className="of-sec"><h4>\{title\}<\/h4>\{children\}<\/section>;/);
    expect((f.match(/<Fold fold=\{phoneUi\} title=/g) || []).length).toBe(5);
    expect(f).toMatch(/force=\{foldErr\('contract'\)\}/);
    expect(f).toMatch(/const shown = open \|\| force;/);
  });
  it('البرنامج والدفعة لجهة قائمة للقراءة برابط ملف الدفعة', () => {
    const f = src('./screens/OrgForm.jsx');
    expect(f).toContain('للقراءة، ويُحرَّر من ملف الدفعة');
    expect(f).toContain('افتح ملف الدفعة');
  });
});
