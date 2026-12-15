// ملف الرحلة الموحد، المرحلة 3: سجل الرحلة الواحد، الأحدث أولًا، بالفاعل وصفته بلا بريد، وشرائح المجال
import { describe, expect, it } from 'vitest';
import { actorOf, filterLedger, journeyLedger, ledgerEmails, ledgerWho } from '../../supabase/functions/leaders-api/journey-ledger.js';
import { staffDirectory } from '../../supabase/functions/leaders-api/journey-who.js';
import { JOURNEY_LEDGER_AR as T } from '../../supabase/functions/leaders-api/labels.js';

const people = staffDirectory({ admins: [{ email: 'a@x.sa', name: 'نورة', role_id: 'admin' }], roles: [{ id: 'admin', name_ar: 'مدير البرنامج' }], experts: [{ email: 'e@x.sa', full_name: 'خالد', roles: ['advisor'] }] });
const P = 'p1';
const src = {
  participantId: P, people,
  capItems: [
    { at: '2026-11-01T08:00:00Z', key: 'card_submit', label: 'x', card_item: true },
    { at: '2026-11-02T08:00:00Z', key: 'card_returned', by: 'e@x.sa', role: 'المستشار', reason: 'وضّح الأثر', card_item: true },
    { at: '2026-11-05T08:00:00Z', key: 'submit', label: 'التقديم', by: P, version: 2, version_item: true },
    { at: '2026-11-07T08:00:00Z', key: 'accept', label: 'قُيّمت', by: 'E@x.sa', decision_item: true },
    { at: null, key: 'card_waiting', pending: true, card_item: true },
  ],
  submissions: [{ id: 's1', status: 'returned', submitted_at: '2026-11-03T08:00:00Z', learning_models: { key: 'm1', title_ar: 'نموذج الرؤية' } }, { id: 'c1', status: 'reviewed', submitted_at: '2026-11-01T08:00:00Z', learning_models: { key: 'initiative-charter', title_ar: 'البطاقة' } }],
  reviews: [{ entity_id: 's1', action: 'submission.review', actor_type: 'admin', actor: 'a@x.sa', after: { status: 'returned' }, created_at: '2026-11-04T08:00:00Z' }, { entity_id: 'c1', actor: 'a@x.sa', after: { status: 'reviewed' }, created_at: '2026-11-02T09:00:00Z' }],
  journey: [{ key: 'ojt', title_ar: 'التوجيه', items: [{ id: 'r1', title_ar: 'خطة التطوير', note: 'ناقص التوقيع' }] }],
  reqs: [{ requirement_id: 'r1', status: 'returned', reviewed_by: 'a@x.sa', reviewed_at: '2026-11-06T08:00:00Z' }],
  overrides: [{ stage_key: 'ojt', action: 'skip', by_email: 'nobody@x.sa', note: 'خبرة سابقة', created_at: '2026-11-08T08:00:00Z' }],
  assessments: [{ status: 'submitted', submitted_at: '2026-10-01T08:00:00Z' }],
  history: [{ action: 'placement.approve', actor_type: 'admin', actor: 'a@x.sa', created_at: '2026-10-02T08:00:00Z' }, { action: 'capstone.sponsor-endorse', actor_type: 'system', actor: 'boss@org.sa', created_at: '2026-11-09T08:00:00Z' }],
};

describe('journey-ledger', () => {
  const L = journeyLedger(src);
  it('الأحدث أولًا، والمعلّق بلا تاريخ لا يُعدّ، والبطاقة لا تتكرر في كتاب القائد', () => {
    expect(L.map((e) => e.at)).toEqual([...L.map((e) => e.at)].sort().reverse());
    expect(L[0]).toMatchObject({ domain: 'doc', text: T.doc['sponsor-endorse'], who: { name: T.actor.sponsor, role: null } });
    expect(L.filter((e) => e.domain === 'book').map((e) => e.text)).toEqual([T.book.returned('نموذج الرؤية'), T.book.submitted('نموذج الرؤية')]);
    expect(L.some((e) => e.kind === 'waiting')).toBe(false);
  });
  it('الفاعل اسمه وصفته، والمشارك «المشارك»، والمجهول «فريق البرنامج»، ولا بريد', () => {
    expect(JSON.stringify(L)).not.toContain('@');
    const ret = L.find((e) => e.kind === 'returned' && e.domain === 'card');
    expect(ret).toMatchObject({ who: { name: 'خالد', role: 'مستشار' }, note: 'وضّح الأثر', link: 'capstone' });
    expect(L.find((e) => e.domain === 'doc' && e.kind === 'submit')).toMatchObject({ who: { name: T.actor.participant }, text: `${T.doc.submit} (${T.version(2)})` });
    expect(L.find((e) => e.kind === 'override_skip')).toMatchObject({ who: { name: 'فريق البرنامج' }, note: 'خبرة سابقة', text: T.stage.override('skip', 'التوجيه') });
    expect(L.find((e) => e.kind === 'req_returned')).toMatchObject({ note: 'ناقص التوقيع', who: { name: 'نورة', role: 'مدير البرنامج' } });
    expect(actorOf('sponsor:boss@x')).toEqual({ name: T.actor.sponsor, role: null });
    expect(actorOf(null)).toBe(null);
  });
  it('الشرائح: المراحل تضم معالم القياس والتسكين، والكل كما هو', () => {
    expect(filterLedger(L, 'all')).toHaveLength(L.length);
    expect(filterLedger(L, 'stage').map((e) => e.domain).sort()).toEqual(['milestone', 'milestone', 'stage', 'stage']);
    expect(filterLedger(L, 'card').every((e) => e.domain === 'card')).toBe(true);
    expect(ledgerWho({ name: 'نورة', role: 'مدير' })).toBe('نورة (مدير)');
    expect(ledgerWho(null)).toBe('');
    expect(ledgerEmails({ capItems: src.capItems, reviews: src.reviews, history: src.history })).toEqual(['e@x.sa', 'a@x.sa']);
  });
});

describe('journey-ledger: إصلاحات المراجعة', () => {
  const base = { participantId: P, participantEmail: 'p1@example.sa', people };
  it('نسخة أنشأها المشارك ببريده تُنسب إلى «المشارك» لا إلى الفريق، وبريده لا يُطلب من دليل الفريق', () => {
    const L = journeyLedger({ ...base, capItems: [{ at: '2026-11-05T08:00:00Z', key: 'resubmit', by: 'P1@example.sa', version: 3, version_item: true }] });
    expect(L[0].who).toEqual({ name: T.actor.participant, role: null });
    expect(JSON.stringify(L)).not.toContain('@');
    expect(ledgerEmails({ capItems: [{ by: 'p1@example.sa' }, { by: 'sponsor:boss@org.sa' }], history: [{ action: 'capstone.sponsor-endorse', actor: 'boss@org.sa' }], participantEmail: 'p1@example.sa' })).toEqual([]);
  });
  it('تأييد الراعي حدث واحد لا اثنان (الاعتماد باسمه وقيد التأييد)', () => {
    const L = journeyLedger({ ...base,
      capItems: [{ at: '2026-11-09T08:00:00Z', key: 'approve', by: 'sponsor:boss@org.sa', decision_item: true }],
      history: [{ action: 'capstone.sponsor-endorse', actor: 'boss@org.sa', created_at: '2026-11-09T08:00:01Z' }] });
    expect(L.map((e) => e.kind)).toEqual(['sponsor-endorse']);
    expect(L[0].who).toEqual({ name: T.actor.sponsor, role: null });
  });
  it('صفة من راجع نموذجًا من قراره حين لا يعرفه دليل الفريق، وملاحظة الإعادة الأخيرة ورابط «التعلم»', () => {
    const L = journeyLedger({ ...base, returnNotes: new Map([['s1', 'أكمل القسم الثاني'], ['c1', 'وضّح المؤشر']]),
      submissions: [{ id: 's1', status: 'returned', learning_models: { key: 'm1', title_ar: 'نموذج' } }, { id: 'c1', status: 'returned', learning_models: { key: 'initiative-charter' } }],
      capItems: [{ at: '2026-11-02T08:00:00Z', key: 'card_returned', by: 'x@y.sa', card_item: true }],
      reviews: [{ entity_id: 's1', actor_type: 'expert', actor: 'unknown@x.sa', after: { status: 'returned', as: 'advisor' }, created_at: '2026-11-04T08:00:00Z' }] });
    expect(L.find((e) => e.domain === 'book')).toMatchObject({ who: { name: 'فريق البرنامج', role: 'المستشار' }, note: 'أكمل القسم الثاني', link: 'learning' });
    expect(L.find((e) => e.domain === 'card').note).toBe('وضّح المؤشر');
  });
});
