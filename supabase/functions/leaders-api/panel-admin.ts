// ════════════════════════════════════════════════════════════════
// لجنة التحكيم (التصور 2026-12-06، المرحلة الثانية): نقاط الإدارة admin.panel-*
// ════════════════════════════════════════════════════════════════
// تمتد على نواة المرحلة الأولى (panel.ts) ولا تكرر منطقها: الإعدادات والعضوية والإسناد والإعادة والإغلاق من هناك، وهنا
// القراءة المجمّعة للوحة الدفعة ولوحة القرار، وإعلان الدعوة بحد معدل، والتوزيع الآلي بمعاينة أولًا، والتجاوز بسبب، والتصدير،
// وبنود صندوق «ينتظرني». قبل الترحيل أو بلا صف: اللجنة مطفأة وكل قراءة فارغة، ولا يتغير شيء من القائم.
import { audit, db, Fail, mailButton, notify } from './core.ts';
import { bdi, esc, mailHello, mailShell, mailText } from '../_shared/mail.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { ownPairs, refuseOwn } from './own-work.ts';
import { balance, effectiveSettings, expectedLoad, judgeLoad, PANEL_ROLE } from './panel.js';
import { callAllowed, samePlan, itemView, panelExportRows, panelView, PANEL_MEMBER_ACTIONS, REASON_MIN, statusLine } from './panel-admin.js';
import { BULK_IDS_MAX } from './capstone-bulk.js';
import * as PN from './panel.ts';
import type { Admin } from './admin.ts';

type Body = Record<string, any>;
type Row = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/i.test(String(v || ''));
const absent = (e: any) => missingTable(e) || missingColumn(e);
const notReady = () => new Fail('لجنة التحكيم غير متاحة قبل ترحيل قاعدة البيانات', 503, 'not_migrated');
const rows = (r: any): Row[] => (r?.error ? [] : (r?.data || []) as Row[]);

async function cohortRow(id: unknown) {
  if (!isUuid(id)) throw new Fail('الدفعة مطلوبة', 400, 'cohort');
  const { data } = await db.from('cohorts').select('id, name, advisor_expert_id').eq('id', String(id)).maybeSingle();
  if (!data) throw new Fail('الدفعة غير موجودة', 404);
  return data as Row;
}
async function expertsBy(ids: string[]): Promise<Record<string, Row>> {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  // journey-guard: أسماء أعضاء اللجنة للعرض في لوحة الإدارة وحدها، لا اختيار ولا صلاحية
  const { data } = await db.from('experts').select('id, full_name, email, status').in('id', list);
  return Object.fromEntries(((data || []) as Row[]).map((e) => [e.id, e]));
}
// المشاركون الملتحقون بالدفعة (enrollments، بلا المنسحب)
async function cohortParticipants(cohortId: string): Promise<string[]> {
  const r: any = await db.from('enrollments').select('participant_id, status').eq('cohort_id', cohortId);
  return [...new Set(rows(r).filter((e) => e.status !== 'withdrawn').map((e) => e.participant_id))] as string[];
}
// فريق الدفعة (المجمع): المستشار وأعضاء cohort_experts. من خارجه يُضاف أولًا من «الفريق والمجموعات» (teamAdd)
async function poolOf(c: Row): Promise<Set<string>> {
  const t: any = await db.from('cohort_experts').select('expert_id').eq('cohort_id', c.id);
  const out = new Set<string>(rows(t).map((x) => x.expert_id));
  if (c.advisor_expert_id) out.add(c.advisor_expert_id);
  return out;
}
async function cohortAssignments(cohortId: string): Promise<Row[]> {
  const r: any = await db.from('panel_assignments').select('*').eq('cohort_id', cohortId);
  if (r.error && !absent(r.error)) console.error('panel assignments:', r.error.message || r.error);
  return rows(r);
}
async function panelRowsFor(versionIds: string[]): Promise<Row[]> {
  if (!versionIds.length) return [];
  const r: any = await db.from('capstone_assessments').select('id, participant_id, version_id, kind, decision, score, meta, note, author, created_at').in('version_id', versionIds).eq('kind', 'panel');
  return rows(r);
}

/** admin.panel-get: لوحة اللجنة في الدفعة */
export async function adminPanelGet(b: Body) {
  const c = await cohortRow(b.cohort_id);
  const now = Date.now();
  const [settings, members, assignments, pids] = await Promise.all([PN.getPanel(c.id), PN.listMembers(c.id), cohortAssignments(c.id), cohortParticipants(c.id)]);
  const panelRows = await panelRowsFor([...new Set(assignments.map((a) => a.version_id))]);
  const experts = await expertsBy(members.map((m) => m.expert_id));
  const subs: any = pids.length ? await db.from('capstones').select('participant_id, status').in('participant_id', pids).in('status', ['submitted', 'accepted', 'approved']) : { data: [] };
  const v = panelView({ settings, members, experts, cohort: c, assignments, panelRows, initiatives: rows(subs).length, now });
  // المجمع للترشيح: فريق الدفعة ممن ليس عضوًا بعد
  const pool = [...await poolOf(c)].filter((id) => !members.some((m) => m.expert_id === id));
  const poolExperts = await expertsBy(pool);
  return { success: true, cohort: { id: c.id, name: c.name }, ...v, line: statusLine(v), pool: Object.values(poolExperts).map((e) => ({ id: e.id, full_name: e.full_name })) };
}

const SETTABLE = ['enabled', 'seats', 'per_initiative', 'review_days', 'call_closes_at', 'call_closed', 'brief_note'] as const;
const RANGE: Record<string, [number, number]> = { seats: [1, 6], per_initiative: [1, 6], review_days: [1, 60] };
/** admin.panel-set: الإعدادات الأربعة وملاحظة الدفعة وإغلاق الدعوة. الإطفاء يطبّق السُّلّم فورًا (upsertPanel) */
export async function adminPanelSet(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  const patch: Record<string, unknown> = {};
  for (const k of SETTABLE) {
    if (!(k in b)) continue;
    const v = b[k];
    if (k in RANGE) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < RANGE[k][0] || n > RANGE[k][1]) throw new Fail(`القيمة خارج المدى (${RANGE[k][0]} إلى ${RANGE[k][1]})`, 400, k);
      patch[k] = n;
    } else if (k === 'enabled' || k === 'call_closed') patch[k] = v === true;
    else if (k === 'brief_note') patch[k] = v == null ? null : String(v).slice(0, 2000);
    else if (k === 'call_closes_at') patch[k] = v ? new Date(String(v)).toISOString() : null;
  }
  if (!Object.keys(patch).length) throw new Fail('لا تغيير', 400, 'empty');
  const settings = await PN.upsertPanel(a.email, c.id, patch);
  return { success: true, settings };
}

export function panelCallMail(expert: string | null, cohort: string, line: string, link: string) {
  return mailShell(mailHello(expert),
    mailText(`فُتحت دعوة لجنة تحكيم مبادرات «${bdi(cohort)}». ${esc(line)}. إن رغبت بالتحكيم فتطوّع من لوحتك، ويقبل فريق البرنامج المتطوعين حسب المقاعد.`)
    + mailButton(link, 'افتح لوحة الخبير'),
    { family: 'capstone', preheader: 'دعوة لجنة التحكيم', footnote: '' });
}
/** admin.panel-call: إعلان الدعوة لفريق الدفعة. مرة في اليوم (حد المعدل): الإعادة في اليوم نفسه لا ترسل شيئًا */
export async function adminPanelCall(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  const settings = await PN.getPanel(c.id);
  if (!settings.enabled) throw new Fail('فعّل اللجنة قبل إعلان الدعوة', 409, 'disabled');
  // دعوة أغلقتها الإدارة يدويًا لا يعيد الإعلان فتحها خفية: تُفتح صراحة أولًا
  if (settings.call_closed) throw new Fail('الدعوة مغلقة: افتحها أولًا ثم أعلنها', 409, 'call_closed');
  if (!callAllowed(settings, Date.now())) return { success: true, sent: 0, already: true };
  const members = await PN.listMembers(c.id);
  const decided = new Set(members.map((m) => m.expert_id));
  const ids = [...await poolOf(c)].filter((id) => !decided.has(id));
  const experts = await expertsBy(ids);
  const now = new Date().toISOString();
  await PN.upsertPanel(a.email, c.id, { call_announced_at: now });
  const pids = await cohortParticipants(c.id);
  const subs: any = pids.length ? await db.from('capstones').select('participant_id').in('participant_id', pids).in('status', ['submitted', 'accepted', 'approved']) : { data: [] };
  const load = expectedLoad(rows(subs).length, settings.per_initiative, Math.max(settings.seats, 1));
  const line = `${settings.seats} مقاعد · نحو ${load} مبادرات لكل محكّم · ${settings.review_days} أيام لكل مبادرة${settings.call_closes_at ? ` · تُغلق ${String(settings.call_closes_at).slice(0, 10)}` : ''}`;
  const { SITES } = await import('../_shared/sites.js');
  let sent = 0;
  for (const e of Object.values(experts)) {
    if (e.status && !['active', 'approved'].includes(e.status)) continue;
    try {
      await notify({ to: e.email, subject: `دعوة لجنة تحكيم «${c.name}»`, html: panelCallMail(e.full_name, c.name, line, `${SITES.leaders}/x`),
        category: 'expert_work', recipient: { kind: 'expert', id: e.id }, ref: `panel-call:${c.id}` });
      sent++;
    } catch (err) { console.error('panel call:', (err as Error)?.message || err); }
    // عنصر في مركز رسائل الخبير (الفئة panel) بجانب البريد، على مرجع عضويته فيحلّ محله أي حدث عضوية لاحق
    const { panelNote } = await import('./panel-notes.ts');
    await panelNote(e.id, `panel:m:${c.id}`, 'call', { name: `«${c.name}»` });
  }
  await audit('admin', a.email, 'panel.call', 'cohort_panels', c.id, null, { sent, line });
  return { success: true, sent };
}

/** admin.panel-member: قبول/رفض المتطوع، ترشيح خبير من فريق الدفعة، اختيار الرئيس، إزالة عضو */
export async function adminPanelMember(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  // member_action من اللوحة: حقل action في الطلب هو اسم الفعل نفسه (admin.panel-member) فلا يحمل غيره
  const action = String(b.member_action || b.action || '');
  if (!PANEL_MEMBER_ACTIONS.includes(action)) throw new Fail('إجراء غير معروف', 400, 'action');
  const expertId = String(b.expert_id || '');
  if (!isUuid(expertId)) throw new Fail('اختر الخبير', 400, 'expert');
  const settings = await PN.getPanel(c.id);
  const members = await PN.listMembers(c.id);
  const m = members.find((x) => x.expert_id === expertId);
  if (action === 'chair') {
    if (m?.status !== 'accepted') throw new Fail('الرئيس من الأعضاء المقبولين', 409, 'not_accepted');
    await PN.upsertPanel(a.email, c.id, { chair_expert_id: expertId });
  } else if (action === 'invite') {
    if (m && m.status !== 'declined') throw new Fail('الخبير في اللجنة أصلًا', 409, 'exists');
    if (!(await poolOf(c)).has(expertId)) throw new Fail('أضفه إلى فريق الدفعة أولًا من «الفريق والمجموعات»', 409, 'not_in_pool');
    await PN.setMemberStatus(a.email, 'admin', c.id, expertId, 'invited');
  } else if (action === 'accept') {
    if (!m) throw new Fail('الخبير ليس متطوعًا ولا مرشحًا', 409, 'not_member');
    if (m.status !== 'accepted' && members.filter((x) => x.status === 'accepted').length >= settings.seats) throw new Fail('المقاعد ممتلئة: ارفع عدد المقاعد أولًا', 409, 'full');
    await PN.setMemberStatus(a.email, 'admin', c.id, expertId, 'accepted');
  } else {
    // decline وremove: كلاهما يعيد إسناداته المفتوحة إلى المجمع، وما سلّمه يبقى
    if (!m) throw new Fail('الخبير ليس في اللجنة', 409, 'not_member');
    await PN.setMemberStatus(a.email, 'admin', c.id, expertId, 'declined');
    if (settings.chair_expert_id === expertId) await PN.upsertPanel(a.email, c.id, { chair_expert_id: null });
  }
  return { success: true };
}

// البنود القابلة للإسناد في الدفعة: وثيقة مسلَّمة بانتظار المراجعة، وآخر نسخة غير خط الأساس
async function assignableItems(c: Row, only: string[] | null) {
  const cohortId = c.id;
  let pids = await cohortParticipants(cohortId);
  if (only) pids = pids.filter((id) => only.includes(id));
  if (!pids.length) return [];
  const caps: any = await db.from('capstones').select('participant_id, status').in('participant_id', pids).eq('status', 'submitted');
  const subm = rows(caps).map((r) => r.participant_id);
  if (!subm.length) return [];
  const [vs, ps, so]: any[] = await Promise.all([
    db.from('capstone_versions').select('id, participant_id, version, kind').in('participant_id', subm).neq('kind', 'baseline'),
    // counting-exempt: أسماء ومعرّفات للعرض والإسناد في لوحة اللجنة، لا عدّ
    db.from('participants').select('id, full_name, organization_id, is_demo').in('id', subm),
    db.from('capstone_second_opinions').select('participant_id, expert_id, status').in('participant_id', subm),
  ]);
  const latest = new Map<string, Row>();
  for (const v of rows(vs)) { const p = latest.get(v.participant_id); if (!p || Number(v.version) > Number(p.version)) latest.set(v.participant_id, v); }
  // نسخة أُغلقت نتيجتها لا تُسند من جديد (إسناد لا يُحسم أبدًا: النبضة تتخطاها والتسليم مرفوض)
  const vids = [...latest.values()].map((v) => v.id);
  const cl: any = vids.length ? await db.from('capstone_assessments').select('version_id').in('version_id', vids).eq('kind', 'panel').eq('decision', 'panel_close') : { data: [] };
  const closedV = new Set(rows(cl).map((x) => x.version_id));
  const pmap = new Map(rows(ps).map((p) => [p.id, p]));
  // عضو اللجنة الذي هو صاحب الوثيقة لا يُرشَّح لها (own-work.ts)
  const judges = await PN.listMembers(cohortId);
  const own = judges.length ? await ownPairs(Object.values(await expertsBy(judges.map((m: Row) => m.expert_id))) as any[]) : () => false;
  const out: Row[] = [];
  for (const pid of subm) {
    const v = latest.get(pid);
    const p = pmap.get(pid);
    if (!v || !p || closedV.has(v.id)) continue;
    // مرشد المبادرة (مستشار مجموعته أو الدفعة)؛ تعذّر قراءته: مستشار الدفعة، فلا يُسند المرشد خطأً
    let advisor: string | null = null;
    try { advisor = (await (await import('./advisor.ts')).advisorDetail(p as any)).expert?.id || null; } catch { advisor = null; }
    advisor ||= c.advisor_expert_id || null;
    const second = rows(so).find((s) => s.participant_id === pid && s.status !== 'cancelled')?.expert_id || null;
    out.push({ participant_id: pid, name: p.full_name, version_id: v.id, organization_id: p.organization_id || null, advisor_expert_id: advisor, second_expert_id: second, own_expert_ids: judges.map((m: Row) => m.expert_id).filter((id: string) => own(id, pid)) });
  }
  return out;
}

/**
 * admin.panel-assign: mode manual (participant_id + expert_id) أو auto (توزيع بالأقل حملًا على المحددة أو كل الدفعة).
 * dry_run: معاينة بلا كتابة (الافتراضي للآلي). allow_advisor مع سبب: تجاوز استبعاد مرشد المبادرة
 */
export async function adminPanelAssign(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  const settings = await PN.getPanel(c.id);
  if (!settings.enabled) throw new Fail('اللجنة مطفأة في هذه الدفعة', 409, 'disabled');
  const allowAdvisor = b.allow_advisor === true;
  if (allowAdvisor && String(b.reason || '').trim().length < REASON_MIN) throw new Fail('اكتب سبب إسناد المرشد (عشرة أحرف على الأقل)', 400, 'reason');
  const members = await PN.listMembers(c.id);
  const existing = await cohortAssignments(c.id);
  const live = existing.filter((x) => x.status !== 'released');
  // الحمل كل ما بين يدي المحكّم غير المُعاد (مسند فُتح أو لم يُفتح، ومسلَّم)، والطاقة على بنود الدفعة كلها لا الباقية وحدها
  const load = judgeLoad(live);
  const ids = Array.isArray(b.participant_ids) ? b.participant_ids.filter(isUuid).slice(0, BULK_IDS_MAX).map(String) : b.participant_id ? [String(b.participant_id)] : null;
  const docs: Row[] = (await assignableItems(c, ids)).map((it: Row) => ({ ...it, assigned: live.filter((x) => x.version_id === it.version_id).map((x) => x.expert_id) }));
  const accepted = members.filter((m) => m.status === 'accepted').length;
  const capacity = expectedLoad(new Set([...live.map((x) => x.version_id), ...docs.map((d) => d.version_id)]).size, settings.per_initiative, accepted);
  let plan: { version_id: string; expert_id: string }[];
  if (b.mode === 'manual') {
    const expertId = String(b.expert_id || '');
    const it = docs[0];
    if (!it || ids?.length !== 1) throw new Fail('الوثيقة ليست بانتظار المراجعة في هذه الدفعة', 409, 'not_assignable');
    const { eligibleJudges } = await import('./panel.js');
    if (!eligibleJudges(it as any, members, { allowAdvisor }).includes(expertId)) throw new Fail('المحكّم غير مؤهل لهذه المبادرة (تضارب أو ليس عضوًا مقبولًا أو مسند أصلًا)', 409, 'ineligible');
    plan = [{ version_id: it.version_id, expert_id: expertId }];
  } else plan = balance(docs as any, members, { per_initiative: settings.per_initiative, load, capacity, allowAdvisor });
  const byV = new Map(docs.map((it) => [it.version_id, it]));
  const experts = await expertsBy(plan.map((p) => p.expert_id));
  const preview = plan.map((p) => ({ ...p, participant_id: byV.get(p.version_id)?.participant_id, participant: byV.get(p.version_id)?.name || '', expert: experts[p.expert_id]?.full_name || '' }));
  const short = docs.filter((it) => it.assigned.length + plan.filter((p) => p.version_id === it.version_id).length < settings.per_initiative).length;
  if ((b.dry_run ?? b.dryRun) !== false) return { success: true, dryRun: true, plan: preview, docs: docs.length, short, capacity };
  // التطبيق ينفّذ الخطة المعاينة بعينها: تغيّرت البيانات بعد المعاينة فتُرفض وتُعاد المعاينة، لا تُطبَّق خطة أخرى خفية
  if (Array.isArray(b.expect_plan) && !samePlan(b.expect_plan, plan)) throw new Fail('تغيّرت الخطة منذ المعاينة؛ راجع المعاينة الجديدة ثم طبّقها', 409, 'plan_changed');
  let done = 0;
  const failed: string[] = [];
  for (const p of preview) {
    try {
      await PN.assign(a.email, { participantId: String(p.participant_id), versionId: p.version_id, cohortId: c.id, expertId: p.expert_id });
      done++;
    } catch (e) { failed.push(`${p.participant}: ${(e as Error)?.message || e}`); }
  }
  if (allowAdvisor) await audit('admin', a.email, 'panel.allow-advisor', 'cohort_panels', c.id, null, { reason: String(b.reason).trim(), n: done });
  return { success: true, dryRun: false, assigned: done, failed, short };
}

/** admin.panel-release: إعادة إسناد إلى المجمع (assigned وحده، وما سُلّم يبقى) */
export async function adminPanelRelease(a: Admin, b: Body) {
  if (!isUuid(b.id)) throw new Fail('بيانات ناقصة');
  const ok = await PN.release(a.email, 'admin', String(b.id), 'admin');
  if (!ok) throw new Fail('الإسناد ليس قائمًا (سُلّم أو أُعيد)', 409, 'not_open');
  return { success: true };
}

/**
 * admin.panel-unassign {cohort_id, participant_ids, dry_run}: إلغاء الإسناد الجماعي من شريط اللجنة في قائمة المبادرات.
 * يعيد إلى المجمع كل إسناد قائم (assigned) للمحددة في الدفعة، وما سُلّم يبقى. المعاينة أولًا (الافتراضي) بعدد ما يُعاد
 */
export async function adminPanelUnassign(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  const ids = Array.isArray(b.participant_ids) ? [...new Set(b.participant_ids.filter(isUuid).map(String))].slice(0, BULK_IDS_MAX) : [];
  if (!ids.length) throw new Fail('حدّد المبادرات أولًا', 400, 'ids');
  const open = (await cohortAssignments(c.id)).filter((x) => x.status === 'assigned' && ids.includes(x.participant_id));
  if ((b.dry_run ?? b.dryRun) !== false) return { success: true, dryRun: true, open: open.length, items: new Set(open.map((x) => x.participant_id)).size };
  let released = 0;
  for (const x of open) if (await PN.release(a.email, 'admin', x.id, 'admin')) released++;
  await audit('admin', a.email, 'panel.unassign-bulk', 'cohort_panels', c.id, null, { participants: ids.length, released });
  return { success: true, dryRun: false, released };
}

async function latestPanelVersion(participantId: string): Promise<{ version_id: string | null; list: Row[] }> {
  const r: any = await db.from('panel_assignments').select('*').eq('participant_id', participantId).order('created_at', { ascending: false });
  if (r.error) { if (absent(r.error)) return { version_id: null, list: [] }; throw new Fail('تعذّر قراءة اللجنة الآن', 503, 'busy'); }
  const all = (r.data || []) as Row[];
  const v = all[0]?.version_id || null;
  return { version_id: v, list: all.filter((x) => x.version_id === v) };
}

/** admin.panel-close: «أغلق الآن» بسبب (يُجمَّع مما سُلّم)، أو تجاوز بدرجة وسبب (لا يدخل المتوسط أبدًا). للإدارة وحدها */
export async function adminPanelClose(a: Admin, b: Body) {
  if (!isUuid(b.participant_id)) throw new Fail('بيانات ناقصة');
  await refuseOwn(a.email, String(b.participant_id));
  const reason = String(b.reason || '').trim();
  if (reason.length < REASON_MIN) throw new Fail('اكتب السبب (عشرة أحرف على الأقل)', 400, 'reason');
  const { version_id: v } = await latestPanelVersion(String(b.participant_id));
  if (!v) throw new Fail('لا لجنة على هذه المبادرة', 409, 'no_panel');
  if (b.override != null) {
    const score = Number(b.override);
    if (!Number.isFinite(score) || score < 0 || score > 100) throw new Fail('الدرجة من 0 إلى 100', 400, 'score');
    // counting-exempt: أسماء ومعرّفات للعرض والإسناد في لوحة اللجنة، لا عدّ
    const { data: p } = await db.from('participants').select('*').eq('id', String(b.participant_id)).maybeSingle();
    if (!p) throw new Fail('المشارك غير موجود', 404);
    const { recordAssessment } = await import('./capstone.ts');
    await recordAssessment(p, { kind: 'panel', decision: 'override', score, note: reason, by: a.email, as: PANEL_ROLE, versionId: v, meta: { reason } });
    await audit('admin', a.email, 'panel.override', 'capstone_versions', v, null, { score, reason });
    return { success: true, override: score };
  }
  const r = await PN.closeItem(v, 'admin', a.email);
  if ((r as any).already) throw new Fail('أُغلقت النتيجة من قبل؛ استعمل التجاوز', 409, 'closed');
  if (!(r as any).closed) throw new Fail('لا تقييم مسلَّم بعد؛ استعمل التجاوز أو أعد الإسناد', 409, 'empty');
  await audit('admin', a.email, 'panel.close-now', 'capstone_versions', v, null, { reason });
  return { success: true, ...r };
}

// وثيقة بانتظار المراجعة في دفعة لجنتها مفعّلة ولم يُسند منها شيء بعد: كتلة بلا محكّمين وفيها الإسناد اليدوي وحده.
// خارج ذلك (لا دفعة، أو اللجنة مطفأة، أو ليست قابلة للإسناد): null فلا تظهر الكتلة كما كان
async function unassignedItem(participantId: string) {
  try {
    const en: any = await db.from('enrollments').select('cohort_id, status').eq('participant_id', participantId);
    for (const cid of [...new Set(rows(en).filter((x) => x.status !== 'withdrawn').map((x) => x.cohort_id))] as string[]) {
      const settings = await PN.getPanel(cid);
      if (!settings.enabled) continue;
      const { data: c } = await db.from('cohorts').select('id, name, advisor_expert_id').eq('id', cid).maybeSingle();
      if (!c) continue;
      const it = (await assignableItems(c as Row, [participantId]))[0];
      if (!it) continue;
      const members = await PN.listMembers(cid);
      const { eligibleJudges } = await import('./panel.js');
      const ok = eligibleJudges(it as any, members, { allowAdvisor: true });
      const experts = await expertsBy(ok);
      return { version_id: it.version_id, cohort_id: cid, enabled: true, unassigned: true, state: null, judges: [], result: null, override: null, preview: null,
        pool: ok.map((id) => ({ id, full_name: experts[id]?.full_name || '', advisor: id === it.advisor_expert_id })) };
    }
  } catch (e) { console.error('panel unassigned item:', (e as Error)?.message || e); }
  return null;
}

/** admin.panel-item: كتلة «اللجنة» في لوحة القرار. لا لجنة على المبادرة: { panel: null } فلا تظهر الكتلة */
export async function adminPanelItem(b: Body) {
  if (!isUuid(b.participant_id)) throw new Fail('بيانات ناقصة');
  const { version_id: v, list } = await latestPanelVersion(String(b.participant_id));
  if (!v) return { success: true, panel: await unassignedItem(String(b.participant_id)) };
  const r: any = await db.from('capstone_assessments').select('id, kind, decision, scores, score, note, rubric, meta, author, created_at').eq('version_id', v).in('kind', ['expert', 'panel']);
  const all = rows(r);
  const experts = await expertsBy(list.map((x) => x.expert_id));
  const rubric = all.find((x) => Array.isArray(x.rubric) && x.rubric.length)?.rubric || [];
  const settings = effectiveSettings(await PN.getPanel(list[0].cohort_id));
  const members = await PN.listMembers(list[0].cohort_id);
  const pool = members.filter((m) => m.status === 'accepted' && !list.some((x) => x.expert_id === m.expert_id && x.status !== 'released'));
  const poolExperts = await expertsBy(pool.map((m) => m.expert_id));
  // مرشد المبادرة مستبعد افتراضيًا (قرار المالك): يُعلَّم في المجمع فلا يُسند إلا بتجاوز بسبب (allow_advisor)
  let advisor: string | null = null;
  try {
    // counting-exempt: معرّف المشارك لقراءة مرشده، لا عدّ
    const { data: p } = await db.from('participants').select('*').eq('id', String(b.participant_id)).maybeSingle();
    if (p) advisor = (await (await import('./advisor.ts')).advisorDetail(p as any)).expert?.id || null;
  } catch { advisor = null; }
  // كالمجمع في الإسناد (assignableItems): تعذّر قراءة المرشد يعود إلى مستشار الدفعة، فيُعلَّم ولا يُرفض الإسناد بلا تفسير
  if (!advisor) {
    const co: any = await db.from('cohorts').select('advisor_expert_id').eq('id', list[0].cohort_id).maybeSingle();
    advisor = co?.data?.advisor_expert_id || null;
  }
  return {
    success: true,
    panel: { version_id: v, cohort_id: list[0].cohort_id, enabled: settings.enabled, ...itemView({ assignments: list, rows: all, experts, rubric, now: Date.now() }),
      pool: Object.values(poolExperts).map((e) => ({ id: e.id, full_name: e.full_name, advisor: e.id === advisor })) },
  };
}

/** admin.panel-export: صفوف الإسنادات لزر التصدير الموحد (لا CSV في اللوحة)، بلا بريد ولا ملاحظات (الحد الأدنى) */
export async function adminPanelExport(a: Admin, b: Body) {
  const c = await cohortRow(b.cohort_id);
  const list = await cohortAssignments(c.id);
  const [experts, ps, as]: any[] = await Promise.all([
    expertsBy(list.map((x) => x.expert_id)),
    // counting-exempt: أسماء ومعرّفات للعرض والإسناد في لوحة اللجنة، لا عدّ
    list.length ? db.from('participants').select('id, full_name').in('id', [...new Set(list.map((x) => x.participant_id))]) : { data: [] },
    list.some((x) => x.assessment_id) ? db.from('capstone_assessments').select('id, score').in('id', list.map((x) => x.assessment_id).filter(Boolean)) : { data: [] },
  ]);
  const names = new Map(rows(ps).map((p) => [p.id, p.full_name]));
  const scores = new Map(rows(as).map((x) => [x.id, x.score]));
  const out = panelExportRows(list.map((x) => ({ participant: names.get(x.participant_id) || '', expert: experts[x.expert_id]?.full_name || '', status: x.status,
    assigned_at: x.created_at, opened_at: x.opened_at, due_date: x.due_date, score: x.assessment_id ? scores.get(x.assessment_id) ?? '' : '' })));
  await audit('admin', a.email, 'panel.export', 'cohort_panels', c.id, null, { rows: list.length });
  return { success: true, rows: out };
}
