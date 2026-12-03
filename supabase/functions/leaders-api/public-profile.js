// ════════════════════════════════════════════════════════════════
// «صفحة القائد» العامة: القواعد البحتة (تصور صفحة القائد، م1 إلى م3، اعتمده المالك 2026-11-29)
// ════════════════════════════════════════════════════════════════
// publicView هي القائمة البيضاء الوحيدة لما يخرج للزائر: تبني الرد من الصفر بحقول مسماة، ولا تنسخ صفًا ولا لقطة.
// ما لم يختره القائد لا يخرج، وما ليس في القائمة لا يخرج ولو اختير (public_profile_test.ts يثبت ذلك ببيانات حساسة).
import { DIMENSIONS, PUBLIC_PROFILE_AR } from './labels.js';

export const PUBLIC_FIELDS = Object.freeze(Object.keys(PUBLIC_PROFILE_AR.fields));
// الافتراضي عند أول فتح: الهوية والمبادرة والأثر والشهادة، والنبذة وLinkedIn والجهة بقرار صريح
export const DEFAULT_FIELDS = Object.freeze({ initiative: true, impact: true, competencies: true, certificate: true });

export const SLUG_RE = /^[a-z0-9]{16}$/;
const ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';
// معرّف عشوائي لا يُشتق من الاسم ولا البريد: 16 حرفًا (نحو 82 بتًا)
export function newSlug(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = rand(16);
  let s = '';
  for (let i = 0; i < 16; i++) s += ALPHA[bytes[i] % 36];
  return s;
}

// الحقول المختارة من جسم الطلب: مفاتيح القائمة وحدها، قيمها منطقية
export function cleanFields(f) {
  const out = {};
  for (const k of PUBLIC_FIELDS) if (f && f[k] === true) out[k] = true;
  return out;
}

const text = (v, max) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, max) : null;
};
const linkedin = (v) => (typeof v === 'string' && /^https:\/\/([a-z]+\.)?linkedin\.com\/[^\s<>"']*$/i.test(v.trim()) ? v.trim() : null);
const day = (d) => (d ? String(d).slice(0, 10) : null);

// هل تُعرض الصفحة؟ كل شرط يُفحص في كل طلب، ولا يُخزَّن الناتج
export function availability({ profile, participant, capstone }) {
  if (!profile || !participant) return 'missing';
  if (participant.is_demo) return 'missing';
  if (participant.status === 'suspended') return 'missing';
  if (participant.erase_pending) return 'missing';
  if (profile.hidden_at) return 'hidden';
  if (!profile.enabled) return 'off';
  if (capstone?.status !== 'approved') return 'locked';
  return 'on';
}

// ما يراه الزائر. المدخلات كاملة كما قُرئت، والمخرج بالقائمة البيضاء وحدها
export function publicView({ profile, participant, certificate, capstone, updates, orgName }) {
  const f = cleanFields(profile?.fields);
  const snap = certificate?.status === 'valid' ? certificate.snapshot || {} : null;
  const meta = { ...(capstone?.snapshot?.meta || {}), ...(capstone?.snapshot?.issued?.meta || {}) };
  const out = {
    slug: profile.slug,
    // الاسم كما طُبع على الشهادة السارية، وإلا اسم الملف
    name_ar: text(snap?.name_ar, 120) || text(participant.full_name, 120),
    name_en: text(snap?.name_en, 120) || text(participant.name_en, 120),
    program_ar: snap ? text(snap.program_ar, 200) : null,
    track_ar: snap ? text(snap.track_ar, 120) : null,
    indexable: false,
  };
  if (f.bio) out.bio = text(participant.bio, 2000);
  if (f.linkedin) out.linkedin_url = linkedin(participant.linkedin_url);
  if (f.initiative) out.initiative = text(meta.initiative, 200);
  if (f.initiative_summary) out.initiative_summary = text(capstone?.summary_ar, 2000);
  if (f.impact) {
    // المؤكد وحده، بتاريخ التأكيد ونقطته، بلا أرقام ولا ملاحظة ولا اسم المؤكد ولا بريده
    out.impact = (updates || []).filter((u) => u?.verify_status === 'confirmed' && u.verify_at)
      .sort((a, b) => String(b.verify_at).localeCompare(String(a.verify_at)))
      .slice(0, 6).map((u) => ({ checkpoint: u.checkpoint === 'd90' || u.checkpoint === 'd180' ? u.checkpoint : null, confirmed_at: day(u.verify_at) }));
  }
  if (f.competencies) out.competencies = DIMENSIONS.map((d) => d.title);
  if (f.certificate && snap?.serial) out.certificate_serial = String(snap.serial);
  // الجهة باسمها لكل من اختارها في صفحته المنشورة (قرار المالك 2026-12-03، لا موافقة مشاركة منفصلة)، و«جهة راعية» إن لم توجد
  if (f.org) out.org = text(orgName, 200) || PUBLIC_PROFILE_AR.sponsor;
  return out;
}
