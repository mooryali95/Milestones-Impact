// @vitest-environment jsdom
// رئيسية الإدارة: سطر لكل نوع بعدده، وفعل بارز واحد يبدأ بالأقدم المتأخر، و«انتبه إلى» جملة وفعل، وتقدم الدفعات. والعدد كما رده الخادم
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = [];
let reply = {}, box;
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(reply[action] ?? { success: true }); }) }));
vi.mock('./pending.js', async (orig) => ({ ...(await orig()), useInbox: () => [box, reload], refreshPending: vi.fn() }));
vi.mock('./screens/BulkApprove.jsx', () => ({ default: ({ ids }) => <div data-testid="bulk">{ids.join(',')}</div> }));
const reload = vi.fn();
const { default: Overview } = await import('./screens/Overview.jsx');
const H = await import('./home.js');
const { QUEUE_KIND_AR } = await import('../../supabase/functions/leaders-api/labels.js');
const { INBOX_KINDS } = await import('../../supabase/functions/leaders-api/inbox.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const it2 = (kind, id, days, late = false, title = `قائد ${id}`) => ({ kind, id, days, late, title, to: { tab: 'participants', id } });
const boxOf = (items, x = {}) => ({ success: true, items, total: items.length, late: items.filter((i) => i.late).length, skipped: [], counts: items.reduce((c, i) => ({ ...c, [i.kind]: (c[i.kind] || 0) + 1 }), {}), ...x });
const ITEMS = [it2('approval', 'a1', 9, true), it2('approval', 'a2', 2), it2('capstone', 'c1', 12, true), it2('capstone', 'c2', 3), it2('capstone', 'c3', 1), it2('model', 'm1', 40), it2('sponsor', 's1', 8, true, 'سفراء')];
const mount = async (p = {}) => { await act(async () => root.render(<Overview orgs={[]} canWrite onPerson={() => {}} {...p} />)); for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); calls.length = 0; box = boxOf(ITEMS); H.resetPeak(); reply = {}; });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const gold = () => host.querySelectorAll('.home-gold');

describe('منطق الرئيسية', () => {
  it('لكل نوع في الصندوق اسم طابور، ولا نوع خارج القائمة', () => { expect(Object.keys(QUEUE_KIND_AR).sort()).toEqual(Object.keys(INBOX_KINDS).sort()); });
  it('الأسطر من عدد الخادم، ما فيه متأخر أولًا ثم الأكثر، والمتأخر أقدمه', () => {
    const rows = H.kindRows(boxOf(ITEMS, { counts: { approval: 80, capstone: 3, model: 1, sponsor: 1 }, capped: ['approval'] }));
    expect(rows.map((r) => [r.kind, r.n, r.plus, r.late])).toEqual([['approval', 80, true, 1], ['capstone', 3, false, 1], ['sponsor', 1, false, 1], ['model', 1, false, 0]]);
    expect(H.kindSub(rows[2])).toBe('سفراء، منذ 8 أيام');
    expect(H.kindLateAr(rows[2])).toBe('متأخر');
    expect(H.kindRows({ success: false })).toEqual([]);
  });
  it('يُبدأ بأقدم المتأخر، ولو كان ما لا مهلة له أقدم منه', () => {
    expect(H.firstOf(ITEMS).id).toBe('c1');
    expect(H.firstOf(ITEMS.filter((i) => !i.late)).id).toBe('m1');
    expect(H.firstOf([])).toBe(null);
  });
  it('العدد والمعدود', () => {
    expect([1, 2, 5, 11, 30, 100, 103].map((n) => H.waitingAr(n))).toEqual(['قرار واحد ينتظرك', 'قراران ينتظرانك', '5 قرارات تنتظرك', '11 قرارًا ينتظرك', '30 قرارًا ينتظرك', '100 قرار ينتظرك', '103 قرارات تنتظرك']);
    expect([1, 2, 9, 12].map(H.stuckAr)).toEqual(['مشارك واحد توقف', 'مشاركان توقفا', '9 مشاركين توقفوا', '12 مشاركًا توقفوا']);
  });
  it('طلبات التواصل سطر واحد: ما ينتظر وما تأخر منه، ووجهته ما تأخر إن وُجد', () => {
    expect([[1, 0], [2, 0], [1, 1], [2, 2], [2, 1], [5, 2], [12, 4]].map(([n, l]) => H.contactsAr(n, l))).toEqual(['طلب تواصل ينتظر الرد', 'طلبا تواصل ينتظران الرد', 'طلب تواصل تأخر الرد عليه', 'طلبا تواصل تأخر الرد عليهما', 'طلبا تواصل، واحد تأخر', '5 طلبات تواصل، اثنان تأخرا', '12 طلب تواصل، 4 تأخرت']);
    expect([H.repliesAr(2, 1), H.repliesAr(1, 1), H.repliesAr(3)]).toEqual([['طلبان', 'واحد تأخر الرد عليه'], ['طلب واحد', 'تأخر الرد عليه'], ['3 طلبات تنتظر الرد', '']]);
    expect([H.contactsHref(), H.contactsHref(), H.contactsAct(1, 0, true), H.contactsAct(3, 1, false)]).toEqual(['#/contacts?status=open&late=0', '#/contacts?status=open&late=0', 'رد عليه', 'اعرضها']);
  });
  it('الاعتماد الجماعي: بلا وعد حين لا جاهز، وبلا عدد حين تعذّرت المعاينة', () => {
    expect(H.bulkLabelAr({ ready: 0, held: 3 }, ['a'])).toBe('');
    expect(H.bulkLabelAr(null, ['a'])).toBe('اعتمد الجاهزين معًا');
    expect(H.bulkLabelAr({ ready: 6 }, ['a'])).toBe('اعتمد 6 جاهزين معًا');
    expect(H.bulkLabelAr({ ready: 6 }, [])).toBe('');
  });
  it('«اليوم»: الجلسات وأقرب مهلة رد بترتيب الوقت، ومهلة غدٍ أو ما فات لا تظهر', () => {
    const now = Date.parse('2026-12-24T07:00:00Z');
    const o = { day: (d) => d.toISOString().slice(0, 10), timeAr: (d) => d.toISOString().slice(11, 16), leftAr: () => 'بقيت ساعة', now };
    const t = { success: true, sessions_today: [{ at: '2026-12-24T14:00:00Z', title: 'ورشة القيم', cohort: 'أفق', cohort_id: 'c1' }, { at: '2026-12-24T09:00:00Z', coaching: 3 }] };
    const rows = H.todayRows(t, { at: Date.parse('2026-12-24T10:00:00Z'), name: 'ريم' }, o);
    expect(rows.map((r) => [r.time, r.text, r.href])).toEqual([['09:00', '3 جلسات توجيه فردية', '#/leaders/activities'], ['10:00', 'مهلة الرد على ريم', '#/contacts'], ['14:00', 'ورشة القيم', '#/leaders/programs/c1']]);
    for (const at of ['2026-12-25T08:00:00Z', '2026-12-24T06:00:00Z']) expect(H.todayRows(t, { at: Date.parse(at) }, o)).toHaveLength(2);
    // خادم أقدم بلا القائمة، وتعذّر القراءة: لا جلسة تُختلق
    expect(H.todayRows({ success: true }, null, o)).toEqual([]);
    expect(H.todayRows(null, null, o)).toEqual([]);
    expect([H.verbAr('approval', true), H.verbAr('approval', false), H.verbAr('capstone', true)]).toEqual(['اعتمد', 'اعرض', 'راجع']);
  });
  it('تقدم الدفعة بلا الموقوفين', () => { expect(H.cohortLine({ cohort_id: 'c', name: 'أ', stages: { registered: 2, pending_approval: 1, placed: 3, enrolled: 4, completed: 1, out: 5 } })).toMatchObject({ n: 8, of: 11 }); });
});

describe('الرئيسية', () => {
  it('فعل بارز واحد إلى أقدم متأخر، وسطر كل نوع يفتح طابوره، والماسة تمتلئ مع ما أُنجز', async () => {
    await mount();
    expect(host.querySelector('#home-n').textContent).toBe('7 قرارات تنتظرك');
    expect(gold()).toHaveLength(1);
    expect(gold()[0].getAttribute('href')).toBe('#/leaders/review?kind=capstone&item=c1');
    expect(host.querySelector('.stg-sub a').getAttribute('href')).toBe('#/leaders/waiting?view=late');
    expect([...host.querySelectorAll('.home-queue .home-row')].map((a) => a.getAttribute('href'))).toEqual(['capstone', 'approval', 'sponsor', 'model'].map((k) => `#/leaders/review?kind=${k}`));
    const clip = () => host.querySelectorAll('.home-gem img')[1].style.clipPath;
    const before = clip();
    box = boxOf(ITEMS.slice(0, 3));
    await mount();
    expect(clip()).not.toBe(before);
  });
  it('«اعتمد الجاهزين معًا» في سطر القبول بعدد المعاينة، ويفتح النافذة بمعرّفاتهم', async () => {
    reply['admin.approve-bulk'] = { success: true, ready: [{}, {}], held: [] };
    await mount();
    expect(calls.find(([a]) => a === 'admin.approve-bulk')[1]).toEqual({ participant_ids: ['a1', 'a2'], dry_run: true });
    const b = host.querySelector('li[data-kind="approval"] button');
    expect(b.textContent).toBe('اعتمد جاهزَين معًا');
    await act(async () => b.click());
    expect(host.querySelector('[data-testid="bulk"]').textContent).toBe('a1,a2');
  });
  it('من يقرأ وحده: «عرض فقط»، ولا اعتماد ولا معاينة ولا تذكير', async () => {
    reply['admin.scorecard'] = { success: true, cohorts: [], stuck: [], stuck_total: 4 };
    await mount({ canWrite: false });
    expect(host.querySelector('.home-hi').textContent).toContain('عرض فقط');
    expect(gold()[0].textContent).toBe('اعرض الأقدم');
    expect(calls.some(([a]) => a === 'admin.approve-bulk')).toBe(false);
    expect(host.querySelector('.home-att li[data-key="stuck"] a').textContent).toBe('اعرض الأسماء');
  });
  it('المتوقفون وطلبات التواصل في «انتبه إلى»، والعاجل قبلهم', async () => {
    reply['admin.scorecard'] = { success: true, cohorts: [], stuck: [], stuck_total: 9 };
    reply['admin.today'] = { success: true, alerts: [{ key: 'x', kind: 'session', severity: 'bad', text: 'جلسة الغد بلا خبير', target: { tab: 'activities' } }] };
    await mount({ pending: { contacts: 1, contactsLate: 1 } });
    const li = [...host.querySelectorAll('.home-att li')];
    expect(li[0].textContent).toContain('عاجل: جلسة الغد بلا خبير');
    expect(li.find((x) => x.dataset.key === 'stuck').querySelector('a').getAttribute('href')).toBe('#/leaders/stuck');
    expect(li.find((x) => x.dataset.key === 'contacts').textContent).toBe('طلبا تواصل، واحد تأخررد الآن');
    expect(li.filter((x) => /^contacts/.test(x.dataset.key))).toHaveLength(1);
    expect(host.textContent).not.toContain('مصفوفة التأثير');
    for (const x of li) expect(x.querySelectorAll('a')).toHaveLength(1);
    expect(host.textContent).not.toContain('افتح افتحه');
  });
  it('تعذّر القراءة يُقال ويُعاد، ولا يُقال «لا شيء ينتظرك»', async () => {
    box = { success: false, message: 'انقطع الاتصال' };
    await mount();
    expect(host.querySelector('#home-n').textContent).toBe('تعذّرت قراءة ما ينتظرك');
    await act(async () => gold()[0].click());
    expect(reload).toHaveBeenCalled();
    box = boxOf([], { skipped: ['capstone'] });
    await mount();
    expect(host.querySelector('#home-n').textContent).toBe('لا شيء فيما قرأناه');
    expect(host.textContent).toContain('تعذّرت قراءة: وثائق المبادرات');
    box = boxOf([]);
    await mount();
    expect(host.querySelector('#home-n').textContent).toBe('لا شيء ينتظرك');
    expect(gold()).toHaveLength(0);
  });
});
