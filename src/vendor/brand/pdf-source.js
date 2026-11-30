// منسوخ من Milestone Impact: src/lib/brand/pdf-source.js عند 27d81572b9f12be13889952d7ffe048625517c68 (origin/main). لا تعدّل هنا دون مراجعة الأصل.
// ════════════════════════════════════════════════════════════════
// مصدر تذكرة مولّد PDF على الخادم (المرحلة 3أ): ملف صغير بلا محرك، يسجله كل تطبيق عند إقلاعه
// ════════════════════════════════════════════════════════════════
// writeDocument (doc.js) وdownloadBest (pdf.js) يقرآنه لحظة النقر. الدالة تطلب pdf.ticket بجلسة التطبيق وتعيد { url, ticket } أو null.
// بلا مصدر، أو حين يعيد null أو يتعذر: يبني المتصفح الملف كما كان.
let source = null;
/** @param {null | (() => Promise<{ url: string, ticket: string } | null>)} fn */
export const setPdfTicketSource = (fn) => { source = typeof fn === 'function' ? fn : null; };
/** @param {null | (() => Promise<any>)} [own] مصدر لهذه الوثيقة وحدها */
export async function pdfServer(own = null) {
  const fn = own || source;
  if (!fn) return null;
  try { const t = await fn(); return t?.url && t?.ticket ? t : null; } catch { return null; }
}
