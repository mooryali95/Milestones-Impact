// لوحة الفرز في بوابة الخبير (المرحلة 2): الأعمدة الثلاثة من صندوق الخبير وحده، وR7 وH9 في الواجهة
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { triageBoard, waitAgeAr, waitDays, waitingAction } from './xp-triage.js';
import { XP_QUEUE_AR } from '../../supabase/functions/leaders-api/labels.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const now = Date.parse('2026-11-29T12:00:00Z');

describe('triageBoard', () => {
  const queue = {
    items: [
      { type: 'model', key: 'submissions', participant_id: 'a', since: '2026-11-27T12:00:00Z' },
      { type: 'gate', key: 'rubric', participant_id: 'b', since: '2026-11-15T12:00:00Z' },
      { type: 'offer', key: 'offer', request_id: 'r', since: null },
      { type: 'model', key: 'submissions', participant_id: 't', is_test: true, since: '2026-10-01T00:00:00Z' },
    ],
    idle: [{ participant_id: 'c', days: 9 }], stuck: [{ participant_id: 'd', days: 4, title: 'م' }],
  };
  it('ينتظرني: الأقدم أولًا، وغير المؤرخ آخرًا، وحساب الاختبار خارجه', () => {
    const b = triageBoard(queue, now);
    expect(b.waiting.map((x) => x.participant_id || x.request_id)).toEqual(['b', 'a', 'r']);
    expect(b.waiting[0].days).toBe(14);
    expect(b.idle).toHaveLength(1);
    expect(b.late).toHaveLength(1);
  });
  it('بلا صندوق لا لوحة', () => expect(triageBoard(null)).toBeNull());
  it('عمر الانتظار بالعربية', () => {
    expect(waitDays(null)).toBeNull();
    expect([0, 1, 2, 5, 12].map(waitAgeAr)).toEqual(['اليوم', 'منذ يوم', 'منذ يومين', 'منذ 5 أيام', 'منذ 12 يومًا']);
  });
  it('إجراء كل بطاقة بنوعها: «راجع» من labels.js، وإلى صف المشارك نفسه (تصور لوحة الخبير، العلة 9)', () => {
    expect(waitingAction({ type: 'model' }).label).toBe(XP_QUEUE_AR.review);
    expect(waitingAction({ type: 'capstone' }).label).toBe('راجع');
    expect(waitingAction({ type: 'capstone', participant_id: 'p1' }).row).toEqual({ pid: 'p1', type: 'capstone' });
    expect(waitingAction({ type: 'model' }).row).toBeNull();
    expect(waitingAction({ type: 'capstone' }).anchor).toBe('xp-reviews');
    expect(waitingAction({ type: 'offer' }).anchor).toBe('xp-offers');
    expect(waitingAction({ type: 'gate' })).toEqual({ kind: 'file', label: 'افتح الملف' });
  });
});

describe('بوابة الخبير: الفرز وR7 وH9', () => {
  const src = read('./screens/ExpertPortal.jsx');
  it('لوحة الفرز بأعمدتها الثلاثة و«ذكّر» للمرشد وحده', () => {
    // الصندوق الواحد (2026-12-13): «ينتظرني» حُذف لأنه يكرر الصندوق، و«عالقون» و«متأخرون فعليًا» باقيان في متابعة «مشاركوك»
    expect(src).not.toContain('title="ينتظرني"');
    // «متأخرون فعليًا» صار جملة بعدده (latePeopleAr، 2026-12-13): «N مشاركًا تجاوزوا موعد معلم في مسارهم»
    for (const t of ['title="عالقون"', 'title={latePeopleAr(b.late.length)}']) expect(src).toContain(t);
    expect(src).not.toContain('title="متأخرون فعليًا"');
    expect(src.indexOf('<FollowUp queue={d.queue}')).toBeGreaterThan(src.indexOf('<RefSection k="mine"'));
    expect(src).toContain("x.mentor && ");
    expect(src).toContain("xpCall('xp.nudge'");
  });
  it('R7: كل قسم يتعذر جلبه يعيد المحاولة وحده', () => {
    expect(src).toContain('<SectionRetry title={XP_QUEUE_AR.section}');
    expect(XP_QUEUE_AR.section).toBe('راجع');
    expect(src).toContain('<SectionRetry title="طلبات الأقران"');
    expect(src).toContain('<RetryLine res={d} onRetry={load} />');
  });
  it('H9: سبب تعطيل «يحتاج تعديلًا» ظاهر ومربوط، ونص الحقل بلا تناقض', () => {
    expect(src).toContain('const why = f.feedback.trim() ? null : RETURN_NEEDS_NOTE_AR;');
    expect(src).toContain('<DisabledWhy why={why} text={RETURN_NEEDS_NOTE_AR}');
    expect(src).not.toContain('اختيارية للقراءة، ولازمة');
  });
});

describe('R7 readWithRetry', () => {
  it('retries a transient failure once', async () => {
    let n = 0;
    const r = await (await import('./xp-triage.js')).readWithRetry(async () => (++n === 1 ? { success: false, code: 'network' } : { success: true }));
    expect([n, r.success]).toEqual([2, true]);
  });
  it('does not retry other failures or retry twice', async () => {
    const { readWithRetry } = await import('./xp-triage.js');
    let n = 0;
    await readWithRetry(async () => { n++; return { success: false, code: 'forbidden' }; });
    expect(n).toBe(1);
    n = 0;
    const r = await readWithRetry(async () => { n++; return { success: false, code: 'busy' }; });
    expect([n, r.code]).toEqual([2, 'busy']);
  });
});

describe('queueCutAr', () => {
  it('says the queue covers the shown roster only', async () => {
    const { queueCutAr, ROSTER_MAX } = await import('../../supabase/functions/leaders-api/peer.js');
    expect(queueCutAr({ truncated: false })).toBe('');
    expect(queueCutAr({ truncated: true, roster_total: 84 })).toContain(`${ROSTER_MAX} من 84`);
  });
  it('board shows the cut line, H10 done row and reserved hint', () => {
    const src = read('./screens/ExpertPortal.jsx');
    expect(src).toContain('queueCutAr(queue)');
    expect(src).toContain('تم ✓');
    expect(src).toContain('text={RETURN_NEEDS_NOTE_AR}');
  });
});

describe('تحديث الوثيقة المعتمدة في «ينتظرني» (المرحلة أ من إعادة الفتح)', () => {
  it('يفتح ملف المشارك حيث قراره، لا قسم «راجع» الخالي منه', () => {
    expect(waitingAction({ type: 'capstone', key: 'core_update', participant_id: 'p1' })).toEqual({ kind: 'file', label: XP_QUEUE_AR.review });
    expect(waitingAction({ type: 'capstone', key: 'capstone', participant_id: 'p1' }).kind).toBe('anchor');
  });
});
