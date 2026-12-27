// @vitest-environment jsdom
// صفحة رحلة البرنامج (التصميم المعتمد 2026-12-26): دوال عرضها، والمعالم بنص صحيح، واختيار البرنامج، ولوحة السبرنتات
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { journeyCoherence } from '../../supabase/functions/leaders-api/journey.js';
import { journeyTimeline } from '../../supabase/functions/leaders-api/journey-timeline.js';
import { VERSION_FLOW_AR } from '../../supabase/functions/leaders-api/labels.js';
import { activityLineAr, axisCols, axisDays, inStagesAr, issueShortAr, issuesByOwner, journeyLeadAr, journeyRule, milestoneWhenAr } from './program-journey.js';

let reply = {};
const calls = [];
const toasts = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((action, body) => { calls.push([action, body]); const r = reply[action]; return Promise.resolve(typeof r === 'function' ? r(body) : r ?? { success: true }); }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: (m, tone) => toasts.push([m, tone]), confirm: () => Promise.resolve(true) }) }));
const { Journey } = await import('./screens/Methodology.jsx');
const { ProgramMilestones } = await import('./screens/Milestones.jsx');
const { UIProvider } = await import('./ui.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const mount = async (el) => { await act(async () => root.render(<UIProvider>{el}</UIProvider>)); for (let i = 0; i < 10; i += 1) await act(async () => {}); };
beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); window.history.replaceState(null, '', '#/leaders/journey'); });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; calls.length = 0; toasts.length = 0; });

const stages = [
  { key: 'a', title_ar: 'القبول', phase: 'admission', sort: 1, duration_days: 4, active: true, description_ar: 'وصف القبول' },
  { key: 'b', title_ar: 'التدريب', phase: 'qualification', sort: 2, duration_days: 28, active: true },
  { key: 'c', title_ar: 'الدعم', phase: 'impact', sort: 3, duration_days: 60, active: true, rules: { mode: 'optional' } },
];
const reqs = [
  { id: 'r1', code: 'X-1', stage_key: 'a', kind: 'form', required: true, title_ar: 'أكمل ملفك', sort: 1, active: true },
  { id: 'r2', code: 'X-2', stage_key: 'b', kind: 'reading', required: false, title_ar: 'اقرأ', sort: 1, active: true },
];
const catalog = { program_id: 'p1', assessment_minutes: 20, learning_models: [], lab_links: [], journey_stages: stages, stage_requirements: reqs };
const programs = { success: true, cohorts: [], programs: [{ id: 'p1', name: 'الأول', is_default: true, requirements: 2, versions: [] }, { id: 'p2', name: 'الثاني', requirements: 1, versions: [] }, { id: 'p3', name: 'قديم', archived_at: '2026-01-01', versions: [] }] };

describe('دوال العرض', () => {
  it('العدد بعد «في»، وجملة المدة', () => {
    expect([1, 2, 5, 10, 14].map(inStagesAr)).toEqual(['مرحلة واحدة', 'مرحلتين', 'خمس مراحل', 'عشر مراحل', '14 مرحلة']);
    expect(journeyLeadAr({ total_days: 102, counts: { stages: 5 } })).toBe('102 يومًا في خمس مراحل');
    expect(journeyLeadAr({ total_days: 0, counts: { stages: 2 } })).toBe('مرحلتان بلا مدد بعد');
    expect(journeyLeadAr({ empty: true })).toBe('لا مرحلة ظاهرة في الرحلة');
  });
  it('journeyRule: القاعدة العامة مرة واحدة، والمخالف وحده بقاعدته، ورحلة أكثرها مخالف لكل مرحلة قاعدتها', () => {
    const r = journeyRule(stages, reqs);
    expect(r.text).toBe('كل مرحلة تُفتح بعد ما قبلها، وتكتمل بأنشطتها، وكلها إلزامية إلا ما كُتب عنده اختياري، وما خالف ذلك مكتوب عند مرحلته');
    expect([...r.odd]).toEqual(['c']);
    expect(journeyRule(stages.slice(0, 2), reqs.slice(0, 1)).text).toBe('كل مرحلة تُفتح بعد ما قبلها، وتكتمل بأنشطتها، وكلها إلزامية');
    const odd = stages.map((s) => ({ ...s, rules: { mode: 'optional' } }));
    expect(journeyRule(odd, reqs)).toMatchObject({ text: 'لكل مرحلة قاعدتها، وهي مكتوبة تحت اسمها' });
    expect(journeyRule(odd, reqs).odd.size).toBe(3);
    expect(journeyRule([], []).text).toBe('');
  });
  it('سطر النشاط: النوع وطريقة الاكتمال والاختياري، والنوع المجهول لا يظهر رمزًا', () => {
    expect(activityLineAr({ kind: 'auto', required: true, code: 'X' })).toBe('يكتمل تلقائيًا');
    expect(activityLineAr({ kind: 'zzz', required: false, code: 'X' })).not.toMatch(/zzz|undefined/);
  });
  it('الملاحظات عند صاحبها بلا تكرار اسمه', () => {
    expect(issueShortAr('«أكمل»: نشاط إلزامي بلا شاشة؛ اجعله اختياريًا')).toBe('نشاط إلزامي بلا شاشة');
    expect(issueShortAr('«القياس»: في النص قيمة لم تُضبط (مدة القياس غير محددة)، ويراه المشارك «تُحدد لاحقًا»')).toBe('في النص قيمة لم تُضبط');
    const gate = journeyCoherence([{ key: 'profile', title_ar: 'الملف', sort: 1, active: true }], [{ id: 'x', code: 'P-XTRA', stage_key: 'profile', kind: 'upload', required: true, title_ar: 'هويتك', sort: 1, active: true }], { readyMin: 80, assessmentMinutes: 20 });
    expect(gate.map((x) => issueShortAr(x.msg))).toEqual(['قد يمنع اكتمال المرحلة']);
    const m = issuesByOwner([{ req: 'X-1', stage: 'a', msg: '1' }, { req: 'X-1', stage: 'a', msg: '1' }, { stage: 'b', msg: '2' }, { msg: '3' }]);
    expect([m.reqs.get('X-1').length, m.stages.get('b').length, m.stages.size]).toEqual([1, 1, 1]);
  });
  it('موعد المَعلم بكل روابطه، والمرحلة المحذوفة لا تُظهر مفتاحها', () => {
    const w = (m) => milestoneWhenAr(m, stages);
    expect(w({ anchor: 'stage_end', stage_key: 'c' })).toBe('نهاية المرحلة 3');
    expect(w({ anchor: 'stage_start', stage_key: 'a', offset_days: 2 })).toBe('بعد بداية المرحلة 1 بيومين');
    expect(w({ anchor: 'cohort_end', offset_days: -7 })).toBe('قبل نهاية الدفعة بـ7 أيام');
    expect(w({ anchor: 'date', fixed_date: '2027-02-10' })).toBe('2027-02-10');
    expect(w({ anchor: 'date' })).toBe('بلا تاريخ');
    expect(w({ anchor: 'stage_end', stage_key: 'gone' })).toBe('نهاية مرحلة غير موجودة');
  });
  it('أيام المحاور تجمع مدة الرحلة، ولو رُتبت مرحلة تأهيل بعد الأثر، والمسار المستمر لا يزيدها', () => {
    const add = [{ key: 't', title_ar: 'متابعة', phase: 'qualification', sort: 2.5, duration_days: 90, active: true, rules: { lane: 'track', with: 'b' } }, { key: 'z', title_ar: 'لاحقة', phase: 'qualification', sort: 9, duration_days: 5, active: true }];
    const m = journeyTimeline({ stages: [...stages, ...add], requirements: [] });
    const d = axisDays(m).map((x) => x.days);
    expect(d).toEqual([4, 33, 60]);
    expect(d.reduce((a, b) => a + b, 0)).toBe(m.total_days);
  });
  it('الأعمدة: الفارغ ضيق، والطويل عمودان، والفارغة كلها متساوية', () => {
    const p = (n) => ({ stages: Array(n).fill({}) });
    expect(axisCols([p(1), p(0), p(14)])).toBe('minmax(0, 1fr) 170px minmax(0, 2fr)');
    expect(axisCols([p(0), p(0)])).toBe('minmax(0, 1fr) minmax(0, 1fr)');
  });
});

describe('المعالم', () => {
  const ms = [{ id: 'm1', title_ar: 'التقرير', anchor: 'cohort_end', offset_days: 0, active: true }, { id: 'm2', title_ar: 'العرض', anchor: 'cohort_end', complete: 'manual', weight: 40, active: false }];
  it('طريقة اكتمال غير معروفة لا تُكتب، فلا «يكتمل undefined»', async () => {
    reply = { 'admin.programs': programs, 'admin.milestones': { success: true, milestones: ms } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite={false} />);
    const rows = [...host.querySelectorAll('.jp-ms > div')].map((d) => d.textContent);
    expect(rows[0]).toBe('التقريرنهاية الدفعة');
    expect(rows[1]).toContain('يكتمل باعتماد الأدمن أو الخبير');
    expect(rows[1]).toContain('وزنه 40 من 100');
    expect(rows[1]).toContain('غير فعّال');
    expect(host.textContent).not.toMatch(/undefined|null|NaN|·/);
  });
  it('نافذة المَعلم تقول متى يصل تعديله الدفعات', async () => {
    window.history.replaceState(null, '', '#/leaders/journey?mode=build');
    reply = { 'admin.programs': programs, 'admin.milestones': { success: true, milestones: ms } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    await act(async () => { host.querySelector('.jp-ms dt button').click(); });
    expect(document.querySelector('.j-panel-lead').textContent).toBe(VERSION_FLOW_AR.marks);
  });
  it('رد قراءة سابقة يصل متأخرًا لا يكتب فوق معالم البرنامج المعروض', async () => {
    let late;
    reply = { 'admin.milestones': ({ program_id }) => (program_id === 'p1' ? new Promise((r) => { late = r; }) : { success: true, milestones: [{ ...ms[0], id: 'n', title_ar: 'مَعلم الثاني' }] }) };
    const el = (pid) => <ProgramMilestones pid={pid} stages={stages} canWrite />;
    await mount(el('p1'));
    await mount(el('p2'));
    await act(async () => { late({ success: true, milestones: [{ ...ms[0], id: 'o', title_ar: 'مَعلم الأول' }] }); });
    expect(host.textContent).toContain('مَعلم الثاني');
    expect(host.textContent).not.toContain('مَعلم الأول');
  });
  it('تعذّر القراءة يُقال ويُعاد، ولا يظهر كأن البرنامج بلا معالم', async () => {
    reply = { 'admin.programs': programs, 'admin.milestones': { success: false, message: 'انقطع' } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    const sec = host.querySelector('[aria-labelledby="jp-ms-h"]');
    expect(sec.textContent).not.toContain('لا معالم بعد');
    reply['admin.milestones'] = { success: true, milestones: [] };
    await act(async () => { sec.querySelector('.load-err button').click(); });
    for (let i = 0; i < 4; i += 1) await act(async () => {});
    expect(sec.textContent).toContain('لا معالم بعد');
  });
  it('«مَعلم لنهاية كل مرحلة» يتوقف عند أول تعذّر ويقوله، ويقرأ حال النسخة بعده', async () => {
    window.history.replaceState(null, '', '#/leaders/journey?mode=build');
    let n = 0;
    reply = { 'admin.programs': programs, 'admin.milestones': { success: true, milestones: [] }, 'admin.milestone-save': () => ({ success: (n += 1) < 2, message: 'انقطع' }) };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    const before = calls.filter(([a]) => a === 'admin.programs').length;
    await act(async () => { [...host.querySelectorAll('button')].find((b) => b.textContent === 'مَعلم لنهاية كل مرحلة').click(); });
    for (let i = 0; i < 8; i += 1) await act(async () => {});
    expect(n).toBe(2);
    expect(toasts.at(-1)).toEqual(['لم تُضف كل المعالم. انقطع', 'error']);
    expect(calls.filter(([a]) => a === 'admin.programs').length).toBe(before + 1);
  });
});

describe('الصفحة', () => {
  const alt = (row) => act(async () => { row.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true })); });
  it('Alt مع السهم ينقل في التحرير وحده: بعد «أنهِ التحرير» لا يُرسل نقل', async () => {
    reply = { 'admin.programs': programs };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    const mode = (m) => act(async () => { host.querySelector(`[data-mode="${m}"]`).click(); });
    const sent = () => calls.filter(([a]) => a === 'admin.reorder').length;
    const row = host.querySelector('[data-mt-row="a"]');
    await alt(row);
    expect(sent()).toBe(0);
    await mode('build'); await alt(row);
    expect(sent()).toBe(1);
    await mode('view'); await alt(row);
    expect(host.querySelector('[data-mt-row="a"]')).toBe(row);
    expect(sent()).toBe(1);
  });
  it('تعذّرت قراءة من يصله التعديل: الفعل الذهبي إعادة القراءة، والتحرير بجانبها', async () => {
    reply = { 'admin.programs': { success: false, message: 'انقطع' } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    expect([...host.querySelectorAll('.stg-go')].map((b) => b.textContent)).toEqual(['أعد القراءة']);
    expect(host.querySelector('.stg-go2').textContent).toBe('حرّر الرحلة');
    const go = host.querySelector('.stg-go');
    go.focus();
    reply = { 'admin.programs': programs };
    await act(async () => { go.click(); });
    await act(async () => { await new Promise((r) => { setTimeout(r, 10); }); });
    expect(document.activeElement.textContent).toBe('حرّر الرحلة');
  });
  it('القارئ لا يُخاطب بـ«تعديلك» ولا يرى رابط التثبيت ولا زر النشر', async () => {
    reply = { 'admin.programs': { ...programs, cohorts: [{ id: 'c1', name: 'المفتوحة', program_id: 'p1', status: 'open', members: 9 }] } };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite={false} />);
    expect(host.querySelector('.stg-line').textContent).toBe('أي تعديل يصل فورًا إلى 9 مشاركين');
    expect(host.querySelector('.stg-sub a')).toBeNull();
    expect([...host.querySelectorAll('button')].some((b) => b.textContent === 'إلى النشر')).toBe(false);
  });
  it('مرحلة بلا محور معروف: قسم وحدها تحت المحاور بتنبيهها، وتُحرَّر كغيرها', async () => {
    window.history.replaceState(null, '', '#/leaders/journey?mode=build');
    reply = { 'admin.programs': programs };
    await mount(<Journey catalog={{ ...catalog, journey_stages: [...stages, { key: 'z', title_ar: 'قديمة', phase: 'legacy', sort: 4, active: true }] }} reload={() => {}} canWrite />);
    const sec = host.querySelector('[aria-labelledby="j-axis-other"], [data-mt-row="z"]').closest('.jp-service');
    expect(sec.textContent).toContain('محور هذه المراحل غير معروف');
    expect(host.querySelector('.jp-cols').textContent).not.toContain('قديمة');
    expect(sec.querySelector('.pf-more-btn').getAttribute('aria-label')).toBe('إجراءات المرحلة «قديمة»');
  });
  it('اختيار البرنامج قائمة باسمها، بلا المؤرشف، وتُبلّغ بالمختار، وبرنامج واحد نص', async () => {
    const pick = vi.fn();
    reply = { 'admin.programs': programs };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite onProgram={pick} />);
    const sel = host.querySelector('select[aria-label="البرنامج"]');
    expect([...sel.options].map((o) => o.textContent)).toEqual(['الأول (الافتراضي)', 'الثاني']);
    await act(async () => { sel.value = 'p2'; sel.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(pick).toHaveBeenCalledWith('p2');
    reply = { 'admin.programs': { ...programs, programs: programs.programs.slice(0, 1) } };
    await act(async () => root.render(null));
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite onProgram={pick} />);
    expect(host.querySelector('select')).toBeNull();
    expect(host.querySelector('.jp-prog').textContent).toBe('الأول');
  });
  it('في العرض اسم المرحلة يفتح وصفها وقاعدتها، والمخالفة قاعدتها مكتوبة تحتها', async () => {
    reply = { 'admin.programs': programs };
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite={false} />);
    const b = host.querySelector('#j-st-a button');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    await act(async () => b.click());
    const st = host.querySelector('[data-mt-row="a"]').textContent;
    expect(st).toContain('وصف القبول');
    expect(st).toContain('أساسية، تُفتح بعد');
    expect(host.querySelector('#j-st-c button')).toBeNull();
    expect(host.querySelector('[data-mt-row="c"]').textContent).toContain('إضافية، ');
  });
  it('برنامج السبرنتات: «لوحة السبرنتات» رابط في العرض والتحرير، وغيره بلا رابط', async () => {
    reply = { 'admin.programs': programs };
    const board = () => [...host.querySelectorAll('a')].find((a) => a.textContent === 'لوحة السبرنتات');
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />);
    expect(board()).toBeUndefined();
    await act(async () => root.render(null));
    await mount(<Journey catalog={{ ...catalog, journey_stages: [{ ...stages[1], rules: { sprint: true } }] }} reload={() => {}} canWrite />);
    expect(board().getAttribute('href')).toBe('#/leaders/programs/board/p1');
    await act(async () => { host.querySelector('[data-mode="build"]').click(); });
    expect(board().getAttribute('href')).toBe('#/leaders/programs/board/p1');
  });
  it('الروابط المباشرة: ‎?stage=‎ و‎?req=‎ يضعان التركيز، و‎?add=workshop‎ يفتح نشاط الجلسات الجماعية', async () => {
    reply = { 'admin.programs': programs };
    const wait = () => act(async () => { await new Promise((r) => { setTimeout(r, 5); }); });
    window.history.replaceState(null, '', '#/leaders/journey/p1?stage=b');
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />); await wait();
    expect(document.activeElement.dataset.mtRow).toBe('b');
    await act(async () => root.render(null));
    window.history.replaceState(null, '', '#/leaders/journey/p1?req=r2');
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite={false} />); await wait();
    expect(document.activeElement.id).toBe('jreq-r2');
    await act(async () => root.render(null));
    window.history.replaceState(null, '', '#/leaders/journey/p1?add=workshop');
    await mount(<Journey catalog={catalog} reload={() => {}} canWrite />); await wait();
    expect(window.location.hash).toBe('#/leaders/journey/p1?mode=build');
    expect(document.querySelector('form.j-panel #f-kind').value).toBe('workshop');
  });
});
