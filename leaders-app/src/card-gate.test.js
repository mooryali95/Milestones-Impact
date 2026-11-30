// بوابة بطاقة المبادرة لكل دفعة (قرار المالك 2026-11-30: «تنطلق، مع إعداد لكل دفعة»): الحسم في acceptOf وحدها،
// والإنصاف في انتظار المراجع، وبند «راجع بطاقتك»، والتصعيد بعد يومي عمل، وإجراء الفريق
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acceptOf, cardGateOf, cleanCardGate, CARD_GATES, modelStatus, milestoneStatuses, cardWaitStages, cardReviewGrace } from '../../supabase/functions/leaders-api/logic.js';
import { cardBoundChapters, cardGate, cardReadLineAr, cardStartLineAr, cardStartTitleAr, cardReviewTask, cardTeamActionOpen, CARD_WAIT_LINE_AR, submitTasks, workingDaysSince } from '../../supabase/functions/leaders-api/capstone.js';
import { MIGRATIONS, MIGRATION_GATES } from '../../supabase/functions/leaders-api/migrations.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const CARD = { model_key: 'initiative-charter', accept: 'reviewed' };
const models = (status, extra = {}) => ({ 'initiative-charter': { model_id: 'm1', status, ...extra } });

describe('acceptOf: المصدر الواحد لبوابة البطاقة', () => {
  it('الأصل provisional، والدفعة المفتوحة تنطلق دائمًا', () => {
    expect(CARD_GATES).toEqual(['provisional', 'approval']);
    expect(cardGateOf(null)).toBe('provisional');
    expect(cardGateOf({ card_gate: 'approval' })).toBe('approval');
    expect(cardGateOf({ card_gate: 'approval', is_default: true })).toBe('provisional');
    expect(cleanCardGate('')).toBe('provisional');
    expect(() => cleanCardGate('x')).toThrow();
  });
  it('إعداد الدفعة يُلغي config.accept للبطاقة وحدها', () => {
    expect(acceptOf(CARD, 'provisional')).toBe('submitted');
    expect(acceptOf({ ...CARD, accept: 'submitted' }, 'approval')).toBe('reviewed');
    expect(acceptOf({ model_key: 'raid', accept: 'reviewed' }, 'provisional')).toBe('reviewed');
  });
  it('provisional: تكتمل بالتسليم، والمعادة لا تقفل الرحلة ولو عُلّق احتسابها (returnSuspended لا يسري على البطاقة)', () => {
    expect(modelStatus(CARD, models('submitted')).done).toBe(true);
    expect(modelStatus(CARD, models('returned', { return_counts: false })).done).toBe(true);
    expect(modelStatus(CARD, models(null)).done).toBe(false);
  });
  it('approval: لا تكتمل إلا بالاعتماد', () => {
    expect(modelStatus(CARD, models('submitted'), 'approval').done).toBe(false);
    expect(modelStatus(CARD, models('reviewed'), 'approval').done).toBe(true);
  });
  it('اعتماد البطاقة يبقى شرط تسليم الوثيقة (cardGate بلا تغيير)', () => {
    expect(cardGate('submitted').ok).toBe(false);
    expect(cardGate('reviewed').ok).toBe(true);
  });
});

describe('سطر المشارك وبند «راجع بطاقتك»', () => {
  it('السطر الواحد بوعد يومي العمل', () => {
    expect(CARD_WAIT_LINE_AR).toBe('تابع رحلتك وفصول وثيقتك، والمستشار يراجع بطاقتك خلال يومي عمل');
    expect(read('leaders-app/src/screens/Capstone.jsx')).toContain('d.card.wait_line');
  });
  it('نص ما قبل التسليم يتبع إعداد الدفعة ولا يوحي بقفل الفصول', () => {
    // provisional (الأصل، وكل قيمة غير approval): يسلّم ويتابع الفصول والمستشار يراجع
    for (const g of ['provisional', null, undefined, 'x']) {
      expect(cardStartTitleAr(g)).toBe('الخطوة الأولى: بطاقة المبادرة');
      expect(cardStartLineAr(g)).toBe('اكتب بطاقة المبادرة وقدّمها، ثم تابع بقية الفصول ومستشارك يراجعها خلال يومي عمل.');
      expect(cardReadLineAr(g, 'المستشار')).toBe('يراجع المستشار بطاقتك وأنت تتابع بقية الفصول، وتُقدَّم الوثيقة بعد اعتمادها.');
    }
    // approval: الرحلة تنتظر الاعتماد
    expect(cardStartTitleAr('approval')).toBe('الخطوة الأولى: اعتماد بطاقة المبادرة');
    expect(cardStartLineAr('approval', 'ثلاثة أيام')).toBe('اكتب بطاقة المبادرة وقدّمها أولًا: تنتظر رحلتك اعتماد مستشارك لها، وهو عادةً خلال ثلاثة أيام.');
    expect(cardReadLineAr('approval', 'فريق البرنامج')).toBe('يعتمد فريق البرنامج بطاقتك قبل أن تمضي رحلتك.');
    // لا نص في الحالين يقول إن الفصول تُبنى بعد الاعتماد، ولا شرطة ترقيم
    const all = ['provisional', 'approval'].flatMap((g) => [cardStartTitleAr(g), cardStartLineAr(g), cardReadLineAr(g, 'المستشار')]).join(' ');
    expect(all).not.toMatch(/قبل أن تبني|[-–—]/);
    // الشاشتان تقرآن من المصدر، والخادم يرسل الإعداد لورقة البطاقة من cardGateOf
    const cap = read('leaders-app/src/screens/Capstone.jsx');
    expect(cap).toContain('cardStartLineAr(d.card.gate, d.card.sla)');
    expect(cap).toContain('CARD_GATE_TITLE.none(d.card.gate)');
    expect(cap).not.toContain('قبل أن تبني عليها');
    const mod = read('leaders-app/src/screens/Models.jsx');
    expect(mod).toContain('cardReadLineAr(d.card_gate, who)');
    expect(mod).not.toContain('قبل أن تبني عليها');
    expect(read('supabase/functions/leaders-api/participant.ts')).toMatch(/card_gate: m\.key === CHARTER_KEY \? cardGateOf\(/);
  });
  it('الفصول المتأثرة من حقول مربوطة بالبطاقة (charterBinds)', () => {
    const bound = cardBoundChapters([
      { key: 'initiative-charter', title: 'البطاقة', fields: [{ key: 't', bind: 'initiative' }] },
      { key: 'raid', title: 'المخاطر', fields: [{ key: 'n', bind: 'initiative' }] },
      { key: 'goals', title: 'الأهداف', fields: [{ key: 'o', bind: 'objective' }] },
      { key: 'other', title: 'أخرى', fields: [{ key: 'x' }] },
    ]);
    expect(bound.map((b) => b.key)).toEqual(['raid', 'goals']);
    const t = cardReviewTask('returned', bound);
    expect(t.title).toBe('راجع بطاقتك');
    expect(t.chapters).toEqual(['raid', 'goals']);
    expect(cardReviewTask('submitted', bound)).toBe(null);
  });
  it('قائمة المهام تضع «راجع بطاقتك» مكان سبب البوابة حين تُعاد', () => {
    const base = { status: 'draft', scope: 'project', initiative: 'م', sections: [], readiness: 100, checks: [] };
    const r = submitTasks({ ...base, card: { status: 'returned', bound: [{ key: 'raid', title: 'المخاطر' }] } }).required;
    expect(r.map((x) => x.key)).toEqual(['card-review']);
    expect(submitTasks({ ...base, card: { status: 'submitted' } }).required.map((x) => x.key)).toEqual(['card']);
  });
});

describe('الإنصاف: معلم الوثيقة «بانتظار المراجع» ما دامت البطاقة تنتظر', () => {
  const reqs = [{ stage_key: 'training', kind: 'model', config: { model_key: 'initiative-charter' } }, { stage_key: 'evaluation', kind: 'capstone', config: {} }];
  it('مراحل البطاقة والوثيقة وحدها، وحين تنتظر فقط', () => {
    expect([...cardWaitStages(reqs, 'submitted')].sort()).toEqual(['evaluation', 'training']);
    expect(cardWaitStages(reqs, 'reviewed').size).toBe(0);
  });
  it('لا يُحسب متأخرًا ولا يحبس ما بعده', () => {
    const ms = [
      { id: 'a', title_ar: 'الوثيقة', stage_key: 'evaluation', anchor: 'date', fixed_date: '2026-11-01', complete: 'manual', sort: 1 },
      { id: 'b', title_ar: 'بعدها', stage_key: 'closing', anchor: 'date', fixed_date: '2026-11-10', complete: 'manual', sort: 2 },
    ];
    const plain = milestoneStatuses(ms, { cohort: {}, today: '2026-11-20' });
    expect(plain.find((m) => m.id === 'a').status).toBe('late');
    const fair = milestoneStatuses(ms, { cohort: {}, today: '2026-11-20', waiting: cardWaitStages(reqs, 'submitted') });
    const a = fair.find((m) => m.id === 'a');
    expect(a.status).toBe('awaiting_reviewer');
    expect(a.late_days).toBe(0);
    expect(fair.find((m) => m.id === 'b').status).toBe('late');
  });
  it('بعد القرار تُضاف أيام الانتظار إلى موعد معالم البطاقة فلا تُحسب تأخرًا', () => {
    const ms = [{ id: 'a', title_ar: 'الوثيقة', stage_key: 'evaluation', anchor: 'date', fixed_date: '2026-11-10', complete: 'manual', sort: 1 }];
    expect(cardReviewGrace(reqs, { status: 'submitted', submitted_at: '2026-11-05', reviewed_at: null })).toBe(null);
    const grace = cardReviewGrace(reqs, { status: 'reviewed', submitted_at: '2026-11-05T09:00:00Z', reviewed_at: '2026-11-15T09:00:00Z' });
    expect(grace.days).toBe(10);
    const a = milestoneStatuses(ms, { cohort: {}, today: '2026-11-18', grace }).find((m) => m.id === 'a');
    expect(a.due).toBe('2026-11-20');
    expect(a.status).toBe('due_soon');
    expect(a.late_days).toBe(0);
    expect(milestoneStatuses(ms, { cohort: {}, today: '2026-11-18' })[0].status).toBe('late');
  });
});

describe('التصعيد بعد يومي عمل وإجراء الفريق', () => {
  it('أيام العمل بلا الجمعة والسبت', () => {
    expect(workingDaysSince('2026-11-26T08:00:00Z', Date.parse('2026-11-30T08:00:00Z'))).toBe(2);
    expect(workingDaysSince('2026-11-26T08:00:00Z', Date.parse('2026-12-01T08:00:00Z'))).toBe(3);
  });
  it('الإجراء متاح بعد المهلة وحدها، ومسجل في التدقيق', () => {
    const sub = (at, status = 'submitted') => ({ status, submitted_at: at, learning_models: { key: 'initiative-charter' } });
    const now = Date.parse('2026-12-01T08:00:00Z');
    expect(cardTeamActionOpen(sub('2026-11-26T08:00:00Z'), now)).toBe(true);
    expect(cardTeamActionOpen(sub('2026-11-29T08:00:00Z'), now)).toBe(false);
    expect(cardTeamActionOpen(sub('2026-11-20T08:00:00Z', 'reviewed'), now)).toBe(false);
    const admin = read('supabase/functions/leaders-api/admin.ts');
    expect(admin).toContain("'card.approve-on-behalf'");
    expect(admin).toContain("'card.reassign'");
    expect(read('supabase/functions/leaders-api/index.ts')).toContain("'admin.card-action': A.cardAction");
  });
});

describe('الترحيل', () => {
  it('عمود بقيد وقيمة افتراضية provisional، ومسجل ببوابته', () => {
    const name = '20261130160000_leaders_cohort_card_gate';
    expect(MIGRATIONS).toContain(name);
    expect(MIGRATION_GATES[name][0]).toBe('tolerant');
    const sql = read(`supabase/migrations/${name}.sql`);
    expect(sql).toMatch(/card_gate text not null default 'provisional'/);
    expect(sql).toMatch(/check \(card_gate in \('provisional', 'approval'\)\)/);
    expect(read('supabase/schema/baseline.sql')).toContain('cohorts_card_gate_chk');
  });
});
