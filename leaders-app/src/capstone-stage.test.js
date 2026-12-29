// حالة الوثيقة من مصدر واحد (capstone-stage.js، تصور بطاقة «مبادرتي» 2026-12-02 المرحلة 2): الجدول المعتمد كما هو
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { APPEAL_BADGE_AR, capstoneStage, STAGE_STEPS, stageCtxOf } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { holdReason, reviewRights } from '../../supabase/functions/leaders-api/pass.js';

describe('capstoneStage: الجدول المعتمد', () => {
  const pick = (s) => [s.key, s.label, s.tone, s.step, s.stamp];
  it('ثلاث مراحل بلا راعٍ', () => {
    expect(STAGE_STEPS.map(([, t]) => t)).toEqual(['بناء الفصول', 'مراجعة المستشار', 'الاعتماد']);
  });
  it('كل حالة بتسميتها ولونها ومرحلتها وختمها', () => {
    expect(pick(capstoneStage({ status: 'draft' }))).toEqual(['draft', 'مسودة', '', 0, 'مسودة']);
    expect(pick(capstoneStage({ status: 'submitted' }))).toEqual(['submitted', 'قيد المراجعة', 'blue', 1, 'مقدَّمة للمراجعة']);
    expect(pick(capstoneStage({ status: 'returned' }))).toEqual(['returned', 'مطلوب تحسينها', 'bad', 0, 'معادة للتحسين']);
    expect(pick(capstoneStage({ status: 'returned' }, { resubmission: { used: true, until: '2026-12-20' } }))).toEqual(['resubmitting', 'إعادة تقديم', 'warn', 0, 'مسودة إعادة تقديم']);
    expect(pick(capstoneStage({ status: 'accepted', score: 50 }, { hold: 'resubmit', resubmitUntil: '2026-12-15' }))).toEqual(['rated', 'مقيَّمة', 'gold', 1, 'مقيَّمة']);
    expect(pick(capstoneStage({ status: 'approved' }))).toEqual(['approved', 'معتمدة', 'ok', 2, null]);
  });
  it('إعادة التقديم التي طلبها المشارك لا تقول «أعاد المستشار»، ومهلتها واحدة', () => {
    const s = capstoneStage({ status: 'returned' }, { resubmission: { used: true, until: '2026-12-20' }, finalUntil: '2027-01-30' });
    expect(s.self_resubmit).toBe(true);
    expect(s.line).toContain('طلبتَ إعادة التقديم');
    expect(s.line).not.toContain('أعاد');
    expect(s.deadline).toBe('2026-12-20');
    // بعد إرسالها من جديد ثم إعادتها من المراجع: إعادة مراجع عادية بمهلة التقييم الختامي
    const back = capstoneStage({ status: 'returned' }, { resubmission: { used: true, until: '2026-12-20', submitted_at: 'x' }, finalUntil: '2027-01-30' });
    expect([back.key, back.deadline]).toEqual(['returned', '2027-01-30']);
  });
  it('المقيَّمة تذكر الدرجة ومهلة إعادة التقديم، والمراجعة فيها مكتملة', () => {
    const s = capstoneStage({ status: 'accepted', score: 54.6 }, { hold: 'resubmit', resubmitUntil: '2026-12-15' });
    expect(s.line).toContain('55 من 100');
    expect(s.line).toContain('لك إعادة التقديم');
    expect([s.reviewDone, s.done, s.deadline]).toEqual([true, false, '2026-12-15']);
  });
  it('إعادة التقديم تُذكر لمن يحق له وحده، وغيره يعرف ما ينتظره الاعتماد', () => {
    const cfg = { doc_threshold: 60, resubmit_days: 14, appeal_days: 7 };
    const at = (score, review, day = '2026-12-26') => {
      const c = { status: 'accepted', score, reviewed_at: '2026-12-24T00:00:00Z' };
      const s = capstoneStage(c, stageCtxOf({ doc_options: { review } }, { hold: holdReason(c, review, cfg, day, 2), resubmitUntil: reviewRights(c, review, cfg, day, 2).resubmit.until }));
      return [s.line.replace(/^.* من 100\./, '').trim(), s.deadline];
    };
    const after = ['تُعتمد بعد قرار التظلّم.', null], window = ['تُعتمد بعد انتهاء مهلة التظلّم.', null];
    expect(at(52, {})).toEqual(['لك إعادة التقديم حتى نهاية 7 يناير 2027، ثم تُعتمد بدرجتها.', '2027-01-07']);
    expect(at(52, { appeal: { status: 'open' } })).toEqual(after);
    expect(at(75, { appeal: { status: 'open' } })).toEqual(after);
    expect(at(75, {})).toEqual(window);
    expect(at(52, { resubmission: { used: true } })).toEqual(window);
    expect(at(75, {}, '2027-01-20')).toEqual(['تُعتمد بدرجتها.', null]);
  });
  it('التظلم المفتوح شارة على أي حالة، والسياق يُقرأ من doc_options', () => {
    const ctx = stageCtxOf({ doc_options: { review: { appeal: { status: 'open' } } }, sponsor_status: null });
    expect(capstoneStage({ status: 'approved' }, ctx).appeal_label).toBe(APPEAL_BADGE_AR);
    expect(capstoneStage({ status: 'submitted' }, stageCtxOf({})).appeal_label).toBeNull();
  });
  it('لا نص حالة في الواجهة خارج الدالة: الشارة والشريط من stage', () => {
    const src = readFileSync(resolve(process.cwd(), 'leaders-app/src/screens/Capstone.jsx'), 'utf8');
    expect(src).toContain('stage ? stage.label : c.status_title');
    expect(src).toContain("aria-label={`حالة الوثيقة: ");
    expect(src).toContain("aria-current={i === step && !past ? 'step' : undefined}");
  });
});

// مرحلة المبادرة لكل مشارك (تصور صفحة المبادرات، المرحلة 1أ): مفتاح من capstoneStage نفسها ووجود الصف والبطاقة، صفًا صفًا من الجدول
describe('initiativeStageKey: جدول المراحل', async () => {
  const { initiativeStageKey, INITIATIVE_STAGE_KEYS, INITIATIVE_STAGE_LABEL } = await import('../../supabase/functions/leaders-api/capstone-stage.js');
  const past = new Date(Date.now() - 864e5).toISOString(), soon = new Date(Date.now() + 864e5).toISOString();
  const on = { sponsor_endorsement: true }, off = { sponsor_endorsement: false };
  it('ثمانية مفاتيح بتسمياتها، والمتداخل منها بتسمية الجدول القائم لا بنسخة ثانية', () => {
    expect(INITIATIVE_STAGE_KEYS).toEqual(['not_started', 'card', 'chapters', 'submitted', 'returned', 'accepted', 'sponsor', 'approved']);
    expect(INITIATIVE_STAGE_LABEL).toEqual({ not_started: 'لم يبدأ', card: 'البطاقة', chapters: 'الفصول', submitted: capstoneStage({ status: 'submitted' }).label,
      returned: capstoneStage({ status: 'returned' }).label, accepted: capstoneStage({ status: 'accepted' }).label, sponsor: 'بانتظار الراعي', approved: capstoneStage({ status: 'approved' }).label });
  });
  it.each([
    ['لا صف ولا بطاقة', null, null, 'not_started'],
    ['بطاقة بلا صف', { status: null, has_card: true }, null, 'card'],
    ['مسودة', { status: 'draft' }, null, 'chapters'],
    ['إعادة تقديم طلبها المشارك', { status: 'returned', doc_options: { review: { resubmission: { used: true } } } }, null, 'chapters'],
    ['مقدَّمة', { status: 'submitted' }, null, 'submitted'],
    ['معادة من المستشار', { status: 'returned' }, null, 'returned'],
    ['مقيَّمة بلا راعٍ', { status: 'accepted' }, on, 'accepted'],
    ['مقيَّمة ودعوة الراعي قائمة', { status: 'accepted', sponsor_status: 'pending', sponsor_expires_at: soon }, on, 'sponsor'],
    ['مقيَّمة ودعوة الراعي منتهية', { status: 'accepted', sponsor_status: 'pending', sponsor_expires_at: past }, on, 'sponsor'],
    ['مقيَّمة ودعوة قائمة والتأييد مطفأ', { status: 'accepted', sponsor_status: 'pending', sponsor_expires_at: soon }, off, 'accepted'],
    ['مقيَّمة ورفض الراعي', { status: 'accepted', sponsor_status: 'declined' }, on, 'accepted'],
    ['معتمدة', { status: 'approved' }, on, 'approved'],
  ])('%s', (_t, row, cfg, key) => expect(initiativeStageKey(row, cfg)).toBe(key));
});
