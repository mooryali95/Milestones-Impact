// ════════════════════════════════════════════════════════════════
// التصدير الموحد (قرار المالك 2026-11-30): المنطق الصرف المشترك بين الخادم واللوحة
// ════════════════════════════════════════════════════════════════
// نافذة واحدة لكل تصدير: النطاق (مبادرة، دفعة، جهة بكل دفعاتها)، والمحتوى (البطاقة، الوثيقة، الوثيقة مع ملاحق مختارة)،
// والصيغة (معتمدة برمز التحقق، للاطلاع بالعلامة، نسخة المالك النظيفة، النسخة بلا علامات، Word قابل للتحرير، Excel). الخادم يحسم الصلاحية من
// هنا نفسها، فلا قاعدة ثانية في الواجهة. لا بيانات جديدة: كل صيغة من نموذج الوثيقة نفسه (finalDocument).
import { DOC_EXPORT_STATUS_AR } from './labels.js';
import { PRIOR_ORG_AR } from './prior-org.js';

export const EXPORT_SCOPES = Object.freeze(['initiative', 'cohort', 'organization']);
export const EXPORT_CONTENTS = Object.freeze(['card', 'document', 'annexes']);
export const EXPORT_FORMATS = Object.freeze(['approved', 'preview', 'owner', 'bare', 'word', 'excel']);
// الصيغ النظيفة القابلة للتعديل أو الخالية من الختم: للمدير ذي الكتابة والمالك وحدهما
export const PRIVILEGED_FORMATS = Object.freeze(['owner', 'bare', 'word']);
// الصيغ النظيفة بلا ختم ولا علامة: سطر التدقيق يسجل نسختها clean
export const CLEAN_FORMATS = Object.freeze(['owner', 'bare']);
// فصول الوثيقة التي يجوز إخفاؤها (مفاتيح institutionalReport الإنجليزية نفسها). نظرة عامة والبطاقة والاعتماد هوية الوثيقة فلا تُخفى،
// والترتيب جزء من المنهج فلا يُعاد
export const DOC_OMITTABLE = Object.freeze(['Why', 'Value', 'Plan', 'Commercial', 'Governance & risks', 'Impact', 'Glossary', 'First 90 days']);
export const DOC_CHAPTER_AR = Object.freeze({
  Why: 'لماذا هذه المبادرة', Value: 'القيمة والقياس', Plan: 'الخطة والموارد', Commercial: 'الشراء والتعاقد',
  'Governance & risks': 'الحوكمة والمخاطر', Impact: 'الأثر والاستدامة', Glossary: 'مصطلحات الوثيقة', 'First 90 days': 'خطة أول 90 يومًا',
});

export const EXPORT_ANNEXES = Object.freeze(['decision', 'annex', 'appendix']);

export const SCOPE_AR = Object.freeze({ initiative: 'مبادرة واحدة', cohort: 'الدفعة', organization: 'الجهة بكل دفعاتها' });
export const CONTENT_AR = Object.freeze({ card: 'بطاقة المبادرة وحدها', document: 'الوثيقة كاملة', annexes: 'الوثيقة مع ملاحق مختارة' });
export const ANNEX_PICK_AR = Object.freeze({ decision: 'صفحة القرار', annex: 'ملحق المراجع', appendix: 'ملحق ما ينقص' });
export const FORMAT_AR = Object.freeze({
  approved: 'PDF معتمد برمز التحقق', preview: 'PDF للاطلاع', owner: 'نسخة المالك', bare: 'نسخة بلا علامات', word: 'Word قابل للتحرير', excel: 'Excel',
});
export const FORMAT_HINT_AR = Object.freeze({
  approved: 'للمعتمدة وحدها، وغير المعتمدة تُستثنى بالاسم.',
  preview: 'كل الحالات، بعلامة «للاطلاع» في كل صفحة وبلا رمز تحقق.',
  owner: 'نظيفة بلا ختم ولا علامة، وفي تذييلها «نسخة عمل داخلية» ورقمها. للمدير والمالك وحدهما، ويُسجَّل كل تنزيل.',
  bare: 'المحتوى وحده: بلا تذييل ولا ختم ولا علامة ولا رقم مرجعي. للمدير والمالك وحدهما، ويُسجَّل كل تنزيل.',
  word: 'ملف docx قابل للتحرير من الوثيقة نفسها. للمدير والمالك وحدهما، ويُسجَّل كل تنزيل.',
  excel: 'جدول الملخص كما هو اليوم.',
});
// جزء الصيغة في اسم الملف
const FORMAT_FILE_AR = Object.freeze({ approved: DOC_EXPORT_STATUS_AR.approved, preview: DOC_EXPORT_STATUS_AR.preview, owner: 'نسخة المالك', bare: 'بلا علامات', word: 'قابل للتحرير', excel: 'ملخص' });
const EXT = Object.freeze({ approved: 'pdf', preview: 'pdf', owner: 'pdf', bare: 'pdf', word: 'docx', excel: 'xlsx' });

export const exportScope = (v) => (EXPORT_SCOPES.includes(v) ? v : 'initiative');
export const exportContent = (v) => (EXPORT_CONTENTS.includes(v) ? v : 'document');
export const exportFormat = (v) => (EXPORT_FORMATS.includes(v) ? v : 'approved');

/** هل الفاعل مدير ذو كتابة أو مالك؟ who: { kind: 'admin'|'coordinator', role, owner } */
export const isPrivileged = (who) => who?.kind === 'admin' && (who.role === 'admin' || who.role === 'super_admin' || who.owner === true);

/** الصيغ المتاحة للفاعل بالترتيب: المنسق والمدير القارئ بلا نسخة المالك ولا النسخة بلا علامات ولا Word */
export function allowedFormats(who) {
  return EXPORT_FORMATS.filter((f) => !PRIVILEGED_FORMATS.includes(f) || isPrivileged(who));
}
export const canUseFormat = (who, format) => allowedFormats(who).includes(format);

/**
 * النطاق بعد الحصر: منسق الجهة جهته وحدها دائمًا، فطلب جهة أخرى يُرفض، والدفعة تُحصر في جهته.
 * يعيد { scope, id, orgId } أو { error } برمزه (forbidden | missing)
 */
export function resolveScope(who, b = {}) {
  const scope = exportScope(b.scope);
  const id = String((scope === 'initiative' ? b.participant_id : scope === 'cohort' ? b.cohort_id : b.organization_id) || '').trim();
  const coord = who?.kind === 'coordinator';
  if (coord && !who.orgId) return { error: 'forbidden' };
  if (scope === 'organization') {
    const org = coord ? String(who.orgId) : id;
    if (coord && id && id !== org) return { error: 'forbidden' };
    return org ? { scope, id: org, orgId: org } : { error: 'missing' };
  }
  if (!id) return { error: 'missing' };
  return { scope, id, orgId: coord ? String(who.orgId) : null };
}

/** خيارات الوثيقة لكل صيغة ومحتوى. المنسق بلا ملاحق (نسخة الإرسال وحدها)، ورمز التحقق للصيغة المعتمدة وحدها */
export function docOptionsFor({ content = 'document', annexes = [], format = 'approved', who = null } = {}) {
  const c = exportContent(content);
  const pick = c === 'annexes' && who?.kind !== 'coordinator' ? new Set(annexes.filter((k) => EXPORT_ANNEXES.includes(k))) : new Set();
  return { decision: pick.has('decision'), annex: pick.has('annex'), appendix: pick.has('appendix'), qr: exportFormat(format) === 'approved' };
}

/** هل تدخل الوثيقة في الصيغة؟ المعتمدة برمز التحقق للمعتمدة وحدها، وما سواها لكل من له وثيقة */
export const eligibleFor = (format, status) => exportFormat(format) !== 'approved' || status === 'approved';

/** فرز الصفوف بالصيغة: ما يدخل وما يُستثنى بسببه */
export function splitEligible(rows = [], format = 'approved') {
  const ok = [], skipped = [];
  for (const r of rows) (eligibleFor(format, r.doc_status === 'preview' ? 'preview' : 'approved') ? ok : skipped).push(r);
  return { ok, skipped: skipped.map((r) => ({ participant_id: r.participant_id, full_name: r.full_name, reason: 'not_approved' })) };
}

// أسباب الاستثناء من التصدير بترتيب العرض: لم يبدأ البطاقة، أو له بطاقة بلا وثيقة والمحتوى وثيقة، أو غير معتمدة والصيغة معتمدة،
// أو حساب اختبار (القائمة تعرضه والتصدير لا يدخله). reason فارغ لمن لا يرى غير المعتمدة (المنسق بلا إذن المبادرات)
export const SKIP_REASONS = Object.freeze(['no_card', 'no_doc', 'not_approved', 'prior_org', 'test']);
export const SKIP_REASON_AR = Object.freeze({ no_card: 'بلا بطاقة بعد', no_doc: 'بطاقة بلا وثيقة بعد', not_approved: 'غير معتمدة', prior_org: PRIOR_ORG_AR.skip, test: 'حساب اختبار', other: 'لا تُصدَّر لسبب آخر' });
/** المستثنون مجمّعين بالسبب بترتيب SKIP_REASONS: [[reason, count]] */
export function skipGroups(skipped = []) {
  const n = new Map();
  for (const x of skipped) { const k = SKIP_REASONS.includes(x?.reason) ? x.reason : 'other'; n.set(k, (n.get(k) || 0) + 1); }
  return [...SKIP_REASONS, 'other'].filter((k) => n.has(k)).map((k) => [k, n.get(k)]);
}
/** سطر العد في نافذة التصدير: «يدخل X من N في ملف ZIP واحد بملف بيان، ويُستثنى Y: 15 بلا بطاقة بعد، و1 حساب اختبار.»
 *  merged: الحسابات المدموجة في غيرها (merged_into)، عدد بلا أسماء خارج N، ويُذكر إن كان أكثر من صفر وحده */
export function exportCountAr(ok = 0, skipped = [], merged = 0) {
  const head = `يدخل ${ok} من ${ok + skipped.length}${ok > 1 ? ' في ملف ZIP واحد بملف بيان' : ''}`;
  const m = merged > 0 ? `، واستُبعد ${merged} حسابًا مدموجًا` : '';
  if (!skipped.length) return `${head}${m}.`;
  return `${head}، ويُستثنى ${skipped.length}: ${skipGroups(skipped).map(([k, c]) => `${c} ${SKIP_REASON_AR[k]}`).join('، و')}${m}.`;
}

export const fileSafe = (v, max = 80) => String(v ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/[\s_]+/g, ' ').trim().slice(0, max);
export const extOf = (format) => EXT[exportFormat(format)];

/** اسم ملف المبادرة: الإطار (الدفعة أو الجهة)_رقم الوثيقة_الاسم_الصيغة[_بطاقة].الامتداد، والشرطة السفلية فاصل لا يرد في الأجزاء */
export function exportFileName({ frame = '', ref = '', name = '', format = 'approved', content = 'document' } = {}) {
  const f = exportFormat(format);
  const parts = [fileSafe(frame, 60), fileSafe(ref, 40), fileSafe(name) || 'مبادرة', FORMAT_FILE_AR[f], exportContent(content) === 'card' ? 'بطاقة' : ''].filter(Boolean);
  return `${parts.join('_')}.${EXT[f]}`;
}

// اسم التنزيل نفسه لاتيني كاسم الكتاب المدمج القائم (Milestone-Impact_...)، لأن المتصفح قد يستبدل الاسم العربي في سمة download
// بكلمة عامة، والأسماء العربية المنتظمة داخل الملف المجمع وملف البيان
const FORMAT_FILE_EN = Object.freeze({ approved: 'Approved', preview: 'Preview', owner: 'Owner-Copy', bare: 'Bare', word: 'Editable', excel: 'Summary' });
const latin = (v, max = 40) => String(v ?? '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, max);
/** اسم الملف المجمع: Milestone-Impact_Initiatives_الصيغة_التاريخ.zip */
export function bundleFileName({ format = 'approved', date = '' } = {}) {
  return `${['Milestone-Impact', 'Initiatives', FORMAT_FILE_EN[exportFormat(format)], latin(date, 10)].filter(Boolean).join('_')}.zip`;
}
/** اسم تنزيل المبادرة الواحدة: Milestone-Impact_رقم الوثيقة_الصيغة[_Card].الامتداد */
export function downloadName({ ref = '', format = 'approved', content = 'document' } = {}) {
  const f = exportFormat(format);
  return `${['Milestone-Impact', latin(ref) || 'Initiative', FORMAT_FILE_EN[f], exportContent(content) === 'card' ? 'Card' : ''].filter(Boolean).join('_')}.${EXT[f]}`;
}

/** أسماء فريدة داخل الملف المجمع: المكرر يأخذ لاحقة رقمية قبل الامتداد */
export function uniqueNames(names = []) {
  const seen = new Set();
  return names.map((n) => {
    let k = n;
    for (let j = 2; seen.has(k); j++) k = n.replace(/(\.[a-z]+)$/i, ` (${j})$1`);
    seen.add(k);
    return k;
  });
}

export const EXPORT_GUARD_AR = Object.freeze({
  forbidden: 'هذه النسخة للمدير والمالك وحدهما',
  not_approved: 'الصيغة المعتمدة للوثائق المعتمدة وحدها',
  bad_format: 'هذه الصيغة لا تُطلب لوثيقة واحدة',
  missing: 'حدد نطاق التصدير',
});
/**
 * حارس تنزيل الوثيقة الواحدة في الخادم (admin.doc-export وcoord.doc-export). طلب بلا format يبقى كما كان (المسارات القائمة)،
 * ومعه تُحسم الصلاحية والأهلية هنا ويُكتب format في سطر التدقيق. يعيد { format } أو { error, format }
 */
export function docExportGuard(who, b = {}, status = 'draft') {
  // النسخة النظيفة بالعلم القائم (clean: true، قائمة الصف ولوح الوثيقة النهائية) بصلاحية نسخة المالك نفسها للإدارة
  // (قرار المالك 2026-12-09): المدير القارئ لا ينزّلها بلا format كما لا ينزّل نسخة المالك. المنسق يحكمه إذن clean_download
  if (b.clean === true && who?.kind === 'admin' && !isPrivileged(who)) return { error: 'forbidden', format: b.format == null ? null : exportFormat(b.format) };
  if (b.format == null) return { format: null };
  const format = exportFormat(b.format);
  if (format === 'excel' || !EXPORT_FORMATS.includes(b.format)) return { error: 'bad_format', format };
  if (!canUseFormat(who, format)) return { error: 'forbidden', format };
  if (!eligibleFor(format, status)) return { error: 'not_approved', format };
  return { format };
}
