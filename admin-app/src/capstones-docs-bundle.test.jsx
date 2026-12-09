// @vitest-environment jsdom
// «تنزيل الوثائق (ZIP)» من القائمة (تصور ZIP 2026-12-06، المرحلة 2): النطاق والتأكيد وسطر التدقيق والتشغيل
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let reply = {};
const calls = [];
vi.mock('./leaders.js', async (orig) => ({
  ...(await orig()),
  date: (x) => String(x || ''),
  L: vi.fn((action, body) => { calls.push([action, body]); return Promise.resolve(typeof reply[action] === 'function' ? reply[action](body) : reply[action] ?? { success: true }); }),
}));
const asked = [];
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: (m, o) => { asked.push([m, o]); return Promise.resolve(true); }, prompt: () => Promise.resolve('') }) }));
const ran = [];
const drawn = [];
vi.mock('../../src/lib/brand/doc.js', () => ({ documentHtml: (meta, body) => `<html>${meta.title}|${body}</html>` }));
vi.mock('../../src/lib/brand/unified-export.js', () => ({ documentFor: vi.fn(async (x, row, o) => { drawn.push([row.participant_id, o]); return { meta: { title: row.full_name }, body: `${o.format}:${o.content}:${(o.options.omit || []).join('+')}` }; }), runBundle: vi.fn(async (o) => { ran.push(o); for (const r of o.rows) await o.fetchDoc(r); return { saved: ['A.zip'], failed: [{ participant_id: o.rows[0].participant_id, full_name: o.rows[0].full_name, message: 'تعذّر' }], cancelled: false, files: o.rows.length - 1 }; }) }));
const { default: Capstones } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
const flush = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
const STAGES = { not_started: 0, card: 0, chapters: 0, submitted: 0, returned: 0, accepted: 120, sponsor: 0, approved: 0 };
const page = () => ({
  success: true, total: 120, page: 1, per: 50, counts: { stages: STAGES, flags: {} }, facets: { orgs: [], cohorts: [], reviewers: [] },
  rows: [1, 2, 3].map((n) => ({ participant_id: `p${n}`, full_name: `قائد ${n}`, status: 'accepted', initiative_stage: 'accepted', initiative: `مبادرة ${n}` })),
});

beforeEach(() => { host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host); localStorage.clear(); sessionStorage.clear(); window.location.hash = '#/leaders/capstones?view=accepted'; calls.length = 0; asked.length = 0; });
afterEach(() => { act(() => root.unmount()); host.remove(); reply = {}; });


const bundleRows = (ids) => ids.map((id, i) => ({ participant_id: id, full_name: `قائد ${id}`, organization: 'جهة', status: i === 0 ? 'accepted' : 'approved', doc_status: i === 0 ? 'preview' : 'approved' }));
const btn = () => host.querySelector('[data-testid="docs-bundle"]');
const q = (id) => document.querySelector(`[data-testid="${id}"]`);

beforeEach(() => { reply['admin.docs-template-save'] = (b) => ({ success: true, template: b.template, hash: 'h', approved: { by: 'w@example.sa', at: '2026-12-06' } }); });

describe('حزمة الوثائق', () => {
  it('بلا تحديد: «وثائق كل النتائج (120)»، والعدد بالفلاتر ثم التأكيد بالمستثنى، ثم سطر تدقيق واحد والوثائق', async () => {
    ran.length = 0;
    reply['admin.capstones'] = page;
    reply['admin.docs-bundle'] = (b) => ({ success: true, rows: bundleRows(['p1', 'p2', 'p3']).filter((r) => !b.ids || b.ids.includes(r.participant_id)), total: 3, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(btn().textContent).toBe('وثائق كل النتائج (120)');
    await act(async () => btn().click());
    await flush();
    const dry = calls.filter(([a]) => a === 'admin.docs-bundle');
    expect(dry[0][1]).toMatchObject({ dry: true, filters: { stage: 'accepted' }, template: { format: 'approved', layout: 'org' } });
    expect(dry[0][1].ids).toBeUndefined();
    expect(q('docs-bundle-outside')).toBeNull();
    expect(q('docs-bundle-confirm').textContent).toContain('سيُنزَّل 2 وثيقة، ويُستثنى 1 غير معتمدة');
    // الكاتب يعتمد النموذج قبل التنزيل (المرحلة 5): الزر قابل للتركيز ومعطل بـaria-disabled
    expect(q('docs-bundle-go').disabled).toBe(false);
    expect(q('docs-bundle-go').getAttribute('aria-disabled')).toBe('true');
    await act(async () => q('docs-bundle-approve').click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.docs-template-save')[1].template).toMatchObject({ format: 'approved', layout: 'org', toc: true, omit: [] });
    expect(q('docs-bundle-template').textContent).toContain('اعتمده w@example.sa');
    await act(async () => q('docs-bundle-go').click());
    await flush();
    const real = calls.filter(([a]) => a === 'admin.docs-bundle');
    expect(real).toHaveLength(2);
    expect(real[1][1].dry).toBe(false);
    expect(ran[0].rows.map((r) => r.participant_id)).toEqual(['p2', 'p3']);
    expect(calls.filter(([a]) => a === 'admin.doc-export').map(([, b]) => b.participant_id)).toEqual(['p2', 'p3']);
    expect(q('docs-bundle-failed').textContent).toContain('قائد p2');
    await act(async () => q('docs-bundle-retry').click());
    await flush();
    expect(ran[1].rows.map((r) => r.participant_id)).toEqual(['p2']);
    // الإعادة سطر تدقيق مثله بمعرّفاتها وعلامة retry
    const again = calls.filter(([a]) => a === 'admin.docs-bundle');
    expect(again).toHaveLength(3);
    expect(again[2][1]).toMatchObject({ dry: false, retry: true, ids: ['p2'] });
    // كل وثيقة من الحزمة تُعلَّم bundle فيطابقها الخادم بالنموذج المعتمد
    expect(calls.filter(([a]) => a === 'admin.doc-export').every(([, b]) => b.bundle === true)).toBe(true);
  });

  it('صفان محددان: «وثائق المحدد (2)» والطلب بمعرّفاتهما', async () => {
    reply['admin.capstones'] = page;
    reply['admin.docs-bundle'] = (b) => ({ success: true, rows: bundleRows(b.ids), total: b.ids.length, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const picks = host.querySelectorAll('[data-testid="bulk-pick"]');
    await act(async () => { picks[0].click(); });
    await act(async () => { picks[1].click(); });
    expect(btn().textContent).toBe('وثائق المحدد (2)');
    await act(async () => btn().click());
    await flush();
    expect(calls.find(([a]) => a === 'admin.docs-bundle')[1]).toMatchObject({ ids: ['p1', 'p2'], dry: true });
  });

  it('عند الصفر: بلا «(0)»، والسبب في title وsr-only، ولا يفتح', async () => {
    reply['admin.capstones'] = () => ({ ...page(), total: 0, rows: [] });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    expect(btn().textContent).toBe('وثائق كل النتائج: لا نتائج لتنزيل وثائقها');
    expect(btn().textContent).not.toContain('(0)');
    expect(btn().getAttribute('title')).toBe('لا نتائج لتنزيل وثائقها');
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    await act(async () => btn().click());
    expect(q('docs-bundle-dialog')).toBeNull();
  });

  it('محدد خرج من النتائج: يُقال كم منه لن يُنزَّل', async () => {
    reply['admin.capstones'] = page;
    reply['admin.docs-bundle'] = (b) => ({ success: true, rows: bundleRows([b.ids[0]]), total: 1, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    const picks = host.querySelectorAll('[data-testid="bulk-pick"]');
    await act(async () => { picks[0].click(); });
    await act(async () => { picks[1].click(); });
    await act(async () => btn().click());
    await flush();
    expect(q('docs-bundle-outside').textContent).toBe('1 من المحدد لم تعد في النتائج الحالية فلن تُنزَّل');
  });

  it('الإيقاف: يُقال ما حُفظ وما بقي، و«متابعة ما لم يُنزَّل» بسطر retry', async () => {
    const U = await import('../../src/lib/brand/unified-export.js');
    U.runBundle.mockImplementationOnce(async (o) => ({ saved: ['A_part-1-of-3.zip'], failed: [], cancelled: true, files: 100, pending: o.rows.slice(1), lost: 0 }));
    reply['admin.capstones'] = page;
    reply['admin.docs-template'] = { success: true, template: { format: 'preview' }, hash: 'h', approved: { by: 'w', at: 'x' } };
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2', 'p3']), total: 3, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
    await act(async () => q('docs-bundle-go').click());
    await flush();
    expect(q('docs-bundle-report').textContent).toContain('حُفظ جزء واحد كامل، وبقي 2 وثيقة لم تُنزَّل');
    expect(q('docs-bundle-retry').textContent).toBe('متابعة ما لم يُنزَّل');
    await act(async () => q('docs-bundle-retry').click());
    await flush();
    expect(calls.filter(([a]) => a === 'admin.docs-bundle').at(-1)[1]).toMatchObject({ retry: true, ids: ['p2', 'p3'] });
  });

  it('القارئ لا يرى نسخة المالك ولا Word', async () => {
    reply['admin.capstones'] = page;
    await act(async () => root.render(<Capstones canWrite={false} onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    expect(q('docs-bundle-format').textContent).not.toContain('Word');
    expect(q('docs-bundle-format').textContent).not.toContain('نسخة المالك');
  });
});

const wait = (ms) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
describe('المعاينة الحية (المرحلة 3)', () => {
  it('وثيقة حقيقية من المجموعة نفسها، تُجلب مرة وتُعاد بعد 300ms من التغيير، والتالي ينقل العينة', async () => {
    drawn.length = 0;
    reply['admin.capstones'] = page;
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2', 'p3']), total: 3, truncated: false, cap: 2000 });
    reply['admin.doc-export'] = { success: true, doc: { meta: {} } };
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
    await wait(350);
    await flush();
    expect(q('docs-bundle-sample').textContent).toContain('عينة 1 من 2: قائد p2');
    expect(document.querySelector('.db-frame').getAttribute('srcdoc')).toContain('approved:document');
    const fmt = [...q('docs-bundle-format').querySelectorAll('input')][1];
    await act(async () => fmt.click());
    await wait(350);
    await flush();
    expect(document.querySelector('.db-frame').getAttribute('srcdoc')).toContain('preview:document');
    expect(q('docs-bundle-sample').textContent).toContain('عينة 1 من 3');
    const next = [...q('docs-bundle-preview').querySelectorAll('button')].find((b) => b.textContent === 'التالي');
    await act(async () => next.click());
    await wait(350);
    await flush();
    expect(q('docs-bundle-sample').textContent).toContain('عينة 2 من 3: قائد p2');
    expect(calls.filter(([a]) => a === 'admin.doc-export').map(([, b]) => b.participant_id)).toEqual(['p2', 'p1']);
    // المعاينة لا تكتب سطر تنزيل: preview في كل طلب
    expect(calls.filter(([a]) => a === 'admin.doc-export').every(([, b]) => b.preview === true)).toBe(true);
    // بند عرض (المرحلة 4): إخفاء «الخطة والموارد» يصل الرسم
    const plan = [...q('docs-bundle-view').querySelectorAll('label')].find((l) => l.textContent.includes('الخطة والموارد')).querySelector('input');
    await act(async () => plan.click());
    await wait(350);
    await flush();
    expect(document.querySelector('.db-frame').getAttribute('srcdoc')).toContain(':Plan');
    expect(drawn.at(-1)[1].options).toMatchObject({ omit: ['Plan'], toc: true });
  });
});

describe('النموذج المعتمد (المرحلة 5)', () => {
  const stored = { format: 'preview', content: 'document', annexes: [], layout: 'flat', toc: false, omit: ['Glossary'] };
  it('الإعدادات تبدأ من المعتمد ومن اعتمده ومتى، وأي تغيير بعده يطلب اعتمادًا جديدًا', async () => {
    reply['admin.capstones'] = page;
    reply['admin.docs-template'] = { success: true, template: stored, hash: 'h', approved: { by: 'boss@example.sa', at: '2026-12-01' } };
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2']), total: 2, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
    expect(q('docs-bundle-template').textContent).toBe('النموذج المعتمد: اعتمده boss@example.sa في 2026-12-01');
    expect([...q('docs-bundle-layout').querySelectorAll('input')][0].checked).toBe(true);
    expect(q('docs-bundle-go').disabled).toBe(false);
    expect(q('docs-bundle-stale')).toBeNull();
    await act(async () => [...q('docs-bundle-layout').querySelectorAll('input')][1].click());
    expect(q('docs-bundle-stale').textContent).toContain('اعتمد النموذج من جديد');
    expect(q('docs-bundle-go').getAttribute('aria-disabled')).toBe('true');
  });

  it('القارئ يرى المعتمد ولا يعدّله ولا يعتمد، وينزّل به بلا إرسال نموذج', async () => {
    reply['admin.capstones'] = page;
    reply['admin.docs-template'] = { success: true, template: stored, hash: 'h', approved: { by: 'boss@example.sa', at: '2026-12-01' } };
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2']), total: 2, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite={false} onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
    expect(q('docs-bundle-approve')).toBeNull();
    expect(document.querySelector('.db-edit').disabled).toBe(true);
    expect(q('docs-bundle-template').textContent).toContain('يعتمده المدير ذو الكتابة');
    expect(calls.find(([a]) => a === 'admin.docs-bundle')[1].template).toBeUndefined();
  });

  it('القارئ ونموذج معتمد بصيغة لا يملكها: لا تُستبدل الصيغة ولا معاينة ولا تنزيل، والسبب ظاهر', async () => {
    reply['admin.capstones'] = page;
    reply['admin.docs-template'] = { success: true, template: { ...stored, format: 'word' }, hash: 'h', approved: { by: 'boss@example.sa', at: '2026-12-01' } };
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2']), total: 2, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite={false} onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
    await wait(350);
    await flush();
    expect(q('docs-bundle-format-blocked').textContent).toContain('بصيغة لا تتيحها صلاحيتك');
    expect(q('docs-bundle-go').disabled).toBe(true);
    expect(q('docs-bundle-sample').textContent).toBe('لا عينة بعد');
    expect(calls.some(([a]) => a === 'admin.doc-export')).toBe(false);
  });
});

describe('تغذية زر التنزيل (الخيار ب)', () => {
  const stored = { format: 'preview', content: 'document', annexes: [], layout: 'flat', toc: false, omit: ['Glossary'] };
  const open = async (tplReply) => {
    reply['admin.capstones'] = page;
    if (tplReply) reply['admin.docs-template'] = tplReply;
    reply['admin.docs-bundle'] ??= () => ({ success: true, rows: bundleRows(['p1', 'p2', 'p3']), total: 3, truncated: false, cap: 2000 });
    await act(async () => root.render(<Capstones canWrite onOpen={() => {}} onPerson={() => {}} />));
    await flush();
    await act(async () => btn().click());
    await flush();
  };
  const realCalls = () => calls.filter(([a, b]) => a === 'admin.docs-bundle' && b.dry === false);

  it('لم يُعتمد نموذج: النقر يشرح السبب ويربطه وينقل التركيز إلى «اعتماد النموذج» ولا يبدأ التنزيل', async () => {
    await open();
    const go = q('docs-bundle-go');
    expect(go.getAttribute('aria-disabled')).toBe('true');
    expect(go.disabled).toBe(false);
    expect(q('docs-bundle-why')).toBeNull();
    await act(async () => go.click());
    await flush();
    expect(q('docs-bundle-why').textContent).toBe('اعتمد النموذج أولًا قبل التنزيل');
    expect(go.getAttribute('aria-describedby')).toBe('docs-bundle-why');
    expect(document.activeElement).toBe(q('docs-bundle-approve'));
    expect(realCalls()).toHaveLength(0);
    // بعد الاعتماد يزول السبب ويعمل الزر
    await act(async () => q('docs-bundle-approve').click());
    await flush();
    expect(q('docs-bundle-why')).toBeNull();
    expect(q('docs-bundle-go').getAttribute('aria-disabled')).toBeNull();
  });

  it('تغيّرت الإعدادات بعد الاعتماد: السبب «غيّرت الإعدادات بعد الاعتماد»', async () => {
    await open({ success: true, template: stored, hash: 'h', approved: { by: 'b', at: 'x' } });
    await act(async () => [...q('docs-bundle-layout').querySelectorAll('input')][1].click());
    await act(async () => q('docs-bundle-go').click());
    expect(q('docs-bundle-why').textContent).toBe('اعتمد النموذج أولًا؛ غيّرت الإعدادات بعد الاعتماد');
    expect(realCalls()).toHaveLength(0);
  });

  it('مانع آخر (ملاحق بلا اختيار): تعطيل أصلي لا aria-disabled', async () => {
    await open({ success: true, template: stored, hash: 'h', approved: { by: 'b', at: 'x' } });
    const annexes = [...q('docs-bundle-content').querySelectorAll('input')].find((i) => i.closest('label').textContent.includes('الملاحق')) || [...q('docs-bundle-content').querySelectorAll('input')].at(-1);
    await act(async () => annexes.click());
    await flush();
    expect(q('docs-bundle-go').disabled).toBe(true);
  });

  it('تغذية فورية: «يُجهَّز التنزيل…» بتقدم غير محدد قبل رد الخادم، والإيقاف يعيد إلى الإعدادات ويتجاهل الرد', async () => {
    let resolve;
    reply['admin.docs-bundle'] = (b) => (b.dry ? { success: true, rows: bundleRows(['p1', 'p2', 'p3']), total: 3, truncated: false, cap: 2000 } : new Promise((r) => { resolve = r; }));
    ran.length = 0;
    await open({ success: true, template: stored, hash: 'h', approved: { by: 'b', at: 'x' } });
    await act(async () => { q('docs-bundle-go').click(); });
    expect(q('docs-bundle-prep').textContent).toBe('يُجهَّز التنزيل…');
    const bar = q('docs-bundle-progress').querySelector('progress');
    expect(bar.hasAttribute('value')).toBe(false);
    await act(async () => q('docs-bundle-stop').click());
    expect(q('docs-bundle-progress')).toBeNull();
    expect(q('docs-bundle-go')).not.toBeNull();
    await act(async () => { resolve({ success: true, rows: bundleRows(['p1', 'p2', 'p3']) }); });
    await flush();
    expect(ran).toHaveLength(0);
    expect(q('docs-bundle-report')).toBeNull();
  });

  it('409 template_changed: رسالة الخادم ظاهرة ويعود الحوار غير مشغول', async () => {
    reply['admin.docs-bundle'] = (b) => (b.dry ? { success: true, rows: bundleRows(['p1', 'p2']), total: 2, truncated: false, cap: 2000 } : { success: false, code: 'template_changed', message: 'تغيّر النموذج المعتمد، فاعتمد النموذج من جديد' });
    await open({ success: true, template: stored, hash: 'h', approved: { by: 'b', at: 'x' } });
    await act(async () => q('docs-bundle-go').click());
    await flush();
    expect(q('docs-bundle-dialog').textContent).toContain('تغيّر النموذج المعتمد، فاعتمد النموذج من جديد');
    expect(q('docs-bundle-progress')).toBeNull();
  });

  it('خطأ أثناء التشغيل (runBundle يرمي): رسالة ظاهرة، وEscape يغلق الحوار', async () => {
    const U = await import('../../src/lib/brand/unified-export.js');
    U.runBundle.mockImplementationOnce(async () => { throw new Error('فشل الحفظ'); });
    reply['admin.docs-bundle'] = () => ({ success: true, rows: bundleRows(['p1', 'p2']), total: 2, truncated: false, cap: 2000 });
    await open({ success: true, template: stored, hash: 'h', approved: { by: 'b', at: 'x' } });
    await act(async () => q('docs-bundle-go').click());
    await flush();
    expect(q('docs-bundle-dialog').textContent).toContain('تعذّر التنزيل: فشل الحفظ');
    expect(q('docs-bundle-progress')).toBeNull();
    await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await flush();
    expect(q('docs-bundle-dialog')).toBeNull();
  });
});
