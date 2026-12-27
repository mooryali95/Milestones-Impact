// @vitest-environment jsdom
// الحساب التجريبي لكل دفعة (المرحلة 2 من تصوره): سطر الحالة في ملف الدفعة، وتأكيد إعادة الضبط الذي يسمّي الدفعة، واسم الدفعة
// في شريط الحساب، وربط الأفعال في الخادم. السلوك على الخادم في demo_cohort_test.ts (Deno)، والقيود في demo-cohort-schema.test.js.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';

import DemoBar from '../../leaders-app/src/DemoBar.jsx';
import { DEMO_ALL_SKIPPED_AR, DEMO_ROW_KEEP, demoCohortLabel, demoStageLine } from '../../supabase/functions/leaders-api/demo-stage.js';

const net = vi.hoisted(() => ({ reply: null, superAdmin: true }));
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), isSuperAdmin: () => net.superAdmin, L: () => Promise.resolve(net.reply) }));
const { default: CohortDemo, cohortDemoLine } = await import('./screens/CohortDemo.jsx');
const { cohortResetConfirmAr } = await import('./DemoLinks.jsx');
const { UIProvider } = await import('./ui.jsx');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');

describe('سطر حالة الحساب التجريبي في ملف الدفعة', () => {
  const base = { success: true, ready: true, general: false, closed: false, exists: false, links: [] };
  it('غير مفعّلة بعد، ولم يُنشأ، والمغلقة، والقائم بمرحلته وآخر استعماله', () => {
    expect(cohortDemoLine({ ...base, ready: false })).toBe('الحساب التجريبي غير مفعّل بعد.');
    expect(cohortDemoLine(base)).toBe('لم يُنشأ حسابها التجريبي بعد: يُنشأ عند أول فتح.');
    expect(cohortDemoLine({ ...base, closed: true })).toBe('الدفعة مغلقة: حُذف حسابها التجريبي عند إغلاقها، ولا يُفتح لدفعة مغلقة.');
    expect(cohortDemoLine({ ...base, closed: true, exists: true })).toContain('ما زال قائمًا');
    const on = cohortDemoLine({ ...base, exists: true, stage: 'التدريب', last_used_at: '2026-11-22T09:30:00Z', last_opened_at: '2026-11-22T09:00:00Z', last_opened_by: 'a@x.com' });
    expect(on.startsWith('حساب تجريبي يقف الآن عند التدريب، وآخر استعمال له ')).toBe(true);
    expect(on).not.toMatch(/a@x\.com|undefined|·/);
    expect(cohortDemoLine({ ...base, exists: true, stage: 'الملف الشخصي' })).toBe('حساب تجريبي يقف الآن عند الملف الشخصي، ولم يُستعمل بعد.');
    expect(cohortDemoLine({ ...base, exists: true, stage: DEMO_ALL_SKIPPED_AR })).toBe('حساب تجريبي تخطى كل المراحل، ولم يُستعمل بعد.');
    expect(cohortDemoLine(null)).toBe('');
    expect(cohortDemoLine({ failed: true })).toBe('');
  });
  it('تأكيد إعادة الضبط يسمّي الدفعة والروابط النشطة، ويقول إن غيرها لا يُمس', () => {
    const none = cohortResetConfirmAr('قادة الجهة 1', []);
    expect(none).toContain('إعادة الحساب التجريبي لدفعة «قادة الجهة 1» إلى البداية؟');
    expect(none).toContain('حسابات الدفعات الأخرى والحساب العام لا تُمس.');
    const one = cohortResetConfirmAr('قادة الجهة 1', [{ label: 'مدير الدفعة' }]);
    expect(one).toContain('الرابط النشط: «مدير الدفعة»، ويبقى رابطه صالحًا.');
    const two = cohortResetConfirmAr('قادة الجهة 1', [{ label: 'مدير الدفعة' }, { label: 'مسؤول الجهة' }]);
    expect(two).toContain('الروابط النشطة: «مدير الدفعة»، «مسؤول الجهة»، وتبقى روابطهم صالحة.');
    for (const t of [none, one, two, cohortDemoLine(base)]) expect(t).not.toMatch(DASH);
  });
  it('المنطق المشترك مع الخادم: سطر المرحلة واسم الدفعة، و«أعد من البداية» يبقي عمود الدفعة', () => {
    expect([demoStageLine({ kind: 'none', title: null }), demoStageLine({ kind: 'assessment', title: 'القياس واعتماد المسار' })]).toEqual([DEMO_ALL_SKIPPED_AR, 'القياس واعتماد المسار']);
    expect([demoCohortLabel(' قادة الجهة 1 '), demoCohortLabel(undefined)]).toEqual(['دفعة «قادة الجهة 1»', '']);
    expect(DEMO_ROW_KEEP).toContain('demo_cohort_id');
  });
});

describe('شريط الحساب التجريبي يسمّي دفعته', () => {
  const me = (cohort) => ({ profile: { approved: true }, cohort, journey: [{ key: 'training', title_ar: 'التدريب', status: 'active', items: [] }] });
  const html = (cohort, shared = false) => renderToStaticMarkup(React.createElement(DemoBar, { me: me(cohort), shared, onUpdate() {} }));
  it('حساب دفعة: اسمها بجانب الشارة. والحساب العام (الدفعة المفتوحة، بلا اسم) كما كان', () => {
    const c = html({ name: 'قادة الجهة 1', starts_on: '2026-12-01', ends_on: null });
    expect(c).toContain('data-testid="demo-cohort"');
    expect(c).toContain('دفعة «قادة الجهة 1»');
    expect(c).toContain('حساب تجريبي');
    const g = html(null, true);
    expect(g).not.toContain('demo-cohort');
    expect(g).toContain('وقد يراه غيرك ممن يجرّب');
  });
});

describe('ربط الأفعال في الخادم وفي اللوحة', () => {
  const index = read('supabase/functions/leaders-api/index.ts');
  it('حالة حساب الدفعة للكاتب، والفتح للكاتب، وإعادة الضبط للمدير الأعلى وحده، كلها بالأفعال القائمة ومعها cohort_id', () => {
    expect(index).toContain("'admin.demo-cohort': (a, b) => A.writer(a, (_x, y) => D.cohortStatus(y), b),");
    expect(index).toContain("'admin.demo-open': (a, b, ctx) => A.writer(a, (x, y) => D.open(x, y, ctx), b),");
    expect(index).toContain("'admin.demo-reset': (a, b) => A.superWriter(a, D.reset, b),");
    // ولا فعل مشارك ولا فعل مفتوح يأخذ دفعة: الدفعة من صف الحساب أو من رابطه
    const demo = read('supabase/functions/leaders-api/demo.ts');
    const linkOpen = demo.slice(demo.indexOf('export async function linkOpen'), demo.indexOf('export async function linkSession'));
    expect(linkOpen).not.toMatch(/b\.cohort_id/);
    expect(linkOpen).toContain('const p = await demoRow(cohortId);');
    for (const fn of ['skipStage', 'openAll', 'restart', 'fillProfile', 'fillAssessment']) {
      const at = demo.indexOf(`export async function ${fn}`);
      expect(demo.slice(at, demo.indexOf('\n}\n', at))).not.toMatch(/cohort_id/);
    }
  });
  it('البطاقة في ملف الدفعة للكاتب، وزر إعادة الضبط للمدير العام، وروابط الدفعة تحمل معرّفها', () => {
    expect(read('admin-app/src/screens/CohortSetup.jsx')).toContain('{canWrite && <CohortDemo c={c} canWrite={canWrite} />}');
    // دفعة أخرى تبدأ شاشة جديدة، فلا يبقى فيها حال حساب الدفعة السابقة ولا مستواه المختار
    expect(read('admin-app/src/screens/CohortPage.jsx')).toContain('<CohortSetup key={c.id} c={c}');
    const card = read('admin-app/src/screens/CohortDemo.jsx');
    expect(card).toContain("const resets = isSuperAdmin() && s?.exists;");
    expect(card).toContain('{resets && <button');
    expect(card).toContain("const scope = s?.general ? {} : { cohort_id: c.id };");
    expect(read('admin-app/src/DemoLinks.jsx')).toContain("L('admin.demo-link-create', { label, days, ...(cohort ? { cohort_id: cohort.id } : {}) })");
    for (const f of ['admin-app/src/screens/CohortDemo.jsx', 'leaders-app/src/DemoBar.jsx', 'supabase/functions/leaders-api/demo-cohort.ts', 'supabase/functions/leaders-api/demo.ts']) expect(read(f)).not.toMatch(DASH);
  });
});

// مستوى الحساب التجريبي (تصور «اعرض كما يراه» 2026-11-30، المرحلة 1): القائمة لا تتيح إلا مستويات الدفعة
describe('قائمة مستوى الحساب التجريبي في ملف الدفعة', () => {
  it('مستويات الدفعة بعددها متاحة، وما ليس فيها رمادي بسببه', async () => {
    const { levelChoiceRows } = await import('./screens/CohortDemo.jsx');
    const { demoLevelOptions } = await import('../../supabase/functions/leaders-api/demo-stage.js');
    const members = [
      { approved: true, levels: { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' } },
      { approved: true, levels: { milestone: 'beginner', impact: 'intermediate', leadership: 'beginner' } },
      { approved: false, levels: { milestone: 'advanced', impact: 'advanced', leadership: 'advanced' } },
    ];
    const rows = levelChoiceRows(demoLevelOptions(members), 'milestone');
    expect(rows.filter((r) => !r.disabled).map((r) => [r.value, r.label])).toEqual([['beginner', 'تأسيسي (2)']]);
    expect(rows.filter((r) => r.disabled).map((r) => r.label)).toEqual(['متوسط، لا أحد في الدفعة بهذا المستوى', 'احترافي، لا أحد في الدفعة بهذا المستوى']);
    expect(levelChoiceRows(demoLevelOptions(members), 'impact').filter((r) => !r.disabled).map((r) => r.value)).toEqual(['beginner', 'intermediate']);
    for (const r of rows) expect(r.label).not.toMatch(DASH);
  });
  it('المصدر: الضبط يطلب admin.demo-set بعد تأكيد ثم يفتح، والخادم يوجّهه بصلاحية الكتابة', () => {
    const src = read('admin-app/src/screens/CohortDemo.jsx');
    expect(src).toContain("L('admin.demo-set', { ...scope, levels: chosen })");
    expect(src).toContain("await confirm(DEMO_LEVEL_ASK_AR, { danger: true, ok: 'غيّر المستوى' })");
    expect(read('supabase/functions/leaders-api/index.ts')).toContain("'admin.demo-set': (a, b) => A.writer(a, D.setLevel, b),");
  });
});

// القسم على ردوده: لا يضيع فعل ولا نص في أي حال، والبريد لا يظهر إلا في التلميح (كان في شارات الحالة)
describe('«جرّبها كمشارك» على حالات الحساب', () => {
  const lv = [{ level: 'beginner', title: 'تأسيسي', count: 2 }, { level: 'advanced', title: 'احترافي', count: 0 }];
  const ON = { success: true, ready: true, general: false, closed: false, exists: true, stage: 'التدريب', last_used_at: '2026-11-30T10:00:00Z', last_opened_at: '2026-11-30T09:00:00Z', last_opened_by: 'a@x.com', members_approved: 2,
    level_options: { milestone: lv, impact: lv, leadership: lv }, level_default: { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' }, links: [{ id: 'l1', label: 'مدير الدفعة', created_by: 'a@x.com', created_at: '2026-11-30T09:00:00Z', expires_at: '2026-12-07T09:00:00Z' }] };
  const draw = async (reply, superAdmin = true) => {
    net.reply = reply; net.superAdmin = superAdmin;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<UIProvider><CohortDemo c={{ id: 'c1', name: 'سفراء' }} canWrite /></UIProvider>));
    await act(async () => { await Promise.resolve(); });
    const out = { text: host.textContent, buttons: [...host.querySelectorAll('button')].map((b) => b.textContent), folds: [...host.querySelectorAll('.su-more > summary')].map((x) => x.textContent), title: host.querySelector('[data-testid="cohort-demo-opened"]')?.title,
      times: [...host.querySelectorAll('.su-more > p > time')].map((x) => x.dateTime), golds: host.querySelectorAll('.stg-go').length };
    act(() => root.unmount()); host.remove();
    return out;
  };
  it('القائم: جملته وفتح الرحلة، والمستوى والبداية، والروابط بعددها، ولا بريد من فتحه ظاهرًا', async () => {
    const d = await draw(ON);
    expect(d.text).toContain('حساب تجريبي يقف الآن عند التدريب، وآخر استعمال له ');
    expect(d.buttons).toEqual(['افتح الرحلة', 'اضبط المستوى وافتح', 'أعِده إلى البداية', 'أنشئ الرابط', 'ألغِ']);
    expect(d.folds).toEqual(['المستوى والبداية', 'روابط التجربة1']);
    expect(d.text).toContain('آخر فتح من الإدارة');
    expect(d.title).toBe('a@x.com');
    expect(d.text).toContain('ليس عضوًا فيها');
    expect(d.text).toContain('شريط «حساب تجريبي» باسم الدفعة وأدوات التخطي');
    // الجملة تقول «أمس»، والوقت بدقته باق تحتها
    expect(d.times).toEqual(['2026-11-30T10:00:00Z', '2026-11-30T09:00:00Z']);
    expect(d.golds).toBe(0);
  });
  it('إعادة الضبط للمدير العام وحده', async () => {
    expect((await draw(ON, false)).buttons).toEqual(['افتح الرحلة', 'اضبط المستوى وافتح', 'أنشئ الرابط', 'ألغِ']);
  });
  it('غير مفعّل: السبب ولا زر. والمغلقة: لا تُفتح، ويعيدها المدير العام وحده. والتعذر: إعادة القراءة', async () => {
    const off = await draw({ ...ON, ready: false, exists: false });
    expect([off.buttons, off.folds]).toEqual([[], []]);
    expect(off.text).toContain('استعمل الحساب التجريبي العام من «صحة المنصة»');
    expect((await draw({ ...ON, closed: true, links: [] })).buttons).toEqual(['أعِده إلى البداية']);
    expect((await draw({ ...ON, closed: true, links: [] }, false)).folds).toEqual([]);
    const bad = await draw({ success: false, message: 'انقطع الاتصال' });
    expect(bad.text).toContain('انقطع الاتصال');
    expect(bad.buttons).toEqual(['أعد المحاولة']);
  });
  it('العودة إلى النافذة وقد انقطع الاتصال: يبقى المعروض وما كُتب فيه، ولا يحل محله خطأ', async () => {
    net.reply = ON; net.superAdmin = true;
    const host = document.createElement('div'); document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<UIProvider><CohortDemo c={{ id: 'c1', name: 'سفراء' }} canWrite /></UIProvider>));
    const box = host.querySelector('[data-testid="demo-links"]');
    net.reply = { success: false, message: 'انقطع الاتصال' };
    await act(async () => { window.dispatchEvent(new Event('focus')); await Promise.resolve(); });
    expect(host.textContent).not.toContain('انقطع الاتصال');
    expect(host.querySelector('[data-testid="demo-links"]')).toBe(box);
    act(() => root.unmount()); host.remove();
  });
  it('حساب الدفعة المفتوحة هو العام: بلا روابط هنا، ولا مطوية فارغة', async () => {
    const g = await draw({ success: true, ready: true, general: true, closed: false, exists: false, links: [] });
    expect([g.buttons, g.folds]).toEqual([['افتح الرحلة'], []]);
    expect(g.text).toContain('حسابها هو الحساب التجريبي العام');
  });
});
