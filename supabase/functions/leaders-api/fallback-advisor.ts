// ════════════════════════════════════════════════════════════════
// المشرف الافتراضي: المستوى الثالث للمستشار الفعلي (الميزة 2، الخيار ج، باعتماد المالك 2026-11-30)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد: leaders.app_settings بالمفتاح fallback_advisor = { expert_id }. لا بريد في الكود ولا في الترحيلات:
// يضبطه المكتب من الإعدادات (RUNBOOK). يُقرأ هنا مباشرة لا عبر appSettings، لأن appSettings يعيد الافتراضي عند التعذّر
// فيصير «لا أحد» بصمت؛ هنا التعذّر العابر يرمي 503 ويبقى المشارك «مجهولًا» لا محالًا ولا يتيمًا.
// الصلاحية كاملة (قرار المالك): من يعيده advisorOf يراجع ويعتمد، ومنه بطاقة المبادرة.
import { db, Fail } from './core.ts';
import { journeyApproved } from './logic.js';

export const FALLBACK_KEY = 'fallback_advisor';
const missingTable = (e: any) => e && (e.code === '42P01' || e.code === 'PGRST205' || /app_settings/.test(String(e.message || '')) && /does not exist|could not find/i.test(String(e.message || '')));

// دقيقة في ذاكرة النسخة، وحفظ الإعداد يمسحها (settings.ts)
let cache: { at: number; id: string | null } | null = null;
const TTL = 60e3;
export const resetFallbackCache = () => { cache = null; };

/** معرّف المشرف الافتراضي المضبوط (دون فحص اعتماده)، أو null إن لم يُضبط. التعذّر العابر يرمي 503 */
export async function fallbackAdvisorId(): Promise<string | null> {
  if (cache && Date.now() - cache.at < TTL) return cache.id;
  const { data, error } = await db.from('app_settings').select('value').eq('key', FALLBACK_KEY).maybeSingle();
  if (error && !missingTable(error)) throw new Fail('تعذّر تحديد المشرف الافتراضي الآن، حاول بعد قليل', 503, 'busy');
  const raw = (data as any)?.value?.expert_id;
  const id = typeof raw === 'string' && /^[0-9a-f-]{36}$/i.test(raw) ? raw : null;
  cache = { at: Date.now(), id };
  return id;
}

/** صف المشرف الافتراضي إن كان مضبوطًا ومعتمدًا في الرحلة (journeyApproved)، وإلا null */
export async function fallbackExpert(): Promise<any | null> {
  const id = await fallbackAdvisorId();
  if (!id) return null;
  const { data, error } = await db.from('experts').select('id, full_name, email, status, roles').eq('id', id).maybeSingle();
  if (error) throw new Fail('تعذّر تحديد المشرف الافتراضي الآن، حاول بعد قليل', 503, 'busy');
  return data && journeyApproved(data) ? data : null;
}

/** حال الإعداد لصحة المنصة: unset | missing | unapproved | ok */
// تعذّر قراءة الخبير مجهول (state: null) لا «missing»، فلا تقرأ صحة المنصة عطلًا عابرًا إعدادًا ناقصًا
export async function fallbackState(): Promise<{ state: 'unset' | 'missing' | 'unapproved' | 'ok' | null; expert: any | null }> {
  const id = await fallbackAdvisorId();
  if (!id) return { state: 'unset', expert: null };
  const { data, error } = await db.from('experts').select('id, full_name, email, status, roles').eq('id', id).maybeSingle();
  if (error) return { state: null, expert: null };
  if (!data) return { state: 'missing', expert: null };
  return { state: journeyApproved(data) ? 'ok' : 'unapproved', expert: data };
}

// محكّم الجهة الافتراضي (ترحيل 20261130150000): تأخذه دفعاتها الجديدة عند إنشائها. الكتابة من «تعيين محكّم للجهة» (team.ts: orgAssign)
export async function setOrgDefaultAdvisor(orgId: string, expertId: string | null) {
  return await db.from('organizations').update({ default_advisor_expert_id: expertId }).eq('id', orgId);
}
