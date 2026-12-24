// ════════════════════════════════════════════════════════════════
// «رحلة البريد» في مركز البريد (تصور طابور القرار، المرحلة ج): القراءة، وعيّنات القوالب التي لا يستوردها core.ts
// ════════════════════════════════════════════════════════════════
// الفهرس الواحد mail-catalog.js، وهو نفسه الذي يصنّف به sendMail كل رسالة (mail_events.mail_type). هنا: عدّ سبعة أيام
// لكل نوع من السجل، والمفتاح الحي لكل نوع من مصادره (سياسة البريد المركزية، وإعداد طابور القرار، وإعداد «التوجيه»)،
// وعيّنات بريد الطابور وملخص النماذج والمبادرة تُلحق بمعرض القوالب (MAIL_GALLERY) فتظهر في «قوالب البريد» و«أرسل نسخة لي» أيضًا.
// قبل ترحيل النوع (20261204160100): العدّ null ويُقال ذلك، والباقي يعمل.
import { alertRows, db, mailTopicPolicy, MAIL_GALLERY } from './core.ts';
import { requireWrite } from './admin.ts';
import type { Admin } from './admin.ts';
import { mailGallery, mailSendTest } from './system.ts';
import { journeyView, tallyTypes } from './mail-catalog.js';
import { decisionMail, dqConfig } from './decision-queue.ts';
import { gateMail, modelDigestMail } from './model-digest.ts';
import { endPendingMail, submitReviewerMail } from './capstone.ts';
import { notifySettings } from '../_shared/notify-settings.ts';
import { SITES } from '../_shared/sites.js';
import { decisionPath } from './decision-form.js';
import { DQ_MAIL } from './decision-queue.js';
import { MODEL_DIGEST_SUBJECT } from './model-review.js';

// deno-lint-ignore no-explicit-any
type Row = any;
type GalleryItem = (typeof MAIL_GALLERY)[number];
const COUNT_DAYS = 7;
const COUNT_LIMIT = 20000;

// بيانات تجريبية كبقية المعرض: الدالة نفسها التي تُرسل
export const JOURNEY_GALLERY: GalleryItem[] = [
  { key: 'decision-queue', family: 'experts', label: 'بانتظار قرارك: البريد المجمّع للخبير', subject: DQ_MAIL.subject(3), html: () => decisionMail('د. خالد', { total: 3, by: { capstone: 1, card: 1, peer: 1 } }) },
  { key: 'card-gate', family: 'capstone', label: 'بطاقة مبادرة بانتظار اعتماد المستشار (فوري لكل عنصر)', subject: 'بطاقة مبادرة بانتظار اعتمادك: سارة', html: () => gateMail({ full_name: 'سارة' }, 'بطاقة المبادرة', { full_name: 'د. خالد' }) },
  { key: 'capstone-reviewer', family: 'capstone', label: 'وثيقة مبادرة بانتظار مراجعة المستشار (فوري لكل عنصر)', subject: 'وثيقة مبادرة بانتظار مراجعتك: سارة', html: () => submitReviewerMail('خالد', 'سارة', 'تقليص زمن المعاملة', false, `${SITES.leaders}${decisionPath('sample')}`) },
  { key: 'end-pending', family: 'capstone', label: 'وثيقة معلّقة بعد انتهاء الدفعة: للمستشار', subject: 'وثيقة مبادرة معلّقة بعد انتهاء الدفعة: سارة', html: () => endPendingMail('خالد', 'سارة', `${SITES.leaders}${decisionPath('sample')}`) },
  {
    key: 'model-digest', family: 'experts', label: 'ملخص النماذج اليومي للمستشار', subject: `${MODEL_DIGEST_SUBJECT} · 3`,
    html: () => modelDigestMail({ key: 'x', kind: 'advisor', reviewer: { full_name: 'د. خالد' }, total: 3, ids: [], participants: [{ id: 'a', name: 'سارة', count: 2, titles: ['خريطة الأثر', 'خطة الفريق'] }, { id: 'b', name: 'عبدالله', count: 1, titles: ['خريطة الأثر'] }] } as Row, { pending: 2 }),
  },
];

// المعرض كاملًا (للقوالب ولعيّنة النوع)، وأرسل نسخة لي بالقوالب نفسها
export const gallery = (b: Record<string, unknown> = {}) => mailGallery(JOURNEY_GALLERY, typeof b?.key === 'string' && b.key ? b.key : null);
export function sendTest(a: Admin, b: Record<string, unknown>) {
  requireWrite(a);
  return mailSendTest(a, b, JOURNEY_GALLERY);
}

// عدّ آخر سبعة أيام لكل نوع من سجل البريد (هذه الدالة وحدها: الفهرس فهرسها). تعذّره (العمود قبل ترحيله) null
async function counts(now = Date.now()) {
  const since = new Date(now - COUNT_DAYS * 864e5).toISOString();
  const { data, error } = await db.from('mail_events').select('mail_type, status').eq('source', 'leaders-api').gte('created_at', since).limit(COUNT_LIMIT);
  if (error) { console.error('mail journey counts:', error.message || error); return null; }
  return tallyTypes((data || []) as Row[]);
}

export async function mailJourney(_a: Admin) {
  const [c, dq, routing, rows] = await Promise.all([
    counts(),
    dqConfig().catch(() => null),
    notifySettings(db).catch(() => null),
    alertRows(),
  ]);
  const view = journeyView({
    counts: c,
    gallery: [...MAIL_GALLERY, ...JOURNEY_GALLERY].map((m) => ({ key: m.key, label: m.label })),
    ctx: { topicPolicy: (t: string) => mailTopicPolicy(t, rows), dq, routing },
  });
  return { success: true, days: COUNT_DAYS, ...view };
}
