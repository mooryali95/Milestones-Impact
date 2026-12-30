// ════════════════════════════════════════════════════════════════
// المساعد يجيب مما نعرفه، المرحلة 3: بطاقات الإجابة وإدارتها (تصور 2026-11-30، قرار المالك)
// ════════════════════════════════════════════════════════════════
// البطاقة مرجع إلى قسم في الكتاب لا نص جواب (guide-bank.js). هنا القاعدة: البطاقات المنشورة لسؤال المشارك (مخزنة دقيقة)،
// وبناء الجواب من القسم حيًا بمستوى المشارك ونطاقه، وإدارة المدير: الحفظ مسودة، والنشر نسخة ببصمة القسم ومن اعتمد ومتى،
// والإيقاف، والبذر من حالات «يجيب» في التقييم مسودات لا تُنشر آليًا. تغير القسم بعد النشر يُخفي الخلاصة ويعلّم البطاقة
// «تحتاج مراجعة» وتعمل بالفقرة، وغيابه يوقفها عن المشارك ويعلّمها «مرجع مفقود». لا عمود يربط بطاقة بمشارك.
import { audit, db, Fail } from './core.ts';
import { hasSecondFactor } from '../_shared/second_factor.js';
import type { Admin } from './admin.ts';
import { requireAgentRead } from './agent-admin.ts';
import { filterHandbookMd, handbookModulesFor, quizFor } from './logic.js';
import { quizLeak } from './guide.js';
import { headingsOf } from './master-book.js';
import { sectionSource } from './book-proposals.js';
import { approvedLevels } from './participant.ts';
import { CARD_STATUS_AR, cardAnswer, checkCard, publishProblem, seedDrafts } from './guide-bank.js';
import { guideUnanswered } from './guide.ts';
import CASES from './guide-eval/cases.json' with { type: 'json' };

type Body = Record<string, any>;
const missingTable = (e: any) => e && (e.code === '42P01' || e.code === 'PGRST205' || /guide_answer/.test(String(e.message || '')));
const LEVELS = ['beginner', 'intermediate', 'advanced'];

/** بصمة القسم الخام (بوسوم مستوياته) كما في الباب الآن، أو null إن لم يوجد */
export async function sectionHash(md: string | null | undefined, key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  const raw = sectionSource(md, key);
  if (raw == null) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const sectionKeys = (md: string) => headingsOf(md).filter((h: any) => h.level === 2).map((h: any) => h.key);

// ── سؤال المشارك: البطاقات المنشورة بنسختها المعتمدة، تُخزن دقيقة كمرجع البرنامج ──
let cache: { at: number; value: any[] } | null = null;
export const resetCards = () => { cache = null; };
export async function cardsNow(): Promise<any[]> {
  if (cache && Date.now() - cache.at < 60e3) return cache.value;
  const { data, error } = await db.from('guide_answers').select('id, status, published_version_id, guide_answer_versions!guide_answer_versions_answer_id_fkey(id, title_ar, phrasings, must_terms, module_id, section, summary_ar, source_hash)')
    .eq('status', 'published').then((r: any) => r, (e: any) => ({ data: null, error: e }));
  if (error) {
    if (!missingTable(error)) console.error('guide cards', error.code || 'error');
    return cache?.value || [];
  }
  const value = (data || []).map((c: any) => {
    const v = (c.guide_answer_versions || []).find((x: any) => x.id === c.published_version_id);
    return v ? { id: c.id, version_id: v.id, title_ar: v.title_ar, phrasings: v.phrasings || [], must_terms: v.must_terms || [], module_id: v.module_id, section: v.section, summary_ar: v.summary_ar, source_hash: v.source_hash } : null;
  }).filter(Boolean);
  cache = { at: Date.now(), value };
  return value;
}

/** جواب البطاقة لصاحب الجلسة: الباب من كتابه وحده، والقسم حي بمستواه ونطاقه. null إن لم يخصه الباب أو فُقد القسم أو فرغ */
export async function cardReply(p: any, card: any) {
  const levels = await approvedLevels(p);
  const { data: m } = await db.from('handbook_modules').select('id, dimension, chapter_key, min_level, title_ar, body_md, quiz_md').eq('id', card.module_id).maybeSingle();
  if (!m || !handbookModulesFor([m], levels).length) return null;
  const raw = sectionSource(m.body_md, card.section);
  if (raw == null) return null;
  const level = (levels as any)[m.dimension];
  const section = filterHandbookMd(raw, level, p.work_scope);
  const fresh = (await sectionHash(m.body_md, card.section)) === card.source_hash;
  const heading = String(card.section).replace(/ · .*$/, '').replace(/ \(\d+\)$/, '');
  const a = cardAnswer(card, { chapter: m.title_ar, heading, section, fresh, quiz: quizFor(m.quiz_md, level, p.work_scope) });
  // ref: موضع القسم في كتاب المشارك ليفتحه سطر المصدر في الواجهة (المرحلة 4)، بلا نص منه
  return a ? { ...a, ref: { dimension: m.dimension, chapter_key: (m as any).chapter_key || null, chapter: m.title_ar, section: heading } } : null;
}

// ── الإدارة ──
async function modules() {
  const { data } = await db.from('handbook_modules').select('id, dimension, chapter_key, sort, title_ar, body_md, quiz_md').order('sort');
  return (data || []) as any[];
}
const quizAll = (m: any) => LEVELS.flatMap((l) => quizFor(m?.quiz_md, l, 'portfolio'));

/** حال البطاقة للمدير: «مرجع مفقود» إن غاب القسم، و«تحتاج مراجعة» إن تغير بعد آخر نشر */
async function health(c: any, v: any, mods: Map<string, any>) {
  const ref = v || c;
  if (!ref?.module_id || !ref?.section) return { missing: false, stale: false };
  const m = mods.get(ref.module_id);
  const h = m ? await sectionHash(m.body_md, ref.section) : null;
  if (!h) return { missing: true, stale: false };
  return { missing: false, stale: !!v && h !== v.source_hash };
}

export async function list(a: Admin) {
  requireAgentRead(a);
  const { data, error } = await db.from('guide_answers').select('*, guide_answer_versions!guide_answer_versions_answer_id_fkey(id, version, title_ar, summary_ar, module_id, section, source_hash, approved_by, approved_at)').order('id');
  if (error) { if (missingTable(error)) return { success: true, ready: false, cards: [], modules: [], can_write: false }; throw error; }
  const mods = await modules();
  const byId = new Map(mods.map((m) => [m.id, m]));
  const cards = await Promise.all((data || []).map(async (c: any) => {
    const versions = (c.guide_answer_versions || []).sort((x: any, y: any) => y.version - x.version);
    const live = versions.find((v: any) => v.id === c.published_version_id) || null;
    const h = await health(c, live, byId);
    const { guide_answer_versions: _v, ...rest } = c;
    return { ...rest, status_ar: CARD_STATUS_AR[c.status as keyof typeof CARD_STATUS_AR], live, versions: versions.length, ...h,
      // تعديلات بعد آخر نشر: المنشور يبقى كما اعتُمد حتى يُعاد نشرها
      dirty: !!live && (live.title_ar !== c.title_ar || (live.summary_ar || null) !== (c.summary_ar || null) || live.module_id !== c.module_id || live.section !== c.section || new Date(c.updated_at) > new Date(live.approved_at)) };
  }));
  return {
    success: true, ready: true, cards, can_write: a.role === 'super_admin' && hasSecondFactor(a.method),
    modules: mods.map((m) => ({ id: m.id, dimension: m.dimension, chapter_key: m.chapter_key, title_ar: m.title_ar, sections: sectionKeys(m.body_md) })),
    seedable: seedDrafts((CASES as any).cases, (data || []).map((c: any) => c.seed).filter(Boolean)).length,
  };
}

/** الحفظ مسودة دائمًا للحقول: المنشور يبقى بنسخته حتى يُعاد النشر. quizLeak على العنوان والصيغ والخلاصة عند الحفظ */
export async function save(a: Admin, b: Body) {
  const r = checkCard(b);
  if ('error' in r) throw new Fail(r.error, 400);
  const card = r.card;
  if (card.module_id || card.section) {
    const m = card.module_id ? (await db.from('handbook_modules').select('id, body_md, quiz_md').eq('id', card.module_id).maybeSingle()).data : null;
    if (!m) throw new Fail('الباب غير موجود', 400);
    if (card.section && !sectionKeys(m.body_md).includes(card.section)) throw new Fail('القسم غير موجود في الباب', 400);
    if (quizLeak([card.title_ar, ...card.phrasings, card.summary_ar || ''].join('\n'), quizAll(m))) throw new Fail('في البطاقة ما يكشف إجابة من اختبار الباب، فعدّلها', 400, 'quiz_leak');
  }
  const row = { ...card, updated_at: new Date().toISOString(), updated_by: a.email };
  const id = Number(b.id) || null;
  const q = id ? db.from('guide_answers').update(row).eq('id', id) : db.from('guide_answers').insert(row);
  const { data, error } = await q.select('id').single();
  if (error) { if (missingTable(error)) throw new Fail('لم يُرحَّل جدول البطاقات بعد', 409, 'not_migrated'); throw error; }
  await audit('admin', a.email, id ? 'guide.answer-edit' : 'guide.answer-create', 'guide_answers', String(data.id), null, { section: card.section });
  return { success: true, id: data.id };
}

/** النشر: نسخة جديدة ببصمة القسم الحالية ومن اعتمد، والبطاقة منشورة بها. لا نشر لمرجع مفقود ولا لما يكشف الاختبار */
export async function publish(a: Admin, b: Body) {
  const id = Number(b.id);
  const { data: c } = await db.from('guide_answers').select('*').eq('id', id).maybeSingle();
  if (!c) throw new Fail('البطاقة غير موجودة', 404);
  const m = c.module_id ? (await db.from('handbook_modules').select('id, body_md, quiz_md').eq('id', c.module_id).maybeSingle()).data : null;
  const hash = m ? await sectionHash(m.body_md, c.section) : null;
  const problem = publishProblem(c, !!hash);
  if (problem) throw new Fail(problem, 400);
  if (quizLeak([c.title_ar, ...(c.phrasings || []), c.summary_ar || '', sectionSource(m?.body_md, c.section) || ''].join('\n'), quizAll(m))) {
    throw new Fail('القسم أو البطاقة يكشف إجابة من اختبار الباب، فلا تُنشر', 400, 'quiz_leak');
  }
  const { data: last } = await db.from('guide_answer_versions').select('version').eq('answer_id', id).order('version', { ascending: false }).limit(1).maybeSingle();
  const version = Number(last?.version || 0) + 1;
  const { data: v, error } = await db.from('guide_answer_versions').insert({
    answer_id: id, version, title_ar: c.title_ar, phrasings: c.phrasings || [], must_terms: c.must_terms || [], module_id: c.module_id, section: c.section,
    summary_ar: c.summary_ar || null, source_hash: hash, approved_by: a.email,
  }).select('id').single();
  if (error) throw error;
  const { error: ue } = await db.from('guide_answers').update({ status: 'published', published_version_id: v.id }).eq('id', id);
  if (ue) throw ue;
  resetCards();
  await audit('admin', a.email, 'guide.answer-publish', 'guide_answers', String(id), null, { version, version_id: v.id });
  return { success: true, version, version_id: v.id };
}

/** الإيقاف والاستئناف والعودة مسودة. الاستئناف يحتاج نسخة منشورة ومرجعًا قائمًا */
export async function setStatus(a: Admin, b: Body) {
  const id = Number(b.id);
  const to = String(b.status || '');
  if (!['draft', 'paused', 'published'].includes(to)) throw new Fail('حالة غير معروفة', 400);
  const { data: c } = await db.from('guide_answers').select('id, status, published_version_id, guide_answer_versions!guide_answer_versions_answer_id_fkey(id, module_id, section)').eq('id', id).maybeSingle();
  if (!c) throw new Fail('البطاقة غير موجودة', 404);
  if (to === 'published') {
    const v = (c.guide_answer_versions || []).find((x: any) => x.id === c.published_version_id);
    if (!v) throw new Fail('لا نسخة منشورة لها بعد، فانشرها', 400);
    const m = (await db.from('handbook_modules').select('body_md').eq('id', v.module_id).maybeSingle()).data;
    if (!(await sectionHash(m?.body_md, v.section))) throw new Fail('مرجع مفقود: القسم غير موجود في الباب الآن', 400);
  }
  const { error } = await db.from('guide_answers').update({ status: to }).eq('id', id);
  if (error) throw error;
  resetCards();
  await audit('admin', a.email, 'guide.answer-status', 'guide_answers', String(id), { status: c.status }, { status: to });
  return { success: true, status: to };
}

/** البذر: مسودة لكل حالة «يجيب» في التقييم لم تُبذر بعد، بالباب من الإطار والباب. لا تُنشر ولا يُختار لها قسم آليًا */
export async function seed(a: Admin) {
  const { data: have, error } = await db.from('guide_answers').select('seed').not('seed', 'is', null);
  if (error) { if (missingTable(error)) throw new Fail('لم يُرحَّل جدول البطاقات بعد', 409, 'not_migrated'); throw error; }
  const drafts = seedDrafts((CASES as any).cases, (have || []).map((r: any) => r.seed));
  if (!drafts.length) return { success: true, added: 0 };
  const mods = await modules();
  const rows = drafts.map((d: any) => ({
    seed: d.seed, status: 'draft', title_ar: d.title_ar, phrasings: d.phrasings, must_terms: d.must_terms, summary_ar: d.summary_ar,
    module_id: mods.find((m) => m.dimension === d.dimension && m.chapter_key === d.chapter_key)?.id || null, section: null, updated_by: a.email,
  }));
  const { error: ie } = await db.from('guide_answers').insert(rows);
  if (ie) throw ie;
  await audit('admin', a.email, 'guide.answer-seed', 'guide_answers', null, null, { added: rows.length });
  return { success: true, added: rows.length };
}

// ── المرحلة 5: «أسئلة بلا إجابة» والتوفير. التجميع في guide.ts (guideUnanswered) فلا يخرج منه نص سؤال إلا مطبّعًا مجمّعًا
// سأله UNANSWERED_MIN مشاركين مختلفين فأكثر، ولا جدول جديد يربط سؤالًا بأحد ──
export async function unanswered(a: Admin) {
  requireAgentRead(a);
  return { success: true, ...(await guideUnanswered(30)) };
}
