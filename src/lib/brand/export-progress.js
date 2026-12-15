// ════════════════════════════════════════════════════════════════
// مؤشر تقدم التنزيل الواحد في الصفحة (مسارات pdf.js وفتح الوثيقة): مخزن صغير خالص بلا React
// ════════════════════════════════════════════════════════════════
// كل مسار تنزيل يبلّغ هنا، ويعرضه مكوّن واحد بدور status يبقى ظاهرًا بعد إغلاق القائمة. النسبة حقيقية حين يبلّغها المسار
// (buildPdf صفحةً صفحة، واستلام الملف حين يُعرف طوله)، وإلا شريط غير محدد ونص المرحلة: لا رقم مختلق.
import { EXPORT_PROGRESS_AR as T } from '../../../supabase/functions/leaders-api/labels.js';

export const IDLE = Object.freeze({ phase: 'idle', label: '', text: '', pct: null, note: '' });

/** الحالة التالية. منطق خالص. ev: { type: 'start'|'progress'|'done'|'failed'|'clear', ... } */
export function progressReducer(st = IDLE, ev = {}) {
  switch (ev.type) {
    case 'start': return { phase: 'run', label: ev.label || '', text: ev.text || T.prepare, pct: null, note: '' };
    case 'progress': {
      if (st.phase !== 'run') return st;
      const raw = ev.pct == null || !Number.isFinite(Number(ev.pct)) ? null : Math.max(0, Math.min(100, Math.round(Number(ev.pct))));
      // النسبة لا ترجع إلى الوراء داخل المسار نفسه؛ والمرحلة غير المحددة (pct: null) تعيد الشريط غير محدد بنصها
      // reset: مرحلة جديدة (بناء المتصفح بعد تعذّر الخادم) تبدأ نسبتها من جديد، فلا تبقى نسبة مرحلة سابقة ظاهرة عليها
      const pct = raw == null ? (ev.mode === 'indeterminate' ? null : ev.reset ? null : st.pct) : ev.reset ? raw : Math.max(st.pct ?? 0, raw);
      return { ...st, text: ev.text || st.text, pct };
    }
    case 'done': return { ...st, phase: 'done', text: ev.text || T.done, pct: 100, note: ev.note || '' };
    case 'failed': return { ...st, phase: 'failed', text: ev.text || T.failed, note: ev.note || '' };
    case 'clear': return IDLE;
    default: return st;
  }
}

/** مخزن بمشتركين: يقرؤه المكوّن بـ useSyncExternalStore.
 * start() يعيد مقبضًا مربوطًا بتنزيله (رمز): تنزيل ثانٍ يبدأ قبل انتهاء الأول يأخذ المؤشر، وأحداث الأول بعده تُهمل،
 * فلا تظهر نتيجته أو نسبته تحت اسم الثاني. الطرق على المخزن نفسه (بلا مقبض) تخص التنزيل الجاري */
export function createProgress() {
  let st = IDLE;
  let cur = 0;
  const subs = new Set();
  const emit = (ev, token = cur) => { if (token !== cur) return; st = progressReducer(st, ev); for (const f of subs) f(); };
  const bound = (token) => ({
    // متوافق مع onProgress(text) القديم، ومعه info: { pct, mode, reset } من pdf.js
    onProgress: (text, info = {}) => emit({ type: 'progress', text, pct: info?.pct ?? null, mode: info?.mode, reset: !!info?.reset }, token),
    done: (text, note) => emit({ type: 'done', text, note }, token),
    fail: (note) => emit({ type: 'failed', note }, token),
    clear: () => emit({ type: 'clear' }, token),
  });
  return {
    get: () => st,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    start: (label, text) => { cur += 1; emit({ type: 'start', label, text }); return bound(cur); },
    // بلا رمز: للتنزيل الجاري
    onProgress: (text, info = {}) => emit({ type: 'progress', text, pct: info?.pct ?? null, mode: info?.mode, reset: !!info?.reset }),
    done: (text, note) => emit({ type: 'done', text, note }),
    fail: (note) => emit({ type: 'failed', note }),
    clear: () => emit({ type: 'clear' }),
  };
}

export const exportProgress = createProgress();

/** سطر البديل المصور: يظهر دائمًا حين بُني الملف في المتصفح، بسببه المسمّى من downloadBest (onFallback):
 * 'unconfigured' (لا تذكرة أو لا عنوان) غير مهيأ، وغيره تعذّر. @param {'server'|'browser'} how @param {string|boolean|null} reason */
export const fallbackNote = (how, reason) => (how === 'browser' ? (reason === 'unconfigured' || reason === false ? T.fallbackOff : T.fallback) : '');
