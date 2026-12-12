// ════════════════════════════════════════════════════════════════
// التصدير الموحد (قرار المالك 2026-11-30): التشغيل في المتصفح لكل صيغة من نموذج الوثيقة نفسه
// ════════════════════════════════════════════════════════════════
// الوثيقة من الخادم (admin.doc-export أو coord.doc-export) ثم finalDocument وحده، والصيغة طبقة على meta لا محتوى جديد:
//  approved: كما هي برمز التحقق. preview: ختم «للاطلاع» وعلامته في كل حالة وبلا رمز. owner: نظيفة بلا ختم ولا علامة وتذييلها
//  «نسخة عمل داخلية · رقمها». bare: المحتوى وحده بلا تذييل ولا ختم ولا علامة ولا رقم مرجعي (chrome:false في documentHtml وpdf.js). word: ملف docx من HTML الوثيقة نفسها (عناوين وفقرات وجداول وقوائم RTL) بمكتبة docx المثبتة.
// المبادرة الواحدة ملف واحد، وما زاد ملف ZIP واحد بأسماء منتظمة وملف بيان. المنطق الصرف (الصلاحية والأسماء) في export-plan.js
import { docStatusLineAr, DOC_SEND_STAMP_AR, DOC_SEND_SUB_AR, DOC_SEND_WATERMARK_AR, DOC_EXPORT_STATUS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { bundleFileName, downloadName, exportFileName, exportFormat, FORMAT_AR, uniqueNames } from '../../../supabase/functions/leaders-api/export-plan.js';
import { esc } from './doc.js';

/** طبقة الصيغة على meta الوثيقة النهائية. لا تمس body */
export function metaFor(meta = {}, format = 'approved') {
  const f = exportFormat(format);
  if (f === 'preview') return { ...meta, live: false, seal: false, stamp: DOC_SEND_STAMP_AR, coverStamp: true, stampSub: DOC_SEND_SUB_AR, watermark: DOC_SEND_WATERMARK_AR, statusLine: [DOC_SEND_STAMP_AR, meta.id].filter(Boolean).join(' · ') };
  // النظيفة بلا ختم ذهبي، وتذييلها «نسخة عمل داخلية · رقمها» من المصدر الواحد (قرار المالك 2026-12-09 يحل محل «للاستخدام الداخلي»)
  const clean = { ...meta, live: false, seal: false, stamp: null, coverStamp: false, stampSub: null, watermark: null };
  if (f === 'owner' || f === 'word') return { ...clean, statusLine: docStatusLineAr('clean', meta.id) };
  // النسخة بلا علامات (طلب المالك 2026-12-09): نسخة المالك بلا سطر حالة ولا تذييل مرجعي ولا شريط ضبط ولا رمز ولا خاتمة ولا حقوق
  if (f === 'bare') return { ...clean, statusLine: null, footer: '', control: null, controlDate: null, coverMark: undefined, closing: '', confidential: '', rights: '', chrome: false };
  return meta;
}

/** بطاقة المبادرة وحدها: صفحة واحدة من حقول الصف والوثيقة القائمة، بلا بيانات تواصل */
export function cardBody(row = {}, doc = {}, { bare = false } = {}) {
  const m = doc?.meta || {};
  const fields = [
    ['المبادرة', row.initiative || m.initiative], ['المشارك', row.full_name || m.participant?.name], ['الجهة', row.organization || m.org?.name],
    ['الراعي', row.sponsor], ['النطاق', m.scope_title], ['المسار', m.track?.title],
    ['الحالة', DOC_EXPORT_STATUS_AR[row.doc_status === 'preview' ? 'preview' : 'approved']], ['تاريخ الاعتماد', row.approved_at], ['رقم الوثيقة', bare ? null : m.ref || m.id],
  ].filter(([, v]) => v != null && String(v).trim() !== '');
  return `<section class="mi-card" dir="rtl"><h1>${esc(row.initiative || m.initiative || 'مبادرة')}</h1><table>${fields.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table></section>`;
}

/** الوثيقة بالصيغة والمحتوى: { meta, body } من finalDocument نفسه، أو بطاقة */
export async function documentFor(x, row, { format, content, options }) {
  const { finalDocument } = await import('./institutional.js');
  // النسخة بلا علامات: صفحة الاعتماد وبطاقة المبادرة بلا رقم الوثيقة وبصمتها وعلامة المنصة أيضًا، لا الهوامش وحدها
  const bare = exportFormat(format) === 'bare';
  const out = finalDocument(x.doc, bare ? { ...options, bare: true } : options);
  const meta = metaFor(out.meta, format);
  if (content === 'card') return { meta: { ...meta, title: row?.initiative || meta.title }, body: cardBody(row, x.doc, { bare }) };
  return { meta, body: out.body };
}

// ── Word: من HTML الوثيقة نفسها إلى كتل docx ──
const BLOCK = /^(H[1-6]|P|LI|TABLE|DIV|SECTION|ARTICLE|HEADER|FOOTER|UL|OL|FIGURE|BLOCKQUOTE|MAIN|ASIDE|NAV)$/;
const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/** يحول HTML إلى قائمة كتل مسطحة: { type: 'heading', level, text } | { type: 'para', text, bullet } | { type: 'table', rows: [[{text, head}]] } */
export function htmlBlocks(html, parse = (h) => new DOMParser().parseFromString(h, 'text/html')) {
  const doc = parse(`<body>${html}</body>`);
  const out = [];
  const walk = (el) => {
    for (const n of el.children) {
      const tag = n.tagName;
      if (tag === 'STYLE' || tag === 'SCRIPT' || tag === 'svg' || tag === 'SVG' || tag === 'IMG' || n.getAttribute?.('aria-hidden') === 'true') continue;
      if (/^H[1-6]$/.test(tag)) { const text = clean(n.textContent); if (text) out.push({ type: 'heading', level: Number(tag[1]), text }); continue; }
      if (tag === 'TABLE') {
        const rows = [...n.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => ({ text: clean(c.textContent), head: c.tagName === 'TH' }))).filter((r) => r.length);
        if (rows.length) out.push({ type: 'table', rows });
        continue;
      }
      if (tag === 'LI') { const text = clean(n.textContent); if (text) out.push({ type: 'para', text, bullet: true }); continue; }
      if (tag === 'P' || ![...n.children].some((c) => BLOCK.test(c.tagName))) {
        const text = clean(n.textContent);
        if (text) out.push({ type: 'para', text });
        continue;
      }
      walk(n);
    }
  };
  walk(doc.body);
  return out;
}

/** ملف docx قابل للتحرير: فقرات RTL وعناوين وجداول، والعنوان من meta. يعيد Uint8Array */
export async function docxBytes(meta, body, { blocks = htmlBlocks(body) } = {}) {
  const D = await import('docx');
  const run = (text, o = {}) => new D.TextRun({ text, rightToLeft: true, font: { name: 'Noto Naskh Arabic', hint: 'cs' }, ...o });
  const HL = [D.HeadingLevel.HEADING_1, D.HeadingLevel.HEADING_2, D.HeadingLevel.HEADING_3, D.HeadingLevel.HEADING_4, D.HeadingLevel.HEADING_5, D.HeadingLevel.HEADING_6];
  const para = (text, o = {}) => new D.Paragraph({ bidirectional: true, alignment: D.AlignmentType.RIGHT, children: [run(text, o.run || {})], ...o.p });
  const children = [para(meta?.title || 'الوثيقة', { p: { heading: D.HeadingLevel.TITLE } })];
  if (meta?.subtitle) children.push(para(meta.subtitle));
  for (const b of blocks) {
    if (b.type === 'heading') children.push(para(b.text, { p: { heading: HL[Math.min(b.level, 6) - 1] } }));
    else if (b.type === 'para') children.push(para(b.text, { p: b.bullet ? { bullet: { level: 0 } } : {} }));
    else if (b.type === 'table') {
      const width = Math.max(...b.rows.map((r) => r.length));
      children.push(new D.Table({
        visuallyRightToLeft: true, width: { size: 100, type: D.WidthType.PERCENTAGE },
        rows: b.rows.map((r) => new D.TableRow({ children: Array.from({ length: width }, (_, i) => new D.TableCell({ children: [para(r[i]?.text || '', { run: { bold: !!r[i]?.head } })] })) })),
      }));
      children.push(para(''));
    }
  }
  const footer = meta?.statusLine ? { default: new D.Footer({ children: [para(meta.statusLine)] }) } : undefined;
  const file = new D.Document({ creator: 'Milestones Impact', title: meta?.title || '', sections: [{ properties: {}, footers: footer, children }] });
  return new Uint8Array(await D.Packer.toArrayBuffer(file));
}

/** ملف واحد بالصيغة: { name, bytes, mime } */
export async function fileFor(x, row, { format, content, options, frame }) {
  const f = exportFormat(format);
  const d = await documentFor(x, row, { format: f, content, options });
  const name = exportFileName({ frame, ref: d.meta.id || x.doc?.meta?.ref, name: row?.full_name || x.doc?.meta?.participant?.name, format: f, content });
  if (f === 'word') return { name, download: downloadName({ ref: d.meta.id || x.doc?.meta?.ref, format: f, content }), bytes: await docxBytes(d.meta, d.body), mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  const { renderPart } = await import('./cohort-export.js');
  const p = await renderPart(d.meta, d.body, x.pdf);
  return { name, download: downloadName({ ref: d.meta.id || x.doc?.meta?.ref, format: f, content }), bytes: p.bytes, mime: 'application/pdf' };
}

export function saveBytes(bytes, name, mime) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return name;
}

/**
 * يشغل التصدير: لكل صف fetchDoc ثم ملفه بالتتابع، فملف واحد يُنزّل كما هو، وأكثر يُجمع في ZIP واحد بملف بيان.
 * يعيد { files, failed, cancelled, saved }
 */
export async function runExport({ rows, fetchDoc, format, content, options, frame, date = '', signal, onProgress = () => {}, save = saveBytes }) {
  const files = [], failed = [];
  for (let i = 0; i < rows.length; i++) {
    if (signal?.aborted) return { files, failed, cancelled: true, saved: null };
    const r = rows[i];
    onProgress({ done: i, total: rows.length, name: r.full_name || '' });
    try {
      const x = await fetchDoc(r);
      if (!x?.success) throw new Error(x?.message || 'تعذر جلب الوثيقة');
      files.push({ ...(await fileFor(x, r, { format, content, options, frame })), row: r });
    } catch (e) { failed.push({ participant_id: r.participant_id, full_name: r.full_name, message: e?.message || String(e) }); }
  }
  onProgress({ done: rows.length, total: rows.length, name: '' });
  if (!files.length) return { files, failed, cancelled: false, saved: null };
  if (files.length === 1 && rows.length === 1) return { files, failed, cancelled: false, saved: save(files[0].bytes, files[0].download || files[0].name, files[0].mime) };
  const { zipParts, manifestCsv } = await import('./cohort-export.js');
  const names = uniqueNames(files.map((f) => f.name));
  const manifest = manifestCsv(files.map((f, i) => ({
    file: names[i], full_name: f.row.full_name, organization: f.row.organization, initiative: f.row.initiative,
    status: `${DOC_EXPORT_STATUS_AR[f.row.doc_status === 'preview' ? 'preview' : 'approved']} · ${FORMAT_AR[exportFormat(format)]}`, date: f.row.approved_at || date,
  })));
  const zip = zipParts(files.map((f, i) => ({ bytes: f.bytes, file: names[i] })), { manifest });
  return { files, failed, cancelled: false, saved: save(zip, bundleFileName({ format, date }), 'application/zip') };
}

/**
 * حزمة الوثائق من القائمة (تصور ZIP 2026-12-06): كل جزء (BUNDLE_PART وثيقة على الأكثر) يُجلب ويُرسم ثم يُحزم ويُنزَّل
 * فتتحرر ذاكرته قبل الجزء التالي. مجلدات بالتنظيم المختار، وفهرس في كل جزء فيه سطر لكل وثيقة ومنها ما تعذّر،
 * والوثيقة المتعذرة لا توقف الحزمة. make للاختبار. يعيد { saved: [names], failed, cancelled, files }
 */
export async function runBundle({ rows, fetchDoc, format, content, options, layout = 'org', date = '', signal, onProgress = () => {}, save = saveBytes, make = fileFor, partSize }) {
  const B = await import('../../../supabase/functions/leaders-api/docs-bundle.js');
  const parts = B.chunks(rows, partSize || B.partSizeFor(format));
  const base = bundleFileName({ format, date });
  const failed = [], saved = [];
  let done = 0, files = 0;
  const statusAr = (r) => `${DOC_EXPORT_STATUS_AR[r.doc_status === 'preview' ? 'preview' : 'approved']} · ${FORMAT_AR[exportFormat(format)]}`;
  let start = 0;
  for (let p = 0; p < parts.length; p++) {
    const entries = [], items = [];
    for (const r of parts[p]) {
      // الإيقاف: ما حُفظ من أجزاء كاملة يبقى، وكل ما لم يُحفظ (ومنه ما جُهّز من الجزء الجاري) في pending لمتابعته
      if (signal?.aborted) return { saved, failed: failed.filter((f) => !rows.slice(start).some((x) => x.participant_id === f.participant_id)), cancelled: true, files, pending: rows.slice(start), lost: entries.length };
      onProgress({ done, total: rows.length, name: r.full_name || '', part: p + 1, parts: parts.length });
      try {
        const x = await fetchDoc(r);
        if (!x?.success) throw new Error(x?.message || 'تعذر جلب الوثيقة');
        const f = await make(x, r, { format, content, options, frame: layout === 'flat' ? (r.organization || '') : '' });
        entries.push({ bytes: f.bytes, file: B.bundlePath(r, f.name, layout), row: r });
      } catch (e) {
        const message = e?.message || String(e);
        failed.push({ participant_id: r.participant_id, full_name: r.full_name, message });
        items.push({ file: '', full_name: r.full_name, organization: r.organization, initiative: r.initiative, status: `تعذّر: ${message}`, date });
      }
      done += 1;
    }
    start += parts[p].length;
    if (!entries.length) continue;
    const names = uniqueNames(entries.map((e) => e.file));
    const { zipParts, manifestCsv } = await import('./cohort-export.js');
    const manifest = manifestCsv([...entries.map((e, i) => ({
      file: names[i], full_name: e.row.full_name, organization: e.row.organization, initiative: e.row.initiative, status: statusAr(e.row), date: e.row.approved_at || date,
    })), ...items]);
    files += entries.length;
    saved.push(save(zipParts(entries.map((e, i) => ({ bytes: e.bytes, file: names[i] })), { manifest }), B.partName(base, p, parts.length), 'application/zip'));
  }
  onProgress({ done: rows.length, total: rows.length, name: '', part: parts.length, parts: parts.length });
  return { saved, failed, cancelled: false, files, pending: [], lost: 0 };
}
