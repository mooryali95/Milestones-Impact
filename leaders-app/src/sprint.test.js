// السبرنتات: المحرك والعدد التلقائي والطي والقوالب، على البرنامج الافتراضي ومحتواه كما تبنيهما الترحيلات (sprint.fixture.json)
import { describe, expect, it } from 'vitest';
import fx from './sprint.fixture.json';
import { effectiveRubric } from '../../supabase/functions/leaders-api/capstone.js';
import { milestoneStatuses } from '../../supabase/functions/leaders-api/milestones.js';
import { overdueSprint, whereNow } from '../../supabase/functions/leaders-api/now.js';
import { formToStage, stageToForm } from '../../admin-app/src/methodology.js';
import { autoCounts, cleanSprintRule, foldOffSprints, personalSprints, pinnedMilestones, sharedStages, sprintsMove, sprintIssues, sprintSettings, spreadSessions, TRACK_KEYS, tracksAt } from '../../supabase/functions/leaders-api/sprint.js';
import { distribute, partition, sprintProgram, sprintRequirements } from '../../supabase/functions/leaders-api/sprint-template.js';
import { cleanStageRules, stageRules } from '../../supabase/functions/leaders-api/journey.js';
import { cohortPlan, gradingEnds, participantWindows, sprintOpens, stageWindows } from '../../supabase/functions/leaders-api/stage-windows.js';
import { capstoneEndState } from '../../supabase/functions/leaders-api/final.js';
import { buildJourney, cohortDefinition, journeyCoherence, readingStatus, stageRulesIssues, trackLevels } from '../../supabase/functions/leaders-api/logic.js';

const library = { modules: fx.modules, models: fx.models, labs: fx.labs };
const make = (o = {}) => {
  const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library, loads: fx.loads, stamp: 't', ...o });
  return { ...p, requirements: p.requirements.map((r, i) => ({ ...r, id: `r${i}` })) };
};
const sprints = (d) => d.stages.filter((s) => s.rules.sprint);
const STATE = { profileCompleted: true, baselineSubmitted: true, placementApproved: true };
// أدلة المشارك: na لما لا يخص مستواه، وdone لما أنجزه
const evidence = (d, key, done = () => false) => {
  const load = fx.loads[key];
  return Object.fromEntries(d.requirements.filter((r) => ['reading', 'model', 'workshop', 'coaching', 'lab'].includes(r.kind)).map((r) => {
    const na = r.kind === 'model' ? !(r.config.model_key in load.write) && fx.models.find((m) => m.key === r.config.model_key)?.capstone_sort != null
      : r.kind === 'reading' && r.config.scope === 'list' && !r.config.module_ids.some((id) => id in load.read);
    return [r.id, na ? { done: true, na: true } : { done: done(r) }];
  }));
};
const journey = (d, key, o = {}) => {
  const me = personalSprints(d, key, o);
  return buildJourney({ stages: me.stages.map((s) => ({ ...s, ...(o.opens?.[s.key] ? { opens_on: o.opens[s.key] } : {}) })), requirements: me.requirements, progress: o.progress || {}, levels: trackLevels(key), state: o.state || STATE, activity: evidence(me, key, o.done), today: o.today, detail: true });
};

describe('العدد التلقائي', () => {
  it('3 و4 و5 بحسب حمل كل مسار، بلا سبرنت فوق الحد إلا لمن بلغ كل السبرنتات', () => {
    const d = distribute(5, library, fx.loads);
    const a = autoCounts(d, fx.loads);
    const by = (n) => TRACK_KEYS.filter((k) => a.counts[k] === n);
    expect(by(3)).toEqual(['M1I1L1', 'M1I1L2', 'M1I1L3', 'M1I2L1', 'M1I2L2', 'M1I2L3', 'M1I3L1']);
    expect(by(5)).toEqual(['M2I1L3', 'M2I2L3', 'M2I3L2', 'M2I3L3', 'M3I1L2', 'M3I1L3', 'M3I2L2', 'M3I2L3', 'M3I3L2', 'M3I3L3']);
    expect(by(4)).toHaveLength(10);
    expect(a.over.every((k) => a.counts[k] === 5)).toBe(true);
  });
  it('الحد وأقل عدد قابلان للتغيير', () => {
    const d = distribute(5, library, fx.loads);
    expect(new Set(Object.values(autoCounts(d, fx.loads, { cap: 40, min: 9 }).counts))).toEqual(new Set([5]));
    // حد واسع: لا أحد يحتاج السبرنتات كلها بالحساب، فلا يبقى سبرنت بلا متلقٍّ
    expect(new Set(Object.values(autoCounts(d, fx.loads, { cap: 40, min: 2 }).counts))).toEqual(new Set([5]));
    expect(tracksAt(Object.fromEntries(TRACK_KEYS.map((k) => [k, 3])), 2)).toBe(null);
  });
  it('الجلسات سبع أيًا كان العدد', () => {
    expect(spreadSessions([2, 1, 2, 1], 1)).toEqual([2, 2, 2, 1]);
    expect(spreadSessions([2, 1, 2], 2)).toEqual([2, 2, 3]);
  });
});

describe('الطي: من لا يتلقى سبرنتًا لا يفوته محتواه', () => {
  const d = make();
  for (const key of TRACK_KEYS) {
    it(key, () => {
      const j = journey(d, key);
      const mine = j.filter((s) => s.sprint);
      const want = autoCounts(distribute(5, library, fx.loads), fx.loads).counts[key];
      expect(mine.map((s) => s.sprint.n)).toEqual(Array.from({ length: want }, (_, i) => i + 1));
      expect(mine.every((s) => s.sprint.of === want)).toBe(true);
      const items = mine.flatMap((s) => s.items);
      // كل باب وفصل يخص مستواه مرة واحدة، ولا شيء مما لا يخصه
      const reads = items.filter((i) => i.kind === 'reading').flatMap((i) => i.config.module_ids).filter((id) => id in fx.loads[key].read);
      expect(reads.sort()).toEqual(Object.keys(fx.loads[key].read).sort());
      const docs = items.filter((i) => i.kind === 'model' && fx.models.find((m) => m.key === i.config.model_key).capstone_sort != null).map((i) => i.config.model_key);
      expect(docs.sort()).toEqual(Object.keys(fx.loads[key].write).filter((k) => !['impact-report', 'transformation-story'].includes(k)).sort());
      expect(items.filter((i) => i.kind === 'coaching').reduce((a, i) => a + i.config.sessions_required, 0)).toBe(7);
      expect(items.filter((i) => i.kind === 'workshop')).toHaveLength(3);
    });
  }
  it('تعديل المستشار: زيادة سبرنت أو إنقاصه لمشارك بعينه', () => {
    const [, , , s4] = sprints(d);
    expect(journey(d, 'M1I1L1', { overrides: { [s4.key]: 'include' } }).filter((s) => s.sprint)).toHaveLength(4);
    expect(journey(d, 'M2I2L2', { overrides: { [s4.key]: 'exclude' } }).filter((s) => s.sprint)).toHaveLength(3);
  });
  it('فتح سبرنت مضاف أو إكماله لا يسحبه من صاحبه', () => {
    const [, , , s4] = sprints(d);
    for (const ov of ['open', 'complete', 'skip']) expect(personalSprints(d, 'M1I1L1', { overrides: { [s4.key]: ov } }).stages.some((s) => s.key === s4.key)).toBe(true);
  });
  it('قبل اعتماد المستوى يظهر المشترك وحده', () => {
    expect(personalSprints(d, null).stages.filter((s) => s.rules.sprint)).toHaveLength(3);
  });
  it('دفعة أوقفت سبرنتًا: محتواه ينطوي ولا يسقط', () => {
    const [, s2] = sprints(d);
    const def = cohortDefinition({ live: d, version: null, cohort: { schedule: { [s2.key]: { off: true } } } });
    const reads = def.requirements.filter((r) => r.kind === 'reading' && r.config.module_ids).flatMap((r) => r.config.module_ids);
    expect(reads).toHaveLength(27);
    expect(def.requirements_off.map((r) => r.stage_key)).toEqual(def.requirements_off.map(() => s2.key));
    expect(foldOffSprints(d.stages, d.requirements, new Set(['profile']))).toBe(d.requirements);
  });
});

describe('الفتح والاكتمال', () => {
  const d = make();
  const [s1, s2] = sprints(d);
  const st = (j, k) => j.find((s) => s.key === k);
  it('يُفتح بتاريخه ولو لم يكتمل السابق، ولا يُفتح قبله ولو اكتمل السابق، وبلا تاريخ باكتمال السابق', () => {
    const opens = { [s1.key]: '2027-01-03', [s2.key]: '2027-01-17' };
    const before = journey(d, 'M1I1L1', { opens, today: '2027-01-10' });
    expect(st(before, s2.key).status).toBe('locked');
    expect(st(before, s2.key).lock_reason).toContain('2027-01-17');
    expect(st(journey(d, 'M1I1L1', { opens, today: '2027-01-16T22:00:00Z' }), s2.key).status).toBe('active');
    expect(st(journey(d, 'M1I1L1', { opens, today: '2027-01-10', done: (r) => r.stage_key === s1.key, progress: Object.fromEntries(d.requirements.filter((r) => r.stage_key === s1.key).map((r) => [r.id, { status: 'done' }])), state: { ...STATE, preRated: true } }), s2.key).status).toBe('locked');
    expect(st(journey(d, 'M1I1L1', { done: (r) => r.stage_key === s1.key, progress: Object.fromEntries(d.requirements.filter((r) => r.stage_key === s1.key).map((r) => [r.id, { status: 'done' }])), state: { ...STATE, preRated: true } }), s2.key).status).toBe('active');
  });
  it('يوم الختام يُفتح في يومه لمن تأخر في سبرنت، ومراحل الأثر لا', () => {
    const opens = sprintOpens(d.stages, { starts_on: '2027-01-03', schedule: {} });
    expect(Object.keys(opens)).toEqual([...sprints(d).map((s) => s.key), 'sp-t-end']);
    const day = opens['sp-t-end'];
    const late = journey(d, 'M2I2L2', { opens, today: day });
    expect(st(late, 'sp-t-end').status).toBe('active');
    expect(st(late, 'support').status).toBe('locked');
    expect(st(journey(d, 'M2I2L2', { opens, today: opens[s2.key] }), 'sp-t-end')).toMatchObject({ status: 'locked', lock: { date: day, sprint: true } });
  });
  it('التاريخ لا يتخطى بوابة القبول', () => {
    const j = journey(d, 'M1I1L1', { opens: { [s1.key]: '2027-01-03' }, today: '2027-02-01', state: { ...STATE, placementApproved: false } });
    expect(st(j, s1.key).status).toBe('locked');
  });
  it('قائمة أبواب لا باب فيها بمستواه لا تحبسه، وغير المحملة تبقى معلقة', () => {
    expect(readingStatus({ scope: 'list', module_ids: ['x'] }, [{ id: 'a' }], {}, {}).na).toBe(true);
    expect(readingStatus({ scope: 'list', module_ids: ['x'] }, [], {}, {}).done).toBe(false);
  });
  it('من أتم كل سبرنتاته يصل إلى يوم الختام', () => {
    const j = journey(d, 'M3I3L3', { state: { ...STATE, preRated: true }, progress: Object.fromEntries(d.requirements.filter((r) => r.stage_key.startsWith('sp-t-') && r.stage_key !== 'sp-t-end').map((r) => [r.id, { status: 'done' }])) });
    expect(j.filter((s) => s.sprint).every((s) => s.status === 'done')).toBe(true);
    expect(st(j, 'sp-t-end').status).toBe('active');
  });
});

describe('الديناميكية: أي عدد وأي اسم وأي مكوّن', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    it(`${n} سبرنت`, () => {
      const p = make({ count: n });
      expect(sprints(p)).toHaveLength(n);
      const list = sprints(p).map((s) => ({ ...s, for: s.rules.sprint.for || null, reads: p.requirements.filter((r) => r.stage_key === s.key && r.kind === 'reading').flatMap((r) => r.config.module_ids), docs: p.requirements.filter((r) => r.stage_key === s.key && r.kind === 'model').map((r) => r.config.model_key), others: [] }));
      expect(sprintIssues(list, { library, loads: fx.loads }).filter((x) => x.level === 'error')).toEqual([]);
      expect(list.flatMap((s) => s.reads)).toHaveLength(27);
      expect(stageRulesIssues(p.stages).filter((x) => x.level === 'error')).toEqual([]);
      expect(journeyCoherence(p.stages, p.requirements).filter((x) => x.level === 'error')).toEqual([]);
      expect(new Set(p.requirements.map((r) => r.code)).size).toBe(p.requirements.length);
      for (const s of p.stages) expect(() => cleanStageRules(s.rules, p.stages, s.key)).not.toThrow();
      for (const k of ['M1I1L1', 'M3I3L3']) expect(journey(p, k).filter((s) => s.sprint).length).toBeGreaterThan(0);
    });
  }
  it('اسم الوحدة والسؤال كما كُتبا', () => {
    const p = make({ unit: 'دورة' });
    expect(sprintSettings(p.stages).unit).toBe('دورة');
    expect(journey(p, 'M1I1L1').find((s) => s.sprint).sprint).toMatchObject({ n: 1, unit: 'دورة', ask: 'لماذا هذه المبادرة، ولمن؟' });
  });
  it('التقسيم متجاور ومتوازن', () => {
    expect(partition([5, 1, 1, 1, 5], 3)).toEqual([[0], [1, 2, 3], [4]]);
    expect(partition([1], 3)).toEqual([[0], [], []]);
  });
  it('الفحص يذكر المكرر والفارغ وما ينقصه إطار', () => {
    const m = (d, i = 0) => fx.modules.filter((x) => x.dimension === d)[i].id;
    const is = sprintIssues([{ title_ar: 'أ', reads: [m('impact')], docs: [] }, { title_ar: 'ب', reads: [m('impact')], docs: [] }, { title_ar: '', reads: [], docs: [] }], { library, loads: fx.loads });
    expect(is.map((x) => x.code)).toEqual(expect.arrayContaining(['duplicate', 'empty', 'title', 'integration', 'unplaced']));
  });
  it('صفوف سبرنت برموز لا تتكرر', () => {
    const used = new Set(['S1-READ']);
    const code = (b) => { const c = used.has(b) ? `${b}-2` : b; used.add(c); return c; };
    expect(sprintRequirements({ stage_key: 'x', n: 1, reads: ['a'] }, library, code)[0].code).toBe('S1-READ-2');
  });
});

describe('نوافذ المشارك في رحلة السبرنتات', () => {
  const d = make();
  const cohort = { starts_on: '2027-01-03', schedule: {} };
  const plan = stageWindows(d.stages, cohort);
  it('من يتلقى ثلاثة سبرنتات نوافذ ختامه ودعمه وتقييمه هي نوافذ الدفعة', () => {
    const w = participantWindows(d.stages, cohort, cohort);
    expect(w).toEqual(plan);
    // نوافذ تُحسب من سبرنتاته وحدها تسبق يوم الختام المشترك: هذا ما كان يقع
    expect(stageWindows(personalSprints(d, 'M1I1L1').stages, cohort)['sp-t-end'].from < w['sp-t-end'].from).toBe(true);
    expect(w['sp-t-end'].from).toBe(sprintOpens(d.stages, cohort)['sp-t-end']);
    expect(w.support.from > w['sp-t-end'].to).toBe(true);
  });
  it('من انضم متأخرًا يفتح له السبرنت ويوم الختام في موعد الدفعة، ومهلة السبرنت لا تقصر', () => {
    const mine = { starts_on: '2027-01-13', schedule: {} };
    const w = participantWindows(d.stages, cohort, mine);
    for (const s of sprints(d)) {
      expect(w[s.key].from).toBe(plan[s.key].from);
      expect(w[s.key].to >= plan[s.key].to).toBe(true);
    }
    expect(w['sp-t-end']).toEqual(plan['sp-t-end']);
  });
  it('برنامج بلا سبرنتات كما كان', () => {
    const mine = { starts_on: '2027-01-13', schedule: {} };
    expect(participantWindows(fx.stages, cohort, mine)).toEqual(stageWindows(fx.stages, mine));
  });
});

describe('آخر يوم للتقييم', () => {
  const d = make();
  it('أثر يمتد بعد نهاية الدفعة: تُقبل الوثيقة حتى نهاية الخطة، لا حتى يوم الختام', () => {
    const start = { starts_on: '2027-01-03', schedule: {} };
    const w = stageWindows(d.stages, start);
    const cohort = { ...start, ends_on: w['sp-t-end'].to };
    const end = gradingEnds(d.stages, cohort);
    expect(end).toBe(cohortPlan(d.stages, cohort).end);
    const doc = d.requirements.find((r) => r.kind === 'capstone').stage_key;
    expect(w[doc].from > cohort.ends_on).toBe(true);
    expect(capstoneEndState('draft', { ends: cohort.ends_on, today: w[doc].from }).state).toBe('zero');
    expect(capstoneEndState('draft', { ends: end, today: w[doc].from }).state).toBe('open');
  });
  it('نهاية بعد الخطة أو بلا نهاية أو برنامج بلا سبرنتات: نهاية الدفعة نفسها', () => {
    expect(gradingEnds(d.stages, { starts_on: '2027-01-03', ends_on: '2029-01-01', schedule: {} })).toBe('2029-01-01');
    expect(gradingEnds(d.stages, { starts_on: '2027-01-03', schedule: {} })).toBe(null);
    expect(gradingEnds(fx.stages, { starts_on: '2027-01-03', ends_on: '2027-01-20', schedule: {} })).toBe('2027-01-20');
  });
});

describe('ما كشفته المراجعة', () => {
  const d = make();
  const [s1, , s3, , s5] = sprints(d);
  it('مرحلة تنتظر سبرنتًا لا يصله تنتظر ما انطوى فيه، ولا تبقى مقفلة', () => {
    const stages = d.stages.map((s) => (s.key === 'support' ? { ...s, rules: { unlock: 'stages', after: [s5.key] } } : s));
    const me = personalSprints({ ...d, stages }, 'M1I1L1');
    expect(me.stages.find((s) => s.key === 'support').rules.after).toEqual([s3.key]);
    expect(personalSprints({ ...d, stages }, 'M3I3L3').stages.find((s) => s.key === 'support').rules.after).toEqual([s5.key]);
  });
  it('الجلسات المطوية لا تذهب إلى بند اختياري ولا إلى بند لمستوى بعينه', () => {
    const st1 = [{ key: 'a', sort: 1, rules: { sprint: {} } }, { key: 'b', sort: 2, rules: { sprint: { for: ['M3I3L3'] } } }];
    const c = (stage_key, n, o = {}) => ({ id: stage_key + n, stage_key, kind: 'coaching', required: true, active: true, sort: 1, config: { sessions_required: n }, ...o });
    const go = (host, gone) => personalSprints({ stages: st1, requirements: [host, gone] }, 'M1I1L1').requirements.map((r) => [r.config.sessions_required, r.required, r.dimension || null]);
    expect(go(c('a', 2), c('b', 3))).toEqual([[5, true, null]]);
    expect(go(c('a', 2, { required: false }), c('b', 3))).toEqual([[2, false, null], [3, true, null]]);
    expect(go(c('a', 2, { dimension: 'leadership', level: 'advanced' }), c('b', 3))).toEqual([[2, true, 'leadership'], [3, true, null]]);
    expect(go(c('a', 2), c('b', 3, { dimension: 'leadership', level: 'advanced' }))).toEqual([[2, true, null], [3, true, 'leadership']]);
  });
  it('من أسرع لا يسبق دفعته: بتاريخ يُفتح السبرنت ويوم الختام في يومهما', () => {
    const opens = sprintOpens(d.stages, { starts_on: '2027-01-03', schedule: {} });
    const all = Object.fromEntries(d.requirements.filter((r) => r.stage_key.startsWith('sp-t-') && r.stage_key !== 'sp-t-end').map((r) => [r.id, { status: 'done' }]));
    const j = journey(d, 'M1I1L1', { opens, today: '2027-01-04', progress: all, state: { ...STATE, preRated: true } });
    const end = j.find((s) => s.key === 'sp-t-end');
    expect(end).toMatchObject({ status: 'locked', lock: { waits: [], date: opens['sp-t-end'] } });
    expect(end.lock_reason).toContain(opens['sp-t-end']);
    expect(journey(d, 'M1I1L1', { opens, today: '2027-01-02' }).find((s) => s.key === s1.key).status).toBe('locked');
  });
  it('استبانة التدريب في سبرنت لا يصل الجميع تُرد', () => {
    const is = sprintIssues([{ title_ar: 'أ', for: ['M1I1L1'], reads: [], docs: [], others: [{ code: 'T-REACT', kind: 'survey', title_ar: 'رأيك' }] }], { library, loads: fx.loads });
    expect(is.map((x) => x.code)).toContain('system_partial');
  });
  it('الجهة لا ترى سبرنتًا لا يصل الجميع: الموضع لا يكشف المستوى', () => {
    const opens = sprintOpens(d.stages, { starts_on: '2027-01-03', schedule: {} });
    const at = (key) => sharedStages(journey(d, key, { opens, today: '2027-02-20' })).map((s) => [s.key, s.status]);
    expect(at('M3I3L3')).toEqual(at('M1I1L1'));
  });
  it('البرنامج الجديد بمعالمه، و12 سبرنتًا بلا فارغ', () => {
    expect(d.milestones.map((m) => m.stage_key)).toEqual([...sprints(d).map((s) => s.key), 'sp-t-end']);
    for (const n of [11, 12]) expect(distribute(n, library, fx.loads).every((s) => s.reads.length + s.docs.length > 0)).toBe(true);
  });
  it('نموذج المرحلة لا يمحو إعداد السبرنت', () => {
    const saved = formToStage({ ...stageToForm(s5), title_ar: 'اسم جديد' });
    expect(saved.rules.sprint).toEqual(s5.rules.sprint);
  });
});

describe('حكم الإدارة من موعد السبرنت', () => {
  const d = make();
  const opens = sprintOpens(d.stages, { starts_on: '2027-01-03', schedule: {} });
  const [one] = sprints(d);
  const to = '2027-01-16';
  const at = (today, { ext = null, last = today } = {}) => whereNow({
    participant: { status: 'enrolled', last_active_at: `${last}T06:00:00Z` }, cohort: { starts_on: '2027-01-03', ends_on: '2027-12-30' },
    journey: journey(d, 'M1I1L1', { opens, today }).map((s) => (s.key === one.key ? { ...s, window: { from: '2027-01-03', to }, due_ext: ext } : s)),
  }, Date.parse(`${today}T07:00:00Z`)).verdict;
  it('انتهى موعده وبقي فيه عمل: متأخر باسمه وأيامه، ولو بقي على نهاية الدفعة أشهر', () => {
    expect(at('2027-01-20')).toMatchObject({ state: 'late', tab: 'journey', text: `متأخر: لم يكمل «${one.title_ar}»، وانتهى موعده قبل 4 أيام` });
    // المهلة نفسها التي في متابعة الدفعة والبريد (STAGE_GRACE_DAYS)
    expect(at('2027-01-19').state).toBe('on_track');
  });
  it('في موعده، أو بتمديد: على المسار', () => {
    expect(at(to).state).toBe('on_track');
    expect(at('2027-01-19', { ext: '2027-01-25' }).state).toBe('on_track');
  });
  it('متأخر وغائب: عالق، والسبب اسم السبرنت لا «لا عمل معلق»', () => {
    expect(at('2027-02-10', { last: '2027-01-10' })).toMatchObject({ state: 'stuck', text: expect.stringContaining(one.title_ar) });
  });
  it('رحلة بلا سبرنتات لا يتغير حكمها', () => {
    expect(overdueSprint([{ key: 'a', title_ar: 'أ', status: 'active', items: [], window: { to } }], Date.parse('2027-02-19T00:00:00Z'))).toBeNull();
  });
});

describe('معيار القيادة حين تؤجَّل قصة التحول', () => {
  const lead = (level, cfg) => effectiveRubric(cfg, { leadership: level }).find((r) => r.key === 'leadership').anchors.join(' ');
  it('لكل المستويات: لا يُطلب قبل التنفيذ ما يُكتب بعده', () => {
    for (const level of ['beginner', 'intermediate', 'advanced']) expect(lead(level, { closing_for: 'all' })).not.toContain('قصة تحول');
  });
  it('البرامج الأخرى والمعيار المخصص كما هما', () => {
    for (const level of ['intermediate', 'advanced']) expect(lead(level, { closing_for: 'beginner' })).toContain('قصة تحول');
    const custom = effectiveRubric(null).map(({ levels: _l, closing: _c, ...r }) => r);
    expect(lead('advanced', { closing_for: 'all', rubric: custom })).toContain('قصة تحول');
  });
});

describe('القاعدة المحفوظة', () => {
  it('الافتراضي لا يُكتب، والجميع هو غياب القائمة', () => {
    expect(cleanSprintRule({ for: [...TRACK_KEYS], unit: 'سبرنت', cap: 4.5, min: 3, ask: ' ' })).toEqual({});
    expect(() => cleanSprintRule({ for: [] })).toThrow();
    expect(() => cleanSprintRule({ for: ['M4I1L1'] })).toThrow();
    expect(() => cleanSprintRule({ cap: 900 })).toThrow();
  });
  it('لا يكون بوابة ولا خدمة ولا اختياريًا', () => {
    expect(() => cleanStageRules({ sprint: {} }, fx.stages, 'approval')).toThrow();
    expect(() => cleanStageRules({ sprint: {}, lane: 'service' }, fx.stages, 'x')).toThrow();
    expect(() => cleanStageRules({ sprint: {}, mode: 'optional' }, fx.stages, 'x')).toThrow();
  });
  it('برنامج بلا سبرنتات لا يتغير فيه شيء', () => {
    const d = { stages: fx.stages, requirements: fx.requirements };
    expect(personalSprints(d, 'M1I1L1')).toBe(d);
    expect(stageRules(fx.stages[0])).not.toHaveProperty('sprint');
    expect(cohortDefinition({ live: d, version: null, cohort: null }).requirements).toHaveLength(fx.requirements.filter((r) => r.active !== false).length);
  });
});

describe('ما كشفه حكم الخبراء (2026-12-22)', () => {
  const D = (n) => `2027-01-${String(n).padStart(2, '0')}`;
  it('إنقاص سبرنت في أثناء الرحلة لا يزيد جلسات سبرنت مضى: جلساته إلى جاره', () => {
    const d = make();
    const full = TRACK_KEYS.find((k) => sprints(personalSprints(d, k)).length === 5);
    const need = (o) => Object.fromEntries(personalSprints(d, full, o).requirements.filter((r) => r.kind === 'coaching').map((r) => [r.stage_key, r.config.sessions_required]));
    const keys = sprints(d).map((s) => s.key);
    const was = need({}), now = need({ overrides: { [keys[4]]: 'exclude' } });
    for (const k of keys.slice(0, 3)) expect(now[k], k).toBe(was[k]);
    expect(now[keys[3]]).toBe(was[keys[3]] + (was[keys[4]] || 0));
  });
  it('جلسة انتهت ولم يؤكَّد حضورها ليست تأخرًا على المشارك', () => {
    const s = (over) => ({ key: 'a', title_ar: 'أ', sprint: { n: 1 }, status: 'active', window: { from: D(1), to: D(10) }, items: [{ id: 'c', kind: 'coaching', status: 'pending', required: true, activity: { type: 'coaching', can_book: false, sessions: [{ status: 'booked', awaiting: true }], ...over } }] });
    expect(overdueSprint([s({})], Date.parse('2027-01-25T09:00:00Z'))).toBeNull();
    expect(overdueSprint([s({ can_book: true })], Date.parse('2027-01-25T09:00:00Z'))).toMatchObject({ days: 15 });
    expect(overdueSprint([s({ sessions: [] })], Date.parse('2027-01-25T09:00:00Z'))).toMatchObject({ days: 15 });
  });
  it('معلم سبرنت سلّمه صاحبه وينتظر خبيره: بانتظار المراجع لا متأخر', () => {
    const ms = [{ id: 'm', stage_key: 'a', title_ar: 'م', anchor: 'stage_end', offset_days: 0, complete: 'stage', active: true }];
    const o = { stages: [{ key: 'a', sort: 1, active: true, duration_days: 7 }], cohort: { starts_on: D(1) }, today: '2027-03-01' };
    expect(milestoneStatuses(ms, o)[0].status).toBe('late');
    expect(milestoneStatuses(ms, { ...o, handed: new Set(['a']) })[0]).toMatchObject({ status: 'awaiting_reviewer', late_days: 0 });
  });
  it('معالم الدفعة المثبتة تبقى حيث كانت في نسختها، والنسخة القديمة تقرأ الحي', () => {
    const live = [{ id: 'm1', stage_key: 's1' }, { id: 'm2', stage_key: 's1' }, { id: 'm3', stage_key: 's9' }, { id: 'm4', stage_key: null }];
    expect(pinnedMilestones(live, { stages: [] })).toBe(live);
    expect(pinnedMilestones(live, { stages: [{ key: 's1' }, { key: 's2' }], milestone_stages: { m1: 's1', m2: 's2' } }).map((m) => [m.id, m.stage_key])).toEqual([['m1', 's1'], ['m2', 's2'], ['m4', null]]);
  });
  it('sprintsMove: التوزيع والمتلقون والمدة تُراجع، والاسم والبند الجديد لا', () => {
    const d = make();
    const [a, b] = sprints(d);
    const edit = (key, x) => ({ ...d, stages: d.stages.map((s) => (s.key === key ? { ...s, ...x } : s)) });
    expect(sprintsMove(d, edit(a.key, { title_ar: 'اسم آخر' }))).toBe(false);
    expect(sprintsMove(d, { ...d, requirements: [...d.requirements, { id: 'جديد', stage_key: a.key, kind: 'check' }] })).toBe(false);
    expect(sprintsMove(d, edit(a.key, { duration_days: 21 }))).toBe(true);
    expect(sprintsMove(d, edit(b.key, { rules: { ...b.rules, sprint: { ...b.rules.sprint, for: ['M1I1L1'] } } }))).toBe(true);
    const own = d.requirements.map((r, i) => ({ ...r, id: `r${i}` }));
    const moved = own.map((r) => (r.stage_key === a.key ? { ...r, stage_key: b.key } : r));
    expect(sprintsMove({ ...d, requirements: own }, { ...d, requirements: moved })).toBe(true);
    expect(sprintsMove({ stages: [{ key: 'x', duration_days: 1 }] }, { stages: [{ key: 'x', duration_days: 9 }] })).toBe(false);
  });
  it('اليوم الحي في سبرنت لا يصل الجميع يُنبَّه إليه', () => {
    const day = { kind: 'workshop', title_ar: 'اليوم الحي', required: true };
    const codes = (x) => sprintIssues([{ title_ar: 'أ', for: ['M1I1L1'], reads: [], docs: [], others: [x] }]).map((i) => i.code);
    expect(codes(day)).toContain('live_partial');
    expect(codes({ ...day, required: false })).not.toContain('live_partial');
  });
});
