// ملف الرحلة الموحد، المرحلة 2: حالة البند الواحدة وسطر «من اعتمد وصفته ومتى» للبند والمرحلة، وتاريخ الرياض، وبلا بريد
import { describe, expect, it } from 'vitest';
import { annotateJourney, itemStateKey, itemWhoLine, stageWhoLine, staffDirectory } from '../../supabase/functions/leaders-api/journey-who.js';
import { JOURNEY_WHO_AR } from '../../supabase/functions/leaders-api/labels.js';
import { riyadhDate } from './dates.js';

const people = staffDirectory({
  admins: [{ email: 'a@x.sa', name: 'نورة', role_id: 'admin' }], roles: [{ id: 'admin', name_ar: 'مدير البرنامج' }],
  experts: [{ email: 'E@x.sa', full_name: 'خالد', roles: ['coach'] }, { email: 'a@x.sa', full_name: 'لا يُقدَّم', roles: [] }],
});

describe('journey-who', () => {
  it('الإدارة أولى من الخبير لبريد واحد، والصفة من الدور', () => {
    expect(people.get('a@x.sa')).toEqual({ name: 'نورة', role: 'مدير البرنامج' });
    expect(people.get('e@x.sa')).toEqual({ name: 'خالد', role: 'موجّه' });
  });

  it('يضيف من راجع ومن تدخّل بلا بريد، ولا يمس ما لا مراجعة له', () => {
    const j = annotateJourney([
      { key: 's1', status: 'done', override: 'complete', items: [{ id: 'r1', status: 'done' }, { id: 'r2', status: 'done', auto: true }] },
      { key: 's2', status: 'active', items: [{ id: 'r3', status: 'returned', note: 'أعد الرفع' }] },
    ], {
      reqs: [{ requirement_id: 'r1', reviewed_by: 'a@x.sa', reviewed_at: '2026-12-01T08:00:00Z', status: 'done' }, { requirement_id: 'r3', reviewed_by: 'nobody@x.sa', reviewed_at: '2026-12-03T08:00:00Z', status: 'returned' }],
      overrides: [{ stage_key: 's1', action: 'complete', by_email: 'e@x.sa', created_at: '2026-12-04T08:00:00Z', note: 'أنجزها خارج المنصة' }, { stage_key: 's1', action: 'skip', by_email: 'a@x.sa' }],
      people,
    });
    expect(JSON.stringify(j)).not.toContain('@x.sa');
    expect(j[0].items[1]).toEqual({ id: 'r2', status: 'done', auto: true });
    expect(j[0].override_by).toEqual({ name: 'خالد', role: 'موجّه', at: '2026-12-04T08:00:00Z', note: 'أنجزها خارج المنصة', action: 'complete' });
    expect(j[1].items[0].reviewed.name).toBe(JOURNEY_WHO_AR.team);
    expect(itemStateKey(j[0].items[0])).toBe('approved');
    expect(itemStateKey(j[0].items[1])).toBe('done');
    expect(itemWhoLine(j[0].items[0], riyadhDate)).toBe(`اعتمده نورة (مدير البرنامج) في ${riyadhDate('2026-12-01T08:00:00Z')}`);
    expect(itemWhoLine(j[1].items[0])).toBe('أعاده فريق البرنامج في 2026-12-03T08:00:00Z');
    expect(itemWhoLine(j[0].items[1])).toBeNull();
    expect(stageWhoLine(j[0])).toBe('اعتمد اكتمالها خالد (موجّه) في 2026-12-04T08:00:00Z');
    expect(stageWhoLine(j[1])).toBeNull();
  });

  it('المرحلة المكتملة بلا تدخل تُنسب إلى آخر من اعتمد بندًا فيها', () => {
    const s = { status: 'done', items: [
      { status: 'done', reviewed: { name: 'أ', role: null, at: '2026-12-01T08:00:00Z' } },
      { status: 'done', reviewed: { name: 'ب', role: 'مستشار', at: '2026-12-05T08:00:00Z' } },
    ] };
    expect(stageWhoLine(s)).toBe('اعتمدها ب (مستشار) في 2026-12-05T08:00:00Z');
  });

  it('تاريخ الرياض: آخر الليل بتوقيت UTC هو اليوم التالي في الرياض', () => {
    expect(riyadhDate('2026-12-01T22:30:00Z')).toBe(riyadhDate('2026-12-02T09:00:00Z'));
    expect(riyadhDate(null)).toBe('');
  });
});
