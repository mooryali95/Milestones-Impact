import { describe, expect, it } from 'vitest';
import { followList, isToday, personLine, sharedScope, XP_DAY_AR, XP_PEER_AR, XP_PEOPLE_AR } from './xp-people-text.js';

const p = (over = {}) => ({ participant_id: 'p1', name: 'نورة', org_id: 'o1', org_name: 'هيئة الأفق', org: 'هيئة الأفق', cohort: 'دفعة الرياض', advisor: true, stage: 'التطبيق', progress: 45, level_ar: 'متوسط', approved: true, ...over });

describe('ما يشترك فيه كل من في القائمة', () => {
  it('يُقال مرة، ولا يُعاد في الصف', () => {
    const s = sharedScope([p(), p({ participant_id: 'p2' })]);
    expect(s).toMatchObject({ org: true, cohort: true, role: true });
    expect(s.line).toContain('دفعة الرياض');
    expect(personLine(p(), s)).toBe('في التطبيق، أنجز 45٪، مستواه متوسط');
  });
  it('ما اختلف فيه واحد لا يُقال عن الجميع، ويبقى في الصف', () => {
    const items = [p(), p({ participant_id: 'p2', cohort: 'دفعة جدة' })];
    const s = sharedScope(items);
    expect(s).toMatchObject({ org: true, cohort: false });
    expect(s.line).not.toContain('الرياض');
    expect(personLine(items[1], s)).toMatch(/^دفعة جدة، /);
  });
  it('من لا دفعة له لا يُحسب على دفعة غيره، والقائمة الفارغة بلا سطر', () => {
    expect(sharedScope([p({ cohort: '' }), p()]).cohort).toBe(false);
    expect(sharedScope([])).toEqual({ line: '', org: false, cohort: false, role: false });
  });
});

describe('سطر المشارك', () => {
  const all = { org: true, cohort: true, role: true };
  it('المستوى المبدئي يُقال مبدئيًا، والمخفي لا يُقال رقمًا، ومن لم يُقس يُقال عنه ذلك', () => {
    expect(personLine(p({ approved: false }), all)).toContain('مستواه متوسط (مبدئي)');
    const hidden = personLine(p({ level_ar: null, level_hidden: true }), all);
    expect(hidden).toContain('مستواه ');
    expect(hidden).not.toContain('متوسط');
    expect(personLine(p({ level_ar: null }), all)).toContain('بلا قياس بعد');
  });
  it('ما لم يصل من الخادم لا يُخترع له صفر', () => expect(personLine(p({ progress: null }), all)).not.toContain('أنجز'));
});

describe('تحتاج متابعتك', () => {
  it('كل مشارك مرة بأسبابه كلها، والمتأخر أولًا', () => {
    const l = followList({ idle: [{ participant_id: 'a', name: 'فهد', days: 9 }, { participant_id: 'b', name: 'هند', days: 8 }], late: [{ participant_id: 'b', name: 'هند', title: 'خط الأساس', days: 6 }] });
    expect(l.map((x) => x.participant_id)).toEqual(['b', 'a']);
    expect(l[0].why).toHaveLength(2);
    expect(l[0].why[0]).toContain('«خط الأساس» متأخر');
  });
  it('معلمان متأخران سببان، والسبب نفسه مرة، ومن هو خبيره لا يضيع', () => {
    const l = followList({ late: [{ participant_id: 'a', title: 'الأول', days: 3 }, { participant_id: 'a', title: 'الثاني', days: 2, mentor: true }, { participant_id: 'a', title: 'الثاني', days: 2 }] });
    expect(l).toHaveLength(1);
    expect(l[0].why).toHaveLength(2);
    expect(l[0].mentor).toBe(true);
  });
  it('لا أحد: قائمة فارغة', () => expect(followList()).toEqual([]));
});

describe('جلسة اليوم بتوقيت الرياض', () => {
  const now = Date.parse('2026-12-30T18:00:00Z'); // 9 مساءً في الرياض
  const s = (a, b, open) => ({ starts_at: a, ends_at: b, open });
  it('صباح الغد ليس اليوم ولو كان بعد ساعات', () => expect(isToday(s('2026-12-31T05:00:00Z', '2026-12-31T08:00:00Z'), now)).toBe(false));
  it('جلسة انتهت صباح اليوم من اليوم: ورقتها قد تلزم', () => expect(isToday(s('2026-12-30T05:00:00Z', '2026-12-30T08:00:00Z'), now)).toBe(true));
  it('بعد منتصف ليل الرياض وقبل منتصف ليل غرينتش: يوم الرياض هو الحكم', () => {
    const late = Date.parse('2026-12-30T22:00:00Z');
    expect(isToday(s('2026-12-31T06:00:00Z', '2026-12-31T08:00:00Z'), late)).toBe(true);
    expect(isToday(s('2026-12-30T06:00:00Z', '2026-12-30T08:00:00Z'), late)).toBe(false);
  });
  it('قائمة الآن وقد بدأت أمس', () => expect(isToday(s('2026-12-29T18:00:00Z', '2026-12-30T19:00:00Z'), now)).toBe(true));
  it('بلا موعد مقروء: ما يقوله الخادم', () => { expect(isToday({ open: true }, now)).toBe(true); expect(isToday({}, now)).toBe(false); expect(isToday(null, now)).toBe(false); });
});

describe('النصوص', () => {
  it('بلا شرطات، والعدد بصيغته', () => {
    const flat = (o) => Object.values(o).flatMap((v) => (typeof v === 'function' ? [v(1), v(2), v(3), v(11)] : Array.isArray(v) ? v.flat() : [v]));
    for (const t of [XP_PEOPLE_AR, XP_DAY_AR, XP_PEER_AR].flatMap(flat)) expect(String(t)).not.toMatch(/[-–—]/);
    expect(XP_PEOPLE_AR.list360(2)).toBe('قائمة 360، اسمان');
    expect(XP_DAY_AR.assignments(11)).toBe('11 دفعة');
  });
});
