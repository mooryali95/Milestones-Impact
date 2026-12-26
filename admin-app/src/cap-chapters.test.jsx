// @vitest-environment jsdom
// قسم «الفصول» وذهبي رأس المبادرة (التصميم المعتمد 2026-12-26): جملة العدد، والشريط، وترتيب ما يحتاج المدير، وفعل ذهبي واحد
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DecisionForm from '../../shared/ui/DecisionForm.jsx';
import DecisionStage from './DecisionStage.jsx';
import { byNeed, chapterCounts, chapterNeed, chaptersLineAr, noteOf, stripKeyAr } from './cap-chapters.js';

const calls = [];
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn(async (a, b) => { calls.push([a, b]); return { success: true }; }) }));
vi.mock('./ui.jsx', async (orig) => ({ ...(await orig()), useUI: () => ({ toast: () => {}, confirm: async () => true, prompt: async () => '' }) }));
const { ExpertSpine, nightPaper, WsCtx } = await import('./screens/Capstones.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.CSS ||= { escape: String };   // ليست في jsdom
const T1 = '2026-12-01T10:00:00Z', T2 = '2026-12-05T10:00:00Z';
const ch = (key, o = {}) => ({ id: `m-${key}`, sub_id: `s-${key}`, key, title: `فصل ${key}`, complete: true, missing: 0, status: 'submitted', updated_at: T1, chapter_note: true, ...o });
const READ = ch('read', { reviewed_at: T2 });
const NOTE = ch('note', { reviewed_at: T2, note: 'وضّح المالك', note_by: { kind: 'admin', mine: true, at: T2 } });
const CHANGED = ch('changed', { reviewed_at: T1, updated_at: T2, note: 'قديمة', note_by: { kind: 'admin', mine: true, at: T1 } });
const FRESH = ch('fresh');
const GAP = ch('gap', { status: 'draft', complete: false, missing: 1, missing_fields: ['مصدر البيانات'] });
const OPT = ch('opt', { status: null, sub_id: null, optional: true, complete: false, missing: 2 });
const ALL = [READ, FRESH, CHANGED, OPT, GAP, NOTE];

describe('حال الفصل وأعداده', () => {
  it('القطعة والرتبة: الملاحظة ثم الناقص ثم المتغيّر ثم غير المقروء ثم المقروء، والاختياري الذي لم يصل خارج العدد', () => {
    expect(ALL.map((x) => chapterNeed(x).kind)).toEqual(['read', 'unread', 'changed', 'off', 'gap', 'note']);
    expect(ALL.map((x) => chapterNeed(x).seg)).toEqual(['read', 'unread', 'unread', null, 'gap', 'note']);
    expect(byNeed(ALL, chapterNeed).map((x) => x.key)).toEqual(['note', 'gap', 'changed', 'fresh', 'read', 'opt']);
    expect(chapterNeed(READ, true)).toMatchObject({ kind: 'check', seg: 'read', rank: 2 });
  });
  it('رد المشارك ينتظر أولًا، والسلسلة المنتهية لا تبقي الفصل ذهبيًا', () => {
    const t = (o) => ({ ...READ, threads_ready: true, note: 'نص', thread: [{ id: 'n1', status: 'open', at: T2, by: { mine: true }, body: 'نص', replies: [], ...o }] });
    expect(chapterNeed(t({ awaiting: true })).kind).toBe('reply');
    expect(chapterNeed(t({})).seg).toBe('note');
    expect(chapterNeed(t({ status: 'resolved' })).kind).toBe('read');
    expect(noteOf(t({ status: 'resolved' }))).toBeNull();
  });
  it('الأعداد من الفصول نفسها، ومفتاح الشريط لا يذكر الصفر', () => {
    const c = chapterCounts(ALL);
    expect(c).toEqual({ total: 5, sent: 4, read: 2, mine: true, key: { read: 1, note: 1, unread: 2, gap: 1 } });
    expect(stripKeyAr(c).map(([, t, n]) => `${t} ${n}`)).toEqual(['قرأته 1', 'فيه ملاحظتك 1', 'لم تقرأه 2', 'ناقص 1']);
    expect(stripKeyAr(chapterCounts([READ])).map(([k]) => k)).toEqual(['read']);
  });
  it('الفصل المُرسل الناقص في خانة واحدة: أعداد المفتاح مجموعها عدد الفصول، والجملة تعد ما وصل وما قُرئ', () => {
    const part = { complete: false, missing: 1 };
    const c = chapterCounts([ch('a', part), ch('b', { ...part, reviewed_at: T2 }), ch('c'), ch('d', { ...part, reviewed_at: T2, note: 'ن', note_by: { mine: true, at: T2 } })]);
    expect(c).toMatchObject({ total: 4, sent: 4, read: 2, key: { read: 0, note: 1, unread: 1, gap: 2 } });
    expect(Object.values(c.key).reduce((n, v) => n + v, 0)).toBe(c.total);
    expect(chaptersLineAr(c)).toBe('4 من 4 فصول وصلت، قرأت منها اثنين');
  });
  it('الجملة بالعدد والمعدود', () => {
    const l = (total, sent, read) => chaptersLineAr({ total, sent, read });
    expect(l(18, 17, 6)).toBe('17 من 18 فصلًا وصلت، قرأت منها 6');
    expect(l(9, 5, 1)).toBe('5 من 9 فصول وصلت، قرأت منها واحدًا');
    expect(l(9, 5, 2)).toBe('5 من 9 فصول وصلت، قرأت منها اثنين');
    expect(l(9, 9, 9)).toBe('9 من 9 فصول وصلت، وقرأتها كلها');
    expect(l(9, 4, 0)).toBe('4 من 9 فصول وصلت، ولم تقرأ منها شيئًا بعد');
    expect(l(9, 1, 0)).toBe('وصل فصل واحد من 9، ولم تقرأه بعد');
    expect(l(9, 2, 1)).toBe('وصل فصلان من 9، قرأت أحدهما');
    expect(l(2, 2, 2)).toBe('وصل الفصلان، وقرأتهما');
    expect(l(9, 0, 0)).toBe('لم يصل بعد أي فصل من 9 فصول');
    expect(l(0, 0, 0)).toBe('لا فصول في هذه الوثيقة بعد');
  });
});

let root, host, side;
const q = (t, el = document) => el.querySelector(`[data-testid="${t}"]`);
const all = (t, el = document) => [...el.querySelectorAll(`[data-testid="${t}"]`)];
const click = (el) => act(async () => { el.click(); });
const show = (el) => act(async () => root.render(el));
beforeEach(() => { calls.length = 0; sessionStorage.clear(); host = document.createElement('div'); side = document.createElement('div'); document.body.append(host, side); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); side.remove(); vi.restoreAllMocks(); });
const spine = (o = {}, ws = null) => show(<WsCtx.Provider value={ws}><ExpertSpine doc={{ sections: [] }} sections={ALL} checks={[]} canWrite onSaved={async () => {}} participantId="p1" {...o} /></WsCtx.Provider>);
const row = (k) => host.querySelector(`.cps-secs li[data-chapter="${k}"]`);
const keys = () => [...host.querySelectorAll('.cps-secs li')].map((l) => l.dataset.chapter);

describe('قسم الفصول', () => {
  it('الجملة والأعداد مرة واحدة، والشريط بترتيب الوثيقة ومخفي عن قارئ الشاشة، والترتيب يُبدَّل', async () => {
    await spine();
    expect(q('read-counter').textContent).toBe('4 من 5 فصول وصلت، قرأت منها اثنين');
    expect(all('read-counter')).toHaveLength(1);
    const strip = host.querySelector('.chl-strip');
    expect(strip.getAttribute('aria-hidden')).toBe('true');
    expect([...strip.children].map((i) => i.className)).toEqual(['is-read', 'is-unread', 'is-unread', 'is-gap', 'is-note']);
    expect(keys()).toEqual(['note', 'gap', 'changed', 'fresh', 'read', 'opt']);
    await click(q('chapters-order'));
    expect(keys()).toEqual(['read', 'fresh', 'changed', 'opt', 'gap', 'note']);
  });
  it('سطر واحد لكل حال، والناقص رابط إلى موضعه', async () => {
    await spine();
    expect(q('chapter-note', row('note')).textContent).toMatch(/^ملاحظتك، .+: وضّح المالك$/);
    expect(q('chapter-state', row('gap')).textContent).toBe('مسودة لم تُرسل، ينقصه مصدر البيانات');
    expect(q('chapter-gap-jump', row('gap')).dataset.field).toBe('مصدر البيانات');
    expect(q('chapter-state', row('changed')).textContent).toBe('تغيّر بعد ملاحظتك');
    expect(q('chapter-state', row('fresh')).textContent).toBe('لم تقرأه بعد');
    expect(host.textContent).not.toContain('·');
  });
  it('النقص والفحص لا يخفيان أن الفصل جديد أو تغيّر', async () => {
    const part = { complete: false, missing: 1, missing_fields: ['المالك'] };
    await spine({ sections: [ch('new', part), ch('mod', { ...part, reviewed_at: T1, updated_at: T2 }), ch('old', { ...part, reviewed_at: T2 }), ch('raid'), ch('raid2', { reviewed_at: T2 })],
      checks: [{ key: 'risk-owner', ok: false, title: 'مخاطرة بلا مالك' }] });
    expect(q('chapter-state', row('new')).textContent).toBe('لم تقرأه بعد، ينقصه المالك');
    expect(q('chapter-state', row('mod')).textContent).toBe('تغيّر منذ قراءتك، ينقصه المالك');
    expect(q('chapter-state', row('old')).textContent).toBe('ينقصه المالك');
    expect([row('raid').dataset.need, q('chapter-state', row('raid'))?.textContent, q('chapter-checks-text', row('raid')) != null]).toEqual(['check', 'لم تقرأه بعد', true]);
  });
  it('«عدّل الملاحظة» يفتح مربعها بنصها تحت السطر، ولا فعل كتابة لعرض فقط', async () => {
    await spine();
    await click(q('note-edit', row('note')));
    expect(row('note').querySelector('textarea').value).toBe('وضّح المالك');
    await spine({ canWrite: false, sections: ALL.map((x) => ({ ...x })) });
    expect(q('note-edit')).toBeNull();
    expect(all('chapter-read')).toHaveLength(ALL.length);
  });
  it('العمود الرملي يعرض أول فصل يُقرأ بهدوء: بلا تركيز ولا مفاتيح، و«علّمه مقروءًا» منه، و«اقرأ» يفتح القارئ', async () => {
    const ws = { host: side, urlSync: false };
    await spine({}, ws);
    const p = q('chapter-preview', side);
    expect(p.dataset.reading).toBe('changed');
    expect(p.hasAttribute('data-qbusy')).toBe(false);
    expect(side.contains(document.activeElement)).toBe(false);
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', code: 'KeyJ', bubbles: true })); });
    expect(q('chapter-reader')).toBeNull();
    await click(q('mark-read', p));
    expect(calls.find(([a]) => a === 'admin.review-submission')[1]).toMatchObject({ id: 's-changed', mark_read: true });
    await click(q('chapter-read', row('note')));
    expect(q('chapter-preview')).toBeNull();
    expect(q('chapter-reader', side).dataset.reading).toBe('note');
    await click(q('reader-close'));
    expect(side.textContent).toBe('');
  });
  it('لا عرض مقترح في غير قسم «الفصول»', async () => {
    await spine({ active: false }, { host: side, urlSync: false });
    expect(q('chapter-preview')).toBeNull();
  });
});

describe('ورقة القارئ في الهاتف الداكن', () => {
  it('ألوانها من رموز الصفحة وحدها، والرسوم معكوسة لا مستبدلة', () => {
    const css = nightPaper((t) => `<${t}>`);
    expect(css).toContain('--n-ink:<--ui-text-graphite>');
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b|background/i);
    expect(css).toContain('svg,.cp-heat');
  });
});

describe('الذهبي واحد', () => {
  it('القرار يعلن جاهزيته حين يكتمل التقييم، وزره ذهبي حينها وحدها، ويسحب الإعلان عند الطي', async () => {
    const onReady = vi.fn();
    const rubric = ['أ', 'ب'].map((t, i) => ({ key: `k${i}`, title: t, anchors: ['1', '2', '3', '4'] }));
    await show(<DecisionForm role="admin" view={(x) => <DecisionStage {...x} onReady={onReady} />} pid="p1" rubric={rubric} submit={async () => ({ success: true })} confirm={async () => true} onDone={() => {}} />);
    expect(onReady).toHaveBeenLastCalledWith({ label: null, send: false });
    expect(q('decision-send').className).toBe('stg-do');
    for (const g of all('rubric-levels')) await click(g.querySelectorAll('[role="radio"]')[2]);
    expect(onReady).toHaveBeenLastCalledWith({ label: q('decision-send').textContent, send: true });
    expect(q('decision-send').className).toBe('stg-go');
    await show(null);
    expect(onReady).toHaveBeenLastCalledWith(null);
  });
});
