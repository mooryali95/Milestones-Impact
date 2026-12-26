// الكتاب التفاعلي على الخادم (اعتماد المالك 2026-12-24). المنطق الخالص في book-notes.js.
// • تمييز المشارك وملاحظاته له وحده: لا فعل خبير ولا إدارة ولا جهة يقرأ book_marks، وتخرج في نسخة بياناته.
// • سؤاله من موضعه في الكتاب يذهب إلى خبيره الفعلي (advisorOf)، ويقرؤه من هو خبيره الآن (myParticipantIds)، وتبيّن نظرة المشرف انتظاره.
// • متسامح قبل ترحيل 20261225100000: القراءة ready=false فتُخفي الواجهة أدواتها، والكتابة 409 notes_unavailable.
// البريد: السؤال إشعار في صندوق الخبير وسطر في بريده اليومي بلا بريد فوري، والرد بريد لصاحبه مرة لكل رد.
import { allFor, audit, db, Fail, mailButton, mailLater, notify, resolveNotes, sendMail, startedChapters } from './core.ts';
import { bdi, esc, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { advisorOf, myParticipantIds } from './advisor.ts';
import { filterHandbookMd, handbookModulesFor } from './logic.js';
import { bookSections } from './master-book.js';
import { firstName } from './hall.js';
import { withBridges } from './track-manifest.js';
import { approvedLevels } from './participant.ts';
import { BOOK_NOTES_AR as T } from './labels.js';
import { ANSWERED_DAYS, askBlock, blockText, bookQuestionRef, cleanAnchor, cleanText, MARK_COLS, MARKS_CAP, MARKS_TABLE, markView, NOTE_MAX, notesMissing, QUESTION_COLS, QUESTIONS_TABLE, questionsView, REPLY_MAX, THREAD_CAP } from './book-notes.js';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const refuse = (code: string, status = 409) => new Fail(blockText(code), status, code);
const failed = (error: any) => (notesMissing(error) ? new Fail(T.error.unavailable, 409, 'notes_unavailable') : new Fail(T.error.busy, 503, 'busy'));
const read = async (q: PromiseLike<{ data: any; error: any }>) => { const { data, error } = await q; if (error) throw failed(error); return data as any; };
const asText = (v: unknown, max: number, min = 1) => { const c = cleanText(v, max, { min }) as { text?: string; error?: string }; if (c.error) throw refuse(c.error, 400); return c.text as string; };

// أسماء من ردّ من الخبراء للعرض، بلا بريد في الناتج
// journey-guard: اسم كاتب الرد للعرض وحده، لا ترشيح فيه ولا صلاحية
async function namesOf(rows: any[]) {
  const emails = [...new Set(rows.map((r) => r.author_ref).filter(Boolean))] as string[];
  const data = emails.length ? (await db.from('experts').select('email, full_name').in('email', emails)).data || [] : [];
  const by = new Map((data as any[]).map((x) => [String(x.email).toLowerCase(), x.full_name || '']));
  return (ref: string) => by.get(String(ref || '').toLowerCase()) || null;
}

// الباب من كتاب المشارك بقاعدة فتحه نفسها، فلا يُحفظ شيء على باب ليس له
async function moduleOf(p: any, id: unknown) {
  const m = isUuid(id) ? await read(db.from('handbook_modules').select('*').eq('id', String(id)).maybeSingle()) : null;
  if (!m || !handbookModulesFor([m], await approvedLevels(p), await startedChapters(p.id)).length) throw refuse('chapter', 404);
  return m;
}
async function placeOf(p: any, b: Body) {
  const a = cleanAnchor(b);
  if (!a) throw refuse('anchor', 400);
  const m = await moduleOf(p, b.chapter);
  return { ...a, module_id: m.id, chapter_title: String(m.title_ar).slice(0, 300) };
}

// ── المشارك ──
export async function list(p: any) {
  const [marks, qs] = await Promise.all([
    db.from(MARKS_TABLE).select(MARK_COLS).eq('participant_id', p.id).order('created_at', { ascending: false }).limit(MARKS_CAP),
    db.from(QUESTIONS_TABLE).select(QUESTION_COLS).eq('participant_id', p.id).order('created_at', { ascending: false }).limit(1000),
  ]);
  const error = marks.error || qs.error;
  if (error) { if (notesMissing(error)) return { success: true, ready: false, can_ask: false, marks: [], questions: [] }; throw failed(error); }
  // خبيره يُقرأ هنا ليُعرف هل يُعرض «اسأل خبيرك». تعذّره لا يحجب ملاحظاته، والإرسال يفحصه من جديد
  const [adv, nameOf] = await Promise.all([p.is_demo ? null : advisorOf(p).catch(() => undefined), namesOf(qs.data || [])]);
  return { success: true, ready: true, can_ask: !!p.is_demo || adv !== null, marks: (marks.data || []).map(markView), questions: questionsView(qs.data || [], { viewer: 'participant', nameOf }) };
}

/** تمييز أو ملاحظة: بلا note تمييز، وبمعرّف يُعدَّل نص القائم وحده */
export async function save(p: any, b: Body) {
  const note = b.note == null || !String(b.note).trim() ? null : asText(b.note, NOTE_MAX);
  if (b.id != null) {
    if (!isUuid(b.id)) throw refuse('notFound', 404);
    const row = await read(db.from(MARKS_TABLE).update({ note, updated_at: new Date().toISOString() }).eq('id', String(b.id)).eq('participant_id', p.id).select(MARK_COLS).maybeSingle());
    if (!row) throw refuse('notFound', 404);
    return { success: true, mark: markView(row) };
  }
  const place = await placeOf(p, b);
  const mine = await read(db.from(MARKS_TABLE).select('id, module_id, block_hash, quote, prefix, note').eq('participant_id', p.id).limit(MARKS_CAP)) as any[];
  // المقطع نفسه لا يُميَّز مرتين: ضغطة مكررة أو جهاز ثانٍ يعيد القائم، والملاحظة تُكتب على تمييزه القائم
  const same = mine.find((x) => x.module_id === place.module_id && x.block_hash === place.block_hash && x.quote === place.quote && x.prefix === place.prefix);
  if (same) return save(p, { id: same.id, note: note ?? same.note });
  if (mine.length >= MARKS_CAP) throw refuse('cap');
  const row = await read(db.from(MARKS_TABLE).insert({ participant_id: p.id, ...place, note }).select(MARK_COLS).single());
  return { success: true, mark: markView(row) };
}

export async function remove(p: any, b: Body) {
  if (!isUuid(b.id)) throw refuse('notFound', 404);
  await read(db.from(MARKS_TABLE).delete().eq('id', String(b.id)).eq('participant_id', p.id).select('id'));
  return { success: true };
}

const threadOf = async (id: string) => await read(db.from(QUESTIONS_TABLE).select(QUESTION_COLS).or(`id.eq.${id},parent_id.eq.${id}`).order('created_at').limit(THREAD_CAP + 10)) as any[];
async function myRoot(p: any, id: unknown) {
  if (!isUuid(id)) throw refuse('notFound', 404);
  const row = await read(db.from(QUESTIONS_TABLE).select(QUESTION_COLS).eq('id', String(id)).eq('participant_id', p.id).is('parent_id', null).maybeSingle());
  if (!row) throw refuse('notFound', 404);
  return row;
}
async function viewOne(id: string, viewer: 'participant' | 'staff') {
  const rows = await threadOf(id);
  return questionsView(rows, { viewer, nameOf: await namesOf(rows) })[0];
}
const recentOf = async (p: any) => await read(db.from(QUESTIONS_TABLE).select('created_at, parent_id, status, body, block_hash, quote, id').eq('participant_id', p.id).eq('author_kind', 'participant').order('created_at', { ascending: false }).limit(1000)) as any[];

// إشعار واحد قائم لكل سؤال في صندوق الخبير: الأقدم يُغلق قبل الجديد
async function tellExpert(p: any, adv: any, root: any) {
  if (!adv?.id || p.is_demo) return;
  const ref = bookQuestionRef(root.id);
  await resolveNotes(ref, { kind: 'expert', id: adv.id });
  await notify({ subject: T.xpSubject(p.full_name), html: mailShell(`أهلًا ${firstName(adv.full_name)}`, mailText(esc(T.xpText(p.full_name, root.chapter_title))) + mailButton(`${SITES.leaders}/x/q/${root.id}`, T.xpButton)),
    category: 'expert_work', ref, recipient: { kind: 'expert', id: adv.id }, about: p.id, mail: false }).catch((e: unknown) => console.error('book question note:', (e as Error)?.message || e));
}

export async function ask(p: any, b: Body) {
  const text = asText(b.text, NOTE_MAX, 3);
  const place = await placeOf(p, b);
  const mine = await recentOf(p);
  // إعادة الإرسال بعد انقطاع: السؤال نفسه على المقطع نفسه وهو ينتظر لا يُكرَّر
  const same = mine.find((x) => !x.parent_id && x.status === 'open' && x.body === text && x.block_hash === place.block_hash && x.quote === place.quote);
  if (same) return { success: true, question: await viewOne(same.id, 'participant') };
  const why = askBlock({ mine, openCount: mine.filter((x) => !x.parent_id && x.status === 'open').length });
  if (why) throw refuse(why, why === 'rate' ? 429 : 409);
  const adv = p.is_demo ? null : await advisorOf(p);
  if (!adv && !p.is_demo) throw refuse('noExpert');
  const row = await read(db.from(QUESTIONS_TABLE).insert({ participant_id: p.id, ...place, author_kind: 'participant', body: text }).select('id, chapter_title').single());
  await audit('participant', p.email, 'book_question.ask', QUESTIONS_TABLE, row.id, null, { module_id: place.module_id });
  await tellExpert(p, adv, row);
  return { success: true, question: await viewOne(row.id, 'participant') };
}

export async function follow(p: any, b: Body) {
  const text = asText(b.text, NOTE_MAX, 3);
  const root = await myRoot(p, b.id);
  const mine = await recentOf(p);
  const why = askBlock({ root, mine }) || (mine.filter((x) => x.parent_id === root.id).length >= THREAD_CAP / 2 ? 'closed' : null);
  if (why) throw refuse(why, why === 'rate' ? 429 : 409);
  const adv = p.is_demo ? null : await advisorOf(p);
  if (!adv && !p.is_demo) throw refuse('noExpert');
  // الحالة تُنقل أولًا بشرطها: نقرتان معًا لا تكتبان متابعتين، وتعذّر الكتابة يعيدها
  const now = new Date().toISOString();
  const moved = await read(db.from(QUESTIONS_TABLE).update({ status: 'open', updated_at: now, seen_at: now }).eq('id', root.id).eq('status', 'answered').select('id'));
  if (!moved?.length) throw refuse('waiting');
  const ins = await db.from(QUESTIONS_TABLE).insert({ participant_id: p.id, parent_id: root.id, author_kind: 'participant', body: text }).select('id').single();
  if (ins.error) { await db.from(QUESTIONS_TABLE).update({ status: 'answered', updated_at: root.updated_at, seen_at: root.seen_at }).eq('id', root.id); throw failed(ins.error); }
  await audit('participant', p.email, 'book_question.follow', QUESTIONS_TABLE, root.id);
  await tellExpert(p, adv, root);
  return { success: true, question: await viewOne(root.id, 'participant') };
}

/** «وصلني الجواب»: لا يُغلق سؤال ينتظر الرد */
export async function close(p: any, b: Body) {
  const root = await myRoot(p, b.id);
  if (root.status === 'open') throw refuse('waiting');
  if (root.status === 'answered') {
    const now = new Date().toISOString();
    await read(db.from(QUESTIONS_TABLE).update({ status: 'closed', seen_at: now }).eq('id', root.id).eq('status', 'answered').select('id'));
    await audit('participant', p.email, 'book_question.close', QUESTIONS_TABLE, root.id);
  }
  return { success: true, question: await viewOne(root.id, 'participant') };
}

/** قرأ الرد: يزول «رد جديد» في كل أجهزته */
export async function seen(p: any, b: Body) {
  if (!isUuid(b.id)) throw refuse('notFound', 404);
  await read(db.from(QUESTIONS_TABLE).update({ seen_at: new Date().toISOString() }).eq('id', String(b.id)).eq('participant_id', p.id).is('parent_id', null).eq('status', 'answered').select('id'));
  return { success: true };
}

// ── الخبير ──
// counting-exempt: أسماء أصحاب أسئلة سبق حصرها بنطاق الخبير، بمعرّفاتهم؛ وحساب العرض يُستبعد في expertList
const peopleOf = async (ids: string[]) => new Map((await allFor(ids, () => db.from('participants').select('id, full_name, email, is_demo, is_test').order('id'), 'id') as any[]).map((x) => [x.id, x]));

/** جذور الأسئلة لمشاركين معروفين (نظرة المشرف وصندوق الخبير). تعذّر القراءة، ومنه غياب الجدول قبل الترحيل، يرمي ويعالجه من يستدعيها */
export async function rootsOf(ids: string[], status: string[], since: string | null = null) {
  if (!ids.length) return [] as any[];
  return await allFor(ids, () => { const q = db.from(QUESTIONS_TABLE).select(QUESTION_COLS).is('parent_id', null).in('status', status); return (since ? q.gte('updated_at', since) : q).order('id'); }) as any[];
}

// journey-guard: أسئلة مشاركيه هو (myParticipantIds)، ودخول بوابته يفحص اعتماده في الرحلة قبلها
export async function expertList(e: any) {
  const ids = await myParticipantIds(e.id);
  const missing = ids.length ? (await db.from(QUESTIONS_TABLE).select('id').limit(1)).error : null;
  if (missing) { if (notesMissing(missing)) return { success: true, ready: false, waiting: [], answered: [] }; throw failed(missing); }
  const [open, done] = await Promise.all([rootsOf(ids, ['open']), rootsOf(ids, ['answered', 'closed'], new Date(Date.now() - ANSWERED_DAYS * 864e5).toISOString())]).catch((err) => { throw failed(err); });
  const roots = [...open, ...done];
  const people = await peopleOf([...new Set(roots.map((r) => r.participant_id))] as string[]).catch(() => { throw failed({}); });
  const real = roots.filter((r) => people.has(r.participant_id) && !people.get(r.participant_id)!.is_demo);
  const replies = real.length ? await allFor(real.map((r) => r.id), () => db.from(QUESTIONS_TABLE).select(QUESTION_COLS).order('id'), 'parent_id').catch(() => { throw failed({}); }) : [];
  const rows = [...real, ...replies];
  const nameOf = await namesOf(rows);
  const mine = new Set(replies.filter((r: any) => String(r.author_ref || '').toLowerCase() === String(e.email || '').toLowerCase()).map((r: any) => r.id));
  const who = new Map(real.map((r) => [r.id, people.get(r.participant_id)!]));
  const { personScopes } = await import('./person-scope.ts');
  const places = await personScopes([...new Set(real.map((r) => r.participant_id))]).catch(() => ({ of: new Map() })) as any;
  const view = questionsView(rows, { viewer: 'staff', nameOf }).map((q: any) => {
    const p: any = who.get(q.id);
    const at = places.of?.get?.(p.id);
    return { ...q, thread: q.thread.map((m: any) => ({ ...m, mine: mine.has(m.id) })), participant: { id: p.id, name: p.full_name, is_test: !!p.is_test }, cohort_id: at?.cohort_id || null, cohort_name: at?.cohort_name || null, org_id: at?.org_id || null, org_name: at?.org_name || null };
  });
  const by = (a: any, b: any) => (Date.parse(a.since) || 0) - (Date.parse(b.since) || 0);
  return { success: true, ready: true, waiting: view.filter((q: any) => q.state === 'open').sort(by), answered: view.filter((q: any) => q.state !== 'open').sort((a: any, b: any) => by(b, a)) };
}

// journey-guard: سؤال بعينه لا يفتح إلا لمستشار صاحبه (myParticipantIds)، وفعل xp لا يبلغه غير المعتمد
async function rootFor(e: any, id: unknown) {
  if (!isUuid(id)) throw refuse('notFound', 404);
  const row = await read(db.from(QUESTIONS_TABLE).select(`${QUESTION_COLS}, participants(id, email, full_name, is_demo, is_test, work_scope, status, organization_id)`).eq('id', String(id)).is('parent_id', null).maybeSingle());
  if (!row || row.participants?.is_demo || !(await myParticipantIds(e.id)).includes(row.participant_id)) throw refuse('notFound', 404);
  return row;
}

export async function expertAnswer(e: any, b: Body) {
  const text = asText(b.text, REPLY_MAX, 3);
  const root = await rootFor(e, b.id);
  if (root.status === 'closed') throw new Fail(T.xp.closed, 409, 'closed');
  const thread = await threadOf(root.id);
  const last = thread[thread.length - 1];
  // إعادة الإرسال بعد انقطاع: الرد نفسه وهو آخر ما في السؤال لا يُكرَّر ولا يُبرَد به ثانية
  const again = last?.author_kind === 'staff' && last.body === text;
  if (!again && thread.length >= THREAD_CAP) throw refuse('rate', 429);
  const now = new Date().toISOString();
  if (!again) await read(db.from(QUESTIONS_TABLE).insert({ participant_id: root.participant_id, parent_id: root.id, author_kind: 'staff', author_ref: e.email, body: text }).select('id').single());
  if (!again || root.status === 'open') await read(db.from(QUESTIONS_TABLE).update({ status: 'answered', updated_at: now, seen_at: null }).eq('id', root.id).neq('status', 'closed').select('id'));
  if (!again) {
    await audit('expert', e.email, 'book_question.answer', QUESTIONS_TABLE, root.id);
    await resolveNotes(bookQuestionRef(root.id));
    const p = root.participants;
    mailLater(sendMail(p.email, T.mailSubject, mailShell(`أهلًا ${firstName(p.full_name)}`, mailText(bdi(T.mailText(e.full_name, root.chapter_title))) + mailButton(`${SITES.leaders}/?tab=handbook&note=${root.id}`, T.mailButton)), [],
      { category: 'experts', topic: 'book-answer', noteRef: bookQuestionRef(root.id) }), 'book question reply');
  }
  return expertList(e);
}

/** القسم الذي فيه المقطع، كما يقرؤه صاحب السؤال بمستواه: ليفهم الخبير سياقه ولو لم يكن الكتاب عنده */
export async function expertPlace(e: any, b: Body) {
  const root = await rootFor(e, b.id);
  const m = root.module_id ? await read(db.from('handbook_modules').select('*').eq('id', root.module_id).maybeSingle()) : null;
  if (!m) return { success: true, chapter: root.chapter_title, section: root.section_key || '', md: '' };
  const levels = await approvedLevels(root.participants);
  const md = filterHandbookMd(withBridges(m), levels[m.dimension], root.participants.work_scope, levels);
  const s = bookSections(md).find((x: any) => x.key === root.section_key);
  return { success: true, chapter: m.title_ar, section: root.section_key || '', md: s ? s.parts.map((x: any) => x.md).join('\n\n') : md };
}

/** للنظرة: السؤال وسلسلته بعد فحص نطاق القارئ عند من يستدعيها */
export async function questionForScope(id: string) {
  const q: any = await viewOne(id, 'staff');
  if (!q) throw refuse('notFound', 404);
  return { quote: q.quote, chapter: q.chapter_title, thread: q.thread.map((m: any) => ({ id: m.id, staff: m.staff, text: m.text })) };
}
