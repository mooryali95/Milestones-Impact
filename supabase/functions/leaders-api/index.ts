// ════════════════════════════════════════════════════════════════
// leaders-api — دالة الحافة لتطبيق القادة (leaders.sunkvalue.com)
// ════════════════════════════════════════════════════════════════
// نفس منهجية user-api في المصفوفة: كل الطلبات POST بجسم JSON فيه
// action، والجلسة توكن داخل الجسم يُتحقق منه على الخادم. لا وصول
// مباشر للجداول من المتصفح؛ مخطط leaders مغلق إلا لـ service_role.
//
// الإجراءات:
//   مفتوحة:   client.event (أحداث الإخفاق من جهة العميل) · pdf.ticket (تذكرة PDF لأي جلسة صالحة، تُفحص داخله) · cert.verify · public.get (صفحة القائد العامة) · doc.verify (التحقق العام من وثيقة مبادرة معتمدة ببصمتها) · rater.get · rater.submit (برابط المقيّم) · sponsor.get · sponsor.submit (برابط الراعي) · share.get · share.note (برابط المشاركة) · outcome.get · outcome.submit (تأكيد الراعي لأثر المبادرة) · agreement.get · agreement.confirm (تأكيد المدير لاتفاق التعلم) · expert.apply (طلب انضمام خبير) · offer.get · offer.respond (برابط عرض الخبير) · cron.expert-offers (بسرّ المجدول) · auth.start · auth.verify · auth.google · auth.role-handoff · org.info · cron.reminders (بسرّ المجدول) · passkey.auth-options · passkey.auth-verify · workshop.scan (إيصال مسح رمز الحضور قبل الدخول)
//   للمشارك:  me · org.logo · logout · sessions.list · sessions.revoke · profile.save · upload.url · cv.attach
//             assessment.get · assessment.answer · assessment.submit
//             requirement.update · passkey.register-options · passkey.register-verify · passkey.list · passkey.remove · passkey.dismiss
//             handbook.toc · handbook.search · handbook.chapter · handbook.complete · handbook.export · models.list · models.get · models.save · lab.list · lab.start · lab.answer · lab.draft · lab.hint · lab.check · achievements · certificate
//             handbook.ping · video.ping · content.ping · content.open · workshop.checkin (بالرمز أو الإيصال أو الأرقام الستة) · workshop.join · coaching.instant (الأنشطة الموثقة)
//             impact.mine · rater.invite · rater.revoke (القياس البعدي ومقيّموه؛ الدعوة والإلغاء مع مفتاح 360)
//             f360.mine · f360.start · f360.self · f360.nominate · f360.remove · f360.submit · f360.report · f360.plan (تقييم 360 للتطوير)
//             capstone.get · capstone.summary · capstone.submit · capstone.doc · capstone.options · capstone.journey (مشروع التخرج، وقرار رمز التحقق، ومسيرة الوثيقة)
//             capstone.shares · capstone.share-create · capstone.share-update · capstone.share-revoke · capstone.note-mark (المشاركة برابط وملاحظات القراء)
//             tracking.get · tracking.save (متابعة تنفيذ المبادرة وأثرها بعد اعتمادها)
//   للمنسق:   coord.me · coord.dashboard · coord.capstone · coord.logout (والدخول: coord.auth-start · coord.auth-verify)
//   للإدارة:  admin.* بتوكن جلسة لوحة الإدارة نفسها (admin-api)
import { freshScope, withSharedReads } from './batch-reads.ts';
import { DEFERRED, preloadOf, withDeadline } from './preload-deadline.js';
import { alertOps, carryoverAlert, clientIp, CONFIG, db, drainMailQueue, Fail, missedAlerts, must, preflight, reply, requireConsent, secretEquals, stuckQueueAlert, unsubscribeRequest } from './core.ts';
import { slackHello } from '../_shared/slack.ts';
import { CONSENT_GATED, consentState, CONTACT_EMAIL } from './labels.js';
import { approvalOf, inProgram, journeyApproved, PLACEMENT_COLS } from './logic.js';
import * as P from './participant.ts';
import * as AT from './action-timing.ts';
import * as DC from './db-count.ts';
import * as TL from './tools.ts';
import * as MS from './messages.ts';
import * as TH from './track-history.ts';
import * as K from './passkeys.ts';
import * as A from './admin.ts';
import * as DUP from './duplicates.ts';
import * as C from './coordinator.ts';
import * as Z from './certificates.ts';
import * as V from './activities.ts';
import * as CG from './coaching-groups.ts';
import * as BN from './book-notes.ts';
import * as ND from './nadwa-days.ts';
import * as I from './impact.ts';
import * as G from './programs.ts';
import * as CP from './cohort-plan.ts';
import * as F from './final.ts';
import * as CS from './capstone-settings.ts';
import * as KT from './katon.ts';
import * as H from './hall.ts';
import * as D from './demo.ts';
import { DEMO_NOT_REAL_AR } from './demo-stage.js';
import * as S from './system.ts';
import * as L from './lab.ts';
import * as X from './capstone.ts';
import * as CRO from './card-reopen.ts';
import * as CBK from './capstone-bulk.ts';
import * as IL from './initiative-list.ts';
import { invalidateListCache } from './list-cache.ts';
// أفعال القائمة والتنزيل: قراءة لا تفرغ الذاكرة (التنزيل يكتب سطر تدقيقه وحده)
const LIST_READS = new Set(['admin.capstones', 'admin.capstones-export', 'xp.capstones', 'xp.capstones-export', 'admin.docs-bundle']);
import * as T from './tracking.ts';
import * as LA from './agreement-confirm.ts';
import * as SH from './share.ts';
import * as E from './experts.ts';
import { pdfTicketAny } from './pdf-ticket.ts';
import * as Y from './payments.ts';
import * as R from './sponsor.ts';
import { switchTo } from './switch.ts';
import * as DS from './door-sessions.ts';
import * as RH from './role-handoff.ts';
import * as V2 from './advisor.ts';
import * as SO from './capstone-second.ts';
import * as SV from './supervisor.ts';
import * as PR from './peer.ts';
import * as FL from './file.ts';
import * as SU from './sus.ts';
import * as ECO from './eco.ts';
import * as ECOPLAN from './eco-plan.ts';
import * as PV from './privacy.ts';
import * as ER from './erasure.ts';
import * as TM from './team.ts';
import * as ST from './settings.ts';
import * as FB from './feedback360.ts';
import * as OB from './observations.ts';
import * as IN from './insight.ts';
import * as VS from './visibility.ts';
import * as CB from './cohort-brand.ts';
import * as MC from './mail-center.ts';
import * as MD from './mail-delivery.ts';
import * as NC from './notify-center.ts';
import * as MJ from './mail-journey.ts';
import * as BC from './broadcast.ts';
import * as AG from './agent-admin.ts';
import * as MB from './master-book.ts';
import * as DG from './digest.ts';
import * as BP from './book-proposals.ts';
import * as BR from './book-release.ts';
import * as NU from './nudges.ts';
import * as SCD from './scorecard.ts';
import * as CT from './contact.ts';
import * as FT from './features.ts';
import * as NB from './nudge-banner.ts';
import * as GU from './guide.ts';
import * as GE from './guide-eval.ts';
import * as GA from './guide-admin.ts';
import * as GB from './guide-answers.ts';
import * as TD from './today-desk.ts';
import * as PT from './progress-table.ts';
import * as CV from './cohort-visits.ts';
import * as FU from './followups.ts';
import * as CU from './cohort-pulse.ts';
import * as CX from './cohort-export.ts';
import * as PX from './participants-export.ts';
import * as CM from './commitments.ts';
import * as CTH from './coach-thread.ts';
import * as GT from './guide-transcripts.ts';
import { bookAccess } from './master-book.js';
import * as IK from './idempotency.ts';
import { stillWaiting } from './queue-guard.ts';
import * as CE from './client-events.ts';
import * as SC from './sponsor-codes.ts';
import * as PJ from './panel-judge.ts';
import * as AE from './account-emails.ts';
import * as CI from './cohort-intake.ts';
import * as PP from './public-profile.ts';
import * as CF from './calendar-feed.ts';
import * as PU from './sprint-pulse.ts';
import * as LP from './level-proofs.ts';
import { notOwn, ownHeld, submissionOwner } from './own-work.ts';
import { cleanBuild } from '../_shared/client-events.js';
import { clientLevelOf, needsUpdate } from '../_shared/client-compat.js';
import { contactForRole } from '../_shared/contact-mask.js';
import { isReadAction } from '../_shared/action-kinds.js';

type Body = Record<string, any>;

const open: Record<string, (b: Body, ctx: any) => Promise<unknown>> = {
  'auth.start': P.authStart,
  'auth.verify': P.authVerify,
  'auth.google': P.authGoogle,
  // التسليم من شاشة دخول المشارك إلى لوحة الخبير أو الجهة بالإثبات نفسه، دون دخول ثانٍ (role-handoff.ts)
  'auth.role-handoff': RH.roleHandoff,
  // استبدال تذكرة العبور تطلبه الأداة المقصودة بلا جلسة: التذكرة نفسها الإثبات (eco.ts)
  'eco.redeem': (b) => ECO.redeem(b),
  // عنوان أداة من سجل المنظومة، تسأله الوجهة لتعيد متصفحها إلى المصدر بطلب العبور (eco.ts · origin)
  // لمن التذكرة؟ تسأله الوجهة بتذكرتها وجلستها القائمة، ولا تُحرق التذكرة (eco.ts · whose)
  'eco.whose': (b) => ECO.whose(b),
  'eco.origin': (b) => ECO.origin(b),
  // القادم من أداة إلى القادة: إثبات هوية معتم للمقارنة وتعبئة البريد وحدهما، لا دخول به (eco.ts · from)
  'eco.from': (b) => ECO.from(b),
  // من داخل أداة: الإثبات جلسة دخولها نفسها، يتحقق منها الخادم (eco.ts · toolUser)
  'eco.tool.state': (b) => ECO.toolState(b),
  'eco.tool.join': (b) => ECO.toolJoin(b),
  'eco.tool.ticket': (b) => ECO.toolTicket(b),
  // «حوّل مبادرتك إلى خطة»: المخطِّط يطلب البذرة ثم يسجّل رقم الخطة، بجلسة دخوله (eco-plan.ts). مغلق بـECO_PLAN
  'eco.tool.plan-seed': (b) => ECOPLAN.toolSeed(b),
  'eco.tool.plan-link': (b) => ECOPLAN.toolLink(b),
  'org.info': (b, ctx) => P.orgInfo(b, ctx),
  // تذكرة PDF للجلسة أيًّا كان صاحبها (pdfTicketAny): الجلسة تُفحص داخلها لا في الموزع
  'pdf.ticket': (b) => pdfTicketAny(b.token),
  // مسبار المراقبة وفحص ما بعد النشر: طلب حقيقي يمر بالقاعدة
  'system.ping': () => S.ping(),
  // أحداث الإخفاق من جهة العميل (المرحلة 4): بلا جلسة، بسقف حجم وحد معدل لكل شبكة ببصمتها (client-events.ts)
  'client.event': (b, ctx) => CE.record(b, ctx),
  // التذكير الأسبوعي للمشاركين، ثم ملخص الجهات لمنسقيها، ثم تقرير الصحة للمالك، في التشغيلة نفسها
  'cron.reminders': async (b) => {
    const r: any = await A.reminders(b);
    // تذكير الرعاة قبل انتهاء روابطهم، وعدّ المنتهي لتقرير الأسبوع (تصور المرحلة 2، 2.3): المجدول الأسبوعي نفسه، لا مجدول ثانٍ
    const sponsors: any = await X.sponsorReminders().catch((e) => ({ reminded: 0, expired: 0, error: String(e?.message || e) }));
    // تذكير الأسبوعين لالتزامات ما بعد الورش (تصور المرحلة 3، 3.2): مرة واحدة لكل التزام
    // فتح الفصلين الختاميين للتأسيسي (م2): تنبيه وبريد واحد لكل مشارك
    // المقيَّمة دون العتبة تُعتمد بدرجتها بعد انقضاء نافذة إعادة التقديم (قرار المالك 2026-12-02، الخيار الأول)
    const held: any = await X.settleHeldAccepted().catch((e) => ({ approved: 0, error: String(e?.message || e) }));
    // وثيقة «معتمدة» بلا لقطة من عطل سابق تُكمَل توابعها (تصور قرار الشهادة، المرحلة 1، DB-N03)
    const repair: any = await X.repairHalfApproved().catch((e) => ({ repaired: 0, error: String(e?.message || e) }));
    const closing: any = await X.closingOpenings().catch((e) => ({ sent: 0, error: String(e?.message || e) }));
    const commitments: any = await CM.reminders().catch((e) => ({ sent: 0, error: String(e?.message || e) }));
    return { ...r, commitments, closing, held, repair, tracking: await T.reminders().catch((e) => ({ sent: 0, error: String(e?.message || e) })), sponsors, coordinator_reports: await C.weeklyReports(), health: await S.weeklyHealth({ sponsorExpired: sponsors.expired || 0 }).catch((e) => ({ sent: false, reason: String(e?.message || e) })),
      // تنظيف دوري: رموز الدخول والجلسات المنتهية وسجلات التحقق وعناوين IP بعد 90 يومًا
      purge: await S.purge().catch((e) => ({ error: String(e?.message || e) })),
      // والملفات اليتيمة في المخزن الخاص بعد 48 ساعة (orphan-files.ts): تعذّر القراءة يوقف الحذف كله
      orphan_files: await (await import('./orphan-files.ts')).sweepOrphans().catch((e) => ({ removed: 0, error: String(e?.message || e) })) };
  },
  'coord.auth-start': C.authStart,
  'coord.auth-verify': C.authVerify,
  'passkey.auth-options': () => K.authOptions(),
  'passkey.auth-verify': K.authVerify,
  // مسح رمز الحضور قبل الدخول (W1): إيصال موقّع بلا بيانات شخصية يُستهلك بـworkshop.checkin بعد الدخول، بحد معدل في activities.ts
  'workshop.scan': (b, ctx) => V.workshopScan(b, ctx),
  // رابط تجربة حساب العرض (demo.ts): يفتح جلسة مشارك لحساب العرض وحده، بحد معدل لمحاولات الرمز من كل شبكة
  'demo.link-open': (b, ctx) => D.linkOpen(b, ctx),
  'cert.verify': Z.verify,
  // «صفحة القائد» العامة /p/<المعرّف> (public-profile.ts): قائمة بيضاء وحد معدل ببصمة العنوان، وحساب العرض لا صفحة له
  'public.get': (b, ctx) => PP.get(b, ctx),
  // التحقق العام من وثيقة مبادرة معتمدة ببصمتها (رمز QR في صفحة اعتمادها)، بحد معدل لكل عنوان (capstone.ts verifyDoc)
  'doc.verify': (b, ctx) => X.verifyDoc(b, ctx),
  'rater.get': I.raterGet,
  'rater.submit': I.raterSubmit,
  'sponsor.get': X.sponsorGet,
  'sponsor.submit': X.sponsorSubmit,
  // مشاركة وثيقة المبادرة برابط خاص (share.ts): القراءة، وملاحظة القارئ إن فتحها صاحب الوثيقة
  'share.get': SH.get,
  'share.note': (b, ctx) => SH.note(b, ctx),
  'outcome.get': T.verifyGet,
  'outcome.submit': T.verifySubmit,
  // تأكيد المدير لاتفاق التعلم برابطه (agreement-confirm.ts): اختياري، نقرة واحدة بلا دخول
  'agreement.get': LA.publicGet,
  'agreement.confirm': LA.publicConfirm,
  'expert.apply': E.apply,
  'offer.get': E.offerGet,
  'offer.respond': E.offerRespond,
  // كل ساعة: يُفرَّغ طابور البريد أولًا، ثم تنتقل العروض المنتهية للتالي، ثم التذكيرات.
  // التفريغ قبل ما يولّده المسح من بريد: ما اتسعت له حصة اليوم (من 03:00 بالرياض، وفي تفريغ المساء من 22:17) يأخذه الأقدم انتظارًا قبل الجديد، فلا
  // يسبق تذكير هذه الساعة إشعارًا ينتظر منذ أمس (وعليه يُبنى الموعد المتوقع في مركز البريد، queueEta). سر المجدول يُتحقق منه قبل كل شيء
  'cron.expert-offers': async (b) => {
    if (!secretEquals(b.secret, CONFIG.cronSecret)) throw new Fail('غير مصرّح', 403, 'forbidden');
    // قفل وسجل (المرحلة 0، action-timing.ts guarded): تشغيل سابق ما زال جاريًا يُتخطى هذا فلا يتداخلان، وكل تشغيل يُسجَّل بما فشل
    // من خطواته. خطوة فشلت في تشغيلين متتاليين يُنبَّه لها مرة. وتعذّر السجل نفسه لا يوقف المهمة
    return await AT.guarded('hourly', 'cron.expert-offers', async () => {
    // بريد ميزة مخفية (360) يُمسك في الطابور حتى تُظهَر (FT.heldMail). تعذّر حسابه يؤجل التفريغ ساعة ولا يرسل ما يجب إمساكه
    const hold = await FT.heldMail().catch((e) => { console.error('held mail', e); return null; });
    // وبريد ورشة خُزّن بملاحظة القاعة ثم أُخفيت: يخرج بملاحظة عامة (FT.mailRewrite)
    const rewrite = await FT.mailRewrite().catch((e) => { console.error('mail rewrite', e); return null; });
    const mail_queue = hold && rewrite ? await drainMailQueue(40, hold, rewrite).catch((e) => ({ sent: 0, error: String(e?.message || e) })) : { sent: 0, deferred: true };
    // كل خطوة بحارسها: خطوة ترمي لا توقف ما بعدها (الملخص اليومي آخرها، فلا يتأخر ساعة بعطل في غيره)
    const sweeps = { ...(await E.sweepOffers(b).catch((e) => ({ offers_error: String(e?.message || e) }))),
      session_reminders: await V.sessionReminders().catch((e) => ({ error: String(e?.message || e) })), workshop_reminders: await V.workshopReminders().catch((e) => ({ error: String(e?.message || e) })),
      // P-05: تذكير الموقّع الواحد قبل انقضاء مهلة غيابه بيومين (ساعيًا، فلا يفوت حده)
      final_sign_reminders: await (await import('./final.ts')).finalSignReminders().catch((e) => ({ sent: 0, error: String(e?.message || e) })),
      // «أرسل تنبيهًا»: ما انقطع إرساله في منتصفه يُكمل لمن لم يصله (broadcast.ts)
      broadcasts: await BC.resumeStale().catch((e) => ({ resumed: 0, error: String(e?.message || e) })),
      // حالة تسليم ما خرج، ومنها العناوين المرتدة (mail-delivery.ts)
      mail_delivery: await MD.deliverySweep().catch((e) => ({ checked: 0, error: String(e?.message || e) })),
      pay_reminders: await Y.payReminders().catch((e) => ({ sent: 0, error: String(e?.message || e) })),
      pay_expired: await Y.expireAbandoned().catch((e) => ({ expired: 0, error: String(e?.message || e) })),
      // تقييم 360: التذكير في أيامه المضبوطة، والإغلاق عند انقضاء النافذة وإبلاغ المستشار
      feedback360: await FB.sweep().catch((e) => ({ reminded: 0, closed: 0, error: String(e?.message || e) })),
      // المساعد الذكي: إيقاف آلي عند انحراف ردود آخر 24 ساعة (المرحلة ج)
      guide_watch: await (await import('./guide-watch.ts')).guideWatch().catch((e) => ({ error: String(e?.message || e) })),
      // ومراجعة الأسبوع في Slack صباح الأحد، أعداد بلا نص (المرحلة د3)
      guide_weekly: await (await import('./guide-watch.ts')).guideWeekly().catch((e) => ({ error: String(e?.message || e) })),
      // بداية إخفاء مقيّمي الأثر مع 360: علامة واحدة في أول تشغيل بعد النشر (feedback360.ts impactPausedSince)
      impact_pause_mark: await FB.markImpactPause().catch((e) => ({ error: String(e?.message || e) })),
      // وثيقة مبادرة مرسلة لم تُقيَّم عند انتهاء الدفعة: تنبيه واحد للمستشار وفريق البرنامج (capstone.ts endPendingAlerts)
      // خط الأساس التلقائي: من سلّم ولا خط له (تعذّر التجميد عند التسليم، أو سبق الميزة) يُجمَّد من أقدم نسخة محفوظة، 50 في التشغيل
      capstone_baselines: await X.ensureBaselines({ limit: 50 }).catch((e) => ({ error: String(e?.message || e) })),
      capstone_end_pending: await X.endPendingAlerts().catch((e) => ({ sent: 0, error: String(e?.message || e) })),
      // لجنة التحكيم: سُلّم عدم التوقف لكل مبادرة مسندة، وتنظيف العضويات المرفوضة (panel.ts tick). بلا جداول: تخطٍّ
      judging_panel: await (await import('./panel.ts')).tick().catch((e) => ({ error: String(e?.message || e) })),
      // البريد المجمّع لما ينتظر القرار (decision-queue.ts، المرحلة أ): بعد ما يولّده المسح من عناصر «ينتظرك» في الساعة نفسها
      decision_queue: await (await import('./decision-queue.ts')).decisionSweep().catch((e) => ({ sent: 0, error: String(e?.message || e) })),
      // سقف جامع الزيارات (T-27): تنبيه الدقيقة وتنبيه اليوم، أعداد وحدها (edge-cap.ts)
      edge_cap: await (await import('./edge-cap.ts')).edgeCapAlert().catch((e) => ({ error: String(e?.message || e) })),
      // طلبات الحذف: تذكير المالك قبل 10 أيام وقبل 3 ويوم المهلة ثم يوميًا بعد التأخر (erasure.ts remindSweep)
      contract_alerts: await (await import('./contract-alerts.ts')).contractSweep().catch((e) => ({ alerted: 0, error: String(e?.message || e) })),
      erasure_reminders: await ER.remindSweep().catch((e) => ({ reminded: 0, error: String(e?.message || e) })) };
    return {
      ...sweeps, mail_queue,
      ...(hold && rewrite ? {
        // ما بقي في الطابور أكثر من ست ساعات لغير الحصة بعد التفريغ والمسح: تنبيه واحد، ولكل رسالة مرة
        mail_stuck: await stuckQueueAlert(hold).catch((e) => ({ alerted: 0, error: String(e?.message || e) })),
        // وما ينتظر الحصة يُرحَّل إلى الغد آليًّا: سطر واحد في اليوم للمالك بعدده وموعد فراغه المتوقع
        mail_carryover: await carryoverAlert(hold).catch((e) => ({ alerted: false, error: String(e?.message || e) })),
      } : { mail_stuck: { alerted: 0, deferred: true }, mail_carryover: { alerted: false, deferred: true } }),
      // تنبيهات لم تصل أي قناة في وقتها: رسالة واحدة بها كلها، وتُعاد كل ساعة حتى تصل
      missed_alerts: await missedAlerts().catch((e) => ({ pending: null, sent: 0, error: String(e?.message || e) })),
      // رسالة الربط في سلاك مرة واحدة بعد ضبط البوت (slack.ts slackHello)
      slack_hello: await slackHello(db).catch((e) => { console.error('slack hello', e); return 'failed' as const; }),
      // الملخص اليومي لإشعارات الإدارة: مرة في اليوم في أول تشغيل بعد 9:00 بالرياض (المهمة في الدقيقة 17، فنحو 9:17)، لا يُنشر فارغًا، وبريد واحد بدله إن لم يصل Slack
      daily_digest: await DG.dailyDigest().catch((e) => ({ due: true, error: String(e?.message || e) })),
      // تذكير واحد قبل مهلة الرد على طلب التواصل بساعة عمل (contact-due.ts)
      contact_due: await (await import('./contact-due.ts')).contactDueSweep().catch((e) => ({ due: 0, sent: false, error: String(e?.message || e) })),
      // ملخص مراجعي النماذج (model-digest.ts): مرة في اليوم في أول تشغيل بعد 8:00 بالرياض (نحو 8:17)، لكل مستشار بمشاركيه ولفريق
      // البرنامج بمن لا مستشار له. بديل بريد كل تسليم؛ وبطاقة المبادرة وحدها تُبلَّغ فور تسليمها
      model_digest: await (await import('./model-digest.ts')).modelDigest().catch((e) => ({ due: true, error: String(e?.message || e) })),
      // ملخص المشرف الافتراضي (الميزة 2): من تحت إشرافه وبطاقاتهم، مرة في اليوم بالموعد نفسه
      fallback_digest: await (await import('./model-digest.ts')).fallbackDigest().catch((e) => ({ due: true, error: String(e?.message || e) })),
      // البريد اليومي الواحد للخبير (المرحلة 2): بعد ملخص النماذج، ومفتاحه CONFIG.expertDaily
      expert_daily: await (await import('./expert-daily.ts')).expertDaily().catch((e) => ({ due: true, error: String(e?.message || e) })),
      // لقطة الدفعات الجارية (cohort-pulse.ts): مرة في يوم UTC لكل دفعة، أعداد وحدها. قرب آخر الخطوات لأنها ثقيلة (رحلة كل عضو)، وبعدها الرأي الآلي وحده،
      // فإن طالت لم تؤخر ما قبلها، وما لم يُلتقط يُلتقط في الساعة التالية. والملخص اليومي يقرأ سطره مما التُقط قبله
      cohort_snapshots: await CU.cohortSnapshots().catch((e) => ({ taken: 0, error: String(e?.message || e) })),
      // الملخص الأسبوعي لكل دفعة جارية: يستحق الأحد 9:00 بالرياض، ويُعاد كل ساعة حتى 48 ساعة إن ضاقت حصة البريد
      cohort_weekly: await CU.cohortWeekly().catch((e) => ({ due: true, error: String(e?.message || e) })),
      // الرأي الآلي المقترح للمراجع (الوثيقة الحية، المرحلة الثالثة): ما فات من الآراء، ثم ما بقي من اختبار توافق جارٍ (capstone-ai.ts aiSweep).
      // آخر الخطوات (تدقيق 2026-12-05): استدعاء النموذج أطول ما في المهمة، فلا يؤخر ما قبله ولا يُسقطه إن طال أو قُطعت المهمة
      capstone_ai: await (await import('./capstone-ai.ts')).aiSweep().catch((e) => ({ error: String(e?.message || e) })),
    };
    });
  },
  'xp.auth-start': E.portalStart,
  'xp.auth-verify': E.portalVerify,
  'xp.auth-google': E.portalGoogle,
};

// ما لا يحتاج حقًا: الحساب والملف والدفع نفسه. القياس المبدئي بحقه، وكل ما سواه بحق البرنامج
const PAY_FREE = new Set(['me', 'me.calendar-link', 'me.calendar-link-set', 'org.logo', 'me.sponsor-code', 'org.visibility', 'logout', 'sessions.list', 'sessions.revoke', 'profile.save', 'profile.confirm-name',
  'me.privacy', 'me.notice-ack', 'me.nudge-seen', 'me.messages', 'me.messages-read', 'me.mail-prefs', 'me.export', 'me.erase-request', 'upload.url', 'cv.attach', 'passkey.register-options', 'passkey.register-verify', 'passkey.list', 'passkey.remove', 'passkey.dismiss', 'pay.access', 'pay.checkout', 'sponsor.request', 'sponsor.cancel', 'me.switch',
  'sus.state', 'sus.submit', 'eco.state', 'eco.plan.state', 'eco.join', 'eco.leave', 'eco.ticket', 'eco.from.me', 'public.state', 'public.set', 'demo.fill-profile', 'demo.fill-assessment', 'demo.skip-stage', 'demo.open-all', 'demo.certificate-preview', 'demo.restart', 'demo.set-level', 'ratings.pending', 'consent.accept', 'org.share-consent',
  // الحضور في القاعة لا تمنعه بوابة الدفع (W1): من حضر حضر، وحقه في البرنامج يُسوّى في مكانه. وworkshop.scan مفتوح أصلًا
  'workshop.checkin', 'workshop.ask']);
// حساب العرض لا يُرسل بريدًا لأحد ولا يشغل خبيرًا حقيقيًا ولا يفتح دفعًا: هذه الإجراءات له مغلقة
// ورابطه يُعرض على شاشة: لا يدخل القاعة الحية الحقيقية، ولا يرفع ملفات، ولا يسجّل مفتاح مرور، ولا يبدّل إلى دور آخر (M5)
// ورابط الجلسة عن بعد يُعرض على شاشة الورشة، ورمز الجهة يربطه بجهة حقيقية، وتقييم 360 يفتح دورة ترشيح (P1-04)
const DEMO_BLOCKED = new Set(['me.calendar-link-set', 'proof.save', 'proof.submit', 'proof.offer', 'proof.object', 'sprint.pulse-save', 'guide.ask', 'experts.choose', 'rater.invite', 'f360.nominate', 'f360.submit', 'coaching.instant', 'sponsor.request', 'pay.checkout',
  'hall.join', 'hall.hand', 'hall.pick', 'upload.url', 'cv.attach', 'passkey.register-options', 'passkey.register-verify', 'passkey.remove', 'me.switch', 'me.erase-request',
  'workshop.join', 'workshop.ask', 'me.sponsor-code', 'f360.start', 'capstone.share-create', 'public.set', 'eco.join', 'eco.leave', 'eco.ticket', 'agreement.invite']);
// وما سواه مفتوح لحساب العرض بقرار لا بسهو: كل فعل في DEMO_BLOCKED أو هنا (program_gate_test.ts)
const DEMO_OPEN = new Set([
  // الكتاب التفاعلي: يجرّبه حساب العرض كاملًا، وسؤاله لا يصل خبيرًا (book-notes.ts)
  'book.notes', 'book.mark-save', 'book.mark-delete', 'book.ask', 'book.follow', 'book.done', 'book.seen',
  'me.calendar-link', 'proof.mine', 'sprint.pulse', 'track.seen', 'sprint.time', 'guide.state', 'guide.clear', 'guide.confirm', 'me', 'sus.state', 'sus.submit', 'eco.state', 'eco.plan.state', 'eco.from.me', 'org.logo', 'me.privacy', 'me.notice-ack', 'me.nudge-seen', 'me.messages', 'me.messages-read', 'me.mail-prefs', 'me.export', 'pay.access', 'sponsor.cancel', 'org.visibility',
  'consent.accept', 'org.share-consent', 'ratings.pending', 'experts.suggest', 'ratings.submit', 'katon.mine', 'katon.answer', 'hall.state', 'peer.list', 'peer.ask',
  'peer.answer', 'peer.close', 'demo.fill-profile', 'demo.fill-assessment', 'demo.skip-stage', 'demo.open-all', 'demo.certificate-preview', 'demo.restart', 'demo.set-level', 'logout', 'sessions.list', 'sessions.revoke', 'profile.save', 'profile.confirm-name',
  'assessment.get', 'assessment.answer', 'assessment.submit', 'requirement.update', 'passkey.list', 'passkey.dismiss', 'handbook.toc', 'handbook.search', 'handbook.chapter', 'handbook.complete', 'handbook.preview',
  'handbook.export', 'tools.get', 'tools.index', 'models.list', 'models.get', 'models.save', 'lab.list', 'lab.start', 'lab.answer', 'lab.draft', 'lab.hint', 'lab.check', 'achievements', 'certificate',
  'handbook.ping', 'video.ping', 'content.ping', 'content.open', 'workshop.checkin', 'impact.mine', 'impact.no-manager', 'rater.revoke', 'f360.mine', 'f360.self', 'f360.remove', 'f360.report',
  'f360.plan', 'capstone.get', 'capstone.summary', 'capstone.submit', 'capstone.withdraw', 'capstone.resubmit', 'capstone.appeal', 'capstone.update-request', 'capstone.update-send', 'card.reopen-get', 'card.reopen-request', 'card.reopen-cancel', 'capstone.doc', 'capstone.options', 'capstone.journey', 'tracking.get', 'tracking.save',
  'capstone.shares', 'capstone.share-update', 'capstone.share-revoke', 'capstone.note-mark', 'capstone.chapter-reply',
  'commitment.mine', 'commitment.save', 'commitment.review', 'commitment.to-initiative', 'public.state']);

// بوابة البرنامج (P1-04): كل فعل للمشارك في واحدة من ثلاث، وprogram_gate_test.ts يُسقط فعلًا لم يُصنَّف.
// المعتمد مساره: approvalOf (ثلاثة تسكينات معتمدة، القاعدة نفسها في الكتاب وكاتون والمبادرة). وداخل البرنامج: inProgram
// (المنسحب والموقوف خارجه، والموقوف يُرد قبل هذا في participantFromToken). الاعتماد لا يُسحب بعد منحه، فيُحفظ في العامل
// فلا يُقرأ مع كل سؤال من أسئلة القاعة. الأولى: يبقى لكل من يدخل ومنهم المنسحب (الحساب وبياناته وملفه وشهادته)
const GATE_ACCOUNT = new Set(['me', 'me.calendar-link', 'me.calendar-link-set', 'org.logo', 'logout', 'sessions.list', 'sessions.revoke', 'profile.save', 'profile.confirm-name', 'certificate',
  'me.privacy', 'me.notice-ack', 'me.nudge-seen', 'me.messages', 'me.messages-read', 'me.mail-prefs', 'me.export', 'me.erase-request', 'passkey.register-options', 'passkey.register-verify', 'passkey.list', 'passkey.remove', 'passkey.dismiss',
  'consent.accept', 'org.share-consent', 'org.visibility', 'me.switch', 'pay.access', 'sponsor.cancel', 'sus.state', 'sus.submit',
  // المنظومة للحساب: يدخلها ويخرج منها متى شاء، واستحقاق أدواتها يُشتق من حالته في البرنامج (eco.ts)
  'eco.state', 'eco.plan.state', 'eco.join', 'eco.leave', 'eco.ticket', 'eco.from.me',
  // صفحة القائد للحساب: يوقفها المنسحب متى شاء، وفتحها مشروط باعتماد الوثيقة داخل set
  'public.state', 'public.set']);
// داخل البرنامج قبل الاعتماد وبعده: الملف والقياس المبدئي والدفع والرعاية، ودعوة المدير للتقدير القبلي (impact)،
// ومتطلبات المرحلة المفتوحة (requirement.update يقفل المرحلة بنفسه)، والحضور بالرمز في القاعة، والمختبر بمنحته (lab.ts)،
// ورابط الجلسة عن بعد وغرفة الموجّه على الخادم: للمعتمد كما كان، ولغيره حين تفتح مرحلتهما في رحلته بقاعدة الفتح أو بفتح
// الأدمن (sessionOpen في activities.ts)
const GATE_PRE = new Set(['me.sponsor-code', 'pay.checkout', 'sponsor.request', 'upload.url', 'cv.attach', 'assessment.get', 'assessment.answer', 'assessment.submit',
  'demo.fill-profile', 'demo.fill-assessment', 'demo.skip-stage', 'demo.open-all', 'demo.certificate-preview', 'demo.restart', 'demo.set-level', 'requirement.update', 'impact.mine', 'impact.no-manager', 'rater.invite', 'rater.revoke', 'lab.list', 'lab.start', 'lab.answer', 'lab.draft',
  'lab.hint', 'lab.check', 'workshop.checkin', 'workshop.ask', 'video.ping', 'ratings.pending', 'ratings.submit', 'workshop.join', 'coaching.instant',
  // الالتزام بعد الورشة يتبع الحضور (commitments.ts)
  'commitment.mine', 'commitment.save', 'commitment.review',
  // الفصل الأول قراءة فقط أثناء انتظار الاعتماد (تصور المرحلة 2، 2.5)
  'handbook.preview']);
// البرنامج نفسه: مسار معتمد وحالة داخل البرنامج. ما يكشف الدفعة (القاعة والأقران) أو يراسل خبيرًا
const GATE_PROGRAM = new Set([
  'book.notes', 'book.mark-save', 'book.mark-delete', 'book.ask', 'book.follow', 'book.done', 'book.seen',
  'proof.mine', 'proof.save', 'proof.submit', 'proof.offer', 'proof.object', 'track.seen', 'sprint.time', 'sprint.pulse', 'sprint.pulse-save', 'guide.state', 'guide.ask', 'guide.clear', 'guide.confirm', 'experts.suggest', 'experts.choose', 'katon.mine', 'katon.answer', 'hall.state', 'hall.join', 'hall.hand', 'hall.pick',
  'peer.list', 'peer.ask', 'peer.answer', 'peer.close', 'handbook.toc', 'handbook.search', 'handbook.chapter', 'handbook.complete', 'handbook.export', 'handbook.ping', 'tools.get', 'tools.index',
  'models.list', 'models.get', 'models.save', 'agreement.invite', 'achievements', 'content.ping', 'content.open',
  'f360.mine', 'f360.start', 'f360.self', 'f360.nominate', 'f360.remove', 'f360.submit', 'f360.report', 'f360.plan',
  'capstone.get', 'capstone.summary', 'capstone.submit', 'capstone.withdraw', 'capstone.resubmit', 'capstone.appeal', 'capstone.update-request', 'capstone.update-send', 'card.reopen-get', 'card.reopen-request', 'card.reopen-cancel', 'capstone.doc', 'capstone.options', 'capstone.journey', 'tracking.get', 'tracking.save',
  'capstone.shares', 'capstone.share-create', 'capstone.share-update', 'capstone.share-revoke', 'capstone.note-mark', 'capstone.chapter-reply',
  // نقرة الالتزام المنجز إلى وثيقة المبادرة تحفظ فصلها بحراس models.save نفسها
  'commitment.to-initiative']);
// وما يبقى للمنسحب من الفئتين: الاطلاع على مخرجاته (تقرير 360 المسلَّم، ووثيقة مبادرته، ونسخة كتابه، وتقدير أثره) وتقييم
// خدمة خبير انعقدت. قراءة لما أنجزه أو تقييم لخدمة اكتملت، لا عمل جديد في البرنامج. وتبقى لكل منها بوابتها بعدها: ما في
// GATE_PROGRAM بالاعتماد، والدفع كما هو. وما سواها من الفئتين مغلق على المنسحب (program_gate_test.ts)
// ومشاركة الوثيقة: يرى روابطه وملاحظاتها ويلغي ما شاء، ولا ينشئ رابطًا جديدًا. وقرار رمز التحقق في وثيقته المعتمدة يبقى له (capstone.options)
const GATE_KEPT = new Set(['f360.report', 'capstone.get', 'capstone.doc', 'capstone.options', 'capstone.journey', 'handbook.export', 'impact.mine', 'ratings.pending', 'ratings.submit',
  'capstone.shares', 'capstone.share-revoke', 'capstone.note-mark']);
const OUT_OF_PROGRAM_AR = `أنت خارج البرنامج الآن، فهذا لم يعد متاحًا لك. تبقى لك بياناتك وشهادتك ومخرجاتك للاطلاع والتنزيل، وللاستفسار: ${CONTACT_EMAIL}`;
const approvedSeen = new Set<string>();
async function programGate(action: string, p: any) {
  if (GATE_ACCOUNT.has(action)) return;
  if (!inProgram(p.status) && !GATE_KEPT.has(action)) throw new Fail(OUT_OF_PROGRAM_AR, 403, 'out_of_program');
  if (GATE_PRE.has(action)) return;
  // فعل البرنامج، وما لم يُصنَّف يُعامل معاملته فلا يُفتح بلا اعتماد. تعذّر القراءة يرمي ولا يفتح شيئًا
  // الحساب التجريبي لا يُحفظ اعتماده في العامل: «أعد من البداية» يسحب اعتماده بمعرّفه نفسه، فيُقرأ في كل مرة
  if (!p.is_demo && approvedSeen.has(p.id)) return;
  // المبدئي يفتح (opened)، ولا يُحفظ في العامل إلا المعتمد: الإدارة قد تسحب المبدئي فيُغلق البرنامج في الطلب التالي
  const a = approvalOf(must(await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id)));
  if (!a.opened) throw new Fail('يُفتح هذا بعد اعتماد مسارك', 403, 'locked');
  if (approvedSeen.size > 5000) approvedSeen.clear();
  if (!p.is_demo && a.approved) approvedSeen.add(p.id);
}
function payGate(action: string, b: Body): 'assessment' | 'program' | null {
  if (PAY_FREE.has(action)) return null;
  if (action.startsWith('assessment.')) return b.kind === 'post' ? 'program' : 'assessment';
  return 'program';
}

// فعل مشارك ببواباته كلها (حساب العرض، والبرنامج، والدفع، وتجديد الموافقة)، في معالج الطلب وداخل الطلب المجمّع
async function asAction(action: string, p: any, b: Body, sid: string, ctx: any) {
  if (p.is_demo && DEMO_BLOCKED.has(action)) throw new Fail(DEMO_NOT_REAL_AR, 403, 'demo');
  // مفاتيح الميزات قبل كل بوابة (features.js): الميزة المخفية مخفية عن الجميع بالرد نفسه، وقراءتها تُجاب بلا شيء
  const soft = await FT.gate(action);
  if (soft) return soft;
  // قبل الدفع: المنسحب ومن لم يُعتمد مساره يعرف السبب الحقيقي لا «ادفع أولًا»
  await programGate(action, p);
  // بوابة الدفع: القياس المبدئي يحتاج حقه، وما بعده (الرحلة والقياس البعدي) يحتاج حق البرنامج
  const need = payGate(action, b);
  if (need) await Y.requireAccess(p, need);
  // D18: ما يعتمد على أغراض النسخة الجوهرية وحدها ينتظر تجديد الموافقة، والرحلة نفسها لا تُحجب
  if (CONSENT_GATED.includes(action) && 'consented_at' in p && consentState(p.consent_version, p.consented_at).needed) {
    throw new Fail('جدّد موافقتك على سياسة الخصوصية المحدّثة أولًا، من الشريط أعلى رحلتك', 428, 'consent_renew');
  }
  return participant[action](p, b, sid, ctx);
}

const participant: Record<string, (p: any, b: Body, sessionId: string, ctx: any) => Promise<unknown>> = {
  // with_home: رئيسية المشارك في رحلة واحدة (البند 7.5): الحساب ثم المختبر وتقييم الخبير واستبيان السهولة كانت طلبًا
  // ثم ثلاثة بعده. كل جزء يمر بالبوابات نفسها التي يمر بها لو طُلب وحده (asAction)، ونتيجته كما لو طُلب وحده
  // كله نطاق قراءة واحد (withSharedReads): الأجزاء تقرأ دفعة المشارك وبرنامجه أنفسهما، فتُقرأ مرة
  'me': (p, b, sid, ctx) => withSharedReads(async () => {
    const m: any = await P.me(p);
    // جلسة بدأها رابط تجربة: يعرض التطبيق سطر «حساب تجريبي مشترك» (linkSession في معالج الطلب)
    if (m?.success && ctx?.demoShared) m.demo_shared = true;
    // عدّاد مركز الرسائل في الترويسة (messages.ts): تعذّره لا يُسقط الرئيسية
    if (!m?.success) return m;
    const [unread, ...home] = await Promise.all([
      MS.unreadCount(p),
      ...(b.with_home === true ? ['lab.list', 'ratings.pending', 'sus.state'].map((a) => settle(a, asAction(a, p, {}, sid, ctx))) : []),
    ]);
    m.messages_unread = unread;
    if (b.with_home !== true) return m;
    const [lab, ratings, sus] = home;
    return { ...m, preload: { lab, ratings, sus } };
  }),
  'sus.state': (p) => SU.state('participant', p),
  'sus.submit': (p, b) => SU.submit('participant', p, b),
  'eco.state': (p) => ECO.state(p),
  'eco.plan.state': (p) => ECOPLAN.state(p),
  'eco.join': (p, b) => ECO.join(p, b),
  'eco.leave': (p) => ECO.leave(p),
  'eco.ticket': (p, b) => ECO.ticket(p, b),
  'eco.from.me': (p, b) => ECO.fromMe(p, b),
  'org.logo': (p) => P.orgLogo(p),
  'me.sponsor-code': (p, b, _s, ctx) => P.sponsorCode(p, b, ctx),
  'me.privacy': (p) => PV.state(p),
  'me.notice-ack': (p, b) => OB.ack(p, b),
  'me.nudge-seen': (p, b) => NB.seen(p, b),
  // «حضرتُ، راجعوا التسجيل»: طلب مراجعة لا تسجيل حضور (attendance-care.ts)
  'workshop.ask': (p, b) => import('./attendance-care.ts').then((m) => m.ask(p, b)),
  // مركز الرسائل (messages.ts): ما فات المشارك وتفضيلات بريده لكل فئة من MAIL_CATEGORIES
  'me.messages': (p, b) => MS.list(p, b),
  'me.messages-read': (p, b) => MS.markRead(p, b),
  'me.mail-prefs': (p, b) => MS.savePrefs(p, b),
  // تقويم رحلتي (calendar-feed.ts): رابطه مفتاح دائم، فلا يُحفظ رده (NO_REPLAY)
  'me.calendar-link': (p) => CF.myState(p),
  'me.calendar-link-set': (p, b) => CF.myChange(p, b),
  // «جديد في مستواك» (track-history.ts): المشارك فتح بابًا أو فصلًا أضافه مساره الجديد
  'track.seen': (p, b) => TH.markSeen(p, b),
  // «التوجيه والإرشاد» (guide.ts): المشارك من جلسته وحدها، ولا معرّف من جسم الطلب
  'guide.state': (p) => GU.guideState(p),
  'guide.ask': (p, b) => GU.guideAsk(p, b),
  'guide.clear': (p) => GU.guideClear(p),
  'guide.confirm': (p, b) => GU.guideConfirm(p, b),
  'me.export': (p) => PV.exportData(p),
  'me.erase-request': (p, b) => PV.eraseRequest(p, b),
  'pay.access': async (p) => ({ success: true, access: await Y.access(p) }),
  'pay.checkout': (p, b) => Y.checkout(p, b),
  'sponsor.request': (p, b) => R.request(p, b),
  'sponsor.cancel': (p) => R.cancel(p),
  'me.switch': (p, b, sid, ctx) => switchTo(p.email, 'participant', b.to, ctx, sid),
  'org.visibility': (p) => P.orgVisibilityFor(p),
  'consent.accept': (p) => P.consentAccept(p),
  'org.share-consent': (p, b) => P.orgShareConsent(p, b),
  // «صفحة القائد» (public-profile.ts): مغلقة افتراضيًا، والفتح بعد اعتماد الوثيقة يُفحص داخل set
  'public.state': (p) => PP.state(p),
  'public.set': (p, b) => PP.set(p, b),
  'ratings.pending': (p) => E.pendingRatings(p),
  'experts.suggest': (p, b) => E.mySuggestions(p, b),
  'experts.choose': (p, b) => E.myChoose(p, b),
  'ratings.submit': (p, b) => E.rateExpert(p, b),
  'katon.mine': (p) => KT.mine(p),
  'katon.answer': (p, b) => KT.answer(p, b),
  'hall.state': (p, b) => H.state(p, b),
  'peer.list': (p) => PR.list(p),
  'peer.ask': (p, b) => PR.ask(p, b),
  'peer.answer': (p, b) => PR.answer(p, b),
  'peer.close': (p, b) => PR.close(p, b),
  'demo.fill-profile': (p) => D.fillProfile(p),
  'demo.fill-assessment': (p) => D.fillAssessment(p),
  // المرحلة 1 من تصور الحساب التجريبي: التخطي وفتح الكل ومعاينة الشهادة، للحساب التجريبي وحده (onlyDemo في كل دالة)،
  // على صف صاحب الجلسة لا على معرّف من جسم الطلب
  'demo.skip-stage': (p, b, sid) => D.skipStage(p, b, sid),
  'demo.open-all': (p, b, sid) => D.openAll(p, b, sid),
  'demo.certificate-preview': (p) => Z.demoPreview(p),
  // «أعد من البداية» من الشريط: يمسح ما يحمله الحساب ويُبقي صفه وجلساته وروابطه (demo.ts: restart)
  'demo.restart': (p, b, sid) => D.restart(p, b, sid),
  // «غيّر المستوى» من الشريط: يعيد الحساب ويضبط مستواه، والسطر باسم من فتح الجلسة (demo.ts: levelFromBar)
  'demo.set-level': (p, b, sid) => D.levelFromBar(p, b, sid),
  'hall.join': (p) => H.join(p),
  'hall.hand': (p, b) => H.hand(p, b),
  'hall.pick': (p, b) => H.pick(p, b),
  'logout': (_p, _b, sid) => P.logout(sid),
  'sessions.list': (p, _b, sid) => P.sessionsList(p, sid),
  'sessions.revoke': (p, b, sid) => P.sessionsRevoke(p, b, sid),
  'profile.save': P.profileSave,
  // «هكذا يظهر اسمك»: تأكيد الاسم كما سيُطبع على الشهادة، فتصدر إن كان التقييم الختامي معتمدًا (7.3)
  'profile.confirm-name': async (p) => {
    const r: any = await P.confirmName(p);
    const certificate = await Z.issueAfterNameConfirm(p.id);
    // الصادرة وحدها (برقمها)؛ الانتظار والحجب ليسا شهادة
    return { ...r, certificate: (certificate as any)?.serial ? certificate : null };
  },
  'upload.url': P.uploadUrl,
  'cv.attach': P.cvAttach,
  'assessment.get': (p, b) => P.assessmentGet(p, b),
  'assessment.answer': P.assessmentAnswer,
  'assessment.submit': P.assessmentSubmit,
  'requirement.update': P.requirementUpdate,
  'passkey.register-options': (p, _b, sid) => K.registerOptions(p, sid),
  'passkey.register-verify': (p, b, sid, ctx) => K.registerVerify(p, b, sid, ctx),
  'passkey.list': (p) => K.list(p),
  'passkey.remove': (p, b, sid) => K.remove(p, b, sid),
  'passkey.dismiss': (p) => P.passkeyDismiss(p),
  'handbook.toc': (p) => P.handbookToc(p),
  'sprint.time': (p) => P.sprintTime(p),
  // رأيه الاختياري بعد السبرنت (sprint-pulse.ts)
  'sprint.pulse': (p, b) => PU.mine(p, b),
  'sprint.pulse-save': (p, b) => PU.save(p, b),
  // إثبات مستواه من عمله (level-proofs.ts): إجاباته الثلاث، ورده على العرض، واعتراضه الواحد
  'proof.mine': (p) => LP.mine(p),
  'proof.save': (p, b) => LP.save(p, b),
  'proof.submit': (p, b) => LP.submit(p, b),
  'proof.offer': (p, b) => LP.answerOffer(p, b),
  'proof.object': (p, b) => LP.object(p, b),
  'handbook.search': (p, b) => P.handbookSearch(p, b),
  // الكتاب التفاعلي (book-notes.ts): تمييزه وملاحظاته له وحده، وسؤاله لخبيره من موضعه
  'book.notes': (p) => BN.list(p),
  'book.mark-save': (p, b) => BN.save(p, b),
  'book.mark-delete': (p, b) => BN.remove(p, b),
  'book.ask': (p, b) => BN.ask(p, b),
  'book.follow': (p, b) => BN.follow(p, b),
  'book.done': (p, b) => BN.close(p, b),
  'book.seen': (p, b) => BN.seen(p, b),
  'handbook.chapter': (p, b, _s, ctx) => P.handbookChapter(p, b, ctx),
  'handbook.preview': (p) => P.handbookPreview(p),
  'handbook.complete': (p, b) => P.handbookComplete(p, b),
  'handbook.export': (p, b, _s, ctx) => P.handbookExport(p, ctx, b),
  // صفحات الأدوات (تصور استقبال الأدوات v2، T2): خلف features.tools ومفتاحي الرؤية
  'tools.get': (p, b) => TL.toolsGet(p, b),
  'tools.index': (p) => TL.toolsIndex(p),
  'models.list': (p) => P.modelsList(p),
  'models.get': (p, b) => P.modelGet(p, b),
  'models.save': (p, b) => P.modelSave(p, b),
  'agreement.invite': (p, b) => LA.invite(p, b),
  'lab.list': (p) => L.list(p),
  'lab.start': (p, b) => L.start(p, b),
  'lab.answer': (p, b) => L.answer(p, b),
  'lab.draft': (p, b) => L.draft(p, b),
  'lab.hint': (p, b) => L.hint(p, b),
  'lab.check': (p, b) => L.check(p, b),
  'achievements': (p) => P.achievements(p),
  'certificate': (p) => Z.mine(p),
  'handbook.ping': (p, b) => V.readingPing(p, b),
  'video.ping': (p, b) => V.videoPing(p, b),
  'content.ping': (p, b) => V.contentPing(p, b),
  'content.open': (p, b) => V.contentOpen(p, b),
  'workshop.checkin': (p, b, _s, ctx) => V.workshopCheckin(p, b, ctx),
  'workshop.join': (p, b, _s, ctx) => V.workshopJoin(p, b, ctx),
  // حلقة الالتزام بعد الورشة (تصور المرحلة 3، 3.2): لا تحبس مرحلة ولا تدخل التقدم
  'commitment.mine': (p) => CM.mine(p),
  'commitment.save': (p, b) => CM.save(p, b),
  'commitment.review': (p, b) => CM.review(p, b),
  'commitment.to-initiative': (p, b) => CM.toInitiative(p, b),
  'coaching.instant': (p, b) => V.coachingInstant(p, b),
  'impact.mine': (p) => I.mine(p),
  'rater.invite': (p, b) => I.invite(p, b),
  'rater.revoke': (p, b) => I.revoke(p, b),
  // «لا يوجد مدير متاح»: زميل أعلى أو «ذاتي فقط» بلا حبس (تصور المرحلة 3، القرار 3)
  'impact.no-manager': (p, b) => I.noManager(p, b),
  // تقييم 360 للتطوير (feedback360.ts): الدورة والتقدير الذاتي والترشيح بالمجموعات والإرسال إلى المستشار
  'f360.mine': (p) => FB.mine(p),
  'f360.start': (p) => FB.start(p),
  'f360.self': (p, b) => FB.saveSelf(p, b),
  'f360.nominate': (p, b) => FB.nominate(p, b),
  'f360.remove': (p, b) => FB.removeNominee(p, b),
  'f360.submit': (p, b) => FB.submitList(p, b),
  'f360.report': (p, b) => FB.participantReport(p, b),
  'f360.plan': (p, b) => FB.savePlan(p, b),
  'capstone.get': (p) => X.get(p),
  'capstone.summary': (p, b) => X.saveSummary(p, b),
  'capstone.submit': (p, b) => X.submit(p, b),
  // المرحلة هـ: إعادة التقديم الواحدة والتظلم
  'capstone.resubmit': (p) => X.resubmit(p),
  'capstone.appeal': (p, b) => X.appeal(p, b),
  // سحب التقديم للتعديل قبل بدء المراجعة (تصور تعديل الوثيقة، المرحلة 1)
  'capstone.withdraw': (p) => X.withdraw(p),
  // «اقترح تحديثًا» لفصول الجوهر بعد الاعتماد (المرحلة 4): طلب واحد معلق بسبب إلزامي
  'capstone.update-request': (p, b) => X.requestCoreUpdate(p, b),
  // «أرسل التحديث للمراجعة»: يقفل الفصول ويضع الطلب أمام المستشار بإشعار واحد
  'capstone.update-send': (p) => X.sendCoreUpdate(p),
  // طلب تعديل البطاقة المعتمدة (طلبات إعادة الفتح، المرحلة ب): حالته، وطلبه بسبب، وسحبه قبل القرار
  'card.reopen-get': (p) => CRO.reopenGet(p),
  'card.reopen-request': (p, b) => CRO.reopenRequest(p, b),
  'card.reopen-cancel': (p) => CRO.reopenCancel(p),
  'capstone.doc': (p) => X.doc(p),
  // مسيرة الوثيقة (الوثيقة الحية، المرحلة الأولى): التواريخ وأسماء المحطات، والنمو بأسماء المستويات بعد الاعتماد
  'capstone.journey': (p) => X.journey(p),
  // قرار القائد في رمز التحقق بوثيقته المعتمدة (المرحلة 33): owner.qr لصاحب الوثيقة وحده
  'capstone.options': (p, b) => X.ownerOptions(p, b),
  'capstone.shares': (p) => SH.list(p),
  'capstone.share-create': (p, b) => SH.create(p, b),
  'capstone.share-update': (p, b) => SH.update(p, b),
  'capstone.share-revoke': (p, b) => SH.revoke(p, b),
  'capstone.note-mark': (p, b) => SH.noteMark(p, b),
  // رد المشارك على ملاحظة فصل مفتوحة (المرحلة 7، قرار المالك 2026-12-15)
  'capstone.chapter-reply': async (p, b) => (await import('./chapter-notes.ts')).participantReply(p, b),
  'tracking.get': (p, b) => T.mine(p, b),
  'tracking.save': (p, b) => T.save(p, b),
};
// تصنيف أفعال المشارك كما يقرؤه program_gate_test.ts
export const ACTION_GATES = { actions: Object.keys(participant), account: GATE_ACCOUNT, pre: GATE_PRE, program: GATE_PROGRAM, kept: GATE_KEPT, demoBlocked: DEMO_BLOCKED, demoOpen: DEMO_OPEN, payFree: PAY_FREE, open: Object.keys(open) };

// نتيجة فعل داخل طلب مجمّع بالشكل نفسه الذي يرده الفعل وحده، فخطؤه يبقى له ولا يُفشل الطلب كله
async function settle(action: string, p: Promise<unknown>) {
  try { return await p; } catch (e) {
    if (e instanceof Fail) { logRefusal(action, e.status, e.code); return { success: false, message: e.message, code: e.code, ...e.extra }; }
    const ref = crypto.randomUUID().slice(0, 8);
    console.error(`leaders-api [${ref}] ${action}:`, e);
    return { success: false, message: `خطأ داخلي، حاول بعد قليل (المرجع ${ref})`, code: 'internal', ref };
  }
}
// كل رد 4xx يُسجَّل باسم الفعل ورمزه، بلا بريد ولا متن ولا رمز (البند 6.1): كان طلب يفشل بـ400 مع كل تحميل للوحة
// الخبير ولا يُعرف أي فعل هو. الرفض المتوقع بكثرة (الجلسة المنتهية والتحقق البشري) لا يُسجَّل فلا يغرق السجل
const QUIET = new Set(['session', 'captcha']);
// والحدث المرفوض من الرصد نفسه (client.event: الحد أو الشكل) لا يُسجَّل، فلا يتحول فيضانه إلى فيضان سجل
function logRefusal(action: string, status: number, code?: string, build: string | null = null) {
  if (action === 'client.event') return;
  if (status >= 400 && status < 500 && !QUIET.has(String(code))) console.warn(`leaders-api refused ${action} ${status} ${code || '-'} build=${build || '-'}`);
}

// منسق الجهة: جلسة مستقلة عن المشاركين، والجهة تُشتق منها لا من الطلب
// أقسام كل عرض في بوابة الخبير. «صندوقك» معه الورش لأن شريطه يقول إن في اليوم جلسة، وصندوق المشاركين لأن طلبات التعديل منه
const PRELOAD_OF: Record<string, string[]> = {
  inbox: ['reviews', 'participants', 'peers', 'sus', 'workshops', 'second', 'panel_calls', 'panel_items', 'returned', 'proofs', 'bookq'],
  people: ['participants', 'f360'],
  sessions: ['workshops'],
};
// لوحة الخبير: الجلسة من expert_sessions، والخبير يُشتق منها على الخادم
const expert: Record<string, (e: any, b: Body, sessionId: string, ctx: any) => Promise<unknown>> = {
  // لوحة الخبير في رحلة واحدة (البند 6.2 من تدقيق الإنتاج): كانت اللوحة تطلب الملخص ثم أربعة طلبات بعده، فتُدفع
  // المسافة إلى الخادم مرتين. هنا تُجمع الأربعة مع الملخص، ولكلٍّ نتيجته كما لو طُلب وحده (خطأ أحدها لا يُسقط اللوحة)،
  // وتبقى الأفعال الأربعة كما هي لإعادة التحميل بعد أي إجراء
  'xp.dashboard': async (e, b) => {
    const d: any = await E.portalDashboard(e);
    // مفاتيح الميزات للواجهة (المرحلة P3): تخفي القاعة و360 بها، والرفض على الخادم وحده
    if (d?.success) d.features = await FT.features();
    // شارة صندوق الخبير: عدد غير المقروء (صفر قبل الترحيل أو عند تعذّره)
    if (d?.success) d.messages_unread = await MS.unreadCount(MS.expertOwner(e));
    // من لا يخدم في الرحلة (عضو لجنة بلا دور، أو معتمد بلا خدمة): لا تكليفات ولا مشاركون ولا أقران ولا 360 (portalDashboard)
    if (!d?.success || d.consent_needed || d.onboarding || !journeyApproved(e)) return d;
    // «تكليفاتي» (تصور ربط الخبراء بالجهة، المرحلة 2): تكليفاته من المصادر الثلاثة بأعداد لا أسماء، وتعذّرها لا يُسقط اللوحة
    d.assignments = await settle('xp.assignments', TM.assignmentsOf(e.id, { withCounts: true }));
    // الكتاب الأم لأعضاء لجنتي المحتوى والقياس (master-book.js)
    d.book_access = bookAccess(e);
    // صفة المشرف العام في التحميلين الكامل والخفيف، فلا تفقدها الواجهة بعد العودة من الرسائل أو ملف أو قرار
    d.supervisor = await SV.isSupervisor(e);
    // القاعة القائمة في إحدى دفعاته (معرّف الدفعة أو null) في التحميلين: الواجهة لا تسأل xp.hall إلا لمقطع مفتوح أو قاعة قائمة.
    // تعذّر القراءة يترك الحقل غائبًا فتسأل الواجهة مرة واحدة بنفسها، ولا يُسقط اللوحة
    d.hall_live = d.features?.hall === false ? null : await H.liveCohort((d.advisor_cohorts || []).map((c: any) => c.id)).catch(() => undefined);
    if (b.lite === true) return d;
    // تقييم 360 (feedback360.ts): قوائم بانتظار اعتماد المستشار ودوراته، في الرحلة نفسها
    // وجلسات دفعاته التي يعرض رمز حضورها (W2)، وطلبات الرأي الثاني المسندة إليه (الوثيقة الحية، المرحلة الرابعة)
    // لجنة التحكيم (PanelWork): الدعوة وبنود المحكّم في الرحلة نفسها، فلا طلب ثانٍ عند فتح اللوحة
    // كل قسم بمهلته (preload-deadline.js): المتأخر يُرجأ فيطلبه قسمه وحده، ويُسجَّل البطيء باسمه
    // العرض المفتوح في البوابة (view، xp-route.js) يأخذ أقسامه وحدها، والباقي مُرجأ يطلبه عرضه حين يُفتح. بلا view (واجهة أقدم): الكل
    const only = PRELOAD_OF[String(b.view ?? '')];
    const W = (name: string, action: string, run: () => Promise<unknown>) => (only && !only.includes(name) ? DEFERRED : withDeadline(name, settle(action, run())));
    // «أعدتُها وتنتظر المشارك» (returnedMine): للاطلاع، في الرحلة نفسها فلا طلب ثانٍ عند فتح اللوحة
    const [reviews, participants, peers, sus, f360, workshops, second, panelCalls, panelItems, returned, proofs, bookq] = await Promise.all([
      W('reviews', 'xp.reviews', () => V2.reviews(e)), W('participants', 'xp.participants', () => FL.participants(e)),
      W('peers', 'xp.peer-list', () => PR.expertList(e)), W('sus', 'xp.sus-state', () => SU.state('expert', e)), W('f360', 'xp.f360', () => FT.gate('xp.f360').then((soft) => soft || FB.advisorList(e))),
      W('workshops', 'xp.workshops', () => V.expertWorkshops(e)), W('second', 'xp.second-opinions', () => SO.xpSecondInbox(e)),
      W('panel_calls', 'xp.panel-calls', () => PJ.xpPanelCalls(e)), W('panel_items', 'xp.panel-items', () => PJ.xpPanelItems(e, { sort: 'due', page: 1 })),
      W('returned', 'xp.returned-mine', () => V2.returnedMine(e)), W('proofs', 'xp.proofs', () => LP.xpList(e)), W('bookq', 'xp.questions', () => BN.expertList(e)),
    ]);
    // صندوق الخبير الموحد (expertQueue): رأس اللوحة يقرأ عداده من قائمة «مشاركوك» نفسها، فلا يختلف رقمان
    const queue = (participants as any)?.success ? (participants as any).queue : null;
    // «صندوقك» يحتاج الصندوق وحده لا قائمة المشاركين: صفوفها لعرض «مشاركوك» فتُطلب هناك
    return { ...d, queue, preload: preloadOf({ reviews, participants: only && b.view === 'inbox' ? DEFERRED : participants, peers, sus, f360, workshops, second, panel_calls: panelCalls, panel_items: panelItems, returned, proofs, bookq }) };
  },
  'xp.consent': (e) => E.portalConsent(e),
  // مركز رسائل الخبير وتفضيلات بريده (messages.ts، 20261129130000): صاحبه من جلسته وحدها
  'xp.messages': (e, b) => MS.list(MS.expertOwner(e), b),
  'xp.messages-read': (e, b) => MS.markRead(MS.expertOwner(e), b),
  'xp.messages-done': (e, b) => MS.markDone(MS.expertOwner(e), b),
  // لجنة التحكيم، المرحلة الثالثة (panel-judge.ts): الدعوة والعضوية والموجز، وبنود المحكّم وتسليمه وإعادته، وملخص الرئيس
  'xp.panel-calls': (e) => PJ.xpPanelCalls(e),
  'xp.panel-volunteer': (e, b) => PJ.xpPanelVolunteer(e, b),
  'xp.panel-brief-ack': (e, b) => PJ.xpPanelBriefAck(e, b),
  'xp.panel-items': (e, b) => PJ.xpPanelItems(e, b),
  'xp.panel-open': (e, b) => PJ.xpPanelOpen(e, b),
  'xp.panel-submit': (e, b) => PJ.xpPanelSubmit(e, b),
  'xp.panel-release': (e, b) => PJ.xpPanelRelease(e, b),
  'xp.panel-summary': (e, b) => PJ.xpPanelSummary(e, b),
  // الشارة وحدها عند عودة التركيز إلى اللوحة (لا Realtime: الجداول مغلقة على service_role بقصد)
  'xp.messages-unread': async (e) => ({ success: true, unread: await MS.unreadCount(MS.expertOwner(e)) }),
  'xp.mail-prefs': (e, b) => MS.savePrefs(MS.expertOwner(e), b),
  // تعهد السرية لمراجعي الكتاب الأم في أول دخول (experts.ts)
  'xp.pledge': (e) => E.portalPledge(e),
  // الكتاب الأم: قراءة وتعليق لأعضاء لجنتي المحتوى والقياس (master-book.ts)
  'xp.book': (e) => MB.book(MB.expertViewer(e)),
  'xp.book-comment': (e, b) => MB.addComment(MB.expertViewer(e), b),
  'xp.book-comment-delete': (e, b) => MB.deleteComment(MB.expertViewer(e), b),
  'xp.rater-confirm': (e, b) => FL.raterConfirm(e, b),
  // تقييم 360: المستشار الفعلي يعتمد قائمة المقيّمين أو يعيدها بملاحظة
  'xp.f360': (e) => FB.advisorList(e),
  'xp.f360-decide': (e, b) => FB.advisorDecide(e, b),
  // التقرير للمستشار الفعلي من الإغلاق، والتسليم في جلسة التوجيه
  'xp.f360-report': (e, b) => FB.advisorReport(e, b),
  'xp.f360-release': (e, b) => FB.advisorRelease(e, b),
  'xp.profile-save': (e, b) => E.portalProfileSave(e, b),
  'xp.switch': (e, b, sid, ctx) => switchTo(e.email, 'expert', b.to, { ip: ctx?.ip ?? null, ua: ctx?.ua ?? null }, sid),
  'xp.reviews': (e, b) => V2.reviews(e, b),
  // التسليم الواحد عند فتحه (تصور لوحة الخبير، المرحلة 3، البند 7): بوابات xp.reviews نفسها (الرحلة والموافقة)، وتفويض التقييم
  'xp.review-item': (e, b) => V2.reviewItem(e, b),
  'xp.card': (e, b) => V2.cardLink(e, b),
  'xp.returned-mine': (e) => V2.returnedMine(e),
  'xp.review': (e, b) => V2.review(e, b),
  'xp.chapter-note-state': (e, b) => V2.chapterNoteState(e, b),
  // «قرأتها كلها» لمشارك واحد من مشاركي المستشار (advisor.ts reviewBulk)
  'xp.review-bulk': (e, b) => V2.reviewBulk(e, b),
  // وثيقة المبادرة: اعتماد أو إعادة من مستشار المشارك الفعلي (advisor.ts capstoneReview)
  'xp.capstone-review': (e, b) => V2.capstoneReview(e, b),
  // قرار المستشار في طلب تحديث الجوهر بعد الاعتماد (المرحلة 4): اعتماد التحديث أو إبقاء المعتمدة
  'xp.capstone-update': (e, b) => V2.capstoneCoreUpdate(e, b),
  // طلب تعديل البطاقة المعتمدة: عرضه وقراره لمن يحكم المبادرة (decisionGate)
  'xp.card-reopen-view': (e, b) => V2.cardReopenView(e, b),
  'xp.card-reopen': (e, b) => V2.cardReopen(e, b),
  // «نظرة المشرف» (supervisor.ts): المشرف العام يرى الكل ويتصرف بصفته، والخبير العادي نطاقه وحده بالإجراءات القائمة
  'xp.overview': (e, b) => SV.overview(e, b),
  // محتوى بند من النظرة للقرار: المشرف العام في نطاقه وحده، وكل قراءة في سجل التدقيق
  'xp.overview-item': (e, b) => SV.overviewItem(e, b),
  'xp.overview-act': (e, b) => SV.overviewAct(e, b),
  // «ذكّره» لمراجع تجاوزت بنوده مهلتها: المشرف العام وحده، ومرة في اليوم لكل مراجع
  'xp.overview-remind': (e, b) => SV.remindReviewer(e, b),
  'xp.overview-reassign-options': (e, b) => SV.reassignOptions(e, b),
  'xp.respond': (e, b) => E.portalRespond(e, b),
  'xp.rate': (e, b) => E.portalRate(e, b),
  'xp.logout': (_e, _b, sid) => E.portalLogout(sid),
  'xp.sessions-list': (e, _b, sid) => DS.doorSessions('expert', e.id, sid),
  'xp.sessions-revoke': (e, b, sid) => DS.doorRevoke('expert', e.id, b, sid),
  'xp.sus-state': (e) => SU.state('expert', e),
  'xp.sus-submit': (e, b) => SU.submit('expert', e, b),
  // المرحلة 9: مشاركوه وملف كل منهم، والختامي والمعالم والقاعة لمستشار الدفعة
  'xp.participants': (e, b) => FL.participants(e, b),
  // صندوق الخبير وحده (المرحلة 2): بنود مطبوعة بنوعها وقائمة العالقين، من مصدر «مشاركوك» نفسه
  'xp.queue': (e) => FL.queue(e),
  'xp.participant': (e, b) => FL.participant(e, b),
  'xp.capstone-doc': (e, b) => FL.capstoneDoc(e, b),
  'xp.capstone-doc-export': (e, b) => FL.capstoneDocExport(e, b),
  // مسيرة الوثيقة ومقارنة أي نسختين وتقييم خط الأساس: للمراجع الفعلي وحده (الوثيقة الحية، المرحلة الأولى)
  'xp.capstone-journey': (e, b) => FL.capstoneJourney(e, b),
  'xp.capstone-baseline-assess': (e, b) => FL.capstoneBaselineAssess(e, b),
  // ملف أي نسخة محفوظة من لقطتها، والرأي الثاني المسند إلى الخبير (الوثيقة الحية، المرحلة الرابعة). الخادم يتحقق من الإسناد نفسه
  'xp.capstone-saved-doc': (e, b) => FL.capstoneSavedDoc(e, b),
  'xp.second-opinions': (e) => SO.xpSecondInbox(e),
  // إثبات المستوى لمشاركيه وحدهم: القراءة قبل أن يرى نتيجة القياس، ثم الحديث
  'xp.proofs': (e) => LP.xpList(e),
  'xp.proof': (e, b) => LP.xpOpen(e, b),
  'xp.proof-read': (e, b) => LP.xpRead(e, b),
  'xp.proof-talk': (e, b) => LP.xpTalk(e, b),
  'xp.second-opinion': (e, b) => SO.xpSecondGet(e, b),
  'xp.second-opinion-submit': (e, b) => SO.xpSecondSubmit(e, b),
  // قائمة مبادرات مشاركي الخبير وتنزيلها (initiative-list.ts، المرحلة 1أ): نطاقه وحده، وorg من الجسم لا يُقرأ، والتنزيل مدقق
  'xp.capstones': (e, b) => IL.xpList(e, b),
  'xp.capstones-export': (e, b) => IL.xpExport(e, b),
  // تذكير مشاركيه واعتماد مقبولاتهم جماعيًا (قرار المالك 4): نطاقه myParticipantIds، وadvisorOf لكل بند. كتابة، فليس في QUEUE_READS
  'xp.capstones-bulk': (e, b) => CBK.xpBulk(e, b),
  'xp.assessment-answers': (e, b) => FL.assessmentAnswers(e, b),
  'xp.sprint-review': (e, b) => FL.sprintReview(e, b),
  'xp.observation-add': (e, b) => FL.observationAdd(e, b),
  'xp.observation-edit': (e, b) => FL.observationEdit(e, b),
  'xp.observation-remove': (e, b) => FL.observationRemove(e, b),
  'xp.model-read': (e, b) => FL.modelRead(e, b),
  // التواصل من الملف (H13/H11): ذكّره بمحرك التذكير الموحد، وراسله، واقترح جلسة. كلها محدودة ومسجلة
  'xp.contact-remind': (e, b) => CT.remind(e, b),
  'xp.contact-message': (e, b) => CT.message(e, b),
  'xp.contact-session': (e, b) => CT.proposeSession(e, b),
  // المرشد (مشرف الرحلة) يذكّر من يرشدهم بالمحرك نفسه والحد المشترك (nudges.ts)
  'xp.nudge-preview': (e, b) => NU.expertPreview(e, b),
  'xp.nudge': (e, b) => NU.expertSend(e, b),
  'xp.nudge-ledger': (e, b) => NU.expertLedger(e, b),
  'xp.final-eval': (e, b) => FL.finalGet(e, b),
  'xp.final-eval-save': (e, b) => FL.finalSave(e, b),
  'xp.final-eval-vote': (e, b) => FL.finalVote(e, b),
  'xp.milestone': (e, b) => FL.milestone(e, b),
  'xp.hall': (e, b) => FL.hall(e, b),
  'xp.hall-open': (e, b) => FL.hallOpen(e, b),
  'xp.hall-step': (e, b) => FL.hallStep(e, b),
  'xp.hall-split': (e, b) => FL.hallSplit(e, b),
  'xp.hall-assign': (e, b) => FL.hallAssign(e, b),
  'xp.hall-close': (e, b) => FL.hallClose(e, b),
  // رمز الحضور من البوابة (W2): للخبير المكلف بدفعة الجلسة وحده، والتحقق على الخادم (activities.ts)
  'xp.workshops': (e) => V.expertWorkshops(e),
  'xp.workshop-qr': (e, b) => V.expertWorkshopQr(e, b),
  'xp.workshop-attendance': (e, b) => V.expertWorkshopAttendance(e, b),
  // ورقة الحضور للمدرب المكلف بدفعة الجلسة: تسجيل يدوي بسبب، والتحقق على الخادم (activities.ts: expertWorkshopMarkBulk)
  'xp.workshop-mark-bulk': (e, b) => V.expertWorkshopMarkBulk(e, b),
  // ورقة حضور جلسته الجماعية: للمستشار صاحبها وحده، والتحقق على الخادم (coaching-groups.ts: expertGroup)
  'xp.coaching-group': (e, b) => CG.expertSheet(e, b),
  'xp.coaching-group-mark': (e, b) => CG.expertMark(e, b),
  // جلسته الفردية: موجزها قبلها، وتأكيدها والخطوة المتفق عليها بعدها، لصاحبها وحده (coach-thread.ts)
  'xp.session-brief': (e, b) => CTH.brief(e, b),
  'xp.coaching-mark': (e, b) => CTH.expertMark(e, b),
  // المرحلة 8: طلبات الأقران في دفعاته
  // تنزيل كشف دفعاته لمستشار الدفعة (مسؤولها، تصور 2026-12-01): المستوى والحالة وحدهما، وسطر participants_export
  'xp.participants-export': (e, b) => PX.advisorParticipantsExport(e, b),
  // أسئلة مشاركيه من الكتاب: قراءتها والرد عليها وقراءة موضعها (book-notes.ts)
  // أسئلة من الكتاب: ليست «xp.book*»، فتلك للكتاب الأم وتعهد سريته، وهذه للمستشار بنطاق مشاركيه
  'xp.questions': (e) => BN.expertList(e),
  'xp.question-answer': (e, b) => BN.expertAnswer(e, b),
  'xp.question-place': (e, b) => BN.expertPlace(e, b),
  'xp.peer-list': (e) => PR.expertList(e),
  'xp.peer-answer': (e, b) => PR.expertAnswer(e, b),
  'xp.peer-review': (e, b) => PR.expertReview(e, b),
  'xp.peer-close': (e, b) => PR.expertClose(e, b),
};
// أفعال اللوحة التي لا تمس الرحلة: لعضو اللجنة بلا دور، ولكل خبير
// أفعال تقرأ ولا تكتب ما يحسبه صندوق الخبير: لا تفرغ ذاكرته. ما عداها (وكل فعل جديد) يفرغها احتياطًا
const QUEUE_READS = new Set(['xp.questions', 'xp.question-place', 'xp.proofs', 'xp.proof', 'xp.dashboard', 'xp.queue', 'xp.participants', 'xp.participant', 'xp.reviews', 'xp.peer-list', 'xp.sus-state', 'xp.f360', 'xp.workshops',
  'xp.messages', 'xp.messages-unread', 'xp.book', 'xp.capstone-doc', 'xp.capstone-journey', 'xp.assessment-answers', 'xp.overview', 'xp.overview-item', 'xp.overview-remind', 'xp.capstones', 'xp.capstones-export', 'xp.overview-reassign-options', 'xp.panel-calls', 'xp.panel-items', 'xp.model-read', 'xp.card', 'xp.returned-mine', 'xp.review-item']);
export const isQueueRead = (action: string) => QUEUE_READS.has(action);
const XP_NO_JOURNEY = new Set(['xp.dashboard', 'xp.consent', 'xp.messages', 'xp.messages-read', 'xp.messages-done', 'xp.messages-unread', 'xp.mail-prefs', 'xp.pledge', 'xp.book', 'xp.book-comment', 'xp.book-comment-delete', 'xp.profile-save', 'xp.logout', 'xp.sessions-list', 'xp.sessions-revoke', 'xp.switch', 'xp.sus-state', 'xp.sus-submit']);
// صندوق الخبير من XP_NO_JOURNEY: لخبير الرحلة بعد موافقة D18 (requireConsent)، لأن رسائل عمله عن مشاركين بأسمائهم
const XP_INBOX = new Set(['xp.messages', 'xp.messages-read', 'xp.messages-done']);

// أفعال المنسق قبل الموافقة (D18): عرضها وقبولها، والخروج والتبديل، وتفضيلات بريده واستبيان السهولة. لا بيانات مشاركين فيها،
// وcoord.me لا يُلحق اللوحة قبل الموافقة. ما عداها (وكل فعل جديد) يُرفض حتى يوافق (requireConsent)
const COORD_NO_CONSENT = new Set(['coord.me', 'coord.consent', 'coord.logout', 'coord.sessions-list', 'coord.sessions-revoke', 'coord.switch', 'coord.mail-prefs', 'coord.sus-state', 'coord.sus-submit']);
const coordinator: Record<string, (c: any, b: Body, sessionId: string, ctx: any) => Promise<unknown>> = {
  // with_dashboard: لوحة الجهة في رحلة واحدة (البند 8.1): الهوية والموافقة واللوحة واستبيان السهولة معًا، بدل ثلاثة
  // طلبات متتالية. لا لوحة قبل الموافقة، ولكل جزء نتيجته كما لو طُلب وحده
  'coord.me': async (c, b) => {
    const m: any = await C.me(c);
    if (b.with_dashboard !== true || m.consent_needed) return m;
    // وصف الدفعات ومن توقف (coordOverview) معها: كان طلبًا ثانيًا عند فتح بطاقته، وصار أول ما في «اليوم»
    const [dashboard, sus, scorecard] = await Promise.all([settle('coord.dashboard', C.dashboard(c)), settle('coord.sus-state', SU.state('coordinator', c)), settle('coord.scorecard', SCD.coordOverview(c))]);
    return { ...m, preload: { dashboard, sus, scorecard } };
  },
  'coord.consent': (c) => C.consent(c),
  // تفضيلات بريد المنسق وحدها (صندوقه لاحقًا، قرار المالك 6): بلا muted قراءة ومعها حفظ (messages.ts)
  'coord.mail-prefs': (c, b) => MS.prefs(MS.coordinatorOwner(c), b),
  'coord.rater-confirm': (c, b) => C.raterConfirm(c, b),
  'coord.switch': (c, b, sid, ctx) => switchTo(c.email, 'org', b.to, { ip: ctx?.ip ?? null, ua: ctx?.ua ?? null }, sid),
  'coord.dashboard': (c) => C.dashboard(c),
  // تذكير مجموعتي «يحتاج تدخلك» بالمحرك الموحد (nudges.ts): بتوقيع الجهة وحد يومي، وللإدارة إيقافه لكل جهة
  'coord.nudge-preview': (c, b) => NU.coordPreview(c, b),
  'coord.nudge': (c, b) => NU.coordSend(c, b),
  // تذكير متعثري دفعات الجهة وحدها باختيار الدفعة والسبب (تصور لوحة الإدارة 2026-12-14، القرار 3)
  'coord.remind-stuck': (c, b) => NU.coordRemindStuck(c, b),
  // ومتوقف واحد من القائمة نفسها (لوحة الجهة 2026-12-22)
  'coord.remind-one': (c, b) => NU.coordRemindOne(c, b),
  // صف دفعات الجهة وقائمة تعثرها (المرحلة 5): قراءة بالحساب نفسه في لوحة الإدارة، محصورة في جهته (scorecard.ts)
  'coord.scorecard': (c, b) => SCD.coordScorecard(c, b),
  // مفتاح الرؤية coord_initiatives يحجب المبادرات عن لوحة الجهة، فيحجب وثيقتها بالمعرّف أيضًا (N6)
  // تصدير مبادرات الدفعة (المرحلة 1): المعتمد من مشاركي جهة المنسق وحدها، والحصر في CX.coordExport
  'coord.cohort-export': (c, b) => CX.coordExport(c, b),
  // تنزيل بيانات المشاركين (تصور 2026-12-01): جهته وحدها، والمجموعات والحجب بصلاحياته وموافقة المشارك، وسطر participants_export
  'coord.participants-export': (c, b) => PX.coordParticipantsExport(c, b),
  'coord.participant': (c, b) => C.participantDetail(c, b),
  // تصور الوثائق 2026-11-29: وثيقة مشارك من جهة المنسق بأي حالة للتصدير الجماعي (نسخة الإرسال المختومة)، ومفتاح الرؤية يحجبها
  'coord.doc-export': async (c, b) => { VS.requireVisible(await VS.visibilityOfOrg(c.organization_id), 'coord_initiatives'); return X.coordDocExport(c, b); },
  'coord.capstone': async (c, b) => { VS.requireVisible(await VS.visibilityOfOrg(c.organization_id), 'coord_initiatives'); return X.orgDoc(c.organization_id, b, c.permissions, c); },
  'coord.sus-state': (c) => SU.state('coordinator', c),
  'coord.sus-submit': (c, b) => SU.submit('coordinator', c, b),
  'coord.logout': (_c, _b, sid) => C.logout(sid),
  'coord.sessions-list': (c, _b, sid) => DS.doorSessions('org', c.id, sid),
  'coord.sessions-revoke': (c, b, sid) => DS.doorRevoke('org', c.id, b, sid),
};

const admin: Record<string, (a: A.Admin, b: Body, ctx?: any) => Promise<unknown>> = {
  'admin.health': () => S.health(),
  'admin.platform-health': () => S.platformHealth(),
  // الإعدادات العامة: مخزن واحد لكل قيمة يضبطها المالك (settings.js)، والحفظ للمدير ذي الكتابة ويُسجَّل
  // رابط التقويم لصاحب الجلسة وحده: حالته، وإنشاؤه وتبديله وإيقافه (calendar-feed.ts)
  'admin.calendar-link': (a) => CF.state(a),
  // الإيقاف وحده بلا شرط الكتابة: يقلّل الوصول، ومن فقد دوره أو عامله الثاني يوقف رابطه
  'admin.calendar-link-set': (a, b) => (b.op === 'off' ? CF.change(a, b) : A.writer(a, CF.change, b)),
  'admin.settings': () => ST.adminGet(),
  'admin.settings-save': (a, b) => A.writer(a, ST.adminSave, b),
  // تقييم 360: حالة الدورات ونسب الاستجابة بلا نتيجة فرد، وإغلاق نافذة مبكرًا
  'admin.f360': (_a, b) => FB.adminList(b),
  'admin.f360-close': (a, b) => A.writer(a, FB.adminClose, b),
  // تقرير فرد للدعم الفني: للمدير ذي الكتابة وحده ويُسجَّل كل فتح، وحجب ملاحظة تكشف صاحبها
  'admin.f360-report': (a, b) => A.writer(a, FB.adminReport, b),
  'admin.f360-comment': (a, b) => A.writer(a, FB.adminHideComment, b),
  // محو مقيّم بطلبه: للمدير العام وحده، بالبريد الذي كتب منه، ولا رجعة فيه
  'admin.f360-rater-find': (a, b) => FB.adminRaterFind(a, b),
  'admin.f360-rater-erase': (a, b) => A.superWriter(a, FB.adminRaterErase, b),
  // سلطة الإدارة الكاملة (قرار المالك 2026-11-30): اعتماد قائمة 360 أو إعادتها، وتسليم التقرير، وتأكيد مقيّم، بإسناد الإدارة
  'admin.f360-decide': (a, b) => A.writer(a, FB.adminDecide, b),
  'admin.f360-release': (a, b) => A.writer(a, FB.adminRelease, b),
  'admin.rater-confirm': (a, b) => A.writer(a, I.adminRaterConfirm, b),
  'admin.raters-awaiting': () => I.adminRatersAwaiting(),
  // معرض القوالب مع عيّنات طابور القرار وملخص النماذج والمبادرة (mail-journey.ts)، أو قالب واحد بمفتاحه
  'admin.mail-gallery': (_a, b) => Promise.resolve(MJ.gallery(b)),
  // «رحلة البريد»: كل نوع بريد من الفهرس الواحد بمتى ولمن وطبقته ومفتاحه الحي وعدّ سبعة أيام، ورحلة المشارك (للجميع، قراءة)
  'admin.mail-journey': (a) => MJ.mailJourney(a),
  // مركز البريد: الحصة للجميع. تشخيص عنوان ونص رسالة منتظرة (قد يحمل رابط دخول) لمن يكتب وحده، ورابط الدخول اليدوي للمدير العام
  'admin.mail-center': (a) => MC.center(a),
  // قسم «التوجيه» في مركز البريد: الإعداد ومعاينة أثر 7 أيام للجميع، والحفظ للمالك وحده عبر admin.settings-save
  'admin.notify-routing': (a) => NC.routingState(a),
  'admin.mail-trace': (a, b) => A.writer(a, MC.trace, b),
  'admin.mail-queue-body': (a, b) => A.writer(a, MC.queueBody, b),
  'admin.mail-queue-send': (a, b) => A.writer(a, MC.queueSend, b),
  'admin.mail-queue-cancel': (a, b) => A.writer(a, MC.queueCancel, b),
  'admin.mail-bounce-retry': (a, b) => A.writer(a, MD.retryBounced, b),
  'admin.mail-login-link': (a, b) => A.superWriter(a, MC.loginLink, b),
  'admin.mail-send-test': (a, b) => A.writer(a, MJ.sendTest, b),
  // «أرسل تنبيهًا» (broadcast.ts): ما يُختار منه، والمعاينة، والإرسال، والسجل
  'admin.broadcast-options': (a, b) => BC.options(a, b),
  'admin.broadcast-preview': (a, b) => BC.preview(a, b),
  'admin.broadcast-send': (a, b) => A.writer(a, BC.send, b),
  'admin.broadcast-log': (a, b) => BC.log(a, b),
  // تنبيه تجريبي عبر alertOps، ويعيد القنوات المضبوطة بلا قيمها (للمدير العام)
  'admin.alert-test': (a, b) => A.superWriter(a, S.alertTest, b),
  // صحة البريد والتنبيه: حقائق بطاقة النظرة العامة وشريط اللوحة (للمدير ذي الكتابة، والحكم في ops-health.js)
  'admin.ops-health': (a) => S.opsHealth(a),
  'admin.visits': (_a, b) => S.visits(b),
  'admin.trends': () => S.trends(),
  'admin.item-analysis': (_a, b) => S.itemReport(b),
  'admin.overview': async (a, b) => ({ ...(await A.overview(b)), mfa_required: A.needsSecondFactor(a) }),
  'admin.participants': (a, b) => A.participants(b, a),
  'admin.participant': (_a, b) => FL.participantFile(String(b.id || ''), 'admin', { viewer: { email: _a.email } }),
  // السجل الكامل لتبويب «السجل»: صفحة صفحة بمؤشر زمني، قراءة فقط (file.ts)
  'admin.participant-timeline': (_a, b) => FL.participantTimeline(b),
  'admin.peer': (_a, b) => PR.adminList(b),
  'admin.reviews': (_a, b) => A.reviews(b),
  'admin.evidence-url': (a, b) => A.evidenceUrl(a, b),
  'admin.assessment-answers': (a, b) => A.assessmentAnswers(a, b),
  // قرار الإدارة على عملها هي يُرد (own-work.ts)
  'admin.approve': notOwn(A.approve),
  'admin.approve-bulk': ownHeld(A.approveBulk),
  'admin.status': A.setStatus,
  'admin.duplicate-merge': DUP.mergeDuplicate,
  'admin.duplicate-dismiss': DUP.dismissDuplicate,
  'admin.reset-assessment': A.resetAssessment,
  'admin.capstone-reset': (a, b) => A.superWriter(a, A.resetInitiative, b),
  'admin.review': notOwn(A.reviewRequirement),
  'admin.stage-override': notOwn(A.stageOverride),
  'admin.stage-move': notOwn(A.stageMove),
  // تحكم الإدارة من تبويب «الرحلة» (المرحلة 6): قراءة ما يقبل التحكم، وتمديد موعد، وتغيير محكّم، كلها بسبب مسجّل
  'admin.journey-controls': async (_a, b) => (await import('./journey-controls.ts')).controls(b),
  'admin.due-extend': async (a, b) => A.writer(a, (await import('./journey-controls.ts')).dueExtend, b),
  'admin.journey-judge': async (a, b) => A.writer(a, (await import('./journey-controls.ts')).journeyJudge, b),
  'admin.stage-create': A.stageCreate,
  'admin.create-participant': A.createParticipant,
  'admin.participants-import': A.participantsImport,
  'admin.participant-save': A.participantSave,
  'admin.employer-gaps': (_a, b) => A.employerGapsReport(b),
  'admin.insight': () => IN.adminInsight(),
  // صف نتائج الدفعة وقائمة التعثر وطابور الخبراء في النظرة العامة (المراحل 2 و3 و4): قراءة لكل مدير
  'admin.scorecard': (a, b) => SCD.adminScorecard(a, b),
  'admin.expert-backlog': (a, b) => SCD.adminExpertBacklog(a, b),
  'admin.changes': (_a, b) => IN.adminChanges(b),
  'admin.inbox': (_a, b) => A.inbox(b),
  // مكتب اليوم 3ب: التنبيهات ونبض الدفعات، قراءة فقط بصلاحية الصندوق نفسها (today-desk.ts)
  'admin.today': (_a, b) => TD.today(b),
  // التذكير الموحد (nudges.ts): المحرك نفسه والسجل الواحد لكل مرسل. remind-stuck اسم قديم يبقى للتوافق
  'admin.remind-stuck': (a, b) => A.writer(a, NU.adminSend, b),
  'admin.nudge': (a, b) => A.writer(a, NU.adminSend, b),
  'admin.nudge-preview': NU.adminPreview,
  'admin.nudge-ledger': NU.adminLedger,
  'admin.nudge-report': NU.adminReport,
  'admin.observation-add': (a, b) => A.writer(a, OB.adminAdd, b),
  'admin.observation-remove': (a, b) => A.writer(a, OB.adminRemove, b),
  // «موعد متابعة» على مشارك (followups.ts): مواعيد صاحب الجلسة، أو مواعيد مشارك واحد
  'admin.followups': (a, b) => FU.list(a, b),
  'admin.followup-save': (a, b) => A.writer(a, FU.save, b),
  'admin.followup-done': (a, b) => A.writer(a, FU.done, b),
  'admin.participant-impact': (_a, b) => A.participantImpact(b),
  'admin.participant-delete': A.participantDelete,
  // حساب واحد بأكثر من بريد (account-emails.ts): البدائل، والربط بمعاينة ثم تطبيق ببصمتها، والأساسي، والحذف
  'admin.participant-emails': (a, b) => AE.adminEmails(a, b),
  'admin.participant-link-plan': (a, b) => A.writer(a, AE.linkPreview, b),
  'admin.participant-link': (a, b) => A.writer(a, AE.linkApply, b),
  'admin.participant-email-primary': (a, b) => A.writer(a, AE.emailMakePrimary, b),
  'admin.participant-email-remove': (a, b) => A.writer(a, AE.emailRemove, b),
  'admin.sus': () => SU.adminSummary(),
  'admin.erasures': () => PV.pendingList(),
  // قرار طلب الحذف من ملف المشارك (erasure.ts): القراءة لكل مدير، والقرار للمدير العام (requireSuper داخل كل دالة)
  'admin.erasure-get': (a, b) => ER.get(a, b),
  'admin.erasure-execute': ER.execute,
  'admin.erasure-decline': ER.decline,
  'admin.erasure-withdrawn': ER.withdrawn,
  'admin.catalog': (_a, b) => A.catalog(b),
  // الكتاب الأم: يقرؤه كل مدير، ويعلّق ويحسم المدير الكاتب بعامل ثانٍ (master-book.ts)
  'admin.book': (a) => MB.book(MB.adminViewer(a)),
  'admin.book-comment': (a, b) => A.writer(a, (x, y) => MB.addComment(MB.adminViewer(x), y), b),
  'admin.book-comment-delete': (a, b) => A.writer(a, (x, y) => MB.deleteComment(MB.adminViewer(x), y), b),
  'admin.book-comment-status': (a, b) => A.writer(a, (x, y) => MB.setStatus(MB.adminViewer(x), y), b),
  'admin.book-proposal-save': (a, b) => A.writer(a, (x, y) => BP.saveProposal(MB.adminViewer(x), y), b),
  'admin.book-proposal-status': (a, b) => A.writer(a, (x, y) => BP.moveProposal(MB.adminViewer(x), y), b),
  'admin.book-proposal-edit': (a, b) => A.writer(a, (x, y) => BP.proposeFromEdit(MB.adminViewer(x), y), b),
  'admin.book-release': (a, b) => A.superWriter(a, () => BR.releaseState(), b),
  'admin.book-release-start': (a, b) => A.superWriter(a, BR.releaseStart, b),
  'admin.book-release-pr': (a, b) => A.superWriter(a, BR.releaseOpenPr, b),
  'admin.book-release-publish': (a, b) => A.superWriter(a, BR.releasePublish, b),
  // مشاركة الكتاب: إضافة خبير إلى لجنة المحتوى أو القياس أو إزالته (العضوية نفسها في ملفه)
  'admin.book-reader': (a, b) => A.writer(a, MB.setReader, b),
  'admin.track': (_a, b) => A.track(b),
  'admin.orgs': () => A.orgs(),
  'admin.org': (a, b) => A.org(b).then((r: any) => (Array.isArray(r?.participants) ? { ...r, participants: A.contactFor(a, r.participants) } : r)),
  // رموز الرعاية لكل جهة (sponsor-codes.ts): القراءة لكل مدير، والإنشاء والتعديل لمن يكتب كتحرير الجهة
  'admin.sponsor-codes': (_a, b) => SC.adminList(b),
  'admin.sponsor-code-create': (a, b) => A.writer(a, SC.adminCreate, b),
  'admin.sponsor-code-update': (a, b) => A.writer(a, SC.adminUpdate, b),
  // دفعة استقبال الجهة وقائمة انتظارها، وأداة إلحاق من لا دفعة له بمعاينة ثم تطبيق ببصمة الخطة (cohort-intake.ts)
  'admin.org-intake': (_a, b) => CI.adminOrgIntake(b),
  'admin.cohortless-plan': (a, b) => A.writer(a, CI.cohortlessPlanView, b),
  'admin.cohortless-apply': (a, b) => A.writer(a, CI.cohortlessApply, b),
  'admin.assign-org': A.assignOrg,
  'admin.org-impact': C.orgImpact,
  'admin.org-finance': Y.adminOrgFinance,
  'admin.coordinator': C.adminGet,
  'admin.coordinator-save': C.adminSave,
  'admin.coordinator-invite': C.adminInvite,
  'admin.coordinator-status': C.adminSetStatus,
  'admin.coordinator-revoke': C.adminRevokeSessions,
  'admin.coordinator-remove': (a, b) => A.superWriter(a, C.adminRemove, b),
  'admin.coordinator-preview': C.adminPreview,
  'admin.org-journey': C.adminJourney,
  // خريطة رحلة الدفعة في ملفها: قراءة بمنطق org-journey وصلاحيته نفسها
  'admin.cohort-journey': C.adminCohortJourney,
  // وقت آخر زيارة المدير للدفعة (المرحلة 3 من تشغيل الدفعة): علامة قراءة له وحده بعد عرض شريط «منذ آخر زيارة»، لكل حساب إدارة
  'admin.cohort-visit': (a, b) => CV.adminCohortVisit(a, b),
  // جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): قراءة لكل حساب إدارة كـ admin.cohort-journey، والتنزيل بالنقطة نفسها
  'admin.progress-table': (a, b) => { if (b.export === true) A.requireConfirmed(a); return PT.adminProgressTable(a, b); },
  'admin.progress-readiness': PT.adminProgressReadiness,
  'admin.book-preview': (_a, b) => A.bookPreview(b),
  'admin.submissions': (_a, b) => A.submissions(b),
  'admin.submission': (_a, b) => A.submission(b),
  'admin.review-submission': notOwn(A.reviewSubmission, submissionOwner),
  // بطاقة تأخرت عند المستشار أكثر من يومي عمل: اعتماد نيابةً أو إعادة إسناد إلى الفريق، بسبب مكتوب وقيد تدقيق
  // «اعتمد نيابة» اعتماد كغيره، و«أعد الإسناد» يحيل بطاقته إلى غيره فيبقى له
  'admin.card-action': notOwn(A.cardAction, (b) => (b.card_action === 'reassign' ? null : submissionOwner(b))),
  'admin.review-bulk': notOwn(A.reviewBulk),
  'admin.save': A.save,
  'admin.delete': A.remove,
  'admin.reorder': A.reorder,
  'admin.requirement-move': A.requirementMove,
  'admin.clone-instrument': A.cloneInstrument,
  'admin.activate-instrument': A.activateInstrument,
  'admin.lab': () => L.adminOverview(),
  'admin.lab-item': (a, b) => A.writer(a, L.adminItem, b),
  'admin.lab-grant': (a, b) => A.writer(a, L.adminGrant, b),
  'admin.lab-revoke': (a, b) => A.writer(a, L.adminRevoke, b),
  'admin.lab-preview': (_a, b) => L.adminPreview(b),
  'admin.lab-cards': (_a, b) => L.adminCards(b),
  'admin.certificates': (_a, b) => Z.list(b),
  // صفحات القادة العامة: مراجعة النبذة بعد النشر والإيقاف بسبب مسجّل (public-profile.ts)، ولا نشر نيابة عن القائد
  'admin.public-profiles': (a, b) => PP.adminList(a, b),
  'admin.public-profile': (a, b) => A.writer(a, PP.adminAct, b),
  'admin.certificate': (_a, b) => Z.get(b),
  'admin.certificate-issue': (a, b) => A.writer(a, Z.issue, b),
  // D05: التعليق والإلغاء اليدويان للمدير العام وحده بتعليل
  // ما حُجب من شهادات المعتمدين يصدر من تقييمهم المعتمد نفسه (issueHeld)
  'admin.certificate-issue-held': (a, b) => A.writer(a, Z.issueHeld, b),
  'admin.certificate-revoke': (a, b) => A.superWriter(a, Z.revoke, b),
  'admin.certificate-reissue': (a, b) => A.writer(a, Z.reissue, b),
  'admin.certificate-reissue-org': (a, b) => A.superWriter(a, Z.reissueOrg, b),
  'admin.cert-preview': (_a, b) => Z.preview(b),
  'admin.cert-settings': () => Z.settingsGet(),
  'admin.cert-settings-save': (a, b) => A.writer(a, Z.settingsSave, b),
  'admin.activities': () => V.overview(),
  'admin.workshop-save': (a, b) => A.writer(a, V.workshopSave, b),
  'admin.workshop-delete': (a, b) => A.writer(a, V.workshopDelete, b),
  'admin.workshop-invite': (a, b) => A.writer(a, V.workshopInvite, b),
  'admin.workshop-qr': (_a, b) => V.workshopQr(b),
  'admin.workshop-attendance': (_a, b) => V.workshopAttendance(b),
  // أيام الورشة في بطاقة المرحلة (W3): قراءة، والكتابة بـadmin.workshop-save نفسه
  'admin.cohort-workshops': (_a, b) => V.cohortWorkshops(b),
  // شبكة الأيام (باني الرحلة v4، المرحلة 1 «الندوة»، nadwa-days.ts): القراءة، والمولّد و«كرّر لمجموعة» وتحرير اليوم بغلاف writer
  'admin.days-grid': (_a, b) => ND.grid(b),
  'admin.days-generate': (a, b) => A.writer(a, ND.generate, b),
  'admin.days-copy': (a, b) => A.writer(a, ND.copy, b),
  'admin.days-edit': (a, b) => A.writer(a, ND.editDay, b),
  'admin.days-add': (a, b) => A.writer(a, ND.addDay, b),
  'admin.workshop-mark': (a, b) => A.writer(a, V.workshopMark, b),
  // ورقة الحضور: تسجيل وإلغاء جماعيان بحفظ واحد، بالكاتب نفسه والتحقق نفسه لكل مشارك (activities.ts: markBatch)
  'admin.workshop-mark-bulk': (a, b) => A.writer(a, V.workshopMarkBulk, b),
  'admin.coaching-mark': (a, b) => A.writer(a, V.coachingMark, b),
  'admin.coaching-add': (a, b) => A.writer(a, V.coachingAdd, b),
  'admin.coach-available': (a, b) => A.writer(a, V.coachAvailable, b),
  // الجلسة الجماعية مع المستشار (تصور تشغيل الدفعة، المرحلة 5، coaching-groups.ts): المعاينة والقائمة قراءة، والباقي بغلاف writer
  'admin.coaching-groups': (_a, b) => CG.adminList(b),
  'admin.coaching-group-preview': (_a, b) => CG.preview(b),
  'admin.coaching-group-save': (a, b) => A.writer(a, CG.save, b),
  'admin.coaching-group-cancel': (a, b) => A.writer(a, CG.cancel, b),
  'admin.coaching-group-remove': (a, b) => A.writer(a, CG.removeMember, b),
  'admin.coaching-group-mark': (a, b) => A.writer(a, CG.adminMark, b),
  // المتابعات: إضافة مدعوين إلى جلسة قائمة بالمعاينة نفسها (قراءة ثم كتابة)، وإعادة إرسال الدعوة بمهلة
  'admin.coaching-group-candidates': (_a, b) => CG.addPreview(b),
  'admin.coaching-group-add': (a, b) => A.writer(a, CG.addMembers, b),
  'admin.coaching-group-resend': (a, b) => A.writer(a, CG.resend, b),
  'admin.impact': (_a, b) => I.adminReport(b),
  'admin.curriculum': (_a, b) => A.curriculum(b),
  'admin.programs': () => G.list(),
  // مع participant_id: حقوق مشارك واحد لملفه (admin-core-12)، وبدونه لوحة المدفوعات كاملة
  'admin.payments': (_a, b) => (b.participant_id ? Y.participantEntitlements(String(b.participant_id)) : Y.adminOverview()),
  'admin.sponsor-requests': () => R.adminList(),
  'admin.sponsor-decide': R.adminDecide,
  'admin.payment': Y.adminPayment,
  'admin.payment-note': Y.adminPaymentNote,
  'admin.payment-remind': Y.adminPaymentRemind,
  'admin.payment-settings': (a, b) => A.superWriter(a, Y.adminSettings, b),
  'admin.payment-grant': Y.adminGrant,
  'admin.payment-reconcile': Y.adminReconcile,
  'admin.payment-held': Y.adminHeld,
  'admin.experts': () => E.adminList(),
  // ملف الخبير ومعه تكليفاته من مصادرها وعدد من يخدمهم (قراءة؛ التحرير من فريق الدفعة)
  'admin.expert': async (a, b) => ({ ...(await E.adminGet(a, b)), assignments: await TM.assignmentsOf(String(b.id || ''), { withCounts: true }) }),
  'admin.expert-save': E.adminSave,
  'admin.expert-invite': E.adminInvite,
  'admin.expert-set-status': E.adminSetStatus,
  'admin.expert-match': E.adminMatch,
  'admin.expert-assign': E.adminAssign,
  'admin.expert-requests': (_a, b) => E.adminRequests(b),
  'admin.expert-request-cancel': E.adminCancelRequest,
  'admin.expert-request-retry': E.adminRetryRequest,
  // إعادة الإسناد (قرار المالك 2026-11-22): خيارات الخبراء للطلب قراءة، والتغيير كتابة يفحص الصلاحية داخله
  'admin.expert-reassign-options': E.adminReassignOptions,
  'admin.expert-reassign': E.adminReassign,
  'admin.expert-request-complete': E.adminCompleteRequest,
  'admin.program': (_a, b) => G.program(b),
  // تعريف الدفعة لنوافذها (P5): المحرر والجدول يقرآن المراحل والمتطلبات من نسختها المثبتة أو برنامجها الحي
  'admin.cohort-definition': (_a, b) => G.cohortDefinitionFor(b),
  'admin.program-save': (a, b) => A.writer(a, G.programSave, b),
  // لوحة السبرنتات (sprints.ts): القراءة لكل مدير، والحفظ والإنشاء من قالب للكاتب
  'admin.sprint-board': async (_a, b) => (await import('./sprints.ts')).sprintBoard(b),
  'admin.sprint-save': async (a, b) => A.writer(a, (await import('./sprints.ts')).sprintSave, b),
  'admin.sprint-create': async (a, b) => A.writer(a, (await import('./sprints.ts')).sprintCreate, b),
  'admin.program-archive': (a, b) => A.writer(a, G.programArchive, b),
  // إثبات المستوى (level-proofs.ts): القائمة والمفتاح للقراءة، والإجابات وما بعدها لمن له الكتابة
  'admin.proofs': () => LP.adminList(),
  'admin.proof': (a, b) => A.writer(a, (x, y) => LP.open({ type: 'admin', email: x.email }, y), b),
  'admin.proof-read': (a, b) => A.writer(a, (x, y) => LP.read({ type: 'admin', email: x.email }, y), b),
  'admin.proof-talk': (a, b) => A.writer(a, (x, y) => LP.talk({ type: 'admin', email: x.email }, y), b),
  'admin.proof-start': (a, b) => A.writer(a, LP.startTalk, b),
  'admin.proof-objection': (a, b) => A.writer(a, LP.resolveObjection, b),
  'admin.level-opening': () => LP.openingState(),
  'admin.level-opening-save': (a, b) => A.writer(a, LP.openingSave, b),
  // إعداد وثيقة المبادرة للبرنامج (م5): يقرؤه كل حساب إدارة، ويحفظه الأدمن والمدير العام
  'admin.capstone-settings': (_a, b) => CS.get(b),
  'admin.capstone-settings-save': (a, b) => A.writer(a, CS.save, b),
  // إعداد الاجتياز للدفعة (المرحلة هـ): الصيغة بمعاينة، والمعيار والعتبة الخاصة بها
  'admin.cohort-pass': (_a, b) => CS.cohortPassGet(b),
  'admin.cohort-pass-save': (a, b) => A.writer(a, CS.cohortPassSave, b),
  'admin.program-version': (a, b) => A.writer(a, G.programPublish, b),
  'admin.program-effect': (_a, b) => G.programPublishPreview(b),
  'admin.program-restore': (a, b) => A.superWriter(a, G.programRestore, b),
  'admin.program-compare': (_a, b) => G.programCompare(b),
  'admin.cohort-save': (a, b) => A.writer(a, G.cohortSave, b),
  // خطة الدفعة (R2a): المعاينة والسجل قراءة لكل مدير، والحفظ والتراجع (وكل op غيرهما) للكاتب وحده كـadmin.cohort-save
  'admin.cohort-plan': (a, b) => (b?.op === 'preview' || b?.op === 'history' ? CP.cohortPlanAction(a, b) : A.writer(a, CP.cohortPlanAction, b)),
  'admin.milestones': (_a, b) => G.milestones(b),
  'admin.hall': (_a, b) => H.adminState(b),
  'admin.demo-open': (a, b, ctx) => A.writer(a, (x, y) => D.open(x, y, ctx), b),
  'admin.demo-reset': (a, b) => A.superWriter(a, D.reset, b),
  // روابط التجربة: القائمة والإنشاء والإلغاء للمدير ذي الكتابة كفتح العرض نفسه، وكلها في السجل
  'admin.demo-links': (a) => A.writer(a, () => D.linkList(), {}),
  // حساب الدفعة التجريبي (المرحلة 2): حالته وروابط تجربته في ملف الدفعة. للكاتب كبطاقة الحساب العام، والفتح والإنشاء والضبط
  // بالأفعال نفسها أعلاه ومعها cohort_id
  'admin.demo-cohort': (a, b) => A.writer(a, (_x, y) => D.cohortStatus(y), b),
  // مستوى الحساب التجريبي من ملف الدفعة (تصور «اعرض كما يراه»، المرحلة 1): يعيده ويضبطه، وسطر demo.level باسم المدير
  'admin.demo-set': (a, b) => A.writer(a, D.setLevel, b),
  // الحساب المطابق لمشارك (المرحلة 2): ينسخ المستوى والمرحلة والفتح وحدها إلى حساب دفعته التجريبي، والسبب في سطر demo.match
  'admin.demo-match': (a, b) => A.writer(a, D.matchParticipant, b),
  'admin.demo-link-create': (a, b) => A.writer(a, D.linkCreate, b),
  'admin.demo-link-revoke': (a, b) => A.writer(a, D.linkRevoke, b),
  'admin.hall-open': (a, b) => A.writer(a, H.open, b),
  'admin.hall-step': (a, b) => A.writer(a, H.step, b),
  'admin.hall-split': (a, b) => A.writer(a, H.split, b),
  'admin.hall-assign': (a, b) => A.writer(a, H.assign, b),
  'admin.hall-close': (a, b) => A.writer(a, H.close, b),
  'admin.katon': (_a, b) => KT.adminList(b),
  'admin.katon-topic-save': (a, b) => A.writer(a, KT.topicSave, b),
  'admin.katon-sentence-save': (a, b) => A.writer(a, KT.sentenceSave, b),
  'admin.katon-sentence-delete': (a, b) => A.writer(a, KT.sentenceDelete, b),
  'admin.katon-points': (a, b) => A.writer(a, KT.pointsSave, b),
  'admin.final-eval': (a, b) => FL.adminFinalGet(a, b),
  'admin.final-eval-save': (a, b) => A.writer(a, F.save, b),
  'admin.final-eval-vote': (a, b) => A.writer(a, F.vote, b),
  'admin.final-eval-reopen': (a, b) => A.writer(a, F.reopen, b),
  'admin.final-eval-config': (a, b) => A.writer(a, F.config, b),
  'admin.cohort-groups': (_a, b) => G.cohortGroups(b),
  // فريق الدفعة في نقطة واحدة، وملخصه لكل دفعة في صفحة الجهة (team.ts)
  'admin.cohort-team': (a, b) => TM.cohortTeam(b, a),
  'admin.cohort-visibility': (a, b) => VS.adminCohortGet(a, b),
  'admin.cohort-visibility-save': (a, b) => A.writer(a, VS.adminCohortSave, b),
  // هوية الدفعة في وثيقة المبادرة (cohort-brand.ts): اسم البرنامج وشعاره ولونه
  'admin.cohort-identity': (a, b) => CB.adminGet(a, b),
  'admin.cohort-identity-save': (a, b) => A.writer(a, CB.adminSave, b),
  // معاينة ملف مشارك بعين المستشار أو الخبير المسند: الحمولة الحقيقية نفسها التي تصلهما (file.ts)، للمدير ذي الكتابة
  'admin.preview-as': (a, b) => A.writer(a, FL.adminPreviewAs, b),
  'admin.org-team': (_a, b) => TM.orgTeam(b),
  'admin.team-add': (a, b) => A.writer(a, TM.teamAdd, b),
  'admin.team-remove': (a, b) => A.writer(a, TM.teamRemove, b),
  // أدوار فريق الدفعة (فرق الخبراء، المرحلة 1): تغيير الدور، واعتماد النائب بفصل الواجبات، وتفعيل اطلاع الفريق
  'admin.team-set-role': (a, b) => A.writer(a, TM.teamSetRole, b),
  'admin.team-deputy-approve': (a, b) => A.writer(a, TM.deputyApprove, b),
  'admin.cohort-team-enable': (a, b) => A.writer(a, TM.teamEnable, b),
  'admin.cohort-approval-policy': (a, b) => A.writer(a, TM.approvalPolicySave, b),
  // 2هـ: استثناء المبادرة. بلا signers عرض، وبه حفظ للكاتب وحده
  'admin.initiative-approval-policy': (a, b) => (b.signers == null ? F.initiativePolicyGet(b) : A.writer(a, F.initiativePolicySave, b)),
  // تعيين محكّم للجهة (الميزة 2): معاينة ثم تأكيد، ويكتب على دفعاتها غير المغلقة ومحكّمها الافتراضي للمستقبلية
  'admin.org-assign': (a, b) => A.writer(a, TM.orgAssign, b),
  'admin.cohort-group-save': (a, b) => A.writer(a, G.cohortGroupSave, b),
  'admin.cohort-group-assign': (a, b) => A.writer(a, G.cohortGroupAssign, b),
  'admin.cohort-groups-auto': (a, b) => A.writer(a, G.cohortGroupsAuto, b),
  'admin.milestone-save': (a, b) => A.writer(a, G.milestoneSave, b),
  'admin.milestone-delete': (a, b) => A.writer(a, G.milestoneDelete, b),
  'admin.participant-milestone': (a, b) => A.writer(a, G.participantMilestone, b),
  'admin.cohort-upgrade': (a, b) => A.writer(a, G.cohortUpgrade, b),
  'admin.cohort-enroll': (a, b) => A.writer(a, G.cohortEnroll, b),
  // قائمة المبادرات على الخادم (initiative-list.ts، المرحلة 1أ): بلا page الوضع القديم لـPlatformHealth وPalette، ومعه صفحة وعدادات وجهية
  'admin.capstones': (_a, b) => IL.listInitiatives({ kind: 'admin' }, b),
  // تنزيل كل النتائج بالفلاتر نفسها بسقف صريح، والتواصل لا يصل «عرض فقط» (contactFor)، وسطر capstones.export ولو قُص
  'admin.capstones-export': (a, b) => A.confirmed(a, (x, y) => IL.exportInitiatives({ kind: 'admin', admin: x }, y), b),
  'admin.capstone': (a, b) => X.adminGet(b, a),
  // مسيرة الوثيقة وخط أساسها (الوثيقة الحية، المرحلة الأولى): القراءة والمقارنة لكل مدير، والتقييم وإعادة التحديد للكاتب
  'admin.capstone-journey': (_a, b) => X.adminJourney(b),
  // ما تغيّر في فصل منذ قراءة الخبير (المرحلة 5 من صفحة المبادرة): قراءة لكل مدير كصفحة المبادرة نفسها
  'admin.capstone-chapter-since': (_a, b) => X.adminChapterSince(b),
  // سلسلة ملاحظات الفصل (المرحلة 7): «تمت» وإعادة الفتح بإذن الكتابة؛ رسالة الفريق نفسها تمر بـadmin.review-submission (note_only)
  'admin.chapter-note-state': (a, b) => A.writer(a, async (w, x) => { const N = await import('./chapter-notes.ts'); const r: any = await N.setState('admin', w.email, x, N.chapterGuard); return A.withChapterSlice(r, x, String(r?.submission_id || ''), w.email); }, b),
  'admin.capstone-baseline-assess': (a, b) => A.writer(a, X.adminBaselineAssess, b),
  'admin.capstone-baseline-reset': (a, b) => A.writer(a, X.adminBaselineReset, b),
  // اختبار توافق الرأي الآلي قبل تفعيله (المرحلة الثالثة): القراءة لكل مدير، والتشغيل والإيقاف للمدير العام (كلفة نموذج)
  'admin.capstone-ai-eval': async (a, b) => (await import('./capstone-ai.ts')).evalState(a, b),
  'admin.capstone-ai-eval-start': async (a, b) => A.superWriter(a, (await import('./capstone-ai.ts')).evalStart, b),
  'admin.capstone-ai-eval-cancel': async (a, b) => A.superWriter(a, (await import('./capstone-ai.ts')).evalCancel, b),
  // الرأي الثاني عند الاستثناء وتقرير المعايرة وملف أي نسخة (المرحلة الرابعة): القراءة لكل مدير، والإسناد والإلغاء والقرار للكاتب
  'admin.capstone-second-request': (a, b) => A.writer(a, SO.adminSecondRequest, b),
  'admin.capstone-second-cancel': (a, b) => A.writer(a, SO.adminSecondCancel, b),
  'admin.capstone-second-decide': (a, b) => A.writer(a, X.adminSecondDecide, b),
  'admin.capstone-calibration': (a, b) => SO.adminCalibration(a, b),
  // لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): لوحة الدفعة ولوحة القرار، والكتابة للمدير ذي الكتابة وحده
  'admin.panel-get': async (_a, b) => (await import('./panel-admin.ts')).adminPanelGet(b),
  'admin.panel-item': async (_a, b) => (await import('./panel-admin.ts')).adminPanelItem(b),
  'admin.panel-set': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelSet, b),
  'admin.panel-call': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelCall, b),
  'admin.panel-member': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelMember, b),
  'admin.panel-assign': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelAssign, b),
  'admin.panel-release': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelRelease, b),
  'admin.panel-unassign': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelUnassign, b),
  'admin.panel-close': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelClose, b),
  'admin.panel-export': async (a, b) => A.writer(a, (await import('./panel-admin.ts')).adminPanelExport, b),
  'admin.capstone-saved-doc': (a, b) => A.confirmed(a, X.adminSavedDoc, b),
  // تحميل الوثيقة النهائية PDF (المرحلة 21): الوثيقة وتذكرة مربوطة ببصمتها، ويُسجَّل admin.docExport. قراءة، فلكل مدير
  'admin.doc-export': (a, b) => A.confirmed(a, X.adminDocExport, b),
  // حزمة الوثائق من القائمة (تصور ZIP 2026-12-06): النطاق بالفلاتر أو المحدد، وسطر admin.docs-bundle واحد. قراءة، فلكل مدير
  'admin.docs-bundle': async (a, b) => { if (b.dry !== true) A.requireConfirmed(a); return (await import('./docs-bundle.ts')).adminDocsBundle(a, b); },
  // النموذج المعتمد للحزمة (المرحلة 5): القراءة لكل مدير، والاعتماد للكاتب
  'admin.docs-template': async () => (await import('./docs-bundle.ts')).adminDocsTemplate(),
  'admin.docs-template-save': async (a, b) => A.writer(a, (await import('./docs-bundle.ts')).adminDocsTemplateSave, b),
  // تصدير مبادرات الدفعة (المرحلة 1): ملخص المعتمد بلا بيانات تواصل، وسطر cohort_export لكل طلب
  'admin.cohort-export': (a, b) => { if (b.count_only !== true) A.requireConfirmed(a); return CX.adminExport(a, b); },
  // تنزيل بيانات المشاركين بالمجموعات (تصور 2026-12-01): لكل أدوار اللوحة، والتواصل لا يصل «عرض فقط»، وسطر participants_export
  'admin.participants-export': (a, b) => A.confirmed(a, PX.adminParticipantsExport, b),
  'admin.capstone-quality': () => X.adminQualityReport(),
  'admin.capstone-review': (a, b) => A.writer(a, X.adminReview, b),
  'admin.capstone-appeal': (a, b) => A.writer(a, X.adminAppeal, b),
  'admin.capstone-sponsor': (a, b) => A.writer(a, X.adminSponsor, b),
  // اعتماد المقبولة المعلقة (قرار المالك 2026-12-02): dry يعرض العدد أولًا، والتنفيذ مدقق لكل وثيقة
  'admin.capstone-approve-pending': (a, b) => A.writer(a, X.adminApprovePending, b),
  // الإجراءات الجماعية (المرحلة 5): تذكير وإسناد مراجع واعتماد المقبولة، بمعاينة ثم دفعات من 50 وسطر تدقيق لكل بند
  'admin.capstones-bulk': (a, b) => A.writer(a, CBK.adminBulk, b),
  'admin.capstone-update': (a, b) => A.writer(a, X.adminCoreUpdate, b),
  // طلب تعديل البطاقة المعتمدة: الإدارة ترى وتتجاوز قرار الخبير بسبب مكتوب
  'admin.card-request': (_a, b) => CRO.reopenForDecider(String(b.participant_id || '')),
  'admin.card-reopen': (a, b) => A.writer(a, (x, y) => CRO.reopenDecide({ email: x.email }, y, 'admin'), b),
  // قرار الأدمن في رمز التحقق (المرحلة 33): يتبع صاحبها أو إظهار أو منع، بصلاحية الكتابة
  'admin.capstone-options': (a, b) => A.writer(a, X.adminOptions, b),
  'admin.outcomes': (_a, b) => T.adminOutcomes(b),
  // المساعد الآلي (agent-admin.ts): القراءة للمدير العام أو المالك، والكتابة superWriter، والمفتاح بتحقق إضافي من admin-api
  // «التوجيه والإرشاد» G3: أعداد وإنفاق بلا نص، للمدير العام والمالك كشاشة المساعد
  'admin.guide-report': (a) => { AG.requireAgentRead(a); return GU.guideReport(); },
  // G4a: تقييم الدقة والدفعة التجريبية، للمدير العام والمالك. البدء والخطوة والتفعيل بغلاف superWriter
  // H1: تبويبا «التوجيه والإرشاد» و«إتاحة التوجيه»
  'admin.guide-dashboard': (a) => GA.dashboard(a),
  'admin.guide-toggle': (a, b) => A.superWriter(a, GA.toggle, b),
  'admin.guide-orgs': (a) => GA.orgs(a),
  'admin.guide-org-set': (a, b) => A.superWriter(a, GA.orgSet, b),
  // فحص الاتصال بالنموذج: نداء أدنى بمعاملات الإنتاج، والسبب المحجوب للمدير وحده
  'admin.guide-probe': (a, b) => A.superWriter(a, GA.probe, b),
  // بطاقات الإجابة (المرحلة 3): القراءة لمن يقرأ المساعد، والكتابة للمدير العام بغلاف superWriter
  'admin.guide-answers': (a) => GB.list(a),
  'admin.guide-answer-save': (a, b) => A.superWriter(a, GB.save, b),
  'admin.guide-answer-publish': (a, b) => A.superWriter(a, GB.publish, b),
  'admin.guide-answer-status': (a, b) => A.superWriter(a, GB.setStatus, b),
  'admin.guide-answer-seed': (a, b) => A.superWriter(a, GB.seed, b),
  'admin.guide-unanswered': (a) => GB.unanswered(a),
  'admin.guide-eval': (a) => GE.evalState(a),
  // H2: مراجعة المجموعة وتعديل حالاتها، والاعتماد للمالك وحده (يُفحص داخل الدالة)
  'admin.guide-eval-cases': (a) => GE.setGet(a),
  'admin.guide-eval-case': (a, b) => A.superWriter(a, GE.caseSave, b),
  'admin.guide-eval-import': (a, b) => A.superWriter(a, GE.casesImport, b),
  'admin.guide-eval-approve': (a, b) => A.superWriter(a, GE.setApprove, b),
  'admin.guide-eval-results': (a, b) => GE.evalResults(a, b),
  'admin.guide-eval-start': (a, b) => A.superWriter(a, GE.evalStart, b),
  'admin.guide-eval-step': (a, b) => A.superWriter(a, GE.evalStep, b),
  'admin.guide-pilots': (a) => GE.pilotList(a),
  'admin.guide-pilot-set': (a, b) => A.superWriter(a, GE.pilotSet, b),
  // H3: سجل المحادثات. القراءة للمالك وللمدير العام بمنحه (تُفحص حية وتُسجَّل)، والمنح للمالك وحده
  'admin.guide-transcript-access': (a) => GT.accessState(a),
  'admin.guide-transcripts': (a) => GT.list(a),
  'admin.guide-transcript': (a, b) => GT.transcript(a, b),
  'admin.guide-transcript-grants': (a) => GT.grants(a),
  'admin.guide-transcript-grant': (a, b) => A.superWriter(a, GT.grantSet, b),
  // H4: رد غير دقيق ← حالة تقييم، وتوجيهات المالك للمساعد
  'admin.guide-flag': (a, b) => A.superWriter(a, GT.flagReply, b),
  'admin.guide-week': (a) => GT.weeklyReview(a),
  'admin.guide-rules': (a, b) => A.superWriter(a, GT.rulesSave, b),
  'admin.agent-state': (a) => AG.state(a),
  'admin.agent-usage': (a) => AG.usage(a),
  'admin.agent-conversations': (a, b) => AG.conversations(a, b),
  // نص المحادثة قد يحمل ما كتبه الزائر من بيانات تواصله، ولا يحجبه اسم حقل: جلسة الاطلاع تؤكد أولًا
  'admin.agent-transcript': (a, b) => { if (a.reading) A.requireConfirmed(a); return AG.transcript(a, b); },
  'admin.agent-eval-runs': (a) => AG.evalRuns(a),
  'admin.agent-eval-run': (a, b) => AG.evalRun(a, b),
  'admin.agent-enable': (a, b) => A.superWriter(a, AG.enable, b),
  'admin.agent-eval-start': (a, b) => A.superWriter(a, AG.evalStart, b),
  'admin.agent-eval-step': (a, b) => A.superWriter(a, AG.evalStep, b),
  'admin.agent-eval-cancel': (a, b) => A.superWriter(a, AG.evalCancel, b),
  'admin.agent-key-set': (a, b) => A.superWriter(a, AG.keySet, b),
  'admin.agent-key-clear': (a, b) => A.superWriter(a, AG.keyClear, b),
};

// كل رد يعلن (x-idem) إن كان مفتاح منع التكرار محفوظًا، فيعرف العميل أن إعادة الكتابة مأمونة (idempotency.ts، ش9)
// وكل رد يعلن قبول ترويسة x-client-build (المرحلة 4): العميل لا يرسلها قبل أن يقرأ هذا، فلا يسقط طلب لخادم أقدم لا يأذن بها
// وكل رد يُقاس زمنه باسم فعله (المرحلة 0، action-timing.ts): ترويسة Server-Timing وعينة مجمّعة بالساعة، أرقام بلا بيانات
const TIMED = new WeakMap<Request, string>();
Deno.serve(async (req) => {
  const t0 = performance.now();
  // وعدد استعلامات القاعدة ومجموع زمنها في نطاق الطلب (db-count.ts)
  const [res, tally] = await DC.counted(() => freshScope(async () => advertiseBuild(IK.advertise(await handle(req)))));
  const ms = performance.now() - t0;
  try { if (!res.headers.has('server-timing')) res.headers.set('server-timing', `total;dur=${ms.toFixed(1)}`); } catch { /* ترويسات غير قابلة للتعديل */ }
  AT.observe(TIMED.get(req), res.status, ms, tally);
  return res;
});
// Server-Timing (W3C): auth = من بدء الفعل إلى نهاية التحقق والبوابات، run = الفعل نفسه. أرقام بلا بيانات
export const SLOW_XP_MS = 1500;
export function withTiming(res: Response, action: string, tAuth: number, tRun: number, now = performance.now()) {
  const auth = Math.max(0, tRun - tAuth), run = Math.max(0, now - tRun);
  try { res.headers.set('server-timing', `auth;dur=${auth.toFixed(1)}, run;dur=${run.toFixed(1)};desc="${action}"`); } catch { /* ترويسات غير قابلة للتعديل */ }
  if (auth + run >= SLOW_XP_MS) console.warn(`leaders-api slow ${action} ${Math.round(auth + run)}ms auth=${Math.round(auth)} run=${Math.round(run)}`);
  return res;
}
export function advertiseBuild(res: Response) {
  if (!res.headers.has('x-client-build')) res.headers.set('x-client-build', 'on');
  return res;
}

async function handle(req: Request): Promise<Response> {
  // الإلغاء بنقرة: الرابط الجديد على leaders-hooks (mail-prefs.js)، وهذا للروابط التي خرجت في بريد سابق
  const unsub = new URL(req.url).searchParams.get('unsubscribe');
  if (unsub !== null) return await unsubscribeRequest(req, unsub);
  if (req.method === 'OPTIONS') return preflight(req);
  if (req.method !== 'POST') return reply(req, { success: false, message: 'Method not allowed' }, 405);
  let action = '';
  // معرّف بناء الواجهة من الترويسة (المرحلة 4، البند 4): يُسجَّل مع الرفض والخطأ الداخلي وفي التنبيه، فيُعرف أي بناء أصابه
  const build = cleanBuild(req.headers.get('x-client-build')) || null;
  let writing = false;
  try {
    const b: Body = await req.json().catch(() => ({}));
    action = String(b.action || '');
    // الفعل المعروف وحده يُقاس باسمه، فلا يملأ اسم مصطنع جدول الأزمنة
    if (open[action] || participant[action] || coordinator[action] || expert[action] || admin[action]) TIMED.set(req, action);
    // عميل أقدم من الحد الأدنى (المرحلة 5 البند 7، _shared/client-compat.js): رد واحد يفهمه العميل فيدعو إلى التحديث،
    // بدل خطأ في منتصف الشاشة. العميل بلا مستوى (أقدم من هذه المرحلة) يُخدم كما كان، والرصد من جهة العميل معفى
    if (needsUpdate(clientLevelOf(req.url), action)) throw new Fail('صدر تحديث للمنصة، فحدّث الصفحة.', 426, 'update_required');
    const ctx = { ip: clientIp(req), ua: req.headers.get('user-agent')?.slice(0, 300) || null, build, keep: b.keep !== false };
    // مفتاح منع التكرار يُؤخذ ويُحذف من الجسم قبل أي فعل، ويُستعمل لكتابات الأدوار ذات الجلسة وحدها (فاعل معروف)
    const key = IK.takeKey(action, b);
    const once = async (role: string, id: string, run: () => Promise<unknown>) => IK.withIdempotency(req, action, b, key, key ? await IK.actorHash(role, id) : null, run);

    // ذاكرة صندوق الخبير (file.ts): كل فعل غير قراءة يفرغها، فلا يبقى رقم قديم بعد كتابة من أي دور
    if (!isQueueRead(action)) FL.invalidateQueue();
    // ذاكرة مجموعة المبادرات (list-cache.ts): كل فعل غير قراءة يفرغها، فلا تُعرض قائمة قديمة بعد كتابة على هذه النسخة
    // وبعد انتهاء الكتابة أيضًا (finally أدناه): قراءة وصلت أثناءها حُسبت من القاعدة قبلها، فلا تبقى محفوظة
    if (!isReadAction('leaders-api', action) && !LIST_READS.has(action)) { writing = true; invalidateListCache(); }
    if (open[action]) return reply(req, await open[action](b, ctx));
    if (participant[action]) {
      const { participant: p, sessionId } = await P.participantFromToken(b.token);
      // جلسة حساب العرض من رابط تجربة تنتهي بانتهاء رابطها أو إلغائه، في كل فعل (demo.ts). استعلام واحد لحساب العرض وحده
      if (p.is_demo && await D.linkSession(sessionId)) (ctx as any).demoShared = true;
      // البوابات كلها في asAction، مصدرها الواحد للطلب وحده وللطلب المجمّع
      return await once('participant', p.id, () => asAction(action, p, b, sessionId, ctx));
    }
    if (coordinator[action]) {
      const { coordinator: c, sessionId } = await C.fromToken(b.token);
      if (!COORD_NO_CONSENT.has(action)) await requireConsent('coordinator', c.id);
      return await once('coordinator', c.id, () => coordinator[action](c, b, sessionId, ctx));
    }
    if (expert[action]) {
      const tAuth = performance.now();
      const { expert: e, sessionId } = await E.expertFromToken(b.token);
      // قبل الاعتماد: الملف والخروج فقط
      if (!E.portalWorking(e) && !['xp.dashboard', 'xp.consent', 'xp.profile-save', 'xp.logout', 'xp.sessions-list', 'xp.sessions-revoke', 'xp.switch'].includes(action)) throw new Fail('يُفتح هذا بعد اعتماد ملفك', 403, 'pending');
      // خدمة الرحلة وحدها تفتح أفعال الرحلة (journeyApproved): عضو اللجنة بلا دور يدخل لوحته وكتابه ولا يصل مشاركًا
      // ولا دفعة ولا قاعة ولو بقي له تكليف قديم. والكتاب بعد تعهد السرية
      if (E.portalWorking(e) && !journeyApproved(e) && !XP_NO_JOURNEY.has(action)) throw new Fail('هذا لخدمة الرحلة، ولوحتك للكتاب الأم', 403, 'journey');
      // D18 على الخادم: أفعال الرحلة (بيانات المشاركين) بعد الموافقة، وما لا يمس الرحلة (ومنه اللوحة والموافقة) يمر قبلها.
      // إلا صندوق خبير الرحلة: رسائل عمله تحمل أسماء المشاركين، فبعد الموافقة. وعدّ غير المقروء وحده يمر، ومن لا يُطلب منه D18
      // (عضو اللجنة بلا دور) يبقى صندوقه كما كان
      if (!XP_NO_JOURNEY.has(action) || (XP_INBOX.has(action) && journeyApproved(e))) await requireConsent('expert', e.id);
      if (action.startsWith('xp.book')) await E.requirePledge(e);
      // مفاتيح الميزات: القاعة و360 المخفيان عن الخبير يُرفضان، وقراءتهما تُجاب بلا شيء
      const soft = await FT.gate(action);
      if (soft) return reply(req, soft);
      // R8/H15: زمن كل فعل xp.* في ترويسة Server-Timing (المصادقة ثم الفعل)، وسطر سجل للبطيء فيُعرف ما يُبطئ اللوحة
      const tRun = performance.now();
      const res = await once('expert', e.id, () => expert[action](e, b, sessionId, ctx));
      return withTiming(res, action, tAuth, tRun);
    }
    if (admin[action]) {
      const a = await A.adminFromToken(b.token, b.quiet === true);
      // المدير مستثنى من مفاتيح الميزات ليبنيها، إلا فتح القاعة المخفية (features.js)
      await FT.gate(action);
      // الإدارة للقراءة فقط لا تصلها أعمدة التواصل في أي رد (قرار المالك 2026-12-01): حارس واحد هنا لا في كل نقطة قراءة
      return await once('admin', a.id || a.email, async () => {
        // داخل مفتاح منع التكرار: إعادة الطلب نفسه بعد نجاحه يأخذ رده المحفوظ، لا «قُرّر فيه»
        await stillWaiting(action, b);
        // وجلسة الاطلاع مثلها حتى تأكيد الهوية. وreading تقول للوحة إن هذا الرد بلا تواصل، فلا تفتح به نموذج تعديل (identity.js)
        const r: any = contactForRole(a.reading ? 'viewer' : a.role, await admin[action](a, b, ctx));
        return a.reading && r?.constructor === Object ? { ...r, reading: true } : r;
      });
    }
    throw new Fail('إجراء غير معروف', 400, 'unknown_action');
  } catch (e) {
    if (e instanceof Fail) {
      // تعطل البريد أو غياب مفتاحَي التحقق البشري يوقف الدخول بالرمز، وتعذّر السجل يُفشل العمليات؛
      // فيُبلَّغ المالك فورًا (مرة كل عشر دقائق لكل نوع)
      if (['mail_failed', 'mail_unconfigured', 'mail_cap', 'captcha_unconfigured', 'audit_failed'].includes(e.code)) {
        await alertOps(e.code, { action, message: e.message, ...e.extra, ...(build && { build }) });
      }
      logRefusal(action, e.status, e.code, build);
      return reply(req, { success: false, message: e.message, code: e.code, ...e.extra }, e.status);
    }
    // رقم مرجع يراه المستخدم ويُسجَّل مع الخطأ ويصل في التنبيه، فيُربط البلاغ بسجله
    const ref = crypto.randomUUID().slice(0, 8);
    console.error(`leaders-api [${ref}] ${action} build=${build || '-'}:`, e);
    await alertOps('internal', { ref, action, message: String((e as Error)?.message || e).slice(0, 300), ...(build && { build }) });
    return reply(req, { success: false, message: `خطأ داخلي، حاول بعد قليل (المرجع ${ref})`, code: 'internal', ref }, 500);
  } finally {
    if (writing) invalidateListCache();
  }
}
