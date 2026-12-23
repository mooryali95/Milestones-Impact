// شاشة المراجعة: كل نوع في الصندوق له قرار هنا أو وجهة، والطابور لا يفقد بندًا، وجسم كل قرار جسم الفعل القائم
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INBOX_KINDS } from '../../supabase/functions/leaders-api/inbox.js';
import { around, draftsOf, fieldBlock, formTouched, isNative, keyOf, mergeQueue, nextOpen, OPEN_ONLY, readReview, reopened, reviewQuery, saveDraft, valuesOf } from './review-flow.js';

let reply = {};
vi.mock('./leaders.js', async (orig) => ({ ...(await orig()), L: vi.fn((a) => Promise.resolve(reply[a] ?? { success: false, message: 'x' })) }));
const { REVIEW_KINDS, startLevels } = await import('./review-kinds.jsx');

const i = (id, x = {}) => ({ kind: 'requirement', id, title: id, ...x });
describe('الطابور', () => {
  it('كل نوع في الصندوق في إحدى القائمتين وحدها', () => {
    for (const k of Object.keys(INBOX_KINDS)) expect([!!REVIEW_KINDS[k], !!OPEN_ONLY[k]].filter(Boolean), k).toHaveLength(1);
    expect(isNative('requirement')).toBe(true);
    expect(isNative('capstone')).toBe(false);
  });
  it('الترتيب ثابت، والجديد في آخره، وما قُرّر هنا يبقى، وما قرره غيرك يخرج', () => {
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((x) => i(x));
    expect(mergeQueue([a, b, c], [d, c], { [keyOf(a)]: { state: 'done' } }).map((x) => x.id)).toEqual(['a', 'c', 'd']);
    expect(nextOpen([a, b, c], keyOf(c), { [keyOf(a)]: 1 }).id).toBe('b');
    expect(nextOpen([a], keyOf(a), { [keyOf(a)]: 1 })).toBe(null);
  });
  it('المفتوح يبقى ولو خرج من الصندوق، ومتطوع تغيّر وصفه هو البند نفسه', () => {
    expect(mergeQueue([i('a'), i('b')], [i('b')], {}, keyOf(i('a'))).map((x) => x.id)).toEqual(['a', 'b']);
    const v = { kind: 'panel_volunteers_pending', id: 'c:e' };
    expect(keyOf({ ...v, sub: 'الدفعة' })).toBe(keyOf({ ...v, sub: 'شغر مقعد' }));
    expect(keyOf({ kind: 'panel_overdue', id: 'x', sub: '1' })).not.toBe(keyOf({ kind: 'panel_overdue', id: 'x', sub: '2' }));
  });
  it('أُعيد فسُلِّم ثانية والشاشة مفتوحة: يعود منتظرًا، والرد القديم بالوقت نفسه لا يعيده', () => {
    const x = { ...i('a'), at: '1' }, k = keyOf(x), log = { [k]: { state: 'done', at: '1' } };
    expect(reopened(log, [x])).toBe(log);
    expect(reopened(log, [{ ...x, at: '2' }])).toEqual({});
    expect(reopened({ [k]: { state: 'sending' } }, [{ ...x, at: '2' }])).toHaveProperty([k]);
  });
  it('ما كُتب لصاحب الجلسة وحده', () => {
    draftsOf('a@x'); saveDraft('k', { typed: { return: { note: 'س' } } });
    expect(formTouched(draftsOf('a@x').k)).toBe(true);
    expect(draftsOf('b@x')).toEqual({});
  });
  it('نافذة القائمة تضم المفتوح وتقول كم بعدها', () => {
    const q = Array.from({ length: 200 }, (_, n) => i(String(n)));
    const w = around(q, keyOf(q[150]));
    expect(w.rows).toHaveLength(60);
    expect(w.rows).toContain(q[150]);
    expect(w.after).toBe(200 - w.from - 60);
  });
  it('رابط البند يعود كما كُتب', () => expect(readReview(reviewQuery(i('p1:r1')))).toEqual({ kind: 'requirement', item: 'p1:r1' }));
  it('حد الحقل يُفحص قبل الإرسال', () => {
    expect(fieldBlock([{ name: 'r', label: 'السبب', min: 10 }], { r: 'قصير' }).name).toBe('r');
    expect(fieldBlock([{ name: 'r', label: 'السبب', min: 10, optional: true }], { r: '' })).toBe(null);
    expect(fieldBlock([{ name: 'o', label: 'الجهة', options: [] }], {}).text).toBe('اختر الجهة');
  });
});

// بيانات بأسماء حقول الخادم، ثم أول قرار وآخره بنص يكفي كل حد
const LONG = 'سبب مكتوب يكفي الحد الأدنى';
const CASES = {
  requirement: ['p1:r1', { 'admin.reviews': { success: true, submitted: [{ participant_id: 'p1', requirement_id: 'r1', evidence_path: null, stage_requirements: { kind: 'check' } }] } },
    { approve: ['admin.review', { participant_id: 'p1', requirement_id: 'r1', status: 'done' }], return: ['admin.review', { participant_id: 'p1', requirement_id: 'r1', status: 'returned', note: LONG }] }],
  model_gate: ['s1', { 'admin.submission': { success: true, submission: { id: 's1', status: 'submitted', answers: {}, learning_models: { key: 'card' } } } },
    { approve: ['admin.card-action', { id: 's1', card_action: 'approve', reason: LONG, feedback: LONG }], return: ['admin.review-submission', { id: 's1', status: 'returned', feedback: LONG }] }],
  model: ['s2', { 'admin.submission': { success: true, submission: { id: 's2', status: 'submitted', rating: 2, bonus: 5, feedback_ar: 'قديم', answers: {}, learning_models: { key: 'm', title_ar: 'نموذج' } } } },
    { read: ['admin.review-submission', { id: 's2', status: 'reviewed', rating: 2, feedback: 'قديم', bonus: 5, quiet: true }], return: ['admin.review-submission', { id: 's2', status: 'returned', rating: 2, feedback: LONG, bonus: 5, keep_counted: false }] }],
  core_update: ['p3', { 'admin.capstone': { success: true, core_update: { reason: 'س', sent: true, chapters: [] } } },
    { accept: ['admin.capstone-update', { participant_id: 'p3', decision: 'accept', reason: LONG, note: LONG }], keep: ['admin.capstone-update', { participant_id: 'p3', decision: 'keep', reason: LONG, note: LONG }] }],
  card_reopen: ['p4', { 'admin.card-request': { success: true, request: { status: 'pending', reason: 'س' }, doc_status: 'draft' } },
    { approve: ['admin.card-reopen', { participant_id: 'p4', decision: 'approve', reason: LONG, note: LONG }], reject: ['admin.card-reopen', { participant_id: 'p4', decision: 'reject', reason: LONG, note: LONG }] }],
  expert_application: ['e1', { 'admin.expert': { success: true, expert: { id: 'e1', status: 'applied', full_name: 'منى', roles: ['coach'], years_experience: 3 } } },
    { approve: ['admin.expert-set-status', { id: 'e1', status: 'active' }], reject: ['admin.expert-set-status', { id: 'e1', status: 'rejected', reason: LONG }] }],
  expert_unmatched: ['x1', { 'admin.expert-requests': { success: true, requests: [{ id: 'x1', status: 'unmatched', role: 'coach', tried: [] }] }, 'admin.expert-reassign-options': { success: true, options: [{ id: 'e9', full_name: 'هدى' }] } },
    { assign: ['admin.expert-reassign', { id: 'x1', expert_id: 'e9', reason: LONG }], retry: ['admin.expert-request-retry', { id: 'x1' }], cancel: ['admin.expert-request-cancel', { id: 'x1', reason: LONG }] }],
  expert_unoffered: ['x2', { 'admin.expert-requests': { success: true, requests: [{ id: 'x2', status: 'open', role: 'coach' }] }, 'admin.expert-reassign-options': { success: true, options: [{ id: 'e9', full_name: 'هدى' }] } },
    { assign: ['admin.expert-reassign', { id: 'x2', expert_id: 'e9', reason: LONG }], cancel: ['admin.expert-request-cancel', { id: 'x2', reason: LONG }] }],
  sponsor: ['q1', { 'admin.sponsor-requests': { success: true, orgs: [{ id: 'o1', name: 'نماء' }], requests: [{ id: 'q1', status: 'pending', kind: 'name', typed_name: 'نماء', suggestions: [{ id: 'o1', name: 'نماء' }] }] } },
    { approve: ['admin.sponsor-decide', { id: 'q1', approve: true, organization_id: 'o1', reason: '' }], reject: ['admin.sponsor-decide', { id: 'q1', approve: false, organization_id: 'o1', reason: LONG }] }],
  coaching_confirm: ['c1', { 'admin.activities': { success: true, coaching: [{ id: 'c1', status: 'booked', starts_at: '2026-12-01T10:00:00Z', note: 'قائمة' }] } },
    { attended: ['admin.coaching-mark', { id: 'c1', status: 'attended', note: 'قائمة' }], no_show: ['admin.coaching-mark', { id: 'c1', status: 'no_show', note: LONG }], cancelled: ['admin.coaching-mark', { id: 'c1', status: 'cancelled', note: 'قائمة' }] }],
  rater_confirm: ['t1', { 'admin.raters-awaiting': { success: true, raters: [{ id: 't1', full_name: 'ليلى', email: 'l@x.com', relation_ar: 'زميل', participant: 'عمر', flags_ar: [] }] } },
    { confirm: ['admin.rater-confirm', { id: 't1', decision: 'confirm' }], reject: ['admin.rater-confirm', { id: 't1', decision: 'reject', reason: LONG }] }],
  panel_volunteers_pending: ['co1:e5', { 'admin.panel-get': { success: true, seats_left: 1, accepted: 2, cohort: { name: 'د' }, members: [{ expert_id: 'e5', status: 'volunteered' }] }, 'admin.expert': { success: true, expert: { full_name: 'سامي' } } },
    { accept: ['admin.panel-member', { cohort_id: 'co1', expert_id: 'e5', member_action: 'accept' }], decline: ['admin.panel-member', { cohort_id: 'co1', expert_id: 'e5', member_action: 'decline' }] }],
};
const fill = (d) => Object.fromEntries((d.fields || []).map((f) => [f.name, f.options ? valuesOf([f])[f.name] || (f.options[0] ? f.options[0].value : '') : LONG]));

describe('قرار كل نوع', () => {
  beforeEach(() => { reply = {}; });
  it.each(Object.entries(CASES))('%s', async (kind, [id, replies, want]) => {
    reply = replies;
    const it0 = { kind, id, title: 'عمر', sub: 'س', participant_id: 'p1' };
    const d = await REVIEW_KINDS[kind].load(it0);
    expect(d.success && !d.gone).toBe(true);
    expect(REVIEW_KINDS[kind].view(d, it0).title).toBeTruthy();
    const list = REVIEW_KINDS[kind].decisions(d, it0, {});
    for (const [key, sent] of Object.entries(want)) {
      const dec = list.find((x) => x.key === key), v = fill(dec);
      expect(dec.fields ? fieldBlock(dec.fields, v) : null, key).toBe(null);
      expect(dec.request(v), key).toEqual(sent);
    }
  });
  it('خرج البند من قائمته: يُقال ولا يُعرض قرار', async () => {
    reply = { 'admin.reviews': { success: true, submitted: [] } };
    expect(await REVIEW_KINDS.requirement.load(i('p1:r1'))).toMatchObject({ gone: true });
  });
  it('اعتماد المسار: المستوى المحسوب يُملأ، والمخالفة بلا تعليل تُمنع', async () => {
    reply = { 'admin.participant': { success: true, participant: { full_name: 'عمر', status: 'pending_approval' }, profile: { dimensions: [] }, assessments: [{ status: 'submitted', assessment_results: ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, evaluation: { level: 'beginner' } })) }] }, 'admin.approve-bulk': { success: true, held: [] } };
    const d = await REVIEW_KINDS.approval.load({ id: 'p1' });
    const levels = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
    expect(startLevels(d).levels).toEqual(levels);
    const at = (f) => REVIEW_KINDS.approval.decisions(d, { id: 'p1' }, f)[0];
    expect(at({}).block()).toBeFalsy();
    expect(at({}).request()).toEqual(['admin.approve', { participant_id: 'p1', levels, notes: { milestone: '', impact: '', leadership: '' } }]);
    expect(at({ levels: { ...levels, impact: 'advanced' } }).block().focus).toBe('#lc-note-impact');
  });
  it('عرض انتهى بلا خبير ليس قرارًا مكتملًا', () => {
    const dec = REVIEW_KINDS.expert_unmatched.decisions({ row: { id: 'x' }, options: [] }, {}, {});
    expect(dec[1].fixed({ status: 'unmatched' })).toBeTruthy();
    expect(dec[1].fixed({ status: 'offered' })).toBe(null);
  });
});
