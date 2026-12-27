// ════════════════════════════════════════════════════════════════
// الحفظ التلقائي لفصل الوثيقة والنموذج (Models.jsx): لا يضيع آخر تعديل
// منطق خالص بلا واجهة، يُختبر وحده (autosave.test.js). القواعد:
// - كل تعديل يأخذ رقمًا متزايدًا، ولا يُعد محفوظًا إلا ما حفظه الخادم برقمه أو بعده. فتعديل كُتب أثناء طلب جارٍ يبقى
//   غير محفوظ ويُرسل بعده (كان الحفظ يعلّم كل شيء محفوظًا بنجاح طلب أرسل نسخة أقدم).
// - طلب واحد في الطريق: الحفظ التالي ينتظر الجاري ثم يرسل أحدث نسخة، فلا تصل نسخة أقدم بعد أحدث فتغلبها.
// - الإخفاق العابر يُعاد تلقائيًا بتراجع متزايد، والرفض النهائي (الوثيقة مقفلة، الفصل خارج طلب التعديل…) لا يُعاد آليًا.
// - المغادرة (إخفاء الصفحة أو إغلاقها) ترسل فورًا بـ keepalive فيكمل الطلب ولو أُغلقت الصفحة.
// ════════════════════════════════════════════════════════════════

export const AUTOSAVE_MS = 2500;
export const RETRY_BASE_MS = 3000;
export const RETRY_CAP_MS = 60_000;

// الإخفاق العابر وحده يُعاد تلقائيًا: الشبكة، وانشغال البوابة، والخطأ الداخلي، وتجاوز الحد. وما سواه رفض من الخادم لا يتغير
// بإعادة الإرسال نفسه (الوثيقة مقفلة، الفصل خارج طلب التعديل، الجلسة انتهت…): لا يُعاد آليًا، ويبقى الخطأ ظاهرًا وما كُتب في الصفحة
export const TRANSIENT_CODES = Object.freeze(['network', 'busy', 'internal', 'rate', 'timeout']);
export const transientFailure = (r) => !r?.code || TRANSIENT_CODES.includes(r.code);

/** مهلة الإعادة رقم n بعد إخفاق متتالٍ: 3 ثوانٍ ثم 6 ثم 12… حتى دقيقة */
export const retryDelay = (n, base = RETRY_BASE_MS, cap = RETRY_CAP_MS) => Math.min(cap, base * 2 ** Math.max(0, n - 1));

/**
 * save(value, { keepalive }) يعيد رد الخادم { success, code, message, … } ولا يرمي (ورمية تُعامل خطأ شبكة).
 * onChange(state) عند كل تغير في الحالة، وonSaved(res) بعد كل حفظ ناجح.
 * enabled() هل الحفظ الآلي متاح الآن (مسودة أو معادة)؛ الحفظ الصريح (flush) لا يتقيد به.
 * retryable() هل يُعاد ما تعذّر آليًا (الحفظ الصريح لما سبق تقديمه يُعاد إن تعذّر، ولا يُحفظ أثناء الكتابة). الأصل enabled.
 */
export function createAutosave({ save, enabled = () => true, retryable = enabled, delay = AUTOSAVE_MS, retryBase = RETRY_BASE_MS, retryCap = RETRY_CAP_MS, onChange = null, onSaved = null, now = () => new Date(), timers = null } = {}) {
  const T = timers || { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) };
  let value = null;
  let v = 0;
  let savedV = 0;
  let inflight = null;
  // كل طلب في الطريق، لا آخرها وحده: طلب المغادرة يُرسل والعادي جارٍ، فينتظرهما الحفظ التالي معًا ولا يسبق أحدهما
  const running = new Set();
  // جيل الحالة: reset يبدأ جيلًا جديدًا، فرد طلب من جيل سابق لا يعلّم ما بعده محفوظًا
  let gen = 0;
  let timer = null;
  let fails = 0;
  let finalErr = null;
  let lastErr = null;
  let savedAt = null;
  let held = false;
  let stopped = false;

  const state = () => ({ dirty: savedV < v, saving: running.size > 0, error: !!(fails || finalErr), retrying: !!fails && !finalErr && !!timer, final: finalErr, savedAt });
  const emit = () => { try { onChange?.(state()); } catch { /* الواجهة لا تكسر الحفظ */ } };
  const clear = () => { if (timer != null) { T.clear(timer); timer = null; } };
  const schedule = (ms) => {
    clear();
    if (stopped) return;
    timer = T.set(() => { timer = null; if (!held && !stopped && (fails ? retryable() : enabled())) flush(); }, ms);
  };

  async function send(keepalive) {
    const sentV = v;
    const body = value;
    const g = gen;
    // طلب مغادرة أُرسل وطلب آخر في الطريق: الخادم يستبدل الإجابات كلها بلا رقم نسخة، فقد يُكتب الأقدم بعده فيغلبه.
    // نجاحه لا يُعد حفظًا لنسخته، فيتبعه حفظ عادي لأحدث نسخة بعد انتهاء الطلبين إن بقيت الصفحة
    const overlapped = running.size > 0;
    const p = (async () => {
      let r;
      try { r = await save(body, { keepalive }); } catch { r = null; }
      if (g !== gen) return false;
      if (!r || typeof r !== 'object') r = { success: false, code: 'network' };
      if (r.success) {
        if (sentV > savedV && !(keepalive && overlapped)) savedV = sentV;
        fails = 0; finalErr = null; lastErr = null; savedAt = now();
        try { onSaved?.(r); } catch { /* الواجهة لا تكسر الحفظ */ }
        // ما كُتب أثناء الطلب يُحفظ بعده بالمهلة نفسها
        if (savedV < v && !held) schedule(delay);
        return true;
      }
      lastErr = r;
      if (!transientFailure(r)) { finalErr = r; clear(); } else { fails += 1; if (!held) schedule(retryDelay(fails, retryBase, retryCap)); }
      return false;
    })();
    inflight = p;
    running.add(p);
    emit();
    try { return await p; } finally { running.delete(p); if (inflight === p) inflight = null; emit(); }
  }

  /**
   * يحفظ كل ما كُتب حتى الآن. يعيد true حين يصير المحفوظ أحدث نسخة، وfalse عند الإخفاق.
   * keepalive: الصفحة تغادر، فيُرسل فورًا (ولو كان طلب آخر في الطريق) بطلب يكمل بعد الإغلاق.
   * force: يرسل ولو لم يتغير شيء (زر «احفظ الآن»).
   */
  async function flush({ keepalive = false, force = false } = {}) {
    clear();
    if (keepalive) {
      if (savedV >= v || value == null) return true;
      return send(true);
    }
    let forced = force && value != null;
    for (;;) {
      if (inflight) {
        const ok = await inflight.catch(() => false);
        if (!ok && savedV < v) return false;
        continue;
      }
      if (running.size) { await Promise.all([...running].map((x) => x.catch(() => false))); continue; }
      if (savedV >= v && !forced) return true;
      // عملية حصرية جارية (التقديم) ترسل أحدث نسخة بنفسها: لا حفظ مسودة معها
      if (held) return false;
      forced = false;
      const ok = await send(false);
      if (!ok) return false;
    }
  }

  return {
    /** قيمة جديدة كتبها المشارك */
    edit(next) {
      value = next; v += 1;
      if (!finalErr && !held) { if (!fails) schedule(delay); else if (timer == null) schedule(retryDelay(fails, retryBase, retryCap)); }
      emit();
    },
    /** قيمة محمّلة من الخادم: محفوظة كما هي */
    reset(next, at = null) { clear(); gen += 1; inflight = null; running.clear(); value = next; v = 0; savedV = 0; fails = 0; finalErr = null; lastErr = null; if (at) savedAt = at; emit(); },
    flush,
    /** عملية حصرية (التقديم): تنتظر الطلب الجاري وتوقف الجدولة حتى تنتهي. fn(version) يعيد رد الخادم؛ نجاحه يعلّم تلك النسخة محفوظة */
    async exclusive(fn) {
      held = true; clear();
      try {
        while (inflight || running.size) await Promise.all([inflight, ...running].filter(Boolean).map((x) => x.catch(() => false)));
        const sentV = v;
        const r = await fn();
        if (r?.success) { if (sentV > savedV) savedV = sentV; fails = 0; finalErr = null; lastErr = null; savedAt = now(); }
        return r;
      } finally {
        held = false;
        if (!stopped && savedV < v && !finalErr) schedule(fails ? retryDelay(fails, retryBase, retryCap) : delay);
        emit();
      }
    },
    /** الاتصال عاد: ما ينتظر إعادة يُرسل الآن لا بعد مهلته */
    online() { if (fails && !finalErr && savedV < v && retryable()) flush(); },
    // start بعد stop: الوضع الصارم في التطوير يركّب المكوّن ويفكه ثم يركّبه
    start() { stopped = false; },
    stop() { stopped = true; clear(); },
    state,
    lastError: () => lastErr,
    get value() { return value; },
  };
}

// نسخة احتياطية في الجلسة لما لم يؤكد الخادم حفظه حين أُغلق الفصل داخل التطبيق. تُستعاد عند فتحه في التبويب نفسه
// إن لم يتغير المحفوظ على الخادم منذئذ (base: وقت آخر حفظ عرفته الصفحة)، فلا تغلب نسخة أحدث حُفظت بعدها
export function restoreBackup(backup, submission) {
  if (!backup || typeof backup !== 'object' || !backup.answers || typeof backup.answers !== 'object') return null;
  if ((backup.base || null) !== (submission?.updated_at || null)) return null;
  if (JSON.stringify(backup.answers) === JSON.stringify(submission?.answers || {})) return null;
  return backup.answers;
}
