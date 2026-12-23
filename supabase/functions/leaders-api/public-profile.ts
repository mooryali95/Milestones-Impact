// ════════════════════════════════════════════════════════════════
// «صفحة القائد» العامة /p/<المعرّف> (تصور صفحة القائد، م1 إلى م3، اعتمده المالك 2026-11-29)
// ════════════════════════════════════════════════════════════════
// public.get   مفتوح بلا دخول، على نمط cert.verify: حد للطلبات ببصمة العنوان، حساب العرض لا صفحة له، والرد من publicView وحدها.
//              كل شرط يُفحص في كل طلب (المحو بحذف الصف، والإيقاف، والإيقاف الإداري، واعتماد الوثيقة، وسريان الشهادة)،
//              وما سقط شرطه يُرد «غير متاحة» بلا أي بيانات، بالرد نفسه لكل سبب.
// public.state للقائد: إعداداته ومعاينة «كما يراها الزائر» من الدالة نفسها.
// public.set   للقائد: الحقول، والنشر (public_on) والإيقاف (public_off) في سجل الموافقات. لا تُفتح الصفحة إلا بعد اعتماد وثيقته.
// admin.public-profiles / admin.public-profile: مراجعة النبذة بعد النشر، والإيقاف بسبب مسجّل وإلغاؤه. لا تنشر الإدارة نيابة عن أحد.
// لا بريد يُرسل بسبب الصفحة. المتابعة بالبريد وبطاقة المشاركة وخيار الفهرسة مرحلة لاحقة (م4).
import { audit, db, Fail, hash, logConsent, must } from './core.ts';
import { listed } from './counting.ts';
import { missingTable } from './missing-column.ts';
import { approvedArchives } from './initiative-archive.ts';
import { availability, cleanFields, DEFAULT_FIELDS, newSlug, publicView, SLUG_RE } from './public-profile.js';
import { CONTACT_EMAIL, PUBLIC_PROFILE_AR } from './labels.js';
import type { Admin } from './admin.ts';

type Body = Record<string, any>;
const LIMIT = 60; // طلبًا لكل بصمة عنوان في 10 دقائق
const COLS = 'participant_id, slug, enabled, fields, indexable, enabled_at, disabled_at, hidden_at, hidden_reason, reviewed_at';
const UNAVAILABLE = { success: true, found: false, message: PUBLIC_PROFILE_AR.unavailable };

// ما تُبنى منه الصفحة، مقروءًا حيًا: الملف وأحدث شهادة سارية والوثيقة المعتمدة والأثر المؤكد واسم الجهة
async function sources(participantId: string) {
  const [{ data: participant }, { data: certificates }, { data: current }, { data: live }] = await Promise.all([
    db.from('participants').select('id, full_name, name_en, bio, linkedin_url, status, is_demo, organization_id').eq('id', participantId).maybeSingle(),
    db.from('certificates').select('status, snapshot').eq('participant_id', participantId).eq('status', 'valid').order('issued_at', { ascending: false }).limit(1),
    db.from('capstones').select('status, snapshot, summary_ar').eq('participant_id', participantId).maybeSingle(),
    db.from('capstone_updates').select('checkpoint, verify_status, verify_at').eq('participant_id', participantId).eq('verify_status', 'confirmed'),
  ]);
  // بدأ برنامجًا جديدًا بمبادرة لم تُعتمد بعد: صفحته تبقى بآخر مبادرة معتمدة له من أرشيفه، وأثرها المؤكد معها
  let capstone: any = current, updates: any[] = live || [];
  if (current?.status !== 'approved') {
    const [prev] = await approvedArchives((q) => q.eq('participant_id', participantId));
    if (prev) { capstone = prev.capstone; updates = (prev.updates || []).filter((u: any) => u?.verify_status === 'confirmed'); }
  }
  // طلب محو معلق يغلق الصفحة فورًا قبل حذف الصف
  const { data: erasing } = await db.from('erasure_requests').select('id').eq('participant_id', participantId).eq('status', 'pending').limit(1);
  if (participant) (participant as any).erase_pending = Array.isArray(erasing) && erasing.length > 0;
  let orgName: string | null = null;
  if ((participant as any)?.organization_id) {
    orgName = (await db.from('organizations').select('name').eq('id', (participant as any).organization_id).maybeSingle()).data?.name || null;
  }
  return { participant: participant as any, certificate: ((certificates || []) as any[])[0] || null, capstone, updates, orgName };
}

// ── مفتوح ──
export async function get(b: Body, ctx: { ip: string | null }) {
  const slug = String(b.slug || '').trim().toLowerCase();
  const ipHash = ctx.ip ? await hash(`public-profile:${ctx.ip}`) : null;
  if (ipHash) {
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const { count, error } = await db.from('public_profile_checks').select('id', { count: 'exact', head: true }).eq('ip_hash', ipHash).gte('created_at', since);
    if (!error && (count ?? 0) >= LIMIT) throw new Fail('طلبات كثيرة، حاول بعد دقائق', 429, 'rate');
  }
  if (!SLUG_RE.test(slug)) return UNAVAILABLE;
  const { data: profile, error } = await db.from('public_profiles').select(COLS).eq('slug', slug).maybeSingle();
  // قبل الترحيل: لا صفحة لأحد
  if (error) { if (!missingTable(error)) console.error('public.get', error.message); return UNAVAILABLE; }
  const s = profile ? await sources((profile as any).participant_id) : null;
  const shown = s && availability({ profile, ...s }) === 'on';
  await db.from('public_profile_checks').insert({ ip_hash: ipHash, found: !!shown }).then(() => null, () => null);
  if (!shown) return UNAVAILABLE;
  return { success: true, found: true, profile: publicView({ profile, ...s! }) };
}

// ── للقائد ──
async function mineRow(p: any) {
  const { data, error } = await db.from('public_profiles').select(COLS).eq('participant_id', p.id).maybeSingle();
  if (error && !missingTable(error)) throw new Fail('تعذّر قراءة صفحتك الآن', 503, 'db_error');
  return { row: data as any, ready: !error };
}

function view(row: any, s: any) {
  const state = availability({ profile: row ? { ...row, enabled: true } : { enabled: true }, participant: s.participant, capstone: s.capstone });
  const status = !row ? 'off' : availability({ profile: row, participant: s.participant, capstone: s.capstone });
  return {
    eligible: state === 'on' || state === 'hidden',
    status,
    slug: row?.slug || null,
    enabled: !!row?.enabled,
    fields: row ? cleanFields(row.fields) : { ...DEFAULT_FIELDS },
    hidden: row?.hidden_at ? { reason: row.hidden_reason || null, contact: CONTACT_EMAIL } : null,
    preview: publicView({ profile: { slug: row?.slug || '', fields: row ? row.fields : DEFAULT_FIELDS }, ...s }),
  };
}

export async function state(p: any) {
  const { row, ready } = await mineRow(p);
  const s = await sources(p.id);
  return { success: true, ready, ...view(row, s) };
}

export async function set(p: any, b: Body) {
  const { row, ready } = await mineRow(p);
  if (!ready) throw new Fail('صفحة القائد غير متاحة بعد، حاول لاحقًا', 503, 'not_ready');
  const s = await sources(p.id);
  const fields = 'fields' in b ? cleanFields(b.fields) : row ? cleanFields(row.fields) : { ...DEFAULT_FIELDS };
  const was = !!row?.enabled;
  const wantOn = 'enabled' in b ? b.enabled === true : was;
  if (wantOn && !was) {
    if (s.capstone?.status !== 'approved') throw new Fail(PUBLIC_PROFILE_AR.locked, 403, 'capstone_pending');
    if (row?.hidden_at) throw new Fail(`${PUBLIC_PROFILE_AR.hidden} ${CONTACT_EMAIL}`, 403, 'hidden');
  }
  const now = new Date().toISOString();
  const patch: Body = { fields, enabled: wantOn, updated_at: now };
  if (wantOn !== was) { patch[wantOn ? 'enabled_at' : 'disabled_at'] = now; if (wantOn) patch.reviewed_at = null; }
  // الحالة أولًا فيسري الإيقاف فورًا، ثم سطر السجل؛ تعذّر السجل عند النشر يُرجع الصفحة مغلقة
  if (row) must(await db.from('public_profiles').update(patch).eq('participant_id', p.id), 'تعذّر حفظ صفحتك الآن');
  else must(await db.from('public_profiles').insert({ participant_id: p.id, slug: newSlug(), ...patch }), 'تعذّر حفظ صفحتك الآن');
  if (wantOn !== was) {
    try { await logConsent('participant', p.id, wantOn ? 'public_on' : 'public_off'); }
    catch (e) {
      if (wantOn) await db.from('public_profiles').update({ enabled: false }).eq('participant_id', p.id);
      throw e;
    }
    await audit('participant', p.id, wantOn ? 'participant.public.on' : 'participant.public.off', 'public_profiles', p.id);
  }
  return state(p);
}

// ── للإدارة ──
export async function adminList(_a: Admin, b: Body) {
  let q = db.from('public_profiles').select(`${COLS}, participants!inner(full_name, email, bio, is_demo)`).or('enabled.eq.true,hidden_at.not.is.null')
    .order('reviewed_at', { ascending: true, nullsFirst: true }).order('enabled_at', { ascending: false }).limit(500);
  q = listed(q, 'participants');
  if (b.pending) q = q.is('reviewed_at', null);
  const { data, error } = await q;
  if (error) { if (missingTable(error)) return { success: true, profiles: [], ready: false }; throw new Fail('تعذّر قراءة صفحات القادة', 500, 'db_error'); }
  return {
    success: true, ready: true,
    profiles: ((data || []) as any[]).map((r) => ({
      participant_id: r.participant_id, slug: r.slug, name: r.participants?.full_name || null, email: r.participants?.email || null,
      bio: (r.fields as any)?.bio ? r.participants?.bio || null : null, enabled_at: r.enabled_at, reviewed_at: r.reviewed_at,
      hidden_at: r.hidden_at, hidden_reason: r.hidden_reason,
    })),
  };
}

// do: review (روجعت النبذة) · hide (إيقاف بسبب) · unhide (إلغاء الإيقاف؛ تعود الصفحة إن كان القائد ما زال ينشرها)
export async function adminAct(a: Admin, b: Body) {
  const id = String(b.participant_id || '');
  const act = String(b.do || '');
  const now = new Date().toISOString();
  let patch: Body;
  if (act === 'review') patch = { reviewed_at: now, reviewed_by: a.email };
  else if (act === 'hide') {
    const reason = String(b.reason || '').trim().slice(0, 500);
    if (!reason) throw new Fail('اكتب سبب الإيقاف');
    patch = { hidden_at: now, hidden_by: a.email, hidden_reason: reason, reviewed_at: now, reviewed_by: a.email };
  } else if (act === 'unhide') patch = { hidden_at: null, hidden_by: null, hidden_reason: null };
  else throw new Fail('إجراء غير معروف');
  const data = must(await db.from('public_profiles').update({ ...patch, updated_at: now }).eq('participant_id', id).select('participant_id'), 'تعذّر الحفظ');
  if (!(data as any[] | null)?.length) throw new Fail('لا صفحة لهذا المشارك', 404, 'not_found');
  await audit('admin', a.email, `public_profile.${act}`, 'public_profiles', id, null, act === 'hide' ? { reason: patch.hidden_reason } : null);
  return { success: true };
}
