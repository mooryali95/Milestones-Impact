// فرق الخبراء للدفعة، المرحلة 1: بوابة الخبير تُخفي أزرار القرار لمن لا يقرّر، وتعرض «للاطلاع» منفصلًا، والمشارك يرى «المستشار»
import { describe, expect, it } from 'vitest';
import { notDeciderReason, roleBadgeAr, rowDecides, hasBulk, showReviews, teamCapNote, teamCounts } from './xp-team.js';
import { waitingAction } from './xp-triage.js';
import { doerAr, NOT_DECIDER_AR } from '../../supabase/functions/leaders-api/labels.js';

describe('إخفاء أزرار القرار', () => {
  it('can_decide=false وحده يُخفي، والرد الأقدم بلا الحقل يبقى كما كان', () => {
    expect(rowDecides({ can_decide: false })).toBe(false);
    expect(rowDecides({ can_decide: true })).toBe(true);
    expect(rowDecides({})).toBe(true);
  });
  it('شارة الدور: القائد بلا شارة، والنائب بحالته، وعضو الاطلاع', () => {
    expect(roleBadgeAr({ my_role: 'lead' })).toBe('');
    expect(roleBadgeAr({ my_role: 'deputy_approved' })).toBe('نائب');
    expect(roleBadgeAr({ my_role: 'deputy', deputy_waits: false })).toBe('نائب · للاطلاع');
    expect(roleBadgeAr({ my_role: 'deputy', deputy_waits: true })).toBe('نائب · بانتظار الاعتماد');
    expect(roleBadgeAr({ my_role: 'deputy' })).toBe('نائب');
    expect(roleBadgeAr({ my_role: 'reviewer' })).toBe('عضو اطلاع');
    expect(roleBadgeAr({})).toBe('');
  });
  it('سبب المنع من الخادم أولًا، وإلا من labels.js', () => {
    expect(notDeciderReason({ my_role: 'reviewer', can_decide: false, reason: 'س' })).toBe('س');
    expect(notDeciderReason({ my_role: 'deputy', can_decide: false })).toBe(NOT_DECIDER_AR.deputy);
    expect(notDeciderReason({ my_role: 'reviewer', can_decide: false })).toBe(NOT_DECIDER_AR.reviewer);
    expect(notDeciderReason({ my_role: 'lead', can_decide: true })).toBe('');
    expect(notDeciderReason(null)).toBe('');
  });
});

describe('«مبادرات فريقي»', () => {
  it('للاطلاع عدد منفصل، ولا يُعرض صفرًا ولا حين يتعذّر', () => {
    expect(teamCounts({ success: true, to_read: 3 }).line).toContain('3 مبادرات');
    expect(teamCounts({ success: true, to_read: 0 })).toBe(null);
    expect(teamCounts({ success: true, to_read: null })).toBe(null);
  });
  it('عضو الفريق غير المستشار يرى القسم حين له ما يطّلع عليه', () => {
    expect(showReviews({ success: true, advisor: false, to_read: 2 })).toBe(true);
    expect(showReviews({ success: true, advisor: false, to_read: 0 })).toBe(false);
    expect(showReviews({ success: true, advisor: true })).toBe(true);
  });
  it('النائب المعتمد غير المستشار يرى القسم بما يقرّره (to_read=0، to_decide>0)', () => {
    const d = { success: true, advisor: false, to_read: 0, to_decide: 2 };
    expect(showReviews(d)).toBe(true);
    expect(teamCounts(d).toDecide).toBe(2);
    expect(teamCounts(d).line).toContain('بقرارك نائبًا مبادرتان');
    expect(hasBulk(d)).toBe(true);
  });
  it('عضو الاطلاع وحده لا لوحة إجراءات جماعية له', () => {
    expect(hasBulk({ success: true, advisor: false, to_read: 3, to_decide: 0 })).toBe(false);
  });
  it('الفرز: بند الوثيقة «راجع» (عناصر الاطلاع خارج الصندوق)', () => {
    expect(waitingAction({ type: 'capstone' }).label).toBe('راجع');
  });
});

describe('المشارك والراعي يريان «المستشار» دائمًا', () => {
  it('doerAr(deputy) = المستشار', () => {
    expect(doerAr('deputy')).toBe(doerAr('advisor'));
    expect(doerAr('deputy')).not.toContain('نائب');
  });
});

describe('حدود قائمة الفريق', () => {
  it('سطر السقف حين تقصر القائمة، والعطل يُظهر القسم', () => {
    expect(teamCapNote({ team_items: [{}, {}], to_read: 5, to_decide: 0 })).toContain('أول 2 من 5');
    expect(teamCapNote({ team_items: [{}], to_read: 1, to_decide: 0 })).toBe('');
    expect(showReviews({ success: true, to_read: null, to_decide: null, team_error: true })).toBe(true);
  });
});
