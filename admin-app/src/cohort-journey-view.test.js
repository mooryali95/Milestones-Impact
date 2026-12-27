// ما يُعرض على المحور الواحد في تبويب «الرحلة»: جملة الصدر بكل حالات الدفعة، والنوافذ، ومقياس السحب، وأفعال اليوم
import { describe, expect, it } from 'vitest';
import { cohortTimeline, dropToEdit, journeyLanes, mergeEdit, planDraft } from './cohort-journey.js';
import { timelineAxis } from '../../supabase/functions/leaders-api/journey-timeline.js';
import {
  afterAr, axisTicks, dayActions, dayParts, dayPlace, dragScale, editLead, hereAria, journeyLead, journeyMilestones, labelPlace, lateAr, milestoneFrom, openDefault, outsideLines, windowAr,
} from './cohort-journey-view.js';

const stages = [
  { key: 'profile', title_ar: 'الملف الشخصي', phase: 'admission', sort: 1, duration_days: 5, active: true },
  { key: 'training', title_ar: 'التدريب', phase: 'qualification', sort: 2, duration_days: 14, active: true },
  { key: 'final', title_ar: 'العرض النهائي', phase: 'impact', sort: 3, duration_days: 10, active: true },
];
const def = { stages, requirements: [], sessions: [] };
const cohort = { id: 'c1', starts_on: '2026-11-02', ends_on: '2026-11-30', schedule: {} };
const at = (day, c = cohort, d = def) => cohortTimeline(d, c, `${day}T09:00:00Z`);

describe('جملة الصدر من حال الدفعة الحقيقي', () => {
  it('لم تبدأ: كم بقي، ومن أين إلى أين', () => {
    const l = journeyLead(at('2026-10-30'), cohort);
    expect(l).toMatchObject({ kind: 'before', line: 'تبدأ الدفعة بعد 3 أيام' });
    expect(l.small).toContain('من 2 نوفمبر إلى 30 نوفمبر');
    expect(journeyLead(at('2026-11-01'), cohort).line).toBe('تبدأ الدفعة غدًا');
  });
  it('في مرحلة: متى تنتهي، وفي أي أسبوع، ومتى تنتهي الرحلة', () => {
    const l = journeyLead(at('2026-11-16'), cohort);
    expect(l).toMatchObject({ kind: 'now', stage: 'training', line: 'تنتهي مرحلة التدريب بعد 4 أيام' });
    expect(l.small).toBe('الأسبوع 3 من 5، وتنتهي الرحلة 30 نوفمبر');
    expect(journeyLead(at('2026-11-20'), cohort).line).toBe('تنتهي مرحلة التدريب اليوم');
    expect(journeyLead(at('2026-11-19'), cohort).line).toBe('تنتهي مرحلة التدريب غدًا');
  });
  it('بين مرحلتين: ما القادمة ومتى تبدأ', () => {
    const c = { ...cohort, schedule: { final: { start: '2026-11-25', end: '2026-11-30' } } };
    const l = journeyLead(at('2026-11-22', c), c);
    expect(l).toMatchObject({ kind: 'between', stage: 'final', line: 'تبدأ مرحلة العرض النهائي بعد 3 أيام' });
  });
  it('انتهت، وبلا تاريخ، ومفتوحة، وبلا مراحل', () => {
    expect(journeyLead(at('2027-01-10'), cohort)).toMatchObject({ kind: 'ended', line: 'انتهت الرحلة 30 نوفمبر' });
    const u = { ...cohort, starts_on: null };
    expect(journeyLead(at('2026-11-16', u), u)).toMatchObject({ kind: 'undated', line: 'الدفعة بلا تاريخ بداية' });
    const o = { ...cohort, is_default: true };
    expect(journeyLead(at('2026-11-16', o), o)).toMatchObject({ kind: 'open', line: 'المدد تبدأ من يوم دخول كل مشارك' });
    expect(journeyLead(at('2026-11-16', cohort, { stages: [], requirements: [], sessions: [] }), cohort).kind).toBe('empty');
    expect(journeyLead(null, cohort).kind).toBe('empty');
  });
  it('تجاوز نهاية الدفعة يُقال بفارقه، ومتابعة الأثر المقصودة لا تُقال تجاوزًا', () => {
    const c = { ...cohort, ends_on: '2026-11-28' };
    expect(journeyLead(at('2026-11-16', c), c).small).toContain('بعد نهاية الدفعة بيومين');
    expect(journeyLead(at('2026-11-16', c), c, { impact: true }).small).not.toContain('بعد نهاية الدفعة');
  });
  it('لا undefined ولا نقطة وسطى في أي حال', () => {
    for (const d of ['2026-10-01', '2026-11-02', '2026-11-16', '2026-11-30', '2027-02-01']) {
      const l = journeyLead(at(d), cohort);
      expect(`${l.line} ${l.small}`).not.toMatch(/undefined|null|NaN| · /);
    }
  });
});

describe('جملة وضع التعديل', () => {
  const longer = at('2026-11-16', { ...cohort, schedule: { training: { days: 17 } } });
  it('بلا تعديل، ثم أثره على النهاية بعدد التعديلات', () => {
    expect(editLead({ draft: { edits: 0, errors: [] }, model: at('2026-11-16'), saved: at('2026-11-16') }).line).toBe('عدّل مدة أي مرحلة');
    const l = editLead({ draft: { edits: 1, errors: [] }, model: longer, saved: at('2026-11-16') });
    expect(l.line).toBe('تتأخر نهاية الرحلة 3 أيام');
    expect(l.small).toContain('بعد نهاية الدفعة بـ3 أيام'); expect(l.small).toContain('تعديل واحد غير محفوظ');
    expect(editLead({ draft: { edits: 2, errors: [] }, model: at('2026-11-16'), saved: longer }).line).toBe('تتقدم نهاية الرحلة 3 أيام');
    expect(editLead({ draft: { edits: 2, errors: [] }, model: at('2026-11-16'), saved: at('2026-11-16') })).toMatchObject({ line: 'نهاية الرحلة لا تتغير' });
  });
  it('خطأ في المسودة يُقال مكان الأثر', () => {
    expect(editLead({ draft: { edits: 1, errors: [{ msg: 'السبب' }] }, model: longer, saved: longer })).toEqual({ line: 'الخطة لا تُحفظ بهذا التعديل', small: 'السبب', bad: true });
  });
});

describe('المحور', () => {
  it('نافذة المرحلة: الشهر مرة حين يتحد، وبالأسابيع بلا تاريخ', () => {
    expect(windowAr(at('2026-11-16'), 'training')).toBe('7 إلى 20 نوفمبر');
    const c = { ...cohort, starts_on: '2026-11-23' };
    expect(windowAr(at('2026-11-24', c), 'training')).toBe('28 نوفمبر إلى 11 ديسمبر');
    const u = { ...cohort, starts_on: null };
    expect(windowAr(at('2026-11-16', u), 'profile')).toBe('الأسبوع 1');
    expect(windowAr(at('2026-11-16', u), 'training')).toBe('الأسابيع 1 إلى 3');
    expect(windowAr(at('2026-11-16'), 'x')).toBe('');
  });
  it('مقياس السحب خطي: موضع كل حد هو موضعه المرسوم، ومنطق الإفلات القائم يعمل عليه', () => {
    const m = at('2026-11-16');
    const sc = dragScale(m);
    const ax = timelineAxis(m);
    for (const r of ax.rows) expect(sc.slots.find((s) => s.from === sc.spans[r.key][0]).at).toBeCloseTo(r.at, 1);
    expect(sc.slots.at(-1).at + sc.slots.at(-1).width).toBeCloseTo(100, 5);
    expect(dragScale({ empty: true })).toBe(null);
    // سحب طرف «التدريب» بعرض ثلاثة أيام مرسومة يضيف ثلاثة أيام بالضبط
    const edit = { days: {}, off: {}, with: {}, offset: {}, until: {} };
    const draft = planDraft({ def, cohort, edit });
    const r = dropToEdit({ scale: sc, draft, key: 'training', kind: 'end', pct: (3 / sc.total) * 100, stage: stages[1] });
    expect(planDraft({ def, cohort, edit: mergeEdit(edit, r.patch) }).rows.training.days).toBe(17);
  });
  it('مدة الشريط لا تغطي يومًا خارج مرحلته، وتنزل على الهاتف عن علامة اليوم', () => {
    expect(labelPlace({ at: 0, width: 10, dots: [] }, '4 أيام').side).toBe('after');
    expect(labelPlace({ at: 85, width: 15, dots: [] }, '4 أيام').side).toBe('before');
    expect(labelPlace({ at: 2, width: 96, dots: [] }, '4 أيام').side).toBe('in');
    expect(labelPlace({ at: 5, width: 20, dots: [{ at: 30 }] }, '4 أيام').side).toBe('in');
    expect(labelPlace({ at: 5, width: 20, dots: [{ at: 15 }] }, '4 أيام').side).toBe('after');
    expect(labelPlace({ at: 0, width: 10, dots: [] }, '4 أيام', 12).over).toBe(true);
    expect(labelPlace({ at: 0, width: 10, dots: [] }, '4 أيام', 60).over).toBe(false);
  });
  it('أسماء الأشهر لا تزاحم «اليوم»', () => {
    const axis = { months: [{ at: 0, width: 40, label: 'نوفمبر 2026' }, { at: 40, width: 40, label: 'ديسمبر 2026' }, { at: 80, width: 5, label: 'يناير 2027' }], weeks: [], today: { at: 43 } };
    const t = axisTicks(axis);
    expect(t.ticks.map((x) => x.label)).toEqual(['نوفمبر', t.flip ? 'ديسمبر' : '', '']);
    expect(axisTicks(null)).toEqual({ ticks: [], flip: false });
  });
});

describe('ما يُفتح ويُقرأ في السطر', () => {
  const lanes = journeyLanes(at('2026-11-16'), { def, cohort, milestones: [
    { id: 'm1', title_ar: 'نهاية التدريب', anchor: 'stage_end', stage_key: 'training', offset_days: 0, active: true, sort: 1 },
    { id: 'm2', title_ar: 'التقرير الختامي', anchor: 'cohort_end', offset_days: 0, active: true, sort: 2 },
  ] });
  it('الجارية ذات الأيام تُفتح أولًا، وإلا الجارية', () => {
    expect(openDefault(lanes, () => true)).toEqual(['training']);
    expect(openDefault(lanes, () => false)).toEqual(['training']);
    const before = journeyLanes(at('2026-10-01'), { def, cohort, milestones: [] });
    expect(openDefault(before, (k) => k === 'final')).toEqual(['final']);
    expect(openDefault(before, () => false)).toEqual([]);
    expect(openDefault(null, () => true)).toEqual([]);
  });
  it('المعالم مرة لكل معلم بترتيب مواعيدها، وما يقوله اسمه لا يُكرر', () => {
    const list = journeyMilestones(lanes);
    expect(list.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(milestoneFrom(list[0])).toBe('');
    expect(milestoneFrom({ title: 'تسليم', anchor_ar: 'نهاية مرحلة بعد 3 أيام', stage_title: 'التدريب', source: 'schedule', source_ar: 'من جدول الدفعة' })).toBe('نهاية التدريب بعد 3 أيام، من جدول الدفعة');
  });
  const row = (o = {}) => ({ active: true, undated: false, started: false, held: false, invited: false, qr: true, can_invite: true, expected: 5, mode: 'in_person', place_ar: 'القاعة', raw: { starts_at: '2026-11-18T06:00:00Z', ends_at: '2026-11-18T09:00:00Z' }, ...o });
  it('تاريخ اليوم ومكانه', () => {
    expect(dayParts(row(), '2026-11-16')).toEqual({ big: '18', small: 'نوفمبر', today: false });
    expect(dayParts(row(), '2026-11-18')).toMatchObject({ big: 'اليوم', today: true });
    expect(dayParts(row({ undated: true }), '2026-11-18').small).toBe('بلا موعد');
    expect(dayPlace(row())).toBe('القاعة');
    expect(dayPlace(row({ mode: 'online' }))).toBe('عن بعد، بلا رابط بعد');
    expect(dayPlace(row({ mode: 'online', raw: { join_url: 'https://x.sa' } }))).toBe('عن بعد');
  });
  it('كل فعل يصل إليه من يعمل: واحد ظاهر والبقية في القائمة، بلا تكرار ولا نقص', () => {
    const keys = (r, o) => { const a = dayActions(r, o); return [a.main?.key, a.rest.map((x) => x.key)]; };
    const w = { canWrite: true, today: '2026-11-16' };
    expect(keys(row(), w)).toEqual(['invite', ['qr', 'attendance', 'edit', 'cancel']]);
    expect(keys(row(), { ...w, today: '2026-11-18' })).toEqual(['qr', ['attendance', 'invite', 'edit', 'cancel']]);
    expect(keys(row({ started: true, held: true }), w)).toEqual(['attendance', ['qr', 'invite', 'edit', 'cancel']]);
    expect(keys(row({ active: false }), w)[0]).toBe('restore');
    expect(keys(row({ undated: true, can_invite: false }), w)[0]).toBe('edit');
    // من يقرأ فقط: لا كتابة
    const ro = dayActions(row(), { canWrite: false, today: '2026-11-16' });
    expect([ro.main, ...ro.rest].map((x) => x.key).sort()).toEqual(['attendance', 'qr']);
  });
  it('الأعداد متفقة نحويًا', () => {
    expect([afterAr(0), afterAr(1), afterAr(2)]).toEqual(['اليوم', 'غدًا', 'بعد يومين']);
    expect(lateAr(1)).toBe('متأخر واحد');
    expect(hereAria('التدريب', { here: 5, late: 0 })).toBe('المشاركون في مرحلة التدريب الآن: 5. اعرضهم');
  });
  it('أيام خارج المرحلة: سطر لكل نشاط بأيامه، واليوم الواحد بجملته كما هي', () => {
    const o = (date, x = {}) => ({ session: date, date, activity: 'أيام التدريب', stage: 'training', stage_title: 'التدريب', window_ar: '1 إلى 5 نوفمبر', text: `يوم ${date}`, ...x });
    expect(outsideLines([o('2026-12-24'), o('2026-11-30'), o('2026-12-17'), o('2026-12-17', { session: 'b' })])).toEqual([
      { key: 'training|أيام التدريب', stage: 'training', text: '«أيام التدريب» في 30 نوفمبر و17 و24 ديسمبر، خارج نافذة «التدريب» (1 إلى 5 نوفمبر)' }]);
    expect(outsideLines([o('2026-12-24')])[0].text).toBe('يوم 2026-12-24');
    expect(outsideLines([o('2026-12-24'), o('2026-12-25', { stage: 'final' })]).map((x) => x.stage)).toEqual(['training', 'final']);
    expect(outsideLines([])).toEqual([]);
  });
});
