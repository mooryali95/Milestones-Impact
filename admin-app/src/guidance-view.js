// ما تقوله صفحة «التوجيه والإرشاد» من ردها: مسار الشروط الستة، والجملة، وأعمدة الإنفاق. دوال نقية بلا طلب ولا عرض
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { dayMonth } from './dates.js';
import { unitAr } from '../../supabase/functions/leaders-api/count-ar.js';

export const known = (n) => n != null && n !== '' && Number.isFinite(Number(n));
export const questionsAr = (n) => countAr(Number(n) || 0, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا');
const nPeople = (n) => countAr(Number(n) || 0, 'مشارك واحد', 'مشاركَين', 'مشاركين', 'مشاركًا');

const CONDS = [['key', 'المفتاح'], ['policy', 'نسخة السياسة'], ['on', 'التشغيل'], ['pilot', 'الدفعة التجريبية'], ['approve', 'اعتماد الأسئلة'], ['eval', 'تقييم الدقة']];
// نصوص الموانع كما يبنيها الخادم (blockers في guide-admin.ts وEVAL_GATE_AR). تُطابق كاملة، وما لا يُطابق مانع جديد يُعرض بنصه ولا
// يُخمَّن شرطه. لا تُستورد من guide-eval.js: استيراده يُدخل قواعد الحارس في ملفات المتصفح. guidance-view.test.js يقارنها بالخادم
export const BLOCKER_AR = [
  ['policy', 'نسخة السياسة الجوهرية لم تُنشر بعد (المرحلة G4b).'], ['on', 'المساعد متوقف من هذه اللوحة.'],
  ['approve', 'مجموعة التقييم لم تُعتمد بعد.'], ['eval', 'لم يُشغَّل تقييم الدقة على النسخة الحالية بعد.'], ['eval', 'آخر تقييم للنسخة الحالية دون 99٪.'], ['eval', 'تقييم الدقة لم ينجح بعد.'],
  ['pilot', 'لا دفعة تجريبية مفعّلة في «إتاحة التوجيه».'], ['key', 'لا مفتاح للنموذج (يُضبط من «المساعد الآلي» ← المفتاح).'],
];
const condOf = (t) => BLOCKER_AR.find(([, x]) => x === t)?.[0] || null;
// رمز المرحلة الداخلي بين قوسين لا يزيد المعنى، ويبقى النص كاملًا في التلميح
export const plainBlocker = (t) => String(t ?? '').replace(/\s*\((?:المرحلة\s+)?[A-Za-z]{1,3}\d[A-Za-z0-9]*\)/g, '').replace(/\.$/, '').trim();

/** حال كل شرط من حقول الرد وقائمة موانعه معًا. ما اختلفا فيه أو لم يصل: unknown، ولا يُرسم مكتملًا */
export function guidePath(d = {}) {
  const g = d?.gate || {}, listed = Array.isArray(d?.blockers) ? d.blockers.filter(Boolean) : null;
  const yes = (v) => (v === true ? 'done' : v === false ? 'blocked' : 'unknown');
  const judged = g.eval_ok === false && ['none', 'failed'].includes(g.eval_reason);
  const raw = {
    key: yes(g.has_key), policy: d && 'policy_version' in d ? yes(!!d.policy_version) : 'unknown', on: yes(d?.settings?.enabled),
    pilot: known(g.pilots) ? yes(Number(g.pilots) > 0) : 'unknown',
    approve: g.eval_ok === true || judged ? 'done' : g.eval_reason === 'unapproved' ? 'blocked' : 'unknown',
    eval: g.eval_ok === true ? 'done' : judged ? 'blocked' : g.eval_reason === 'unapproved' ? 'after' : 'unknown',
  };
  const texts = {}, extra = [];
  for (const t of listed || []) { const k = condOf(t); if (k) texts[k] = t; else extra.push(t); }
  const steps = CONDS.map(([key, label]) => {
    let state = raw[key];
    if (texts[key]) state = 'blocked';
    else if (state === 'blocked' || (!listed && state === 'done')) state = 'unknown';
    return { key, label, state, text: texts[key] || null };
  });
  const now = steps.find((s) => s.state === 'blocked')?.key || null;
  return { steps, now, extra, n: listed ? listed.length : null, texts: listed || [], open: !!listed && !listed.length && steps.every((s) => s.state === 'done') };
}

const ON_AR = BLOCKER_AR.find(([k]) => k === 'on')[1];
/** لوحة بعد أن أكّد الخادم التشغيل أو الإيقاف: المفتاح ومانعه معًا، فلا تتناقض الجملة ومسارها حتى يصل الرد الجديد */
export const withEnabled = (d, on) => ({ ...d, settings: { ...d.settings, enabled: on },
  ...(Array.isArray(d.blockers) ? { blockers: [...d.blockers.filter((t) => t !== ON_AR), ...(on ? [] : [ON_AR])] } : {}) });

const UNTIL = { key: 'يُضبط مفتاح النموذج', policy: 'تُنشر نسخة السياسة', on: 'يُشغَّل', pilot: 'تُفعَّل دفعة تجريبية', approve: 'تُعتمد أسئلة الاختبار', eval: 'ينجح تقييم الدقة' };
/** جملة الصدر. العدد من طول قائمة الموانع وحده، والمانع الواحد يُسمّى */
export function guideLine(p) {
  if (p.open) return 'المساعد مفتوح لأعضاء الدفعات التجريبية';
  if (p.n == null) return 'لم تصل حال المساعد';
  if (!p.n) return 'لا مانع معروف، ولم تصل حال كل الشروط';
  if (p.n === 1 && p.now) return `المساعد مغلق عن المشاركين حتى ${UNTIL[p.now]}`;
  return `المساعد مغلق عن المشاركين، و${unitAr(p.n, 'بقيت', 'بقي')} ${countAr(p.n, 'شرط واحد', 'شرطان', 'شروط', 'شرطًا')}`;
}

/** سطر كل محطة تحت اسمها. o: صحة الاتصال، ومن يملك الاعتماد (null حتى تصل الأسئلة) */
export function stepNote(s, d, { now, health = null, canApprove = null } = {}) {
  if (s.state === 'unknown') return 'لم تصل حالها';
  if (s.state === 'after') return 'بعد الاعتماد';
  if (s.state === 'blocked') {
    if (s.key === 'approve') return now !== 'approve' || canApprove == null ? 'لم تُعتمد' : canApprove ? 'ينتظرك' : 'ينتظر المالك';
    return { key: 'لا مفتاح', policy: 'لم تُنشر', on: 'متوقف من اللوحة', pilot: 'لا دفعة مفعّلة', eval: d.gate?.eval_reason === 'failed' ? 'دون الحد' : 'لم يُشغَّل بعد' }[s.key];
  }
  const day = dayMonth(d.policy_version);
  return { key: health ? (health.ok ? 'سليم' : 'تعذّر الاتصال') : 'محفوظ', policy: day ? `نسخة ${day}` : 'منشورة', on: 'مشغّل من اللوحة',
    pilot: countAr(Number(d.gate?.pilots), 'دفعة واحدة', 'دفعتان', 'دفعات', 'دفعة'), approve: 'معتمدة', eval: 'ناجح' }[s.key];
}

/** ما تحت الجملة: سبب الشرط الحالي من الأسئلة وآخر تقييم حين يصلان، وإلا فنص المانع نفسه */
export function nowLine(p, { set = null, canApprove = null, checks = null } = {}) {
  if (p.now === 'approve') {
    const day = dayMonth(set?.updated_at);
    const head = set && day ? `آخر تعديل على الأسئلة في ${day}، ولم تُعتمد بعده` : 'أسئلة الاختبار لم تُعتمد بعد';
    // الاعتماد وحده لا يفتح حين لم ينجح تقييم على الأسئلة نفسها
    const line = checks && checks.run_ok === false ? `${head}، ويلزم بعد اعتمادها تقييم ناجح` : head;
    return canApprove === false ? `${line}. الاعتماد للمالك وحده` : line;
  }
  if (p.now === 'eval' && checks?.run && !checks.run_ok) return `نجح في آخر تقييم ${checks.run.passed} من ${checks.run.total}، ويلزم ${checks.need}`;
  return p.now ? plainBlocker(p.steps.find((s) => s.key === p.now).text) : '';
}

/** عنوان الاستعمال لمدة */
export const askedLine = (w) => (Number(w.asked) > 0 ? `${questionsAr(w.asked)} من ${nPeople(w.participants)}` : `لا أسئلة في آخر ${w.days === 7 ? '7 أيام' : `${w.days} يومًا`}`);

/** الأيام كلها حتى اليوم، وما لم يُنفق فيه صفر. v نسبته إلى أعلى يوم */
export function spendDays(spend, days, today) {
  const by = new Map((spend || []).filter((x) => x?.day && known(x.usd)).map((x) => [x.day, x]));
  const end = today || [...by.keys()].sort().at(-1);
  if (!end || Number.isNaN(Date.parse(`${end}T00:00:00Z`))) return [];
  const list = Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.parse(`${end}T00:00:00Z`) - (days - 1 - i) * 864e5).toISOString().slice(0, 10), x = by.get(day);
    return { day, usd: Number(x?.usd) || 0, calls: x?.calls ?? null };
  });
  const max = Math.max(0, ...list.map((x) => x.usd));
  return list.map((x) => ({ ...x, v: max ? Math.round((x.usd / max) * 1000) / 10 : 0 }));
}

// أضيق جزء يحمل عدده واسمه تحته (نسبة من عرض الشريط): الاسم وخانتان، ثم كل خانة زائدة
const LEAST = (n) => 0.085 + Math.max(0, String(n).length - 2) * 0.035;
/** هل يسع كل جزء من الشريط عدده تحته؟ */
export const fitsUnder = (nums) => { const sum = nums.reduce((s, n) => s + (n || 0), 0); return sum > 0 && nums.every((n) => (n || 0) / sum >= LEAST(n || 0)); };

/** إنفاق اليوم أمام سقفه: نسبته وتنبيهه */
export function capState(today, cap) {
  if (!known(today) || !known(cap)) return { pct: null, warn: null, full: false };
  const r = Number(today) / Math.max(Number(cap), 0.01);
  return { pct: Math.round(r * 100), full: r >= 1, warn: r >= 1 ? 'بلغ السقف' : r >= 0.8 ? 'قارب السقف' : null };
}

/** اسم النموذج للقارئ، ومعرّفه الكامل في التلميح */
export function modelName(id) {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|$)/.exec(String(id || ''));
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : String(id || '');
}

/** التقييمات: آخر كامل، وما سواه بترتيبه */
export function evalRuns(runs) {
  const all = Array.isArray(runs) ? runs : [], last = all.find((r) => !r.diagnostic) || null;
  return { last, rest: all.filter((r) => r !== last) };
}
export const rulesCount = (t) => String(t || '').split('\n').filter((x) => x.trim()).length;
// أنماط المصحح تفصل البدائل بـ«|»، وتُقرأ «أو»
export const orAr = (t) => String(t ?? '').split('|').map((x) => x.trim()).filter(Boolean).join(' أو ');
