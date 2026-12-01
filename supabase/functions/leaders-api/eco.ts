// ════════════════════════════════════════════════════════════════
// المنظومة: بوابة المشارك من تطبيق القادة (قرار المالك 2026-12-01)
// ════════════════════════════════════════════════════════════════
// الانضمام باختيار صاحب الحساب، والبريد من جلسته لا من المتصفح. لا يُنسخ من بياناته شيء: دوال public.eco_* تكتب معرّفات
// الربط وحدها (ترحيل 20261201330000). الاستحقاق لا يُخزَّن: يُشتق من حالته في البرنامج وقت السؤال.
// قبل الترحيل لا توجد الدوال: ready:false فلا يظهر معيّن البوابة لأحد ولا يفشل شيء. والحساب التجريبي خارج المنظومة.
import { audit, db, Fail } from './core.ts';
import { ecoEligible, ecoLinks } from './eco.js';

type Body = Record<string, any>;
const pub = () => (db as any).schema('public');
const OFF = { success: true, ready: false, member: false };

function shape(p: any, s: any) {
  return { success: true, ready: true, member: s?.member === true, joined_at: s?.joined_at || null, eligible: ecoEligible(p.status),
    found: { matrix: s?.found?.matrix === true, planner: s?.found?.planner === true, sspdf: s?.found?.sspdf === true },
    links: Array.isArray(s?.links) ? s.links : [] };
}

export async function state(p: any) {
  if (p?.is_demo || !p?.email) return OFF;
  const { data, error } = await pub().rpc('eco_member_state', { p_email: p.email });
  if (error) return OFF;
  return shape(p, data);
}

export async function join(p: any, b: Body) {
  if (p?.is_demo) throw new Fail('الحساب التجريبي لا ينضم إلى المنظومة', 400, 'demo');
  if (!p?.email || !p.email_verified_at) throw new Fail('وثّق بريدك أولًا ثم ادخل المنظومة', 403, 'unverified');
  const { data, error } = await pub().rpc('eco_join', { p_email: p.email, p_app: 'leaders', p_ref: String(p.id), p_links: ecoLinks(b.links) });
  if (error) throw new Fail('تعذّر الدخول إلى المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.join', 'eco_members', null, null, { links: data?.links || [] });
  return shape(p, data);
}

export async function leave(p: any) {
  if (p?.is_demo || !p?.email) throw new Fail('لا عضوية لهذا الحساب', 400, 'demo');
  const { data, error } = await pub().rpc('eco_leave', { p_email: p.email });
  if (error) throw new Fail('تعذّر الخروج من المنظومة الآن، حاول بعد قليل', 503, 'busy');
  await audit('participant', p.id, 'eco.leave', 'eco_members', null);
  return shape(p, data);
}
