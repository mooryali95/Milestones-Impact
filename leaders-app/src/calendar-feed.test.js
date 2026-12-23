// رابط التقويم: الأحداث والنص (calendar-feed.js)، وصحة الملف بقارئ مستقل (ical.js من Mozilla) لا بشيفرتنا
import { describe, expect, it } from 'vitest';
import ICAL from 'ical.js';
import { feedEvents, feedText, subscribeLinks } from '../../supabase/functions/leaders-api/calendar-feed.js';
import { hijriAr, hijriMonths } from '../../supabase/functions/leaders-api/blackout.js';
import { stageWindows } from '../../supabase/functions/leaders-api/stage-windows.js';

const stage = (key, sort, title_ar, sprint, days) => ({ key, sort, title_ar, active: true, days, phase: 'qualification', rules: { unlock: 'previous', phase: 'qualification', ...(sprint ? { sprint: { unit: 'سبرنت' } } : {}) } });
const stages = [stage('s1', 1, 'أساس القيادة', true, 14), stage('s2', 2, 'قيمة المشروع', true, 14), stage('close', 3, 'يوم الختام', false, 1)];
const row = { id: 'c1', name: 'دفعة يناير', starts_on: '2027-01-03', ends_on: '2027-03-01', status: 'planned', schedule: { s1: { start: '2027-01-03', end: '2027-01-16' }, s2: { start: '2027-01-17', end: '2027-01-30' }, close: { start: '2027-01-31', end: '2027-01-31' } } };
const cohort = { ...row, stages, requirements: [{ id: 'r-close', stage_key: 'close' }], windows: stageWindows(stages, row), cohort: row };
const session = (o) => ({ id: 'w1', requirement_id: 'r1', cohort_id: 'c1', title_ar: 'اليوم الأول', location_ar: 'الرياض، القاعة 3', starts_at: '2027-01-05T06:00:00Z', ends_at: '2027-01-05T12:00:00Z', active: true, mode: 'in_person', ...o });
const world = (o = {}) => ({ cohorts: [cohort], names: { c1: 'دفعة يناير' }, sessions: [session()], groups: [], blackout: [], today: '2026-12-22', ...o });
const parse = (events, at = Date.UTC(2026, 11, 22)) => new ICAL.Component(ICAL.parse(feedText(events, at))).getAllSubcomponents('vevent').map((v) => new ICAL.Event(v));
const titles = (w) => feedEvents(w).map((e) => e.title);

describe('أحداث الرابط', () => {
  it('الدفعة وسبرنتاتها وختامها وجلساتها في تواريخها', () => {
    const at = Object.fromEntries(feedEvents(world()).map((e) => [e.title, e.from || e.start]));
    expect(at).toMatchObject({
      'بداية الدفعة · دفعة يناير': '2027-01-03', 'نهاية الدفعة · دفعة يناير': '2027-03-01',
      'بداية «أساس القيادة» · دفعة يناير': '2027-01-03', 'نهاية «أساس القيادة» · دفعة يناير': '2027-01-16',
      'بداية «قيمة المشروع» · دفعة يناير': '2027-01-17', 'نهاية «قيمة المشروع» · دفعة يناير': '2027-01-30',
      'يوم الختام · دفعة يناير': '2027-01-31', 'اليوم الأول · دفعة يناير': '2027-01-05T06:00:00Z',
    });
  });
  it('ختام له جلسة مؤرخة: الجلسة وحدها لا يوم كامل بجانبها', () => {
    const t = titles(world({ sessions: [session({ requirement_id: 'r-close', title_ar: 'حفل الختام', starts_at: '2027-01-31T06:00:00Z', ends_at: '2027-01-31T10:00:00Z' })] }));
    expect(t).toContain('حفل الختام · دفعة يناير');
    expect(t).not.toContain('يوم الختام · دفعة يناير');
  });
  it('ختام من أكثر من يوم يظهر بأيامه كلها', () => {
    const windows = { ...cohort.windows, close: { from: '2027-01-31', to: '2027-02-02' } };
    expect(feedEvents(world({ cohorts: [{ ...cohort, windows }] })).find((e) => e.uid === 'closing-close-c1')).toMatchObject({ from: '2027-01-31', to: '2027-02-02' });
  });
  it('الملغاة وغير المؤرخة والأقدم من 90 يومًا تغيب، والعامة «كل الدفعات»', () => {
    const t = titles(world({
      cohorts: [], groups: [session({ id: 'g1', title_ar: 'جماعية ملغاة', status: 'cancelled' }), session({ id: 'g2', title_ar: 'جماعية', status: 'scheduled' })],
      sessions: [session({ id: 'a', title_ar: 'ملغاة', active: false }), session({ id: 'b', title_ar: 'بلا موعد', starts_at: null, ends_at: null }),
        session({ id: 'c', title_ar: 'قديمة', starts_at: '2026-06-01T06:00:00Z', ends_at: '2026-06-01T07:00:00Z' }), session({ id: 'd', title_ar: 'عامة', cohort_id: null })],
    }));
    expect(t.filter((x) => / · /.test(x))).toEqual(['عامة · كل الدفعات', 'جماعية · دفعة يناير']);
  });
  it('رمضان والعيدان من أم القرى، ولا يتكرران إن حفظها المدير في الأيام المحجوبة', () => {
    const auto = titles(world());
    expect(auto).toEqual(expect.arrayContaining(['رمضان 1448', 'عيد الفطر 1448', 'عيد الأضحى 1448']));
    const saved = titles(world({ blackout: [{ title: 'رمضان', from: '2027-02-08', to: '2027-03-08' }, { title: 'إجازة', from: '2027-05-10', to: '2027-05-20' }] }));
    expect(saved).toContain('رمضان · أيام محجوبة');
    expect(saved).not.toContain('رمضان 1448');
    // فترة تغطي بعض رمضان لا تخفيه، وفترتان بالتاريخين نفسيهما تظهران معًا
    const two = titles(world({ blackout: [{ title: 'العشر الأواخر من رمضان', from: '2027-02-28', to: '2027-03-08' }, { title: 'اليوم الوطني', from: '2027-09-23', to: '2027-09-23' }, { title: 'إجازة الجهة', from: '2027-09-23', to: '2027-09-23' }] }));
    expect(two).toEqual(expect.arrayContaining(['رمضان 1448', 'العشر الأواخر من رمضان · أيام محجوبة', 'اليوم الوطني · أيام محجوبة', 'إجازة الجهة · أيام محجوبة']));
    // فترة باسم آخر تتقاطع مع العيد لا تخفيه
    expect(saved).toContain('عيد الأضحى 1448');
  });
  it('بلا رابط اجتماع ولا أي حقل لم يُسمَّ، ولو وصل في الصف', () => {
    const text = feedText(feedEvents(world({ sessions: [session({ mode: 'online', join_url: 'https://zoom.example/j/1', secret: 'S3CRET', expert_name: 'منى' })] })), 0).replace(/\r\n /g, '');
    expect(text).toContain('LOCATION:عن بعد');
    expect(text).not.toMatch(/zoom|S3CRET|منى/);
    const [e] = feedEvents(world({ cohorts: [], sessions: [session({ location_ar: 'القاعة 3، أو https://zoom.us/j/1?pwd=x عن بعد' })] })).filter((x) => x.uid === 'w1');
    expect(e.location).toBe('القاعة 3، أو عن بعد');
  });
});

describe('نص الملف بقارئ مستقل', () => {
  const events = feedEvents(world());
  const read = parse(events);
  it('كل حدث يُقرأ بمعرّف فريد وعنوانه وموعده', () => {
    expect(read).toHaveLength(events.length);
    expect(new Set(read.map((e) => e.uid)).size).toBe(events.length);
    const s = read.find((e) => e.uid === 'w1@sunkvalue.com');
    expect([s.summary, s.location, s.startDate.toJSDate().toISOString(), s.endDate.toJSDate().toISOString()])
      .toEqual(['اليوم الأول · دفعة يناير', 'الرياض، القاعة 3', '2027-01-05T06:00:00.000Z', '2027-01-05T12:00:00.000Z']);
  });
  it('اليوم الكامل بلا ساعة، ونهايته غير شاملة، ولا يحجز الوقت', () => {
    const e = read.find((x) => x.uid === 'sprint-end-s1-c1@sunkvalue.com');
    expect([e.startDate.isDate, e.startDate.toString(), e.endDate.toString(), e.component.getFirstPropertyValue('transp')]).toEqual([true, '2027-01-16', '2027-01-17', 'TRANSPARENT']);
  });
  it('التاريخ الهجري في كل حدث، ورابطه إلى المنصة', () => {
    for (const e of read) expect(e.description).toMatch(/^\d{1,2} \S.* 14\d\dهـ/);
    const s = read.find((e) => e.uid === 'w1@sunkvalue.com');
    expect(s.description).toBe(`${hijriAr('2027-01-05')}\nافتحه في المنصة: https://admin.sunkvalue.com/#/leaders/activities`);
  });
  it('نص فيه فاصلة وسطر وشرطة مائلة لا يكسر الملف', () => {
    const title = 'يوم; أول, \\ ثانٍ\r\nATTENDEE:x@x';
    const [e] = parse([{ uid: 'x', title, start: '2027-01-05T06:00:00Z', end: '2027-01-05T07:00:00Z' }]);
    expect(e.summary).toBe('يوم; أول, \\ ثانٍ\nATTENDEE:x@x');
    expect(e.component.getFirstProperty('attendee')).toBeNull();
  });
  it('الاسم والتوقيت ومدة التحديث، والسطور ضمن 75 بايتًا', () => {
    const text = feedText(events, 0);
    for (const l of ['X-WR-CALNAME:برنامج القادة', 'X-WR-TIMEZONE:Asia/Riyadh', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H']) expect(text).toContain(`${l}\r\n`);
    for (const l of text.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe('الهجري وروابط الإضافة', () => {
  it('أم القرى: أيام معلومة', () => {
    expect([hijriAr('2026-02-18'), hijriAr('2026-06-16'), hijriAr('2027-02-08')]).toEqual(['1 رمضان 1447هـ', '1 محرم 1448هـ', '1 رمضان 1448هـ']);
    expect(hijriMonths('2026-06-01', '2026-07-20')).toEqual([{ date: '2026-06-16', title: 'محرم 1448هـ' }, { date: '2026-07-16', title: 'صفر 1448هـ' }].map((x) => expect.objectContaining({ title: x.title })));
  });
  it('كل رابط يحمل عنوان الملف كاملًا مرمّزًا', () => {
    const url = 'https://p.supabase.co/functions/v1/leaders-hooks/calendar/a.1.b.ics';
    const l = subscribeLinks(url);
    expect(l.webcal).toBe(url.replace('https', 'webcal'));
    expect(new URL(l.google).searchParams.get('cid')).toBe(l.webcal);
    for (const k of ['outlook', 'office']) expect(new URL(l[k]).searchParams.get('url')).toBe(url);
  });
});
