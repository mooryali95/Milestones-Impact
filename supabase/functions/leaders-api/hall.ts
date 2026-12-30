// ════════════════════════════════════════════════════════════════
// القاعة الحية على الخادم: الجلسة، والحضور، والتقسيم، والجولات، والكشف
// ════════════════════════════════════════════════════════════════
// التزامن بالسؤال الخفيف: كل تغيير يرفع version، والجهاز يرسل رقمه فيُرد عليه
// «لا جديد» بقراءة واحدة، أو بالحالة كاملة حين تتغير. الحضور يتجدد مع كل سؤال.
import { audit, db, Fail, must } from './core.ts';
import { answersClosed, answerSeconds, assignTables, hallAttendance, HALL_TEAMS, hallView, inSession, nextLeader, splitTeams, HALL_PRESENT_SECONDS } from './hall.js';
import { katonPoints } from './katon.js';
import { checkinOpen, inProgram, isUndated } from './logic.js';
import { cohortMembers, cohortOf } from './programs.ts';
import type { Actor } from './admin.ts';
import { features } from './features.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const SESSION_COLS = '*';

async function openSession(cohortId: string) {
  return (await db.from('hall_sessions').select(SESSION_COLS).eq('cohort_id', cohortId).neq('stage', 'closed').maybeSingle()).data as any;
}
// دفعة من هذه الدفعات فيها قاعة قائمة الآن، أو null: لوحة الخبير تعرف بها فلا تسأل عن القاعة ما دام مقطعها مطويًا ولا قاعة
export async function liveCohort(cohortIds: string[]): Promise<string | null> {
  if (!cohortIds.length) return null;
  const rows = must(await db.from('hall_sessions').select('cohort_id').in('cohort_id', cohortIds).neq('stage', 'closed').limit(1)) as any[];
  return rows?.[0]?.cohort_id || null;
}
// رفع الإصدار ذري: الكتابة مشروطة بالرقم المقروء، فتغييران متزامنان لا يأخذان الرقم نفسه (كان الثاني يكتب الرقم
// نفسه فيبقى جهاز سأل بينهما على حالة قديمة يظنها الأحدث). من سُبق يعيد القراءة ويحاول، كما يكشفه hall-load.mjs
const BUMP_TRIES = 12;
async function bump(id: string, patch: Body = {}) {
  // phase_ends_at يأتي بالترحيل 20261110130000 (deploy-gate: tolerant): قبله تُكتب الحالة بلا المؤقت فتعمل القاعة بلا عدّ
  let body = patch;
  for (let i = 0; i < BUMP_TRIES; i += 1) {
    const cur = must(await db.from('hall_sessions').select('version').eq('id', id).single()) as any;
    const res = await db.from('hall_sessions').update({ ...body, version: cur.version + 1 }).eq('id', id).eq('version', cur.version).select(SESSION_COLS);
    if (res.error && 'phase_ends_at' in body) { body = { ...body }; delete body.phase_ends_at; continue; }
    const rows = must(res) as any[];
    if (rows?.length) return rows[0];
    await new Promise((r) => setTimeout(r, 5 + Math.random() * 20 * (i + 1)));
  }
  throw new Fail('القاعة مزدحمة الآن، أعد المحاولة', 409, 'hall_busy');
}

// فرق الدفعة وطاولاتها. table_no يأتي بالترحيل 20261110120000؛ القراءة بـ* والكتابة بمحاولة ثانية بلا العمود،
// فتعمل الدالة قبل الترحيل (الطاولات تُشتق ولا تُحفظ) وبعده (deploy-gate: tolerant).
// الفريق محفوظ للدفعة لا للجلسة: roles وtables ما كُتب في هذه الجلسة، وprevious ما بقي من جلسة قبلها (يراه الخبير وحده)
async function seats(session: any) {
  const all = ((await db.from('cohort_roles').select('*').eq('cohort_id', session.cohort_id)).data || []) as any[];
  const rows = all.filter((r) => inSession(session, r.updated_at));
  const old = all.filter((r) => !inSession(session, r.updated_at));
  return {
    previous: Object.fromEntries(old.map((r) => [r.participant_id, r.team])) as Record<string, string>,
    roles: Object.fromEntries(rows.map((r) => [r.participant_id, r.team])) as Record<string, string>,
    tables: Object.fromEntries(rows.filter((r) => r.table_no).map((r) => [r.participant_id, r.table_no])) as Record<string, number>,
  };
}
async function saveSeats(cohortId: string, roles: Record<string, string>, tables: Record<string, number>, only?: string[]) {
  const now = new Date().toISOString();
  const ids = only || Object.keys(roles);
  if (!ids.length) return;
  const rows = ids.map((participant_id) => ({ cohort_id: cohortId, participant_id, team: roles[participant_id], table_no: tables[participant_id] ?? null, updated_at: now }));
  // demo-member-exempt: المعرّفات من hallMembers (cohortMembers بقاعدة listed) أو ممن دخل القاعة، والحساب التجريبي لا يدخلها (hallCohortOf)
  const { error } = await db.from('cohort_roles').upsert(rows);
  // demo-member-exempt: المحاولة الثانية للصفوف نفسها بلا عمود الطاولة
  if (error) must(await db.from('cohort_roles').upsert(rows.map(({ table_no, ...r }) => r)));
}
// يضع مشاركًا في فريق (ويُلحقه بأصغر طاولاته) ويحفظ مقعده وحده
async function seatOne(session: any, participantId: string, team: string) {
  const cur = await seats(session);
  const roles = { ...cur.roles, [participantId]: team };
  const stored = { ...cur.tables };
  delete stored[participantId];
  const tables = assignTables(roles, stored);
  await saveSeats(session.cohort_id, roles, tables, [participantId]);
}
// يُبقي فرق الجلسة السابقة وطاولاتها لهذه الجلسة بتجديد وقتها. الشرط في الكتابة نفسها: من كُتب له فريق في هذه الجلسة،
// ولو من جهاز آخر الآن، لا يمسه. وإن بدأ التقسيم فأرقام الطاولات لهذه الجلسة، والعائد يُلحق بأصغر طاولات فريقه
async function keepSeats(session: any) {
  const cur = await seats(session);
  if (!Object.keys(cur.previous).length) return 0;
  const cohort = must(await db.from('cohorts').select('*').eq('id', session.cohort_id).single());
  const ids = (await hallMembers(cohort)).map((m: any) => m.id).filter((id: string) => cur.previous[id]);
  if (!ids.length) return 0;
  const begun = Object.keys(cur.roles).length > 0;
  const kept = must(await db.from('cohort_roles').update({ updated_at: new Date().toISOString(), ...(begun ? { table_no: null } : {}) })
    .eq('cohort_id', session.cohort_id).in('participant_id', ids).lt('updated_at', session.created_at).select('participant_id')) as any[];
  if (begun && kept?.length) {
    const now = await seats(session);
    await saveSeats(session.cohort_id, now.roles, assignTables(now.roles, now.tables), kept.map((r) => r.participant_id).filter((id) => now.roles[id] && !now.tables[id]));
  }
  return kept?.length || 0;
}

// أعضاء القاعة من cohortMembers، ومنهم من تفتح له بوابة البرنامج وحده (P1-04): رحلة مفتوحة وحالة داخل البرنامج.
// من لم تُفتح رحلته بعد أو انسحب لا يدخلها، فلا يُعرض اسمه على الحاضرين، ولا يُعدّ في فرقها وحضورها
const hallMembers = async (cohort: any) => ((await cohortMembers(cohort)) as any[]).filter((m) => m.opened && inProgram(m.status));

// جلسات الورشة التي يصح أن تنتمي إليها قاعة الدفعة: الفعّالة لدفعتها أو لكل الدفعات، من الأمس إلى أسبوع قادم
async function workshopsFor(cohortId: string) {
  const now = Date.now();
  // optional-exempt: جلسات تُربط بها القاعة: الاختيارية تُفتح لها قاعة كغيرها، وحضورها صف في جدوله يخرجه العدّ بوسم جلسته
  const { data } = await db.from('workshop_sessions').select('id, title_ar, starts_at, ends_at, cohort_id, active')
    .eq('active', true).gte('ends_at', new Date(now - 864e5).toISOString()).lte('starts_at', new Date(now + 7 * 864e5).toISOString()).order('starts_at');
  // غير المؤرخة خارج النافذة أصلًا (مرشحا gte وlte يسقطان الفارغ)، وهذا حارس صريح لها
  return ((data || []) as any[]).filter((w) => !isUndated(w) && (!w.cohort_id || w.cohort_id === cohortId))
    .map((w) => ({ id: w.id, title: w.title_ar, starts_at: w.starts_at, ends_at: w.ends_at, open: checkinOpen(w, now) }));
}
// من يُكتب حضوره لو أُغلقت القاعة الآن: من أجاب أثناءها عن 60% من الجولات المكشوفة
async function attendanceOf(session: any, memberIds: string[]) {
  const revealed = (session.revealed || []) as string[];
  const answers = revealed.length ? ((await db.from('katon_answers').select('participant_id, sentence_id, updated_at').in('sentence_id', revealed)).data || []) : [];
  return hallAttendance(revealed, (answers as any[]).filter((x) => inSession(session, x.updated_at)), memberIds);
}

// ما تشترك فيه كل الأجهزة من حالة القاعة: يُقرأ من القاعدة مرة لكل إصدار ويُشارك بين السائلين.
// كل تغيير يرفع الإصدار فتسأل الأجهزة كلها معًا: كان كل جهاز يعيد القراءة كاملة (تسعة استعلامات في خمسين جهازًا
// لكل إجابة أو يد)، فبلغ عامل الدالة حد زمن المعالج تحت الحمل وسقطت طلبات جارية (سير التكامل 42771852517).
// الآن الطلبات المتزامنة على الإصدار نفسه تنتظر قراءة واحدة. المخزن داخل العامل وحده ولا يُكتب فيه إلا المقروء.
// المدة قصيرة لأن الحضور (last_seen) يتجدد بلا رفع إصدار، ومقياس «حاضر» نافذته HALL_PRESENT_SECONDS.
const SHARED_TTL_MS = 4000;
const SHARED_MAX = 20;
const shared = new Map<string, { version: number; at: number; data: Promise<any> }>();
async function readShared(session: any) {
  const cohort = must(await db.from('cohorts').select('*').eq('id', session.cohort_id).single()) as any;
  const [members, seat, presence, sentence, prog] = await Promise.all([
    hallMembers(cohort),
    seats(session),
    db.from('hall_presence').select('participant_id, last_seen, hand').eq('session_id', session.id),
    session.sentence_id ? db.from('katon_sentences').select('*').eq('id', session.sentence_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from('programs').select('katon_points').eq('id', cohort.program_id).maybeSingle(),
  ]);
  const answers = session.sentence_id
    ? ((await db.from('katon_answers').select('participant_id, sentence_id, choice, verdict, confidence, stances, note, updated_at').eq('sentence_id', session.sentence_id)).data || [])
    : [];
  const topic = session.topic_id ? (await db.from('katon_topics').select('id, title_ar').eq('id', session.topic_id).maybeSingle()).data : null;
  // نص كل جملة يُقرأ مرة مع المشترك، ولا يخرج إلا للخبير (buildState): المشارك لا تصله الجمل القادمة
  const sentences = session.topic_id ? ((await db.from('katon_sentences').select('id, sort, question, text_ar').eq('topic_id', session.topic_id).order('sort')).data || []) : [];
  return {
    cohort, seat, answers, topic, sentences, sentence: (sentence as any).data, presence: presence.data || [],
    // لا مستوى يُكشف للأقران (قرار المالك 2026-11-25): هوية المشارك ملف تعريفه لا مستوى ملخص
    members: members.map(({ levels: _l, ...m }: any) => m),
    points: katonPoints((prog as any).data?.katon_points),
  };
}
function sharedState(session: any) {
  const hit = shared.get(session.id);
  if (hit && hit.version === session.version && Date.now() - hit.at < SHARED_TTL_MS) return hit.data;
  const data = readShared(session);
  shared.set(session.id, { version: session.version, at: Date.now(), data });
  // قراءة فشلت لا تبقى في المخزن فيرثها من بعدها
  data.catch(() => { if (shared.get(session.id)?.data === data) shared.delete(session.id); });
  if (shared.size > SHARED_MAX) for (const [k, v] of shared) if (Date.now() - v.at > SHARED_TTL_MS) shared.delete(k);
  return data;
}

// الحالة الكاملة لطرف: المشترك من المخزن، وما يراه هذا الطرف (hallView) يُحسب له وحده
async function buildState(session: any, viewer: { kind: 'participant' | 'admin'; id?: string }) {
  const sh = await sharedState(session);
  const { cohort, members } = sh;
  const view = hallView({
    session, sentence: sh.sentence, presence: sh.presence, answers: sh.answers, members,
    roles: sh.seat.roles, tables: sh.seat.tables, previous: sh.seat.previous, points: sh.points, viewer,
  });
  // نص الجملة في قائمة الخبير وحده (يختار وهو يقرأ)؛ للمشارك المعرّف والترتيب ونوع السؤال فقط
  const sentences = viewer.kind === 'admin' ? sh.sentences : (sh.sentences as any[]).map((x) => ({ id: x.id, sort: x.sort, question: x.question }));
  const out: Body = { success: true, ...view, cohort: { id: cohort.id, name: cohort.name }, topic: sh.topic, sentences };
  // جدول البرنامج الذي تُحسب به النقاط (hallView): المشارك يختار ثقته على الأرقام نفسها
  if (viewer.kind === 'participant') out.points = sh.points;
  // للخبير: الجلسة التي يُكتب فيها الحضور، ومن يستحقه لو أُغلقت الآن
  if (viewer.kind === 'admin') {
    const att = await attendanceOf(session, members.map((m: any) => m.id));
    const linked = session.workshop_session_id ? (await db.from('workshop_sessions').select('id, title_ar').eq('id', session.workshop_session_id).maybeSingle()).data as any : null;
    out.attendance = { rounds: att.rounds, need: att.need, eligible: att.eligible.length, total: members.length, workshop: linked ? { id: linked.id, title: linked.title_ar } : null };
  }
  return out;
}

// قاعة المشارك هي قاعة دفعته، إلا حساب العرض: دفعته الافتراضية هي المفتوحة الحقيقية، فلا يدخل قاعتها ولا يرى حالتها
// (أسماء الحاضرين وفرقهم)، ولا تمر إجابته في كاتون ببوابتها. cohortMembers يستبعده من الأعضاء أصلًا (server-sec-5)
async function hallCohortOf(p: any) {
  if (p.is_demo) return null;
  const { cohort } = await cohortOf(p);
  return cohort || null;
}

// دفعة المشارك لسؤال الحالة الدوري: تُحفظ في العامل ثواني، فالسؤال كل ثلاث ثوانٍ لا يعيد قراءة تسجيلاته وكل الدفعات.
// الأفعال (دخول، يد، اختيار فريق، إجابة) تقرأ الدفعة من القاعدة دائمًا، فمن نُقل من دفعته يرى أثره مع أول فعل أو بعد المدة.
const COHORT_TTL_MS = 15000;
const cohortMemo = new Map<string, { at: number; cohort: any }>();
async function pollCohort(p: any) {
  const hit = cohortMemo.get(p.id);
  if (hit && Date.now() - hit.at < COHORT_TTL_MS) return hit.cohort;
  const cohort = await hallCohortOf(p);
  if (cohortMemo.size > 2000) cohortMemo.clear();
  cohortMemo.set(p.id, { at: Date.now(), cohort });
  return cohort;
}

// ── للمشارك ──
export async function state(p: any, b: Body) {
  const cohort = await pollCohort(p);
  if (!cohort) return { success: true, session: null };
  const s = await openSession(cohort.id);
  if (!s) return { success: true, session: null };
  // الحضور: يتجدد مع كل سؤال إن كان المشارك داخل القاعة
  const { data: pr } = await db.from('hall_presence').select('last_seen').eq('session_id', s.id).eq('participant_id', p.id).maybeSingle();
  if (pr && Date.now() - new Date(pr.last_seen).getTime() > (HALL_PRESENT_SECONDS * 1000) / 3) {
    await db.from('hall_presence').update({ last_seen: new Date().toISOString() }).eq('session_id', s.id).eq('participant_id', p.id);
  }
  if (Number(b.since) === s.version && pr) return { success: true, unchanged: true, version: s.version };
  return { ...(await buildState(s, { kind: 'participant', id: p.id })), me: p.id, inside: !!pr };
}

export async function join(p: any) {
  const cohort = await hallCohortOf(p);
  const s = cohort ? await openSession(cohort.id) : null;
  if (!s) throw new Fail('لا قاعة مفتوحة لدفعتك الآن', 404);
  // demo-member-exempt: الحساب التجريبي لا يبلغ هذا السطر: hallCohortOf يعيد له null فلا جلسة، وhall.join في DEMO_BLOCKED
  must(await db.from('hall_presence').upsert({ session_id: s.id, participant_id: p.id, last_seen: new Date().toISOString() }));
  // المتأخر بعد تقسيم آلي: يُلحق بأصغر طاولة في القاعة (من غير فريق القيادة)، ويستطيع الخبير نقله
  if (['split', 'round', 'reveal'].includes(s.stage) && (s.split_method === 'mixed' || s.split_method === 'level')) {
    const cur = await seats(s);
    if (!cur.roles[p.id]) {
      const all = assignTables(cur.roles, cur.tables);
      const size = new Map<number, { team: string; n: number }>();
      for (const [id, no] of Object.entries(all)) { const t = size.get(no) || { team: cur.roles[id], n: 0 }; t.n++; size.set(no, t); }
      const pick = [...size.entries()].filter(([, t]) => t.team !== 'lead').sort((a, b) => a[1].n - b[1].n || a[0] - b[0])[0];
      await seatOne(s, p.id, pick ? pick[1].team : 'support');
    }
  }
  await bump(s.id);
  return state(p, {});
}

export async function hand(p: any, b: Body) {
  const cohort = await hallCohortOf(p);
  const s = cohort ? await openSession(cohort.id) : null;
  if (!s) throw new Fail('لا قاعة مفتوحة', 404);
  must(await db.from('hall_presence').update({ hand: b.raised === true }).eq('session_id', s.id).eq('participant_id', p.id));
  await bump(s.id);
  return state(p, {});
}

// اختيار المشارك فريقه حين يختار الخبير طريقة «ارفع يدك»
export async function pick(p: any, b: Body) {
  const cohort = await hallCohortOf(p);
  const s = cohort ? await openSession(cohort.id) : null;
  if (!s || s.stage !== 'split' || s.split_method !== 'choose') throw new Fail('اختيار الفريق غير متاح الآن', 409);
  if (!HALL_TEAMS.includes(b.team)) throw new Fail('اختر أحد الفرق الأربعة');
  await seatOne(s, p.id, b.team);
  await bump(s.id);
  return state(p, {});
}

// هل الجملة مفتوحة للإجابة في قاعة المشارك؟ (يستعملها katon.answer)
// والقاعة المخفية (features.hall) لا يدخلها أحد، فلا جملة مفتوحة فيها: katon.answer يمضي بمفتاح كاتون وحده
export async function hallGate(p: any, sentenceId: string) {
  if (!(await features()).hall) return { inHall: false, sessionId: null };
  const cohort = await hallCohortOf(p);
  const s = cohort ? await openSession(cohort.id) : null;
  if (!s) return { inHall: false, sessionId: null };
  const inTopic = !!s.topic_id && !!(await db.from('katon_sentences').select('id').eq('id', sentenceId).eq('topic_id', s.topic_id).maybeSingle()).data;
  if (!inTopic) return { inHall: false, sessionId: null };
  if ((s.revealed || []).includes(sentenceId)) throw new Fail('كُشف مفتاح هذه الجملة في القاعة؛ لا تُعدَّل الإجابة بعده', 409, 'revealed');
  if (s.mode === 'live' && s.sentence_id !== sentenceId) throw new Fail('أجب عن الجملة المعروضة الآن في القاعة', 409, 'not_current');
  if (s.mode === 'live' && answersClosed(s.phase_ends_at, Date.now())) throw new Fail('انتهى وقت الإجابة عن هذه الجملة', 409, 'time_up');
  // الإصدار يُرفع بعد حفظ الإجابة (hallAnswered) لا قبله: من سأل بين الرفع والحفظ كان يأخذ الرقم الجديد بلا الإجابة
  return { inHall: true, sessionId: s.id as string };
}
export const hallAnswered = (sessionId: string) => bump(sessionId);

// ── للمدير من اللوحة ولمستشار الدفعة من بوابته (التقييد بالدفعة في file.ts) ──
export async function adminState(b: Body) {
  if (!isUuid(b.cohort_id)) throw new Fail('اختر الدفعة');
  const s = await openSession(String(b.cohort_id));
  if (!s) {
    // D17: القاعة على المنشور من الموضوعات وحده
    const { data: topics } = await db.from('katon_topics').select('id, title_ar, status').eq('status', 'published').order('sort');
    return { success: true, session: null, topics: topics || [], workshops: await workshopsFor(String(b.cohort_id)) };
  }
  if (Number(b.since) === s.version) return { success: true, unchanged: true, version: s.version };
  return buildState(s, { kind: 'admin' });
}

// D17: لا موضوع غير منشور في القاعة، فتحًا ولا تبديلًا (كانت القائمة والفتح يقبلان المسودة)
async function requirePublished(topicId: string) {
  const { data } = await db.from('katon_topics').select('status').eq('id', topicId).maybeSingle();
  if (data?.status !== 'published') throw new Fail('القاعة على الموضوعات المنشورة وحدها. انشر الموضوع أولًا', 409, 'topic_unpublished');
}

export async function open(a: Actor, b: Body) {
  if (!isUuid(b.cohort_id)) throw new Fail('اختر الدفعة');
  if (await openSession(String(b.cohort_id))) throw new Fail('للدفعة قاعة مفتوحة؛ أغلقها أولًا', 409);
  const mode = b.mode === 'self' ? 'self' : 'live';
  // قاعة بلا موضوع لا جمل فيها ولا جولات ولا حضور، ولا سبيل إلى إضافته بعد الفتح
  if (!isUuid(b.topic_id)) throw new Fail('اختر موضوع الجلسة قبل فتح القاعة', 400, 'topic_required');
  await requirePublished(String(b.topic_id));
  // جلسة الورشة التي يُكتب فيها الحضور: ما اختاره الخبير، وإلا الجلسة المفتوحة نافذتها الآن؛ وبلا جلسة لا حضور من القاعة
  const ws = await workshopsFor(String(b.cohort_id));
  const workshopId = b.workshop_session_id === null ? null : (ws.find((w) => w.id === b.workshop_session_id) || ws.find((w) => w.open))?.id || null;
  // رمز الدخول ستة أرقام عشوائية؛ تصادمه مع قاعة مفتوحة أخرى نادر ويُعاد السحب بدل الفشل
  for (let tries = 0; ; tries += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const row = { cohort_id: b.cohort_id, topic_id: b.topic_id, mode, code, stage: mode === 'self' ? 'round' : 'enter', created_by: a.email };
    let error: any = (await db.from('hall_sessions').insert({ ...row, workshop_session_id: workshopId }).select(SESSION_COLS).single()).error;
    // قبل الترحيل 20261110140000 لا عمود للربط: تُفتح القاعة بلا جلسة ورشة
    if (error && error.code !== '23505') error = (await db.from('hall_sessions').insert(row).select(SESSION_COLS).single()).error;
    if (!error) break;
    if (error.code !== '23505' || tries >= 4) { console.error(error); throw new Fail('تعذّر فتح القاعة', 500, 'db_error'); }
  }
  await audit(a.actor || 'admin', a.email, 'hall.open', 'cohorts', String(b.cohort_id), null, { mode, topic: b.topic_id });
  return adminState({ cohort_id: b.cohort_id });
}

export async function adminSession(b: Body) {
  const s = must(await db.from('hall_sessions').select(SESSION_COLS).eq('id', String(b.session_id || '')).maybeSingle()) as any;
  if (!s || s.stage === 'closed') throw new Fail('القاعة غير مفتوحة', 404);
  return s;
}

// الانتقال بين المراحل، واختيار الجملة المعروضة، والكشف
export async function step(a: Actor, b: Body) {
  const s = await adminSession(b);
  const patch: Body = {};
  if (b.stage) {
    if (!['enter', 'train', 'split', 'round', 'reveal'].includes(b.stage)) throw new Fail('مرحلة غير معروفة');
    patch.stage = b.stage;
  }
  if ('topic_id' in b) {
    if (isUuid(b.topic_id)) await requirePublished(String(b.topic_id));
    patch.topic_id = isUuid(b.topic_id) ? b.topic_id : null; patch.sentence_id = null;
  }
  if (isUuid(b.sentence_id)) patch.sentence_id = b.sentence_id;
  if (patch.stage === 'round' && !patch.sentence_id && !s.sentence_id && (patch.topic_id || s.topic_id)) {
    const { data } = await db.from('katon_sentences').select('id').eq('topic_id', patch.topic_id || s.topic_id).order('sort').limit(1);
    patch.sentence_id = data?.[0]?.id || null;
  }
  if (patch.stage === 'reveal') {
    const sid = patch.sentence_id || s.sentence_id;
    if (!sid) throw new Fail('لا جملة معروضة لكشفها');
    patch.revealed = [...new Set([...(s.revealed || []), sid])];
  }
  // جولة جديدة: الجملة التالية، وقائد جديد
  if (b.next === true) {
    const { data: list } = await db.from('katon_sentences').select('id').eq('topic_id', s.topic_id).order('sort');
    const i = (list || []).findIndex((x: any) => x.id === s.sentence_id);
    const nxt = (list || [])[i + 1];
    if (!nxt) throw new Fail('هذه آخر جملة في الموضوع');
    patch.sentence_id = nxt.id; patch.stage = 'round'; patch.round = s.round + 1;
    const { roles } = await seats(s);
    const { data: pres } = await db.from('hall_presence').select('participant_id').eq('session_id', s.id);
    patch.leader_id = nextLeader(roles, s.leader_id, new Set((pres || []).map((x: any) => x.participant_id)));
  }
  // إلى الجولة بلا توزيع آلي في هذه الجلسة: تبقى الفرق السابقة، ومن نُقل منها يدويًا في فريقه الجديد. وحين يختار
  // المشاركون فرقهم لا يعود من لم يختر إلى فريقه القديم، إلا إن لم يختر أحد
  if (patch.stage === 'round' && s.mode === 'live' && (!s.split_method || s.split_method === 'manual'
    || (s.split_method === 'choose' && !Object.keys((await seats(s)).roles).length))) await keepSeats(s);
  // المؤقت: يبدأ مع كل جملة تُعرض للإجابة، ويُمدَّد بطلب الخبير، ويُمحى خارج الجولة
  const stage = patch.stage || s.stage;
  const newSentence = !!patch.sentence_id && patch.sentence_id !== s.sentence_id;
  if (Number(b.extend) > 0 && s.stage === 'round' && !patch.stage) {
    patch.phase_ends_at = new Date(Math.max(Date.now(), s.phase_ends_at ? new Date(s.phase_ends_at).getTime() : 0) + answerSeconds(b.extend) * 1000).toISOString();
  } else if (stage === 'round' && (patch.sentence_id || s.sentence_id) && (newSentence || s.stage !== 'round' || b.seconds)) {
    patch.phase_ends_at = new Date(Date.now() + answerSeconds(b.seconds) * 1000).toISOString();
  } else if (patch.stage && stage !== 'round') patch.phase_ends_at = null;
  const row = await bump(s.id, patch);
  await audit(a.actor || 'admin', a.email, 'hall.step', 'cohorts', s.cohort_id, null, { stage: row.stage, sentence: row.sentence_id, round: row.round });
  return adminState({ cohort_id: s.cohort_id });
}

// التقسيم: آلي (متنوع أو متقارب) على الحاضرين، أو فتح الاختيار للمشاركين، أو يدوي
export async function split(a: Actor, b: Body) {
  const s = await adminSession(b);
  if (b.method === 'keep') {
    if (s.split_method === 'mixed' || s.split_method === 'level') throw new Fail('وُزّعت الفرق في هذه الجلسة، فلا رجوع إلى فرق الجلسة السابقة', 409);
    if (!(await keepSeats(s))) throw new Fail('لا فرق من جلسة سابقة لهذه الدفعة', 409);
    // «يدوي»: القيد في القاعدة على الطرق الأربع، والفرق باقية لا يوزّعها أحد ولا يُلحق بها متأخر آليًا
    const { data: pres } = await db.from('hall_presence').select('participant_id').eq('session_id', s.id);
    await bump(s.id, { stage: 'split', split_method: 'manual', leader_id: s.leader_id || nextLeader((await seats(s)).roles, null as any, new Set((pres || []).map((x: any) => x.participant_id))) });
    await audit(a.actor || 'admin', a.email, 'hall.split', 'cohorts', s.cohort_id, null, { method: 'keep' });
    return adminState({ cohort_id: s.cohort_id });
  }
  const method = ['mixed', 'level', 'choose', 'manual'].includes(b.method) ? b.method : 'mixed';
  if (method === 'mixed' || method === 'level') {
    const cohort = must(await db.from('cohorts').select('*').eq('id', s.cohort_id).single());
    const { data: pres } = await db.from('hall_presence').select('participant_id').eq('session_id', s.id);
    const ids = new Set((pres || []).map((x: any) => x.participant_id));
    const members = (await hallMembers(cohort)).filter((m: any) => !ids.size || ids.has(m.id));
    const roles = splitTeams(members, method);
    // تقسيم جديد يعني طاولات جديدة؛ بترتيب محايد بالاسم (لا مستوى ملخص، قرار المالك 2026-11-25)
    const order = [...members].sort((x: any, y: any) => String(x.name || x.full_name || '').localeCompare(String(y.name || y.full_name || ''), 'ar')).map((m: any) => m.id);
    await saveSeats(s.cohort_id, roles, assignTables(roles, {}, order));
    const leader = Object.entries(roles).find(([, t]) => t === 'lead')?.[0] || null;
    await bump(s.id, { stage: 'split', split_method: method, leader_id: leader });
  } else {
    await bump(s.id, { stage: 'split', split_method: method });
  }
  await audit(a.actor || 'admin', a.email, 'hall.split', 'cohorts', s.cohort_id, null, { method });
  return adminState({ cohort_id: s.cohort_id });
}

export async function assign(a: Actor, b: Body) {
  const s = await adminSession(b);
  if (!isUuid(b.participant_id)) throw new Fail('اختر المشارك');
  // العضوية بالقاعدة التي يعدّ بها split أعضاء الدفعة (hallMembers)، قبل أي كتابة.
  // إلغاء الشخصية وحده (persona:false بلا فريق ولا قيادة) يمر لغير العضو: يرفع تعيينًا عمّن خرج من الدفعة بعده
  const unsetOnly = b.persona === false && !b.team && b.leader !== true;
  if (!unsetOnly) {
    const cohort = must(await db.from('cohorts').select('*').eq('id', s.cohort_id).single());
    if (!(await hallMembers(cohort)).some((m: any) => m.id === b.participant_id)) throw new Fail('المشارك ليس من أعضاء هذه الدفعة', 409);
  }
  if (b.team) {
    if (!HALL_TEAMS.includes(b.team)) throw new Fail('فريق غير معروف');
    await seatOne(s, String(b.participant_id), b.team);
  }
  const patch: Body = {};
  if (b.leader === true) patch.leader_id = b.participant_id;
  if (b.persona === true) { patch.persona_id = b.participant_id; if ('persona_ar' in b) patch.persona_ar = String(b.persona_ar || '').trim().slice(0, 200) || null; }
  if (b.persona === false && s.persona_id === b.participant_id) patch.persona_id = null;
  await bump(s.id, patch);
  await audit(a.actor || 'admin', a.email, 'hall.assign', 'participants', String(b.participant_id), null, { team: b.team || null, leader: !!b.leader, persona: b.persona ?? null });
  return adminState({ cohort_id: s.cohort_id });
}

export async function close(a: Actor, b: Body) {
  const s = await adminSession(b);
  // الحضور إلى مصدره الوحيد قبل الإغلاق: صف في workshop_attendance بطريقة hall لمن شارك، ومن سبق تسجيله (QR أو يدوي) يبقى كما هو
  const attendance: Body = { written: 0, eligible: 0, rounds: 0, workshop: null, reason: null };
  if (s.mode === 'live') {
    const cohort = must(await db.from('cohorts').select('*').eq('id', s.cohort_id).single()) as any;
    const att = await attendanceOf(s, (await hallMembers(cohort)).map((m: any) => m.id));
    Object.assign(attendance, { eligible: att.eligible.length, rounds: att.rounds });
    const w = s.workshop_session_id ? (await db.from('workshop_sessions').select('id, title_ar').eq('id', s.workshop_session_id).maybeSingle()).data as any : null;
    if (!w) attendance.reason = 'no_workshop';
    else if (!att.rounds) attendance.reason = 'no_rounds';
    else if (att.eligible.length) {
      attendance.workshop = w.title_ar;
      const { error } = await db.from('workshop_attendance').upsert(
        att.eligible.map((participant_id) => ({ session_id: w.id, participant_id, method: 'hall', recorded_by: a.email })),
        { onConflict: 'session_id,participant_id', ignoreDuplicates: true });
      if (error) { console.error('hall attendance', error); attendance.reason = 'not_written'; } else attendance.written = att.eligible.length;
    } else attendance.workshop = w.title_ar;
  }
  await bump(s.id, { stage: 'closed', closed_at: new Date().toISOString() });
  await audit(a.actor || 'admin', a.email, 'hall.close', 'cohorts', s.cohort_id, null, attendance);
  return { ...(await adminState({ cohort_id: s.cohort_id })), attendance };
}
