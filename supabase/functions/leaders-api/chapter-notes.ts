// سلسلة ملاحظات فصل وثيقة المبادرة (المرحلة 7، قرار المالك 2026-12-15: المشارك يرد). المنطق الخالص في chapter-threads.js.
// متسامح مع غياب الجدول قبل ترحيل 20261216100000: القراءة من feedback_ar وحده (fallbackThread)، وكتابة رسالة الفريق تمر بلا سلسلة
// كما كانت، والرد و«تمت» يُردان 409 threads_unavailable فتُخفيهما الواجهة.
// البريد: رسالة الفريق تمر ببريد «ملاحظة على نموذجك» القائم (reviewSubmissionBy)، ورد المشارك إشعار في صندوق المستشار بلا بريد.
import { audit, db, Fail, notify, resolveNotes } from './core.ts';
import { chapterNoteOnly } from './model-review.js';
import { CAPSTONE_LOCKED } from './participant.ts';
import { staffPeople } from './staff-people.ts';
import { CHAPTER_THREAD_AR } from './labels.js';
import { CHAPTER_NOTE_COLS, CHAPTER_NOTES_TABLE as T, CHAPTER_STAFF_MAX, cleanBody, collapseRace, fallbackThread, lastOpenStaff, openRootOf, reconcile, replyBlock, replyRate, threadsMissing, threadsView, visibleThread, WITHDRAWN_PREFIX } from './chapter-threads.js';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
export const chapterReplyRef = (subId: string) => `chapter-reply:${subId}`;
const unavailable = () => new Fail(CHAPTER_THREAD_AR.unavailable, 409, 'threads_unavailable');

/**
 * رسالة الفريق على فصل (من reviewSubmissionBy بعد حفظ feedback_ar): رد على الجذر المفتوح الأحدث، وإلا جذر جديد.
 * متسامح: غياب الجدول أو تعذّر الكتابة لا يرد حفظ الملاحظة، فـfeedback_ar يحملها كما كان
 */
export async function staffMessage(subId: string, participantId: string, email: string, as: string, body: string) {
  try {
    // بسقف feedback_ar نفسه (4000)، فلا تُقص رسالة الفريق عما حُفظ في الملاحظة
    const c = cleanBody(body, CHAPTER_STAFF_MAX);
    if (c.error) return false;
    const { data: sub } = await db.from('model_submissions').select('id, learning_models(key, capstone_sort)').eq('id', subId).maybeSingle();
    if (!sub || !chapterNoteOnly((sub as any).learning_models)) return false;
    const { data: rows, error } = await db.from(T).select('id, parent_id, status, created_at, author_kind, body').eq('submission_id', subId);
    if (error) { if (!threadsMissing(error)) console.error('chapter thread read:', error.message); return false; }
    // إعادة حفظ التقييم بالملاحظة نفسها لا تكرر الرسالة: آخر رسالة من الفريق بالنص نفسه في الملاحظة المفتوحة وحدها،
    // فإعادة طرح المسألة نفسها بعد «تمت» ملاحظة جديدة
    const lastStaff = lastOpenStaff(rows || []) as any;
    if (lastStaff && String(lastStaff.body).trim() === c.body) return false;
    const root = openRootOf(rows || []);
    const ins = await db.from(T).insert({ participant_id: participantId, submission_id: subId, parent_id: root?.id || null, author_kind: 'staff', author_ref: email || 'unknown', author_as: as === 'admin' ? 'admin' : 'expert', body: c.body, status: 'open' }).select('id, created_at').single();
    if (ins.error) { console.error('chapter thread write:', ins.error.message); return false; }
    // حفظ متزامن (نقرتان أو مدير ومستشار معًا): يُعاد القراءة بعد الكتابة، فالنص المكرر يُحذف والجذر الثاني يصير ردًا على الأقدم
    const mine = { id: (ins.data as any).id, parent_id: root?.id || null, author_kind: 'staff', body: c.body, created_at: (ins.data as any).created_at || null, status: 'open' };
    const again = await db.from(T).select('id, parent_id, status, created_at, author_kind, body').eq('submission_id', subId);
    const race = again.error ? null : collapseRace(again.data || [], { ...mine, created_at: ((again.data || []) as any[]).find((r) => r.id === mine.id)?.created_at ?? mine.created_at });
    if (again.error) console.error('chapter thread race read:', again.error.message);
    // الحذف والتحويل يُتحقق منهما: تعذّر عابر يُعاد مرة، فلا تبقى رسالتان متطابقتان أمام المشارك
    const retry = async (what: string, run: () => PromiseLike<{ error: any }>) => {
      let r = await run();
      if (r.error) r = await run();
      if (r.error) console.error(`chapter thread race ${what}:`, r.error.message || r.error);
      return !r.error;
    };
    if (race?.drop) { await retry('drop', () => db.from(T).delete().eq('id', mine.id)); return false; }
    if (race?.reparent) await retry('reparent', () => db.from(T).update({ parent_id: race.reparent }).eq('id', mine.id));
    await audit(as === 'admin' ? 'admin' : 'expert', email, root || race?.reparent ? 'chapter_note.reply' : 'chapter_note.open', 'chapter_notes', (ins.data as any).id, null, { submission_id: subId, as: as === 'admin' ? 'admin' : 'expert' });
    // رسالة الفريق جواب على رد المشارك: يُغلق «رد مشاركك» في صندوق المستشار
    await resolveNotes(chapterReplyRef(subId));
    return true;
  } catch (e) { console.error('chapter thread:', (e as Error)?.message || e); return false; }
}

/**
 * حذف ملاحظة الفصل من الإدارة (feedback فارغ): الملاحظات المفتوحة تُغلق «تمت» بسجل، فلا يرى المشارك ملاحظة حُذفت.
 * الصفوف تبقى (ما رد عليه المشارك جزء من سلسلته)، والعرض يُخفي ما لا رد له (visibleThread). متسامح قبل الترحيل
 */
export async function withdrawStaff(subId: string, email: string, as: string) {
  try {
    const { data, error } = await db.from(T).update({ status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: `${WITHDRAWN_PREFIX}${email || ''}` })
      .eq('submission_id', subId).is('parent_id', null).eq('status', 'open').select('id');
    if (error) { if (!threadsMissing(error)) console.error('chapter thread withdraw:', error.message); return false; }
    for (const r of (data || []) as any[]) await audit(as === 'admin' ? 'admin' : 'expert', email, 'chapter_note.withdraw', 'chapter_notes', r.id, { status: 'open' }, { status: 'resolved', submission_id: subId });
    await resolveNotes(chapterReplyRef(subId));
    return true;
  } catch (e) { console.error('chapter thread withdraw:', (e as Error)?.message || e); return false; }
}

/**
 * سلاسل تسليمات الفصول لقارئ واحد. subs: { id, feedback_ar, reviewed_at }، viewer: participant | staff.
 * ready=false قبل الترحيل: كل فصل بملاحظته الواحدة (fallbackThread) ولا رد ولا «تمت»
 */
// subs[i].as: صفة كاتب feedback_ar إن عُرفت (note_by من السجل)، لعرض الملاحظة التي لا صف لها بصفة كاتبها
export async function threadsFor(subs: any[], opts: { viewer: 'participant' | 'staff'; me?: string | null }): Promise<{ ready: boolean; by: Map<string, any[]> }> {
  const ids = subs.map((s) => s?.id).filter(Boolean).map(String);
  const fallback = () => new Map(subs.filter((s) => s?.id).map((s) => [String(s.id), fallbackThread(s, s.as || null)]));
  if (!ids.length) return { ready: true, by: new Map() };
  const { data, error } = await db.from(T).select(CHAPTER_NOTE_COLS).in('submission_id', ids).order('created_at', { ascending: true }).limit(2000);
  if (error) { if (!threadsMissing(error)) console.error('chapter threads:', error.message); return { ready: false, by: fallback() }; }
  const rows = (data || []) as any[];
  const emails = opts.viewer === 'staff' ? [...new Set(rows.map((r) => r.author_ref).filter(Boolean).map((x: string) => x.toLowerCase()))] as string[] : [];
  const people = emails.length ? await staffPeople(emails).catch(() => new Map()) : new Map();
  const view = threadsView(rows, { viewer: opts.viewer, people, me: opts.me || null });
  const by = new Map<string, any[]>();
  // كل تسليم يُوفَّق مع feedback_ar: ملاحظة بلا صف (قبل التعبئة، أو تعذّرت كتابتها، أو كتبها مسار آخر) تُعرض كما هي،
  // وملاحظة حُذفت لا تُعرض ما لم يرد عليها المشارك
  for (const s of subs) {
    if (!s?.id) continue;
    const k = String(s.id);
    const mine = rows.filter((r) => String(r.submission_id) === k);
    const t = visibleThread(reconcile(view.get(k) || [], mine, s, s.as || null), s);
    if (t.length) by.set(k, t);
  }
  return { ready: true, by };
}

/** يُلحق thread وthreads_ready بكل فصل له sub_id، ويبقى note (feedback_ar) كما هو */
export async function withThreads(views: any[], subs: any[], opts: { viewer: 'participant' | 'staff'; me?: string | null }) {
  // صفة كاتب الملاحظة من السجل (note_by في صفحة الإدارة) لعرض ما لا صف له
  const asOf = new Map(views.filter((v: any) => v?.sub_id && v.note_by?.kind).map((v: any) => [String(v.sub_id), v.note_by.kind === 'admin' ? 'admin' : 'expert']));
  const chapterSubs = subs.filter((s) => s?.id).map((s) => ({ ...s, as: asOf.get(String(s.id)) || null }));
  if (!chapterSubs.length) return views;
  const t = await threadsFor(chapterSubs, opts).catch(() => ({ ready: false, by: new Map() }));
  return views.map((v: any) => (v.sub_id && v.chapter_note !== false ? { ...v, thread: t.by.get(String(v.sub_id)) || [], threads_ready: t.ready } : v));
}

async function rootById(id: string) {
  if (!isUuid(id)) throw new Fail(CHAPTER_THREAD_AR.notFound, 404, 'not_found');
  const { data, error } = await db.from(T).select('id, participant_id, submission_id, parent_id, status').eq('id', id).maybeSingle();
  if (error) { if (threadsMissing(error)) throw unavailable(); throw new Fail('تعذّر قراءة الملاحظة الآن، حاول بعد قليل', 503, 'busy'); }
  if (!data) throw new Fail(CHAPTER_THREAD_AR.notFound, 404, 'not_found');
  return data as any;
}

/** «تمت» أو «أعد فتحها» للجذر. guard يتحقق من صلاحية القارئ على التسليم (الإدارة بإذن الكتابة، والمستشار بحراس review) */
export async function setState(actor: 'admin' | 'expert', email: string, b: Body, guard: (subId: string) => Promise<void>) {
  const root = await rootById(String(b.note_id || ''));
  if (root.parent_id) throw new Fail(CHAPTER_THREAD_AR.notFound, 404, 'not_found');
  await guard(String(root.submission_id));
  const resolve = b.state === 'resolved';
  if ((root.status === 'resolved') === resolve) return { success: true, status: root.status, submission_id: root.submission_id };
  const patch = resolve ? { status: 'resolved', resolved_at: new Date().toISOString(), resolved_by: email } : { status: 'open', resolved_at: null, resolved_by: null };
  const { error } = await db.from(T).update(patch).eq('id', root.id).is('parent_id', null);
  if (error) throw new Fail('تعذّر حفظ حالة الملاحظة الآن، حاول بعد قليل', 503, 'busy');
  await audit(actor, email, resolve ? 'chapter_note.resolve' : 'chapter_note.reopen', 'chapter_notes', root.id, { status: root.status }, { status: patch.status, submission_id: root.submission_id });
  if (resolve) await resolveNotes(chapterReplyRef(String(root.submission_id)));
  return { success: true, status: patch.status, submission_id: root.submission_id };
}

/** حارس الإدارة: الملاحظة على فصل من الوثيقة غير البطاقة، كما يفرض reviewSubmissionBy */
export async function chapterGuard(subId: string) {
  const { data } = await db.from('model_submissions').select('id, learning_models(key, capstone_sort)').eq('id', subId).maybeSingle();
  if (!data || !chapterNoteOnly((data as any).learning_models)) throw new Fail(CHAPTER_THREAD_AR.notFound, 404, 'not_found');
}

/** رد المشارك على ملاحظة مفتوحة في فصل من وثيقته. لا بريد: إشعار في صندوق المستشار وحده (ولا أحد بلا مستشار، فيراه الفريق في الصفحة) */
export async function participantReply(p: any, b: Body) {
  const c = cleanBody(b.body);
  if (c.error) throw new Fail((CHAPTER_THREAD_AR as any)[c.error], 400, c.error);
  const root = await rootById(String(b.note_id || ''));
  const { data: doc } = await db.from('capstones').select('status').eq('participant_id', p.id).maybeSingle();
  const why = replyBlock(root, p.id, (doc as any)?.status || null, CAPSTONE_LOCKED);
  if (why) throw new Fail((CHAPTER_THREAD_AR as any)[why], why === 'notFound' ? 404 : 409, why);
  const { data: sub } = await db.from('model_submissions').select('id, learning_models(title_ar, key, capstone_sort)').eq('id', root.submission_id).maybeSingle();
  if (!sub || !chapterNoteOnly((sub as any).learning_models)) throw new Fail(CHAPTER_THREAD_AR.notFound, 404, 'notFound');
  // حد الردود: 5 في 10 دقائق و50 على الملاحظة الواحدة، فلا تنمو السلسلة بلا حد (ولا تغمر قراءة الفريق)
  const { data: mine, error: rateErr } = await db.from(T).select('created_at').eq('parent_id', root.id).eq('author_kind', 'participant').limit(200);
  if (rateErr) { if (threadsMissing(rateErr)) throw unavailable(); throw new Fail('تعذّر حفظ ردك الآن، حاول بعد قليل', 503, 'busy'); }
  if (replyRate(mine || [])) throw new Fail(CHAPTER_THREAD_AR.rateLimited, 429, 'rate_limited');
  const ins = await db.from(T).insert({ participant_id: p.id, submission_id: root.submission_id, parent_id: root.id, author_kind: 'participant', author_ref: null, author_as: null, body: c.body, status: 'open' }).select('id, created_at').single();
  if (ins.error) { if (threadsMissing(ins.error)) throw unavailable(); throw new Fail('تعذّر حفظ ردك الآن، حاول بعد قليل', 503, 'busy'); }
  await audit('participant', null, 'chapter_note.participant_reply', 'chapter_notes', (ins.data as any).id, null, { submission_id: root.submission_id, root: root.id });
  if (!p.is_demo) {
    try {
      const { advisorOf } = await import('./advisor.ts');
      const adv = await advisorOf(p);
      if (adv?.id) {
        const { esc } = await import('../_shared/mail.ts');
        const ref = chapterReplyRef(String(root.submission_id));
        // إشعار واحد قائم لكل فصل: الأقدم غير المقروء يُغلق قبل الجديد
        await resolveNotes(ref, { kind: 'expert', id: adv.id });
        await notify({ subject: CHAPTER_THREAD_AR.notifySubject(p.full_name || null), html: `<p>${esc(CHAPTER_THREAD_AR.notifyBody(p.full_name || null, (sub as any).learning_models?.title_ar))}</p>`,
          category: 'expert_work', ref, recipient: { kind: 'expert', id: adv.id }, about: p.id, mail: false });
      } else if (!p.is_test) {
        // لا مستشار ولا مشرف افتراضي (ولا حساب اختبار، فلا يُعدّ): سطر تدقيق تعدّه صحة المنصة «ردود بلا مستلم» (ops-health.js)، بلا نص الرد
        const { UNROUTED_REPLY_ACTION } = await import('./ops-health.js');
        await audit('system', null, UNROUTED_REPLY_ACTION, 'chapter_notes', (ins.data as any).id, null, { submission_id: root.submission_id });
      }
    } catch (e) { console.error('chapter reply note:', (e as Error)?.message || e); }
  }
  return { success: true, id: (ins.data as any).id };
}
