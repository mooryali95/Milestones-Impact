import { describe, expect, it } from 'vitest';
import { cohortHub, cohortKind, cohortReadiness, doneLead, intake, SETUP_TITLE_AR, setupLead, setupView, wizardBody, wizardEffect, wizardErrors, wizardNotes } from './cohort-hub.js';
import { leftAfterCreate } from './journey-advice.js';
import { cohortSetup } from '../../supabase/functions/leaders-api/cohort-setup.js';

const org = { id: 'o1', name: 'سفراء', status: 'active', invite_code: 'sufara' };
const prog = { id: 'p1', name: 'إدارة المشروعات', requirements: 40, versions: [{ id: 'v2', number: 2 }, { id: 'v1', number: 1 }] };
const base = { id: 'c1', name: 'دفعة سفراء', organization_id: 'o1', program_id: 'p1', program_version_id: 'v2', status: 'open', starts_on: '2026-11-10', ends_on: '2027-02-10', schedule: { s1: {} }, advisor_expert_id: 'e1', advisor_name: 'د. سلمان', team_expert_ids: ['e2'], members: 29, upcoming_sessions: 2, pending_approval: 0 };
const hub = (c, extra = {}) => cohortHub({ cohort: c, cohorts: extra.cohorts || [c], orgs: [org], programs: [prog] });
const item = (h, k) => h.items.find((x) => x.key === k);

describe('ملف الدفعة', () => {
  it('ثلاثة أنواع: جهة، ومفتوحة، وأفراد', () => {
    expect(cohortKind({ organization_id: 'o1' })).toBe('org');
    expect(cohortKind({ is_default: true })).toBe('open');
    expect(cohortKind({})).toBe('individuals');
  });

  it('دفعة جهة مكتملة: كل البنود سليمة، والرابط رابط الجهة، والالتحاق تلقائي', () => {
    const h = hub(base);
    expect(h.missing).toBe(0);
    expect(h.link).toBe('https://leaders.sunkvalue.com/j/sufara');
    expect(item(h, 'intake').detail).toContain('تلقائيًا');
    expect(h.items.map((x) => x.key)).toEqual(['intake', 'program', 'period', 'schedule', 'advisor', 'sessions', 'members', 'approval']);
  });

  it('دفعة «مخطط لها» لا تستقبل منضمي الجهة، والزر يفتح تحريرها', () => {
    const i = item(hub({ ...base, status: 'planned' }), 'intake');
    expect(i.ok).toBe(false);
    expect(i.action).toBe('edit');
  });

  it('دفعة أحدث للجهة نفسها تأخذ المنضمين الجدد: يُسمّيها البند ويفتحها', () => {
    const newer = { ...base, id: 'c2', name: 'دفعة سفراء 2', starts_on: '2027-03-01' };
    const i = item(hub(base, { cohorts: [base, newer] }), 'intake');
    expect(i.ok).toBe(false);
    expect(i.other).toBe('c2');
    expect(i.detail).toContain('دفعة سفراء 2');
    expect(i.detail).toContain('أعضاء هذه الدفعة باقون فيها حتى يُنقلوا صراحة');
  });

  it('جهة غير فعّالة: لا رابط، والبند يفتح الجهة', () => {
    const h = cohortHub({ cohort: base, cohorts: [base], orgs: [{ ...org, status: 'paused' }], programs: [prog] });
    expect(h.link).toBeNull();
    expect(item(h, 'intake').action).toBe('org');
  });

  it('دفعة أفراد بلا رابط، والالتحاق يدوي ولا يُعدّ نقصًا', () => {
    const h = hub({ ...base, organization_id: null });
    expect(h.link).toBeNull();
    expect(item(h, 'intake').ok).toBe(true);
    expect(item(h, 'intake').action).toBe('participants');
  });

  it('النسخة المثبتة القديمة تقترح الترقية، والبرنامج بلا متطلبات نقص يفتح الرحلة', () => {
    expect(item(hub({ ...base, program_version_id: 'v1' }), 'program').action).toBe('upgrade');
    const empty = cohortHub({ cohort: base, cohorts: [base], orgs: [org], programs: [{ ...prog, requirements: 0 }] });
    expect(item(empty, 'program')).toMatchObject({ ok: false, action: 'journey' });
  });

  it('الدفعة غير المثبتة على نسخة نقص يُصلح بالترقية، وبلا نسخة للبرنامج بالتحرير', () => {
    const un = item(hub({ ...base, program_version_id: null }), 'program');
    expect(un).toMatchObject({ ok: false, action: 'pin' });
    expect(un.detail).toContain('غير مثبتة على نسخة');
    expect(un.detail).toContain('النسخة 2');
    const none = cohortHub({ cohort: { ...base, program_version_id: null }, cohorts: [base], orgs: [org], programs: [{ ...prog, versions: [] }] });
    expect(item(none, 'program')).toMatchObject({ ok: false, action: 'edit' });
    expect(item(none, 'program').detail).toContain('تُحفظ نسخته الأولى');
    expect(item(hub(base), 'program').detail).toContain('على النسخة 2');
  });

  it('ما ينقص يحمل زر ضبطه: المستشار والخطة والاعتماد', () => {
    // خطة المراحل (R2a): ناجحة بتاريخ البداية لا بعدد مفاتيح schedule، وبلا بداية تفتح «تحرير الدفعة» لتحديده
    const h = hub({ ...base, advisor_expert_id: null, schedule: {}, starts_on: null, pending_approval: 12 });
    expect(item(h, 'advisor').action).toBe('team');
    expect(item(h, 'schedule')).toMatchObject({ ok: false, action: 'edit', title: 'خطة المراحل' });
    expect(item(h, 'approval')).toMatchObject({ ok: false, action: 'approve' });
    expect(h.missing).toBe(4);
    const empty = item(hub({ ...base, schedule: {} }), 'schedule');
    expect(empty).toMatchObject({ ok: true, action: null, detail: 'تواريخ المراحل من بداية الدفعة ومدد البرنامج' });
    // ما وُزّع قبل R2a يبقى مثبتًا: البند ناجح ويفتح تبويب الرحلة لـ«حرّر التواريخ لتتبع المدد»
    const pinned = item(hub({ ...base, schedule: { s1: { start: '2026-11-10', end: '2026-11-20' }, s2: { days: 9 } } }), 'schedule');
    expect(pinned).toMatchObject({ ok: true, action: 'plan' });
    expect(pinned.detail).toBe('مرحلة واحدة بمدة خاصة بالدفعة، مرحلة واحدة مثبتة بتاريخ لا يتبع المدد');
    expect(item(hub({ ...base, is_default: true, organization_id: null, starts_on: null }), 'schedule').ok).toBe(true);
  });

  it('الجلسات لا تظهر حين لم تُقرأ (null)، فلا يُعرض نقص غير حقيقي', () => {
    expect(item(hub({ ...base, upcoming_sessions: null }), 'sessions')).toBeUndefined();
  });

  it('المغلقة لا تُعدّ ناقصة الالتحاق', () => {
    expect(intake({ cohort: { ...base, status: 'closed' }, cohorts: [], org }).ok).toBe(true);
  });
});

describe('عرض تبويب «الإعداد»', () => {
  const view = (c, d = {}, extra) => setupView(hub(c, extra), c, { canWrite: true, name: prog.name, program: prog, version: prog.versions.find((v) => v.id === c.program_version_id) || null, state: 'جارية', ...d });
  const done = (c, k, d) => { const x = view(c, d).done.find((i) => i.key === k); return x && [x.value, x.note]; };
  const miss = (c, k, d) => { const x = view(c, d).missing.find((i) => i.key === k); return x && [x.text, x.fix?.label, x.fix?.run]; };
  it('العد بالعربية لكل عدد', () => {
    expect([0, 1, 2, 3, 8].map((missing) => setupLead({ missing, unchecked: 0 }))).toEqual(['الدفعة مكتملة الإعداد', 'بقي أمر واحد لتكتمل الدفعة', 'بقي أمران لتكتمل الدفعة', 'بقيت ثلاثة أمور لتكتمل الدفعة', 'بقيت ثمانية أمور لتكتمل الدفعة']);
    expect(setupLead({ missing: 0, unchecked: 1 })).toBe('لم تُفحص الجلسات');
    expect([1, 2, 5].map(doneLead)).toEqual(['أمر واحد اكتمل', 'أمران اكتملا', 'خمسة أمور اكتملت']);
  });
  it('المكتمل بقيمته: البرنامج بنسخته، والمدة بحالها، والفريق بلا عدّ المستشار فيه', () => {
    expect(done(base, 'program')).toEqual(['إدارة المشروعات، النسخة 2', '40 متطلبًا']);
    const old = view({ ...base, program_version_id: 'v1', version_locked: true }).done.find((i) => i.key === 'program');
    expect([old.note, old.locked, old.upgrade]).toEqual(['40 متطلبًا، والأحدث النسخة 2', 'مثبّتة', true]);
    expect(done(base, 'period')[1]).toBe('جارية');
    expect(done(base, 'advisor')).toEqual(['د. سلمان', 'ومعه خبير واحد في الفريق']);
    expect(done({ ...base, team_expert_ids: ['e1'] }, 'advisor')).toEqual(['د. سلمان', '']);
    expect(done(base, 'members')).toEqual(['29 مشاركًا', '']);
    expect(done({ ...base, capacity: 30, enrolled: 1 }, 'members')).toEqual(['29 من 30 مقعدًا', 'واحد أُلحق يدويًا']);
    expect(done(base, 'intake')[0]).toBe('مفتوح برابط تسجيل الجهة');
    expect(done({ ...base, status: 'closed' }, 'intake')[0]).toBe('مغلق');
    expect(done({ ...base, organization_id: null }, 'intake')[0]).toBe('بإلحاق يدوي');
  });
  it('خطة المراحل: مدد البرنامج، والخاصة منها، والمثبتة بتاريخ', () => {
    expect(done({ ...base, schedule: {} }, 'schedule')).toEqual(['بمدد البرنامج', '']);
    expect(done({ ...base, schedule: { a: { days: 10 }, b: { start: '2026-12-01', end: '2026-12-09' } } }, 'schedule')).toEqual(['مرحلة واحدة بمدة خاصة', 'مرحلة واحدة مثبتة بتاريخ']);
  });
  it('الجلسات بعددها، وما بلا موعد منها', () => {
    expect(done(base, 'sessions')[0]).toBe('جلستان قادمة أو حديثة');
    expect(done({ ...base, session_plan: { total: 9, set: 9, later: ['أ'], missing: [] } }, 'sessions')).toEqual(['9 من 9 لها موعد أو طريق حجز', 'موعد واحد يُحدد لاحقًا']);
  });
  it('الناقص بفعل يسمي ما يفعله، وما كان في «عن الدفعة» لا يضيع معه', () => {
    expect(miss({ ...base, pending_approval: 1 }, 'approval')).toEqual(['مشارك واحد لا يرى رحلته قبل اعتمادك.', 'اعتمد المسار', 'approve']);
    expect(miss({ ...base, pending_approval: 2 }, 'approval')).toEqual(['اثنان لا يريان رحلتهما قبل اعتمادك.', 'اعتمد المسارين', 'approve']);
    expect(miss({ ...base, pending_approval: 14 }, 'approval', { canWrite: false })).toEqual(['14 لا يرون رحلتهم قبل الاعتماد.', 'اعرض الأسماء', 'approve']);
    expect(miss({ ...base, advisor_expert_id: null }, 'advisor')).toEqual(['لا أحد في هذا الدور بعد.', 'عيّن مستشارًا', 'advisor']);
    expect(miss({ ...base, advisor_expert_id: null }, 'advisor', { canWrite: false })[1]).toBe('افتح الفريق');
    const p = miss({ ...base, starts_on: null, ends_on: null }, 'period', { state: 'مخطط لها' });
    expect([p[0].endsWith('حالها: مخطط لها.'), p[1]]).toEqual([true, 'حدّد المدة']);
    expect(miss({ ...base, members: 31, capacity: 30, enrolled: 2 }, 'members')[0]).toMatch(/اثنان أُلحقا يدويًا\.$/);
  });
});

describe('اسم واحد لكل بند جاهزية في اللوحة كلها', () => {
  const names = (list) => Object.fromEntries(list.map((x) => [x.key, x.title]));
  // دفعة ينقصها كل ما يمكن أن ينقص، فتمر بنودها كلها في كل موضع
  const bare = { ...base, organization_id: 'o1', status: 'planned', program_version_id: null, starts_on: null, ends_on: null, advisor_expert_id: null, upcoming_sessions: 0, members: 0, pending_approval: 3 };
  it('لكل بند من الخادم اسم في اللوحة، و«المتابعة» وقائمة الدفعات و«الإعداد» تقرأ الاسم نفسه', () => {
    for (const c of [base, bare, { ...base, is_default: true, organization_id: null }]) {
      const h = hub(c), v = setupView(h, c, { canWrite: true });
      expect(cohortReadiness({ cohort: c, cohorts: [c], orgs: [org], programs: [prog] }).items.map((x) => x.key).sort()).toEqual(Object.keys(SETUP_TITLE_AR).sort());
      expect(names(h.items)).toEqual(SETUP_TITLE_AR);
      expect(names([...v.missing, ...v.unchecked, ...v.done])).toEqual(SETUP_TITLE_AR);
    }
  });
  it('مراجعة الدفعة الجديدة في المعالج تسمي ما بقي بالأسماء نفسها', () => {
    const left = leftAfterCreate({ v: { kind: 'individuals', program_id: 'p1', status: 'open' }, programs: [prog] });
    expect(left.length).toBeGreaterThan(2);
    for (const x of left) expect(x.title).toBe(SETUP_TITLE_AR[x.key]);
  });
  // رحلة الجهة (OrgJourney.jsx) تعرض cohortSetup من الخادم كما هو: اختلاف اسمه عن «الإعداد» يُرى هنا
  it('وما تعرضه صفحة الجهة من الخادم مباشرة يطابقها', () => {
    const own = cohortSetup({ cohort: base });
    expect(own.length).toBe(5);
    for (const x of own) expect([x.key, x.title]).toEqual([x.key, SETUP_TITLE_AR[x.key]]);
  });
});

describe('«دفعة جديدة» نافذة واحدة', () => {
  it('كل ناقص تحت حقله، ولا شيء حين يكتمل', () => {
    const ok = { kind: 'org', organization_id: 'o1', program_id: 'p1', name: 'د' };
    expect(wizardErrors({ kind: 'org' })).toEqual({ organization_id: 'اختر الجهة', program_id: 'اختر البرنامج', name: 'اكتب اسم الدفعة' });
    expect(wizardErrors(ok, [prog])).toEqual({});
    expect(wizardErrors({ ...ok, kind: 'individuals', organization_id: '' }, [prog])).toEqual({});
    expect(wizardErrors({ ...ok, program_id: 'p0' }, [{ id: 'p0', name: 'فارغ', requirements: 0 }]).program_id).toContain('بلا متطلبات بعد، فلا تُنشأ عليه دفعة');
    expect(wizardErrors({ ...ok, starts_on: '2027-02-01', ends_on: '2027-01-01' }, [prog])).toEqual({ ends_on: 'تاريخ النهاية قبل البداية' });
    expect(wizardErrors({ ...ok, starts_on: '2027-01-01', ends_on: '2027-02-01' }, [prog])).toEqual({});
  });
  it('«ما سيحدث»: البرنامج ونسخته، والمدة، ومن يدخلها، ولا بريد', () => {
    const at = (v, o = org) => wizardEffect({ v: { kind: 'org', organization_id: 'o1', program_id: 'p1', status: 'open', ...v }, orgs: [o], programs: [prog] });
    expect(at({})).toBe('تُنشأ الدفعة على «إدارة المشروعات» بنسخته 2. يدخلها تلقائيًا من يسجّل برابط «سفراء»، ولا يصل أحدًا بريد الآن. ثم يفتح ملفها.');
    expect(at({ starts_on: '2027-03-01', ends_on: '2027-06-01' })).toContain('من الاثنين، 1 مارس 2027 إلى الثلاثاء، 1 يونيو 2027');
    expect(at({ status: 'planned' })).toContain('لا يدخلها أحد حتى تفتح التسجيل');
    expect(at({}, { ...org, status: 'pending' })).toContain('لا يدخلها أحد حتى تُفعَّل «سفراء»');
    expect(at({ kind: 'individuals', organization_id: '' })).toContain('تلحق بها المشاركين بنفسك');
    expect(at({ organization_id: '' })).toBe('');
  });
  it('دفعة قائمة بدايتها أبعد تبقى وجهة المسجلين الجدد كما في الخادم، والجملة تقول ذلك', () => {
    const later = { ...base, name: 'دفعة مارس', starts_on: '2099-03-01' };
    const v = { kind: 'org', organization_id: 'o1', program_id: 'p1', status: 'open', starts_on: '2099-02-01' };
    const say = (cohorts, x = v) => [wizardEffect({ v: x, cohorts, orgs: [org], programs: [prog] }), wizardNotes({ v: x, cohorts, orgs: [org] }).join(' ')];
    expect(say([later])[0]).toContain('يبقى يدخل «دفعة مارس» لأن بدايتها أبعد');
    expect(say([later])[0]).not.toContain('يدخلها تلقائيًا من يسجّل');
    expect(say([later])[1]).toContain('يدخلونها كما الآن');
    const wins = say([later], { ...v, starts_on: '2099-04-01' });
    expect(wins[0]).toContain('يدخلها تلقائيًا من يسجّل برابط «سفراء»');
    expect(wins[1]).toContain('يدخلون الدفعة الجديدة');
  });
  it('ينبّه إلى دفعة الجهة القائمة، والحالة «مخطط لها»', () => {
    const notes = wizardNotes({ v: { kind: 'org', organization_id: 'o1', status: 'planned', program_id: 'p1' }, cohorts: [base], orgs: [org], programs: [prog] });
    expect(notes.join(' ')).toContain('دفعة سفراء');
    // بقاعدة pickCohort: الملحق يدويًا يبقى، ومن تبع الدفعة بجهته ينتقل إلى الأحدث (تصحيح بتنسيق الزميل)
    expect(notes.join(' ')).toContain('أعضاؤها باقون فيها، والمسجلون الجدد يدخلونها كما الآن');   // المخطط لها لا يدخلها أحد بعد
    expect(notes.join(' ')).toContain('مخطط لها');
  });
  it('جسم الحفظ: دفعة الأفراد بلا جهة، والتثبيت على أحدث نسخة دائمًا (والخادم ينشئ النسخة 1 إن لم توجد)', () => {
    expect(wizardBody({ kind: 'individuals', organization_id: 'o1', name: ' أ ', program_id: 'p1' })).toMatchObject({ organization_id: null, name: 'أ', program_version_id: 'latest', status: 'open' });
    expect(wizardBody({ kind: 'org', organization_id: 'o1', name: 'ب', program_id: 'p1', pin: false }).program_version_id).toBe('latest');
  });
});

describe('مقاعد الدفعة تنبيه لا منع', () => {
  it('تجاوزها نقص في بند الأعضاء بزر، وبلا مقاعد لا تنبيه', () => {
    const over = cohortHub({ cohort: { ...base, capacity: 25 }, cohorts: [base], orgs: [org], programs: [prog] }).items.find((x) => x.key === 'members');
    expect(over).toMatchObject({ ok: false, action: 'participants' });
    expect(over.detail).toContain('29 مشاركًا وسعة الدفعة التشغيلية 25');
    const fits = cohortHub({ cohort: { ...base, capacity: 40 }, cohorts: [base], orgs: [org], programs: [prog] }).items.find((x) => x.key === 'members');
    expect(fits).toMatchObject({ ok: true });
    expect(fits.detail).toContain('40 مقعدًا');
  });
});

describe('المقاعد من العقد في معالج دفعة الجهة (تقييم P3)', () => {
  it('دفعة الجهة لا تُرسل سعة من المعالج، ودفعة الأفراد ترسل ما كُتب', () => {
    expect(wizardBody({ kind: 'org', organization_id: 'o1', name: 'ب', program_id: 'p1', capacity: '50' })).not.toHaveProperty('capacity');
    expect(wizardBody({ kind: 'individuals', name: 'أ', program_id: 'p1', capacity: '20' }).capacity).toBe(20);
  });
  it('تجاوز سعة دفعة الجهة يقود إلى السعة التشغيلية ويسمي العقد في ملف الجهة', () => {
    const org = { id: 'o1', name: 'سفراء', status: 'active', invite_code: 'sufara-leaders' };
    const prog = { id: 'p1', name: 'القادة', requirements: 10, versions: [] };
    const c = { id: 'c1', name: 'د', organization_id: 'o1', program_id: 'p1', status: 'open', members: 30, capacity: 25 };
    const m = cohortHub({ cohort: c, cohorts: [c], orgs: [org], programs: [prog] }).items.find((x) => x.key === 'members');
    expect(m.detail).toMatch(/سعة الدفعة التشغيلية 25/);
    expect(m.detail).toMatch(/مقاعد العقد الملزمة في ملف الجهة/);
  });
});

import { DEPUTY_PENDING_AR, deputyPendingCount } from './cohort-hub.js';
describe('نائب بانتظار الاعتماد (فرق الخبراء م1)', () => {
  it('يعدّ الدفعات ويُظهر تنبيهًا غير مانع', () => {
    expect(deputyPendingCount([{ deputy_pending: true }, { deputy_pending: false }, { deputy_pending: null }, {}])).toBe(1);
    expect(DEPUTY_PENDING_AR.count(2)).toBe('دفعتان فيهما نائب بانتظار الاعتماد');
    const h = cohortHub({ cohort: { id: 'c', deputy_pending: true }, cohorts: [], orgs: [], programs: [] });
    expect(h.deputyNote).toBe(DEPUTY_PENDING_AR.note);
    expect(cohortHub({ cohort: { id: 'c' }, cohorts: [], orgs: [], programs: [] }).deputyNote).toBeNull();
  });
});
