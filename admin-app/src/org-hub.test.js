import { describe, expect, it } from 'vitest';
import { orgReadiness, readinessSummary, seatsUsedOf, seatsView } from './org-hub.js';

const org = { id: 'o1', name: 'سفراء', status: 'active', invite_code: 'sufara', seats: 40, contract_ends: '2027-06-30', logo: 'data:x', cert_cobrand: true };
const journey = { cohort: { id: 'c1', name: 'دفعة سفراء' }, setup_missing: 0 };
const access = { state: 'active', n: 1 };
const r = (patch = {}) => orgReadiness({ org, access, journey, members: 29, pending: 0, now: '2026-11-14', ...patch });
const item = (x, k) => x.items.find((i) => i.key === k);

describe('جاهزية الجهة', () => {
  it('جهة مكتملة: سبعة بنود سليمة', () => {
    const x = r();
    expect(x.items.map((i) => i.key)).toEqual(['status', 'link', 'cohort', 'coordinator', 'contract', 'brand', 'approval']);
    expect(x.missing).toBe(0);
    expect(readinessSummary(x)).toBe('جاهزة');
  });

  it('برنامج الجهة يُقرأ في بند الدفعة (P4)، ويُحرَّر من ملفها', () => {
    const x = item(r({ journey: { ...journey, program: { id: 'p1', name: 'برنامج القادة', via: 'current' } } }), 'cohort');
    expect(x.detail).toBe('«دفعة سفراء» مكتملة الإعداد · برنامج الجهة «برنامج القادة»');
    expect(item(r(), 'cohort').detail).toBe('«دفعة سفراء» مكتملة الإعداد');
  });

  it('انتهاء وصول مسؤولي الجهة يُقال عن هذه الجهة وحدها', () => {
    expect(item(r({ access: { state: 'lapsed' } }), 'coordinator').detail).toBe('انتهت صلاحية مسؤولي الجهة: لا أحد يتابع لوحة الجهة');
  });

  it('صفحة «بدون جهة» بلا جاهزية', () => {
    expect(orgReadiness({ org: { id: 'none' } }).items).toEqual([]);
  });

  it('بلا دفعة: البند يقترح إنشاءها، وبدفعة ناقصة يقود إلى ملفها', () => {
    expect(item(r({ journey: { cohort: null } }), 'cohort')).toMatchObject({ ok: false, action: 'new-cohort' });
    const half = item(r({ journey: { ...journey, setup_missing: 2, setup: [{ title: 'مستشار الدفعة', ok: false }, { title: 'جدول المراحل', ok: false }, { title: 'الأعضاء', ok: true }] } }), 'cohort');
    expect(half).toMatchObject({ ok: false, action: 'cohort', other: 'c1' });
    expect(half.detail).toBe('«دفعة سفراء»: بقي فيها بندان (مستشار الدفعة، جدول المراحل)');
  });

  it('ما لم يُقرأ (الدفعة أو المنسق) لا يُعرض بندًا ناقصًا', () => {
    const x = r({ journey: null, access: null });
    expect(item(x, 'cohort')).toBeUndefined();
    expect(item(x, 'coordinator')).toBeUndefined();
  });

  it('المنسق المدعو الذي لم يدخل ناقص، ويقود إلى قسم المنسق', () => {
    expect(item(r({ access: { state: 'invited', email: 'k@x' } }), 'coordinator')).toMatchObject({ ok: false, action: 'coordinator' });
    expect(item(r({ access: { state: 'none' } }), 'coordinator').detail).toContain('لا مسؤول للجهة');
  });

  it('العقد: المنتهي، والمقاعد المكتملة، والناقص كلها تفتح التحرير', () => {
    expect(item(r({ org: { ...org, contract_ends: '2026-10-01' } }), 'contract').detail).toContain('انتهى العقد');
    expect(item(r({ members: 40 }), 'contract').detail).toContain('اكتملت المقاعد');
    expect(item(r({ org: { ...org, seats: null } }), 'contract')).toMatchObject({ ok: false, action: 'edit' });
  });

  it('الشعار يلزم فقط حين تحمل الشهادة هوية الجهة', () => {
    expect(item(r({ org: { ...org, logo: null } }), 'brand').ok).toBe(false);
    expect(item(r({ org: { ...org, logo: null, cert_cobrand: false } }), 'brand').ok).toBe(true);
  });

  it('الجهة غير الفعّالة والاعتماد المنتظر نقصان بزر', () => {
    const x = r({ org: { ...org, status: 'paused' }, pending: 12 });
    expect(item(x, 'status')).toMatchObject({ ok: false, action: 'edit' });
    expect(item(x, 'link')).toMatchObject({ ok: false, action: 'edit' });
    expect(item(x, 'approval')).toMatchObject({ ok: false, action: 'approve' });
    expect(readinessSummary(x)).toBe('بقي 3 بنود من 7');
  });
});

import { validateOrg, saveErrorLine, coordNeedsSave } from './screens/OrgForm.jsx';
describe('لا حفظ صامت في نموذج الجهة (تدقيق الهاتف)', () => {
  it('سطر الحالة يعد الحقول بالعربية', () => {
    expect(saveErrorLine(0)).toBe('');
    expect(saveErrorLine(1)).toBe('تعذّر الحفظ: راجع حقلًا واحدًا');
    expect(saveErrorLine(2)).toBe('تعذّر الحفظ: راجع حقلين');
    expect(saveErrorLine(3)).toBe('تعذّر الحفظ: راجع 3 حقول');
    expect(saveErrorLine(12)).toBe('تعذّر الحفظ: راجع 12 حقلًا');
  });
  it('طلب حفظ المنسق حين تتغير بياناته وحدها، أو لحساب جديد', () => {
    const base = { enabled: true, email: 'a@x.sa', full_name: 'أ', phone: '' };
    const coordinator = { email: 'a@x.sa' };
    expect(coordNeedsSave(base, base, coordinator)).toBe(false);
    expect(coordNeedsSave({ ...base, phone: '055' }, base, coordinator)).toBe(true);
    expect(coordNeedsSave(base, base, null)).toBe(true);
    expect(coordNeedsSave({ ...base, enabled: false }, base, null)).toBe(false);
  });
});
describe('رمز رابط الجهة في النموذج بشرط الخادم نفسه (تدقيق الرحلة 2026-11-14)', () => {
  const v = (invite_code) => ({ name: 'جهة', short_name: '', seats: '', contract: '', color: '#12414E', invite_code });
  const coord = { enabled: false, email: '' };
  it('الجديد أو المغيَّر من 10 إلى 40، فالمثال القديم القصير يُرفض قبل الحفظ لا بعده', () => {
    expect(validateOrg(v('moe-2026'), coord).invite_code).toMatch(/من 10 إلى 40/);
    expect(validateOrg(v('moe-leaders-2026'), coord).invite_code).toBeUndefined();
  });
  it('الرمز القائم الأقصر يبقى صالحًا ما لم يُغيَّر، كما في الخادم', () => {
    expect(validateOrg(v('wt01'), coord, 'wt01').invite_code).toBeUndefined();
  });
});

describe('مقاعد العقد من مصدرها الواحد (seatsUsed: إعفاء الرعاية الحي)، لا من عدد الأعضاء', () => {
  it('المنسحب المردود مقعده لا يُعدّ، فلا تبدو المقاعد مكتملة وهي ليست كذلك', () => {
    const x = orgReadiness({ org: { ...org, seats: 30 }, access, journey, members: 32, seatsUsed: 28, now: '2026-11-14' });
    expect(x.items.find((i) => i.key === 'contract')).toMatchObject({ ok: true, detail: '28 من 30 مقعدًا مستهلكًا، والعقد حتى 2027-06-30' });
  });
  it('المكتملة تقول إن التسجيلات التالية تنتظر قرار الرعاية، وبلا رقم الخادم يُعتمد عدد الأعضاء', () => {
    expect(orgReadiness({ org: { ...org, seats: 30 }, access, journey, seatsUsed: 30, now: '2026-11-14' }).items.find((i) => i.key === 'contract').detail).toContain('تنتظر قرار الرعاية');
    expect(orgReadiness({ org: { ...org, seats: 30 }, access, journey, members: 30, now: '2026-11-14' }).items.find((i) => i.key === 'contract').ok).toBe(false);
  });
});

describe('سطر المقاعد في بطاقة الجهة ورأس ملفها (seatsView)', () => {
  it('يقرأ seats_used من الخادم لا عدد المسجلين، ويُكتب «كذا من كذا»', () => {
    const v = seatsView({ seats: 50, seats_used: 31 }, 22);
    expect(v).toMatchObject({ label: 'المقاعد', value: '31 من 50', hint: null });
    expect(v.pct).toBeCloseTo(62);
  });
  it('تعذّر العد في الخادم (seats_used فارغ) يعرض عدد الأعضاء كما كان', () => {
    expect(seatsUsedOf({ seats: 50, seats_used: null }, 22)).toBe(22);
    expect(seatsUsedOf({ seats: 50 }, 22)).toBe(22);
    expect(seatsUsedOf({ seats: 50, seats_used: 0 }, 22)).toBe(0);
    expect(seatsView({ seats: 50, seats_used: null }, 22).value).toBe('22 من 50');
  });
  it('النسبة لا تتجاوز 100 حين تفيض المقاعد', () => {
    expect(seatsView({ seats: 10, seats_used: 14 }, 0).pct).toBe(100);
  });
  it('بلا مقاعد في العقد: عدد المشاركين وتنبيه بلا شريط', () => {
    expect(seatsView({ seats: null, seats_used: 4 }, 7)).toEqual({ label: 'المشاركون', value: '7', hint: 'بلا حد في العقد', pct: null });
  });
});
