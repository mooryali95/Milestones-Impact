// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AUTOSAVE_MS, createAutosave, restoreBackup, retryDelay, transientFailure } from './autosave.js';

// مؤقتات يدوية: الوقت يتقدم بأمر الاختبار وحده
function clock() {
  let at = 0;
  let seq = 0;
  const jobs = new Map();
  return {
    set: (f, ms) => { seq += 1; jobs.set(seq, { f, due: at + ms }); return seq; },
    clear: (id) => jobs.delete(id),
    pending: () => [...jobs.values()].map((j) => j.due - at),
    async tick(ms) {
      at += ms;
      for (;;) {
        const due = [...jobs.entries()].filter(([, j]) => j.due <= at).sort((a, b) => a[1].due - b[1].due)[0];
        if (!due) break;
        jobs.delete(due[0]);
        due[1].f();
        await settle();
      }
    },
  };
}
const settle = () => new Promise((r) => setTimeout(r, 0));
// طلب يتحكم الاختبار في رده
function server() {
  const calls = [];
  const save = (value, opts) => new Promise((resolve) => { calls.push({ value, opts, resolve }); });
  return { calls, save };
}
const ok = { success: true, submission: { updated_at: 't1' } };

describe('autosave: لا يضيع آخر تعديل', () => {
  it('يحفظ بعد المهلة من آخر تعديل، بطلب واحد', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: '1' }); await T.tick(1000); a.edit({ x: '12' });
    await T.tick(AUTOSAVE_MS - 1); expect(S.calls).toHaveLength(0);
    await T.tick(1); expect(S.calls).toHaveLength(1);
    expect(S.calls[0].value).toEqual({ x: '12' });
    S.calls[0].resolve(ok); await settle();
    expect(a.state()).toMatchObject({ dirty: false, saving: false, error: false });
  });

  it('تعديل كُتب أثناء الطلب يبقى غير محفوظ ويُرسل بعده (H1)', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    S.calls[0].resolve(ok); await settle();
    // نجاح النسخة الأقدم لا يعلّم الأحدث محفوظة
    expect(a.state().dirty).toBe(true);
    await T.tick(AUTOSAVE_MS);
    expect(S.calls).toHaveLength(2);
    expect(S.calls[1].value).toEqual({ x: 'ab' });
    S.calls[1].resolve(ok); await settle();
    expect(a.state().dirty).toBe(false);
  });

  it('طلب واحد في الطريق: الحفظ الصريح ينتظر الجاري ثم يرسل أحدث نسخة', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    const done = a.flush();
    await settle();
    expect(S.calls).toHaveLength(1);
    S.calls[0].resolve(ok); await settle();
    expect(S.calls).toHaveLength(2);
    expect(S.calls[1].value).toEqual({ x: 'ab' });
    S.calls[1].resolve(ok);
    expect(await done).toBe(true);
    expect(a.state().dirty).toBe(false);
  });

  it('الإخفاق العابر يُعاد تلقائيًا بتراجع متزايد، ويظهر «نعيد المحاولة»', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    S.calls[0].resolve({ success: false, code: 'network' }); await settle();
    expect(a.state()).toMatchObject({ dirty: true, error: true, retrying: true });
    expect(T.pending()).toEqual([retryDelay(1)]);
    await T.tick(retryDelay(1));
    S.calls[1].resolve({ success: false, code: 'busy' }); await settle();
    expect(T.pending()).toEqual([retryDelay(2)]);
    expect(retryDelay(2)).toBeGreaterThan(retryDelay(1));
    await T.tick(retryDelay(2));
    S.calls[2].resolve(ok); await settle();
    expect(a.state()).toMatchObject({ dirty: false, error: false, retrying: false });
    expect(S.calls.map((c) => c.value.x)).toEqual(['a', 'a', 'a']);
  });

  it('الرمية تُعامل خطأ شبكة ولا تكسر الحفظ', async () => {
    const T = clock();
    const a = createAutosave({ save: () => Promise.reject(new Error('x')), timers: T });
    a.reset({});
    a.edit({ x: 'a' });
    expect(await a.flush()).toBe(false);
    expect(a.state()).toMatchObject({ dirty: true, error: true, retrying: true });
  });

  it('الرفض النهائي لا يُعاد آليًا ويبقى الخطأ ظاهرًا', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    S.calls[0].resolve({ success: false, code: 'capstone_locked', message: 'مقفلة' }); await settle();
    expect(transientFailure({ code: 'capstone_locked' })).toBe(false);
    expect(transientFailure({ code: 'bad_request' })).toBe(false);
    expect(transientFailure({ code: 'busy' })).toBe(true);
    expect(transientFailure({ code: 'internal' })).toBe(true);
    expect(a.state()).toMatchObject({ dirty: true, error: true, retrying: false });
    expect(a.lastError().message).toBe('مقفلة');
    a.edit({ x: 'ab' });
    expect(T.pending()).toEqual([]);
  });

  it('المغادرة ترسل فورًا بـ keepalive ولو كان طلب في الطريق، ولا ترسل ما حُفظ', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({ x: '' });
    expect(await a.flush({ keepalive: true })).toBe(true);
    expect(S.calls).toHaveLength(0);
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    a.flush({ keepalive: true });
    expect(S.calls).toHaveLength(2);
    expect(S.calls[1]).toMatchObject({ value: { x: 'ab' }, opts: { keepalive: true } });
    expect(S.calls[0].opts).toEqual({ keepalive: false });
  });

  it('طلب المغادرة مع طلب جارٍ لا يُعد حفظًا: يبقى غير محفوظ حتى يحفظ طلب عادي أحدث نسخة بعد انتهاء الطلبين', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({ x: '' });
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    a.flush({ keepalive: true });
    expect(S.calls).toHaveLength(2);
    // الخادم قد يكتب الأقدم بعد الأحدث: نجاح طلب المغادرة ثم الأقدم لا يجعل الصفحة «محفوظة»
    S.calls[1].resolve(ok); await settle();
    expect(a.state().dirty).toBe(true);
    S.calls[0].resolve(ok); await settle();
    expect(a.state().dirty).toBe(true);
    await T.tick(AUTOSAVE_MS);
    expect(S.calls).toHaveLength(3);
    expect(S.calls[2]).toMatchObject({ value: { x: 'ab' }, opts: { keepalive: false } });
    S.calls[2].resolve(ok); await settle();
    expect(a.state()).toMatchObject({ dirty: false, saving: false });
  });

  it('الحفظ العادي التالي ينتظر كل طلب في الطريق، لا آخرها وحده', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({ x: '' });
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    a.flush({ keepalive: true });
    S.calls[1].resolve(ok); await settle();
    // الطلب الأول ما زال في الطريق: لا طلب ثالث قبله
    await T.tick(AUTOSAVE_MS);
    expect(S.calls).toHaveLength(2);
    expect(a.state().saving).toBe(true);
    S.calls[0].resolve(ok); await settle(); await settle();
    expect(S.calls).toHaveLength(3);
    S.calls[2].resolve(ok); await settle();
    expect(a.state().dirty).toBe(false);
  });

  it('طلب أُرسل قبل reset لا يعلّم ما بعده محفوظًا', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({ x: '' });
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.reset({ x: 'b' });
    a.edit({ x: 'bc' });
    S.calls[0].resolve(ok); await settle();
    expect(a.state().dirty).toBe(true);
  });

  it('«احفظ الآن» يرسل ولو لم يتغير شيء', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({ x: 'a' });
    const p = a.flush({ force: true });
    await settle();
    expect(S.calls).toHaveLength(1);
    S.calls[0].resolve(ok);
    expect(await p).toBe(true);
  });

  it('التقديم حصري: ينتظر الحفظ الجاري، ولا يُرسل حفظ مسودة أثناءه، ونجاحه يعلّم النسخة محفوظة', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    a.edit({ x: 'ab' });
    let submitted = null;
    const p = a.exclusive(() => new Promise((resolve) => { submitted = resolve; }));
    await settle();
    expect(submitted).toBe(null);
    S.calls[0].resolve(ok); await settle();
    expect(typeof submitted).toBe('function');
    await T.tick(AUTOSAVE_MS * 4);
    expect(S.calls).toHaveLength(1);
    submitted({ success: true }); await p;
    expect(a.state().dirty).toBe(false);
    expect(T.pending()).toEqual([]);
  });

  it('التقديم المرفوض يبقي ما لم يُحفظ ويعيد جدولة الحفظ', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' });
    const r = await a.exclusive(async () => ({ success: false, code: 'incomplete' }));
    expect(r.success).toBe(false);
    expect(a.state().dirty).toBe(true);
    expect(T.pending()).toEqual([AUTOSAVE_MS]);
  });

  it('عودة الاتصال ترسل ما ينتظر الإعادة الآن', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS);
    S.calls[0].resolve({ success: false, code: 'network', offline: true }); await settle();
    a.online(); await settle();
    expect(S.calls).toHaveLength(2);
  });

  it('stop يوقف الجدولة، وstart يعيدها', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T });
    a.reset({});
    a.stop();
    a.edit({ x: 'a' });
    expect(T.pending()).toEqual([]);
    a.start();
    a.edit({ x: 'ab' });
    expect(T.pending()).toEqual([AUTOSAVE_MS]);
  });
});

describe('enabled: الحفظ الآلي لما يُتاح حفظه وحده', () => {
  it('لا يرسل بالمهلة حين لا يُتاح، والحفظ الصريح يرسل', async () => {
    const T = clock(); const S = server();
    let on = false;
    const a = createAutosave({ save: S.save, timers: T, enabled: () => on });
    a.reset({});
    a.edit({ x: 'a' }); await T.tick(AUTOSAVE_MS * 2);
    expect(S.calls).toHaveLength(0);
    expect(a.state().dirty).toBe(true);
    const p = a.flush(); await settle();
    expect(S.calls).toHaveLength(1);
    S.calls[0].resolve(ok); expect(await p).toBe(true);
    on = true;
    a.edit({ x: 'ab' }); await T.tick(AUTOSAVE_MS);
    expect(S.calls).toHaveLength(2);
  });
});

describe('retryable: ما تعذّر حفظه صراحة يُعاد، ولا يُحفظ أثناء الكتابة', () => {
  it('يعيد بعد المهلة وعند عودة الاتصال، ثم لا يحفظ وحده', async () => {
    const T = clock(); const S = server();
    const a = createAutosave({ save: S.save, timers: T, enabled: () => false, retryable: () => true });
    a.reset({}); a.edit({ x: 'a' });
    const p = a.flush({ force: true }); await settle();
    S.calls[0].resolve({ success: false, code: 'network' }); expect(await p).toBe(false);
    expect(a.state().retrying).toBe(true);
    await T.tick(retryDelay(1)); expect(S.calls).toHaveLength(2);
    S.calls[1].resolve({ success: false, code: 'network' }); await settle();
    a.online(); await settle(); expect(S.calls).toHaveLength(3);
    S.calls[2].resolve(ok); await settle();
    a.edit({ x: 'ab' }); await T.tick(AUTOSAVE_MS * 2);
    expect(S.calls).toHaveLength(3);
  });
});

describe('restoreBackup: نسخة الجلسة تعود ما لم يُحفظ بعدها ما هو أحدث', () => {
  const sub = { updated_at: '2026-12-04T10:00:00Z', answers: { x: 'a' } };
  it('تعود حين لم يتغير المحفوظ على الخادم منذ أخذها', () => {
    expect(restoreBackup({ base: sub.updated_at, answers: { x: 'ab' } }, sub)).toEqual({ x: 'ab' });
    expect(restoreBackup({ base: null, answers: { x: 'a' } }, null)).toEqual({ x: 'a' });
  });
  it('لا تعود إن حُفظ بعدها شيء أو كانت مطابقة أو تالفة', () => {
    expect(restoreBackup({ base: '2026-12-04T09:00:00Z', answers: { x: 'ab' } }, sub)).toBe(null);
    expect(restoreBackup({ base: sub.updated_at, answers: { x: 'a' } }, sub)).toBe(null);
    expect(restoreBackup(null, sub)).toBe(null);
    expect(restoreBackup({ base: sub.updated_at }, sub)).toBe(null);
  });
});

describe('ربط الحفظ في الشاشات', () => {
  const models = readFileSync(new URL('./screens/Models.jsx', import.meta.url), 'utf8');
  const capstone = readFileSync(new URL('./screens/Capstone.jsx', import.meta.url), 'utf8');
  it('الفصل يحفظ عند إخفاء الصفحة وإغلاقها ومغادرة الحقل، بـ keepalive', () => {
    expect(models).toContain("window.addEventListener('pagehide', away)");
    expect(models).toContain("document.addEventListener('visibilitychange', vis)");
    expect(models).toContain('onBlur={blurSave}');
    expect(models).toContain('saver.flush({ keepalive: true })');
    // لا مسار حفظ مسودة خارج وحدة الحفظ
    expect(models.match(/call\('models\.save'/g)).toHaveLength(2);
  });
  it('رابط الرجوع وخط الوثيقة يمران بحفظ الفصل قبل المغادرة (M1)', () => {
    expect(capstone).toContain('onBack={() => leaveThen(backFromChapter)}');
    expect(capstone).toContain('onOpen={(x) => leaveThen(() => go(x))}');
  });
  it('تعذّر حفظ الملخص يوقف التقديم (M2)', () => {
    const i = capstone.indexOf("const sv = await call('capstone.summary'");
    expect(i).toBeGreaterThan(0);
    expect(capstone.slice(i, capstone.indexOf("call('capstone.submit'", i))).toContain('if (!sv.success)');
  });
});
