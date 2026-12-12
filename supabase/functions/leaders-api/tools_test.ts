// صفحات الأدوات على الخادم (تصور استقبال الأدوات v2، T2): العلم مطفأ يرفض tools.get، والطريق من الكتاب محجوب افتراضيًا،
// ولا تُخدم أداة غير منشورة ولا مصطنعة، وإظهار العلم يُرفض ما دامت الأدوات المنشورة صفرًا
import { installFake } from './_fake_db.ts';
import './_test_env.ts';
import { assertEquals } from 'jsr:@std/assert@1.0.19';
const { Fail } = await import('./core.ts');
const TL = await import('./tools.ts');
const { featureGate, featureFlags } = await import('./features.js');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const P = { id: 'p-1', full_name: 'مشارك', email: 'p@x.test', work_scope: 'project' };
const page = (o: Row = {}): Row => ({ tool_id: 'M-T-charter', version: 1, meta: { title: 'أ', dimension: 'milestone', min_level: 'beginner' }, body: '## أ {#what}\nنص', published: false, ...o });
async function codeOf(fn: () => Promise<unknown>) {
  try { await fn(); return null; } catch (e) { return e instanceof Fail ? (e as any).code : String(e); }
}

Deno.test('العلم مطفأ افتراضيًا ويرفض tools.get برمزه', () => {
  const off = featureFlags({});
  assertEquals(off.tools, false);
  assertEquals(featureGate('tools.get', off)?.fail?.code, 'tools_off');
  assertEquals(featureGate('tools.get', { ...off, tools: true }), null);
});

Deno.test('طلب غير صالح يُرفض قبل أي قراءة', async () => {
  const f = installFake({ participants: [P] });
  try {
    assertEquals(await codeOf(() => TL.toolsGet(P, { tool_id: 'x', via: 'field' })), 'invalid');
    assertEquals(await codeOf(() => TL.toolsGet(P, { tool_id: 'M-T-charter', via: 'menu' })), 'invalid');
  } finally { f.restore(); }
});

Deno.test('الطريق من الكتاب محجوب افتراضيًا، ومن الحقل يمر إلى بوابة النشر', async () => {
  resetSettingsCache();
  const f = installFake({ participants: [P], tool_pages: [page(), page({ tool_id: 'M-T-cost', meta: { fixture: true }, published: true })] });
  try {
    assertEquals(await codeOf(() => TL.toolsGet(P, { tool_id: 'M-T-charter', via: 'book' })), 'tools_hidden');
    assertEquals(await codeOf(() => TL.toolsGet(P, { tool_id: 'M-T-charter', via: 'field' })), 'not_published');
    assertEquals(await codeOf(() => TL.toolsGet(P, { tool_id: 'M-T-cost', via: 'field' })), 'not_published');
  } finally { f.restore(); }
});

Deno.test('إظهار العلم يُرفض بلا أداة منشورة، ويمر بأداة منشورة', async () => {
  const f = installFake({ tool_pages: [page()] });
  try {
    assertEquals(await codeOf(() => TL.requireToolsPublished()), 'tools_none_published');
    f.tables.tool_pages.push(page({ version: 2, published: true }));
    assertEquals(await codeOf(() => TL.requireToolsPublished()), null);
  } finally { f.restore(); }
});

Deno.test('ملحق الأدوات في الكتاب: فارغ والعلم مطفأ، وفارغ بلا par_tools_book، ولا متن في الفهرس', async () => {
  resetSettingsCache();
  const pub = page({ version: 1, published: true, body: '## أ {#what}\nسر' });
  const lv = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
  let f = installFake({ participants: [P], tool_pages: [pub], app_settings: [] });
  try { assertEquals(await TL.bookTools(P, lv, true), []); } finally { f.restore(); }
  resetSettingsCache();
  f = installFake({ participants: [P], tool_pages: [pub], app_settings: [{ key: 'features', value: { tools: true } }] });
  try { assertEquals(await TL.bookTools(P, lv, true), []); } finally { f.restore(); }
  resetSettingsCache();
  f = installFake({ participants: [P], tool_pages: [pub], app_settings: [{ key: 'features', value: { tools: true } }, { key: 'visibility', value: { par_tools_book: true } }] });
  try {
    assertEquals(await TL.bookTools(P, lv, false), [{ id: 'M-T-charter', title: 'أ', chapters: [] }]);
    const full = await TL.bookTools(P, lv, true) as Row[];
    assertEquals([full.length, full[0].id, /سر/.test(full[0].md)], [1, 'M-T-charter', true]);
  } finally { f.restore(); resetSettingsCache(); }
});
