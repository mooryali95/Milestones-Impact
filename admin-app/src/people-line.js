// سطر المشارك في قائمة «المشاركون»: أين وصل على خط واحد، وما حاله الآن بجملتين قصيرتين.
// كل شيء من ردّ الخادم القائم (onboarding وinitiative_stage وwaiting): لا قاعدة ثانية هنا، بل ترتيب للعرض.
import { ONBOARDING_AR, STUCK_STEPS } from '../../supabase/functions/leaders-api/onboarding.js';
import { INITIATIVE_STAGE_LABEL } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { isStopped } from '../../supabase/functions/leaders-api/now.js';
import { countAr, participantStatusAr } from '../../supabase/functions/leaders-api/labels.js';
import { approvalOf } from '../../supabase/functions/leaders-api/logic.js';

export const STATIONS = Object.freeze(['الملف', 'القياس', 'اعتماد المسار', 'بطاقة المبادرة', 'وثيقة المبادرة', 'اعتماد المبادرة']);
const BY_STEP = { profile: 0, assessment_todo: 1, assessment_doing: 1, approval: 2 };
const BY_STAGE = { not_started: 3, card: 3, chapters: 4, returned: 4, submitted: 5, accepted: 5, sponsor: 5, approved: 6 };
// من خرج من الرحلة أو أنهاها: حالته تُقال، ولا نقطة «الآن» له
export const CLOSED = Object.freeze(['withdrawn', 'suspended', 'completed', 'graduated']);

// فُتحت رحلته بمستوى لم يثبت بعد: لا يُعتمد من القائمة، ويثبت من شاشة «إثبات المستوى»
export const isProvisional = (p) => !!p?.level_provisional || approvalOf(p?.placements).provisional;
/** الحالة كما تُقال: من مستواه مبدئي لا يُقال عنه «معتمد» */
export const statusAr = (p) => participantStatusAr({ status: p?.status, level_provisional: isProvisional(p) }) || p?.status || '';

// سلّم قياسه ولم يُعتمد مستواه بعد (موقوف أو قيد التقييم): محطته القبول، فلا يُعدّ معتمدًا
const PLACED = ['placed', 'enrolled', 'completed', 'graduated'];
const unapproved = (p) => p.onboarding?.step === 'done' && !PLACED.includes(p.status) && (p.initiative_stage ?? 'not_started') === 'not_started' && !(p.placements || []).some((x) => x.approved_at);
// أتم مبادرته ولا عمل معلق عليه: انقطاعه ليس تأخرًا، ولا شيء يُذكَّر به
const finished = (p) => p.initiative_stage === 'approved' && !p.waiting?.who;

/** done: كم محطة تمت. now: محطته الآن، أو null لمن خرج أو أتم.
    unknown: تعذرت قراءة مرحلة المبادرة (الخادم يرسل مرحلة لكل مشارك، وnull حين تفشل القراءة وحدها) */
export function stationOf(p) {
  const at = unapproved(p) ? BY_STEP.approval : BY_STEP[p.onboarding?.step] ?? BY_STAGE[p.initiative_stage] ?? null;
  const done = at ?? 3;
  return { done, now: at == null || at >= STATIONS.length || CLOSED.includes(p.status) ? null : at, unknown: at == null };
}

// أيام السكوت للعرض وحده. التوقف نفسه من حكم الخادم (isStopped)، فلا تختلف القائمة عن الرئيسية ولا عن الملف
const quietDays = (p, now) => {
  if (p.waiting?.quiet_days != null) return p.waiting.quiet_days;
  const t = Date.parse(p.last_active_at || p.last_login_at || p.created_at || '');
  return Number.isFinite(t) ? Math.floor((now - t) / 864e5) : null;
};

/** السطر الأول: أين هو. الثاني: ما بقي أو منذ متى، وlate للأحمر وهو للمتوقف وحده، وdue لمن تجاوز موعدًا. full: الجملة الكاملة عند الوقوف عليها */
export function nowOf(p, now = Date.now()) {
  const o = p.onboarding || {};
  const w = p.waiting || {};
  if (CLOSED.includes(p.status)) return { text: null, sub: w.who === 'admin' ? w.text : '', late: false, full: w.who === 'admin' ? w.verdict?.text || w.text : '' };
  const days = quietDays(p, now), stopped = isStopped(p);
  const since = stopped && days > 0 ? `لا نشاط منذ ${countAr(days, 'يوم', 'يومين', 'أيام', 'يومًا')}` : '';
  if (STUCK_STEPS.includes(o.step)) {
    const text = o.step === 'assessment_doing' && o.total > 0 ? `${o.label}، ${o.answered} من ${o.total}` : o.label;
    return { text, sub: since || (o.step === 'assessment_doing' ? '' : o.remaining || ''), late: stopped, full: (stopped && w.verdict?.text) || o.remaining || '' };
  }
  if (o.step === 'approval') return { text: ONBOARDING_AR.approval, sub: '', late: false, full: w.verdict?.text || '' };
  if (unapproved(p)) return { text: null, sub: since, late: false, full: w.verdict?.text || '' };
  const st = w.verdict?.state;
  const stage = INITIATIVE_STAGE_LABEL[p.initiative_stage];
  const text = stage ? `المبادرة: ${stage}` : 'في البرنامج';
  const full = w.verdict?.text || w.text || '';
  if (w.who === 'admin') return { text, sub: w.text, late: false, full };
  if (stopped) return { text, sub: since || full, late: true, full };
  if (finished(p)) return { text, sub: '', late: false, full };
  if (st === 'late') return { text, sub: full, late: false, due: true, full };
  return { text, sub: w.who ? String(w.text || '').replace(/^المشارك: /, '') : '', late: false, full };
}

/** فعل السطر: مراجعة ما عند الإدارة، أو تذكير من توقف. لا فعل حين لا حاجة إليه */
export function actOf(p) {
  if (p.waiting?.who === 'admin' || p.onboarding?.step === 'approval') return 'review';
  if (CLOSED.includes(p.status) || finished(p) || unapproved(p)) return null;
  const st = p.waiting?.verdict?.state;
  if (st === 'stuck' || st === 'late') return 'nudge';
  return null;
}
