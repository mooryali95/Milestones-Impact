// @vitest-environment jsdom
// موثوقية بوابة الخبير (ملاحظات الخبير 11 و12 ديسمبر 2026): N1 نتيجة قرار الوثيقة بانتظار محدود، N2 «مشاركوك» تبقى بآخر قراءة
// حين يتعذّر التحديث، N11 عدّاد طلبات الأقران من القائمة نفسها، N12 لا طابع زمني خام في شاشات الخبير
import React, { act } from 'react';
import { readFileSync } from 'node:fs';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const DOC = { meta: { status: 'submitted', participant: { name: 'سارة' }, submitted_at: '2026-12-11T11:37:36.966+00:00' } };
vi.mock('./api.js', async (orig) => ({
  ...(await orig()),
  xpCall: vi.fn((action) => Promise.resolve(action === 'xp.capstone-doc'
    ? { success: true, doc: DOC, card_approval: { state: 'approved', at: '2026-12-05T22:30:00Z', by_role: 'الإدارة' } }
    : action === 'xp.reviews' ? { success: true, capstones: [] } : { success: true })),
}));
vi.mock('./capstone-render.js', async (orig) => ({ ...(await orig()), capstoneEmbedHtml: () => Promise.resolve({ html: '<p>x</p>' }) }));
const { default: ExpertDecision } = await import('./screens/ExpertDecision.jsx');
const { dateAr, dateTimeAr } = await import('../../supabase/functions/leaders-api/capstone.js');
const { DECISION_SAVE_AR, NOT_WRITTEN_AR, peerPendingAr, XP_STALE_AR } = await import('../../supabase/functions/leaders-api/labels.js');
const { peerQueueView } = await import('../../supabase/functions/leaders-api/peer.js');
const { decideWithCheck, decisionDoneAr, DECISION_TIMEOUT, isUnsure } = await import('./decision-outcome.js');
const { rosterState } = await import('./roster-memory.js');

const read = (p) => readFileSync(p, 'utf8');
const RAW_ISO = /\d{4}-\d{2}-\d{2}T\d{2}:/;
window.scrollTo = () => {};
let host, root;
afterEach(() => { act(() => root?.unmount()); host?.remove(); });

describe('N12: التاريخ والوقت بتوقيت الرياض لا خامًا', () => {
  it('dateAr يقرأ الطابع الزمني الكامل بيومه في الرياض، والتاريخ وحده كما كان', () => {
    expect(dateAr('2026-12-11T11:37:36.966+00:00')).toBe('11 ديسمبر 2026');
    // 22:30 UTC هي 01:30 من اليوم التالي بالرياض
    expect(dateAr('2026-12-11T22:30:00Z')).toBe('12 ديسمبر 2026');
    expect(dateAr('2026-12-11 08:00:00+00')).toBe('11 ديسمبر 2026');
    expect(dateAr('2026-12-11')).toBe('11 ديسمبر 2026');
    expect(dateAr('الأسبوع 3')).toBe('الأسبوع 3');
  });
  it('dateTimeAr: اليوم والساعة بالرياض', () => {
    const s = dateTimeAr('2026-12-11T11:37:36.966+00:00');
    expect(s).toMatch(/^11 ديسمبر 2026، 2:37/);
    expect(s).not.toMatch(RAW_ISO);
    expect(dateTimeAr('2026-12-11')).toBe('11 ديسمبر 2026');
  });
  it('صفحة القرار لا تعرض طابعًا زمنيًا خامًا', async () => {
    host = document.createElement('div'); document.body.append(host);
    root = createRoot(host);
    await act(async () => { root.render(<ExpertDecision pid="p1" onBack={() => {}} onOpen={() => {}} />); });
    await act(async () => { await Promise.resolve(); });
    const head = host.querySelector('.xd-title');
    expect(head?.textContent).toContain('قُدّمت 11 ديسمبر 2026');
    expect(head.textContent).not.toMatch(RAW_ISO);
    expect(host.querySelector('[data-testid=xd-card-approved]')?.textContent).toContain('6 ديسمبر 2026');
  });
  it('شاشات الخبير لا تقص الطابع الزمني بيوم UTC، وتنسيقاتها بتوقيت الرياض', () => {
    for (const f of ['CapstoneReview.jsx', 'PanelWork.jsx', 'ExpertDecision.jsx']) expect(read(`leaders-app/src/screens/${f}`)).not.toMatch(/dateAr\(String\([^)]*\)\.slice\(0, 10\)\)/);
    expect(read('leaders-app/src/screens/ExpertFile.jsx')).toMatch(/timeStyle: 'short', timeZone: 'Asia\/Riyadh'/);
    expect(read('leaders-app/src/screens/ExpertPortal.jsx')).toMatch(/const fmt = [^\n]*'Asia\/Riyadh'/);
  });
});

describe('N11: عدّاد طلبات الأقران من القائمة المعروضة نفسها', () => {
  it('المؤكَّد الذي بقيت فيه إجابة تنتظر يُعرض ويُعدّ، والمؤكَّد بلا انتظار لا يُعرض ولا يُعدّ', () => {
    const v = peerQueueView([{ id: 'a', status: 'confirmed', pending: 2 }, { id: 'b', status: 'confirmed', pending: 0 }]);
    expect(v.shown.map((x) => x.id)).toEqual(['a']);
    expect(v.pending).toBe(2);
    expect(peerQueueView([{ id: 'b', status: 'confirmed', pending: 0 }])).toEqual({ shown: [], pending: 0 });
  });
  it('المعدود بالعربية', () => {
    expect(peerPendingAr(1)).toBe('إجابة واحدة بانتظار تأكيدك');
    expect(peerPendingAr(2)).toBe('إجابتان بانتظار تأكيدك');
    expect(peerPendingAr(3)).toBe('3 إجابات بانتظار تأكيدك');
    expect(peerPendingAr(11)).toBe('11 إجابة بانتظار تأكيدك');
  });
  it('PeerQueue يأخذ القائمة والعدّاد ومربع «ردود» من peerQueueView وحده', () => {
    const src = read('leaders-app/src/screens/ExpertPortal.jsx');
    expect(src).toMatch(/const \{ shown: open, pending \} = peerQueueView\(d\.items\.filter\(\(x\) => inCohort\(x, cohort\)\)\);/);
    expect(src).toMatch(/onCount\?\.\(d\?\.success && d\.advisor \? peerQueueView\(d\.items\)\.shown : \[\]\)/);
    expect(src).not.toMatch(/d\.items\.filter\(\(x\) => x\.status !== 'confirmed'\)/);
  });
});

describe('N1: قرار الوثيقة بانتظار محدود ونتيجة صريحة', () => {
  const wait = () => Promise.resolve();
  it('النجاح من أول إرسال بمهلة القرار لا مهلة الكتابة العامة', async () => {
    const send = vi.fn(() => Promise.resolve({ success: true, status: 'returned' }));
    const r = await decideWithCheck(send, { wait });
    expect(r.success).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toEqual({ net: { timeout: DECISION_TIMEOUT } });
    expect(DECISION_TIMEOUT).toBeLessThanOrEqual(30_000);
  });
  it('لم يصل الرد: سطر «نتحقق»، ثم الإرسال نفسه مرة، والخادم يقول «محفوظ من قبل»', async () => {
    const progress = vi.fn();
    const send = vi.fn().mockResolvedValueOnce({ success: false, code: 'network', message: 'تعذّر الاتصال' }).mockResolvedValueOnce({ success: true, already: true, status: 'returned' });
    const r = await decideWithCheck(send, { progress, wait });
    expect(progress).toHaveBeenCalledWith(DECISION_SAVE_AR.checking);
    expect(send).toHaveBeenCalledTimes(2);
    expect(r).toMatchObject({ success: true, already: true, checked: true });
    expect(decisionDoneAr(r, 'return')).toBe(DECISION_SAVE_AR.already);
  });
  it('بقي المصير مجهولًا: رسالة صريحة لا «تعذّر الاتصال»، ورفض معروف يمر كما هو', async () => {
    const send = vi.fn(() => Promise.resolve({ success: false, code: 'busy', message: 'الخادم مشغول' }));
    const r = await decideWithCheck(send, { wait });
    expect(r).toEqual({ success: false, code: 'unsure', message: DECISION_SAVE_AR.unsure });
    const stale = await decideWithCheck(() => Promise.resolve({ success: false, code: 'stale', message: 'قرر غيرك' }), { wait });
    expect(stale.code).toBe('stale');
    expect(isUnsure({ success: false, code: 'note', message: 'اكتب ملاحظة' })).toBe(false);
  });
  it('رسالة النجاح لكل قرار من labels.js، والإعادة لم تعد نصًا مكتوبًا في الشاشة', () => {
    expect(decisionDoneAr({ success: true }, 'return')).toBe(DECISION_SAVE_AR.returned);
    expect(decisionDoneAr({ success: true, warning: 'تحذير' }, 'accept')).toBe('تحذير');
    const src = read('leaders-app/src/screens/CapstoneReview.jsx');
    expect(src).not.toContain("'أُعيدت الوثيقة للمشارك بملاحظتك.'");
    expect(src).toMatch(/decideWithCheck\(\(opts\) => xpCall\('xp\.capstone-review'/);
    // الزر معطل طوال الانتظار (busy) فلا إرسال مزدوج، وسطر الحالة من submit
    const form = read('shared/ui/DecisionForm.jsx');
    // سرعة القرار: الإرسال المؤجَّل يمر بـ deliver نفسها، فسطر الحالة من submit كما كان
    expect(form).toMatch(/submit\(body, \{ progress: \(m\) => \{ if \(live\.current\) setProgress\(m\); \}/);
    expect(form).toMatch(/data-testid="decision-progress"/);
  });
});

describe('N2: «مشاركوك» تبقى بآخر قراءة حين يتعذّر التحديث', () => {
  it('النجاح يُحفظ، والتعذّر بعده يعرض المحفوظ بسطر وزر، وبلا قراءة سابقة يبقى الخطأ', () => {
    const memory = { last: null };
    const ok = { success: true, items: [{ id: 'a' }] };
    const bad = { success: false, code: 'busy', message: 'الخادم مشغول لحظيًا' };
    expect(rosterState(null, bad, memory)).toEqual({ d: bad, stale: null });
    expect(rosterState(null, ok, memory)).toEqual({ d: ok, stale: null });
    expect(rosterState(ok, bad, memory)).toEqual({ d: ok, stale: bad });
    // إقلاع جديد للقسم (رجوع من ملف مشارك) والقراءة الأولى تعذّرت: آخر قراءة ناجحة في الجلسة
    expect(rosterState(null, bad, memory)).toEqual({ d: ok, stale: bad });
  });
  it('انتهاء الجلسة أو إيقافها ينسى القائمة ولا يعرضها «من قبل قليل»، والدخول الجديد ينساها', () => {
    const memory = { last: null };
    const ok = { success: true, items: [{ id: 'a' }] };
    rosterState(null, ok, memory);
    for (const code of ['session', 'suspended']) {
      const ended = { success: false, code, message: 'انتهت الجلسة' };
      expect(rosterState(ok, ended, memory)).toEqual({ d: ended, stale: null });
      expect(memory.last).toBe(null);
      rosterState(null, ok, memory);
    }
    expect(read('leaders-app/src/screens/ExpertPortal.jsx')).toContain('<SignIn onIn={() => { forgetRoster(); setInside(true); }}');
  });
  it('القسم يعرض سطر التعذّر بنص labels.js، والصف المنقوص لا يقول «null٪» ولا «بلا قياس»', () => {
    const src = read('leaders-app/src/screens/ExpertPortal.jsx');
    expect(src).toMatch(/view\.stale && <RetryLine res=\{\{ \.\.\.view\.stale, message: XP_STALE_AR\.line/);
    expect(src).toMatch(/x\.degraded \? \[x\.advisor \? ROLE_AR\.advisorSelf : x\.role_ar, XP_STALE_AR\.row\]/);
    expect(src).toMatch(/x\.progress != null \? fmtPct\(x\.progress\) : null/);
    expect(XP_STALE_AR.line).not.toMatch(/[–—]/);
    expect(NOT_WRITTEN_AR).toBe('لم يُكتب');
  });
});
