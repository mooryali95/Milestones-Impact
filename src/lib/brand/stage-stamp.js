// ════════════════════════════════════════════════════════════════
// ختم الحالة واسم الملف من المصدر الواحد (capstoneStage، تصور بطاقة «مبادرتي» 2026-12-02 المرحلة 3)
// ════════════════════════════════════════════════════════════════
// الملف المحمَّل يدل على حالته: الختم والعلامة المائية ولاحقة اسم الملف من stage، فلا تنزل نسخة مقدَّمة مختومة «مسودة».
// المعتمدة بلا ختم. clean: نسخة نظيفة بلا ختم ولا علامة ولا رمز تحقق (للإدارة، ولمسؤول الجهة بإذن «تحميل بلا وسم»)،
// فلا تُتخذ شهادة. القالب نفسه (renderInitiative/finalDocument) يبني الملف، وهذه تضبط غلافه وحده.

import { docStatusLineAr } from '../../../supabase/functions/leaders-api/labels.js';

export const CLEAN_FILE_AR = 'نسخة-نظيفة';

/** @param {{ meta?: any, body?: string }} out ناتج renderInitiative أو finalDocument @param {{ key?: string, stamp?: string|null, file?: string }|null|undefined} stage @param {{ clean?: boolean }} [o] */
export function stampByStage(out, stage, { clean = false } = {}) {
  if (!out?.meta) return out;
  const meta = { ...out.meta };
  const base = String(meta.pdfName || meta.title || 'وثيقة-المبادرة');
  if (clean) {
    // النظيفة لا تحمل الختم الذهبي ولو كانت معتمدة، وتذييلها «نسخة عمل داخلية · رقمها» (قرار المالك 2026-12-09)
    Object.assign(meta, { stamp: null, stampSub: null, coverStamp: false, live: false, seal: false, watermark: null, watermarkText: null, statusLine: docStatusLineAr('clean', meta.id), coverMark: undefined, pdfName: `${base}-${CLEAN_FILE_AR}` });
    return { ...out, meta };
  }
  // غير المعتمدة لا تحمل الختم الذهبي في أي مسار
  if (stage?.key && stage.key !== 'approved') meta.seal = false;
  if (!stage?.key) return out;
  if (stage.key !== 'approved' && stage.stamp) {
    meta.stamp = stage.stamp;
    // العلامة المائية للحية بنص الحالة نفسه (doc.js watermarkOf يقرأ watermarkText)
    if (meta.live) meta.watermarkText = stage.stamp;
  }
  if (stage.file && !base.endsWith(`-${stage.file}`)) meta.pdfName = `${base}-${stage.file}`;
  return { ...out, meta };
}
