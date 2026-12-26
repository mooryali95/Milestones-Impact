// @vitest-environment jsdom
// حارس المرحلة 5 من تقرير خبراء وثيقة المبادرة (الحلقة المنهجية، اعتمد المالك توصياتها 2026-12-05):
//   «تطور وثيقتك» من أول تقديم لا من خط الأساس المجمّد، ونمو القائد من القياس بجواره للقراءة وحدها، ومراسي القيادة للتأسيسي
//   على ما تُظهره خطة التطوير، وخطة التطوير موصولة بالقياس والمتابعة، والتقييم الذاتي الاختياري خلف إعداد مطفأ، وقيمة الجهة
//   تقديرًا متحفظًا، وقوالب الإعداد الجاهزة، ومدة المراجعة المعلنة خلف إعداد مطفأ. كل نص ومنطق من doc-loop.js وحده.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import { RubricLevels } from '../../shared/ui/RubricLevels.jsx';
import { RubricLevels as RubricLevelsFromForm } from '../../shared/ui/DecisionForm.jsx';
import {
  applyPreset, CAPSTONE_PRESETS, cleanSelfScores, devPlanHint, DEV_PLAN_FIELD, leaderGrowthAr, ORG_VALUE_AR, orgValueLineAr, PRACTICE_AR, PRACTICE_MAX,
  presetOf, REVIEW_DAYS_AR, SELF_AR, selfGapView, selfLevelAr, workDaysAr,
} from '../../supabase/functions/leaders-api/doc-loop.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff, RUBRIC, rubricFor } from '../../supabase/functions/leaders-api/capstone.js';
import { capstoneStage, expectLineAr } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { evolutionLineAr, evolutionView, firstSubmitAssessment, growthView, JOURNEY_AR } from '../../supabase/functions/leaders-api/capstone-journey.js';
import { cleanUpdate, isMonetary, portfolioOutcomes, trackingSummary, verifiedValue } from '../../supabase/functions/leaders-api/tracking.js';
import { EXPORT_TABLES } from '../../supabase/functions/leaders-api/privacy.js';
import { MIGRATIONS, MIGRATION_GATES } from '../../supabase/functions/leaders-api/migrations.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const NO_DASH = /[—–]/;

// ── «تطور وثيقتك» من أول تقديم ──
const V = (id, version, kind, at) => ({ id, version, kind, created_at: at });
const A = (id, version_id, decision, scores, at, kind = 'expert') => ({ id, version_id, kind, decision, scores, created_at: at, rubric: [{ key: 'strategy', title: 'الاتساق' }, { key: 'value', title: 'القيمة' }] });
const VERSIONS = [V('b', 1, 'baseline', '2026-10-01T00:00:00Z'), V('s1', 2, 'submit', '2026-11-01T00:00:00Z'), V('s2', 3, 'submit', '2026-11-20T00:00:00Z'), V('ap', 4, 'approve', '2026-11-25T00:00:00Z')];

describe('«تطور وثيقتك» من أول تقديم', () => {
  it('الاسم والسطر من الجدول الواحد، وخط الأساس ونموه باقيان للفريق', () => {
    expect(JOURNEY_AR.growth).toBe('تطور وثيقتك');
    expect(JOURNEY_AR.staffGrowth).toBe('النمو منذ خط الأساس');
    expect(JOURNEY_AR.growthCols[1]).toBe('عند أول تقييم');
    for (const t of [JOURNEY_AR.growth, JOURNEY_AR.growthNote, JOURNEY_AR.growthEmpty]) expect(t).not.toMatch(NO_DASH);
  });
  it('خط الأساس الفارغ لا يكون مرساة المشارك: أول حكم على نسخة لا تسبق أول تقديم', () => {
    const as = [A('x0', 'b', 'baseline', { strategy: 1, value: 1 }, '2026-10-02T00:00:00Z'), A('x1', 's2', 'accept', { strategy: 3, value: 2 }, '2026-11-22T00:00:00Z'),
      A('x2', 's2', 'rescore', { strategy: 4, value: 2 }, '2026-11-24T00:00:00Z', 'appeal')];
    expect(firstSubmitAssessment(VERSIONS, as).id).toBe('x1');
    const g = growthView({ versions: VERSIONS, assessments: as }, 'participant', 'first_submit');
    expect(g.dims.map((d) => d.trend)).toEqual(['up', 'same']);
    // خط الأساس كما كان للفريق
    expect(growthView({ versions: VERSIONS, assessments: as }, 'staff').dims[0].from_n).toBe(1);
  });
  it('حكم واحد بلا «تطور» في المستويات، والسطر بالتواريخ والجولات والفصول التي تغيّرت', () => {
    const as = [A('x1', 's2', 'accept', { strategy: 3, value: 2 }, '2026-11-22T00:00:00Z')];
    const e = evolutionView({ versions: VERSIONS, assessments: as, changed: 3, approvedAt: '2026-11-25T00:00:00Z' });
    expect(e.levels).toBeNull();
    expect(e.rounds).toBe(1);
    expect(e.line_ar).toBe('قدّمتها أول مرة في 1 نوفمبر 2026، ثم حسّنتها مرة واحدة، وتغيّر فيها 3 فصول، واعتُمدت في 25 نوفمبر 2026.');
    expect(evolutionLineAr({ first_at: '2026-11-01', rounds: 0, changed: 0 })).toBe('قدّمتها أول مرة في 1 نوفمبر 2026، ولم تُعد للتحسين.');
    expect(evolutionView({ versions: [VERSIONS[0]], assessments: [] })).toBeNull();
  });
  it('الخادم: التطور بعد الاعتماد وحده من اللقطتين، ونمو القائد من ملخص القياس نفسه، وشاشة المشارك تعرضهما', () => {
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect(ts).toMatch(/approved \? evolutionFor\(participantId, src/);
    expect(ts).toMatch(/I\.participantSummary\(rows\[participantId\]\)/);
    expect(ts).toMatch(/growth_later: !approved && submitted, leader/);
    const ui = read('leaders-app/src/screens/Capstone.jsx');
    expect(ui).toMatch(/data-testid="journey-evolution"/);
    expect(ui).toMatch(/data-testid="journey-leader"/);
  });
});

describe('نمو القائد من القياس للقراءة وحدها', () => {
  it('المؤشر قبل وبعد، والحكم بتذبذب القياس، وبلا ملخص لا سطر', () => {
    expect(leaderGrowthAr({ before: 52.5, after: 68, reliable: 'up' })).toEqual({ line: 'مؤشرك العام في الأطر الثلاثة: 52.5 في البداية، و68 في القياس البعدي.', verdict: 'تقدّم أكبر من تذبذب القياس الطبيعي.', trend: 'up' });
    expect(leaderGrowthAr({ before: 60, after: 61, reliable: 'flat' }).verdict).toBe('الفرق في حدود تذبذب القياس الطبيعي.');
    expect(leaderGrowthAr({ before: 60, after: 40, reliable: 'down' }).verdict).toContain('مستشارك');
    expect(leaderGrowthAr(null)).toBeNull();
    expect(leaderGrowthAr({ before: null, after: 50 })).toBeNull();
  });
});

describe('مراسي القيادة للتأسيسي', () => {
  it('المستويان 3 و4 على خطة التطوير قبل التنفيذ، و«قصة التحول» للمتقدم والمتوسط كما هي', () => {
    const lead = RUBRIC.find((r) => r.key === 'leadership');
    expect(lead.levels.beginner[2]).toContain('خطة تطوير بسلوك أسبوعي لأضعف جدارتين');
    expect(lead.levels.beginner[3]).toMatch(/ملاحظات صادقة.*تبنيه ليقود بعدك/);
    expect(lead.levels.beginner.join(' ')).not.toContain('قصة تحول');
    expect(lead.anchors[3]).toContain('قصة تحول');
    expect(rubricFor({ leadership: 'beginner' }).find((r) => r.key === 'leadership').anchors[3]).toBe(lead.levels.beginner[3]);
  });
});

describe('خطة التطوير موصولة بالقياس والمتابعة', () => {
  it('أضعف جدارتين بلا أرقام، وأقل من خليتين لا اقتراح', () => {
    const h = devPlanHint({ milestone: { knowledge: 60, skill: 40, behavior: 70 }, leadership: { knowledge: 55, skill: 80, behavior: 35 }, bogus: { knowledge: 1 } });
    expect(h.cells.map((c) => c.title)).toEqual(['الممارسة في تمكين القائد', 'المواقف في إدارة المشروعات']);
    expect(h.line_ar).not.toMatch(/\d/);
    expect(devPlanHint({ impact: { knowledge: 50 } })).toBeNull();
    expect(DEV_PLAN_FIELD).toEqual({ chapter: 'development-plan', field: 'competencies' });
    expect(read('supabase/functions/leaders-api/participant.ts')).toMatch(/m\.key === DEV_PLAN_FIELD\.chapter \? devPlanHintFor\(p\.id\) : null[\s\S]*m\.key === DEV_PLAN_FIELD\.chapter \? \{ dev_hint: devHint \}/);
    expect(read('leaders-app/src/screens/Models.jsx')).toMatch(/data-testid="dev-hint"/);
  });
  it('سطر الممارسة في نقطتي المراجعة وحدهما، واختياري، ومقصوص بسقفه', () => {
    const plan = { milestones: [], benefits: [] };
    const long = 'م'.repeat(PRACTICE_MAX + 50);
    expect(cleanUpdate(plan, { narrative: 'ما تغيّر في الجهة فعلًا: فريق التشغيل صار يقرر وحده في مواعيد الصيانة', practice: long }, 'd90').practice.length).toBe(PRACTICE_MAX);
    expect(cleanUpdate(plan, { narrative: 'تحديث شهري قصير', practice: 'مارست' }, null)).not.toHaveProperty('practice');
    expect(cleanUpdate(plan, { narrative: 'ما تغيّر في الجهة فعلًا: فريق التشغيل صار يقرر وحده في مواعيد الصيانة' }, 'd180')).not.toHaveProperty('practice');
    expect(PRACTICE_AR.label).toContain('مثال واحد');
    expect(read('leaders-app/src/screens/Tracking.jsx')).toMatch(/\{cp && <label className="field" data-testid="practice">/);
  });
  it('الترحيل متسامح برقم بعد آخر ترحيل، والعمود يخرج مع صف المتابعة في نسخة البيانات', () => {
    const name = '20261205120000_leaders_checkpoint_practice';
    // بعد ما سبقه في main (لا يُشترط أن يبقى الأخير: يأتي بعده ترحيل فرق الخبراء 20261205130000)
    expect(MIGRATIONS).toContain(name);
    expect(MIGRATIONS.indexOf(name)).toBe(MIGRATIONS.indexOf('20261205110100_revoke_excess_grants') + 1);
    expect(MIGRATION_GATES[name][0]).toBe('tolerant');
    const sql = read(`supabase/migrations/${name}.sql`);
    expect(sql).toMatch(/add column if not exists practice text/);
    expect(sql).toMatch(/char_length\(practice\) <= 600/);
    expect(EXPORT_TABLES.capstone_updates).toEqual([]);
    expect(read('supabase/schema/baseline.sql')).toMatch(/practice text/);
    const ts = read('supabase/functions/leaders-api/tracking.ts');
    expect(ts).toMatch(/if \(r\.error && missingColumn\(r\.error\)\) return must\(await q\(UPDATE_COLS\)\)/);
    expect(ts).toMatch(/if \(res\.error && missingColumn\(res\.error\)\)/);
  });
});

const RUB = [{ key: 'strategy', title: 'الاتساق الاستراتيجي', anchors: ['أ', 'ب', 'ج', 'د'] }, { key: 'value', title: 'القيمة والدليل', anchors: ['أ', 'ب', 'ج', 'د'] }];

describe('التقييم الذاتي الاختياري', () => {
  it('خلف إعداد مطفأ افتراضيًا، ويُحفظ ما يختلف عن الافتراض وحده', () => {
    expect(CAPSTONE_DEFAULTS.self_assessment).toBe(false);
    expect(capstoneConfig({}).self_assessment).toBe(false);
    expect(capstoneConfig({ self_assessment: 'yes' }).self_assessment).toBe(false);
    expect(capstoneSettingsDiff({ self_assessment: true })).toEqual({ self_assessment: true });
    expect(capstoneSettingsDiff({})).toEqual({});
  });
  it('مفاتيح المعيار وحدها بمستوى من 1 إلى 4، والفارق بأسماء المستويات بلا أرقام', () => {
    expect(cleanSelfScores({ strategy: 3, value: '9', hack: 2, planning: 0 })).toEqual({ strategy: 3 });
    expect(cleanSelfScores({})).toBeNull();
    expect(cleanSelfScores([1])).toBeNull();
    const g = selfGapView({ strategy: 3, value: 4 }, { strategy: 3, value: 2 }, RUB);
    expect(g.rows.map((x) => [x.self, x.advisor, x.gap])).toEqual([['متقن', 'متقن', 'same'], ['متميز', 'مقبول', 'above']]);
    expect(g.line_ar).toBe('طابق تقديرك تقدير مستشارك في بُعد واحد، وقدّرت نفسك أعلى في بُعد واحد.');
    expect(selfGapView(null, { strategy: 3 }, RUB)).toBeNull();
    expect(selfLevelAr(2)).toBe('مقبول');
    for (const t of Object.values(SELF_AR).flat()) expect(String(t)).not.toMatch(NO_DASH);
  });
  it('الخادم: يُحفظ مع التقديم وحده ويُكتب فوقه، والمستشار الفعلي يراه والوثيقة بانتظاره، والمشارك يرى الفارق بعد الاعتماد', () => {
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect(ts).toMatch(/const self = d\.cfg\.self_assessment \? cleanSelfScores\(b\?\.self_scores, d\.cfg\.rubric\) : null;/);
    expect(ts).toMatch(/\.\.\.withoutSelf\(o\), \.\.\.\(self \? \{ self: \{ scores: self, at: now \} \} : \{\}\)/);
    expect(ts).toMatch(/self_gap: status === 'approved' && c\?\.scores \? selfGapView/);
    const file = read('supabase/functions/leaders-api/file.ts');
    expect(file).toMatch(/const self = decides && doc\?\.meta\?\.status === 'submitted' \? await selfAssessmentFor\(pid\)/);
    const ui = read('leaders-app/src/screens/Capstone.jsx');
    expect(ui).toMatch(/\{editable && d\.can_submit && d\.self_assessment && <SelfAssess /);
    expect(ui).toMatch(/\{d\.self_gap && <SelfGap gap=\{d\.self_gap\} \/>\}/);
    // صفحة المشارك تحمل مستويات المعيار وحدها، لا نموذج القرار كله
    expect(ui).toMatch(/import \{ RubricLevels \} from '..\/..\/..\/shared\/ui\/RubricLevels\.jsx';/);
    expect(ui).not.toMatch(/from '..\/..\/..\/shared\/ui\/DecisionForm\.jsx'/);
    expect(RubricLevelsFromForm).toBe(RubricLevels);
  });
  it('المستشار يرى تقدير المشارك بعد اكتمال تقديره في القبول، وفورًا في الإعادة', () => {
    sessionStorage.clear();
    const div = document.createElement('div');
    document.body.appendChild(div);
    const root = createRoot(div);
    const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    act(() => root.render(<DecisionForm role="expert" pid="p5" rubric={RUB} selfScores={{ strategy: 4, value: 2 }} confirm={async () => true} submit={async () => ({ success: true })} onDone={() => {}} />));
    expect(div.querySelector('[data-testid="self-level"]')).toBeNull();
    click(div.querySelector('[data-testid="decision-accept"]'));
    const levels = div.querySelectorAll('[data-testid="rubric-levels"]');
    click(levels[0].querySelectorAll('[role="radio"]')[2]);
    expect(div.querySelector('[data-testid="self-level"]')).toBeNull();
    click(levels[1].querySelectorAll('[role="radio"]')[1]);
    expect([...div.querySelectorAll('[data-testid="self-level"]')].map((x) => x.textContent)).toEqual(['تقديره لنفسه: متميز', 'تقديره لنفسه: مقبول']);
    click(div.querySelector('[data-testid="decision-return"]'));
    expect(div.querySelectorAll('[data-testid="self-level"]').length).toBe(2);
    act(() => root.unmount());
    div.remove();
    sessionStorage.clear();
  });
});

describe('مدة المراجعة المعلنة خلف إعداد مطفأ', () => {
  it('افتراضها صفر فلا سطر للمشارك، وبغيرها سطر بأيام العمل، ومهلة المراجع الداخلية لا تُعلن', () => {
    expect(CAPSTONE_DEFAULTS.review_days_announced).toBe(0);
    expect(capstoneConfig({ review_days_announced: 99 }).review_days_announced).toBe(30);
    expect(expectLineAr('submitted', 0, null)).toBeNull();
    expect(expectLineAr('submitted', 5, '2026-12-03T10:00:00Z')).toBe('يصلك القرار عادةً خلال 5 أيام عمل، وقُدّمت في 3 ديسمبر 2026.');
    expect([1, 2, 11].map(workDaysAr)).toEqual(['يوم عمل واحد', 'يومي عمل', '11 يوم عمل']);
    expect(capstoneStage({ status: 'submitted', submitted_at: '2026-12-03T10:00:00Z' }, { reviewDays: 0 }).expect).toBeNull();
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect(ts).toMatch(/reviewDays: d\.cfg\.review_days_announced,/);
    expect(ts).not.toMatch(/reviewDays: d\.cfg\.sla_reviewer_days/);
    expect(REVIEW_DAYS_AR.settingHint).toContain('صفر');
  });
});

describe('قيمة الجهة: تقدير متحفظ مما أكّده الرعاة', () => {
  const plan = { milestones: [], benefits: [
    { key: 'b0', title: 'خفض تكلفة الصيانة', indicator: 'التكلفة السنوية بالريال', baseline: '500000', target: '300000', numeric: true },
    { key: 'b1', title: 'إيراد جديد', indicator: 'ريال', baseline: '0', target: '100000', numeric: true },
    { key: 'b2', title: 'رضا المستفيد', indicator: 'نسبة', baseline: '60', target: '80', numeric: true },
  ] };
  const up = (period, benefits, verify_status, checkpoint = 'd90') => ({ period, checkpoint, benefits, verify_status, updated_at: `${period}-28T00:00:00Z` });
  it('النقدي وحده، ومن آخر مراجعة أكّدها الراعي، ولا يتجاوز المستهدف ولا يُحسب ما سار عكسه', () => {
    expect(isMonetary(plan.benefits[0])).toBe(true);
    expect(isMonetary(plan.benefits[2])).toBe(false);
    expect(verifiedValue(plan, [up('2027-03', { b0: { value: '350000' }, b1: { value: '200000' } }, 'pending')])).toEqual({ amount: null, monetary: 2, verified: false });
    expect(verifiedValue(plan, [up('2027-03', { b0: { value: '350000' }, b1: { value: '200000' }, b2: { value: '90' } }, 'confirmed')])).toEqual({ amount: 250000, monetary: 2, verified: true });
    expect(verifiedValue(plan, [up('2027-03', { b0: { value: '600000' } }, 'confirmed')]).amount).toBe(0);
    expect(verifiedValue({ benefits: [plan.benefits[2]] }, []).amount).toBeNull();
  });
  it('المحفظة تجمع القيمة ونسبتها إلى تكلفة المبادرات نفسها، وحالات النجاح ممن أكّد راعيها ختامها', () => {
    const approvedAt = '2026-06-01T00:00:00Z';
    const now = Date.parse('2026-12-20T00:00:00Z');
    const list = [up('2026-09', { b0: { value: '400000' }, b1: { value: '50000' } }, 'confirmed', 'd90'), up('2026-12', { b0: { value: '300000' }, b1: { value: '100000' } }, 'confirmed', 'd180')];
    const s = trackingSummary(plan, list, approvedAt, now);
    expect(s.value).toEqual({ amount: 300000, monetary: 2, verified: true });
    const o = portfolioOutcomes([{ summary: s, cost: 100000, title: 'صيانة تنبؤية' }, { summary: trackingSummary(plan, [], approvedAt, now), cost: 50000, title: 'أخرى' }]);
    expect(o).toMatchObject({ value: 300000, value_count: 1, value_cost: 100000, value_ratio: 3 });
    expect(o.success_cases).toEqual([{ title: 'صيانة تنبؤية', realization: s.benefits.realization, value: 300000 }]);
    expect(orgValueLineAr(o)).toBe('300,000 ريال من مبادرة واحدة، مقابل تكلفتها التقديرية 100,000 ريال (3 ضعفها).');
    expect(orgValueLineAr({ value: null })).toBeNull();
    expect(ORG_VALUE_AR.note).toContain('تقدير متحفظ');
    expect(read('supabase/functions/leaders-api/coordinator.ts')).toMatch(/\(\{ summary: x\.tracking, cost: x\.cost, title: x\.initiative \}\)/);
    expect(read('leaders-app/src/screens/OrgPortal.jsx')).toMatch(/data-testid="org-value"/);
  });
});

describe('قوالب الإعداد الجاهزة', () => {
  it('ثلاثة قوالب تكتب الحقول القائمة وحدها، ولا يفعّل قالب الرأي الآلي', () => {
    expect(CAPSTONE_PRESETS.map((p) => p.title)).toEqual(['أساسي', 'مؤسسي بتأييد راعٍ', 'صارم بتظلم ورأي ثانٍ']);
    for (const p of CAPSTONE_PRESETS) {
      for (const k of Object.keys(p.fields)) expect(Object.keys(CAPSTONE_DEFAULTS)).toContain(k);
      expect(p.fields).not.toHaveProperty('ai_suggest');
      expect(`${p.title} ${p.note}`).not.toMatch(NO_DASH);
    }
  });
  it('الافتراض «أساسي»، والتطبيق يبقي ما سواه، وما يُحفظ هو الفرق عن الافتراض', () => {
    expect(presetOf({})).toBe('basic');
    const c = applyPreset({ ready_min: 90, ai_suggest: true }, 'strict');
    expect(c).toMatchObject({ ready_min: 90, ai_suggest: true, second_opinion: true, withdraw_before_review: false, appeal_days: 14 });
    expect(presetOf(c)).toBe('strict');
    expect(presetOf({ ...c, second_opinion: false })).toBeNull();
    expect(capstoneSettingsDiff(applyPreset({}, 'org'))).toEqual({ sponsor_required: true, sponsor_endorsement: true, change_requests: true });
  });
  it('الشاشة: القوالب في أولها، وكل قسم مطوي وقيمته في سطره فلا يخفى ما خُصّص، والإعدادان الجديدان فيها', () => {
    const ui = read('admin-app/src/screens/CapstoneSettings.jsx');
    expect(ui).toMatch(/data-testid="capstone-presets"/);
    expect(ui).toMatch(/onClick=\{\(\) => setC\(applyPreset\(c, p\.key\)\)\}/);
    expect(ui.indexOf('data-testid="capstone-presets"')).toBeLessThan(ui.indexOf('<fieldset className="sd-fields"'));
    for (const [id, v] of [['send', 'val.send'], ['edit', 'val.edit'], ['score', 'val.score'], ['types', 'val.types'], ['sla', 'val.sla'], ['block', 'val.block'], ['time', 'timeAr(d.preview)']]) expect(ui, id).toMatch(new RegExp(`<Fold id="sd-h-${id}" title="[^"]+" value=\\{${v.replace(/[().]/g, '\\$&')}\\}`));
    expect(ui).toMatch(/data-testid="self-assessment"/);
    expect(ui).toMatch(/data-testid="review-days-announced"/);
  });
});
