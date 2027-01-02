// @vitest-environment jsdom
// ملف الدفعة على بياناته: تُعاد قراءة رحلتها ومواعيدها بعد كل حفظ يغيّرها لا مع كل رسم، والمقروء يبقى مقروءًا بعد تبديل
// التبويب، ورمز الجلسة الجارية ظاهر، ونمط العمل غير المحفوظ لا يضيع بمغادرة الصفحة من رأسها، وما تعذّرت قراءته لا يُقال فيه «لا شيء»
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [], reply: {}, editor: null }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a, b) => { net.calls.push(a); const r = net.reply[a]; return Promise.resolve(typeof r === 'function' ? r(b) : r ?? { success: false, message: `بلا رد: ${a}` }); }) }));
vi.mock('./screens/CohortEditor.jsx', async (orig) => ({ ...(await orig()), default: ({ onClose }) => { net.editor = onClose; return null; } }));
const { default: CohortPage } = await import('./screens/CohortPage.jsx');
const { default: Programs } = await import('./screens/Programs.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const iso = (min) => new Date(Date.now() + min * 60e3).toISOString();
const day = (n) => iso(n * 1440).slice(0, 10);
const M = (id, x = {}) => ({ id, name: id, status: 'enrolled', state: 'ontime', late: false, stage_keys: ['a'], track_keys: [], late_keys: [], stage: 'التدريب', tracks: [], days: 3, turns: ['participant'], stuck: [], progress: 40, services: [], attendance: null, consult: null, done_at: [], waiting: [], ws: [], ...x });
const journey = (title = 'التدريب', roster = [M('سارة')]) => ({
  success: true, at: iso(-1), visit: { since: iso(-2880), first: false, stored: true }, roster,
  journey_map: { program: { name: 'القادة' }, cohort: { name: 'سفراء', starts_on: day(-10), today_stage: 'a', is_default: false }, lanes: { tracks: [] }, totals: { total: roster.filter((m) => m.state !== 'out').length },
    stages: [{ key: 'a', title, window: { from: day(-10), to: day(20) }, here: 1, done: 0, of: 1 }] },
});
const C = (x = {}) => ({ id: 'c1', name: 'سفراء', program_id: 'p1', program_version_id: 'v1', starts_on: day(-10), ends_on: day(20), status: 'active', members: 1, is_default: false, ...x });
const HUB = { kind: 'individuals', link: null, items: [], missing: 0 };
const ON = { reload() {}, edit() {}, exports() {}, person() {} };
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
const show = async (over = {}) => {
  await act(async () => root.render(<UIProvider><CohortPage c={C()} hub={HUB} canWrite orgName={() => 'الجهة'} progName={() => 'القادة'} version={{ number: 1 }} onBack={() => {}} on={ON} {...over} /></UIProvider>));
  await flush();
};
const count = (a) => net.calls.filter((x) => x === a).length;
const button = (t) => [...host.querySelectorAll('button')].find((b) => b.textContent.includes(t));
// اسم الزر كما يسمعه قارئ الشاشة حين يسميه عنصر داخله
const named = (b) => document.getElementById(b.getAttribute('aria-labelledby')).textContent;
const press = async (el) => { await act(async () => { el.click(); }); await flush(); };
const tab = (k) => press(host.querySelector(`#cohort-tab-${k}`));
const path = () => host.querySelector('[data-testid="cohort-path"]')?.textContent || '';
const session = (x) => ({ id: 's1', title_ar: 'ورشة القيادة', requirement_id: 'r1', cohort_id: 'c1', verify: 'qr', mode: 'in_person', location_ar: 'المقر', active: true, expected: 20, attended: 4, ...x });
const withDays = (...rows) => {
  net.reply['admin.cohort-definition'] = { success: true, requirements: [{ id: 'r1', kind: 'workshop', active: true }] };
  net.reply['admin.cohort-workshops'] = { success: true, sessions: rows };
};

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); window.location.hash = ''; window.scrollTo = () => {};
  Object.assign(net, { calls: [], editor: null, reply: { 'admin.cohort-journey': () => journey(), 'admin.cohort-definition': { success: true, requirements: [] }, 'admin.cohort-visit': { success: true } } });
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe('إعادة القراءة بعد حفظ يغيّر الدفعة', () => {
  it('كائن الدفعة نفسه لا يعيد القراءة مهما أُعيد الرسم، وكائن جديد يعيدها ويبقى الرأس على آخر قراءة حتى تصل', async () => {
    const c = C();
    withDays(session({ starts_at: iso(1440), ends_at: iso(1560) }));
    await show({ c });
    await show({ c, on: { ...ON } });
    expect([count('admin.cohort-journey'), count('admin.cohort-workshops')]).toEqual([1, 1]);
    expect(path()).toContain('التدريب');
    let done;
    net.reply['admin.cohort-journey'] = () => new Promise((r) => { done = () => r(journey('الإرشاد')); });
    net.reply['admin.cohort-workshops'] = { success: true, sessions: [session({ title_ar: 'لقاء جديد', starts_at: iso(1440), ends_at: iso(1560) })] };
    await show({ c: C({ starts_on: day(-5) }) });
    expect([count('admin.cohort-journey'), count('admin.cohort-workshops')]).toEqual([2, 2]);
    expect(path()).toContain('التدريب');
    expect(host.textContent).not.toContain('نقرأ رحلة كل مشارك');
    expect(host.textContent).toContain('لقاء جديد');
    await act(async () => { done(); });
    await flush();
    expect(path()).toContain('الإرشاد');
  });
  it('من شاشة البرامج: رسم الشاشة وفتح نافذة لا يعيدان القراءة، وحفظ الدفعة يعيدها مرة واحدة', async () => {
    net.reply['admin.programs'] = () => ({ success: true, organizations: [], cohorts: [C()], programs: [{ id: 'p1', name: 'القادة', versions: [{ id: 'v1', number: 1 }] }] });
    const page = async () => { await act(async () => root.render(<UIProvider><Programs canWrite cohortId="c1" onEditJourney={() => {}} onCohort={() => {}} /></UIProvider>)); await flush(); };
    await page();
    await page();
    await press(button('حرّر الدفعة'));
    expect([count('admin.programs'), count('admin.cohort-journey')]).toEqual([1, 1]);
    await act(async () => { net.editor(false); });
    await flush();
    expect(count('admin.cohort-journey')).toBe(1);
    await press(button('حرّر الدفعة'));
    await act(async () => { net.editor(true); });
    await flush();
    expect([count('admin.programs'), count('admin.cohort-journey')]).toEqual([2, 2]);
  });
});

describe('«اعتبرها مقروءة»', () => {
  it('ما قُرئ لا يعود جديدًا بعد تبديل التبويب، وبلا قراءة ثانية', async () => {
    net.reply['admin.cohort-journey'] = () => journey('التدريب', [M('سارة', { joined_at: iso(-600) })]);
    await show({ c: C() });
    await tab('follow');
    expect(host.querySelectorAll('.cs-line').length).toBeGreaterThan(0);
    await press(button('غيّر المدة'));
    await press(button('اعتبرها مقروءة'));
    expect(host.querySelector('[data-testid="cs-empty"]')).toBeTruthy();
    await tab('setup');
    await tab('follow');
    expect(host.querySelectorAll('.cs-line')).toHaveLength(0);
    expect(host.querySelector('[data-testid="cs-empty"]').textContent).toBe('لا جديد منذ آخر زيارة');
    expect(count('admin.cohort-journey')).toBe(1);
  });
});

describe('المواعيد', () => {
  it('الجلسة الجارية في القادمة بحضورها حتى الآن وبرمزها', async () => {
    withDays(session({ starts_at: iso(-5), ends_at: iso(120) }));
    await show();
    await tab('dates');
    expect(host.querySelector('#co-d-past')).toBeNull();
    const row = host.querySelector('[data-day="s1"]');
    expect(row.textContent).toContain('جارية الآن، حضر 4 من 20');
    expect(row.textContent).toContain('رمز الحضور');
  });
  it('ما انتهى مضى: رمزه ما دام التسجيل مفتوحًا (نصف ساعة)، ثم قائمته وحدها', async () => {
    withDays(session({ starts_at: iso(-120), ends_at: iso(-10) }), session({ id: 's2', starts_at: iso(-300), ends_at: iso(-200) }));
    await show();
    await tab('dates');
    expect(host.querySelector('#co-d-next')).toBeNull();
    expect(host.querySelector('[data-day="s1"]').textContent).toContain('رمز الحضور');
    expect(host.querySelector('[data-day="s2"]').textContent).not.toContain('رمز الحضور');
    expect(host.querySelector('[data-day="s2"]').textContent).toContain('حضر 4 من 20');
  });
  it('تعذّرت قراءة المواعيد: «القادم» يقول ذلك ولا يقول إنه لا موعد', async () => {
    const open = C({ is_default: true });
    net.reply['admin.cohort-definition'] = { success: false, message: 'تعذّرت القراءة الآن' };
    await show({ c: open });
    expect(host.textContent).toContain('تعذّرت القراءة الآن');
    expect(host.textContent).not.toContain('لا موعد قادم مسجل');
    net.reply['admin.cohort-definition'] = { success: true, requirements: [] };
    await show({ c: { ...open } });
    expect(host.textContent).toContain('لا موعد قادم مسجل');
  });
});

describe('المتابعة وكل الأعضاء خارج الرحلة', () => {
  it('لا يقال إن المرحلة اكتملت ولا إن الكل جاوزها', async () => {
    net.reply['admin.cohort-journey'] = () => journey('التدريب', [M('سارة', { state: 'out', stage_keys: [], status: 'withdrawn' })]);
    await show();
    expect(host.textContent).toContain('لا أحد في رحلة هذه الدفعة الآن.');
    expect(host.textContent).not.toMatch(/اكتمل التدريب|جاوزها كل المشاركين/);
  });
});

describe('فعل ذهبي واحد في كل تبويب', () => {
  it('«المشاركون»: فعل الرأس ذهبي. «الفريق» و«الرحلة» و«الإعداد»: فعل الورقة هو الذهبي، وفعل الرأس نص بمكانه', async () => {
    const approve = vi.fn();
    await show({ c: C({ pending_approval: 1 }), on: { ...ON, approve } });
    await tab('follow');
    expect(host.querySelectorAll('.stg .stg-go')).toHaveLength(1);
    for (const k of ['team', 'journey', 'setup']) {
      await tab(k);
      expect(host.querySelectorAll('.stg .stg-go'), k).toHaveLength(0);
      expect(host.querySelector('.stg .stg-go2').textContent, k).toContain('اعتمد من ينتظر');
    }
    await press(host.querySelector('.stg .stg-go2'));
    expect(approve).toHaveBeenCalledTimes(1);
  });
  it('فريق الدفعة المفتوحة لا يُضاف إليه، فيبقى فعل الرأس هو الذهبي', async () => {
    await show({ c: C({ pending_approval: 1, is_default: true }), on: { ...ON, approve: () => {} } });
    await tab('team');
    expect(host.querySelectorAll('.stg .stg-go')).toHaveLength(1);
  });
});

describe('تبويب الإعداد', () => {
  const I = (key, x = {}) => ({ key, title: key, ok: true, detail: '', action: null, ...x });
  const items = (over = {}) => ['intake', 'program', 'period', 'schedule', 'advisor', 'sessions', 'members', 'approval'].map((k) => I(k, over[k]));
  const no = (action, detail = 'ينقصها') => ({ ok: false, action, detail });
  const hubOf = (over, x = {}) => { const list = items(over); return { kind: 'org', link: 'https://leaders.sunkvalue.com/j/sufara', items: list, missing: list.filter((i) => !i.ok && !i.unchecked).length, unchecked: list.filter((i) => i.unchecked).length, ...x }; };
  const acts = ['edit', 'vis', 'ident', 'lock', 'cert', 'final', 'capstone', 'org', 'journey', 'participants', 'activities', 'approve', 'pin', 'upgrade', 'other'];
  const setup = async (over, props = {}) => {
    const went = [];
    const on = { ...ON, ...Object.fromEntries(acts.map((k) => [k, () => went.push(k)])) };
    await show({ hub: hubOf(over), on, ...props });
    await tab('setup');
    return went;
  };
  const org = (x) => C({ organization_id: 'o1', version_locked: false, ...x });
  const lead = () => host.querySelector('#su-lead').textContent;
  const golds = () => [...host.querySelectorAll('.stg-go')].map((b) => b.textContent);
  it('الناقص بفعله، والذهبي واحد لأول ما ينقص، والتعيين يفتح الفريق على إضافة مستشار', async () => {
    net.reply['admin.cohort-team'] = { success: true, cohort: { id: 'c1', name: 'سفراء' }, rows: [], groups: [], experts: [], load: {} };
    const went = await setup({ advisor: no('team'), approval: no('approve') }, { c: org({ pending_approval: 2 }) });
    expect(lead()).toBe('بقي أمران لتكتمل الدفعة');
    expect(golds()).toEqual(['عيّن مستشارًا']);
    await press(button('اعتمد المسارين'));
    expect(went).toEqual(['approve']);
    await press(button('عيّن مستشارًا'));
    expect(host.querySelector('#cohort-tab-team').getAttribute('aria-selected')).toBe('true');
    const dlg = document.querySelector('[role="dialog"]');
    expect(dlg.textContent).toContain('مستشار');
    // مرة واحدة: إغلاقها ثم المرور بالمجموعات والعودة إلى الفريق لا يعيدها
    await press([...dlg.querySelectorAll('button')].find((b) => /^(إلغاء|إغلاق)$/.test(b.textContent)));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await press(host.querySelector('#ct-tab-groups'));
    await press(host.querySelector('#ct-tab-team'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
  it('المكتملة: جملة ولا ذهبي، وكل بند مكتمل يفتح مكانه', async () => {
    const went = await setup({}, { c: org({ advisor_name: 'سلمى', capacity: 30, members: 24, enrolled: 4 }) });
    expect(lead()).toBe('الدفعة مكتملة الإعداد');
    expect(golds()).toEqual([]);
    expect(host.querySelector('[data-testid="setup-missing"]')).toBeNull();
    const done = [...host.querySelectorAll('[data-testid="setup-done"] li')];
    expect(done).toHaveLength(8);
    expect(done[6].textContent).toBe('الأعضاء24 من 30 مقعدًا4 أُلحقوا يدويًا');
    for (const i of [0, 1, 2, 5, 6]) await press(done[i].querySelector('button'));
    expect(went).toEqual(['org', 'journey', 'edit', 'activities', 'participants']);
  });
  it('المثبتة: الشارة تلي نسخة الدفعة لا النسخة الأحدث، والترقية بفعلها', async () => {
    const v = [{ id: 'v2', number: 2 }, { id: 'v1', number: 1 }];
    const went = await setup({ program: { ok: true, action: 'upgrade' } }, { c: org({ program_version_id: 'v1', version_locked: true }), program: { id: 'pa', requirements: 35, versions: v }, version: v[1] });
    const li = host.querySelector('[data-item="program"]');
    expect(li.querySelector('b').textContent).toMatch(/، النسخة 1، مثبّتة$/);
    expect(li.querySelector('small').textContent).toBe('35 متطلبًا، والأحدث النسخة 2');
    await press(button('رقِّ النسخة'));
    expect(went).toEqual(['upgrade']);
  });
  it('كل ما ينقص: ثلاثة كبيرة والبقية صفوف، ولا يضيع فعل', async () => {
    const all = { intake: no('edit'), program: no('pin'), period: no('edit'), schedule: no('edit'), advisor: no('team'), sessions: no('activities'), members: no('participants'), approval: no('approve') };
    await setup(all, { c: org({ pending_approval: 12 }) });
    expect(lead()).toBe('بقيت ثمانية أمور لتكتمل الدفعة');
    expect(host.querySelectorAll('[data-testid="setup-missing"] > li')).toHaveLength(3);
    expect([...host.querySelectorAll('[data-testid="setup-rest"] > li button')].map((b) => b.textContent)).toEqual(['حدّد تاريخ البداية', 'عيّن مستشارًا', 'أضف جلسة', 'افتح المشاركين', 'اعتمد المسارات']);
    expect(golds()).toEqual(['حرّر الدفعة']);
    expect(host.querySelector('[data-testid="setup-done"]')).toBeNull();
  });
  it('ما لم يُفحص يُقال ولا يُعد ناقصًا ولا مكتملًا', async () => {
    await setup({ sessions: { ok: false, unchecked: true, detail: 'تعذّرت قراءة المواعيد الآن' } }, { c: org() });
    expect(lead()).toBe('لم تُفحص الجلسات');
    expect(host.querySelector('.su-un').textContent).toBe('تعذّرت قراءة المواعيد الآن');
    expect(host.querySelectorAll('[data-testid="setup-done"] li')).toHaveLength(7);
  });
  it('كل الإعدادات تفتح ما كانت تفتحه، بأسمائها المعتمدة', async () => {
    const went = await setup({}, { c: org() });
    const rows = [...host.querySelectorAll('.su-cols button')];
    expect(rows.map(named)).toEqual(['الأساسيات', 'ما يراه المستشار والخبير', 'هويتها في وثيقة المبادرة', 'ثبّتها على نسختها', 'رحلة البرنامج', 'الشهادة', 'التقييم الختامي', 'وثيقة المبادرة', 'الجهة']);
    // الشرح مكتوب تحت الاسم فيُرى باللمس، ويقرؤه قارئ الشاشة وصفًا للزر لا جزءًا من اسمه
    for (const b of rows) { const d = document.getElementById(b.getAttribute('aria-describedby')); expect(b.contains(d) && !d.closest('.sr-only')).toBe(true); expect(d.textContent.length).toBeGreaterThan(10); expect(b.title).toBe(''); await press(b); }
    expect(went).toEqual(['edit', 'vis', 'ident', 'lock', 'journey', 'cert', 'final', 'capstone', 'org']);
  });
  it('من يطّلع: لا ذهبي ولا تجربة، ويفتح ما يفتح للجميع وحده', async () => {
    await setup({ advisor: no('team'), schedule: no('edit') }, { c: org(), canWrite: false });
    expect(golds()).toEqual([]);
    expect([...host.querySelectorAll('.su-left button')].map((b) => b.textContent)).toEqual(['افتح الفريق']);
    expect([...host.querySelectorAll('.su-cols button')].map(named)).toEqual(['رحلة البرنامج', 'الجهة']);
    expect(host.querySelector('[data-testid="cohort-demo"]')).toBeNull();
    expect(host.querySelector('[data-item="intake"] button')).toBeTruthy();
    expect(host.querySelector('[data-item="period"] button')).toBeNull();
  });
  it('الدفعة المفتوحة: لا تعيين لمستشار فيها (الخادم يرفضه)، فلا يكون الذهبي وعدًا به', async () => {
    await setup({ advisor: no('team') }, { c: C({ is_default: true }), hub: hubOf({ advisor: no('team') }, { kind: 'open', link: null }) });
    expect(golds()).toEqual([]);
    expect(host.querySelector('.su-left button').textContent).toBe('افتح الفريق');
  });
});

describe('تبويب الفريق والمجموعات', () => {
  const groups = { success: true, cohort: { stage_modes: {} }, members: [], groups: [], stages: [{ key: 'a', title_ar: 'التدريب', default_mode: 'shared' }] };
  const asked = () => host.textContent.includes('لديك تعديلات لم تُحفظ في نمط العمل');
  const openGroups = async () => { await tab('team'); await press(host.querySelector('#ct-tab-groups')); };
  it('نمط عمل لم يُحفظ: الرجوع والجهة والاعتماد و«أين توقفوا» تسأل قبل المغادرة، ونقرة التبويب نفسه لا تُسقط السؤال', async () => {
    net.reply['admin.cohort-groups'] = groups;
    const went = [];
    await show({ c: C({ pending_approval: 1, organization_id: 'o1' }), hub: { ...HUB, kind: 'org' }, onBack: () => went.push('back'), on: { ...ON, org: () => went.push('org'), approve: () => went.push('approve') } });
    await openGroups();
    await press(host.querySelector('[data-testid="mode-a"]'));
    await tab('team');
    expect(asked()).toBe(false);
    const insight = [...host.querySelectorAll('a')].find((a) => a.textContent === 'أين توقفوا');
    const exits = [host.querySelector('.stg-back'), button('الجهة'), button('اعتمد من ينتظر'), insight];
    for (const el of exits) {
      await press(el);
      expect(asked()).toBe(true);
      await press(button('إلغاء'));
      expect(asked()).toBe(false);
    }
    expect(went).toEqual([]);
    expect(window.location.hash).not.toContain('insight');
    expect(host.querySelector('[data-testid="mode-a"]').className).toContain('set');
    await press(insight);
    await press(button('متابعة دون حفظ'));
    expect(window.location.hash).toBe('#/leaders/insight?cohort=c1');
    await press(host.querySelector('.stg-back'));
    expect(went).toEqual(['back']);
  });
  it('تعذّرت قراءة المجموعات: رسالة وزر إعادة لا مؤشر تحميل دائم', async () => {
    net.reply['admin.cohort-groups'] = { success: false, message: 'تعذّر' };
    await show();
    await openGroups();
    const err = host.querySelector('#ct-panel-groups [role="alert"]');
    expect(err.textContent).toContain('تعذّرت قراءة المجموعات');
    expect(host.querySelector('#ct-panel-groups .spinner')).toBeNull();
    net.reply['admin.cohort-groups'] = groups;
    await press(err.querySelector('button'));
    expect(host.querySelector('[data-testid="work-modes"]')).toBeTruthy();
  });
});

it('«أرسل تنبيهًا» لأهل الدفعة، ولا يظهر لدفعة بلا أحد ولا لمن لا يكتب', async () => {
  const { seeded } = await import('./broadcast-seed.js');
  window.location.hash = '#/leaders/programs/c1';
  await show();
  await press(button('أرسل تنبيهًا'));
  expect(seeded()).toMatchObject({ aim: { kind: 'cohort', id: 'c1', label: 'سفراء', note: 'مشارك واحد في الدفعة الآن.' }, back: { label: 'سفراء' } });
  expect(window.location.hash).toBe('#/leaders/mailcenter/send');
  await show({ canWrite: false }); expect(button('أرسل تنبيهًا')).toBeUndefined();
  await show({ c: C({ members: 0 }) }); expect(button('أرسل تنبيهًا')).toBeUndefined();
});
