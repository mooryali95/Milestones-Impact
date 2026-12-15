// ════════════════════════════════════════════════════════════════
// تمديد موعد مرحلة لمشارك واحد (participant_due_extensions، 20261215100000): المصدر الواحد للموعد الفعلي
// ════════════════════════════════════════════════════════════════
// الموعد الأساسي من خطة الدفعة (نافذة المرحلة ومهلتها) كما هو، والتمديد يُقدَّم عليه إن كان أبعد، ولا يقرّب موعدًا أبدًا.
// يقرؤه journeyFor (فيحمل بند المرحلة due_ext) وحساب التأخر في خريطة الرحلة (journey-map.js)، ومنها المتابعة واللقطة اليومية
// والبطاقة. والجدول قد لا يكون مطبّقًا بعد على الإنتاج: غيابه يُقرأ «لا تمديد» (missingTable) فيبقى الحساب كما كان.

export const DUE_EXT_TABLE = 'participant_due_extensions';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** الموعد الفعلي (يوم YYYY-MM-DD): الأبعد من الأساسي والتمديد، أو الأساسي بلا تمديد صالح */
export function effectiveDue(base, ext) {
  const e = DAY.test(String(ext || '')) ? String(ext) : null;
  const b = base ? String(base).slice(0, 10) : null;
  if (!e) return b;
  return !b || e > b ? e : b;
}

/** هل الخطأ غياب الجدول (ترحيل لم يُطبَّق)؟ PostgreSQL 42P01، وPostgREST PGRST205 حين لا يعرف الجدول في مخططه */
export function missingTable(error) {
  if (!error) return false;
  const code = String(error.code || '');
  if (code === '42P01' || code === 'PGRST205') return true;
  return /relation .* does not exist|could not find the table/i.test(String(error.message || ''));
}

/** صفوف التمديد إلى خريطة مرحلة ← موعد، لبرنامج المشارك الحالي وللمرحلة وحدها (requirement_code فارغ) */
export function stageExtensions(rows, programId) {
  const out = {};
  for (const r of rows || []) {
    if (!r || r.requirement_code || (programId && r.program_id !== programId)) continue;
    if (DAY.test(String(r.due_until || ''))) out[r.stage_key] = String(r.due_until);
  }
  return out;
}
