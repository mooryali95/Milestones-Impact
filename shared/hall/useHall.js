// ════════════════════════════════════════════════════════════════
// منطق تحكم القاعة الحية: الحالة وسؤالها الدوري وخطواتها وحراسها، بلا شكل
// ════════════════════════════════════════════════════════════════
// يستعمله ثلاثة: لوحة الإدارة (HallControl.jsx)، وغرفة تحكم الخبير (HallRoom.jsx)، وشاشة العرض المستقلة (HallDisplay.jsx)،
// فما يُسأل عنه قبل خطوة لا رجوع فيها واحد أينما ضُغط زرها.
// لا يعرف من ينادي: call(key, body) تربطه اللوحة بإجراءات admin.hall-* والبوابة بـxp.hall-*، والخادم يقيّد الخبير بدفعاته.
import { useCallback, useEffect, useRef, useState } from 'react';
import { HALL_STAGE_AR } from '../../supabase/functions/leaders-api/hall.js';
import { useHallTimer, timerLabel } from './HallTimer.jsx';
import { POLL_FAIL_LIMIT } from '../../leaders-app/src/hallPoll.js';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

export const POLL_MS = Object.freeze({ live: 2000, idle: 15000 });
// الحضور يتقادم بالوقت بلا نسخة جديدة، فيُقرأ كاملًا كل عشرة أسئلة (20 ثانية) لا بالنسخة وحدها
const FULL_EVERY = 10;
// بعد كل خطوة تُعرض على الجميع: نقرة ثانية سهوًا لا تصير خطوة ثانية
export const HOLD_MS = 1500;
// عدد المشاركين فاعلًا، والعدد بعد «حضور» و«من»
export const peopleAr = (n) => countAr(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركًا');
export const presentAr = (n) => countAr(n, 'مشارك واحد', 'مشاركين اثنين', 'مشاركين', 'مشاركًا');
export const roundsAr = (n) => countAr(n, 'جولة واحدة', 'جولتين', 'جولات', 'جولة');
export const STEPS = ['enter', 'train', 'split', 'round', 'reveal'];

/** نتيجة إغلاق القاعة نصًا: كم كُتب من الحضور، أو لماذا لم يُكتب. الثاني: خطأ يحتاج فعلًا
 *  @returns {[string, boolean]} */
export function closedText(t) {
  if (!t) return ['أُغلقت القاعة', false];
  return [t.written ? `أُغلقت القاعة، وحضور ${presentAr(t.written)} مكتوب في «${t.workshop}»`
    : t.reason === 'no_workshop' ? 'أُغلقت القاعة. لم تُربط بجلسة ورشة، فلم يُكتب حضور؛ سجّله من ورقة الحضور'
      : t.reason === 'no_rounds' ? 'أُغلقت القاعة. لم تُكشف جولة، فلم يُكتب حضور؛ سجّله من ورقة الحضور'
        : t.reason === 'not_written' ? 'أُغلقت القاعة، وتعذّر حفظ الحضور؛ سجّله من ورقة الحضور'
          : 'أُغلقت القاعة، ولم يُكتب حضور: لم يُجب أحد عن 60% من الجولات. سجّله من ورقة الحضور', t.reason === 'not_written'];
}

/** oneButton: زر المضي واحد لكل المراحل (غرفة الخبير). focusOf(key): أين يعود التركيز إن زال الزر. onActed(key): بعد كل فعل نجح.
 *  onClosed(نص، خطأ؟): بدل toast حين تعرض الواجهة الإغلاق صفحةً. idle: إيقاع السؤال ولا قاعة (شاشة العرض تنتظر فتحها فتسأل أقرب) */
export function useHall({ cohortId, call, toast, confirm, oneButton = false, focusOf = null, onActed = null, onClosed = null, idle = POLL_MS.idle }) {
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lost, setLost] = useState(null);     // آخر رد متعذر { message, code } ما دام التعذر قائمًا
  const [pick, setPick] = useState('');       // جملة اختيرت ولم تُعرض بعد
  const [held, setHeld] = useState(false);
  const hold = useRef(0);
  const main = useRef(null);
  const polls = useRef(0);
  const now = useRef(null);                   // آخر حالة، لما يُسأل عنه ثم يُنفَّذ بعد لحظات
  now.current = v;
  const ver = useRef(0);
  const fails = useRef(0);
  // تسلسل الإجراءات: سؤال دوري تزامن مع إجراء (أُرسل قبل اكتماله) يحمل حالة أقدم من نتيجة الإجراء فيُهمل،
  // وإلا أعاد القاعة المغلقة مفتوحة حتى السؤال التالي (التُقط في CI بعد عودة Actions، 2026-11-11)
  const seq = useRef(0);

  const load = useCallback(async (force) => {
    if (!cohortId) return;
    const at = seq.current;
    const r = await call('state', { cohort_id: cohortId, since: force || (polls.current += 1) % FULL_EVERY === 0 ? 0 : ver.current });
    if (at !== seq.current) return;
    // إخفاق عابر في السؤال الدوري يصلحه السؤال التالي؛ يُبلَّغ عند أول تحميل، أو حين يتوالى (مرة لا كل ثانيتين)
    if (!r.success) { fails.current += 1; if (force || fails.current === POLL_FAIL_LIMIT) { setLost({ message: r.message || '', code: r.code || '' }); toast(r.message, true); } return; }
    fails.current = 0; setLost(null);
    if (r.unchanged) return;
    ver.current = r.session?.version || 0;
    setV(r);
  }, [cohortId, call, toast]);
  useEffect(() => { ver.current = 0; setV(null); setPick(''); load(true); }, [load]);
  // الإيقاع من الحال: قاعة قائمة تُتبع كل ثانيتين، وبلا قاعة يكفي سؤال متباعد يكشف قاعة فُتحت من مكان آخر
  const every = v?.session && v.session.stage !== 'closed' ? POLL_MS.live : idle;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) load(); }, every); return () => clearInterval(t); }, [load, every]);

  useEffect(() => () => clearTimeout(hold.current), []);
  // الزر الرئيسي يتبدّل في مكانه مع الجملة والكشف، ولو جاءا من جهاز آخر: لحظة لا يقبل فيها نقرة قُصد بها ما قبله
  // oneButton: زر واحد لكل المراحل، فتبدّل المرحلة وحده يبدّل فعله أيضًا
  const face = `${v?.session?.id || ''}:${v?.sentence?.id || ''}:${!!v?.revealed}${oneButton ? `:${v?.session?.stage || ''}` : ''}`;
  const faced = useRef(face);
  useEffect(() => {
    if (faced.current === face) return;
    const first = faced.current.startsWith(':');
    faced.current = face;
    if (first) return;
    setHeld(true); clearTimeout(hold.current); hold.current = setTimeout(() => setHeld(false), HOLD_MS);
  }, [face]);
  // الزر يُعطَّل أثناء الطلب فيسقط تركيزه: يعود إليه بعد الرسم، نجح الفعل أو تعذّر. وإن زال الزر فإلى الخطوة التالية بعد خطوة، وإلى اللوح بعد إسناد
  const [refocus, setRefocus] = useState(null);
  useEffect(() => {
    if (!refocus) return undefined;
    const { from, key } = refocus;
    // بعد أن يكمل المنادي ما ينتظر النتيجة (نموذج يُغلق بنجاحه)، فلا يقع التركيز على ما يزول
    const t = setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) (from?.isConnected && !from.disabled ? from : key === 'step' ? main.current || focusOf?.(key) : focusOf?.(key))?.focus?.({ preventScroll: true }); }, 0);
    return () => clearTimeout(t);
  }, [refocus]);
  const act = async (key, body, ok) => {
    const from = document.activeElement === document.body ? null : document.activeElement;
    setBusy(true);
    seq.current += 1;
    const r = await call(key, body);
    seq.current += 1;
    setBusy(false); setRefocus({ from, key });
    // toast(نص، خطأ؟): البوابة تعرض الخطأ تنبيهًا لا نجاحًا (اللوحة تتجاهل المعامل الثاني)
    if (!r.success) { toast(r.message, true); return false; }
    if (ok) toast(ok);
    // نتيجة كتابة الحضور عند الإغلاق تُقال للخبير صريحة: كم كُتب، أو لماذا لم يُكتب
    if (key === 'close') { const [text, bad] = closedText(r.attendance); if (onClosed) onClosed(text, bad); else if (r.attendance) toast(text, bad); }
    // رد محفوظ لطلب نُفّذ وضاع رده، وقد اختُصر لطوله: لا جلسة فيه، فتُقرأ الحالة ولا تُظن القاعة أُغلقت
    if (r.replayed && !r.session && key !== 'close') await load(true); else { ver.current = r.session?.version || 0; setV(r); }
    onActed?.(key);
    // الجملة المختارة تبقى مع إسناد قائد أو تمديد وقت، وتزول حين تُعرض جملة
    if (body.sentence_id || body.next) setPick('');
    return true;
  };
  const left = useHallTimer(v);
  // اختيار من قائمة موضوع آخر (دفعة أخرى، أو قاعة أُعيد فتحها) لا يُعرض
  const picked = (v?.sentences || []).some((x) => x.id === pick) ? pick : '';
  // التأكيد لوح التطبيق المضيف (confirm: askConfirm في القادة، useUI().confirm في الإدارة)، وزره يحمل الفعل.
  // بلا لوح لا يُنفَّذ الفعل الراجع: الأمان أن يبقى ما يراه المشاركون كما هو
  const sure = (text, ok) => (confirm ? confirm(text, { danger: true, ok }) : Promise.resolve(false));
  // الرجوع إلى مرحلة سابقة وإعادة التقسيم يغيّران ما يراه الخمسون في لحظة، فيُؤكَّدان
  const running = v?.session?.stage === 'round' && !!v?.sentence && !v?.revealed;
  // الكشف لا رجوع فيه: يُسأل عنه ما دامت الإجابة مفتوحة لمن لم يجب، ولا يُسأل بعد انتهاء الوقت أو اكتمال الإجابات
  const reveal = async (yes = 'اكشف المفتاح') => {
    if (held) return;
    const asked = v.sentence?.id, self = v.session.mode === 'self';
    // المسار الذاتي لا يقفل الإجابة بالوقت، فالكشف فيه يُسأل عنه دائمًا
    if (v.sentence && !v.revealed && (self || left !== 0) && v.answered < v.total
      && !(await sure(`أجاب ${v.answered} من ${v.total}${left && !self ? `، وبقي من الوقت ${timerLabel(left)}` : ''}. بعد الكشف لا تُقبل إجابة، ولا رجوع عنه. متابعة؟`, yes))) return;
    if (now.current?.sentence?.id !== asked || now.current?.revealed !== v.revealed) { toast('تغيّرت الجملة المعروضة من جهاز آخر، فلم يُكشف شيء. راجعها ثم اكشف.', true); return; }
    act('step', { session_id: v.session.id, stage: 'reveal', from: asked });
  };
  // from: الجملة التي قُصدت. بها يختلف الطلب من جملة إلى جملة، فلا يُحسب إعادةً لطلب سابق ضاع رده (مفتاح عدم التكرار من نص الطلب)
  const next = () => { if (!held) act('step', { session_id: v.session.id, next: true, from: v.sentence?.id }, 'جولة جديدة وقائد جديد'); };
  const show = async () => {
    if (held) return;
    if (!picked) return;
    if (running && v.session.mode !== 'self' && !(await sure('لم يُكشف مفتاح الجملة المعروضة. الانتقال إلى غيرها يوقف إجابتها عند الجميع، ولا تُحسب في الحضور. متابعة؟', 'اعرض الجملة المختارة'))) return;
    act('step', { session_id: v.session.id, sentence_id: picked, stage: 'round' });
  };
  const close = async () => {
    const a = v.session.mode === 'live' && v.attendance;
    const att = !a ? '' : !a.workshop ? ' ولا يُكتب حضور، فالقاعة لم تُربط بجلسة ورشة.' : !a.rounds ? ' ولا يُكتب حضور، فلم تُكشف جولة.' : ` ويُكتب حضور ${a.eligible} من ${a.total} في «${a.workshop.title}».`;
    if (await sure(`تُغلق القاعة عند كل المشاركين. تبقى الإجابات والفرق محفوظة.${att}`, 'أغلق القاعة')) act('close', { session_id: v.session.id });
  };
  const goStage = async (k) => {
    if (k === v.session.stage) return;
    if (k === 'reveal') { reveal(); return; }
    if (STEPS.indexOf(k) < STEPS.indexOf(v.session.stage) && !(await sure(`ترجع القاعة من «${HALL_STAGE_AR[v.session.stage]}» إلى «${HALL_STAGE_AR[k]}» عند كل المشاركين. متابعة؟`, `ارجع إلى «${HALL_STAGE_AR[k]}»`))) return;
    act('step', { session_id: v.session.id, stage: k });
  };
  const doSplit = async (k) => {
    const seated = (v.people || []).filter((p) => p.team).length;
    const auto = k === 'mixed' || k === 'level';
    // كل طرق التقسيم تنقل القاعة إلى مرحلته، ولو كانت جولة جارية
    const stop = running && v.session.mode !== 'self' ? 'الجولة جارية، والتقسيم يوقف إجابتها عند الجميع. ' : STEPS.indexOf(v.session.stage) > STEPS.indexOf('split') ? 'ترجع القاعة إلى «التقسيم» عند كل المشاركين. ' : '';
    if (auto && !seated && v.previous) { if (!(await sure(`${stop}للدفعة فرق من جلسة سابقة، والتوزيع الآلي يستبدلها بفرق وطاولات جديدة. لإبقائها تراجع واختر «أبقِ الفرق السابقة». متابعة؟`, 'أعد التوزيع'))) return; }
    else if (seated && auto) { if (!(await sure(`${stop}${seated === 1 ? 'مشارك واحد في فريقه وطاولته' : seated === 2 ? 'مشاركان في فريقيهما وطاولتيهما' : `${peopleAr(seated)} في فرقهم وطاولاتهم`} الآن. التوزيع الآلي يعيد توزيعهم جميعًا ويغيّر طاولاتهم. متابعة؟`, 'أعد التوزيع'))) return; }
    else if (stop && !(await sure(`${stop}متابعة؟`, 'انتقل إلى التقسيم'))) return;
    act('split', { session_id: v.session.id, method: k }, k === 'choose' ? 'يختار المشاركون فرقهم الآن من جوالاتهم' : k === 'manual' ? 'التقسيم بيدك: أسند كل مشارك إلى فريقه' : 'وُزّعت الفرق والطاولات');
  };

  // فرق الجلسة السابقة تُعرض على الخبير ما لم يوزّع في هذه الجلسة ولم تبدأ جولاتها، والمشارك لا يراها حتى تُبقى
  const keep = async () => {
    if (STEPS.indexOf(v.session.stage) > STEPS.indexOf('split') && !(await sure(`${running ? 'الجولة جارية، والتقسيم يوقف إجابتها عند الجميع. ' : 'ترجع القاعة إلى «التقسيم» عند كل المشاركين. '}متابعة؟`, 'انتقل إلى التقسيم'))) return;
    act('split', { session_id: v.session.id, method: 'keep' }, 'بقيت الفرق السابقة، ويراها المشاركون الآن');
  };

  return { v, busy, lost, held, left, running, picked, setPick, main, act, reveal, next, show, close, goStage, doSplit, keep };
}
