// التحديث الجزئي لصفحة المبادرة (المرحلة د): الدمج في الجزء المتأثر وحده، والاسترجاع عند الفشل، والعودة للجلب الكامل عند الشك
import { describe, expect, it, vi } from 'vitest';
import { mergeQr, mergeSlice, partialAction, patchListRow, patchSection } from './cap-patch.js';
import { createQueryCache } from './query-cache.js';

const D = () => ({ success: true, participant_id: 'p1', readiness: 40, checks: [{ key: 'a', ok: false }], decision_state: { stage: 'submitted', waiting: 'advisor' },
  qr_state: { qr: false, choice: 'follow' }, capstone: { status: 'approved', doc_options: {} },
  sections: [{ key: 'raid', sub_id: 's1', reviewed_at: null, note: null }, { key: 'ms', sub_id: 's2', reviewed_at: null }, { key: 'x', sub_id: null }] });

describe('mergeSlice', () => {
  it('يستبدل الفصل المطابق وحده ويحدّث القرار والفحوص والجاهزية، والباقي بالمرجع نفسه', () => {
    const d = D();
    const sec = { key: 'raid', sub_id: 's1', reviewed_at: '2026-12-16T00:00:00Z', note: 'ن' };
    const n = mergeSlice(d, { participant_id: 'p1', section: sec, decision_state: { stage: 'submitted', waiting: 'participant' }, checks: [], readiness: 55 });
    expect(n.sections[0]).toBe(sec);
    expect(n.sections[1]).toBe(d.sections[1]);
    expect(n.decision_state.waiting).toBe('participant');
    expect(n.checks).toEqual([]);
    expect(n.readiness).toBe(55);
    expect(n.qr_state).toBe(d.qr_state);
    expect(d.sections[0].reviewed_at).toBeNull();
  });
  it('null عند الشك: لا شريحة، أو فصل غير موجود، أو مبادرة أخرى، أو صفحة خطأ', () => {
    expect(mergeSlice(D(), null)).toBeNull();
    expect(mergeSlice(D(), { section: { sub_id: 'zz' } })).toBeNull();
    expect(mergeSlice(D(), { participant_id: 'p2', section: { sub_id: 's1' } })).toBeNull();
    expect(mergeSlice({ success: false }, { section: { sub_id: 's1' } })).toBeNull();
  });
  it('لا يمس ما لم يرسله الخادم', () => {
    const d = D();
    const n = mergeSlice(d, { section: { key: 'raid', sub_id: 's1' } });
    expect(n.decision_state).toBe(d.decision_state);
    expect(n.checks).toBe(d.checks);
    expect(n.readiness).toBe(40);
  });
});

describe('patchSection وmergeQr وpatchListRow', () => {
  it('patchSection يعدّل حقول الفصل وحده', () => {
    const n = patchSection(D(), 's2', { reviewed_at: 'T' });
    expect(n.sections[1]).toMatchObject({ key: 'ms', reviewed_at: 'T' });
    expect(patchSection(D(), 'nope', {})).toBeNull();
  });
  it('mergeQr يدمج qr_state وdoc_options، وبلا qr_state (خادم أقدم) null', () => {
    const n = mergeQr(D(), { success: true, qr_state: { qr: true, choice: 'show' }, doc_options: { admin: { qr: true } } });
    expect(n.qr_state).toEqual({ qr: true, choice: 'show' });
    expect(n.capstone).toEqual({ status: 'approved', doc_options: { admin: { qr: true } } });
    expect(mergeQr(D(), { success: true, choice: 'show' })).toBeNull();
  });
  it('patchListRow يدمج في صف المبادرة وحده، وبلا مطابقة يعيد الرد نفسه', () => {
    const l = { success: true, rows: [{ participant_id: 'p1', status: 'submitted' }, { participant_id: 'p2', status: 'draft' }] };
    const n = patchListRow(l, 'p1', { status: 'returned' });
    expect(n.rows[0].status).toBe('returned');
    expect(n.rows[1]).toBe(l.rows[1]);
    expect(patchListRow(l, 'p9', { status: 'x' })).toBe(l);
  });
});

describe('partialAction', () => {
  const box = () => { let v = D(); const seen = []; return { get: () => v, apply: (n) => { v = n; seen.push(n); }, seen }; };
  it('متفائل ثم شريحة الخادم: لا جلب كامل', async () => {
    const b = box(); const fallback = vi.fn();
    const o = await partialAction({ ...b, optimistic: (d) => patchSection(d, 's1', { reviewed_at: 'now' }),
      request: async () => { expect(b.get().sections[0].reviewed_at).toBe('now'); return { success: true, slice: { section: { key: 'raid', sub_id: 's1', reviewed_at: 'server' } } }; },
      reconcile: (d, r) => mergeSlice(d, r.slice), fallback });
    expect(o).toMatchObject({ ok: true, partial: true });
    expect(b.get().sections[0].reviewed_at).toBe('server');
    expect(fallback).not.toHaveBeenCalled();
  });
  it('فشل الخادم يسترجع النسخة السابقة كما هي', async () => {
    const b = box(); const before = b.get();
    const o = await partialAction({ ...b, optimistic: (d) => patchSection(d, 's1', { reviewed_at: 'now' }), request: async () => ({ success: false, message: 'تعذّر' }), reconcile: () => null, fallback: vi.fn() });
    expect(o.ok).toBe(false);
    expect(b.get()).toBe(before);
  });
  it('انقطاع الشبكة (رمي) يسترجع ويعيد الخطأ', async () => {
    const b = box(); const before = b.get();
    await expect(partialAction({ ...b, optimistic: (d) => patchSection(d, 's1', { reviewed_at: 'now' }), request: async () => { throw new Error('net'); }, reconcile: () => null, fallback: vi.fn() })).rejects.toThrow('net');
    expect(b.get()).toBe(before);
  });
  it('رد ناجح بلا شريحة (خادم أقدم): إعادة الجلب الكاملة كما كانت', async () => {
    const b = box(); const fallback = vi.fn();
    const o = await partialAction({ ...b, request: async () => ({ success: true }), reconcile: (d, r) => mergeSlice(d, r.slice), fallback });
    expect(o).toMatchObject({ ok: true, partial: false });
    expect(fallback).toHaveBeenCalledOnce();
  });
});

describe('markStale', () => {
  it('يبقي المحفوظ ظاهرًا قديمًا، ولا يحفظ رد طلب بدأ قبله', async () => {
    const c = createQueryCache({ ttl: 1000 });
    c.set('a', { success: true, v: 1 });
    let release;
    const p = c.fetch('a', () => new Promise((r) => { release = r; }), { force: true });
    c.markStale('');
    expect(c.peek('a')).toEqual({ success: true, v: 1 });
    expect(c.isFresh('a')).toBe(false);
    await Promise.resolve(); await Promise.resolve();
    release({ success: true, v: 0 });
    await p;
    expect(c.peek('a').v).toBe(1);
    await c.fetch('a', async () => ({ success: true, v: 2 }));
    expect(c.peek('a').v).toBe(2);
  });
});
