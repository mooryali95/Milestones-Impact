// المصدر الواحد (تصور تبويبات الإدارة 2026-11-24، المرحلة أ): كل مكوّن مجال يُرسم من شاشة واحدة بالضبط،
// و«نظرة عامة» لا ترسم مكوّن مجال آخر أبدًا؛ تقرأ حكمه سطرًا في شريط «يحتاج انتباهك»
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = join(__dirname, 'screens');
const screens = readdirSync(DIR).filter((f) => f.endsWith('.jsx')).map((f) => [f, readFileSync(join(DIR, f), 'utf8')]);
const rendering = (tag) => screens.filter(([, src]) => new RegExp(`<${tag}[\\s/>]`).test(src)).map(([f]) => f);

// المكوّن ← الشاشة الوحيدة التي ترسمه
const DOMAIN = {
  OpsHealthCard: 'MailCenter.jsx',
  Readiness: 'PlatformHealth.jsx',
  OrgsReadiness: 'PlatformHealth.jsx',
  PlatformChecks: 'PlatformHealth.jsx',
  SystemState: 'PlatformHealth.jsx',
  DemoCard: 'PlatformHealth.jsx',
  CohortPulse: 'ProgramsBoard.jsx',
};

describe('المصدر الواحد لمكوّنات المجال', () => {
  it('ما خرج من الرئيسية له بيت واحد', () => {
    expect(rendering('CohortBoard')).toEqual(['Analytics.jsx']);
    // ما ينتظر قرار كل خبير في سطره من صفحة الخبراء
    expect(readdirSync(DIR).filter((f) => readFileSync(join(DIR, f), 'utf8').includes("'admin.expert-backlog'"))).toEqual(['Experts.jsx']);
    expect(rendering('Inbox')).toEqual(['Waiting.jsx']);
    expect(rendering('BulkApprove')).toContain('HomeStage.jsx');
  });
  for (const [tag, home] of Object.entries(DOMAIN)) {
    it(`${tag} تُرسمه ${home} وحدها`, () => expect(rendering(tag)).toEqual([home]));
  }
  it('«نظرة عامة» لا تستورد مكوّن مجال ولا طابور المتطلبات ولا نبض الدفعات', () => {
    const src = readFileSync(join(DIR, 'Overview.jsx'), 'utf8');
    for (const x of [...Object.keys(DOMAIN), 'ReqQueue', 'Pulse', 'HealthBadge', 'PlatformHealth']) expect(src, x).not.toMatch(new RegExp(`<${x}[\\s/>]`));
    expect(src).not.toMatch(/from '\.\.\/OpsHealth\.jsx'/);
    expect(src).not.toMatch(/DemoLinks/);
  });
  it('نبض الدفعات (admin.today › pulse) يُرسم في مكان واحد: البرامج والدفعات، ولا يضيع من اللوحة', () => {
    const users = screens.filter(([, src]) => /\bt\.pulse\b/.test(src)).map(([f]) => f);
    expect(users).toEqual(['CohortPulse.jsx']);
    expect(rendering('CohortPulse')).toEqual(['ProgramsBoard.jsx']);
  });
});

// المرحلة 8 (اعتماد المالك): «ما يحتاج انتباهك» يقرأ المصدرين عبر attentionRows، وعدد المتوقفين من matrix.js لا من شاشة المصفوفة
describe('المرحلة 8: النظرة العامة تقرأ ولا تعيد الحساب', () => {
  const src = readFileSync(join(DIR, 'Overview.jsx'), 'utf8');
  it('لا تستورد من شاشة المصفوفة، ولا تحسب التوقف بنفسها', () => {
    expect(src).not.toMatch(/from '\.\/Matrix\.jsx'/);
    expect(src).not.toMatch(/\b(isIdle|idleRegs|idleDays)\b/);
    expect(src).not.toMatch(/\b14\b/);
    expect(src).toMatch(/idleCount/);
  });
  it('لا تطلب list-regs ولا ترسم أسماء المصفوفة', () => {
    expect(src).not.toMatch(/list-regs/);
    expect(src).not.toMatch(/\battention\(/);
  });
  it('الصندوق لا يُدمج بغيره: attentionRows لا يقرأ inbox', () => {
    expect(src).toMatch(/attentionRows\(exceptionRows\(/);
    expect(src).not.toMatch(/attentionRows\([^)]*inbox/);
  });
});

// قاموس الأرقام (تصور لوحة الإدارة 2026-12-14، المرحلة 1): «المسجلون» و«معتمدون» و«بدؤوا» و«في البرنامج» و«بانتظار اعتماد القبول»
// و«بانتظار قرار إداري» تُحسب في الخادم وحده (metrics.js)، والشاشات الأربع تقرأ metrics من الرد ولا تعدّ
describe('قاموس الأرقام: لا يُحسب رقم منه في الواجهة', () => {
  const SRC = join(__dirname);
  const files = [['screens/Overview.jsx'], ['screens/Insight.jsx'], ['screens/Analytics.jsx'], ['screens/Impact.jsx'], ['screens/ImpactStage.jsx'], ['screens/ImpactMeasure.jsx'], ['screens/ImpactRules.jsx'], ['impact-rules.js'], ['impact-view.js'], ['today.js'], ['MetricInfo.jsx'], ['screens/OverviewBoard.jsx']]
    .map(([f]) => [f, readFileSync(join(SRC, f), 'utf8')]);
  // كل طريق قديم لعدّ هذه الأرقام: الحالات المخزنة، ومرحلة الانتظار في الخط، وعدد المشاركين في الأثر، ودوال القاموس نفسها
  const FORBIDDEN = [
    /by_status\??\.?\[?'?(placed|enrolled|pending_approval|completed)/, /\bst\(\s*'(placed|enrolled|pending_approval|completed)'/, /IN_PROGRAM\.(reduce|filter|map)/, /\bt\.waiting\b/, /counts\?*\.participants/,
    /\bmetricsOf\b/, /\bmetricsBy\b/, /\bMETRICS\b(?!_)/, /IN_PROGRAM\.reduce/, /APPROVED_STATUSES/, /by_program/,
  ];
  for (const [f, src] of files) {
    it(`${f} لا يعدّ أرقام القاموس`, () => { for (const re of FORBIDDEN) expect(src, `${f}: ${re}`).not.toMatch(re); });
  }
  it('الشاشات الأربع تقرأ أرقام القاموس من الرد وتعرض تعريفها', () => {
    for (const [f, src] of files.filter(([f]) => /Insight|Analytics|Impact\.jsx/.test(f))) {
      expect(src, f).toMatch(/metricValue\([^)]*metrics/);
      expect(src, f).toMatch(/<Metric(Label|Info) k="/);
    }
    // تعريفات الأرقام أسفل صفحة «الأثر والتحليل» لكل تبويباتها، مرة واحدة
    expect(rendering('MetricsGlossary')).toEqual(['Impact.jsx']);
    expect(files.find(([f]) => f === 'today.js')[1]).toMatch(/o\.metrics/);
  });
  it('لا شاشة أخرى تستورد دوال الحساب من metrics.js', () => {
    const users = screens.filter(([, src]) => /leaders-api\/metrics\.js/.test(src)).map(([f]) => f);
    expect(users).toEqual([]);
  });
});
