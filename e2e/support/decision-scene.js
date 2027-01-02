// مشهد طابور القرار الكامل: بند من كل قرار كبير بردود الخادم التي تقرأها لوحته. الخلفية مُحاكاة، والأسماء مختلقة
import { readFileSync } from 'node:fs';

export const BASE = 'http://localhost:4303/';
const cap0 = JSON.parse(readFileSync('supabase/functions/leaders-api/_fixtures/capstone_admin_get_baseline.json', 'utf8')).submitted;
const AT = '2026-12-10T08:00:00Z';
export const item = (kind, kind_ar, id, title, sub, tab, days, x = {}) => ({ kind, kind_ar, id, participant_id: id, title, sub, at: AT, days, late: days > 7, to: { tab, id }, ...x });

const field = (key, label, value) => ({ key, label, type: 'textarea', value });
const DOC = { ...cap0.doc, meta: { ...cap0.doc.meta, initiative: 'تقليص زمن خدمة المستفيد', participant: { name: 'سارة الأحمد' }, org: { name: 'جمعية أثر' } },
  sections: [
    { key: 'problem', title: 'المشكلة', fields: [field('what', 'ما المشكلة', 'ينتظر المستفيد أربعة أيام في المتوسط لإنجاز طلب واحد، ويعود ثلث الطلبات لنقص المستندات.'), field('cause', 'السبب الجذري', 'لا يعرف المستفيد المطلوب قبل حضوره، ويُراجع الطلب ثلاث مرات في أقسام مختلفة.')] },
    { key: 'impact', title: 'الأثر المتوقع', fields: [field('goal', 'الأثر', 'أن تُنجز الطلبات في يوم واحد، وأن ينخفض المُعاد منها إلى النصف خلال ستة أشهر.')] },
  ] };
export const capstone = (x = {}) => ({ ...cap0, participant_id: 'p1', doc: DOC, capstone: { ...cap0.capstone, participant_id: 'p1', submitted_at: AT, revisions: 1 },
  past_returns: [{ at: '2026-12-02T08:00:00Z', by: 'ليلى حسن', reason: 'المؤشرات بلا خط أساس، فلا يُعرف كم تحسّن.', version: 1 }], ...x });
const scores = Object.fromEntries(cap0.rubric.map((r) => [r.key, 2]));
export const appeal = (x = {}) => capstone({ past_returns: [], capstone: { ...cap0.capstone, status: 'accepted', score: 55, scores, submitted_at: AT }, grade_seen: 'g1',
  grade_wait: { kind: 'appeal', at: AT, waited_days: 9, waiting: { over: true, limit: 3 } },
  pass: { threshold: 60, below: true, score_line: 'درجة الوثيقة: 55 من 100', resubmit: {}, appeal: { status: 'open', reason: 'لم تُحتسب مؤشرات الفصل الثالث، وهي موثقة بمصدرها في الملحق.', at: AT } }, ...x });
export const final = (x = {}) => ({ success: true, program: { name: 'برنامج القائد المؤثر' }, past_returns: [], record: { status: 'pending', submitted_at: AT, adjust: { components: {} } }, approval: { yes: 0, need: 1 },
  live: { components: [{ key: 'book', label: 'الكتاب', source: 'كتاب القائد', weight: 20, auto: 78, reason: 'أنهى 9 من 12 فصلًا' }, { key: 'capstone', label: 'وثيقة المبادرة', source: 'تقييم الوثيقة', weight: 50, auto: 82, reason: 'درجة الوثيقة المعتمدة' }, { key: 'attend', label: 'الحضور', source: 'أوراق الحضور', weight: 30, auto: 90, reason: 'حضر 9 من 10 أيام' }],
    score: 84, auto_score: 84, coverage: 100, suggested: 'pass', decision: 'pass', config: { large_adjust: 15, approval: 'expert' } }, ...x });
export const payment = (x = {}) => ({ success: true, item_ar: 'إكمال البرنامج', held_seen: 'h1', participant: { id: 'p3', full_name: 'نورة سالم' }, timeline: [],
  payment: { id: 'pay3', participant_id: 'p3', item: 'program', amount_cents: 9900, currency: 'USD', status: 'expired', note: 'held: المبلغ 5000 أقل من 9900', mode: 'live', order_id: null, created_at: AT, admin_note: null, ...x } });
export const erasure = { success: true, ready: true, can_decide: true, last: null, blockers: [], timeline: [], participant: { id: 'p6', full_name: 'ماجد فهد' },
  counts: { assessments: 2, submissions: 1, capstones: 0, certificates: 1, payments: 1, requirements: 3, sessions: 4 },
  request: { id: 'e1', status: 'pending', created_at: AT, due_at: '2027-01-10T09:00:00Z', reason: 'انتهى البرنامج', days_left: 9, urgency: 'ok', status_ar: 'ينتظر قرارك', reminder_stage: 0 } };
const f360 = { success: true, ready: true, totals: {}, cycles: [{ id: 'f1', participant_id: 'p7', participant: 'ريم خالد', wave: 't1', status: 'approval', invited: 5, submitted: 0, counts: { manager: { invited: 1 }, peer: { invited: 3 }, report: { invited: 1 } } }] };

export const ITEMS = {
  capstone: item('capstone', 'وثيقة مبادرة', 'p1', 'سارة الأحمد', 'وثيقة المبادرة', 'capstones', 12),
  appeal: item('capstone_appeal', 'تظلّم من درجة', 'p2', 'عمر علي', 'تظلّم من الدرجة', 'capstones', 9),
  payment: item('payment_held', 'دفعة معلّقة', 'pay3', 'نورة سالم', 'إكمال البرنامج', 'payments', 1, { participant_id: 'p3' }),
  final: item('final', 'تقييم ختامي', 'p4', 'خالد المطيري', 'التقييم الختامي', 'participants', 2),
  f360: item('f360', 'قائمة مقيّمين', 'f1', 'ريم خالد', 'قائمة المقيّمين', 'impact', 1, { participant_id: 'p7' }),
  erasure: item('erasure', 'طلب حذف بيانات', 'e1', 'ماجد فهد', 'طلب حذف بيانات', 'participants', 5, { participant_id: 'p6', to: { tab: 'participants', id: 'p6' } }),
};
const DECIDE = /capstone-review|capstone-appeal|final-eval-vote|payment-held|f360-decide|erasure-(execute|decline|withdrawn)|review$|review-submission|card-action/;

/** @returns {Promise<{ sent: any[], calls: any[], state: { items: any[] }, reply: Record<string, any> }>} */
export async function decisionScene(page, items, { reply = {}, hash = '#/leaders/review?kind=capstone', role = 'admin' } = {}) {
  const s = { sent: [], calls: [], state: { items }, reply };
  const box = () => ({ success: true, total: s.state.items.length, late: 0, skipped: [], by_tab: {}, items: s.state.items, counts: s.state.items.reduce((c, i) => ({ ...c, [i.kind]: (c[i.kind] || 0) + 1 }), {}) });
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const { token: _t, idem: _i, ...b } = JSON.parse(route.request().postData() || '{}');
    s.calls.push(b);
    if (DECIDE.test(b.action)) s.sent.push(b);
    const own = s.reply[b.action];
    const std = { 'admin.inbox': box, 'admin.capstone': () => (b.participant_id === 'p2' ? appeal() : capstone()), 'admin.final-eval': final, 'admin.payment': () => payment(), 'admin.f360': () => f360, 'admin.erasure-get': () => erasure,
      'admin.capstone-review': () => ({ success: true, capstone: { status: 'accepted' } }), 'admin.capstone-appeal': () => ({ success: true, capstone: { status: 'accepted' } }), 'admin.final-eval-vote': () => ({ success: true, status: 'approved', approval: { yes: 1, need: 1 } }),
      'admin.payment-held': () => ({ success: true }), 'admin.f360-decide': () => ({ success: true }), 'admin.participants': () => ({ success: true, participants: [] }), 'admin.orgs': () => ({ success: true, orgs: [] }) }[b.action];
    await route.fulfill({ json: (await (typeof own === 'function' ? own(b, s) : own)) ?? std?.() ?? { success: false, message: 'غير متوقع' } });
  });
  await page.goto(BASE);
  await page.evaluate((r) => { sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: r }, ts: Date.now() })); localStorage.clear(); }, role);
  await page.goto(BASE + hash);
  await page.reload();
  return s;
}
