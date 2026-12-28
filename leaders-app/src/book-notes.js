// حالة «ملاحظاتي» في الكتاب: قراءة واحدة عند فتح الكتاب، ثم تُحدَّث من رد كل حفظ. بلا جدولها في الخادم (ready=false) تبقى null
// فلا يظهر من أدواتها شيء، والكتاب يُقرأ كما كان
import { useCallback, useEffect, useMemo, useState } from 'react';
import { call } from './api.js';
import { BOOK_NOTES_AR as T } from '../../supabase/functions/leaders-api/labels.js';
import { normalizeAr } from '../../shared/master-book/reader.js';

/** الأسئلة والملاحظات والتمييز في قائمة واحدة، الأحدث أولًا */
export function noteItems({ marks = [], questions = [] } = {}) {
  return [
    ...questions.map((q) => ({ ...q, kind: 'ask', fresh: q.state === 'new', text: q.thread[0]?.text || '', label: `${T.yourQuestion}، ${T.state[q.state]}`, when: q.thread[q.thread.length - 1]?.at || q.at })),
    ...marks.map((m) => ({ ...m, kind: m.note ? 'note' : 'mark', fresh: false, text: m.note, state: 'mine', label: T.noteTitle, when: m.updated_at || m.at })),
  ].sort((a, b) => (Date.parse(b.when) || 0) - (Date.parse(a.when) || 0));
}
export const kindCounts = (items) => ({ all: items.length, ...Object.fromEntries(['ask', 'note', 'mark'].map((k) => [k, items.filter((x) => x.kind === k).length])) });
export const findNotes = (items, q) => {
  const w = normalizeAr(q);
  return w.length < 2 ? items : items.filter((x) => normalizeAr([x.quote, x.chapter_title, x.text, ...(x.thread || []).map((m) => m.text)].join(' ')).includes(w));
};
/** بترتيب أبواب الكتاب، وما خرج من كتابه آخرًا باسمه المحفوظ */
export function byChapter(items, chapters) {
  const at = new Map(chapters.map((c, i) => [String(c.id), i]));
  const groups = new Map();
  for (const x of items) {
    const k = at.has(String(x.chapter)) ? String(x.chapter) : `gone:${x.chapter_title}`;
    if (!groups.has(k)) groups.set(k, { key: k, title: chapters[at.get(k)]?.title || x.chapter_title, here: at.has(k), n: at.get(k) ?? Infinity, items: [] });
    groups.get(k).items.push(x);
  }
  return [...groups.values()].sort((a, b) => a.n - b.n);
}
const place = (chapter, a) => ({ chapter, section: a.section, hash: a.hash, quote: a.quote, prefix: a.prefix, suffix: a.suffix });

export function useBookNotes() {
  const [d, setD] = useState(null);
  const load = useCallback(async () => {
    const r = await call('book.notes').catch(() => null);
    if (r?.success) setD(r.ready ? { can_ask: r.can_ask, marks: r.marks, questions: r.questions } : null);
    return r;
  }, []);
  useEffect(() => { load(); }, [load]);
  const items = useMemo(() => (d ? noteItems(d) : null), [d]);
  const putMark = (m) => setD((p) => ({ ...p, marks: [m, ...p.marks.filter((x) => x.id !== m.id)] }));
  const putAsk = (q) => setD((p) => ({ ...p, questions: [q, ...p.questions.filter((x) => x.id !== q.id)] }));
  const run = async (action, body, done) => { const r = await call(action, body); if (r?.success) done?.(r); return r; };
  return {
    items, canAsk: !!d?.can_ask, fresh: (items || []).filter((x) => x.fresh).length, load,
    mark: (chapter, a, note = null) => run('book.mark-save', { ...place(chapter, a), note }, (r) => putMark(r.mark)),
    edit: (id, note) => run('book.mark-save', { id, note }, (r) => putMark(r.mark)),
    remove: (id) => run('book.mark-delete', { id }, () => setD((p) => ({ ...p, marks: p.marks.filter((x) => x.id !== id) }))),
    ask: (chapter, a, text) => run('book.ask', { ...place(chapter, a), text }, (r) => putAsk(r.question)),
    follow: (id, text) => run('book.follow', { id, text }, (r) => putAsk(r.question)),
    done: (id) => run('book.done', { id }, (r) => putAsk(r.question)),
    // قُرئ الرد: يزول «رد جديد» هنا فورًا، والتعذّر يعيده عند الفتح التالي
    seen: (id) => { setD((p) => ({ ...p, questions: p.questions.map((x) => (x.id === id && x.state === 'new' ? { ...x, state: 'answered' } : x)) })); call('book.seen', { id }).catch(() => {}); },
  };
}

// ما كُتب ولم يُحفظ يبقى إن أُغلقت الورقة أو قُلبت الصفحة، ما دام الكتاب مفتوحًا
const drafts = new Map();
export const draftOf = (key) => drafts.get(key) || '';
export const keepDraft = (key, text) => { if (text) drafts.set(key, text); else drafts.delete(key); };

/** سؤال يفتحه رابط بريد الرد (/?tab=handbook&note=…)، ومسحه من العنوان بعد قراءته (address-once.js) */
export function askedNote() {
  const id = new URLSearchParams(location.search).get('note');
  return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
export function dropAskedNote() {
  const q = new URLSearchParams(location.search);
  if (!q.has('note')) return;
  q.delete('note');
  history.replaceState(history.state, '', location.pathname + (q.size ? `?${q}` : '') + location.hash);
}
