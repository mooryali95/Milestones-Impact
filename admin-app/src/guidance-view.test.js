// مسار شروط «التوجيه والإرشاد» وجملته وأعمدة إنفاقه (guidance-view.js)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { askedLine, BLOCKER_AR, capState, evalRuns, fitsUnder, guideLine, guidePath, modelName, nowLine, orAr, plainBlocker, rulesCount, spendDays, stepNote, withEnabled } from './guidance-view.js';
import { EVAL_GATE_AR } from '../../supabase/functions/leaders-api/guide-eval.js';

const T = Object.fromEntries(BLOCKER_AR.map(([k, t]) => [k, t]));
const base = (x = {}) => ({ policy_version: '2026-12-01', settings: { enabled: true }, gate: { eval_ok: true, eval_reason: null, pilots: 1, has_key: true }, blockers: [], ...x });
const states = (d) => guidePath(d).steps.map((s) => s.state).join(' ');

describe('نصوص الموانع', () => {
  // يُقرأ الخادم نفسه: نص مانع جديد أو متغيّر هناك يُسقط هذا الاختبار قبل أن يصل إلى الشاشة
  it('كل مانع يبنيه الخادم معروف شرطه', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../supabase/functions/leaders-api/guide-admin.ts'), 'utf8');
    const body = /export function blockers\([\s\S]*?\n\}/.exec(src)[0];
    const server = [...[...body.matchAll(/'([^']*[\u0600-\u06FF][^']*)'/g)].map((m) => m[1]), ...Object.values(EVAL_GATE_AR)];
    expect(server).toHaveLength(8);
    expect([...server].sort()).toEqual(BLOCKER_AR.map(([, t]) => t).sort());
  });
  it('الرمز الداخلي لا يُعرض، والمعنى باقٍ', () => {
    expect(plainBlocker(T.policy)).toBe('نسخة السياسة الجوهرية لم تُنشر بعد');
    expect(plainBlocker(T.key)).toBe('لا مفتاح للنموذج (يُضبط من «المساعد الآلي» ← المفتاح)');
    expect(plainBlocker('مانع بلا رمز')).toBe('مانع بلا رمز');
  });
});

describe('مسار الشروط', () => {
  it('مكتمل كله: مفتوح، ولا شرط حالي', () => {
    const p = guidePath(base());
    expect(states(base())).toBe('done done done done done done');
    expect(p).toMatchObject({ open: true, now: null, n: 0, extra: [] });
    expect(guideLine(p)).toBe('المساعد مفتوح لأعضاء الدفعات التجريبية');
  });
  it('الأسئلة غير معتمدة: هي الشرط الحالي، والتقييم بعدها لا مكتمل ولا مانع ثانٍ', () => {
    const d = base({ gate: { eval_ok: false, eval_reason: 'unapproved', pilots: 1, has_key: true }, blockers: [EVAL_GATE_AR.unapproved] });
    const p = guidePath(d);
    expect(states(d)).toBe('done done done done blocked after');
    expect(p.now).toBe('approve');
    expect(guideLine(p)).toBe('المساعد مغلق عن المشاركين حتى تُعتمد أسئلة الاختبار');
    expect(stepNote(p.steps[4], d, { now: 'approve', canApprove: true })).toBe('ينتظرك');
    expect(stepNote(p.steps[4], d, { now: 'approve', canApprove: false })).toBe('ينتظر المالك');
    expect(stepNote(p.steps[4], d, { now: 'approve' })).toBe('لم تُعتمد');
    expect(stepNote(p.steps[5], d)).toBe('بعد الاعتماد');
    expect(nowLine(p, { set: { updated_at: '2026-12-24T09:00:00Z' }, canApprove: false })).toMatch(/^آخر تعديل على الأسئلة في 24 ديسمبر، ولم تُعتمد بعده\. الاعتماد للمالك وحده$/);
    expect(nowLine(p)).toBe('أسئلة الاختبار لم تُعتمد بعد');
    // الاعتماد وحده لا يفتح ما لم ينجح تقييم على الأسئلة نفسها
    expect(nowLine(p, { checks: { run: null, run_ok: false, need: 40 } })).toBe('أسئلة الاختبار لم تُعتمد بعد، ويلزم بعد اعتمادها تقييم ناجح');
    expect(nowLine(p, { checks: { run: { passed: 40, total: 40 }, run_ok: true, need: 40 } })).toBe('أسئلة الاختبار لم تُعتمد بعد');
  });
  it.each([['none', 'لم يُشغَّل بعد'], ['failed', 'دون الحد']])('التقييم %s: الأسئلة معتمدة، والمانع هو التقييم', (reason, note) => {
    const d = base({ gate: { eval_ok: false, eval_reason: reason, pilots: 1, has_key: true }, blockers: [EVAL_GATE_AR[reason]] });
    expect(states(d)).toBe('done done done done done blocked');
    expect(stepNote(guidePath(d).steps[5], d)).toBe(note);
  });
  it('آخر تقييم دون الحد: يُقال كم نجح وكم يلزم', () => {
    const d = base({ gate: { eval_ok: false, eval_reason: 'failed', pilots: 1, has_key: true }, blockers: [EVAL_GATE_AR.failed] });
    expect(nowLine(guidePath(d), { checks: { run: { passed: 37, total: 40 }, run_ok: false, need: 40 } })).toBe('نجح في آخر تقييم 37 من 40، ويلزم 40');
    expect(nowLine(guidePath(d))).toBe('آخر تقييم للنسخة الحالية دون 99٪');
  });
  it('العدد من طول القائمة وحده، والأول في المسار هو الحالي', () => {
    const d = base({ policy_version: null, settings: { enabled: false }, gate: { eval_ok: false, eval_reason: 'unapproved', pilots: 0, has_key: true }, blockers: [T.policy, T.on, EVAL_GATE_AR.unapproved, T.pilot] });
    const p = guidePath(d);
    expect(guideLine(p)).toBe('المساعد مغلق عن المشاركين، وبقيت 4 شروط');
    expect(p.now).toBe('policy');
    expect(guideLine({ ...p, n: 2 })).toBe('المساعد مغلق عن المشاركين، وبقي شرطان');
  });
  it('تشغيل أكّده الخادم: المفتاح ومانعه يتغيران معًا، وما سواهما كما هو', () => {
    const off = base({ settings: { enabled: false, cap_usd: 5 }, blockers: [T.on, T.pilot], gate: { eval_ok: true, eval_reason: null, pilots: 0, has_key: true } });
    const on = withEnabled(off, true);
    expect(on.blockers).toEqual([T.pilot]);
    expect(on.settings).toEqual({ enabled: true, cap_usd: 5 });
    expect(guidePath(on).now).toBe('pilot');
    expect(withEnabled(withEnabled(on, false), false).blockers).toEqual([T.pilot, T.on]);
    // قائمة لم تصل لا تُخترع
    expect(withEnabled({ settings: {} }, true)).toEqual({ settings: { enabled: true } });
  });
  it('مانع لا نعرفه لا يضيع ولا يُنسب إلى شرط، ولا يفتح المساعد', () => {
    const d = base({ blockers: ['مانع جديد من الخادم.'] });
    const p = guidePath(d);
    expect(p).toMatchObject({ open: false, now: null, extra: ['مانع جديد من الخادم.'] });
    expect(guideLine(p)).toBe('المساعد مغلق عن المشاركين، وبقي شرط واحد');
  });
  it('مانع وصل وحقله يقول العكس: المانع هو الحكم', () => {
    expect(guidePath(base({ blockers: [T.key] })).steps[0].state).toBe('blocked');
  });
  it('ما لم يصل لا يُرسم مكتملًا ولا يقال إنه مفتوح', () => {
    for (const d of [{}, undefined, null, { success: true }]) {
      expect(guidePath(d).steps.every((s) => s.state === 'unknown')).toBe(true);
      expect(guideLine(guidePath(d))).toBe('لم تصل حال المساعد');
    }
    // قائمة فارغة وحقل يقول إن شرطًا لم يكتمل: لا مفتوح ولا مغلق
    const p = guidePath({ settings: { enabled: false }, gate: {}, blockers: [] });
    expect(p.open).toBe(false);
    expect(guideLine(p)).toBe('لا مانع معروف، ولم تصل حال كل الشروط');
    expect(stepNote(p.steps[0], {})).toBe('لم تصل حالها');
  });
  it('سطر المفتاح: محفوظ حتى يُفحص الاتصال', () => {
    const d = base(), [key, policy] = guidePath(d).steps;
    expect([null, { ok: true }, { ok: false }].map((health) => stepNote(key, d, { health }))).toEqual(['محفوظ', 'سليم', 'تعذّر الاتصال']);
    expect(stepNote(policy, d)).toMatch(/^نسخة 1 ديسمبر$/);
    expect(stepNote(policy, base({ policy_version: 'v3' }))).toBe('منشورة');
  });
});

describe('الاستعمال والإنفاق', () => {
  it('العدد والمعدود', () => {
    expect(askedLine({ days: 30, asked: 120, participants: 22 })).toBe('120 سؤالًا من 22 مشاركًا');
    expect(askedLine({ days: 7, asked: 1, participants: 1 })).toBe('سؤال واحد من مشارك واحد');
    expect(askedLine({ days: 7, asked: 0, participants: 0 })).toBe('لا أسئلة في آخر 7 أيام');
  });
  it('الأعداد تحت أجزاء الشريط حين تسعها، وسطرًا مستقلًا حين لا تسعها', () => {
    expect(fitsUnder([95, 14, 11])).toBe(true);
    expect([[12840, 122, 49], [10, 0, 0], [0, 0, 0], [null, null, null], [900, 20, 80]].map(fitsUnder)).toEqual([false, false, false, false, false]);
  });
  it('كل الأيام حتى اليوم، والغائب صفر، والأعلى مئة', () => {
    const l = spendDays([{ day: '2026-11-16', usd: 1.2, calls: 18 }, { day: '2026-11-15', usd: 0.6, calls: 9 }, { day: '2026-01-01', usd: 9 }], 7, '2026-11-17');
    expect(l.map((x) => x.day)).toEqual(['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17']);
    expect(l.map((x) => x.v)).toEqual([0, 0, 0, 0, 50, 100, 0]);
    expect(spendDays([], 30, null)).toEqual([]);
    expect(spendDays(undefined, 7, '2026-11-17').every((x) => x.v === 0)).toBe(true);
  });
  it('اليوم أمام السقف', () => {
    expect(capState(1.2, 5)).toEqual({ pct: 24, full: false, warn: null });
    expect(capState(4, 5).warn).toBe('قارب السقف');
    expect(capState(5, 5)).toMatchObject({ warn: 'بلغ السقف', full: true });
    // 99.8٪ تُقرَّب إلى 100٪ ولم يُبلغ السقف بعد
    expect(capState(4.99, 5)).toEqual({ pct: 100, full: false, warn: 'قارب السقف' });
    expect(capState(undefined, 5)).toEqual({ pct: null, warn: null, full: false });
    expect(capState(1, NaN)).toEqual({ pct: null, warn: null, full: false });
  });
});

it('اسم النموذج، والتقييمات، والتوجيهات، وبدائل النمط', () => {
  expect(['claude-opus-5-5', 'claude-haiku-5-5-20261001', 'claude-opus-6', 'other', null].map(modelName)).toEqual(['Opus 5.5', 'Haiku 5.5', 'Opus 6', 'other', '']);
  const runs = [{ id: 'd', diagnostic: true }, { id: 'a' }, { id: 'b' }];
  expect(evalRuns(runs).last.id).toBe('a');
  expect(evalRuns(runs).rest.map((r) => r.id)).toEqual(['d', 'b']);
  expect(evalRuns(null)).toEqual({ last: null, rest: [] });
  expect(rulesCount('سطر\n\n سطر ثانٍ\n')).toBe(2);
  expect(orAr('بوابة|البوابة')).toBe('بوابة أو البوابة');
});
