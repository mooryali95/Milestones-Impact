// المرحلة 2 من تصور سهولة الاستخدام (2026-12-01): الخبير والجهة والتحقق.
// الخبير يبدأ بـ«مطلوب منك الآن» ثم «راجع»، والأرقام والكتاب بعد العمل؛ الجهة يبدأ بما ينتظر المنسق وأفعاله الثانوية في «المزيد»؛
// وحالة التحقق شارة بأيقونة ونص ولون حالة من --st-* بتباين 4.5 للنص و3 للأيقونة والحد.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const xp = readFileSync('leaders-app/src/screens/ExpertPortal.jsx', 'utf8');
const op = readFileSync('leaders-app/src/screens/OrgPortal.jsx', 'utf8');
const vf = readFileSync('leaders-app/src/screens/Verify.jsx', 'utf8');
const css = readFileSync('leaders-app/src/styles.css', 'utf8');
const st = readFileSync('shared/css/status.css', 'utf8');

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const tok = (name) => st.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))[1];

describe('بوابة الخبير: المطلوب أولًا', () => {
  const body = xp.slice(xp.lastIndexOf('<div className="page wide xpp" style='));
  it('«صندوقك» و«راجع» عنوانا القسمين، و«مطلوب منك الآن» لم يعد يكرر الصندوق', () => {
    expect(xp).toContain('id="xp-inbox">{XP_INBOX_AR.section} ');
    expect(xp).not.toContain('id="xp-triage"');
    // النص من labels.js (XP_QUEUE_AR.section = «راجع»، تصور لوحة الخبير المرحلة 1)
    expect(xp).toContain('id="xp-reviews">{XP_QUEUE_AR.section} ');
    expect(xp).toContain('<SectionRetry title={XP_QUEUE_AR.section}');
  });
  it('الترتيب: «يومك» ثم الصندوق ثم الطلبات ثم «راجع» ثم المرجع، والأرقام والشهادة والكتاب في قائمة الحساب', () => {
    const at = (s) => { const i = body.indexOf(s); expect(i, s).toBeGreaterThan(-1); return i; };
    expect(at('<TodayTiles')).toBeLessThan(at('data-testid="xp-inbox"'));
    expect(at('data-testid="xp-inbox"')).toBeLessThan(at('{offerSection(offers.urgent'));
    expect(at('{offerSection(offers.urgent')).toBeLessThan(at('<AdvisorReviews'));
    // ما لا يستعجل من العروض تحت القرارات (6 ساعات، splitOffers)
    expect(at('<AdvisorReviews')).toBeLessThan(at('{offerSection(offers.later'));
    expect(at('{offerSection(offers.later')).toBeLessThan(at('className="xpp-refs"'));
    // المرحلة 2 من تصور لوحة الخبير: الأرقام والشهادة والكتاب في قائمة الحساب بالترويسة لا في جسم اللوحة
    expect(at('{headActions}')).toBeLessThan(at('<TodayTiles'));
    const menu = xp.slice(xp.indexOf('<AccountMenu theme'), xp.indexOf('</AccountMenu>'));
    for (const s of ['{kpis}', 'onClick={certificate}', 'XP_ACCOUNT_AR.book']) expect(menu, s).toContain(s);
    expect(xp).toContain('<div className="xpp-kpis">');
  });
});

describe('لوحة الجهة: ما ينتظر المنسق أولًا', () => {
  it('أفعال الرأس الثانوية في «المزيد» ولا تُحذف', () => {
    const at = op.indexOf('<details className="op-more"');
    expect(at).toBeGreaterThan(-1);
    const more = op.slice(at, op.indexOf('</details>', at));
    expect(more).toContain('<summary');
    for (const s of ["goTo('op-dl-h')", "goTo('op-people-h')", 'setPrefs(true)']) expect(more, s).toContain(s);
    // تقرير الجهة والتنزيل الموحد في «التنزيل والتقارير» (تنظيم 2026-12-02)، وExcel المحلي اندمج في الموحد (قرار المالك 2026-12-12)
    const dl = op.slice(op.indexOf('data-testid="org-downloads"'));
    for (const s of ['printReport', '<ParticipantsDownload']) expect(dl, s).toContain(s);
  });
  it('ما ينتظر المنسق قبل الأرقام والخرائط', () => {
    const body = op.slice(op.indexOf('<div className="page op"'));
    expect(body.indexOf('<RatersAwaiting')).toBeLessThan(body.indexOf('className="op-kpis"'));
    expect(body.indexOf('<NeedsYou')).toBeLessThan(body.indexOf('className="op-kpis"'));
  });
});

describe('التحقق: شارة بأيقونة ونص', () => {
  const TONE = { valid: 'ok', registered: 'ok', suspended: 'warn', revoked: 'bad', invalid: 'bad', missing: 'bad', replaced: 'info', withheld: 'info' };
  it('كل حالة لها نبرة وأيقونة نصية، والأيقونة مخفية عن قارئ الشاشة', () => {
    for (const [k, t] of Object.entries(TONE)) expect(vf, k).toMatch(new RegExp(`${k}: \\{ tone: '${t}', icon: '[^']+' \\}`));
    expect(vf).toContain('<i aria-hidden="true">{');
  });
  it('ألوان الشارة من --st-* وحدها', () => {
    for (const t of ['ok', 'warn', 'bad', 'info']) expect(css).toMatch(new RegExp(`\\.vf-state\\.t-${t} \\{[^}]*background: var\\(--st-${t}-bg\\)`));
    const block = css.split('\n').filter((l) => l.startsWith('.vf-state')).join('\n');
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
  it('التباين: النص 4.5 والحد والأيقونة 3 على خلفية الحالة', () => {
    const text = { ok: 'st-ok-text', warn: 'st-warn-text', bad: 'st-bad', info: 'st-info' };
    const mark = { ok: 'st-ok', warn: 'st-warn-text', bad: 'st-bad', info: 'st-info' };
    for (const t of Object.keys(text)) {
      expect(ratio(tok(text[t]), tok(`st-${t}-bg`)), t).toBeGreaterThanOrEqual(4.5);
      expect(ratio(tok(mark[t]), tok(`st-${t}-bg`)), t).toBeGreaterThanOrEqual(3);
      expect(css).toMatch(new RegExp(`\\.vf-state\\.t-${t} \\{[^}]*color: var\\(--${text[t]}\\)[^}]*border-color: var\\(--${mark[t]}\\)`));
    }
  });
});

describe('طلب التعديل بلا ملاحظة', () => {
  it('الإرسال نفسه يرفض الإعادة بملاحظة فارغة، لا الزر المعطل وحده', () => {
    expect(xp).toContain("if (status === 'returned' && !f.feedback.trim()) { say(RETURN_NEEDS_NOTE_AR, true); return; }");
  });
});

describe('التحقق: حالة غير معروفة لا تُسقط الصفحة', () => {
  it('الشارة تقع على نبرة محايدة إذا أرسل الخادم حالة ليست في الجدول', () => {
    expect(vf).toMatch(/BADGE\[k\]\s*\|\|/);
  });
});
