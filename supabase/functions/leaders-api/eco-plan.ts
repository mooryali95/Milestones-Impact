// «حوّل مبادرتك إلى خطة» (المنظومة، الاستمرارية 1، اعتماد المالك 2026-12-08). التصور: نقلة واحدة باتجاه واحد.
// - المشارك يضغط في القادة بعد اعتماد وثيقته، فيعبر إلى المخطِّط بالعبور القائم. لا تُنقل بيانات في الرابط ولا تُخزَّن بذرة.
// - المخطِّط، بجلسة دخوله (toolUser)، يطلب البذرة (toolPlanSeed): الخادم يحسبها لحظتها من الوثيقة المعتمدة لصاحب البريد نفسه.
// - المخطِّط يبني الخطة بمحركه ثم يسجّل رقمها (toolPlanLink): يُتحقق أن الخطة له، وصف واحد لكل مبادرة.
// - لا مزامنة بعد ذلك. والخطة تُحسب ضمن حد مشاريعه كغيرها (تُنشأ بجلسته هو، بوسم native).
// ECO_PLAN مغلق حتى يجربها المالك: مغلقًا كل جواب «غير جاهز» ولا تُقرأ وثيقة.
// قبل الفتح العام قائمة سماح (ECO_PLAN_ALLOW، متغير بيئة سري): الميزة لأصحاب بُرُدها وحدهم، وغيرهم يرى الجواب المغلق نفسه.
import { audit, db, Fail } from './core.ts';
import { participantByEmail } from './account-emails.ts';
import { listed } from './counting.ts';
import { CHARTER_KEY } from './capstone.js';
import { toolUser } from './eco.ts';
import { PLAN_PROJECT_RE, planGate, planOpenFor, planProgress, planSeed, planState } from './eco-plan.js';

type Body = Record<string, any>;
export const ECO_PLAN = { open: false };
type Sw = { open: boolean; allow?: string };
const allowOf = (sw: Sw) => (sw.allow !== undefined ? sw.allow : (Deno.env.get('ECO_PLAN_ALLOW') || ''));
const gate = (sw: Sw) => planGate(sw.open, allowOf(sw));
const openFor = (sw: Sw, email: unknown) => planOpenFor(sw.open, allowOf(sw), email);
const pub = () => (db as any).schema('public');
const SCHEDULE_KEY = 'schedule';
const NOT_READY = { success: true, ready: false, can: false, linked: false };

// البذرة من الوثيقة المعتمدة وحدها. قبل الاعتماد أو بلا جدول أنشطة: null
async function seedOf(participantId: string): Promise<{ approved: boolean; seed: any }> {
  const { data: cap } = await db.from('capstones').select('status').eq('participant_id', participantId).maybeSingle();
  if ((cap as any)?.status !== 'approved') return { approved: false, seed: null };
  const { data: models } = await db.from('learning_models').select('id, key, fields').in('key', [CHARTER_KEY, SCHEDULE_KEY]);
  const byKey = Object.fromEntries(((models as any[]) || []).map((m) => [m.key, m]));
  const ids = Object.values(byKey).map((m: any) => m.id);
  if (!byKey[CHARTER_KEY] || !byKey[SCHEDULE_KEY]) return { approved: true, seed: null };
  const { data: subs } = await db.from('model_submissions').select('model_id, answers').eq('participant_id', participantId).in('model_id', ids);
  const ans = (key: string) => ((subs as any[]) || []).find((s) => s.model_id === byKey[key].id)?.answers || {};
  const field = (byKey[SCHEDULE_KEY].fields || []).find((f: any) => f?.key === 'activities' && f.type === 'table');
  return { approved: true, seed: field ? planSeed(ans(CHARTER_KEY), field.columns || [], ans(SCHEDULE_KEY).activities || []) : null };
}
// الرابط القائم إن كانت خطته ما زالت موجودة. خطة حُذفت في المخطِّط: يُحذف رابطها فيُسمح بإعادة الإنشاء.
// تعذّر القراءة (الجدول قبل ترحيله) يُرمى، فيجيب المنادي «غير جاهز»
async function linkOf(participantId: string): Promise<string | null> {
  const { data, error } = await pub().from('eco_plan_links').select('project_id').eq('participant_id', participantId).maybeSingle();
  if (error) throw error;
  if (!data?.project_id) return null;
  const { data: plan, error: pe } = await pub().from('planner_projects').select('id').eq('id', data.project_id).maybeSingle();
  if (pe) throw pe;
  if (plan?.id) return String(data.project_id);
  await pub().from('eco_plan_links').delete().eq('participant_id', participantId).eq('project_id', data.project_id);
  return null;
}

// تقدم الخطة المرتبطة (م3): من الملخص المنشور وحده، لصاحب المبادرة نفسه. جدول غائب أو ملخص لم يُنشر بعد: null
async function progressOf(projectId: string) {
  try {
    const { data, error } = await pub().from('planner_plan_summaries').select('summary').eq('project_id', projectId).maybeSingle();
    return error ? null : planProgress((data as any)?.summary);
  } catch { return null; }
}

// من القادة بجلسة المشارك: هل يظهر الزر، وإن كانت الخطة قائمة فتقدمها
export async function state(p: any, sw: Sw = ECO_PLAN) {
  if (!gate(sw) || p?.is_demo || !p?.id || !openFor(sw, p.email)) return NOT_READY;
  try {
    const [{ approved, seed }, linked] = await Promise.all([seedOf(p.id), linkOf(p.id)]);
    const st = planState(true, approved, seed, linked);
    return linked ? { ...st, progress: await progressOf(linked) } : st;
  } catch { return NOT_READY; }
}

// من المخطِّط بجلسة دخوله: البذرة لصاحب البريد نفسه. أي نقص جوابه واحد (ready:false) فلا يُعرف منه هل له حساب في القادة
export async function toolSeed(b: Body, sw: Sw = ECO_PLAN) {
  if (!gate(sw) || String(b.from || '') !== 'planner') return NOT_READY;
  const u = await toolUser(b);
  // بقائمة السماح: من ليس فيها، داخلًا كان أو لا، يرى الجواب المغلق نفسه
  if (!openFor(sw, u?.email)) return NOT_READY;
  if (!u) throw new Fail('سجّل الدخول أولًا', 401, 'eco_auth');
  try {
    const p = await participantByEmail(u.email, 'id, status', listed);
    if (!p) return NOT_READY;
    const [{ seed }, linked] = await Promise.all([seedOf(p.id), linkOf(p.id)]);
    if (!seed || linked) return { ...NOT_READY, linked: !!linked };
    return { success: true, ready: true, seed };
  } catch { return NOT_READY; }
}

// من المخطِّط بعد بناء الخطة: تسجيل رقمها. الخطة يجب أن تكون لصاحب الجلسة، ومبادرته معتمدة، ولا رابط قائم
export async function toolLink(b: Body, sw: Sw = ECO_PLAN) {
  if (!gate(sw) || String(b.from || '') !== 'planner') throw new Fail('غير متاح الآن', 400, 'eco_plan_closed');
  const u = await toolUser(b);
  if (!openFor(sw, u?.email)) throw new Fail('غير متاح الآن', 400, 'eco_plan_closed');
  if (!u) throw new Fail('سجّل الدخول أولًا', 401, 'eco_auth');
  const project = String(b.project_id || '');
  if (!PLAN_PROJECT_RE.test(project)) throw new Fail('طلب غير صالح', 400, 'invalid');
  const p = await participantByEmail(u.email, 'id, status', listed);
  if (!p) throw new Fail('غير متاح الآن', 400, 'eco_plan_none');
  const { data: plan, error: pe } = await pub().from('planner_projects').select('id, owner').eq('id', project).maybeSingle();
  if (pe) throw new Fail('تعذّر الربط الآن، حاول بعد قليل', 503, 'busy');
  if (!plan?.id || String(plan.owner) !== u.id) throw new Fail('طلب غير صالح', 400, 'invalid');
  const { approved } = await seedOf(p.id);
  if (!approved) throw new Fail('غير متاح الآن', 400, 'eco_plan_none');
  if (await linkOf(p.id).catch(() => { throw new Fail('تعذّر الربط الآن، حاول بعد قليل', 503, 'busy'); })) throw new Fail('لمبادرتك خطة قائمة', 409, 'eco_plan_linked');
  const { error } = await pub().from('eco_plan_links').insert({ participant_id: p.id, project_id: project });
  if (error) throw new Fail(error.code === '23505' ? 'لمبادرتك خطة قائمة' : 'تعذّر الربط الآن، حاول بعد قليل', error.code === '23505' ? 409 : 503, error.code === '23505' ? 'eco_plan_linked' : 'busy');
  await audit('participant', p.id, 'eco.plan', 'eco_plan_links', null, null, { app: 'planner' });
  return { success: true, linked: true };
}
