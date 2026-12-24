// «نزّلها ملفًا»: ملاحظاته وأسئلته وردودها وثيقة بهوية المنصة (doc.js ومولّد PDF القائم)، بترتيب أبواب كتابه
import { callout, esc, raw, section, table } from '../../src/lib/brand/doc.js';
import { BOOK_NOTES_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { byChapter, kindCounts } from './book-notes.js';

const para = (t) => esc(t).replace(/\n/g, '<br>');
export function notesDocument(items, chapters, name) {
  const n = kindCounts(items);
  const meta = {
    kind: 'NOTES', eyebrow: 'MY NOTES', title: T.title, subtitle: T.intro, for: name, selfFonts: true, confidential: 'خاص بصاحبه', pageAr: true, seal: false, pdfName: `ملاحظاتي من كتاب القائد ${name}`,
    rows: [['ملاحظات', n.note], ['مقاطع مميّزة', n.mark], ['أسئلة', n.ask]],
  };
  const body = byChapter(items, chapters).map((g) => section('CHAPTER', g.title, g.items.map((x) => (x.kind === 'mark' ? `<p>«${esc(x.quote)}»</p>`
    : x.kind === 'note' ? `<p>«${esc(x.quote)}»</p>${callout(T.noteTitle, x.note)}`
      : `<p>«${esc(x.quote)}»</p>${table([{ label: '', key: 0, width: '26%' }, { label: '', key: 1 }], x.thread.map((m, i) => [m.staff ? T.byExpert(m.by) : i ? T.yourFollow : T.yourQuestion, raw(para(m.text))]))}`)).join(''))).join('');
  return { meta, body };
}
export async function downloadNotes(items, chapters, name) {
  const [{ downloadBest }, { pdfServer }] = await Promise.all([import('../../src/lib/brand/pdf.js'), import('../../src/lib/brand/pdf-source.js')]);
  const { meta, body } = notesDocument(items, chapters, name);
  return downloadBest(meta, body, { server: await pdfServer() });
}
