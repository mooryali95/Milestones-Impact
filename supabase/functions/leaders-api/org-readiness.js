// ════════════════════════════════════════════════════════════════
// جاهزية الجهة: هل الجهة جاهزة لتستقبل مشاركيها وتتابعهم؟ (منطق خالص بلا واجهة ولا قاعدة)
// ════════════════════════════════════════════════════════════════
// المصدر الواحد لقواعد جاهزية الجهة: يقرؤه رأس ملف الجهة وسطرها في شارة الصحة (admin-app/src/org-hub.js يعيد تصديره)،
// وتنبيهات «مكتب اليوم» في الخادم (today.js). لا يخزّن شيئًا ولا يكرر قاعدة: الحالة والرابط والعقد والشعار من صف الجهة
// نفسه، والمنسق من orgAccessState (قائمة الجهات)، والدفعة وجاهزيتها من orgCohortSetups (pickCohort وcohortSetup
// نفسيهما)، والاعتماد من قمع الجهة. المستوى الثاني من ثلاثة: المنظومة ← الجهة ← الدفعة.

import { countAr, ROLE_AR } from './labels.js';
import { itemMissing } from './cohort-setup.js';

const today = () => new Date().toISOString().slice(0, 10);
const itemsAr = (n) => countAr(n, 'بند واحد', 'بندان', 'بنود', 'بندًا');

// اكتمال المقاعد: المستهلك (seats_used من seatsUsed في entitlements.ts، وبلاه عدد الأعضاء) بلغ مقاعد العقد.
// قاعدة واحدة لبند «العقد والمقاعد» وتنبيه «المقاعد ممتلئة»
export const seatsFull = (o, used) => !!(o?.seats && used >= o.seats);

/** @param {{ org: any, access?: any, journey?: any, members?: number, seatsUsed?: number|null, pending?: number, now?: string }} d
 *  seatsUsed: المقاعد المستهلكة من العقد (admin.orgs ← seatsUsed: إعفاء حي من الجهة)، وبلاها عدد الأعضاء */
export function orgReadiness({ org: o, access = null, journey = null, members = 0, seatsUsed = null, pending = 0, now = today() }) {
  if (!o || o.id === 'none') return { items: [], missing: 0, unchecked: 0 };
  const active = !o.status || o.status === 'active';
  const cohort = journey?.cohort || null;
  const left = journey?.setup_missing || 0;
  const gaps = (journey?.setup || []).filter(itemMissing).map((x) => x.title);   // أسماء ما بقي كما في ملف الدفعة
  // بند في الدفعة تعذّرت قراءته، ولا نقص غيره: لا يُقال إنها مكتملة ولا إنها ناقصة
  const unread = !left && (journey?.setup || []).some((x) => x.unchecked);
  // المقعد يُستهلك بإعفاء الرعاية لا بالتسجيل: المنسحب قبل أول باب يُرد مقعده، والمسجّل قبل الرعاية لا يستهلك
  const used = seatsUsed ?? members;
  const full = seatsFull(o, used);
  const expired = o.contract_ends && o.contract_ends < now;

  const items = [
    {
      key: 'status', title: 'حالة الجهة', ok: active, action: active ? null : 'edit',
      detail: active ? 'فعّالة: رابطها يعمل ولوحة مسؤولها مفتوحة' : 'غير فعّالة: رابط تسجيلها متوقف حتى تُفعَّل',
    },
    {
      key: 'link', title: 'رابط التسجيل', ok: !!o.invite_code && active, action: o.invite_code && active ? null : 'edit',
      detail: !o.invite_code ? 'بلا رمز دعوة: لا رابط يُشارَك' : active ? 'من يسجّل به يُربط بالجهة ويدخل دفعتها تلقائيًا' : 'متوقف ما دامت الجهة غير فعّالة: من يفتحه لا يُربط بها',
    },
    !journey ? null : !cohort
      ? { key: 'cohort', title: 'الدفعة', ok: false, action: 'new-cohort', detail: 'لا دفعة مفتوحة أو جارية: مشاركوها يدخلون الدفعة المفتوحة العامة، بلا جدول ولا مستشار خاص بهم' }
      : { key: 'cohort', title: 'الدفعة', ok: !left && !unread, ...(unread ? { unchecked: true } : {}), action: 'cohort', other: cohort.id,
          // برنامج الجهة للقراءة (P4): يُشتق من دفعتها (orgProgram في الخادم)، ويُحرَّر من ملف الدفعة وحده
          detail: `${left ? `«${cohort.name}»: بقي فيها ${itemsAr(left)}${gaps.length ? ` (${gaps.join('، ')})` : ''}` : unread ? `«${cohort.name}»: تعذّرت قراءة مواعيدها الآن، فلم تُفحص جلساتها` : `«${cohort.name}» مكتملة الإعداد`}${journey.program?.name ? ` · برنامج الجهة «${journey.program.name}»` : ''}` },
    !access ? null : access.state === 'active'
      ? { key: 'coordinator', title: ROLE_AR.org, ok: true, action: null, detail: `${access.n === 1 ? 'مسؤول واحد يتابع' : `${access.n} يتابعون`} لوحة الجهة` }
      : { key: 'coordinator', title: ROLE_AR.org, ok: false, action: 'coordinator',
          detail: access.state === 'invited' ? `دُعي (${access.email || ''}) ولم يدخل بعد` : access.state === 'lapsed' ? 'انتهت صلاحية مسؤولي الجهة: لا أحد يتابع لوحة الجهة' : 'لا مسؤول للجهة: لا أحد من الجهة يتابع تقدم مشاركيها' },
    {
      key: 'contract', title: 'العقد والمقاعد', action: 'edit',
      ok: !!(o.seats && o.contract_ends) && !expired && !full,
      detail: expired ? `انتهى العقد في ${o.contract_ends}` : full ? `اكتملت المقاعد (${used} من ${o.seats}): التسجيلات التالية تنتظر قرار الرعاية`
        : !o.seats || !o.contract_ends ? `ينقصه ${[!o.seats && 'عدد المقاعد', !o.contract_ends && 'تاريخ نهاية العقد'].filter(Boolean).join(' و')}`
          : `${used} من ${o.seats} مقعدًا مستهلكًا، والعقد حتى ${o.contract_ends}`,
    },
    {
      key: 'brand', title: 'هوية الشهادة', action: 'edit',
      ok: o.cert_cobrand === false || !!o.logo,
      detail: o.cert_cobrand === false ? 'الشهادة بهوية البرنامج وحده (باختيارك)' : o.logo ? 'شعار الجهة يظهر على شهادات مشاركيها' : 'بلا شعار: تصدر الشهادة بلا شعار الجهة',
    },
    {
      key: 'approval', title: 'اعتماد المسارات', ok: pending === 0, action: pending ? 'approve' : null,
      detail: pending ? `${pending} بانتظار اعتمادك: لا يرون رحلتهم قبله` : 'لا أحد ينتظر الاعتماد',
    },
  ].filter(Boolean);
  return { items, missing: items.filter(itemMissing).length, unchecked: items.filter((x) => x.unchecked).length };
}

export const readinessSummary = (r) => (r.missing ? `بقي ${itemsAr(r.missing)} من ${r.items.length}` : r.unchecked ? 'لم تُفحص جلسات الدفعة' : 'جاهزة');

// جاهزية جهة من صفها في admin.orgs (الوصول، وحال دفعتها، والأعضاء، والمستهلك من المقاعد، ومن ينتظر الاعتماد):
// القراءة الواحدة لسطر الجهة في شارة الصحة وتنبيهات المكتب، فلا تختلفان في حكم جهة
export const orgReadinessOf = (o, now) => orgReadiness({ org: o, access: o.access || null, journey: o.cohort_setup || null, members: o.stats?.total || 0, seatsUsed: o.seats_used ?? null, pending: o.stats?.pending_approval || 0, ...(now ? { now } : {}) });
