// المرحلة 3 (اللغة والتوحيد): لا نص إنجليزي ظاهر في واجهتي القادة والإدارة إلا اسمًا معلّمًا بـ lang="en"
// أو علامة أو اسم خدمة أو صيغة ملف من القائمة أدناه. أسماء الأطر الثلاثة بالعربية قرار المالك (ق5)، فتبقى
// الأسماء الحالية معلّمة بـ lang="en" حتى يقرّها، ولا تُخترع لها ترجمة هنا.
// الفحص على النص المكتوب في JSX مباشرة؛ النصوص المبنية في متغيرات لها فحوصها الخاصة أدناه.
import { describe, expect, it } from 'vitest';
import { parse } from '@babel/parser';

const SOURCES = {
  ...import.meta.glob(['./**/*.jsx', '!./**/*.test.jsx'], { query: '?raw', import: 'default', eager: true }),
  ...Object.fromEntries(Object.entries(import.meta.glob(['../../admin-app/src/**/*.jsx', '!../../admin-app/src/**/*.test.jsx'], { query: '?raw', import: 'default', eager: true }))),
};

// علامات وأسماء خدمات ومعايير وصيغ ملفات واختصارات تقنية تُكتب بحروفها حيث تُذكر
const ALLOWED = new Set([
  'Milestone', 'Impact', 'Google', 'LinkedIn', 'PDF', 'CSV', 'Excel', 'ZIP', 'Word', 'PNG', 'SVG', 'Creem', 'Apple', 'Pay',
  'Supabase', 'Cloudflare', 'R2', 'Resend', 'Cal.com', 'Calendly', 'Slack', 'Anthropic', 'Brier', 'PMBOK', 'PRINCE2',
  'leaders.sunkvalue.com', 'sunkvalue.com', 'matrix.sunkvalue.com', 'MI-LDR-2026-XXXXXX', 'Ctrl', 'Enter', 'Esc',
  'ANTHROPIC_API_KEY', 'Vault', 'Jacobson', 'Truax', 'Kirkpatrick', 'RCI', 'dz', 'TOTP', 'OTP', 'Authenticator', 'Authy',
  '1Password', 'USD', 'SUS', 'UTM', 'JavaScript', 'sql', 'migrate.yml', 'leaders-api', 'in', 'K', 'HTML', 'Chelune', 'D18',
  'mi.sunkvalue.com', 'slices.json', 'wp-login.php', 'env',
]);

function englishTexts(src, file) {
  const ast = parse(src, { sourceType: 'module', plugins: ['jsx'] });
  const out = [];
  const visit = (n, en) => {
    if (!n || typeof n.type !== 'string') return;
    let inEn = en;
    // bdi: رمز أو رقم يُعرض بحروفه (بصمة وثيقة، رقم شهادة)، لا جملة
    if (n.type === 'JSXElement') inEn = en || n.openingElement.name?.name === 'bdi' || n.openingElement.attributes.some((a) => a.name?.name === 'lang' && a.value?.value === 'en');
    // اسم إطار بالإنجليزية من DIMENSIONS (short) أو مصطلح بالإنجليزية (en) يُعرض في JSX: يلزمه lang="en"
    if (n.type === 'JSXExpressionContainer' && !inEn && n.expression?.type?.endsWith('MemberExpression') && ['short', 'en'].includes(n.expression.property?.name)) {
      out.push(`${file}:${n.loc.start.line}: {…${n.expression.property.name}}`);
    }
    if (n.type === 'JSXText' && !inEn) {
      const words = n.value.match(/[A-Za-z0-9][A-Za-z0-9._'/-]*[A-Za-z0-9]|[A-Za-z]/g) || [];
      const bad = words.filter((w) => /[A-Za-z]/.test(w) && !ALLOWED.has(w) && !w.startsWith('supabase/') && !/^\/[\w.-]+/.test(w) && !/^\.\w+$/.test(w));
      if (bad.length) out.push(`${file}:${n.loc.start.line}: ${bad.join(' ')}`);
    }
    for (const k of Object.keys(n)) {
      if (k === 'loc') continue;
      const v = n[k];
      if (Array.isArray(v)) v.forEach((c) => visit(c, inEn));
      else if (v && typeof v.type === 'string') visit(v, inEn);
    }
  };
  visit(ast.program, false);
  return out;
}

describe('المرحلة 3: لا نص إنجليزي ظاهر', () => {
  it('يجد الفاحص النص الإنجليزي ويستثني المعلّم بـ lang="en"', () => {
    expect(englishTexts('const a = <p>Hello <b>مرحبًا</b></p>;', 'x')).toHaveLength(1);
    expect(englishTexts('const a = <p lang="en">Hello <b>World</b></p>;', 'x')).toEqual([]);
    expect(englishTexts('const a = <p>حساب Google</p>;', 'x')).toEqual([]);
    expect(englishTexts('const a = <p>{d.short}</p>;', 'x')).toHaveLength(1);
    expect(englishTexts('const a = <p><span lang="en">{d?.short}</span></p>;', 'x')).toEqual([]);
  });

  it('كل نص JSX في التطبيقين عربي أو اسم معلّم أو مسموح', () => {
    const found = Object.entries(SOURCES).flatMap(([f, src]) => englishTexts(src, f));
    expect(found).toEqual([]);
  });

  it('أسماء الأطر الثلاثة بالإنجليزية معلّمة بـ lang="en" حتى يقرّ المالك أسماءها العربية (ق5)', () => {
    const org = SOURCES['./screens/OrgPortal.jsx'];
    expect(org).toMatch(/<b lang="en">\{en\}<\/b>/);
    expect(org).toMatch(/<b lang="en">\{DIMS\.find/);
    expect(org).toMatch(/<th key=\{k\} scope="col" lang="en">\{en\}<\/th>/);
  });
});
