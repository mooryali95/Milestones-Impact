// «ساعدني أختار»: كل توصية من القوالب والبرامج القائمة، وما يُقال عن الحمل يصدّقه محرك السبرنتات نفسه على المحتوى المصدّر
import { describe, expect, it } from 'vitest';
import fx from '../../leaders-app/src/sprint.fixture.json';
import { autoCounts, SPRINT_CAP_DEFAULT, SPRINT_CAP_SLACK, sprintHours, TRACK_KEYS } from '../../supabase/functions/leaders-api/sprint.js';
import { distribute, SPRINT_DAYS, SPRINT_TEMPLATES, sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { answered, COHORT_QUESTIONS, leftAfterCreate, PROGRAM_QUESTIONS, programAdvice, templateAdvice, weeksOf } from './journey-advice.js';

const library = { modules: fx.modules, models: fx.models, labs: fx.labs };
const all = (q) => q.reduce((acc, x) => acc.flatMap((a) => x.options.map((o) => ({ ...a, [x.key]: o.key }))), [{}]);
const TRACKS = { start: TRACK_KEYS.filter((k) => /^M1I1L1$/.test(k)), mixed: TRACK_KEYS, senior: TRACK_KEYS.filter((k) => /^M3I3L3$/.test(k)) };
// أعلى ساعات سبرنت يتلقاها أصحاب المسار في برنامج من n
const peak = (n, k) => { const l = distribute(n, library, fx.loads); return Math.max(...sprintHours(l, fx.loads[k], autoCounts(l, fx.loads).counts[k])); };
const CAP = SPRINT_CAP_DEFAULT + SPRINT_CAP_SLACK;

describe('قالب البرنامج الجديد', () => {
  it('لكل جواب توصية وبديل مختلفان، من القوالب القائمة وحدها، وبسبب مكتوب', () => {
    for (const a of all(PROGRAM_QUESTIONS)) {
      const { pick, alt } = templateAdvice(a);
      for (const x of [pick, alt]) { expect(SPRINT_TEMPLATES.map((t) => t.key)).toContain(x.template); expect(x.why.length).toBeGreaterThan(10); }
      expect([pick.template, pick.count]).not.toEqual([alt.template, alt.count]);
    }
  });
  it('الموصى به لا يتجاوز الوقت المتاح', () => {
    for (const a of all(PROGRAM_QUESTIONS)) expect(weeksOf(templateAdvice(a).pick.count), JSON.stringify(a)).toBeLessThanOrEqual(Number(a.weeks));
  });
  it('التنبيه إلى الحمل صادق: ما بلا تنبيه تحت السقف لأصحابه، وما نُبّه إليه يتجاوزه فعلًا', () => {
    for (const a of all(PROGRAM_QUESTIONS).filter((x) => x.goal === 'full')) for (const x of Object.values(templateAdvice(a))) {
      const top = Math.max(...TRACKS[a.who].map((k) => peak(x.count, k)));
      if (x.heavy) expect(top, `${JSON.stringify(a)} ${x.title}`).toBeGreaterThan(CAP); else expect(top, `${JSON.stringify(a)} ${x.title}`).toBeLessThanOrEqual(CAP);
    }
  });
  it('من في المستوى التأسيسي يتلقى ثلاثة سبرنتات وإن زاد العدد، كما يقول السبب', () => {
    for (const n of [3, 5, 6]) expect(autoCounts(distribute(n, library, fx.loads), fx.loads).counts.M1I1L1).toBe(3);
  });
  it('المدة المذكورة هي ما يبنيه القالب', () => {
    const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library, loads: fx.loads, stamp: 't' });
    const s = p.stages.filter((x) => x.rules?.sprint);
    expect(s.every((x) => x.duration_days === SPRINT_DAYS)).toBe(true);
    expect(weeksOf(s.length)).toBe(10);
    expect(templateAdvice({ who: 'mixed', weeks: '10', goal: 'full' }).pick.title).toBe('«قيادي متكامل»: 5 سبرنتات في 10 أسابيع');
  });
});

describe('برنامج الدفعة من القائم', () => {
  const v = [{ id: 'v', number: 1 }];
  const programs = [
    { id: 'old', name: 'القديم', is_default: true, requirements: 20, sprints: 0, versions: v },
    { id: 'five', name: 'القادة', requirements: 30, sprints: 5, versions: v },
    { id: 'three', name: 'المكثف', requirements: 30, sprints: 3, versions: v },
    { id: 'gone', name: 'مؤرشف', requirements: 30, sprints: 5, versions: v, archived_at: '2026-01-01' },
    { id: 'blank', name: 'لم يُنشر', requirements: 23, sprints: 5, versions: [] },
    { id: 'empty', name: 'فارغ', requirements: 0, sprints: 5, versions: [] },
  ];
  it('المنشور المطابق أولًا ثم الأقرب، بلا مؤرشف ولا فارغ', () => {
    expect(programAdvice({ who: 'mixed', weeks: '10' }, programs)).toMatchObject({ pick: { program_id: 'five' }, alt: { program_id: 'three' }, build: '' });
    expect(programAdvice({ who: 'start', weeks: '10' }, programs).pick?.program_id).toBe('three');
  });
  it('لا مطابق: يُقال، ومعه القالب الذي يُنشأ منه، والأطول من الوقت يُسمى', () => {
    const r = programAdvice({ who: 'mixed', weeks: '6' }, programs.filter((p) => p.id !== 'three'));
    expect(r.pick).toMatchObject({ program_id: 'five' });
    expect(r.pick?.why).toBe('الموصى به لهم 3 سبرنتات، وهذا أكثر.');
    expect(r.build).toContain('«مكثف»');
  });
  it('غير المنشور لا يسبق منشورًا وإن طابق عدده، ويُقال إنه لم يُنشر', () => {
    const r = programAdvice({ who: 'mixed', weeks: '10' }, programs.filter((p) => ['blank', 'three'].includes(p.id)));
    expect(r.pick?.program_id).toBe('three');
    expect(r.alt?.why).toContain('لم يُنشر بعد');
    expect(r.build).toContain('«قيادي متكامل»');
  });
  it('تعديل لم يُنشر يُقال، لأن الدفعة تبدأ على آخر نسخة', () => {
    expect(programAdvice({ who: 'mixed', weeks: '10' }, [{ ...programs[1], draft_changed: true }]).pick?.why).toContain('لم تُنشر');
  });
  it('تعذّر قراءة العدد لا يُقرأ «بلا سبرنتات» ولا يدعو إلى إنشاء برنامج ثان', () => {
    const r = programAdvice({ who: 'mixed', weeks: '10' }, [{ ...programs[1], sprints: null }]);
    expect(r.pick?.why).toContain('تعذّرت قراءة');
    expect(r.build).toBe('');
  });
  it('برنامج بلا سبرنتات لا تُنسب له مدة، وبلا برنامج لا توصية', () => {
    expect(programAdvice({ who: 'mixed', weeks: '10' }, [programs[0]]).pick?.why).toContain('راجع مدتها');
    expect(programAdvice({ who: 'mixed', weeks: '10' }, [])).toMatchObject({ pick: null, alt: null });
  });
  it('لا جواب قبل اكتمال الأسئلة', () => {
    expect(answered(COHORT_QUESTIONS, { who: 'mixed' })).toBe(false);
    expect(answered(COHORT_QUESTIONS, { who: 'mixed', weeks: '6' })).toBe(true);
  });
});

describe('ما يبقى بعد الإنشاء', () => {
  const programs = [{ id: 'p', name: 'القادة', requirements: 5, versions: [] }];
  const orgs = [{ id: 'o', name: 'منظومة', status: 'active', default_advisor: { id: 'e', full_name: 'المستشار' } }];
  const keys = (v, o = orgs) => leftAfterCreate({ v: { program_id: 'p', status: 'open', ...v }, orgs: o, programs, cohorts: [{ id: 'c', name: 'سابقة', organization_id: 'o', status: 'running', created_at: '2026-01-01' }] }).map((x) => x.key);
  it('دفعة جهة بمستشار افتراضي ومواعيد: يبقى الأعضاء وحدهم', () => {
    expect(keys({ kind: 'org', organization_id: 'o', starts_on: '2027-01-01', ends_on: '2027-06-01' })).toEqual(['members']);
  });
  it('بلا مواعيد ولا مستشار: كلها تُذكر', () => {
    expect(leftAfterCreate({ v: { kind: 'individuals', program_id: 'p', status: 'open', ends_on: '2027-05-01' }, programs })[0].detail).toBe('تاريخ النهاية 2027-05-01 بلا تاريخ بداية');
    expect(keys({ kind: 'individuals' })).toEqual(['period', 'schedule', 'advisor', 'members']);
  });
  it('المخطط لها: يقولها تنبيه المعالج في الخطوة نفسها، فلا تتكرر هنا', () => {
    expect(keys({ kind: 'org', organization_id: 'o', status: 'planned', starts_on: '2027-01-01', ends_on: '2027-06-01' })).toEqual(['members']);
  });
});
