// الحكم الواحد «أين يقف» (تصور 2026-12-13، المرحلة 1): المسودة غير المسلَّمة عند المشارك لا «لا شيء معلق»
import { describe, it, expect } from 'vitest';
import { initiativeOf, initiativePending, verdictOf, waitingCounts, whereNow, CARD_KEY } from '../../supabase/functions/leaders-api/now.js';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const cohort = { starts_on: '2026-11-10', ends_on: '2026-12-18' };
const card = (status) => ({ status, updated_at: '2026-12-02T00:00:00Z', learning_models: { key: CARD_KEY } });

describe('initiativePending', () => {
  it('البطاقة المسودة عند المشارك', () => {
    expect(initiativePending(initiativeOf([card('draft')], { status: 'draft' }))?.text).toBe('المشارك: بطاقة المبادرة لم تُسلَّم');
  });
  it('البطاقة المعتمدة والوثيقة مسودة: الوثيقة بجاهزيتها', () => {
    expect(initiativePending(initiativeOf([card('reviewed')], { status: 'draft', readiness: 30 }))?.text).toBe('المشارك: وثيقة المبادرة لم تُقدَّم (جاهزيتها 30٪)');
  });
  it('المسلَّم والمُعاد يعدّهما waitingCounts فلا يُعدّان هنا', () => {
    expect(initiativePending(initiativeOf([card('submitted')], null))).toBeNull();
    expect(initiativePending(initiativeOf([card('reviewed')], { status: 'submitted' }))).toBeNull();
    expect(initiativePending(initiativeOf([card('reviewed')], { status: 'returned' }))).toBeNull();
  });
  it('بلا بطاقة ولا وثيقة: لا شيء', () => {
    expect(initiativePending(initiativeOf([], null))).toBeNull();
  });
});

describe('whereNow + verdict', () => {
  const run = (p, ini) => whereNow({ participant: p, cohort, initiative: ini }, NOW);
  it('حالة اللقطة: لم يعد «لا شيء معلق»، والحكم متأخر قبل نهاية الدفعة', () => {
    const r = run({ status: 'active', last_active_at: '2026-12-11T00:00:00Z' }, initiativeOf([card('draft')], { status: 'draft', readiness: 30 }));
    expect(r.waiting_on.who).toBe('participant');
    expect(r.waiting_on.since).toBe('2026-12-02T00:00:00Z');
    expect(r.verdict.state).toBe('late');
    expect(r.verdict.text).toContain('بقي 6 أيام');
  });
  it('عمل معلق بلا نشاط: متوقف عند المشارك', () => {
    const r = run({ status: 'active', last_active_at: '2026-11-25T00:00:00Z' }, initiativeOf([card('draft')], null));
    expect(r.verdict.state).toBe('stuck');
    expect(r.verdict.text).toMatch(/^متوقف عند المشارك/);
  });
  it('قبل الاعتماد لا يُنسب له عمل المبادرة', () => {
    const r = whereNow({ participant: { status: 'pending_approval' }, cohort, waiting: waitingCounts({ status: 'pending_approval' }), initiative: initiativeOf([card('draft')], null) }, NOW);
    expect(r.waiting_on.who).toBe('admin');
    expect(r.verdict.state).toBe('admin');
    expect(r.verdict.text).toBe('بانتظار قرارك: اعتماد المسار');
  });
  it('ما ينتظر الإدارة يسبق عمل المشارك', () => {
    const v = verdictOf({ waiting_on: { who: 'admin', text: 'مراجعتك: بندان', tab: 'learning' }, last_activity: { days: 1, text: 'أمس' }, cohort, now: NOW });
    expect(v.state).toBe('admin');
    expect(v.text).toBe('بانتظار قرارك: بندان');
  });
  it('لا عمل معلق ونشاط حديث: على المسار', () => {
    const r = run({ status: 'active', last_active_at: '2026-12-12T00:00:00Z' }, initiativeOf([card('reviewed')], { status: 'approved' }));
    expect(r.waiting_on.text).toBe('لا شيء معلق');
    expect(r.verdict.state).toBe('on_track');
  });
  it('دفعة مفتوحة بلا نهاية: لا «متأخر» تقديري', () => {
    const v = whereNow({ participant: { status: 'active', last_active_at: '2026-12-12T00:00:00Z' }, cohort: { is_default: true }, initiative: initiativeOf([card('draft')], null) }, NOW).verdict;
    expect(v.state).toBe('on_track');
  });
});
