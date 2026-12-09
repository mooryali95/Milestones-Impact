// @vitest-environment jsdom
// تغذية زر تنزيل الوثائق (ZIP): سبب التعطيل والتجهيز والإيقاف والأخطاء، منفصل عن ملف المسار لتقليل التعارض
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
