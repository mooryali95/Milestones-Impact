// م1 من تصور الأدوار: الاستشارة التي يختارها المشارك من فريق دفعته وحده، وخلوّ الفريق يحيل إلى المشرف العام في الخادم
import { describe, expect, it } from 'vitest';
import { teamScoped } from '../../supabase/functions/leaders-api/logic.js';

describe('teamScoped', () => {
  const ranked = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  it('يبقي خبراء فريق الدفعة وحدهم بترتيبهم، معلَّمين بالفريق', () => {
    expect(teamScoped(ranked, ['c', 'a'])).toEqual([{ id: 'a', team: true }, { id: 'c', team: true }]);
  });
  it('الفريق الفارغ لا يعيد أحدًا من خارج الدفعة', () => {
    expect(teamScoped(ranked, [])).toEqual([]);
    expect(teamScoped(ranked, null)).toEqual([]);
  });
  it('فريق لا أحد منه يخدم الدور: فارغ، والمستدعي يحيل إلى المشرف العام', () => {
    expect(teamScoped(ranked, ['z'])).toEqual([]);
  });
});

// م2: نفاد الفريق أو انقضاء المهلة يحيل إلى المشرف العام إن حمل الدور، والمشارك يرى حالة محايدة
import { consultOrphanReason, fallbackServes, participantRequestHint, participantRequestStatus } from '../../supabase/functions/leaders-api/logic.js';
import { ORPHAN_REASON, PARTICIPANT_REQUEST_HINT, PARTICIPANT_REQUEST_STATUS } from '../../supabase/functions/leaders-api/labels.js';

describe('الإحالة إلى المشرف العام بعد الفريق', () => {
  it('لا يُحال إليه إلا إن حمل الدور المطلوب (البند 3)', () => {
    expect(fallbackServes({ roles: ['coach', 'mentor'] }, 'coach')).toBe(true);
    expect(fallbackServes({ roles: ['mentor'] }, 'coach')).toBe(false);
    expect(fallbackServes(null, 'coach')).toBe(false);
    expect(fallbackServes({}, 'coach')).toBe(false);
  });
  it('سبب الإحالة: فريق خالٍ، ثم مهلة، ثم نفاد بالاعتذار، وكلها في القائمة المغلقة', () => {
    expect(consultOrphanReason(0, null)).toBe('no_team');
    expect(consultOrphanReason(2, 'offer_expired')).toBe('offer_expired');
    expect(consultOrphanReason(1, 'declined')).toBe('team_exhausted');
    for (const k of ['no_team', 'offer_expired', 'team_exhausted', 'no_judge', 'org_cohort_no_judge']) expect(ORPHAN_REASON[k]).toBeTruthy();
  });
  it('المشارك لا يُقال له إن طلبه لم يصل أحدًا، والانتقال داخل الفريق بلا اسم', () => {
    const all = [...Object.values(PARTICIPANT_REQUEST_STATUS), ...Object.values(PARTICIPANT_REQUEST_HINT)].join(' ');
    expect(all).not.toMatch(/لا خبير|لم يقبله أحد|بلا محكّم|بلا مشرف|اعتذر/);
    expect(participantRequestStatus('unmatched')).toBe('لدى فريق البرنامج');
    expect(participantRequestHint('offered', 1)).toBe(PARTICIPANT_REQUEST_HINT.moved);
    expect(participantRequestHint('offered', 0)).toBe(PARTICIPANT_REQUEST_HINT.offered);
  });
});
