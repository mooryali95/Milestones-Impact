// التحديث الجزئي لصفحة المبادرة بعد إجراء (تصور صفحة المبادرة، المرحلة د): يُدمج الجزء المتأثر وحده في نسخة المبادرة
// المحفوظة (capDetailCache) بدل إعادة جلب الصفحة كلها. دوال نقية: أي شك (رد ناقص، فصل غير موجود) يُرجع null،
// فيعود المستدعي إلى إعادة الجلب الكاملة كما كانت.

/** شريحة الفصل من الخادم (slice في admin.review-submission وadmin.chapter-note-state): الفصل بصيغة adminGet نفسها،
 * وحالة القرار والفحوص والجاهزية لأن القراءة أو الملاحظة قد تغيّرها (بدء المراجعة) */
export function mergeSlice(d, slice) {
  if (!d?.success || !slice?.section?.sub_id || !Array.isArray(d.sections)) return null;
  if (slice.participant_id && d.participant_id && String(slice.participant_id) !== String(d.participant_id)) return null;
  const i = d.sections.findIndex((x) => x?.sub_id && String(x.sub_id) === String(slice.section.sub_id));
  if (i < 0) return null;
  const sections = d.sections.slice();
  sections[i] = slice.section;
  return {
    ...d, sections,
    ...('decision_state' in slice ? { decision_state: slice.decision_state } : {}),
    ...(Array.isArray(slice.checks) ? { checks: slice.checks } : {}),
    ...(typeof slice.readiness === 'number' ? { readiness: slice.readiness } : {}),
  };
}

/** تعديل متفائل لحقول فصل واحد بمعرّف تسليمه (مثل وقت القراءة)، يُصحَّح بعدها بشريحة الخادم */
export function patchSection(d, subId, fields) {
  if (!d?.success || !subId || !Array.isArray(d.sections)) return null;
  const i = d.sections.findIndex((x) => x?.sub_id && String(x.sub_id) === String(subId));
  if (i < 0) return null;
  const sections = d.sections.slice();
  sections[i] = { ...sections[i], ...fields };
  return { ...d, sections };
}

/** قرار رمز التحقق (admin.capstone-options): الرد يحمل qr_state بصيغة adminGet نفسها، وdoc_options للوثيقة */
export function mergeQr(d, r) {
  if (!d?.success || !r?.success || !r.qr_state || typeof r.qr_state !== 'object') return null;
  return { ...d, qr_state: r.qr_state, capstone: { ...(d.capstone || {}), ...(r.doc_options ? { doc_options: r.doc_options } : {}) } };
}

/** صف المبادرة في ردود القائمة المحفوظة: يُدمج فيه ما عُرف تغيّره، والباقي يُحدَّث من الخادم عند العودة */
export function patchListRow(list, id, fields) {
  if (!list?.success || !id || !fields) return list;
  const key = ['rows', 'capstones', 'items'].find((k) => Array.isArray(list[k]));
  if (!key) return list;
  let hit = false;
  const rows = list[key].map((x) => (String(x?.participant_id ?? x?.id) === String(id) ? ((hit = true), { ...x, ...fields }) : x));
  return hit ? { ...list, [key]: rows } : list;
}

/**
 * إجراء بتحديث متفائل واسترجاع: apply(next) يعرض ويحفظ، وundo يعيد السابق عند الفشل.
 * @param {{ get: () => any, apply: (d: any) => void, optimistic?: (d: any) => any, request: () => Promise<any>, reconcile: (d: any, r: any) => any, fallback: () => any }} o
 * @returns {Promise<{ ok: boolean, partial: boolean, r: any }>}
 */
export async function partialAction({ get, apply, optimistic, request, reconcile, fallback }) {
  const prev = get();
  const opt = optimistic ? optimistic(prev) : null;
  if (opt) apply(opt);
  let r;
  try { r = await request(); } catch (e) { if (opt) apply(prev); throw e; }
  if (!r?.success) { if (opt) apply(prev); return { ok: false, partial: false, r }; }
  const next = reconcile(get(), r);
  if (next) { apply(next); return { ok: true, partial: true, r }; }
  await fallback();
  return { ok: true, partial: false, r };
}
