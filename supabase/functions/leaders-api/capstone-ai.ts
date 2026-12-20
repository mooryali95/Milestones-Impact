// ════════════════════════════════════════════════════════════════
// الرأي الآلي المقترح على وثيقة المبادرة للمراجع (الوثيقة الحية، المرحلة الثالثة، قرار المالك 2026-12-04، الترحيل 20261204120000)
// ════════════════════════════════════════════════════════════════
// المنطق الخالص في capstone-ai.js، وهنا القاعدة والنموذج:
//   • يُطلب عند التقديم في الخلفية (suggestLater من capstone.ts submit) فلا يؤخر التقديم ولا يفشله، ويُستكمل كل ساعة
//     من المجدول (aiSweep) وعند فتح لوحة القرار (aiPanelFor) لما تعذّر أو فات.
//   • لا يعمل إلا ومفتاح البرنامج مفعّل (ai_suggest) وآخر اختبار توافق للنموذج والتعليمات الحاليين ناجح (aiGate).
//   • لا يُرسل إلى النموذج إلا نص الوثيقة محجوبًا منه الاسم والجهة والبريد والهاتف وأرقام الهوية، ولا يُخزَّن النص المرسل،
//     والسجلات بلا نص: النسخة والنموذج والسبب وحدها.
//   • غياب المفتاح أو تعذّر النموذج لا يمس شيئًا: يقيّم المراجع بمعياره كما كان، ويُسجَّل السبب للإدارة.
//   • اختبار التوافق أداة إدارية: النموذج نفسه بالتعليمات نفسها على وثائق قيّمها خبراء سابقًا، وبنوده المستويات وحدها.
import Anthropic from 'npm:@anthropic-ai/sdk@1.4.0';
import { audit, db, Fail, ORG_COLS_NO_LOGO } from './core.ts';
import { capstoneSettingsOf } from './programs.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { assessmentRow } from './capstone-assessments.js';
import { DOC_SCALE_ID } from './capstone.js';
import { GUIDE_MODEL } from './guide.js';
import { modelCause } from './guide-error.js';
import { redactInput } from '../agent-chat/redact.ts';
import {
  AI_AR, AI_EVAL_MIN_DOCS, AI_GATE_AR, AI_PROMPT_VERSION, AI_TEXT_MAX, aiDocText, aiGate, aiPanelView, aiRequest, aiReview, agreementOf, evalSample,
  parseSuggestion, replyText,
} from './capstone-ai.js';
import type { Admin } from './admin.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;
// النموذج ومعاملاته من مصدر الإنتاج الواحد للمساعد (guide.js وguide.ts)، فلا إعداد ثانٍ. المحاولات الفاشلة لكل نسخة حتى يكف الاستكمال الآلي
export const AI_MODEL = GUIDE_MODEL;
export const AI_MAX_FAILURES = 3;
const FAILED = 'capstone.ai-failed';
// كل استدعاء للنموذج يُسبق بسطر «بدء» في السجل: هو الحجز الدائم عبر النسخ المتوازية (inflight وحده في الذاكرة)، فلا يتجاوز
// ما يُدفع لكل نسخة AI_MAX_FAILURES استدعاءات مهما تكررت القراءات، ولا يبدأ استدعاء وآخر جارٍ منذ أقل من AI_BUSY_MS
const STARTED = 'capstone.ai-start';
export const AI_BUSY_MS = 5 * 60_000;

// مهلة الاستدعاء (تدقيق 2026-12-05): من التقديم ولوحة القرار 240 ثانية بإعادة واحدة كما كانت. ومن المجدول (aiSweep) مهلته
// الوقت الباقي من ميزانية المسح بلا إعادة، ولا يبدأ استدعاء بأقل من AI_SWEEP_MIN_CALL_MS، فلا يمتد المسح باستدعاء واحد
// إلى ثماني دقائق (240 ثانية ومثلها للإعادة) فيتجاوز حد المهمة الساعية
export const AI_CALL_MS = 240_000;
export const AI_SWEEP_MIN_CALL_MS = 30_000;
type CallOpts = { timeout?: number; retries?: number };
// قطع المجدول (مراجعة 2026-12-05): استدعاء قطعته مهلة الباقي من ميزانية المسح لا يُعد محاولة ولا يُفشل بند اختبار؛ يُكتب سطر
// «إرجاء» يرد الحجز، ولا يعيده المجدول بعدها بل مسار المهلة الكاملة (لوحة القرار للرأي، وشاشة الاختبار لبنوده)، فلا يُدفع قطع كل ساعة
const RELEASED = 'capstone.ai-later';
const CUT = 'cut';
const callOpts = (until: number | null): CallOpts => (until == null ? {} : { timeout: Math.min(AI_CALL_MS, Math.max(0, until - AIX.now())), retries: 0 });

// ما يُحقن في الاختبار: النموذج والمفتاح والوقت
export const AIX = {
  now: () => Date.now(),
  key: async (): Promise<string> => (await import('./guide.ts')).GD.key(),
  params: async (): Promise<Record<string, unknown>> => ({ ...(await import('./guide.ts')).GUIDE_PARAMS }),
  model: async (params: Record<string, unknown>, apiKey: string, o: CallOpts = {}): Promise<any> => {
    const client = new Anthropic({ apiKey, authToken: null, baseURL: 'https://api.anthropic.com', maxRetries: o.retries ?? 1, timeout: o.timeout ?? AI_CALL_MS });
    return await client.messages.create(params as any);
  },
};

// ── العمل في الخلفية: بعد الرد (EdgeRuntime.waitUntil)، وaiSettled للاختبارات ──
const later = new Set<Promise<unknown>>();
function inBackground(p: Promise<unknown>) {
  const t = p.catch((e) => { console.error('capstone ai:', (e as Error)?.message || e); return null; });
  later.add(t);
  t.finally(() => later.delete(t));
  try { (globalThis as any).EdgeRuntime?.waitUntil?.(t); } catch { /* بيئة بلا waitUntil */ }
  return t;
}
export async function aiSettled() { await new Promise((r) => setTimeout(r, 0)); while (later.size) await Promise.all([...later]); }

// ── البوابة: آخر اختبار مكتمل، مخزّن دقيقة في النسخة ──
let gateCache: { at: number; value: any } | null = null;
export const resetAiGate = () => { gateCache = null; };
async function lastDoneEval(): Promise<Row | null> {
  const r: any = await db.from('capstone_ai_evals').select('*').eq('status', 'done').order('created_at', { ascending: false }).limit(1);
  if (r.error) { if (!missingTable(r.error)) console.error('capstone ai eval:', r.error.message || r.error); return null; }
  return ((r.data || []) as Row[])[0] || null;
}
export async function gateNow() {
  if (gateCache && AIX.now() - gateCache.at < 60_000) return gateCache.value;
  const last = await lastDoneEval();
  const g = aiGate(last, { model: AI_MODEL, prompt: AI_PROMPT_VERSION });
  const value = { ...g, message: g.reason ? (AI_GATE_AR as Record<string, string>)[g.reason] : null, last: last ? evalSummary(last) : null };
  gateCache = { at: AIX.now(), value };
  return value;
}
/** هل الرأي الآلي يعمل لهذا المشارك الآن: مفتاح برنامجه، وبوابة الاختبار */
export async function aiOnFor(p: any): Promise<boolean> {
  const cfg = await capstoneSettingsOf(p);
  if (cfg.ai_suggest !== true) return false;
  return (await gateNow()).ok === true;
}

// ── ما يُحجب: الاسم والبريد والهاتف والجهة كما كتبها أو كما رُبط بها ──
async function identityOf(p: any) {
  const org = p.organization_id
    ? await db.from('organizations').select(ORG_COLS_NO_LOGO).eq('id', p.organization_id).maybeSingle().then((r: any) => r.data || null, () => null)
    : null;
  return {
    names: [p.full_name, p.name_en].filter(Boolean),
    orgs: [p.organization_name, p.employer_name, org?.name, org?.name_en, org?.short_name].filter(Boolean),
    extra: [p.email, p.phone].filter(Boolean) as string[],
  };
}
async function modelText(snapshot: any, p: any) {
  // الجهة المستضيفة كما كتبها في بطاقته تُضاف داخل aiDocText (hostsOf)، وحقلا الجهة والراعي لا يُرسلان أصلًا
  const who = await identityOf(p);
  let text = aiDocText(snapshot, who);
  for (const x of who.extra) text = text.split(String(x)).join('[محجوب]');
  return redactInput(text).text;
}
async function participantOf(id: string) {
  const { data } = await db.from('participants').select('*').eq('id', id).maybeSingle();
  return (data as any) || null;
}

/** استدعاء واحد: النص والمعيار إلى النموذج، والرد منظفًا. يرمي بسبب مسمى (no_key، too_long، empty، refusal، أو خطأ النموذج) */
// claim: الحجز الدائم قبل النموذج مباشرة (claimCall)، بعد ما لا يكلف شيئًا من الفحوص، فغياب المفتاح لا يستهلك محاولة
// until: نهاية ميزانية المجدول (null خارجه)؛ بأقل من AI_SWEEP_MIN_CALL_MS لا يُحجز استدعاء ولا يُعد محاولة (later)
async function suggestOnce(snapshot: any, p: any, rubric: any[], claim: (() => Promise<string>) | null = null, until: number | null = null) {
  const key = await AIX.key().catch(() => '');
  if (!key) throw Object.assign(new Error('no_key'), { cause_code: 'no_key' });
  const text = await modelText(snapshot, p);
  if (!text.trim()) throw Object.assign(new Error('empty_doc'), { cause_code: 'empty_doc' });
  if (text.length > AI_TEXT_MAX) throw Object.assign(new Error('too_long'), { cause_code: 'too_long' });
  if (until != null && until - AIX.now() < AI_SWEEP_MIN_CALL_MS) throw Object.assign(new Error('later'), { claimed: 'later', cause_code: 'later' });
  if (claim) { const c = await claim(); if (c !== 'go') throw Object.assign(new Error(c), { claimed: c }); }
  let res: any;
  try {
    res = await AIX.model(aiRequest({ model: AI_MODEL, rubric, text, params: await AIX.params() }), key, callOpts(until));
  } catch (e) {
    if (until != null && e instanceof Anthropic.APIConnectionTimeoutError) throw Object.assign(new Error(CUT), { cut: true, cause_code: CUT });
    throw e;
  }
  return parseSuggestion(replyText(res), rubric, text);
}
const causeOf = (e: any) => {
  if (e?.cause_code) return { code: e.cause_code as string, status: null, message: null };
  if (Number.isFinite(e?.status)) { const c = modelCause(e); return { code: 'model', status: c.status, message: c.message }; }
  return { code: String(e?.message || 'error').slice(0, 60), status: null, message: null };
};

// ── الرأي على نسخة تسليم ──
const inflight = new Set<string>();
/**
 * يكتب الرأي الآلي على نسخة تسليم مرة واحدة. لا يرمي: النتيجة اسم الحال. done كُتب، exists سبق، off غير مفعّل، skip ليست نسخة تسليم،
 * failed تعذّر (ويُسجَّل سببه بلا نص)
 */
export async function runSuggestion(versionId: string, until: number | null = null): Promise<string> {
  if (inflight.has(versionId)) return 'busy';
  inflight.add(versionId);
  try {
    const { data: v } = await db.from('capstone_versions').select('id, participant_id, kind, snapshot').eq('id', versionId).maybeSingle();
    if (!v || (v as any).kind !== 'submit') return 'skip';
    const ex: any = await db.from('capstone_assessments').select('id').eq('version_id', versionId).eq('kind', 'ai').limit(1);
    if (ex.error) return missingTable(ex.error) ? 'off' : 'failed';
    if ((ex.data || []).length) return 'exists';
    const p = await participantOf((v as any).participant_id);
    if (!p || !(await aiOnFor(p))) return 'off';
    const std = await (await import('./capstone.ts')).assessmentStandardOf(p);
    try {
      const s = await suggestOnce((v as any).snapshot, p, std.rubric, () => claimCall(versionId), until);
      const row = assessmentRow({ participantId: p.id, versionId, kind: 'ai', decision: 'suggest', scores: s.scores, rubric: std.rubric, weighted: std.weighted,
        scale: DOC_SCALE_ID, by: 'system', as: 'ai', detail: s.detail, model: AI_MODEL });
      const ins: any = await db.from('capstone_assessments').insert(row);
      // رأيان متزامنان: الفهرس الفريد يرد الثاني
      if (ins.error?.code === '23505') return 'exists';
      if (ins.error) throw Object.assign(new Error('save'), { cause_code: missingColumn(ins.error) ? 'not_migrated' : 'save' });
      await audit('system', 'ai', 'capstone.ai-suggest', 'capstone_versions', versionId, null, { model: AI_MODEL, prompt: AI_PROMPT_VERSION });
      return 'done';
    } catch (e) {
      // لم يُحجز الاستدعاء (جارٍ في نسخة أخرى، أو استُنفدت المحاولات): لا استدعاء ولا سطر فشل
      if ((e as any)?.claimed) return (e as any).claimed as string;
      // قطعه الباقي من ميزانية المجدول: يُرد الحجز بسطر إرجاء بلا فشل
      if ((e as any)?.cut) { await audit('system', 'ai', RELEASED, 'capstone_versions', versionId, null, { model: AI_MODEL }).catch(() => null); return 'later'; }
      const c = causeOf(e);
      console.error('capstone ai suggest', JSON.stringify({ version: versionId, ...c }));
      await audit('system', 'ai', FAILED, 'capstone_versions', versionId, null, { model: AI_MODEL, ...c }).catch(() => null);
      return 'failed';
    }
  } catch (e) {
    console.error('capstone ai:', (e as Error)?.message || e);
    return 'failed';
  } finally {
    inflight.delete(versionId);
  }
}
/** بلا انتظار: من التقديم ومن لوحة القرار */
export function suggestLater(versionId: string | null) {
  if (!versionId) return Promise.resolve(null);
  return inBackground(runSuggestion(versionId));
}

/**
 * محاولات كل نسخة من السجل: عدد سطور البدء، وأحدث بدء لم يتبعه سطر فشل (استدعاء جارٍ). سطور الفشل التي سبقت سطور البدء
 * (قبل هذا الإصلاح) تُعد محاولات أيضًا، فلا يتجاوز العدد الحد
 */
// سطر الإرجاء (RELEASED) يرد بدءه فلا يُعد محاولة ولا استدعاءً جاريًا، ويُعلم النسخة مقطوعة (cut) فلا يعيدها المجدول
async function attemptsOf(versionIds: string[]): Promise<Record<string, { n: number; last: number; cut: boolean }>> {
  if (!versionIds.length) return {};
  const r: any = await db.from('audit_log').select('entity_id, action, created_at').in('action', [STARTED, FAILED, RELEASED]).in('entity_id', versionIds);
  if (r.error) throw r.error;
  const out: Record<string, { n: number; start: number; fail: number; failed: number; released: number }> = {};
  const t = (x: Row) => Date.parse(x.created_at || '') || 0;
  for (const x of (r.data || []) as Row[]) {
    const o = (out[x.entity_id] ||= { n: 0, start: 0, fail: 0, failed: 0, released: 0 });
    if (x.action === STARTED) { o.n++; o.start = Math.max(o.start, t(x)); }
    else if (x.action === RELEASED) { o.released++; o.fail = Math.max(o.fail, t(x)); }
    else { o.failed++; o.fail = Math.max(o.fail, t(x)); }
  }
  return Object.fromEntries(Object.entries(out).map(([k, o]) => [k, { n: Math.max(o.n - o.released, o.failed), last: o.start > o.fail ? o.start : 0, cut: o.released > 0 }]));
}
const spent = (a: { n: number } | undefined) => (a?.n || 0) >= AI_MAX_FAILURES;
const busyNow = (a: { last: number } | undefined) => !!a?.last && Date.now() - a.last < AI_BUSY_MS;
/** الحجز قبل النموذج: busy استدعاء جارٍ في نسخة أخرى، failed استُنفدت المحاولات، go كُتب سطر البدء. تعذّر القراءة أو الكتابة: failed بلا استدعاء */
async function claimCall(versionId: string): Promise<'go' | 'busy' | 'failed'> {
  try {
    const a = (await attemptsOf([versionId]))[versionId];
    if (spent(a)) return 'failed';
    if (busyNow(a)) return 'busy';
    await audit('system', 'ai', STARTED, 'capstone_versions', versionId, null, { model: AI_MODEL });
    return 'go';
  } catch (e) {
    console.error('capstone ai claim:', (e as Error)?.message || e);
    return 'failed';
  }
}
async function latestSubmit(participantId: string): Promise<Row | null> {
  const { data } = await db.from('capstone_versions').select('id, version, kind, created_at').eq('participant_id', participantId).neq('kind', 'baseline').order('version', { ascending: false }).limit(1);
  const v = ((data as any[]) || [])[0] || null;
  return v?.kind === 'submit' ? v : null;
}
async function aiRowOf(versionId: string): Promise<Row | null> {
  const r: any = await db.from('capstone_assessments').select('id, version_id, scores, detail, rubric, model, created_at').eq('version_id', versionId).eq('kind', 'ai').limit(1);
  if (r.error) { if (!missingTable(r.error) && !missingColumn(r.error)) console.error('capstone ai row:', r.error.message || r.error); return null; }
  return ((r.data || []) as Row[])[0] || null;
}

/**
 * لوحة القرار (المراجع الفعلي والإدارة وحدهما) والوثيقة بانتظار القرار: الرأي لكل بعد، أو «قيد الإعداد» أو «تعذّر».
 * غير مفعّل: null فلا يظهر شيء. ما لم يُطلب بعد أو تعذّر دون حد المحاولات يُطلب في الخلفية. لا يرمي
 */
export async function aiPanelFor(participantId: string, status: string | null) {
  if (status !== 'submitted') return null;
  try {
    const p = await participantOf(participantId);
    if (!p || !(await aiOnFor(p))) return null;
    const v = await latestSubmit(p.id);
    if (!v) return null;
    const row = await aiRowOf(v.id);
    if (row) return { status: 'ready', ...aiPanelView(row, row.rubric) };
    const at = (await attemptsOf([v.id]))[v.id];
    if (spent(at)) return { status: 'failed' };
    if (!busyNow(at) && !inflight.has(v.id)) suggestLater(v.id);
    return { status: 'pending' };
  } catch (e) {
    console.error('capstone ai panel:', (e as Error)?.message || e);
    return null;
  }
}

/**
 * قبول الخبير مقابل الرأي الآلي للنسخة التي يقيّمها: ما اختلف بمستويين أو أكثر يلزمه سطر سبب (Fail 400 ai_reason بأسماء الأبعاد).
 * يُفحص قبل أي كتابة. بلا رأي (غير مفعّل، أو لم يكتمل، أو تعذّرت القراءة): null والقبول كما كان
 */
export async function aiReviewForAccept(p: any, scores: Record<string, number>, reasons: unknown, rubric: any[], first: unknown = null) {
  let row: Row | null = null;
  try {
    if (!(await aiOnFor(p))) return null;
    const v = await latestSubmit(p.id);
    row = v ? await aiRowOf(v.id) : null;
  } catch (e) {
    console.error('capstone ai review:', (e as Error)?.message || e);
    return null;
  }
  if (!row) return null;
  try { return aiReview({ id: row.id, scores: row.scores }, scores, reasons, rubric, first); }
  catch (e) { throw new Fail((e as Error).message, 400, 'ai_reason'); }
}

// ── المجدول: ما فات من الآراء، ثم ما بقي من اختبار جارٍ ──
export async function aiSweep(o: { limit?: number; budgetMs?: number } = {}) {
  const limit = o.limit ?? 3;
  const until = AIX.now() + (o.budgetMs ?? 100_000);
  const out: Record<string, unknown> = { suggested: 0 };
  const g = await gateNow();
  if (g.ok) {
    const { data: caps } = await db.from('capstones').select('participant_id').eq('status', 'submitted').limit(200);
    const ids = ((caps as any[]) || []).map((c) => c.participant_id);
    const vs: any = ids.length ? await db.from('capstone_versions').select('id, participant_id, version, kind').in('participant_id', ids).neq('kind', 'baseline') : { data: [] };
    const latest = new Map<string, Row>();
    for (const v of (vs.data || []) as Row[]) { const cur = latest.get(v.participant_id); if (!cur || v.version > cur.version) latest.set(v.participant_id, v); }
    const subs = [...latest.values()].filter((v) => v.kind === 'submit');
    const have: any = subs.length ? await db.from('capstone_assessments').select('version_id').eq('kind', 'ai').in('version_id', subs.map((v) => v.id)) : { data: [] };
    const done = new Set(((have.data || []) as Row[]).map((x) => x.version_id));
    const tries = await attemptsOf(subs.map((v) => v.id)).catch(() => null);
    let n = 0;
    for (const v of subs) {
      if (n >= limit || until - AIX.now() < AI_SWEEP_MIN_CALL_MS) break;
      if (!tries) break;
      if (done.has(v.id) || spent(tries[v.id]) || busyNow(tries[v.id]) || tries[v.id]?.cut) continue;
      const r = await runSuggestion(v.id, until);
      if (r === 'done') (out.suggested as number)++;
      if (r !== 'off') n++;
    }
  }
  const { data: running } = await db.from('capstone_ai_evals').select('id').eq('status', 'running').limit(1).then((r: any) => r, () => ({ data: null }));
  const ev = ((running as any[]) || [])[0];
  if (ev && until - AIX.now() >= AI_SWEEP_MIN_CALL_MS) out.eval = await evalContinue(ev.id, Math.max(0, until - AIX.now()), true);
  return out;
}

// ── اختبار التوافق (أداة الإدارة) ──
const EVAL_SOURCES = ['accept', 'rescore'];
const evalRunning = new Set<string>();
function evalSummary(e: Row) {
  return { id: e.id, status: e.status, model: e.model, prompt_version: e.prompt_version, sample: e.sample, compared: e.compared, pairs: e.pairs,
    agreement: e.agreement == null ? null : Number(e.agreement), exact: e.exact == null ? null : Number(e.exact), by_criterion: e.by_criterion || {},
    error: e.error || null, by: e.created_by || null, at: e.created_at || null, finished_at: e.finished_at || null };
}
async function evalRow(id: string | null = null): Promise<Row | null> {
  let q = db.from('capstone_ai_evals').select('*');
  q = id ? q.eq('id', id) : q.order('created_at', { ascending: false });
  const r: any = await q.limit(1);
  if (r.error) { if (missingTable(r.error)) return null; throw r.error; }
  return ((r.data || []) as Row[])[0] || null;
}

/** حال الاختبار للإدارة: آخر تشغيل وبنوده (المستويات وحدها)، والبوابة. الجاري يُستكمل في الخلفية */
export async function evalState(_a: Admin | null, b: Body = {}) {
  let e: Row | null;
  try { e = await evalRow(b.eval_id ? String(b.eval_id) : null); } catch { throw new Fail('تعذّر قراءة الاختبار الآن، حاول بعد قليل', 503, 'busy'); }
  if (e?.status === 'running' && !evalRunning.has(e.id)) inBackground(evalContinue(e.id));
  resetAiGate();
  const rows = e ? await evalItemsView(e.id) : [];
  const progress = e ? { done: rows.filter((x) => x.status === 'done' || x.status === 'failed').length, total: rows.length } : null;
  return {
    success: true, model: AI_MODEL, prompt_version: AI_PROMPT_VERSION, min_docs: AI_EVAL_MIN_DOCS, gate: await gateNow(),
    eval: e ? evalSummary(e) : null, items: rows, progress,
  };
}
async function evalItemsView(evalId: string) {
  const r: any = await db.from('capstone_ai_eval_items').select('id, assessment_id, status, ai, error').eq('eval_id', evalId);
  if (r.error) return [];
  const list = (r.data || []) as Row[];
  const aids = list.map((x) => x.assessment_id);
  const as: any = aids.length ? await db.from('capstone_assessments').select('id, scores, rubric').in('id', aids) : { data: [] };
  const byId = new Map(((as.data || []) as Row[]).map((a) => [a.id, a]));
  return list.map((x, i) => {
    const a = byId.get(x.assessment_id);
    return { n: i + 1, status: x.status, error: x.error || null,
      criteria: ((a?.rubric || []) as Row[]).map((c) => ({ key: c.key, title: c.title, expert: a?.scores?.[c.key] ?? null, ai: x.ai?.[c.key] ?? null })) };
  });
}

/** يبدأ اختبارًا: أحدث تقييمات الخبراء المكتملة على نسخ قائمة، نسخة لكل وثيقة. للمدير العام وحده (superWriter في index.ts) */
export async function evalStart(a: Admin, b: Body = {}) {
  const cur = await evalRow().catch(() => { throw new Fail('اختبار التوافق غير متاح قبل ترحيل قاعدة البيانات', 503, 'not_migrated'); });
  if (cur?.status === 'running') throw new Fail('اختبار جارٍ الآن، انتظره أو أوقفه', 409, 'running');
  const key = await AIX.key().catch(() => '');
  if (!key) throw new Fail(AI_AR.noKey, 409, 'no_key');
  const n = evalSample(b.sample);
  const r: any = await db.from('capstone_assessments').select('id, version_id, scores, rubric, created_at, author_role').in('kind', ['expert', 'appeal']).in('decision', EVAL_SOURCES)
    .not('version_id', 'is', null).order('created_at', { ascending: false }).limit(500);
  if (r.error) throw new Fail('تعذّر قراءة التقييمات السابقة الآن، حاول بعد قليل', 503, 'busy');
  const seen = new Set<string>();
  const picked: Row[] = [];
  for (const x of (r.data || []) as Row[]) {
    const rub = (x.rubric || []) as Row[];
    // تقييمات محكّمي اللجنة (author_role = panel) خارج العينة: درجة مستقلة لا قرار مقرّر، فلا تُقارن بالرأي الآلي
    if (x.author_role === 'panel') continue;
    if (seen.has(x.version_id) || !rub.length || rub.some((c) => !x.scores?.[c.key] || (c.anchors || []).filter(Boolean).length < 4)) continue;
    seen.add(x.version_id);
    picked.push(x);
    if (picked.length >= n) break;
  }
  if (picked.length < AI_EVAL_MIN_DOCS) throw new Fail(AI_AR.evalTooFew, 409, 'too_few');
  const ins: any = await db.from('capstone_ai_evals').insert({ status: 'running', model: AI_MODEL, prompt_version: AI_PROMPT_VERSION, sample: picked.length, created_by: a.email }).select('id');
  if (ins.error) throw new Fail(missingTable(ins.error) ? 'اختبار التوافق غير متاح قبل ترحيل قاعدة البيانات' : 'تعذّر بدء الاختبار الآن، حاول بعد قليل', 503, 'busy');
  const id = ((Array.isArray(ins.data) ? ins.data[0] : ins.data) as any).id;
  const added: any = await db.from('capstone_ai_eval_items').insert(picked.map((x) => ({ eval_id: id, assessment_id: x.id, version_id: x.version_id, status: 'pending' })));
  if (added.error) {
    await db.from('capstone_ai_evals').update({ status: 'failed', error: 'items', finished_at: new Date(AIX.now()).toISOString() }).eq('id', id);
    throw new Fail('تعذّر بدء الاختبار الآن، حاول بعد قليل', 503, 'busy');
  }
  await audit('admin', a.email, 'capstone.ai-eval-start', 'capstone_ai_evals', id, null, { sample: picked.length, model: AI_MODEL, prompt: AI_PROMPT_VERSION });
  inBackground(evalContinue(id));
  return evalState(a, { eval_id: id });
}

export async function evalCancel(a: Admin, b: Body = {}) {
  const e = await evalRow(b.eval_id ? String(b.eval_id) : null).catch(() => null);
  if (!e || e.status !== 'running') throw new Fail('لا اختبار جارٍ', 409, 'not_running');
  await db.from('capstone_ai_evals').update({ status: 'cancelled', finished_at: new Date(AIX.now()).toISOString() }).eq('id', e.id).eq('status', 'running');
  await audit('admin', a.email, 'capstone.ai-eval-cancel', 'capstone_ai_evals', e.id, null, null);
  resetAiGate();
  return evalState(a, { eval_id: e.id });
}

/**
 * يستكمل اختبارًا جاريًا بندًا بندًا حتى ينفد الوقت، ثم يحسب التوافق حين لا يبقى بند. بند عالق أكثر من عشر دقائق يعود إلى الانتظار.
 * يأخذ البند بكتابة مشروطة بحاله، فلا يعالجه تشغيلان معًا
 */
// bounded: من المجدول، فمهلة كل استدعاء من الباقي من ميزانيته (callOpts)، وبند لا يتسع له الباقي يبقى منتظرًا للمرور التالي
export async function evalContinue(id: string, budgetMs = 100_000, bounded = false) {
  if (evalRunning.has(id)) return { busy: true };
  evalRunning.add(id);
  const until = AIX.now() + budgetMs;
  let processed = 0;
  try {
    const stale = new Date(AIX.now() - 10 * 60_000).toISOString();
    await db.from('capstone_ai_eval_items').update({ status: 'pending', started_at: null }).eq('eval_id', id).eq('status', 'running').lt('started_at', stale);
    while (bounded ? until - AIX.now() >= AI_SWEEP_MIN_CALL_MS : AIX.now() < until) {
      const e = await evalRow(id);
      if (!e || e.status !== 'running') return { processed, stopped: true };
      // المجدول لا يعيد بندًا قطعه من قبل (error = cut)، فيكمله مسار المهلة الكاملة
      let q = db.from('capstone_ai_eval_items').select('id, assessment_id, version_id').eq('eval_id', id).eq('status', 'pending');
      if (bounded) q = q.is('error', null);
      const { data: next } = await q.limit(1);
      const item = ((next as any[]) || [])[0];
      if (!item) break;
      const claim: any = await db.from('capstone_ai_eval_items').update({ status: 'running', started_at: new Date(AIX.now()).toISOString() }).eq('id', item.id).eq('status', 'pending').select('id');
      if (!(claim.data || []).length) continue;
      processed++;
      await evalItem(item, bounded ? until : null);
    }
    return { processed, ...(await evalFinish(id)) };
  } finally {
    evalRunning.delete(id);
  }
}
async function evalItem(item: Row, until: number | null = null) {
  const finished_at = () => new Date(AIX.now()).toISOString();
  try {
    const [{ data: v }, { data: a }] = await Promise.all([
      db.from('capstone_versions').select('participant_id, snapshot').eq('id', item.version_id).maybeSingle(),
      db.from('capstone_assessments').select('rubric').eq('id', item.assessment_id).maybeSingle(),
    ]);
    if (!v || !a) throw Object.assign(new Error('gone'), { cause_code: 'gone' });
    const p = await participantOf((v as any).participant_id);
    if (!p) throw Object.assign(new Error('gone'), { cause_code: 'gone' });
    // المعيار الذي قيّم به الخبير يومها، بمراسيه، فيُقارن الحكمان بمعيار واحد
    const s = await suggestOnce((v as any).snapshot, p, (a as any).rubric || [], null, until);
    await db.from('capstone_ai_eval_items').update({ status: 'done', ai: s.scores, error: null, finished_at: finished_at() }).eq('id', item.id);
  } catch (e) {
    // الباقي من ميزانية المجدول لا يتسع لاستدعاء: البند يعود منتظرًا بلا فشل
    if ((e as any)?.claimed === 'later') { await db.from('capstone_ai_eval_items').update({ status: 'pending', started_at: null }).eq('id', item.id); return; }
    // قطعه الباقي منها: يعود منتظرًا معلَّمًا، فلا يُفشل ولا يعيده المجدول
    if ((e as any)?.cut) { await db.from('capstone_ai_eval_items').update({ status: 'pending', started_at: null, error: CUT }).eq('id', item.id); return; }
    const c = causeOf(e);
    await db.from('capstone_ai_eval_items').update({ status: 'failed', error: [c.code, c.status, c.message].filter(Boolean).join(' ').slice(0, 300), finished_at: finished_at() }).eq('id', item.id);
  }
}
async function evalFinish(id: string) {
  const { data } = await db.from('capstone_ai_eval_items').select('status, ai, assessment_id').eq('eval_id', id);
  const rows = (data || []) as Row[];
  if (!rows.length || rows.some((x) => x.status === 'pending' || x.status === 'running')) return { finished: false };
  const ok = rows.filter((x) => x.status === 'done' && x.ai);
  const as: any = ok.length ? await db.from('capstone_assessments').select('id, scores').in('id', ok.map((x) => x.assessment_id)) : { data: [] };
  const expert = new Map(((as.data || []) as Row[]).map((a) => [a.id, a.scores]));
  const m = agreementOf(ok.map((x) => ({ expert: expert.get(x.assessment_id) || {}, ai: x.ai })));
  const status = m.compared ? 'done' : 'failed';
  await db.from('capstone_ai_evals').update({ status, compared: m.compared, pairs: m.pairs, agreement: m.agreement, exact: m.exact, by_criterion: m.by_criterion,
    error: m.compared ? null : 'no_items', finished_at: new Date(AIX.now()).toISOString() }).eq('id', id).eq('status', 'running');
  await audit('system', 'ai', 'capstone.ai-eval-done', 'capstone_ai_evals', id, null, { status, compared: m.compared, agreement: m.agreement, exact: m.exact }).catch(() => null);
  resetAiGate();
  return { finished: true, status, agreement: m.agreement };
}
