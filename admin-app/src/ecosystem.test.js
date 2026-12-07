import { describe, expect, it } from 'vitest';
import { appsOf, eligible, filterPeople, inApp, isMember, origin, presence, summarize, pendingOf, suggestLimit, usageAr } from './ecosystem.js';

const P = (o) => ({ email: 'a@x.sa', name: null, leaders: null, leaders_at: null, matrix: false, matrix_at: null, planner: null, planner_at: null, sspdf: 0, sspdf_at: null, member: null, ...o });

describe('المنظومة: أين الشخص', () => {
  it('الوجود في كل تطبيق من حقله، وSSPDF بعدد مشاريعه', () => {
    const p = P({ leaders: 'placed', matrix: true, sspdf: 2 });
    expect(appsOf(p)).toEqual(['leaders', 'matrix', 'sspdf']);
    expect(inApp(p, 'planner')).toBe(false);
    expect(inApp(P({ sspdf: 0 }), 'sspdf')).toBe(false);
  });

  it('خانة التطبيق بلفظ حالته، والعدد بصيغته العربية', () => {
    expect(presence(P({ leaders: 'enrolled' }), 'leaders')).toBe('في البرنامج');
    expect(presence(P({ planner: 'pending' }), 'planner')).toBe('معلّق');
    expect(presence(P({ sspdf: 1 }), 'sspdf')).toBe('مشروع واحد');
    expect(presence(P({ sspdf: 2 }), 'sspdf')).toBe('مشروعان');
    expect(presence(P({ sspdf: 4 }), 'sspdf')).toBe('4 مشاريع');
    expect(presence(P({ matrix: true }), 'matrix')).toBe('مسجّل');
    expect(presence(P({}), 'matrix')).toBeNull();
  });
});

describe('المنظومة: من أين أتى', () => {
  it('غير العضو: أول تطبيق ظهر فيه بريده', () => {
    const o = origin(P({ leaders: 'placed', leaders_at: '2026-11-10T00:00:00Z', matrix: true, matrix_at: '2026-10-01T00:00:00Z' }));
    expect(o).toMatchObject({ app: 'matrix', joined: false, via: null });
  });

  it('العضو: مصدر عضويته وطريقتها، لا أقدم تطبيق', () => {
    const o = origin(P({ leaders: 'enrolled', leaders_at: '2026-11-10T00:00:00Z', matrix: true, matrix_at: '2026-10-01T00:00:00Z', member: { origin_app: 'leaders', origin_via: 'self', joined_at: '2026-12-02T00:00:00Z', left_at: null } }));
    expect(o).toMatchObject({ app: 'leaders', joined: true, via: 'self', at: '2026-12-02T00:00:00Z' });
  });

  it('بلا تطبيق ولا عضوية: لا مصدر', () => {
    expect(origin(P({}))).toBeNull();
  });
});

describe('المنظومة: الاستحقاق والعضوية والعدّ', () => {
  it('المستحق من اعتُمد مساره: «معتمد المستوى» وما بعدها، لا من قبلها ولا من خارج القادة', () => {
    expect(eligible(P({ leaders: 'enrolled' }))).toBe(true);
    expect(eligible(P({ leaders: 'completed' }))).toBe(true);
    expect(eligible(P({ leaders: 'placed' }))).toBe(true);
    expect(eligible(P({ leaders: 'profiled' }))).toBe(false);
    expect(eligible(P({ leaders: 'suspended' }))).toBe(false);
    expect(eligible(P({ matrix: true }))).toBe(false);
  });

  it('من خرج من المنظومة ليس عضوًا', () => {
    expect(isMember(P({ member: { origin_app: 'leaders', left_at: null } }))).toBe(true);
    expect(isMember(P({ member: { origin_app: 'leaders', left_at: '2026-12-05T00:00:00Z' } }))).toBe(false);
  });

  it('العدّ يُشتق من الصفوف: لكل تطبيق، ومن في أكثر من أداة، والأعضاء، والمستحقون', () => {
    const people = [
      P({ email: 'a@x.sa', leaders: 'enrolled', planner: 'approved', member: { origin_app: 'leaders', left_at: null } }),
      P({ email: 'b@x.sa', leaders: 'profiled' }),
      P({ email: 'c@x.sa', matrix: true, sspdf: 1 }),
    ];
    expect(summarize(people, { projects: 2 })).toEqual({ total: 3, per: { leaders: 2, matrix: 1, planner: 1, sspdf: 1 }, many: 2, members: 1, entitled: 1, projects: 2 });
    expect(summarize()).toMatchObject({ total: 0, many: 0, projects: 0 });
  });

  it('التصفية: بالبحث في الاسم والبريد، وبالتطبيق، وبالعرض', () => {
    const people = [
      P({ email: 'sara@x.sa', name: 'سارة', leaders: 'enrolled', planner: 'approved' }),
      P({ email: 'omar@x.sa', name: 'عمر', leaders: 'profiled' }),
      P({ email: 'lina@x.sa', matrix: true }),
    ];
    expect(filterPeople(people, { q: 'سار' }).map((p) => p.email)).toEqual(['sara@x.sa']);
    expect(filterPeople(people, { q: 'OMAR' }).map((p) => p.email)).toEqual(['omar@x.sa']);
    expect(filterPeople(people, { app: 'matrix' })).toHaveLength(1);
    expect(filterPeople(people, { view: 'many' }).map((p) => p.email)).toEqual(['sara@x.sa']);
    expect(filterPeople(people, { view: 'entitled' })).toHaveLength(1);
    expect(filterPeople(people, { view: 'members' })).toHaveLength(0);
  });
  it('طلبات الترقية: المعلّق وحده، والاستعمال بلفظه، والحد المقترح لا يقل عن المعتاد ولا عما يستعمله', () => {
    expect(pendingOf([{ status: 'pending' }, { status: 'granted' }])).toHaveLength(1);
    expect(usageAr({ used: 5, limit: 5 })).toBe('5 من 5');
    expect(suggestLimit({ used: 5, limit: 5 })).toBe(10);
    expect(suggestLimit({ used: 15, limit: 5 })).toBe(20);
    expect(suggestLimit({ used: 10, limit: 10 })).toBe(15);
  });
});

describe('منح الأدوات', () => {
  it('تُمنح الموصولة التي يُعبر إليها بتذكرة وليست مجانية ولا مصدر الهوية، والبريد يُفحص شكله', async () => {
    const { grantable, emailOk } = await import('./ecosystem.js');
    const apps = [{ key: 'leaders', gate: 'home', sso: false, connected: true }, { key: 'planner', gate: 'program', sso: true, connected: true },
      { key: 'sspdf', gate: 'program', sso: true, connected: false }, { key: 'matrix', gate: 'subscription', sso: false, connected: true }, { key: 'notes', gate: 'free', sso: true, connected: true }];
    expect(grantable(apps).map((a) => a.key)).toEqual(['planner']);
    expect(grantable()).toEqual([]);
    expect(emailOk(' a@x.sa ')).toBe(true);
    for (const bad of ['', 'a@x', 'a b@x.sa', '@x.sa', null]) expect(emailOk(bad)).toBe(false);
  });
});

describe('عدادات العبور', async () => {
  const { crossingRows } = await import('./ecosystem.js');
  it('لكل منصة ما صدر وما اكتمل وما لم يكتمل، بترتيب المنصات، وغير المعروف يُهمل', () => {
    expect(crossingRows({ sspdf: { issued: 3, done: 2 }, planner: { issued: 5, done: 5 }, zzz: { issued: 9, done: 9 } })).toEqual([
      { key: 'planner', label: 'المخطِّط', issued: 5, done: 5, open: 0 },
      { key: 'sspdf', label: 'SSPDF', issued: 3, done: 2, open: 1 },
    ]);
  });
  it('المكتمل لا يزيد على الصادر، وبلا بيانات لا قسم، وبلا عبور قائمة فارغة', () => {
    expect(crossingRows({ planner: { issued: 1, done: 4 } })[0]).toMatchObject({ done: 1, open: 0 });
    expect(crossingRows(null)).toBe(null);
    expect(crossingRows({})).toEqual([]);
  });
});
