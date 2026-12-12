// رؤية المبادرة (المرحلة 1، قرار المالك 2026-12-12): انتظار البطاقة في القائمة، وأحداثها في المسيرة، وعدد التعديلات منذ خط الأساس
import { describe, expect, it } from 'vitest';
import { cardWaitingFor, waitingAr, waitingSince } from '../../supabase/functions/leaders-api/capstone-views.js';
import { CARD_ITEM_AR, cardItems, mergeJourney, revisionsSinceBaseline } from '../../supabase/functions/leaders-api/capstone-journey.js';

// الأحد 2026-12-06 بتوقيت الرياض: يوما عمل حتى الثلاثاء، والجمعة والسبت عطلة
const SUN = '2026-12-06T07:00:00Z';
const at = (d) => Date.parse(`2026-12-${String(d).padStart(2, '0')}T09:00:00Z`);

describe('انتظار البطاقة في قائمة المبادرات', () => {
  it('منذ التسليم حين تنتظر المراجع، ومنذ الإعادة حين تنتظر المشارك، ولا شيء للمسودة والمعتمدة', () => {
    expect(waitingSince('card', null, { status: 'submitted', submitted_at: SUN })).toBe(SUN);
    expect(waitingSince('card', null, { status: 'returned', submitted_at: SUN, reviewed_at: '2026-12-07T08:00:00Z' })).toBe('2026-12-07T08:00:00Z');
    expect(waitingSince('card', null, { status: 'draft' })).toBeNull();
    expect(waitingSince('card', null, { status: 'reviewed', reviewed_at: SUN })).toBeNull();
    expect(waitingSince('card', null, null)).toBeNull();
    // ما سوى البطاقة كما كان
    expect(waitingSince('submitted', { submitted_at: SUN })).toBe(SUN);
  });

  it('المراجع بمهلة يومي عمل بأيام العمل، والفريق بعد الإسناد، والمشارك بمهلته بعد الإعادة', () => {
    const card = { status: 'submitted', submitted_at: SUN };
    expect(cardWaitingFor(card, 2, null, at(8))).toMatchObject({ party: 'reviewer', limit: 2, over: false, working: true });
    expect(cardWaitingFor(card, 3, null, at(9))).toMatchObject({ party: 'reviewer', over: true });
    // من الخميس إلى الأحد: يوم عمل واحد رغم ثلاثة أيام
    expect(cardWaitingFor({ status: 'submitted', submitted_at: '2026-12-10T07:00:00Z' }, 3, null, at(13)).over).toBe(false);
    expect(cardWaitingFor({ ...card, review_owner: 'team' }, 1, null, at(7)).party).toBe('team');
    expect(cardWaitingFor({ status: 'returned', reviewed_at: SUN }, 20, null)).toMatchObject({ party: 'participant', limit: 14, over: true });
    expect(cardWaitingFor({ status: 'reviewed' }, 1, null)).toBeNull();
    expect(cardWaitingFor(card, null, null)).toBeNull();
    expect(waitingAr(cardWaitingFor({ ...card, review_owner: 'team' }, 3, null, at(9)))).toContain('فريق البرنامج');
  });
});

describe('أحداث البطاقة في مسيرة المبادرة', () => {
  const card = { status: 'reviewed', submitted_at: '2026-12-01T08:00:00Z', reviewed_at: '2026-12-04T08:00:00Z' };
  const audits = [
    { action: 'submission.review', actor_type: 'expert', actor: 'x@e.sa', after: { status: 'returned' }, created_at: '2026-11-28T08:00:00Z' },
    { action: 'card.reassign', actor_type: 'admin', actor: 'a@e.sa', after: { reason: 'تأخر المستشار كثيرًا' }, created_at: '2026-12-03T08:00:00Z' },
    { action: 'submission.review', actor_type: 'admin', actor: 'a@e.sa', after: { status: 'reviewed' }, created_at: '2026-12-04T08:00:00Z' },
    { action: 'card.approve-on-behalf', actor_type: 'admin', actor: 'a@e.sa', after: { reason: 'اعتمدتها الإدارة لإكمال الرحلة' }, created_at: '2026-12-04T08:00:20Z' },
    { action: 'submission.review', actor_type: 'expert', actor: 'x@e.sa', after: { status: 'draft' }, created_at: '2026-12-05T08:00:00Z' },
  ];

  it('التسليم والقرارات والإسناد بالترتيب، ومن قرر وبأي صفة، والاعتماد نيابةً بسببه، وكم انتظر بعد التسليم', () => {
    const items = cardItems(card, audits);
    expect(items.map((x) => x.key)).toEqual(['card_submit', 'card_returned', 'card_reassign', 'card_approved']);
    const ret = items.find((x) => x.key === 'card_returned');
    expect(ret).toMatchObject({ role: 'المستشار', by: 'x@e.sa', waited_days: null });
    const ok = items.find((x) => x.key === 'card_approved');
    expect(ok).toMatchObject({ role: 'الإدارة', reason: 'اعتمدتها الإدارة لإكمال الرحلة', tags: [CARD_ITEM_AR.on_behalf], waited_days: 3 });
    expect(items.find((x) => x.key === 'card_reassign').reason).toBe('تأخر المستشار كثيرًا');
  });

  it('البطاقة المعلقة تُختم بسطر الانتظار، والمسودة بلا تسليم، ولا بطاقة لا أحداث', () => {
    const waiting = cardItems({ status: 'submitted', submitted_at: '2026-12-01T08:00:00Z' }, [], Date.parse('2026-12-06T08:00:00Z'));
    expect(waiting.at(-1)).toMatchObject({ key: 'card_waiting', pending: true, waited_days: 5 });
    expect(cardItems({ status: 'draft', submitted_at: '2026-12-01T08:00:00Z' }, [])).toEqual([]);
    expect(cardItems(null, audits)).toEqual([]);
  });

  it('الدمج بترتيب زمني مع محطات الوثيقة، والمعلّق آخرًا', () => {
    const doc = [{ at: '2026-12-02T08:00:00Z', key: 'baseline' }, { at: '2026-12-10T08:00:00Z', key: 'submit' }];
    const cards = cardItems({ status: 'submitted', submitted_at: '2026-12-01T08:00:00Z' }, [], Date.parse('2026-12-11T08:00:00Z'));
    expect(mergeJourney(doc, cards).map((x) => x.key)).toEqual(['card_submit', 'baseline', 'submit', 'card_waiting']);
  });
});

describe('عدد التعديلات منذ خط الأساس', () => {
  it('التقديمات والتحديثات المعتمدة بعد خط الأساس الحالي، لا المقترح المرفوض ولا ما قبل إعادة التحديد', () => {
    const vs = [
      { version: 1, kind: 'baseline', created_at: '2026-11-01' }, { version: 2, kind: 'submit' }, { version: 3, kind: 'submit' },
      { version: 4, kind: 'baseline', created_at: '2026-11-20' }, { version: 5, kind: 'submit' }, { version: 6, kind: 'approve' },
      { version: 7, kind: 'update', outcome: 'kept' }, { version: 8, kind: 'update' },
    ];
    expect(revisionsSinceBaseline(vs)).toEqual({ count: 2, since: '2026-11-20', has_baseline: true });
    expect(revisionsSinceBaseline([{ version: 1, kind: 'submit' }])).toEqual({ count: 1, since: null, has_baseline: false });
    expect(revisionsSinceBaseline([])).toEqual({ count: 0, since: null, has_baseline: false });
  });
});
