// ════════════════════════════════════════════════════════════════
// رسم وثيقة المبادرة للعرض: مصدر واحد للنافذة (openCapstoneDoc) وصفحة قرار المستشار (ExpertDecision) ووثيقة الإدارة ووضع الفحص
// ════════════════════════════════════════════════════════════════
// keepReadiness: قراءة داخلية (الخبير) تبقي الجاهزية. kind: 'working' أو 'institutional' أو 'reader'؛ المحجوبة تعيد { blocked, message }.
// annex: ملحق المراجع بطلب صريح (المرحلة 21). appendix: false بلا ملحق «ما ينقص». stage: ختم حالة الوثيقة
// empties: الحقل المطلوب الفارغ سطرًا باسمه ومرساته، لإطارات الفريق على الشاشة وحدها (capstoneEmbedHtml)، لا لتنزيل ولا طباعة
export async function capstoneReport(doc, { keepReadiness = false, kind = 'working', annex = false, appendix = undefined, stage = null, empties = false } = {}) {
  const [{ withoutReadiness }, { renderInitiative }, { stampByStage }] = await Promise.all([import('../src/lib/brand/capstone.js'), import('../src/lib/brand/institutional.js'), import('../src/lib/brand/stage-stamp.js')]);
  // نسخة تخرج من المنصة (طباعة المشارك، ورابط الراعي): بلا نسبة الجاهزية (قرار المالك 2026-11-24). الختم من حالة الوثيقة (stage)
  const r0 = renderInitiative(keepReadiness ? doc : withoutReadiness(doc), kind, { annex, ...(appendix === false ? { appendix: false } : {}), ...(empties === true ? { empties: true } : {}) });
  return r0.blocked ? r0 : stampByStage(r0, stage);
}

/** الوثيقة نصًا لإطار داخل الصفحة (documentHtml بخيار embed: بلا شريط، والصفحة المضيفة تحمل أزرارها) */
export async function capstoneEmbedHtml(doc, opts = {}) {
  const [r, { documentHtml }] = await Promise.all([capstoneReport(doc, opts), import('../src/lib/brand/doc.js')]);
  if (r.blocked) return r;
  return { html: documentHtml(r.meta, r.body, { embed: true }) };
}
