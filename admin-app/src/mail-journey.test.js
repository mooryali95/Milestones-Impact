// «رحلة البريد» (طابور القرار، المرحلة ج، اعتمده المالك 2026-12-04): فهرس واحد لأنواع البريد يصنّف به الخادم كل رسالة،
// مربوط بمصادره (الفئات والأحداث وطابور القرار)، ومفتاح كل نوع محسوب منها لا منسوخ، والعرض يقرأ الفهرس نفسه، ونصوصه عربية بلا شرطات
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  journeyView, MAIL_AUDIENCE_AR, MAIL_LAYER_AR, MAIL_STAGE_KEYS, MAIL_STAGES, MAIL_TYPE_INDEX, MAIL_TYPES, mailTypeOf, mailTypeOfEvent, switchOf, tallyTypes,
} from '../../supabase/functions/leaders-api/mail-catalog.js';
import { MAIL_CATEGORIES } from '../../supabase/functions/leaders-api/labels.js';
import { DQ_KIND_KEYS, DQ_KINDS } from '../../supabase/functions/leaders-api/decision-queue.js';
import { EVENT_INDEX } from '../../supabase/functions/_shared/notify-routing.js';
import { MAIL_TABS, mailTab } from './screens/MailCenter.jsx';

const ROOT = join(__dirname, '../..');
const src = (p) => readFileSync(join(ROOT, p), 'utf8');
const PILOT = '00000000-0000-4000-8000-000000960050';

describe('الفهرس مربوط بمصادره', () => {
  it('المفاتيح فريدة وقصيرة، وكل جمهور ومرحلة وطبقة وفئة وحدث ونوع طابور مما يذكره موجود في مصدره', () => {
    const keys = MAIL_TYPES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of MAIL_TYPES) {
      expect(t.key.length).toBeLessThanOrEqual(40);
      expect(MAIL_AUDIENCE_AR[t.audience], t.key).toBeTruthy();
      expect(MAIL_LAYER_AR[t.layer], t.key).toBeTruthy();
      if (t.stage) expect(MAIL_STAGE_KEYS, t.key).toContain(t.stage);
      if (t.category) expect(MAIL_CATEGORIES[t.category], t.key).toBeTruthy();
      if (t.category) expect(t.audience, t.key).toBe(MAIL_CATEGORIES[t.category].audience);
      for (const e of t.events) expect(EVENT_INDEX[e], `${t.key}: ${e}`).toBeTruthy();
      if (t.dq) expect(DQ_KINDS[t.dq], t.key).toBeTruthy();
    }
  });
  it('كل نوع في طابور القرار له نوع بريد في الطابور، وكل نوع في الطابور يدل على نوعه فيه', () => {
    for (const k of DQ_KIND_KEYS) expect(MAIL_TYPES.some((t) => t.dq === k && t.layer === 'grouped'), k).toBe(true);
    for (const t of MAIL_TYPES.filter((x) => x.layer === 'grouped' && x.key !== 'decision-queue')) expect(t.dq, t.key).toBeTruthy();
  });
  it('النصوص عربية بلا شرطات', () => {
    const texts = [...MAIL_TYPES.flatMap((t) => [t.label, t.when]), ...MAIL_STAGES.flatMap((s) => [s.label, s.hint]), ...Object.values(MAIL_LAYER_AR)];
    for (const x of texts) expect(x, x).not.toMatch(/[—–]| - /);
  });
});

describe('التصنيف: سياق الرسالة كما يمرره sendMail', () => {
  const cases = [
    [{ kind: 'code', subject: 'رمز الدخول' }, 'code'],
    [{ kind: 'alert', subject: 'تنبيه' }, 'ops-alert'],
    [{ kind: 'notify', category: 'expert_work', ref: 'decision-queue:x' }, 'decision-queue'],
    [{ category: 'expert_work', noteRef: 'model:p1:m1', subject: 'بطاقة مبادرة بانتظار اعتمادك: سارة' }, 'card-review'],
    [{ category: 'expert_work', noteRef: 'capstone:p1', subject: 'وثيقة مبادرة بانتظار مراجعتك: سارة' }, 'capstone-review'],
    [{ category: 'expert_work', noteRef: 'capstone:p1', subject: 'وثيقة مبادرة معلّقة بعد انتهاء الدفعة: سارة' }, 'capstone-end-pending'],
    [{ category: 'expert_work', ref: 'participant:p1', noteRef: 'peer:9' }, 'peer-request'],
    [{ category: 'expert_work', ref: 'participant:p1', noteRef: 'f360:c1' }, 'f360-list'],
    [{ category: 'request', noteRef: 'rater-confirm:r1' }, 'rater-confirm'],
    [{ category: 'expert_work', noteRef: 'offer:o1', subject: 'طلب خدمة: كوتش' }, 'expert-offer'],
    [{ category: 'expert_digest', kind: 'notify', ref: 'model-digest:2026-12-04:x' }, 'expert-digest'],
    [{ category: 'ops', kind: 'notify', ref: 'model-digest:2026-12-04:team' }, 'admin-model-digest'],
    [{ category: 'expert_digest', ref: 'fallback-digest:2026-12-04' }, 'supervisor-digest'],
    [{ category: 'expert_work', kind: 'bulk', ref: 'b0e2' }, 'expert-sessions'],
    [{ category: 'expert_work', ref: 'cohort:c1', subject: 'كُلّفت في فريق الدفعة' }, 'expert-network'],
    [{ category: 'expert_work', subject: 'طلب رأي ثانٍ في وثيقة مبادرة' }, 'expert-work-other'],
    [{ category: 'essential', ref: 'participant:p1', subject: 'وصلنا دفعك' }, 'payment'],
    [{ category: 'essential', subject: 'دخول جديد إلى حسابك' }, 'account-security'],
    [{ category: 'essential', subject: 'استلمنا طلب حذف بياناتك' }, 'privacy-erasure'],
    [{ category: 'journey', subject: 'اعتُمد مسارك في برنامج القادة' }, 'track-approved'],
    [{ category: 'journey', subject: 'فُتح الفصل الختامي في وثيقة مبادرتك' }, 'closing'],
    [{ category: 'journey', subject: 'شهادة إتمامك بنجاح برنامج القادة' }, 'closing'],
    [{ category: 'journey', topic: 'capstone-notes', subject: 'ملاحظات المستشار على وثيقة مبادرتك' }, 'capstone-participant'],
    [{ category: 'journey', topic: 'review-returned', subject: 'ملاحظة من المستشار على رحلتك' }, 'work-review'],
    [{ category: 'sessions', kind: 'bulk', ref: 's1' }, 'sessions'],
    [{ category: 'reminders', kind: 'bulk', ref: 'participant:p1', topic: 'nudge' }, 'reminders'],
    [{ category: 'request', ref: 'rater:r1', subject: 'طلب تقدير من سارة' }, 'rater-request'],
    [{ category: 'request', subject: 'طلب تأييد مبادرة «س»' }, 'sponsor-request'],
    [{ category: 'request', topic: 'agreement-confirm', ref: 'agreement:p1' }, 'agreement-confirm'],
    [{ category: 'coord_work', ref: 'organization:o1' }, 'coord-work'],
    [{ category: 'coord_digest', kind: 'bulk' }, 'coord-weekly'],
    [{ category: 'ops', kind: 'notify', ref: 'digest:2026-12-04' }, 'admin-digest'],
    [{ category: 'ops', kind: 'bulk', ref: 'cohort-weekly:c1:12' }, 'cohort-weekly'],
    [{ category: 'ops', subject: 'تقرير الأسبوع: كل شيء على ما يرام' }, 'admin-weekly-health'],
    [{ category: 'ops', subject: 'دفعة جديدة' }, 'admin-notice'],
  ];
  it.each(cases)('%j ← %s', (x, want) => { expect(mailTypeOf(x)).toBe(want); });
  it('ما لا يعرفه الفهرس null، وبريد الإدارة عبر «التوجيه» نوعه من حدثه', () => {
    expect(mailTypeOf({ kind: 'notify', subject: 'x' })).toBe(null);
    expect(mailTypeOfEvent('card_team_review')).toBe('admin-initiative');
    expect(mailTypeOfEvent('capstone_end_pending')).toBe('admin-initiative');
    expect(mailTypeOfEvent('payment_mismatch')).toBe('admin-notice');
  });
});

describe('المفتاح من مصدره', () => {
  const T = MAIL_TYPE_INDEX;
  it('طابور القرار: مطفأ، ثم خبراء التجربة، ثم للجميع', () => {
    expect(switchOf(T['decision-queue'], {}).state).toBe('off');
    expect(switchOf(T['decision-queue'], { dq: { experts: [PILOT] } })).toMatchObject({ state: 'partial', where: 'routing' });
    expect(switchOf(T['decision-queue'], { dq: { enabled: true } }).state).toBe('on');
    expect(switchOf(T['card-review'], {}).label).toMatch(/فوري لكل عنصر/);
    expect(switchOf(T['card-review'], { dq: { experts: [PILOT] } }).label).toMatch(/خبراء التجربة \(1\)/);
  });
  it('بريد الإدارة عن المبادرة: مباشر حين يُطفأ مفتاحه، وبقنوات «التوجيه» حين يُفعَّل، والصف المطفأ كله مطفأ', () => {
    expect(switchOf(T['admin-initiative'], {}).label).toMatch(/بريد مباشر/);
    const on = switchOf(T['admin-initiative'], { dq: { admin_route: true } });
    expect(on.state).toBe('on');
    expect(on.label).toMatch(/Slack/);
    const none = { email: false, slack: false, digest: false };
    const rows = Object.fromEntries(T['admin-initiative'].events.map((e) => [e, none]));
    expect(switchOf(T['admin-initiative'], { dq: { admin_route: true }, routing: { preset: 'balanced', rows } }).state).toBe('off');
  });
  it('سياسة البريد المركزية، والفئة القابلة للكتم، والمقفلة', () => {
    expect(switchOf(T['platform-only']).state).toBe('off');
    // موضوعاه بلا بريد وما عداهما من رسائل النوع يصل، فجزئي يسمّيهما لا «مطفأ»
    expect(switchOf(T['work-review'], { topicPolicy: () => 'platform' })).toMatchObject({ state: 'partial', label: expect.stringContaining('نموذج أُعيد إليه بملاحظة') });
    expect(switchOf(T.observation, { topicPolicy: () => 'platform' }).state).toBe('off');
    expect(switchOf(T['work-review'], { topicPolicy: () => 'send' })).toMatchObject({ state: 'on', where: 'messages' });
    expect(switchOf(T.payment)).toMatchObject({ state: 'on', where: null, label: 'يصل دائمًا' });
  });
});

describe('العرض', () => {
  it('الأنواع بعدّها وعيّناتها من المعرض المعطى، والمراحل بأنواعها لكل جمهور، وغير المصنّف خارج الفهرس', () => {
    const v = journeyView({
      counts: tallyTypes([{ mail_type: 'decision-queue', status: 'sent' }, { mail_type: 'decision-queue', status: 'blocked' }, { mail_type: null, status: 'sent' }, { mail_type: 'test', status: 'sent' }]),
      gallery: [{ key: 'decision-queue', label: 'المجمّع' }, { key: 'signin', label: 'رمز' }],
      ctx: {},
    });
    const by = Object.fromEntries(v.types.map((t) => [t.key, t]));
    expect([by['decision-queue'].sent7, by['decision-queue'].lost7, by.payment.sent7]).toEqual([1, 1, 0]);
    expect(by['decision-queue'].samples).toEqual([{ key: 'decision-queue', label: 'المجمّع' }]);
    expect(by.code.samples.map((s) => s.key)).toEqual(['signin']);
    expect(v.unclassified7).toBe(1);
    const cap = v.stages.find((s) => s.key === 'capstone');
    expect(cap.lanes.expert).toEqual(expect.arrayContaining(['card-review', 'capstone-review']));
    expect(cap.lanes.ops).toContain('admin-initiative');
    expect(v.stages.map((s) => s.key)).toEqual(MAIL_STAGE_KEYS);
  });
  it('قبل الترحيل: لا عدّ، ويُقال', () => {
    const v = journeyView({ counts: null });
    expect(v.counts_ready).toBe(false);
    expect(v.types.every((t) => t.sent7 === null)).toBe(true);
    expect(v.unclassified7).toBe(null);
  });
});

describe('الربط في الدالة واللوحة', () => {
  it('sendMail وتفريغ الطابور يكتبان النوع من الفهرس نفسه، والتجربة بنوعها', () => {
    const core = src('supabase/functions/leaders-api/core.ts');
    expect(core).toMatch(/const mailType = type \?\? mailTypeOf\(\{ kind, category, topic, ref, noteRef, subject \}\);/);
    // المؤجل في الطابور يحمل نوعه كما صنّفه sendMail قبل التأجيل، والاستنتاج عند الإرسال لما سبق الترحيل
    expect(core).toMatch(/enqueueMail\(to, subject, html, ref, kind, r\.reason, expiresAt, attachments, headers, mailId, mailType\)/);
    expect(core).toMatch(/mailType: m\.mail_type \?\? mailTypeOf\(\{ kind: m\.kind, ref: m\.ref, subject: m\.subject \}\)/);
    expect(src('supabase/functions/leaders-api/mail-center.ts')).toMatch(/mailType: m\.mail_type \?\? mailTypeOf\(/);
    expect(src('supabase/functions/leaders-api/system.ts')).toMatch(/type: TEST_MAIL_TYPE/);
    expect(src('supabase/functions/leaders-api/notify.ts')).toMatch(/type: mailTypeOfEvent\(event\)/);
    expect(src('supabase/functions/leaders-api/index.ts')).toMatch(/'admin\.mail-journey': \(a\) => MJ\.mailJourney\(a\)/);
  });
  it('تبويب «رحلة البريد» في مركز البريد برابطه، والعرض يقرأ الفهرس نفسه', () => {
    expect(MAIL_TABS.map(([k]) => k)).toEqual(['status', 'lost', 'journey', 'send']);
    expect(mailTab('journey')).toBe('journey');
    // «قواعد التنبيهات» صفحة برابطها القديم ولها تبويباتها، وليست تبويبًا في البريد
    for (const k of ['routing', 'routing-people', 'routing-experts']) expect(mailTab(k)).toBe(k);
    expect(mailTab('lost')).toBe('lost');
    expect(mailTab(null)).toBe('status');
    expect(src('admin-app/src/screens/MailJourney.jsx')).toMatch(/from '\.\.\/\.\.\/\.\.\/supabase\/functions\/leaders-api\/mail-catalog\.js'/);
  });
});
