// الإجراءات الجماعية على المبادرات (تصور صفحة المبادرات، المرحلة 5، قرار المالك 4): منطق خالص بلا قاعدة، مصدر واحد للخادم
// (capstone-bulk.ts) ولوحة الإدارة (BulkBar.jsx) وبوابة الخبير (XpBulk.jsx).
// ثلاثة أفعال لا غير: التذكير، وإسناد مراجع (للإدارة وحدها)، واعتماد المقبولة. القبول والإعادة قرار فردي بمعيار وملاحظة، فلا جماعي لهما أبدًا.

export const BULK_ACTIONS = Object.freeze(['remind', 'assign_reviewer', 'approve']);
export const BULK_XP_ACTIONS = Object.freeze(['remind', 'approve']);
// حد ما يُنفَّذ في الطلب الواحد، والواجهة تكرر بـbatch_id وnext_offset حتى ينتهي (حد زمن الدالة)
export const BULK_MAX = 50;
// حد المعرّفات في الطلب، وحد الأسماء في رد المعاينة
export const BULK_IDS_MAX = 5000;
export const BULK_NAMES_MAX = 50;

export const BULK_ACTION_AR = Object.freeze({ remind: 'ذكّر', assign_reviewer: 'أسند مراجعًا', approve: 'اعتمد المحددة' });
// خيار إعادة المبادرة إلى مراجعها الافتراضي في منتقي المراجع (expert_id: null)
export const REVIEWER_DEFAULT_AR = 'أعد إلى المراجع الافتراضي';
export const BULK_DONE_AR = Object.freeze({ remind: 'ذُكّر', assign_reviewer: 'أُسند', approve: 'اعتُمد' });
// أسباب الاستثناء في المعاينة
export const BULK_SKIP_AR = Object.freeze({
  not_accepted: 'ليست مقبولة بانتظار الاعتماد',
  held: 'محجوزة: مهلة إعادة التقديم أو التظلم مفتوحة',
  sponsor: 'تنتظر تأييد الراعي',
  in_review: 'ليست بانتظار القائد',
  forbidden: 'ليست من مشاركيك',
  missing: 'غير موجودة',
  not_started: 'لم تبدأ: الإسناد يحتاج وثيقة مبادرة',
});
export const BULK_REFUSED_AR = 'الإجراء الجماعي للتذكير والإسناد والاعتماد وحدها؛ القبول والإعادة قرار فردي';

/** «سيُعتمد {n}، ويُستثنى {m}: …» من رد المعاينة */
export function bulkConfirmAr(action, dry) {
  const verb = action === 'assign_reviewer' && dry && dry.expert === null ? 'ستُعاد إلى المراجع الافتراضي' : action === 'assign_reviewer' && dry?.expert?.name ? `سيُسند ${dry.expert.name} مراجعًا لـ` : { remind: 'سيُذكَّر', assign_reviewer: 'سيُسند مراجع لـ', approve: 'سيُعتمد' }[action] || 'سيُنفَّذ على';
  const n = dry?.eligible ?? 0;
  const m = (dry?.skipped || []).length;
  return `${verb} ${n}${m ? `، ويُستثنى ${m}` : ''}`;
}

/** التنفيذ بدفعات: يكرر الطلب حتى ينتهي، ويجمع ما تم وما تعذّر. call(body) → رد الخادم. onProgress({done, total}) */
export async function runBulk(call, body, onProgress = () => {}) {
  let offset = 0, batch = body.batch_id || null, done = 0, total = null;
  const failed = [];
  for (let guard = 0; guard < 1000; guard += 1) {
    const r = await call({ ...body, dry: false, offset, ...(batch ? { batch_id: batch } : {}) });
    if (!r?.success) return { success: false, message: r?.message || 'تعذّر التنفيذ', done, failed, batch_id: batch };
    batch = r.batch_id;
    done += r.done || 0;
    failed.push(...(r.failed || []));
    if (total == null) total = r.total ?? null;
    onProgress({ done, failed: failed.length, total });
    if (r.next_offset == null) break;
    offset = r.next_offset;
  }
  return { success: true, done, failed, batch_id: batch, total };
}
