// ════════════════════════════════════════════════════════════════
// معالج البداية: أربع خطوات تُشتق من حالة المشارك على الخادم، بلا عمود جديد
// ════════════════════════════════════════════════════════════════
// الخطوات: 1 أهلًا بك (الفيديو) ← 2 عرّفنا بك (الملف) ← 3 نقطة انطلاقك (القياس، وقبله رسومه لغير المرعي)
// ← 4 ما بعد ذلك (بطاقة في الرحلة حتى تُفتح). المصدر الواحد لحالة 2 و3: بوابات gates.js نفسها
// التي توجّه App.jsx؛ وخطوتا 1 و4 راحة عرض تُغلق مرة واحدة بالمخزن المحلي (كبطاقة الترحيب).
// التصور: docs/journey/2026-11-05-تصور-الفيديو-التعريفي-ومعالج-البداية-v2.md
import React from 'react';
import Ico from './Ico.jsx';
import { PARTICIPANT_VIDEO as VIDEO } from '../../shared/video/scenes.js';
import { gateDone, gateStage, hasAccess } from './gates.js';
import { opensProvisional, openedOf } from './level-state.js';
import { nextSeen, welcomeSeen } from './api.js';
import { leftToDo } from './journey-copy.js';
import { APPROVAL_SLA_AR } from '../../supabase/functions/leaders-api/labels.js';
import { afterApprovalAr, flagsOf } from './features.js';
import IntroVideo, { IntroPlayer } from './IntroVideo.jsx';
import { StepHead } from './step.jsx';
import './entry.css';

// العدّاد الواحد لخطوات البداية: منه رأس الخطوات وحده، ولا تكتب الشاشات عدّادًا خاصًا بها.
// المدد من مصادرها: الفيديو من scenes.js، والقياس من مرحلته في الرحلة (يملؤها الخادم من est_minutes للأداة الفعالة)
export const ONBOARDING_STEPS = [
  { key: 'welcome', title: 'أهلًا بك', minutes: VIDEO.duration_ar },
  { key: 'profile', title: 'عرّفنا بك', minutes: 'دقيقتان' },
  { key: 'assessment', title: 'نقطة انطلاقك', minutes: null },
  { key: 'next', title: 'ما بعد ذلك', minutes: 'دقيقة' },
];

// مدة القياس كما تعرضها الرحلة؛ رمز لم يُملأ أو غياب المرحلة لا يُظهر رقمًا مخترعًا
export function assessmentMinutes(me) {
  const label = gateStage(me, 'assessment')?.duration_label;
  return label && !label.includes('{') ? label : null;
}
// موعد الاعتماد المعلن في D04 بصيغة الجملة، كما في صفحة الانتظار؛ لا من وسم المرحلة المرفوع «يوما عمل»
const approvalWait = () => APPROVAL_SLA_AR;

// الخطوة الحالية أو null حين لا معالج (الرحلة مفتوحة أو الحساب ليس مشاركًا)
// flags: assessmentPaywall (بوابة الدفع تسبق القياس)، welcomeSeen وnextSeen (لاختبار الدالة بلا متصفح)
export function onboardingStep(me, flags = {}) {
  if (!me?.participant || !Array.isArray(me.journey)) return null;
  const seenWelcome = flags.welcomeSeen ?? !!welcomeSeen.get();
  const seenNext = flags.nextSeen ?? !!nextSeen.get();
  if (!gateDone(me, 'profile')) return step(me, seenWelcome ? 'profile' : 'welcome');
  // قبل القياس رسومه لغير المرعي: الخطوة تحمل اسم الدفع ومدته (دقيقة)، لا مدة القياس الذي لم يبدأ
  if (!gateDone(me, 'assessment')) return step(me, 'assessment', flags.assessmentPaywall ? { title: 'رسوم القياس', minutes: 'دقيقة' } : undefined);
  if (!openedOf(me.profile) && !seenNext) return step(me, 'next');
  return null;
}
function step(me, key, over) {
  const index = ONBOARDING_STEPS.findIndex((s) => s.key === key);
  const steps = ONBOARDING_STEPS.map((s) => (s.key === 'assessment' ? { ...s, minutes: assessmentMinutes(me), ...(key === 'assessment' && over?.minutes && { minutes: over.minutes }) } : s));
  return { ...steps[index], ...(over?.title && { title: over.title }), index, n: index + 1, total: steps.length, steps };
}

// موضعه في البداية فوق شاشة الخطوة: سطر واحد وخط رفيع. أسماء الخطوات ومددها في القائمة نفسها لقارئ الشاشة
export function OnboardingRail({ step }) {
  if (!step) return null;
  return (
    <nav className="onb" aria-label="خطوات البداية">
      <p className="onb-count">الخطوة {step.n} من {step.total}</p>
      <div className="onb-bar" aria-hidden="true"><i style={{ width: `${(step.n / step.total) * 100}%` }} /></div>
      <ol className="sr">
        {(step.steps || ONBOARDING_STEPS).map((s, i) => (
          <li key={s.key} aria-current={i === step.index ? 'step' : undefined}>
            {i === step.index ? step.title : s.title}{s.minutes ? `، ${s.minutes}` : ''}
          </li>
        ))}
      </ol>
    </nav>
  );
}

// الخطوة 1: الترحيب والفيديو وما سيحدث. العدد في السطر فوقه وحده، فالخطوات هنا بأسمائها بلا أرقام
export function OnboardingWelcome({ me, step, onStart }) {
  const first = me.participant.full_name.split(' ')[0];
  const minutes = assessmentMinutes(me);
  const provisional = opensProvisional(me);
  // D04: رسم البرنامج بعد الاعتماد؛ من لم يُفتح له البرنامج بعد (لا دفع ولا رعاية ولا إعفاء) يُخبَر بخطوة إكمال التسجيل
  const programOpen = hasAccess(me, 'program');
  return (
    <>
      <OnboardingRail step={step} />
      <div className="page stp onb-welcome">
        {/* الفيديو يعد باعتماد المسار قبل البدء، فلا يُعرض لمن تُفتح رحلته بمستوى مبدئي حتى يُعاد تسجيله */}
        <StepHead main title={`أهلًا ${first}`}>
          <p className="stp-line">{provisional ? 'هكذا تبدأ رحلتك.' : `${VIDEO.in_ar} ترى كيف تسير رحلتك.`}</p>
          {!provisional && <IntroPlayer />}
        </StepHead>
        <ol className="onb-list">
          <li><b>عرّفنا بك</b> في دقيقتين، ليفهم المستشار سياقك.</li>
          <li><b>قياس مبدئي</b>{minutes ? ` في نحو ${minutes}` : ''} يحدد نقطة انطلاقك في كل إطار.</li>
          {provisional
            ? <li><b>تُفتح رحلتك</b> فور إرسال القياس بمستوى مبدئي{programOpen ? '' : '، بعد إكمال التسجيل برسم البرنامج إن لم ترعك جهة'}، ويثبت مستواك من عملك.</li>
            : <li><b>اعتماد مسارك</b> خلال {approvalWait(me)}، ثم {programOpen ? 'تُفتح رحلتك كاملة' : 'إكمال التسجيل برسم البرنامج إن لم ترعك جهة، فتُفتح رحلتك كاملة'}.</li>}
        </ol>
        <div className="stp-do"><button type="button" className="btn gold" onClick={onStart}>لنبدأ</button></div>
      </div>
    </>
  );
}

// الخطوة 4: بطاقة في الرحلة بعد إرسال القياس وحتى الاعتماد
export function OnboardingNextCard({ me, onClose }) {
  const wait = approvalWait(me);
  return (
    <div className="banner mist onb-next" role="status">
      <span className="ico" aria-hidden="true"><Ico name="target" /></span>
      <div className="grow">
        <b>أرسلت قياسك. ما بعد ذلك:</b>
        <ol className="small">
          <li>يراجع المستشار نتيجتك ويعتمد مسارك خلال {wait}، ويصلك بريد حين يكتمل.</li>
          {/* «تكمل ما بقي» فقط إن بقي للمشارك بند يفعله بنفسه (leftToDo)، وإلا لا يُرسل للبحث عما لا يوجد */}
          <li>{leftToDo(me.journey) ? 'حتى ذلك الحين تكمل ما بقي من قائمة التحقق أدناه، وتفعّل مفتاح المرور لدخول أسرع.' : 'حتى ذلك الحين لا شيء مطلوب منك. ولك أن تفعّل مفتاح المرور لدخول أسرع.'}</li>
          <li>بعد الاعتماد تُفتح لك: {afterApprovalAr(flagsOf(me))}.</li>
        </ol>
        <IntroVideo className="link small" label="أعد مشاهدة الفيديو التعريفي" />
      </div>
      <button type="button" className="link small" onClick={onClose}>فهمت</button>
    </div>
  );
}
