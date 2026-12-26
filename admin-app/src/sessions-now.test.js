// رأس «الحضور والجلسات» وأسبوعها (التصميم المعتمد 2026-12-24)
import { describe, expect, it } from 'vitest';
import { dayLines, eventsOf, headSay, lastHeld, monthOf, monthShift, nextEvent, noteOf, readNote, undatedAr, undatedOf, waitingOf, weekDays, weekOf, whenDay } from './sessions-now.js';

const NOW = Date.parse('2026-12-24T09:00:00Z');
const today = '2026-12-24';
const data = {
  cohorts: [{ id: 'c1', name: 'دفعة الخريف' }],
  requirements: [{ id: 'r1', kind: 'workshop', config: { verify: 'manual' } }],
  workshops: [
    { id: 'w1', requirement_id: 'r1', cohort_id: 'c1', title_ar: 'ورشة الأثر', starts_at: '2026-12-20T06:00:00Z', ends_at: '2026-12-20T09:00:00Z', attended: 22, expected: 24 },
    { id: 'w2', requirement_id: 'r1', cohort_id: 'cx', title_ar: 'لاحقة', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T09:00:00Z', attended: 0, verify: 'qr' },
    { id: 'w3', requirement_id: 'r1', title_ar: 'بلا موعد' },
    { id: 'w4', requirement_id: 'r1', title_ar: 'موقوفة', active: false, starts_at: '2026-12-24T12:00:00Z', ends_at: '2026-12-24T13:00:00Z' },
  ],
  coaching: [
    { id: 's1', status: 'booked', starts_at: '2026-12-22T13:00:00Z', ends_at: '2026-12-22T14:00:00Z', participants: { full_name: 'نورة' }, experts: { full_name: 'أحمد' } },
    { id: 's2', status: 'attended', starts_at: '2026-12-22T10:00:00Z', ends_at: '2026-12-22T11:00:00Z', participants: { full_name: 'فهد' } },
    { id: 's3', status: 'booked', starts_at: '2026-12-26T13:00:00Z', ends_at: '2026-12-26T14:00:00Z', participants: { full_name: 'سارة' } },
    { id: 's4', status: 'cancelled', starts_at: '2026-12-24T13:00:00Z', ends_at: '2026-12-24T14:00:00Z' },
  ],
  coaching_groups: [
    { id: 'g1', title: 'توجيه جماعي', status: 'scheduled', cohort: 'دفعة الخريف', starts_at: '2026-12-24T16:00:00Z', ends_at: '2026-12-24T17:30:00Z', count: 8, attended: 0 },
    { id: 'g0', title: 'توجيه سابق', status: 'scheduled', awaiting: true, starts_at: '2026-12-21T16:00:00Z', ends_at: '2026-12-21T17:00:00Z', count: 6, attended: 0 },
    { id: 'gx', title: 'ملغاة', status: 'cancelled', starts_at: '2026-12-24T18:00:00Z', ends_at: '2026-12-24T19:00:00Z' },
  ],
};
const ev = eventsOf(data, NOW);

describe('ما ينتظر تأكيد الحضور', () => {
  it('المنتهية غير المؤكدة وحدها من النوعين، الأقدم أولًا، ولا حجز قادم', () => {
    expect(waitingOf(data, NOW).map((x) => x.key)).toEqual(['g-g0', 'c-s1']);
  });
  it('جملة الرأس: المنتظر، ثم اليوم، ثم القادم، ثم لا شيء', () => {
    expect(headSay({ waiting: 2, events: ev, today, now: NOW })).toBe('جلستان تنتظران تأكيد الحضور');
    expect(headSay({ waiting: 5, today })).toBe('5 جلسات تنتظر تأكيد الحضور');
    expect(headSay({ events: ev, today, now: NOW })).toBe('جلسة واحدة اليوم');
    expect(headSay({ events: ev.filter((e) => e.key === 'w-w2'), today, now: NOW })).toMatch(/^الجلسة القادمة الثلاثاء، 5 يناير/);
    expect(headSay({ events: [], today, now: NOW })).toBe('لا جلسات قادمة');
  });
});

describe('الأسبوع', () => {
  it('من الأحد إلى السبت بتوقيت الرياض، وينتقل أسبوعًا', () => {
    expect(weekDays(today)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26']);
    expect(weekDays(today, 1)[0]).toBe('2026-12-27');
    expect(weekDays('2026-12-20')[0]).toBe('2026-12-20');
  });
  it('الملغاة والموقوفة وما بلا موعد لا تظهر، وكل يوم بسطوره', () => {
    expect(ev.map((e) => e.key)).toEqual(['w-w1', 'g-g0', 'c-s2', 'c-s1', 'g-g1', 'c-s3', 'w-w2']);
    const w = weekOf(ev, weekDays(today), today, NOW);
    expect(w[0].lines).toEqual([{ key: 'w-w1', title: 'ورشة الأثر', note: 'حضر 22 من 24' }]);
    expect(w[1].lines[0]).toMatchObject({ title: 'توجيه سابق', warn: true });
    expect(w[2].lines).toEqual([{ key: 'singles', title: 'جلستان فرديتان', note: 'واحدة منها تنتظر تأكيد الحضور', warn: true }]);
    expect(w[4]).toMatchObject({ today: true, n: 1 });
    expect(w[4].lines[0].note).toMatch(/^7:00/);
    expect(w[3].lines).toEqual([]);
  });
  it('ما زاد على سطرين يُعد ولا يُخفى بصمت', () => {
    const many = [1, 2, 3, 4].map((i) => ({ ...ev[0], key: `k${i}` }));
    expect(dayLines(many, NOW)).toMatchObject({ cut: 2 });
  });
  it('ورشة انتهت بلا حضور: يُقال إنه لم يُسجَّل، وبلا عدد متوقع يظهر الحاضر وحده', () => {
    expect(noteOf({ ...ev[0], got: 0 }, NOW).note).toBe('لم يُسجَّل حضور');
    expect(noteOf({ ...ev[0], of: null }, NOW).note).toBe('حضر 22');
    expect(noteOf({ ...ev[0], got: 30 }, NOW).note).toBe('حضر 24 من 24');
  });
});

describe('المتطلب الموقوف والبرنامج المؤرشف', () => {
  const w = (id, requirement_id, starts_at, ends_at) => ({ id, requirement_id, title_ar: id, starts_at, ends_at, attended: 3 });
  const past = ['2026-12-20T06:00:00Z', '2026-12-20T09:00:00Z'], next = ['2026-12-24T12:00:00Z', '2026-12-24T13:00:00Z'];
  const hidden = {
    archived_programs: [{ id: 'old', name: 'قديم' }],
    requirements: [{ id: 'on', kind: 'workshop', program_id: 'p', active: true }, { id: 'off', kind: 'workshop', program_id: 'p', active: false }, { id: 'arch', kind: 'workshop', program_id: 'old', active: true }],
    workshops: ['on', 'off', 'arch'].flatMap((r) => [w(`${r}-past`, r, ...past), w(`${r}-next`, r, ...next), w(`${r}-tbd`, r)]),
  };
  it('جلساتهما القادمة وما بلا موعد لا تُعد، وما انعقد منها يبقى في الأسبوع', () => {
    expect(undatedOf(hidden)).toBe(1);
    const list = eventsOf(hidden, NOW);
    expect(list.map((e) => e.raw.id).sort()).toEqual(['arch-past', 'off-past', 'on-next', 'on-past']);
    expect(headSay({ events: list, today, now: NOW })).toBe('جلسة واحدة اليوم');
  });
});

describe('ما لا تحمله القراءة', () => {
  it('الفردية بعد 90 يومًا، ومعها الجماعية مع المستشار بعد 120، ولا يُقال شيء داخل المدة', () => {
    expect(readNote({ from: '2026-12-01', now: NOW })).toBe('');
    const mid = readNote({ from: '2026-09-01', now: NOW }), far = readNote({ from: '2026-08-01', now: NOW });
    expect(mid).toMatch(/الفردية الأقدم من 90 يومًا لا يظهر منها هنا إلا ما ينتظر تأكيد الحضور/);
    expect(mid).not.toMatch(/120/);
    expect(far).toMatch(/90 يومًا.*الجماعية مع المستشار الأقدم من 120 يومًا لا تظهر هنا/);
  });
  it('تعذّر الجماعية يُقال وحده عنها، بلا جملة المدة', () => {
    expect(readNote({ from: '2026-12-01', now: NOW, groupsFailed: true })).toMatch(/^تعذّرت قراءة الجلسات الجماعية مع المستشار/);
    expect(readNote({ from: '2026-08-01', now: NOW, groupsFailed: true })).not.toMatch(/120/);
  });
});

describe('القادمة وآخر ما انعقد', () => {
  it('الأقرب مما لم ينتهِ، ويومها باسمه', () => {
    expect(nextEvent(ev, NOW).key).toBe('g-g1');
    expect(whenDay(ev[4].at, today)).toBe('اليوم');
    expect(whenDay('2026-12-25T06:00:00Z', today)).toBe('غدًا');
  });
  it('طريقة الورشة من جلستها ثم من متطلبها', () => {
    expect(ev.find((e) => e.key === 'w-w1').verify).toBe('manual');
    expect(ev.find((e) => e.key === 'w-w2')).toMatchObject({ verify: 'qr', cohort: 'دفعة مغلقة', of: null });
  });
  it('آخر جلستين بلا المنتظرة، وبلا الفردية', () => {
    expect(lastHeld(ev, NOW)).toMatchObject([{ key: 'w-w1', got: 22, of: 24, day: '2026-12-20' }]);
  });
  it('بلا موعد تُذكر بعددها، والشهر بأيامه', () => {
    expect(undatedOf(data)).toBe(1);
    expect(undatedAr(3)).toBe('3 جلسات بلا موعد');
    expect(monthOf(ev, '2026-12').map((d) => d.day)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-26']);
    expect([monthShift('2026-12', 1), monthShift('2027-01', -1)]).toEqual(['2027-01', '2026-12']);
  });
});
