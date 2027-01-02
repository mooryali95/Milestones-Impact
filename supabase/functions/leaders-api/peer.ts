// ════════════════════════════════════════════════════════════════
// طلبات الأقران وتأكيد الخبير على الخادم (المرحلة 8)
// ════════════════════════════════════════════════════════════════
// المشارك يرفع طلب توجيه فيراه فريقه في دفعته فيجيب، ويؤكّد مستشار الدفعة الإجابة أو يصحّحها أو
// يخفيها من بوابته. نمط الإشراف من الدفعة (cohorts.supervision). المنطق النقي في peer.js.
// الخبير يُسجَّل في audit_log فاعلًا system ببريده (لا admin)، حفاظًا على فصل الأدوار.
import { personScopes } from './person-scope.ts';
import { actionDeadline, audit, db, Fail, must, notify, resolveNotes, sendMail } from './core.ts';
import { refuseOwn } from './own-work.ts';
import * as OB from './observations.ts';
import { RULES } from './notice-rules.js';
import { bdi, esc, mailButton, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { answerBlock, authorNameFor, pendingFor, peerQueueView, cleanPeerRequest, cleanPeerText, cleanSupervision, PEER_ANSWER_STATUS_AR, peerTeamsOn, PEER_SOURCE_AR, PEER_STATUS_AR, requestStatusFor, SUPERVISION_AR } from './peer.js';
import { firstName, HALL_TEAM_AR, inSession } from './hall.js';
import { journeyApproved } from './logic.js';
import { cohortOf } from './programs.ts';
import { advisorCohorts, advisorOf, myParticipantIds } from './advisor.ts';
import { features } from './features.ts';
import { listed } from './counting.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const MAX_OPEN = 10;
// حساب العرض (is_demo، واحد بقيد participants_one_demo) دفعته الافتراضية هي المفتوحة الحقيقية، فلا يشاركها طلبات التوجيه:
// يرى طلباته وحده ولا يراها مشارك ولا خبير ولا قائمة الإدارة، ولا يجيب عن طلب حقيقي ولا يُجاب عن طلبه، ولا يصل مستشارها
// بريد عنه (advisorOf بلا مستشار له). ويبقى يرفع طلبه ويراه، كما تعرضه الجولة الحية في الورشة (server-sec-5)
const REQ_COLS = '*, participants!inner(full_name, is_demo)';
const sameSide = (p: any, r: any) => !!p?.is_demo === !!r?.participants?.is_demo;

async function cohortCtx(p: any) {
  const { cohort } = await cohortOf(p);
  if (!cohort) throw new Fail('لست في دفعة بعد؛ تُفتح طلبات التوجيه مع دفعتك', 409, 'no_cohort');
  return cohort as any;
}
async function teamOf(cohortId: string, participantId: string) {
  const { data } = await db.from('cohort_roles').select('team, updated_at').eq('cohort_id', cohortId).eq('participant_id', participantId).maybeSingle();
  if (!data?.team) return null;
  // قاعة قائمة لم يُقسَّم فيها بعد: فريق الجلسة السابقة لا يُقال له أنه فريقه (hall.ts seats)
  const { data: s } = await db.from('hall_sessions').select('mode, created_at').eq('cohort_id', cohortId).neq('stage', 'closed').maybeSingle();
  return !s || inSession(s, data.updated_at) ? (data.team as string) : null;
}
async function answersFor(requestIds: string[]) {
  if (!requestIds.length) return [] as any[];
  const { data } = await db.from('peer_answers').select('*, participants(full_name, is_demo), experts(full_name)').in('request_id', requestIds).order('created_at');
  // إجابة كتبها حساب العرض عن طلب حقيقي قبل العزل لا تُعرض ولا تُحسب في حالة الطلب
  return (data || []).filter((a: any) => !a.participants?.is_demo);
}
const answerView = (a: any, viewerId: string | null) => ({
  id: a.id, text: a.text, status: a.status, status_ar: (PEER_ANSWER_STATUS_AR as Record<string, string>)[a.status], expert_note: a.expert_note || null,
  at: a.created_at, confirmed_at: a.confirmed_at,
  author: a.expert_id ? `${a.experts?.full_name || 'الخبير'} (الخبير)` : authorNameFor(a, a.participants?.full_name),
  by_expert: !!a.expert_id, mine: !!viewerId && a.author_id === viewerId,
});
// فرق القاعة تُعرض ما دامت القاعة ظاهرة، لكل جمهور بالحكم نفسه (المشارك والخبير وملفه)، وتعذّر القراءة يخفيها
export const hallTeams = () => features().then((f) => !!f.hall).catch(() => false);
// teams: false حين تُخفى القاعة، فالطلب الموجّه قديمًا إلى فريق يُعرض للجميع ويجيبه الجميع (peer.js)
const requestView = (r: any, answers: any[], viewerId: string | null, teams = true) => ({
  id: r.id, text: r.text, source: r.source, source_ar: (PEER_SOURCE_AR as Record<string, string>)[r.source], ref_id: r.ref_id,
  target_team: teams ? r.target_team : null, target_team_ar: teams && r.target_team ? (HALL_TEAM_AR as Record<string, string>)[r.target_team] : 'الجميع',
  status: r.status, status_ar: (PEER_STATUS_AR as Record<string, string>)[r.status], at: r.created_at,
  participant_id: r.participant_id, author: r.participants?.full_name || '', mine: !!viewerId && r.participant_id === viewerId,
  answers: answers.map((a) => answerView(a, viewerId)),
});

/** طلب توجيه بنصه وإجاباته لقراءة المشرف العام (supervisor.ts، بعد نطاقه): بلا أسماء من أجاب من الزملاء */
export async function requestForScope(id: string) {
  const { data, error } = await db.from('peer_requests').select('id, text').eq('id', id).maybeSingle();
  if (error || !data) throw new Fail('تعذّرت قراءة الطلب الآن، حاول بعد قليل', 503, 'busy');
  return { text: (data as any).text || '', answers: (await answersFor([id])).filter((a: any) => a.status !== 'hidden').map((a: any) => ({ id: a.id, text: a.text, expert: !!a.expert_id })) };
}

// text نص عادي لا HTML: يُرمَّز هنا مرة لكل من يستدعيها، فاسم الخبير وغيره لا يدخل البريد وسومًا (server-sec-3)
async function mailAsker(requestId: string, subject: string, text: string) {
  const { data: r } = await db.from('peer_requests').select('participants(email, full_name)').eq('id', requestId).maybeSingle();
  const p = (r as any)?.participants;
  if (!p?.email) return;
  await sendMail(p.email, subject, mailShell(`أهلًا ${firstName(p.full_name)}`, mailText(esc(text)) + mailButton(SITES.leaders, 'افتح رحلتك')), [], { category: 'experts' }).catch(() => {});
}

// ── للمشارك ──
// ما يراه: طلباته، وما وُجّه إلى فريقه أو إلى الجميع، وما أكّده الخبير في دفعته (سجل النشاط)
export async function list(p: any) {
  const cohort = await cohortCtx(p);
  const supervision = cleanSupervision(cohort.supervision);
  const [team, adv, { data: reqs }, ft] = await Promise.all([
    teamOf(cohort.id, p.id), advisorOf(p),
    db.from('peer_requests').select(REQ_COLS).eq('cohort_id', cohort.id).eq('participants.is_demo', !!p.is_demo).order('created_at', { ascending: false }).limit(100),
    features(),
  ]);
  const teams = !!ft.hall;
  const visible = (reqs || []).filter((r: any) => r.participant_id === p.id || r.status === 'confirmed' || (supervision !== 'expert_only' && (!teams || !r.target_team || r.target_team === team)));
  const answers = await answersFor(visible.map((r: any) => r.id));
  const items = visible.map((r: any) => {
    const mine = answers.filter((a: any) => a.request_id === r.id && (a.status !== 'hidden' || a.author_id === p.id));
    const v = requestView(r, mine, p.id, teams);
    const block = v.mine ? 'لا تجيب عن طلبك' : answerBlock(r, { id: p.id, team }, supervision, { teams });
    return { ...v, can_answer: !block && !mine.some((a: any) => a.author_id === p.id), answer_block: block };
  });
  return {
    success: true, supervision, supervision_ar: (SUPERVISION_AR as Record<string, string>)[supervision],
    team: teams ? team : null, team_ar: teams && team ? (HALL_TEAM_AR as Record<string, string>)[team] : null, teams: teams ? HALL_TEAM_AR : {},
    // اختيار الفريق في نموذج الطلب: القاعة ظاهرة وللمشارك فريق، وإلا فالطلب إلى الجميع (peer.js)
    team_pick: peerTeamsOn(teams, team),
    advisor: adv ? firstName(adv.full_name) : null, items,
    mine_open: items.filter((x) => x.mine && x.status !== 'closed').length,
  };
}

export async function ask(p: any, b: Body) {
  const cohort = await cohortCtx(p);
  const supervision = cleanSupervision(cohort.supervision);
  let r;
  const ft = await features();
  try { r = cleanPeerRequest(b, supervision, { teams: peerTeamsOn(ft.hall, await teamOf(cohort.id, p.id)) }); } catch (err) { throw new Fail((err as Error).message); }
  const { count } = await db.from('peer_requests').select('id', { count: 'exact', head: true }).eq('participant_id', p.id).in('status', ['open', 'answered']);
  if ((count || 0) >= MAX_OPEN) throw new Fail(`لديك ${MAX_OPEN} طلبات مفتوحة؛ أغلق ما أُجيب عنه أولًا`, 409);
  const row = must(await db.from('peer_requests').insert({ participant_id: p.id, cohort_id: cohort.id, ...r }).select('id').single()) as any;
  await audit('participant', p.email, 'peer.ask', 'peer_requests', row.id, null, { source: r.source, target_team: r.target_team, supervision });
  // الخبير وحده يجيب: يُكتب في صندوقه «ينتظرك» ويدخل قسم «للعلم» في ملخصه اليومي (expertDaily) بلا بريد فوري، فالفوري للحابس
  // وحده (blocking-mail.js). وفي النمطين الآخرين يراه فريقه في التطبيق ويراه الخبير في بوابته
  if (supervision === 'expert_only') {
    const adv = await advisorOf(p);
    if (adv) await notify({ subject: `طلب توجيه من ${p.full_name}`, html: mailShell(`أهلًا ${firstName(adv.full_name)}`,
      mailText(`رفع ${bdi(p.full_name)} طلب توجيه في دفعتك «${bdi(cohort.name)}»، وهو بانتظار إجابتك بصفتك مستشارها.`) + mailButton(`${SITES.leaders}/x`, 'افتح لوحة الخبير')), category: 'expert_work', ref: `peer:${row.id}`, actionUntil: actionDeadline(), recipient: { kind: 'expert', id: adv.id }, about: p.id, mail: false }).catch(() => {});
  }
  return list(p);
}

export async function answer(p: any, b: Body) {
  const cohort = await cohortCtx(p);
  const supervision = cleanSupervision(cohort.supervision);
  const r = must(await db.from('peer_requests').select('*, participants(is_demo)').eq('id', String(b.request_id || '')).eq('cohort_id', cohort.id).maybeSingle()) as any;
  if (!r || !sameSide(p, r)) throw new Fail('الطلب غير موجود', 404);
  const [team, ft] = await Promise.all([teamOf(cohort.id, p.id), features()]);
  const block = answerBlock(r, { id: p.id, team }, supervision, { teams: !!ft.hall });
  if (block) throw new Fail(block, 403);
  const { count } = await db.from('peer_answers').select('id', { count: 'exact', head: true }).eq('request_id', r.id).eq('author_id', p.id);
  if (count) throw new Fail('أجبت عن هذا الطلب من قبل', 409);
  let text;
  try { text = cleanPeerText(b.text, 'الإجابة'); } catch (err) { throw new Fail((err as Error).message); }
  const a = must(await db.from('peer_answers').insert({ request_id: r.id, author_id: p.id, text }).select('id').single()) as any;
  const all = await answersFor([r.id]);
  must(await db.from('peer_requests').update({ status: requestStatusFor(all, r.status), updated_at: new Date().toISOString() }).eq('id', r.id));
  await audit('participant', p.email, 'peer.answer', 'peer_answers', a.id, null, { request_id: r.id });
  return list(p);
}

export async function close(p: any, b: Body) {
  const r = must(await db.from('peer_requests').select('id, status').eq('id', String(b.request_id || '')).eq('participant_id', p.id).maybeSingle()) as any;
  if (!r) throw new Fail('الطلب غير موجود', 404);
  if (r.status !== 'closed') must(await db.from('peer_requests').update({ status: 'closed', closed_at: new Date().toISOString(), closed_by: p.email, updated_at: new Date().toISOString() }).eq('id', r.id));
  await audit('participant', p.email, 'peer.close', 'peer_requests', r.id);
  await resolveNotes(`peer:${r.id}`);
  return list(p);
}

// ── للخبير من بوابته (مستشار الدفعة) ──
// خدمة الرحلة وحدها (journeyApproved): عضو اللجنة بلا دور لا يرى طلبات أقران ولو بقي مستشارًا معيَّنًا
async function cohortsOf(e: any) {
  if (!journeyApproved(e)) return { cohorts: [] as any[], ids: new Set<string>() };
  const cohorts = await advisorCohorts(e.id);
  return { cohorts, ids: new Set(cohorts.map((c: any) => c.id)) };
}
async function requestFor(e: any, requestId: unknown) {
  const { ids } = await cohortsOf(e);
  const r = must(await db.from('peer_requests').select('*, participants(is_demo)').eq('id', String(requestId || '')).maybeSingle()) as any;
  if (!r || !ids.has(r.cohort_id) || r.participants?.is_demo) throw new Fail('هذا الطلب ليس من دفعاتك', 403);
  return r;
}

// journey-guard: قائمة الخبير لنفسه، ودخول بوابته يفحص اعتماده في الرحلة قبلها، لا اختيار خبير فيها
export async function expertList(e: any) {
  const { cohorts, ids } = await cohortsOf(e);
  if (!ids.size) return { success: true, advisor: false, cohorts: [], items: [] };
  const { data: reqs } = await listed(db.from('peer_requests').select(REQ_COLS).in('cohort_id', [...ids]), 'participants').neq('status', 'closed').order('created_at', { ascending: false }).limit(200);
  const [answers, teams] = await Promise.all([answersFor((reqs || []).map((r: any) => r.id)), hallTeams()]);
  // الدفعة دفعة الطلب نفسه، اسمًا ومرشحًا معًا: هي التي جعلته عند هذا الخبير ولو انتقل صاحبه بعدها. والجهة من المصدر المشترك لمن
  // بقي من مشاركيه وحده، فلا تُذكر جهة من خرج من نطاقه
  const [scopes, mine] = await Promise.all([personScopes((reqs || []).map((r: any) => r.participant_id)), myParticipantIds(e.id).then((x) => new Set(x), () => new Set<string>())]);
  const nameOf = new Map<string, string>(cohorts.map((c: any) => [c.id, c.name || '']));
  const placeOf = (r: any) => {
    const x = mine.has(r.participant_id) ? scopes.of.get(r.participant_id) : null;
    return { cohort_id: r.cohort_id || null, cohort_name: nameOf.get(r.cohort_id) || null, ...(x ? { org_id: x.org_id, org_name: x.org_name } : {}) };
  };
  const items = (reqs || []).map((r: any) => ({
    ...placeOf(r),
    ...requestView(r, answers.filter((a: any) => a.request_id === r.id), null, teams),
    cohort: nameOf.get(r.cohort_id) || '',
    pending: pendingFor(r, answers.filter((a: any) => a.request_id === r.id)),
  }));
  // العدّاد من القائمة المعروضة نفسها (peerQueueView، N11)
  const view = peerQueueView(items);
  return {
    success: true, advisor: true,
    cohorts: cohorts.map((c: any) => ({ id: c.id, name: c.name, supervision: cleanSupervision(c.supervision), supervision_ar: (SUPERVISION_AR as Record<string, string>)[cleanSupervision(c.supervision)] })),
    items, pending: view.pending,
  };
}

// إجابة الخبير نفسه: مؤكَّدة فور كتابتها
export async function expertAnswer(e: any, b: Body) {
  const r = await requestFor(e, b.request_id);
  if (r.status === 'closed') throw new Fail('الطلب مغلق', 409);
  let text;
  try { text = cleanPeerText(b.text, 'الإجابة'); } catch (err) { throw new Fail((err as Error).message); }
  const now = new Date().toISOString();
  const a = must(await db.from('peer_answers').insert({ request_id: r.id, expert_id: e.id, text, status: 'confirmed', confirmed_by: e.email, confirmed_at: now }).select('id').single()) as any;
  must(await db.from('peer_requests').update({ status: 'confirmed', updated_at: now }).eq('id', r.id));
  await audit('system', e.email, 'peer.expert-answer', 'peer_answers', a.id, null, { request_id: r.id });
  await resolveNotes(`peer:${r.id}`);
  await mailAsker(r.id, 'أجاب خبيرك عن طلب توجيهك', `أجاب ${e.full_name} عن طلب التوجيه الذي رفعته. تجد الإجابة في رحلتك تحت «طلبات التوجيه».`);
  return expertList(e);
}

// تأكيد إجابة زميل أو تصحيحها (بملاحظة) أو إخفاؤها
export async function expertReview(e: any, b: Body) {
  const a = must(await db.from('peer_answers').select('*').eq('id', String(b.answer_id || '')).maybeSingle()) as any;
  if (!a) throw new Fail('الإجابة غير موجودة', 404);
  const r = await requestFor(e, a.request_id);
  await refuseOwn(e.email, a.author_id);
  const status = ['confirmed', 'corrected', 'hidden'].includes(b.status) ? b.status : null;
  if (!status) throw new Fail('اختر: تأكيد أو تصحيح أو إخفاء');
  const note = String(b.note || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (status === 'corrected' && note.length < 10) throw new Fail('التصحيح يلزمه ملاحظة تشرح الصواب');
  const now = new Date().toISOString();
  must(await db.from('peer_answers').update({ status, expert_note: note || null, confirmed_by: e.email, confirmed_at: status === 'hidden' ? null : now, updated_at: now }).eq('id', a.id));
  const all = await answersFor([r.id]);
  const next = requestStatusFor(all, r.status);
  must(await db.from('peer_requests').update({ status: next, updated_at: now }).eq('id', r.id));
  // صار الطلب مؤكَّدًا (تأكيد أو تصحيح): لا ينتظر المستشار فيه شيء بعد
  if (next === 'confirmed') await resolveNotes(`peer:${r.id}`);
  await audit('system', e.email, `peer.${status}`, 'peer_answers', a.id, { status: a.status }, { status, note: note || null });
  // إخفاء إجابة كان يمر بلا علم صاحبها: ملاحظة في ملفه تُبلَّغ له مرة واحدة للإجابة (notice-rules.js)
  if (status === 'hidden' && a.author_id) await OB.record(a.author_id, { code: 'peer_hidden', ref: a.id, ...RULES.peer_hidden() });
  if (status !== 'hidden') await mailAsker(r.id, 'أكّد خبيرك إجابة عن طلب توجيهك', status === 'corrected' ? 'راجع خبيرك إجابة زميلك عن طلبك وصحّحها بملاحظة. تجدها في رحلتك تحت «طلبات التوجيه».' : 'أكّد خبيرك إجابة زميلك عن طلبك. تجدها في رحلتك تحت «طلبات التوجيه».');
  return expertList(e);
}

export async function expertClose(e: any, b: Body) {
  const r = await requestFor(e, b.request_id);
  const now = new Date().toISOString();
  must(await db.from('peer_requests').update({ status: 'closed', closed_at: now, closed_by: e.email, updated_at: now }).eq('id', r.id));
  await audit('system', e.email, 'peer.close', 'peer_requests', r.id);
  await resolveNotes(`peer:${r.id}`);
  return expertList(e);
}

// ── للإدارة: قراءة طلبات دفعة ──
export async function adminList(b: Body) {
  if (!isUuid(b.cohort_id)) throw new Fail('اختر الدفعة');
  const { data: reqs } = await listed(db.from('peer_requests').select(REQ_COLS).eq('cohort_id', String(b.cohort_id)), 'participants').order('created_at', { ascending: false }).limit(200);
  const answers = await answersFor((reqs || []).map((r: any) => r.id));
  return { success: true, items: (reqs || []).map((r: any) => requestView(r, answers.filter((a: any) => a.request_id === r.id), null)) };
}

// ── للملف (المرحلة 9): طلبات المشارك وإجابات زملائه التي تنتظر الخبير ──
// show: فرق القاعة تُعرض (المدير يراها ليبنيها)، وإلا فبمفتاح القاعة
export async function forParticipant(participantId: string, show?: boolean) {
  const { data: reqs } = await db.from('peer_requests').select('*, participants(full_name)').eq('participant_id', participantId).order('created_at', { ascending: false }).limit(50);
  const [answers, teams] = await Promise.all([answersFor((reqs || []).map((r: any) => r.id)), show ?? hallTeams()]);
  const { data: given } = await db.from('peer_answers').select('id, status, created_at, confirmed_at').eq('author_id', participantId).order('created_at', { ascending: false }).limit(50);
  return {
    requests: (reqs || []).map((r: any) => requestView(r, answers.filter((a: any) => a.request_id === r.id), null, teams)),
    // ما ينتظر الخبير في طلبات غير مغلقة وحدها (pendingFor، N11): المغلق لا ينتظر أحدًا
    pending_answers: (reqs || []).filter((r: any) => r.status !== 'closed').flatMap((r: any) => answers.filter((a: any) => a.request_id === r.id && a.status === 'pending')).map((a: any) => answerView(a, null)),
    given: (given || []).map((a: any) => ({ id: a.id, status: a.status, status_ar: (PEER_ANSWER_STATUS_AR as Record<string, string>)[a.status], at: a.created_at })),
  };
}
