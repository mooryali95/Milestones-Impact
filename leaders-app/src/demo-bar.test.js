// الحساب التجريبي، المرحلة 1 من تصوره (2026-11-19): شارة «حساب تجريبي» وأدوات التخطي، ووسم المرحلة المتخطاة، ومعاينة
// الشهادة بعلامة «نموذج للعرض». المنطق الخالص هنا، والخادم في demo_skip_test.ts، والمتصفح في e2e/leaders-demo-skip.spec.js.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { demoBarState } from './DemoBar.jsx';
import { certificateHtml, SAMPLE_STAMP_AR } from '../../src/lib/brand/certificate.js';
import { DEMO_BADGE_LINE_AR, DEMO_FOR_SHOW_AR, DEMO_NAME_AR, DEMO_NOT_REAL_AR, DEMO_RESTART_AR, DEMO_RESTART_ASK_AR, DEMO_RESTART_ASK_SHARED_AR, DEMO_SAMPLE_AR, DEMO_SHARED_LINE_AR, DEMO_SKIPPED_AR, DEMO_TRACKING_NOTE_AR } from '../../supabase/functions/leaders-api/demo-stage.js';

// الشرطتان المتوسطة والطويلة برمزيهما، فلا يحملهما هذا الملف نفسه
const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const item = (code, status) => ({ id: code, code, status });
const me = (over = {}) => ({
  profile: { approved: true },
  journey: [
    { key: 'profile', title_ar: 'الملف الشخصي', status: 'done', items: [item('P-INFO', 'done')] },
    { key: 'assessment', title_ar: 'تحديد المستوى', status: 'done', items: [item('A-DONE', 'done')] },
    { key: 'training', title_ar: 'التدريب', status: 'active', items: [] },
    { key: 'ojt', title_ar: 'التوجيه على رأس العمل', status: 'locked', items: [] },
    { key: 'ask', title_ar: 'اسأل خبيرًا', status: 'available', lane: 'service', items: [] },
  ],
  ...over,
});

describe('شريط الحساب التجريبي', () => {
  it('في الرحلة: الزر يتخطى المرحلة الحالية باسمها، و«افتح كل المراحل» ما بقيت مقفلة', () => {
    const s = demoBarState(me());
    expect([s.target.kind, s.target.title, s.canOpenAll, s.allOpen]).toEqual(['stage', 'التدريب', true, false]);
  });
  it('قبل الرحلة: الملف ثم القياس واعتماد المسار، ولا «افتح كل المراحل» قبل الاعتماد', () => {
    const fresh = me({ profile: { approved: false }, journey: [{ key: 'profile', title_ar: 'الملف الشخصي', status: 'active', items: [item('P-INFO', 'pending')] }, { key: 'assessment', title_ar: 'تحديد المستوى', status: 'locked', items: [item('A-DONE', 'pending')] }] });
    expect([demoBarState(fresh).target.kind, demoBarState(fresh).target.title, demoBarState(fresh).canOpenAll]).toEqual(['profile', 'الملف الشخصي', false]);
    fresh.journey[0].items[0].status = 'done';
    expect([demoBarState(fresh).target.kind, demoBarState(fresh).target.title, demoBarState(fresh).canOpenAll]).toEqual(['assessment', 'القياس واعتماد المسار', false]);
  });
  it('بعد فتح الكل لا يبقى زره، وبعد تخطي الكل لا يبقى زر التخطي (الخدمة لا تُتخطى)', () => {
    const open = me();
    open.journey[3].status = 'active';
    expect([demoBarState(open).canOpenAll, demoBarState(open).allOpen]).toEqual([false, true]);
    for (const s of open.journey) if (s.lane !== 'service') s.status = 'done';
    expect(demoBarState(open).target.kind).toBe('none');
  });
  it('النصوص: الاسم الموحد والسطور، بلا شرطة طويلة أو متوسطة', () => {
    expect([DEMO_NAME_AR, DEMO_BADGE_LINE_AR, DEMO_SKIPPED_AR, DEMO_SAMPLE_AR, SAMPLE_STAMP_AR]).toEqual(['حساب تجريبي', 'ما تفعله هنا لا يُحسب', 'تم تخطيها للعرض', 'نموذج للعرض', 'نموذج للعرض']);
    for (const t of [DEMO_NAME_AR, DEMO_BADGE_LINE_AR, DEMO_SHARED_LINE_AR, DEMO_SKIPPED_AR, DEMO_NOT_REAL_AR, read('./DemoBar.jsx')]) expect(t).not.toMatch(DASH);
  });
  it('المصدر: الشارة لكل جلسة للحساب التجريبي (من اللوحة أو برابط)، ولا زر يغلقها، والوسم للحساب التجريبي وحده', () => {
    const app = read('./App.jsx');
    expect(app).toContain("{me?.participant?.is_demo && <DemoBar me={me} shared={demoShared} onUpdate={accept} onRestart={() => go('home')} />}");
    expect(app).not.toContain('DemoSharedBar');
    const bar = read('./DemoBar.jsx');
    expect(bar).not.toMatch(/إغلاق|إخفاء|onClose|dismiss/);
    // «أعد من البداية» بتأكيد في الشريط قبل الطلب، ولا يخرج من الجلسة
    expect(bar).toContain("onClick={() => run('demo.restart')}");
    expect(bar).toContain('data-testid="demo-restart-ask"');
    expect(bar).not.toMatch(/logout|signOut|session\.clear/);
    expect([DEMO_RESTART_AR, DEMO_FOR_SHOW_AR]).toEqual(['أعد من البداية', 'للعرض']);
    for (const t of [DEMO_RESTART_ASK_AR, DEMO_RESTART_ASK_SHARED_AR, DEMO_TRACKING_NOTE_AR]) expect(t).not.toMatch(DASH);
    expect(DEMO_RESTART_ASK_SHARED_AR).toContain('لك ولكل من يجرّبه الآن');
    // متابعة الأثر: تُفتح للحساب التجريبي في شاشة المبادرة، والشاشة تسمها «للعرض» حين يقول الخادم إنها محاكاة
    expect(read('./screens/Capstone.jsx')).toMatch(/\{\(done \|\| me\.participant\.is_demo\) && <Row id="tracking" .*<Tracking owner=\{me\.participant\.id\}/);
    const tr = read('./screens/Tracking.jsx');
    expect(tr).toContain('{d.simulated ? <span className="chip demo-skip" data-testid="tracking-demo">{DEMO_FOR_SHOW_AR}</span> : <span className="mg-cap">بعد الاعتماد</span>}');
    expect(bar).toContain("run('demo.skip-stage')");
    expect(bar).toContain("run('demo.open-all')");
    const journey = read('./screens/Journey.jsx');
    expect(journey).toContain('stage.skipped ? (demo ? <span className="chip demo-skip" data-testid="stage-skipped-demo">{DEMO_SKIPPED_AR}</span> : <span className="chip ok">أُعفيت منها</span>)');
    // في سطر «ملخصك وشهاداتك» الذي لا يظهر إلا لمن فُتحت رحلته
    expect(journey).toMatch(/const summaryRow = opened && \([\s\S]{0,400}\{participant\.is_demo && <DemoCertificateCard \/>\}/);
    // الشريط ثابت تحت الترويسة ولا يُطبع
    const css = read('./styles.css');
    expect(css).toContain('#root > .demo-bar { position: sticky; top: var(--topbar-h, 0px); z-index: 17; }');
  });
});

describe('معاينة الشهادة «نموذج للعرض»', () => {
  const snap = { name_ar: 'مشارك تجريبي', name_en: null, program_ar: 'برنامج القادة', program_en: 'Leaders Program', issued_at: '2026-11-21T08:00:00Z', start: '2026-11-01', end: '2026-12-31', signatories: [], kind: 'completion_success' };
  it('النموذج: العلامة ظاهرة، ولا رقم تسلسلي ولا رابط تحقق ولا رمز QR ولا زر LinkedIn', () => {
    const html = certificateHtml({ ...snap, serial: null, verify_url: null, sample: true }, '');
    expect(html).toContain('<div class="status"><span>نموذج للعرض</span></div>');
    expect(html).toContain('نموذج للعرض، بلا رقم');
    expect(html).toContain('لا رابط تحقق لهذا النموذج');
    expect(html).toContain('نموذج للعرض، لا يثبت إتمام البرنامج');
    expect(html).not.toMatch(/MI-LDR-/);
    expect(html).not.toContain('class="qr"');
    expect(html).not.toContain('data-act="linkedin"');
    expect(html).not.toContain('/v/');
    expect(html).not.toContain('null');
  });
  it('الشهادة الحقيقية كما كانت: رقمها ورابط تحققها ورمزها، بلا علامة النموذج', () => {
    const html = certificateHtml({ ...snap, serial: 'MI-LDR-2026-ABCDEF', verify_url: 'https://leaders.example/v/MI-LDR-2026-ABCDEF' }, '<svg id="qr"></svg>');
    expect(html).toContain('<dd class="ltr">MI-LDR-2026-ABCDEF</dd>');
    expect(html).toContain('leaders.example/v/MI-LDR-2026-ABCDEF');
    expect(html).toContain('<div class="qr"><svg id="qr"></svg></div>');
    expect(html).toContain('data-act="linkedin"');
    expect(html).not.toContain('نموذج للعرض');
  });
});

// مستوى الحساب التجريبي (تصور «اعرض كما يراه» 2026-11-30، المرحلة 1): الشارة و«غيّر المستوى» بتأكيد في الشريط
describe('مستوى الحساب التجريبي في الشريط', () => {
  it('الشارة: المستوى المعتمد ثم الدفعة، والعام بلا دفعة، وبلا مستوى معتمد الدفعة وحدها', async () => {
    const { demoBarBadge } = await import('./DemoBar.jsx');
    const beginner = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
    expect(demoBarBadge({ participant: { demo_levels: beginner }, cohort: { name: 'سفراء' } })).toBe('تأسيسي، دفعة «سفراء»');
    expect(demoBarBadge({ participant: { demo_levels: beginner }, cohort: null })).toBe('تأسيسي');
    expect(demoBarBadge({ participant: { demo_levels: {} }, cohort: { name: 'سفراء' } })).toBe('دفعة «سفراء»');
    expect(demoBarBadge({})).toBe('');
  });
  it('المصدر: «غيّر المستوى» يطلب demo.set-level بعد تأكيد في الشريط نفسه، ولا يخرج من الجلسة', () => {
    const bar = read('./DemoBar.jsx');
    expect(bar).toContain('data-testid="demo-level-ask"');
    expect(bar).toContain("run('demo.set-level', { level })");
    expect(bar).not.toMatch(DASH);
  });
});
