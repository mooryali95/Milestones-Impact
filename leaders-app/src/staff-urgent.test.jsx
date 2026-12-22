// @vitest-environment jsdom
// بوابات الخبير والجهة، المرحلة العاجلة (2026-12-21): غلاف الطلب، والقرار المعلّق قبل الخروج، والوثيقة العمياء، والمطابقة العددية،
// وموضع التركيز بعد إجراء يستبدل زره
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { call, coordCall, coordSession, session, xpCall, xpSession } from './api.js';
import { askSignOut } from './SignOutDialog.jsx';
import { createUndoSend, flushPending } from '../../shared/ui/undo-send.js';
import { blindDoc } from './screens/CapstoneReview.jsx';
import { blindReviewDoc } from '../../supabase/functions/leaders-api/blind-doc.js';
import { cleanCommitment } from '../../supabase/functions/leaders-api/commitments.js';
import { LEADERS_READS, NO_REPLAY } from '../../supabase/functions/_shared/action-kinds.js';
import { COORD_COHORTS_AR, ORG_LATE_AR, ORG_REMIND_AR } from '../../supabase/functions/leaders-api/labels.js';
import { useKeepFocus } from './keep-focus.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const net = (json = { success: true }) => { const f = vi.fn(async () => ({ status: 200, json: async () => json })); vi.stubGlobal('fetch', f); return f; };
const bodies = (f) => f.mock.calls.map((c) => JSON.parse(c[1].body)).filter((b) => b.action !== 'client.event');
afterEach(() => { vi.unstubAllGlobals(); for (const s of [session, xpSession, coordSession]) s.clear(); });

describe('الغلاف: اسم الفعل والجلسة لا يكتب فوقهما جسم الطلب', () => {
  it('في عملاء المشارك والخبير والجهة، وبقية الحقول كما هي', async () => {
    for (const [fn, store, name] of [[call, session, 'me'], [xpCall, xpSession, 'xp.overview-act'], [coordCall, coordSession, 'coord.nudge']]) {
      const f = net();
      store.set('tok-mine');
      await fn(name, { id: 'x1', action: 'approve', token: 'غيره' });
      const { idem, ...sent } = bodies(f)[0];
      expect(sent).toEqual({ id: 'x1', action: name, token: 'tok-mine' });
      if (idem) expect(idem).toMatch(/^[A-Za-z0-9_-]{16,64}$/);
    }
  });
  it('لا شاشة ترسل حقل action في جسم طلبها: القرار decision، ونص الالتزام commitment', () => {
    const files = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : /\.(js|jsx)$/.test(n) && !n.includes('.test.') ? [p] : []; });
    const hits = files(join(root, 'leaders-app/src')).flatMap((p) => [...readFileSync(p, 'utf8').matchAll(/\b(?:call|xpCall|coordCall)\(\s*'[^']+',\s*\{([^{}]*)\}/g)]
      .filter((m) => /(^|,)\s*(action|token)\s*(,|:|$)/.test(m[1])).map((m) => `${p}: ${m[0]}`));
    expect(hits).toEqual([]);
    expect(read('leaders-app/src/screens/SupervisorOverview.jsx')).toContain("xpCall('xp.overview-act', { kind: x.kind, id: x.id, decision: action,");
  });
  it('الالتزام يُقرأ من commitment، واسم الفعل ليس نصًا له', () => {
    const now = Date.parse('2026-12-20T00:00:00Z');
    const b = { action: 'commitment.save', commitment: 'سأبدأ اجتماع الفريق بسؤال عن الأثر', due_on: '2026-12-25' };
    expect(cleanCommitment(b, now)).toEqual({ action: b.commitment, due_on: '2026-12-25' });
    expect(cleanCommitment({ ...b, commitment: undefined }, now).error).toBeTruthy();
  });
  it('نظرة المشرف وخيارات إسنادها قراءتان عند العميل كالخادم', () => {
    expect(LEADERS_READS.has('xp.overview')).toBe(true);
    expect(LEADERS_READS.has('xp.overview-reassign-options')).toBe(true);
    expect(LEADERS_READS.has('xp.overview-act')).toBe(false);
    // قراءة البند تُسجَّل في كل مرة فليست قراءة تُعاد، ومحتواها لا يُحفظ في سجل الإعادة
    expect(LEADERS_READS.has('xp.overview-item')).toBe(false);
    expect(NO_REPLAY.has('xp.overview-item')).toBe(true);
    expect(LEADERS_READS.has('xp.overview-remind')).toBe(false);
  });
});

describe('الخروج والقرار ما زال في نافذة التراجع', () => {
  const pending = () => { const p = createUndoSend({ send: () => xpCall('xp.review', { id: 'g1', status: 'reviewed' }) }); p.start(); return p; };
  it('يُرسل بالجلسة النافذة قبل إنهائها ومرة واحدة', async () => {
    const f = net();
    xpSession.set('tok-x');
    const p = pending();
    expect(await askSignOut('expert')).toBe(true);
    expect(bodies(f).map((b) => [b.action, b.token])).toEqual([['xp.review', 'tok-x'], ['xp.logout', 'tok-x']]);
    expect(xpSession.get()).toBeNull();
    p.flush({ keepalive: true });
    expect(bodies(f).filter((b) => b.action === 'xp.review')).toHaveLength(1);
  });
  it('رُفض القرار: لا خروج ليرى صاحبه السبب، والضغطة التالية تُخرج بلا إعادة إرسال', async () => {
    const f = net({ success: false, message: 'تغيّرت', code: 'stale' });
    xpSession.set('tok-x');
    pending();
    expect(await askSignOut('expert')).toBe(false);
    expect(xpSession.get()).toBe('tok-x');
    expect(await askSignOut('expert')).toBe(true);
    expect(bodies(f).map((b) => b.action)).toEqual(['xp.review', 'xp.logout']);
  });
  it('ما تُراجع عنه لا يُرسل، وبلا معلّق لا انتظار، وما في الطريق يُنتظر', async () => {
    const f = net();
    const p = pending();
    p.cancel();
    expect(await flushPending()).toBe(true);
    expect(bodies(f)).toEqual([]);
    let done; const slow = createUndoSend({ send: () => new Promise((r) => { done = r; }) });
    slow.start(); slow.flush();
    let left = false;
    const w = flushPending().then((x) => { left = true; return x; });
    await new Promise((r) => setTimeout(r, 5));
    expect(left).toBe(false);
    done({ success: true });
    expect(await w).toBe(true);
  });
  it('لم يصل رد القرار في المهلة: لا يُعامل كأنه حُفظ، ولا خروج إلا بتأكيد صريح', async () => {
    vi.useFakeTimers();
    try {
      let answer;
      const f = vi.fn((_u, o) => (JSON.parse(o.body).action === 'xp.review' ? new Promise((r) => { answer = () => r({ status: 200, json: async () => ({ success: true }) }); }) : Promise.resolve({ status: 200, json: async () => ({ success: true }) })));
      vi.stubGlobal('fetch', f);
      xpSession.set('tok-x');
      pending();
      const press = async (label) => {
        const out = askSignOut('expert');
        await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
        const box = document.querySelector('[data-testid="confirm-dialog"]');
        expect(box.textContent).toContain('قرارك ما زال قيد التأكيد');
        expect(xpSession.get()).toBe('tok-x');
        expect(bodies(f).map((b) => b.action)).toEqual(['xp.review']);
        await act(async () => { [...box.querySelectorAll('button')].find((b) => b.textContent === label).click(); await vi.advanceTimersByTimeAsync(0); });
        expect(document.querySelector('[data-testid="confirm-dialog"]')).toBeNull();
        return out;
      };
      expect(await press('ابقَ حتى يُحفظ')).toBe(false);
      expect(xpSession.get()).toBe('tok-x');
      expect(await press('اخرج الآن')).toBe(true);
      expect(bodies(f).map((b) => b.action)).toEqual(['xp.review', 'xp.logout']);
      expect(xpSession.get()).toBeNull();
      answer();
      await vi.advanceTimersByTimeAsync(0);
      expect(await flushPending()).toBe(true);
    } finally { vi.useRealTimers(); }
  });
  it('معلّقان: المرفوض يغلب ما لم يصل رده', async () => {
    let done;
    const slow = createUndoSend({ send: () => new Promise((r) => { done = r; }) });
    const bad = createUndoSend({ send: async () => ({ success: false }) });
    slow.start(); bad.start();
    expect(await flushPending({ wait: 5 })).toBe(false);
    expect(await flushPending({ wait: 5 })).toBe('unsure');
    done({ success: true });
    expect(await flushPending()).toBe(true);
  });
});

it('الوثيقة العمياء: الواجهة والخادم قاعدة واحدة، ومنها سجل القرارات', () => {
  expect(blindDoc).toBe(blindReviewDoc);
  const b = blindDoc({ meta: { status: 'accepted' }, decisions: [{ decision: 'x' }], review: { score: 1 } });
  expect([b.decisions, b.review, b.meta.status]).toEqual([[], null, 'submitted']);
  const src = read('leaders-app/src/screens/CapstoneReview.jsx');
  expect(src.match(/openCapstoneDoc\(blindDoc\(d\.doc\), win/g)).toHaveLength(2);
  expect(src).not.toContain('openCapstoneDoc(d.doc, win');
});

it('المطابقة العددية في التذكير والمتأخرات', () => {
  expect([1, 2, 6, 11].map(ORG_REMIND_AR.send)).toEqual(['أرسل تذكيرًا واحدًا', 'أرسل تذكيرين', 'أرسل 6 تذكيرات', 'أرسل 11 تذكيرًا']);
  expect([0, 1, 2, 6, 11].map(ORG_REMIND_AR.sent)).toEqual(['لم يُرسل تذكير', 'أُرسل تذكير واحد باسم جهتك', 'أُرسل تذكيران باسم جهتك', 'أُرسل 6 تذكيرات باسم جهتك', 'أُرسل 11 تذكيرًا باسم جهتك']);
  expect(ORG_LATE_AR(2)).toBe('مبادرتان متأخرتان عن مهلتهما');
  expect(ORG_LATE_AR(5)).toBe('5 مبادرات متأخرة عن مهلتها');
  expect(COORD_COHORTS_AR.done(6, 6)).toBe('أُرسل 6 تذكيرات باسم جهتك.');
});

it('التركيز يتبع النتيجة حين يختفي الزر، ولا يُسحب ممن نقله', async () => {
  const host = document.createElement('div'); document.body.append(host);
  const r = createRoot(host);
  function T() {
    const [ok, setOk] = React.useState(false);
    const [ref, keep] = useKeepFocus([ok]);
    return <><input />{ok ? <p ref={ref} tabIndex={-1}>تم</p> : <button type="button" onClick={() => { keep(); setOk(true); }}>أرسل</button>}</>;
  }
  await act(async () => r.render(<T key="a" />));
  host.querySelector('button').focus();
  await act(async () => host.querySelector('button').click());
  expect(document.activeElement.textContent).toBe('تم');
  await act(async () => r.render(<T key="b" />));
  host.querySelector('input').focus();
  await act(async () => host.querySelector('button').click());
  expect(document.activeElement.tagName).toBe('INPUT');
  act(() => r.unmount()); host.remove();
});
