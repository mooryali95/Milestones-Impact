// ════════════════════════════════════════════════════════════════
// الرأي الثاني وتقرير المعايرة (الوثيقة الحية، المرحلة الرابعة، قرار المالك 2026-12-04، الترحيل 20261204120100)
// ════════════════════════════════════════════════════════════════
// المنطق الخالص في capstone-second.js، وهنا القاعدة:
//   • لوحة الإدارة (secondPanelFor): المحفزات، والإسناد، والمقارنة بين المراجع الأول والرأي الآلي والرأي الثاني، والقرار.
//   • الإسناد (adminSecondRequest): خبير معتمد غير المراجع الأول وغير المستشار الفعلي، بموعد، وبريد واحد إليه.
//   • بوابة الخبير الثاني (xpSecond*): الوثيقة والمعيار وحدهما، بلا تقييم الأول ولا الرأي الآلي، ورأيه صف second في السجل.
//   • القرار النهائي في capstone.ts (adminSecondDecide) لأنه يعتمد الوثيقة بالمسار نفسه.
//   • تقرير المعايرة (adminCalibration): من السجل وحده، لكل خبير ولكل برنامج.
// كل قراءة متسامحة قبل الترحيل: لا لوحة ولا طلبات، والقبول والاعتماد يمضيان كما كانا.
import { audit, db, Fail, mailButton, mailLater, sendMail } from './core.ts';
import { bdi, mailHello, mailShell, mailText } from '../_shared/mail.ts';
import { missingTable } from './missing-column.ts';
import { ownPairs, refuseOwn } from './own-work.ts';
import { assessmentRow } from './capstone-assessments.js';
import { cleanRubric, DOC_SCALE_ID } from './capstone.js';
import { journeyApproved } from './logic.js';
import { todayUtc } from './final.js';
import { addDays } from './capstone-change-request.js';
import { insertSecondRequest } from './capstone-second-floor.js';
import { calibrationOf, comparisonOf, SECOND_AR, SECOND_DUE_DAYS, SECOND_TRIGGERS, secondTriggers, TRIGGER_AR } from './capstone-second.js';
import { capstoneSettingsOf, cohortsMany, defaultProgramId } from './programs.ts';
import type { Admin } from './admin.ts';
import { blindJudgeDoc, hideDocLevels } from './blind-doc.js';
import { secondNames } from './blind-name.ts';
import { mailKey } from './grade-wait.js';
import { isLevelHidden } from './level-view.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const LIVE_STATUSES = ['open', 'submitted'];
const busy = () => new Fail('تعذّر قراءة الرأي الثاني الآن، حاول بعد قليل', 503, 'busy');
const notReady = () => new Fail('الرأي الثاني غير متاح قبل ترحيل قاعدة البيانات', 503, 'not_migrated');

// ── القراءات ──
async function rowsOf(participantId: string): Promise<Row[] | null> {
  const r: any = await db.from('capstone_second_opinions').select('*').eq('participant_id', participantId).order('created_at', { ascending: false }).limit(20);
  if (r.error) { if (!missingTable(r.error)) console.error('capstone second:', r.error.message || r.error); return null; }
  return (r.data || []) as Row[];
}
/** المراجع الأول: آخر قبول خبير على الوثيقة، وهو ما يُقارن به الرأي الثاني ويُعدَّل */
async function firstOf(participantId: string): Promise<Row | null> {
  const r: any = await db.from('capstone_assessments').select('id, version_id, scores, notes, note, score, rubric, author, author_role, ai_review, created_at')
    .eq('participant_id', participantId).eq('kind', 'expert').eq('decision', 'accept').order('created_at', { ascending: false }).limit(20);
  if (r.error) { if (!missingTable(r.error)) console.error('capstone second first:', r.error.message || r.error); return null; }
  // تقييم محكّم اللجنة الفرد (author_role panel) ليس المراجع الأول
  return ((r.data || []) as Row[]).find((x) => x.author_role !== 'panel') || null;
}
async function assessmentById(id: string | null): Promise<Row | null> {
  if (!id) return null;
  const { data } = await db.from('capstone_assessments').select('id, scores, notes, note, author, created_at').eq('id', id).maybeSingle();
  return (data as Row) || null;
}
async function aiOf(versionId: string | null): Promise<Row | null> {
  if (!versionId) return null;
  const r: any = await db.from('capstone_assessments').select('id, scores').eq('version_id', versionId).eq('kind', 'ai').limit(1);
  return r.error ? null : ((r.data || []) as Row[])[0] || null;
}
async function expertsBy(ids: string[]): Promise<Map<string, Row>> {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return new Map();
  // journey-guard: أسماء الخبراء المسندين للعرض في لوحة الإدارة وحدها، لا اختيار ولا صلاحية (الاختيار في candidatesFor بالقاعدة)
  const { data } = await db.from('experts').select('id, full_name, email').in('id', list);
  return new Map(((data || []) as Row[]).map((e) => [e.id, e]));
}

/** الخبراء المتاحون للرأي الثاني: معتمدون للرحلة، مستقلون عن فريق الدفعة (فرق الخبراء، المرحلة 1، وقرار المرحلة 3: الرأي الثاني
 *  خارج الفريق): لا المقرِّر الفعلي، ولا قائد الدفعة، ولا خبراء مجموعاتها، ولا أعضاء cohort_experts، ولا المراجع الأول (بريده).
 *  فشل مغلق: تعذّر قراءة الفريق يعيد قائمة فارغة بعلامة team_unreadable، لا مرشحين غير مفلترين. والقائمة الفارغة (برنامج صغير)
 *  يختار فيها المدير يدويًا خارج هذه القائمة لاحقًا، والرد يقول no_candidates */
export async function candidatesFor(p: any, firstEmail: string | null): Promise<{ list: Row[]; team_unreadable: boolean }> {
  const { data, error } = await db.from('experts').select('id, full_name, email, status, roles').order('full_name').limit(500);
  if (error) return { list: [], team_unreadable: false };
  const out = new Set<string>();
  try {
    const { advisorDetail } = await import('./advisor.ts');
    const d = await advisorDetail(p);
    if (d.expert?.id) out.add(d.expert.id);
    const c = d.cohort;
    if (c?.id) {
      if (c.advisor_expert_id) out.add(c.advisor_expert_id);
      const [g, t] = await Promise.all([
        db.from('cohort_groups').select('advisor_expert_id').eq('cohort_id', c.id),
        db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id),
      ]);
      if (g.error || t.error) throw new Error('team read');
      for (const r of [...((g.data || []) as Row[]).map((x) => x.advisor_expert_id), ...((t.data || []) as Row[]).map((x) => x.expert_id)]) if (r) out.add(r);
    }
  } catch (e) {
    console.error('capstone second candidates:', (e as Error)?.message || e);
    return { list: [], team_unreadable: true };
  }
  // محكّمو اللجنة على وثيقته لا يكتبون رأيها الثاني (التصور 2026-12-06). قبل ترحيل اللجنة: لا أحد
  try {
    const pa: any = await db.from('panel_assignments').select('expert_id').eq('participant_id', p.id).neq('status', 'released');
    if (!pa.error) for (const r of (pa.data || []) as Row[]) if (r.expert_id) out.add(r.expert_id);
  } catch { /* لا لجنة */ }
  const first = String(firstEmail || '').toLowerCase();
  const own = await ownPairs((data || []) as any[]);
  return { list: ((data || []) as Row[]).filter((e) => journeyApproved(e) && !out.has(e.id) && !own(e.id, p.id) && String(e.email || '').toLowerCase() !== first), team_unreadable: false };
}

/** الطلب القائم لكل مشارك (مفتوح أو وصل رأيه). تعذّر القراءة: خريطة فارغة، فيظهر البند للإدارة ولا يختفي */
export async function liveRequestsOf(ids: string[]): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  for (let i = 0; i < ids.length; i += 200) {
    const r: any = await db.from('capstone_second_opinions').select('participant_id, status, due_date, submitted_at').in('participant_id', ids.slice(i, i + 200)).in('status', LIVE_STATUSES);
    if (r.error) { if (!missingTable(r.error)) console.error('capstone second live:', r.error.message || r.error); return out; }
    for (const x of (r.data || []) as Row[]) out.set(x.participant_id, x);
  }
  return out;
}

/** من كتب الرأي الثاني الذي وصل ولم يُحسم، ببريده يوم كتبه وبريد ملفه الآن. تعذّر القراءة يُرمى: يُبنى عليه منع */
export async function opinionWriters(participantId: string): Promise<string[]> {
  const r: any = await db.from('capstone_second_opinions').select('expert_id, opinion_id').eq('participant_id', participantId).eq('status', 'submitted');
  if (r.error) { if (missingTable(r.error)) return []; throw new Error(r.error.message || 'second opinion writers'); }
  const rows = (r.data || []) as Row[];
  if (!rows.length) return [];
  // journey-guard: بريد من كتب الرأي للمنع وحده، لا اختيار ولا صلاحية
  const [e, a]: any[] = await Promise.all([db.from('experts').select('email').in('id', rows.map((x) => x.expert_id).filter(Boolean)),
    db.from('capstone_assessments').select('author').in('id', rows.map((x) => x.opinion_id).filter(Boolean))]);
  if (e.error || a.error) throw new Error((e.error || a.error).message || 'second opinion writers');
  return [...new Set([...(e.data || []).map((x: Row) => mailKey(x.email)), ...(a.data || []).map((x: Row) => mailKey(x.author))].filter(Boolean))] as string[];
}

const requestView = (r: Row, experts: Map<string, Row>) => ({
  id: r.id, status: r.status, triggers: (r.triggers || []).map((k: string) => ({ key: k, label: (TRIGGER_AR as Record<string, string>)[k] || k })),
  expert: r.expert_id ? { id: r.expert_id, name: experts.get(r.expert_id)?.full_name || null } : null,
  due_date: r.due_date || null, at: r.created_at || null, submitted_at: r.submitted_at || null, by: r.requested_by || null,
  outcome: r.outcome || null, closed_at: r.closed_at || null,
});

const ordered = (keys: string[]) => SECOND_TRIGGERS.filter((k) => keys.includes(k));

/**
 * لوحة الرأي الثاني للإدارة. null حين لا يعنيها شيء: البرنامج لم يفعّله ولا طلب سابق ولا علامة.
 * @param {any} p صف المشارك @param {any} c صف الوثيقة @param {any} cfg إعداد الوثيقة الساري
 */
export async function secondPanelFor(p: any, c: any, cfg: any) {
  try {
    const review = (c?.doc_options as any)?.review || {};
    const mark = review.second || null;
    const on = cfg?.second_opinion === true;
    const rows = await rowsOf(p.id);
    if (!on && !rows?.length && !mark) return null;
    const appealOpen = review.appeal?.status === 'open';
    // العلامة المعلقة تُبقي وثيقة مقبولة وحدها؛ على غيرها (معتمدة أو معادة) أثر قديم لا يُقرر فيه
    const pending = mark?.status === 'pending' && c?.status === 'accepted';
    const scored = ['accepted', 'approved'].includes(String(c?.status || ''));
    const floorMark = mark?.status === 'pending' && (mark.triggers || []).includes('floor') && scored;
    const triggers = ordered([...(pending || floorMark ? mark.triggers || [] : []), ...(on && appealOpen && scored ? ['appeal'] : [])]);
    // المعلقة تُقرر ويُطلب لها رأي ولو أُطفئ المفتاح بعدها، فلا تبقى معلقة؛ والتظلم يؤهل والمفتاح مفعّل وحده
    // محفز حد المعيار (P-04، م8) ملزم حيث القاعدة نافذة ولو أُطفئ المفتاح: العلامة المعلقة تؤهل أصلًا، ويُكتب صراحة.
    // وعلامة floor بعد إعادة تقييم وثيقة معتمدة (قبول تحديث جوهري) تؤهل الإسناد وحده، فالقرار للوثيقة المقبولة وحدها
    const eligible = pending || floorMark || (on && appealOpen && scored);
    const live = (rows || []).find((r) => LIVE_STATUSES.includes(r.status)) || null;
    const last = (rows || [])[0] || null;
    const first = await firstOf(p.id);
    const [ai, opinion] = await Promise.all([aiOf(first?.version_id || null), assessmentById((live || last)?.opinion_id || null)]);
    const experts = await expertsBy((rows || []).map((r) => r.expert_id));
    const pick = eligible && !live && rows !== null ? await candidatesFor(p, first?.author || null) : { list: [] as Row[], team_unreadable: false };
    const candidates = pick.list;
    return {
      enabled: on, ready: rows !== null, eligible, pending, appeal_open: appealOpen,
      triggers: triggers.map((k) => ({ key: k, label: (TRIGGER_AR as Record<string, string>)[k] })),
      request: live ? requestView(live, experts) : null,
      last: !live && last ? requestView(last, experts) : null,
      first: first ? { id: first.id, by: first.author || null, at: first.created_at || null, score: first.score ?? null } : null,
      opinion: opinion ? { scores: opinion.scores || {}, notes: opinion.notes || {}, note: opinion.note || null, by: opinion.author || null, at: opinion.created_at || null } : null,
      compare: comparisonOf(first?.rubric || [], { first: first?.scores || null, ai: ai?.scores || null, second: opinion?.scores || null }),
      decided: mark?.status === 'decided' ? { outcome: mark.outcome || null, at: mark.decided_at || null, by: mark.decided_by || null, note: mark.note || null } : null,
      can_request: eligible && !live && rows !== null,
      can_decide: pending || (on && appealOpen && scored),
      experts: candidates.map((e) => ({ id: e.id, name: e.full_name })),
      ...(pick.team_unreadable ? { team_unreadable: true } : eligible && !live && rows !== null && !candidates.length ? { no_candidates: true } : {}),
      due_default: addDays(todayUtc(), SECOND_DUE_DAYS),
    };
  } catch (e) {
    console.error('capstone second panel:', (e as Error)?.message || e);
    return null;
  }
}

// ── الإسناد والإلغاء (الإدارة) ──
async function participantRow(id: unknown) {
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  const { data } = await db.from('participants').select('*').eq('id', String(id)).maybeSingle();
  if (!data) throw new Fail('المشارك غير موجود', 404);
  return data as any;
}

export function secondRequestMail(expert: string | null, link: string, due: string | null) {
  return mailShell(mailHello(expert),
    mailText(`طلب فريق البرنامج رأيك الثاني في وثيقة مبادرة بالمعيار نفسه${due ? ` قبل ${bdi(due)}` : ''}. قيّمها مستقلًا: لا ترى تقييم المراجع الأول، ولا يرى المشارك رأيك، والقرار النهائي للإدارة.`)
    + mailButton(link, 'افتح لوحة الخبير'),
    { family: 'capstone', preheader: 'طلب رأي ثانٍ في وثيقة مبادرة', footnote: '' });
}

/** يسند الرأي الثاني إلى خبير: الوثيقة مؤهلة، ولا طلب قائم، والخبير معتمد غير المراجع الأول ولا المستشار الفعلي */
export async function adminSecondRequest(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  const { data: c } = await db.from('capstones').select('status, doc_options').eq('participant_id', p.id).maybeSingle();
  const cfg = await capstoneSettingsOf(p);
  const panel = await secondPanelFor(p, c, cfg);
  if (!panel?.ready) throw notReady();
  if (panel.request) throw new Fail(SECOND_AR.open, 409, 'open');
  if (!panel.eligible) throw new Fail(SECOND_AR.notEligible, 409, 'not_eligible');
  const expertId = String(b.expert_id || '');
  if (!isUuid(expertId)) throw new Fail(SECOND_AR.pickExpert, 400, 'expert');
  const first = await firstOf(p.id);
  const pool = (await candidatesFor(p, first?.author || null)).list;
  const ex = pool.find((e) => e.id === expertId);
  if (!ex) throw new Fail(SECOND_AR.sameExpert, 409, 'expert');
  const today = todayUtc();
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(b.due_date || '')) && String(b.due_date) > today && String(b.due_date) <= addDays(today, 30) ? String(b.due_date) : addDays(today, SECOND_DUE_DAYS);
  const triggers = panel.triggers.map((t: any) => t.key);
  // متحمل لقيد المحفزات القديم (قبل ترحيل 20261207130000): floor يسقط من الصف وحده، وإن كان وحده لا يُسند (notReady)
  const ins: any = await insertSecondRequest((row) => db.from('capstone_second_opinions').insert(row).select('id') as any, {
    participant_id: p.id, version_id: first?.version_id || null, first_id: first?.id || null, triggers, expert_id: ex.id, status: 'open', due_date: due, requested_by: a.email,
  });
  if (ins.error) {
    if (missingTable(ins.error) || ins.error.code === 'floor_pending') throw notReady();
    if (ins.error.code === '23505') throw new Fail(SECOND_AR.open, 409, 'open');
    throw busy();
  }
  const id = ((Array.isArray(ins.data) ? ins.data[0] : ins.data) as any)?.id || null;
  await audit('admin', a.email, 'capstone.second-request', 'capstones', p.id, null, { request: id, expert: ex.id, triggers, due_date: due });
  const { SITES } = await import('../_shared/sites.js');
  const { firstName } = await import('./hall.js');
  mailLater(sendMail(ex.email, 'طلب رأي ثانٍ في وثيقة مبادرة', secondRequestMail(firstName(ex.full_name), `${SITES.leaders}/x`, due), [],
    { category: 'expert_work', recipient: { kind: 'expert' as const, id: ex.id }, about: p.id }), 'capstone second mail');
  return { success: true, second: await secondPanelFor(p, { ...(c as any), doc_options: (c as any)?.doc_options }, cfg) };
}

/** يلغي الطلب القائم قبل أن يصل رأيه، فيُسند إلى غيره. ما وصل رأيه يُقرر فيه ولا يُلغى */
export async function adminSecondCancel(a: Admin, b: Body) {
  const p = await participantRow(b.participant_id);
  const now = new Date().toISOString();
  const r: any = await db.from('capstone_second_opinions').update({ status: 'cancelled', closed_by: a.email, closed_at: now }).eq('participant_id', p.id).eq('status', 'open').select('id');
  if (r.error) { if (missingTable(r.error)) throw notReady(); throw busy(); }
  if (!(r.data || []).length) throw new Fail('لا طلب رأي ثانٍ مفتوح لهذه الوثيقة', 409, 'not_open');
  await audit('admin', a.email, 'capstone.second-cancel', 'capstones', p.id, null, { request: r.data[0].id });
  const { data: c } = await db.from('capstones').select('status, doc_options').eq('participant_id', p.id).maybeSingle();
  return { success: true, second: await secondPanelFor(p, c, await capstoneSettingsOf(p)) };
}

/**
 * يُغلق الطلبات القائمة بعد القرار النهائي (أو قرار التظلم): ما وصل رأيه يُقرر بنتيجته، والمفتوح يُلغى. متسامح لا يرمي.
 * outcome null: إلغاء الكل (قبول جديد يفتح دورة جديدة)
 */
export async function settleSecondRows(participantId: string, outcome: 'keep' | 'adjust' | null, by: string | null) {
  try {
    const now = new Date().toISOString();
    if (outcome) await db.from('capstone_second_opinions').update({ status: 'decided', outcome, closed_by: by, closed_at: now }).eq('participant_id', participantId).eq('status', 'submitted');
    await db.from('capstone_second_opinions').update({ status: 'cancelled', closed_by: by, closed_at: now }).eq('participant_id', participantId).in('status', outcome ? ['open'] : LIVE_STATUSES);
  } catch (e) {
    console.error('capstone second settle:', (e as Error)?.message || e);
  }
}

// ── بوابة الخبير الثاني: الوثيقة والمعيار وحدهما ──
/** صندوق الخبير: طلبات الرأي الثاني المفتوحة المسندة إليه وحده (expert_id = e.id)، باسم محايد بلا هوية المشارك ولا جهته ولا دفعته ولا تقييم الأول */
export async function xpSecondInbox(e: any) {
  if (!journeyApproved(e)) return { success: true, items: [] };
  const r: any = await db.from('capstone_second_opinions').select('id, participant_id, due_date, created_at, status').eq('expert_id', e.id).eq('status', 'open').order('created_at').limit(100);
  if (r.error) { if (!missingTable(r.error)) console.error('capstone second inbox:', r.error.message || r.error); return { success: true, items: [] }; }
  return { success: true, items: await inboxItems(e, (r.data || []) as Row[]) };
}
async function inboxItems(e: any, rows: Row[]) {
  if (!rows.length) return [];
  const names = await secondNames(e.id);
  return rows.map((r) => ({ id: r.id, name: names(r.participant_id), independent: true, due_date: r.due_date || null, at: r.created_at || null }));
}
async function requestFor(e: any, b: Body): Promise<Row> {
  const id = String(b.id || '');
  if (!isUuid(id)) throw new Fail('بيانات ناقصة');
  if (!journeyApproved(e)) throw new Fail(SECOND_AR.notFound, 404, 'not_found');
  const r: any = await db.from('capstone_second_opinions').select('*').eq('id', id).maybeSingle();
  if (r.error) { if (missingTable(r.error)) throw notReady(); throw busy(); }
  const row = r.data as Row | null;
  if (!row || row.expert_id !== e.id || row.status !== 'open') throw new Fail(SECOND_AR.notFound, 404, 'not_found');
  return row;
}
/** المعيار الذي قيّم به المراجع الأول يومها، بمراسيه، فيُقارن الحكمان بمعيار واحد */
async function rubricOfRequest(row: Row): Promise<any[]> {
  const first = row.first_id ? (await db.from('capstone_assessments').select('rubric').eq('id', row.first_id).maybeSingle()).data as any : null;
  const applied = (first?.rubric || []) as any[];
  const { reviewRubricFor } = await import('./capstone.ts');
  if (!applied.length) return await reviewRubricFor(row.participant_id);
  // مستواه لم يُقرأ دليله، ومراسي المراجع الأول قد تقوله (سجل أقدم أو تقييم إدارة): الأبعاد نفسها بمراسي المتوسط
  const shown = await isLevelHidden(row.participant_id) ? Object.fromEntries((await reviewRubricFor(row.participant_id)).map((r: any) => [r.key, r.anchors])) : null;
  return applied.map((r) => ({ key: r.key, title: r.title, dimension: r.dimension, anchors: shown ? shown[r.key] ?? null : r.anchors }));
}
export async function xpSecondGet(e: any, b: Body) {
  const row = await requestFor(e, b);
  const { expertDoc } = await import('./capstone.ts');
  const { docTicket } = await import('./pdf-ticket.ts');
  await audit('system', e.email, 'expert.second-view', 'participants', row.participant_id, null, { request: row.id });
  const [raw, names] = await Promise.all([expertDoc(row.participant_id), secondNames(e.id)]);
  const name = names(row.participant_id);
  const doc = blindJudgeDoc(await isLevelHidden(row.participant_id) ? hideDocLevels(raw) : raw, name, { cohort: false });
  return { success: true, id: row.id, name, due_date: row.due_date || null, doc, pdf: await docTicket(`expert-${e.id}`, doc), rubric: await rubricOfRequest(row) };
}
/** رأي الخبير الثاني: كل الأبعاد بالمعيار نفسه، صف second على النسخة التي قُيّمت. لا يغيّر الدرجة ولا الحالة */
export async function xpSecondSubmit(e: any, b: Body) {
  const row = await requestFor(e, b);
  await refuseOwn(e.email, row.participant_id);
  const rubric = await rubricOfRequest(row);
  // المعيار الذي عُرض على الخبير (معيار المراجع الأول يومها)، لا معيار البرنامج الحالي إن تغيّر بعده
  let clean: { scores: any; notes: any };
  try { clean = cleanRubric(b.scores, b.notes, rubric); } catch (x) { throw new Fail((x as Error).message, 400, 'rubric'); }
  const keys = new Set(rubric.map((r) => r.key));
  const scores = Object.fromEntries(Object.entries(clean.scores).filter(([k]) => keys.has(k)));
  const assessment = assessmentRow({ participantId: row.participant_id, versionId: row.version_id || null, kind: 'second', decision: 'opinion', scores, notes: clean.notes,
    note: String(b.note || '').trim().slice(0, 3000) || null, rubric, scale: DOC_SCALE_ID, by: e.email, as: 'second' });
  const ins: any = await db.from('capstone_assessments').insert(assessment).select('id');
  if (ins.error) throw new Fail('تعذّر حفظ رأيك الآن، حاول بعد قليل', 503, 'busy');
  const opinionId = ((Array.isArray(ins.data) ? ins.data[0] : ins.data) as any)?.id || null;
  const now = new Date().toISOString();
  const up: any = await db.from('capstone_second_opinions').update({ status: 'submitted', opinion_id: opinionId, submitted_at: now }).eq('id', row.id).eq('status', 'open').select('id');
  if (up.error || !(up.data || []).length) {
    // أُلغي الطلب بين القراءة والكتابة: يُحذف الصف الذي كُتب للتو فلا يبقى رأي يتيم، ويُقال للخبير
    if (opinionId) await db.from('capstone_assessments').delete().eq('id', opinionId);
    throw new Fail(SECOND_AR.notFound, 409, 'stale');
  }
  await audit('system', e.email, 'capstone.second-opinion', 'capstones', row.participant_id, null, { request: row.id });
  return { success: true, message: SECOND_AR.sent };
}

// ── تقرير المعايرة (الإدارة) ──
/** من سجل التقييمات وحده: المراجع الأول والرأي الآلي والرأي الثاني على كل نسخة، لكل خبير ولكل برنامج. قراءة، فلكل مدير */
export async function adminCalibration(_a: Admin | null, b: Body = {}) {
  const since = /^\d{4}-\d{2}-\d{2}$/.test(String(b.since || '')) ? String(b.since) : null;
  let q = db.from('capstone_assessments').select('participant_id, version_id, kind, decision, scores, author, ai_review, created_at')
    .in('kind', ['expert', 'ai', 'second']).in('decision', ['accept', 'suggest', 'opinion']).not('version_id', 'is', null);
  if (since) q = q.gte('created_at', `${since}T00:00:00Z`);
  const r: any = await q.order('created_at', { ascending: false }).limit(5000);
  if (r.error) { if (missingTable(r.error)) return { success: true, report: calibrationOf([]), since }; throw busy(); }
  const rows = (r.data || []) as Row[];
  const pids = [...new Set(rows.map((x) => x.participant_id))];
  const emails = [...new Set(rows.filter((x) => x.kind === 'expert').map((x) => String(x.author || '').toLowerCase()).filter(Boolean))];
  const [people, experts, programs, def] = await Promise.all([
    // counting-exempt: دفعة كل مشارك لنسبة تقييمه إلى برنامجه في تقرير المعايرة، لا عدّ مشاركين
    pids.length ? db.from('participants').select('id, organization_id, is_demo').in('id', pids).then((x: any) => (x.data || []) as Row[]) : [],
    // journey-guard: أسماء المراجعين في تقرير المعايرة للإدارة وحدها، لا اختيار ولا صلاحية
    emails.length ? db.from('experts').select('email, full_name').in('email', emails).then((x: any) => (x.data || []) as Row[]) : [],
    db.from('programs').select('id, name').then((x: any) => (x.data || []) as Row[], () => [] as Row[]),
    defaultProgramId().catch(() => null),
  ]);
  const cohorts = await cohortsMany(people).catch(() => new Map());
  const prBy = new Map((programs || []).map((x) => [x.id, x]));
  const programOf = (pid: string) => {
    const c = cohorts.get(pid);
    const id = c?.program_id || def;
    if (!id) return null;
    const pr = prBy.get(id);
    return { id, name: pr?.name || 'البرنامج' };
  };
  const names = new Map(experts.map((x) => [String(x.email).toLowerCase(), x.full_name]));
  return { success: true, since, report: calibrationOf(rows, { programOf, nameOf: (e) => names.get(e) || null }) };
}

export { secondTriggers };
