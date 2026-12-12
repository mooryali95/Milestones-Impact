// صندوق الخبير الموحد (المرحلة 2): كل عداد للخبير من expertQueue، وneedsFor غلاف رقيق، و«تكليفاتي» بالتكليف الفردي (R5)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { expertQueue, needsFor, QUEUE_TYPES, queueItemsFor } from '../../supabase/functions/leaders-api/peer.js';
import { assignmentScopeAr, expertAssignments } from '../../supabase/functions/leaders-api/logic.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('expertQueue', () => {
  const src = { submissions: [{ status: 'submitted' }, { status: 'submitted' }], peerAnswers: [{ status: 'pending' }], final: { status: 'returned' } };
  it('needsFor يطابق بنود الصندوق بلا النوع', () => {
    expect(needsFor(src)).toEqual(queueItemsFor(src).map(({ type: _t, since: _s, ...x }) => x));
    for (const x of queueItemsFor(src)) expect(QUEUE_TYPES).toContain(x.type);
  });
  it('الأعداد بلا حساب الاختبار، والعالق قائمة منفصلة لا تدخل total', () => {
    const late = [{ id: 'm', status: 'late', late_days: 4, title_ar: 'معلم', due: '2026-11-20' }];
    const q = expertQueue({ people: [{ id: 'a', src, milestones: late }, { id: 't', is_test: true, src, milestones: late }, { id: 'b', src: {}, milestones: late }] });
    expect(q.total).toBe(4);
    expect(q.per).toEqual({ a: 4, t: 4, b: 0 });
    expect(q.participants_waiting).toBe(1);
    expect(q.stuck.map((x) => x.participant_id)).toEqual(['a', 'b']);
  });
  it('عرض الخدمة المعلق بند offer بلا مشارك منتظر', () => {
    const q = expertQueue({ offers: [{ id: 'r', role: 'mentor', role_ar: 'مرشد' }] });
    expect(q.by_type.offer).toBe(1);
    expect(q.items[0].text).toContain('مرشد');
    expect(q.participants_waiting).toBe(0);
  });
  it('قائمة «مشاركوك» ورأس اللوحة يقرآن الصندوق', () => {
    const file = read('../../supabase/functions/leaders-api/file.ts');
    expect(file).toContain('it.needs = queue.per[it.id]');
    expect(read('../../supabase/functions/leaders-api/index.ts')).toContain("'xp.queue': (e) => FL.queue(e)");
    expect(read('./screens/ExpertPortal.jsx')).toContain('d.queue.participants_waiting');
  });
});

describe('R5: التكليف الفردي في «تكليفاتي»', () => {
  const cohorts = [{ id: 'c0', name: 'المفتوحة', status: 'open', is_default: true }, { id: 'c1', name: 'دفعة', status: 'running' }];
  it('طلب الخدمة المقبول يُظهر دفعته ولو لم يكن الخبير في فريقها', () => {
    const list = expertAssignments('e', cohorts, [{ cohort_id: 'c1', expert_id: 'e' }], [], [
      { cohort_id: 'c0', role: 'coach', role_ar: 'موجّه' }, { cohort_id: 'c0', role: 'coach', role_ar: 'موجّه' }, { cohort_id: null, role: 'coach' },
    ]);
    expect(list.map((x) => x.cohort_id).sort()).toEqual(['c0', 'c1']);
    const open = list.find((x) => x.cohort_id === 'c0');
    expect(open.individual).toEqual([{ role: 'coach', role_ar: 'موجّه', count: 2 }]);
    expect(assignmentScopeAr(open)).toBe('موجّه');
    expect(assignmentScopeAr(list.find((x) => x.cohort_id === 'c1'))).toBe('عضو فريق الدفعة');
  });
});

describe('تحديث الوثيقة المعتمدة في صندوق الخبير (المرحلة أ من طلبات إعادة الفتح)', () => {
  it('المرسل للقرار بند قرار، وما لم يُرسل لا ينتظر الخبير', () => {
    const sent = queueItemsFor({ capstone: { status: 'approved', pending_update: { sent_at: '2026-12-01T00:00:00Z' } } });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'capstone', key: 'core_update', gate: true, since: '2026-12-01T00:00:00Z' });
    expect(queueItemsFor({ capstone: { status: 'approved', pending_update: { at: '2026-12-01T00:00:00Z' } } })).toEqual([]);
    expect(queueItemsFor({ capstone: { status: 'approved', pending_update: null } })).toEqual([]);
  });
});
