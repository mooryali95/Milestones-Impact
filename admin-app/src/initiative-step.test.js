// المرحلة 6: تفاصيل خطوة «مسار المبادرة» وإجراؤها بحسب الصلاحية (stepDetails)، بلا بريد أبدًا
import { describe, expect, it } from 'vitest';
import { firstUnreadKey, stepDetails, unreadChapters, waitedDays } from './initiative-step.js';
import { decisionState, SPONSOR_STATE_AR, STALE_CARD_WORKING_DAYS, workingDaysSince } from '../../supabase/functions/leaders-api/capstone.js';
import { APPROVAL_SLA_AR, CARD_STATE_AR, STEP_PANEL_AR } from '../../supabase/functions/leaders-api/labels.js';
import { isRequiredChapter } from '../../supabase/functions/leaders-api/chapter-state.js';
import { changedSinceRead, chapterState } from '../../supabase/content/initiative-guide/v1/spine.js';
import { readerOrder } from './chapter-reader.js';

const NOW = Date.parse('2026-11-25T08:00:00Z');
const card = { id: 'c1', status: 'submitted', submitted_at: '2026-11-20T08:00:00Z' };
const draft = (open) => ({ capstone: { status: 'draft' }, decision_state: decisionState({ capstone: { status: 'draft' }, card, cardOpen: open }) });
const kinds = (x) => x.actions.map((a) => a.kind);

describe('stepDetails', () => {
  it('البطاقة الحالية: من ينتظر ومنذ كم والمدة المعتادة، ورسالة نافذة الإسناد قبل يومي العمل', () => {
    const x = stepDetails({ key: 'card', state: 'current' }, draft(false), { canWrite: true, now: NOW });
    expect(x.waiting).toMatchObject({ party: 'المراجع', since: card.submitted_at, days: 5, limit: STALE_CARD_WORKING_DAYS, sla: APPROVAL_SLA_AR });
    // التجاوز بأيام العمل من الخادم نفسه (cardWaitingFor)، لا بعدّ تقويمي ثانٍ
    expect(x.waiting.over).toBe(workingDaysSince(card.submitted_at, NOW) > STALE_CARD_WORKING_DAYS);
    expect(x.facts.find((f) => f.k === STEP_PANEL_AR.cardStatus)?.v).toBe(CARD_STATE_AR.waiting);
    expect(x.facts.find((f) => f.k === STEP_PANEL_AR.cardSubmittedAt)?.at).toBe(card.submitted_at);
    expect(x.message).toBe(STEP_PANEL_AR.cardWindowClosed);
    expect(kinds(x)).toEqual(['card']);
  });
  it('بعد يومي العمل: الرسالة «تأخرت عند المستشار»', () => {
    expect(stepDetails({ key: 'card', state: 'current' }, draft(true), { canWrite: true, now: NOW }).message).toBe(STEP_PANEL_AR.cardWindowOpen);
  });
  it('العرض فقط: الإجراءات كلها نقل تركيز لا يغيّر شيئًا فتبقى، وأزرار القرار تخفيها مواضعها', () => {
    expect(kinds(stepDetails({ key: 'card', state: 'current' }, draft(true), { canWrite: false }))).toEqual(['card']);
    const sub = { capstone: { status: 'accepted' }, decision_state: decisionState({ capstone: { status: 'accepted', sponsor_status: 'pending' } }) };
    expect(kinds(stepDetails({ key: 'sponsor', state: 'current' }, sub, { canWrite: false, sponsorMounted: true }))).toEqual(['sponsor']);
    expect(kinds(stepDetails({ key: 'sponsor', state: 'current' }, sub, { canWrite: true, sponsorMounted: true }))).toEqual(['sponsor']);
    expect(kinds(stepDetails({ key: 'sponsor', state: 'current' }, sub, { canWrite: true, sponsorMounted: false }))).toEqual([]);
    expect(kinds(stepDetails({ key: 'accepted', state: 'done' }, sub, { canWrite: false }))).toEqual(['decision']);
  });
  it('الخطوة غير الحالية بلا انتظار', () => {
    expect(stepDetails({ key: 'card', state: 'done' }, draft(false), { now: NOW }).waiting).toBe(null);
  });
  it('الراعي: الحال والدعوة والمهلة بلا بريد', () => {
    const c = { status: 'accepted', sponsor_status: 'pending', sponsor_state: 'pending', sponsor_email: 's@x.sa', sponsor_invited_at: '2026-11-20T08:00:00Z', sponsor_expires_at: '2026-12-04T08:00:00Z' };
    const x = stepDetails({ key: 'sponsor', state: 'current' }, { capstone: c, decision_state: decisionState({ capstone: c }) }, { now: NOW });
    expect(x.facts.map((f) => f.k)).toEqual([STEP_PANEL_AR.sponsorState, STEP_PANEL_AR.invited, STEP_PANEL_AR.expires]);
    expect(x.facts[0].v).toBe(SPONSOR_STATE_AR.pending);
    expect(JSON.stringify(x)).not.toContain('@');
  });
  it('الفصول المطلوبة بتعريف isRequiredChapter، وغير المقروء بترتيب القارئ الواحد', () => {
    const secs = [
      { key: 'a', status: 'reviewed', answers: { x: 'y' } },
      { key: 'n', status: 'reviewed', counted: false, answers: { x: 'y' } },
    ];
    const x = stepDetails({ key: 'chapters', state: 'current' }, { sections: secs });
    expect(x.facts[0].v).toBe(STEP_PANEL_AR.chapters(secs.filter(isRequiredChapter).filter((s) => chapterState(s) === 'done').length, 1));
    expect(unreadChapters(secs).map((s) => s.key)).toEqual(readerOrder(secs).filter(changedSinceRead).map((s) => s.key));
  });
  it('الفصول: أول فصل تغيّر بعد القراءة، وإلا أول فصل مكتوب', () => {
    const secs = [
      { key: 'a', status: 'draft' },
      { key: 'b', status: 'reviewed', updated_at: '2026-11-01', reviewed_at: '2026-11-02', answers: { x: 'y' } },
      { key: 'c', status: 'submitted', updated_at: '2026-11-05', reviewed_at: '2026-11-02' },
    ];
    expect(firstUnreadKey(secs)).toBe('c');
    const x = stepDetails({ key: 'chapters', state: 'current' }, { sections: secs }, { canWrite: false });
    expect(x.actions).toEqual([{ kind: 'chapters', label: STEP_PANEL_AR.act.chapters, chapter: 'c' }]);
    expect(firstUnreadKey([])).toBe(null);
  });
  it('لا بريد في أي حقل ولو وصل من حمولة قديمة', () => {
    const x = stepDetails({ key: 'approved', state: 'done', by: 'boss@mi.sa', by_role: 'الإدارة', note: 'x@y.z', method_ar: 'فرديًا' }, { capstone: {} });
    expect(JSON.stringify(x)).not.toContain('@');
    expect(x.who).toBe('الإدارة');
  });
  it('أيام الانتظار', () => {
    expect(waitedDays('2026-11-24T09:00:00Z', NOW)).toBe(0);
    expect(waitedDays(null, NOW)).toBe(null);
  });
});
