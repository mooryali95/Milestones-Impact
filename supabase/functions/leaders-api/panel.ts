// ════════════════════════════════════════════════════════════════
// لجنة التحكيم الديناميكية (التصور المعتمد 2026-12-06، المرحلة الأولى: النواة): القراءة والكتابة
// ════════════════════════════════════════════════════════════════
// المنطق الخالص في panel.js. هنا القراءة والكتابة بتسامح: غياب الجداول قبل الترحيل (20261206100000) يُعامل لجنة مطفأة،
// فلا يتغير شيء من مسار المقرّر الواحد القائم. الانتقالات تحرسها شروطها (update … where status='assigned')،
// والتجميع مرة واحدة يحرسه فهرس فريد جزئي. كل فعل للإدارة أو الخبير يُكتب في audit_log.
import { audit, db, Fail } from './core.ts';
import { missingColumn, missingTable } from './missing-column.ts';
import { refuseOwn } from './own-work.ts';
import {
  waitlistFront, aggregate, assignDue, closeMeta, resolveChair, effectiveSettings, itemDue, MEMBER_STATUSES, panelStep, PANEL_ROLE, RELEASE_REASONS, settingsSnapshot,
} from './panel.js';

type Actor = 'admin' | 'system' | 'expert';
const absent = (e: any) => missingTable(e) || missingColumn(e);
const nowIso = (now: Date | string | number = Date.now()) => new Date(now).toISOString();
// إشعار المحكّم في مركزه (المرحلة الثالثة، panel-notes.ts): عنصر واحد لكل مرجع يُحدَّث في مكانه، وتعذّره لا يُفشل الفعل
// الاسم محايد («مشارك 312»): المحكّم يقيّم العمل لا صاحبه
async function note(expertId: string | null | undefined, ref: string, kind: string, x: { name?: string; participantId?: string; due?: string | null; hold?: boolean } = {}) {
  try {
    const N = await import('./panel-notes.ts');
    return await N.panelNote(expertId, ref, kind, { name: x.name ?? await (await import('./blind-name.ts')).panelNameOf(x.participantId), due: x.due ?? null, hold: x.hold === true });
  } catch (e) { console.error('panel note:', (e as Error)?.message || e); return false; }
}
const refItem = (id: string) => `panel:a:${id}`;
/** موعد إسناد مُدّد من ملف المشارك (admin.due-extend): إشعار المحكّم نفسه يُحدَّث في مكانه بالموعد الجديد */
export async function dueChanged(id: string, expertId: string | null, participantId: string | null, due: string) {
  return await note(expertId, refItem(id), 'assigned', { participantId: participantId || undefined, due, hold: true });
}

/** إعدادات لجنة الدفعة الفعلية. غياب الصف أو الجدول: مطفأة */
export async function getPanel(cohortId: string | null | undefined) {
  if (!cohortId) return effectiveSettings(null);
  const r: any = await db.from('cohort_panels').select('*').eq('cohort_id', cohortId).maybeSingle();
  if (r.error) { if (!absent(r.error)) console.error('panel settings:', r.error.message || r.error); return effectiveSettings(null); }
  return effectiveSettings(r.data || null);
}

const EDITABLE = ['enabled', 'seats', 'per_initiative', 'review_days', 'call_closes_at', 'call_closed', 'call_announced_at', 'chair_expert_id', 'brief_note'] as const;
/** حفظ إعدادات اللجنة (الإدارة). الإطفاء يطبّق السُّلّم فورًا: يُلغى المفتوح، ويُجمَّع ما سُلّم */
export async function upsertPanel(actor: string | null, cohortId: string, patch: Record<string, unknown>, actorType: Actor = 'admin') {
  if (!cohortId) throw new Fail('الدفعة مطلوبة', 400, 'cohort');
  const { data: read, error } = await db.from('cohort_panels').select('*').eq('cohort_id', cohortId).maybeSingle();
  if (error) throw new Fail('لجنة التحكيم غير متاحة بعد', 503, 'panel_unavailable');
  const before = read ? { ...(read as any) } : null;
  const row: Record<string, unknown> = { cohort_id: cohortId, updated_by: actor, updated_at: nowIso() };
  for (const k of EDITABLE) if (k in patch) row[k] = patch[k];
  const { error: e2 } = await db.from('cohort_panels').upsert(row, { onConflict: 'cohort_id' });
  if (e2) throw new Fail('تعذّر حفظ إعدادات اللجنة، حاول بعد قليل', 503, 'busy');
  await audit(actorType as any, actor, 'panel.settings', 'cohort_panels', cohortId, before || null, row);
  const after = effectiveSettings({ ...(before || {}), ...row });
  if ((before as any)?.enabled && !after.enabled) await sweepCohort(cohortId, Date.now());
  // رفع المقاعد (أو تفعيل لجنة لها متطوعون) يشغر مقاعد: تُرقّى مقدمة قائمة الانتظار
  else if (after.enabled && ('seats' in patch || 'enabled' in patch)) {
    const was = effectiveSettings(before);
    if (!was.enabled || after.seats > was.seats) await promoteWaitlist(actor, cohortId, actorType);
  }
  return after;
}

export async function listMembers(cohortId: string): Promise<any[]> {
  const r: any = await db.from('panel_members').select('*').eq('cohort_id', cohortId);
  if (r.error) { if (!absent(r.error)) console.error('panel members:', r.error.message || r.error); return []; }
  return r.data || [];
}

/** حالة العضوية. الرفض يعيد إسنادات الخبير المفتوحة في الدفعة إلى المجمع (removed)، وما سلّمه يبقى */
export async function setMemberStatus(actor: string | null, actorType: Actor, cohortId: string, expertId: string, status: string, o: { briefAck?: boolean } = {}) {
  if (!MEMBER_STATUSES.includes(status)) throw new Fail('حالة غير معروفة', 400, 'status');
  const { data: read } = await db.from('panel_members').select('*').eq('cohort_id', cohortId).eq('expert_id', expertId).maybeSingle();
  const before = read ? { ...(read as any) } : null;
  const row: Record<string, unknown> = { cohort_id: cohortId, expert_id: expertId, status, decided_by: actor, decided_at: nowIso() };
  if (o.briefAck && !(before as any)?.brief_ack_at) row.brief_ack_at = nowIso();
  const { error } = await db.from('panel_members').upsert(row, { onConflict: 'cohort_id,expert_id' });
  if (error) throw new Fail('تعذّر حفظ العضوية، حاول بعد قليل', 503, 'busy');
  await audit(actorType as any, actor, 'panel.member', 'panel_members', `${cohortId}:${expertId}`, before || null, row);
  // الترشيح والقبول والرفض يصل المحكّم في عنصر عضويته الواحد. تطوعه هو لا يحتاج إشعارًا
  if (status !== 'volunteered' && (status !== (before as any)?.status)) await note(expertId, `panel:m:${cohortId}`, status, { name: '' });
  if (status === 'declined') {
    const { data: open } = await db.from('panel_assignments').select('id').eq('cohort_id', cohortId).eq('expert_id', expertId).eq('status', 'assigned');
    for (const a of (open || []) as any[]) await release(actor, actorType, a.id, 'removed');
  }
  // خروج مقبول (رفض أو إزالة أو اعتذار) يشغر مقعدًا: تُرقّى مقدمة قائمة الانتظار
  if ((before as any)?.status === 'accepted' && status !== 'accepted') await promoteWaitlist(actor, cohortId, actorType);
  return row;
}

/**
 * الترقية من قائمة الانتظار عند شغور مقعد (قرار المالك: القبول للإدارة وحدها). مقدمة القائمة بعدد المقاعد الشاغرة يصلها
 * عنصر «شغر مقعد» على مرجع عضويتها، وتتقدم في صندوق الإدارة (panelInboxSrc: promoted). لا تُغيَّر حالة أحد.
 * محروسة: اللجنة المطفأة لا شيء، وتكرار الحدث لا يكرر الإشعار ولا التدقيق (panelNote لا يغيّر العنصر نفسه مرتين). يعيد عدد من رُقّي
 */
export async function promoteWaitlist(actor: string | null, cohortId: string, actorType: Actor = 'system') {
  try {
    const settings = await getPanel(cohortId);
    if (!settings.enabled) return 0;
    const front = waitlistFront(settings, await listMembers(cohortId));
    let n = 0;
    for (const id of front) {
      if (!(await note(id, `panel:m:${cohortId}`, 'seat_open', { name: '' }))) continue;
      n++;
      await audit(actorType as any, actor, 'panel.promote', 'panel_members', `${cohortId}:${id}`, { status: 'volunteered', waiting: true }, { status: 'volunteered', waiting: false });
    }
    return n;
  } catch (e) {
    console.error('panel promote:', (e as Error)?.message || e);
    return 0;
  }
}

/** إسناد نسخة إلى محكّم، بلقطة الإعدادات وقت الإسناد. موعد إعادة الإسناد اليدوية لا يتجاوز «الاستحقاق + المهلة الإضافية» */
export async function assign(actor: string | null, a: { participantId: string; versionId: string; cohortId: string; expertId: string; rubricFingerprint?: string | null }, now: Date | string | number = Date.now()) {
  // لا يُسند إلى محكّم عمله هو (own-work.ts)
  // journey-guard: بريد المحكّم بمعرّفه للمنع وحده، وأهليته يحكمها المستدعي
  const { data: judge } = await db.from('experts').select('id, email').eq('id', a.expertId).maybeSingle();
  await refuseOwn((judge as any)?.email, a.participantId);
  const settings = await getPanel(a.cohortId);
  const { data: prior } = await db.from('panel_assignments').select('due_date, settings_snapshot').eq('version_id', a.versionId);
  const base = itemDue((prior || []) as any[]);
  const cap = Number.isFinite(base) ? base + Number(((prior as any[])[0]?.settings_snapshot?.grace_days ?? settings.grace_days)) * 86400000 : NaN;
  const row = {
    participant_id: a.participantId, version_id: a.versionId, cohort_id: a.cohortId, expert_id: a.expertId, status: 'assigned',
    due_date: assignDue(settings, now, cap), settings_snapshot: settingsSnapshot(settings), rubric_fingerprint: a.rubricFingerprint || null, assigned_by: actor,
  };
  const { data: ins, error } = await db.from('panel_assignments').insert(row).select('id');
  if (error) throw new Fail(error.code === '23505' ? 'المحكّم مسند إلى هذه النسخة أصلًا' : 'تعذّر الإسناد، حاول بعد قليل', error.code === '23505' ? 409 : 503, error.code === '23505' ? 'duplicate' : 'busy');
  await audit('admin', actor, 'panel.assign', 'panel_assignments', a.versionId, null, row);
  const id = ((Array.isArray(ins) ? ins[0] : ins) as any)?.id;
  // بريد الإسناد مجمّع لكل محكّم مرة في اليوم (طابور القرار، decision-queue.js: النوع panel)، لا بريد لكل إسناد
  if (id) await note(a.expertId, refItem(id), 'assigned', { participantId: a.participantId, due: row.due_date, hold: true });
  return { ...row, id: id || null };
}

/** إعادة الإسناد إلى المجمع، محروسة بحالة assigned فلا تمس ما سُلّم. يعيد true إن تغيّر الصف */
export async function release(actor: string | null, actorType: Actor, id: string, reason: string) {
  if (!RELEASE_REASONS.includes(reason)) throw new Fail('سبب غير معروف', 400, 'reason');
  const { data, error } = await db.from('panel_assignments').update({ status: 'released', release_reason: reason, updated_at: nowIso() })
    .eq('id', id).eq('status', 'assigned').select('id, version_id, expert_id, participant_id');
  if (error) { if (!absent(error)) console.error('panel release:', error.message || error); return false; }
  const hit = ((data || []) as any[])[0];
  if (!hit) return false;
  await audit(actorType as any, actor, 'panel.release', 'panel_assignments', id, { status: 'assigned' }, { status: 'released', reason, version_id: hit.version_id, expert_id: hit.expert_id });
  await note(hit.expert_id, refItem(id), 'released', { participantId: hit.participant_id });
  return true;
}

/** أول فتح وحده (لا آخر ظهور): idempotent */
export async function markOpened(id: string, expertId: string) {
  const { error } = await db.from('panel_assignments').update({ opened_at: nowIso() }).eq('id', id).eq('expert_id', expertId).is('opened_at', null);
  if (error && !absent(error)) console.error('panel opened:', error.message || error);
}

/** يربط تقييم الخبير بإسناده المفتوح على النسخة نفسها (من recordAssessment). لا إسناد: لا شيء. أي خطأ لا يُفشل القرار */
// journey-guard: هوية صاحب تقييم كُتب فعلًا بعد بوابة القرار، تُقرأ لربطه بإسناده وحده، لا اختيار ولا صلاحية
// exact: تسليم اللجنة (xp.panel-submit) يمرر الإسناد والصف الذي كتبه للتو، فيُربط بمعرّفيهما في كتابة واحدة محروسة بالحالة،
// لا بقراءة «أحدث صف للكاتب» التي قد تلتقط صفًا آخر إن تزامن تسليمان. وما بقي يتيمًا (تعذّر الربط بعد الكتابة) تصلحه النبضة
export async function linkSubmission(participantId: string, versionId: string | null, email: string | null, exact: { assignmentId: string; assessmentId: string } | null = null) {
  if (!versionId || !email) return null;
  try {
    const { data: ex } = await db.from('experts').select('id').eq('email', String(email).toLowerCase()).maybeSingle();
    if (!(ex as any)?.id) return null;
    let q = db.from('panel_assignments').select('id').eq('version_id', versionId).eq('expert_id', (ex as any).id).in('status', ['assigned', 'submitted']);
    if (exact) q = q.eq('id', exact.assignmentId);
    const r: any = await q;
    if (r.error || !(r.data || []).length) return null;
    let aid: string | null = exact?.assessmentId || null;
    if (!exact) {
      const { data: rows } = await db.from('capstone_assessments').select('id').eq('version_id', versionId).eq('kind', 'expert').eq('author', email)
        .order('created_at', { ascending: false }).limit(1);
      aid = ((rows || []) as any[])[0]?.id || null;
    }
    const id = r.data[0].id;
    // الأحدث يغلب قبل الإغلاق: الإسناد المسلَّم يُربط بالتقييم الجديد. الكتابة محروسة بالحالة، وتعذّرها يُعاد null فلا يُدّعى ربط لم يقع
    const up: any = await db.from('panel_assignments').update({ status: 'submitted', assessment_id: aid, updated_at: nowIso() }).eq('id', id).in('status', ['assigned', 'submitted']).select('id');
    if (up.error || !(up.data || []).length) return null;
    await audit('expert', email, 'panel.submit', 'panel_assignments', id, null, { version_id: versionId, assessment_id: aid, participant_id: participantId });
    await note((ex as any).id, refItem(id), 'submitted', { participantId });
    await stepVersion(versionId, Date.now());
    return id;
  } catch (e) {
    console.error('panel link:', (e as Error)?.message || e);
    return null;
  }
}

async function closedVersions(versionIds: string[]): Promise<Set<string>> {
  if (!versionIds.length) return new Set();
  const r: any = await db.from('capstone_assessments').select('version_id').in('version_id', versionIds).eq('kind', 'panel').eq('decision', 'panel_close');
  return new Set(((r.data || []) as any[]).map((x) => x.version_id));
}

/** الإغلاق والتجميع مرة واحدة (الفهرس الفريد). provisional: أقل من المطلوب، يُنشر للمشارك بعد 72 ساعة ما لم تتدخل الإدارة */
export async function closeItem(versionId: string, reason: string, by: string | null = null, now: Date | string | number = Date.now(), provisional?: boolean) {
  if ((await closedVersions([versionId])).has(versionId)) return { closed: false, already: true };
  const { data: as } = await db.from('panel_assignments').select('*').eq('version_id', versionId);
  const list = (as || []) as any[];
  if (!list.length) return { closed: false };
  const ids = list.map((a) => a.assessment_id).filter(Boolean);
  const { data: rows } = ids.length ? await db.from('capstone_assessments').select('id, kind, scores, score, rubric, created_at').in('id', ids) : { data: [] };
  const byId = new Map(((rows || []) as any[]).map((r) => [r.id, r]));
  const linked = list.filter((a) => a.status === 'submitted' && byId.has(a.assessment_id)).map((a) => ({ ...byId.get(a.assessment_id), assignment_id: a.id }));
  const per = Number(list[0]?.settings_snapshot?.per_initiative) || 2;
  const agg = aggregate(linked, (linked[0] as any)?.rubric || [], { n_assigned: list.filter((a) => a.status !== 'released' || a.assessment_id).length, per_initiative: per, reason });
  if (!agg.n) return { closed: false, n: 0 };
  const prov = provisional ?? agg.n < per;
  const { data: p } = await db.from('participants').select('*').eq('id', list[0].participant_id).maybeSingle();
  if (!p) return { closed: false };
  const { recordAssessment } = await import('./capstone.ts');
  await recordAssessment(p, { kind: 'panel', decision: 'panel_close', scores: agg.per_criterion, score: agg.score, by, as: PANEL_ROLE, versionId, meta: closeMeta(agg, now, prov) });
  // ما بقي مفتوحًا بعد الإغلاق يعود إلى المجمع، وما يصل بعده يُسجَّل ولا يُعاد التجميع إلا بإعادة فتح الإدارة
  for (const a of list.filter((x) => x.status === 'assigned')) await release(by, by ? 'admin' : 'system', a.id, reason === 'panel_off' ? 'panel_off' : 'expired');
  // من سلّم يُبلَّغ بالإغلاق في عنصر إسناده نفسه
  for (const a of list.filter((x) => x.status === 'submitted')) await note(a.expert_id, refItem(a.id), 'closed', { participantId: a.participant_id });
  await audit(by ? 'admin' : 'system', by, 'panel.close', 'capstone_versions', versionId, null, { ...agg, provisional: prov });
  // رئيس اللجنة: مطلوب ملخصه في عنصر النسخة (يُغلق حين يحفظه، panel-judge.ts)
  try {
    const cid = list[0].cohort_id;
    if (cid) {
      const [settings, members, co] = await Promise.all([getPanel(cid), listMembers(cid), db.from('cohorts').select('id, advisor_expert_id').eq('id', cid).maybeSingle()]);
      const chair = resolveChair(settings, members, (co as any).data || null);
      if (chair) await note(chair, `panel:s:${versionId}`, 'summary', { participantId: list[0].participant_id, due: new Date(new Date(now).getTime() + Number(settings.grace_days || 2) * 864e5).toISOString() });
    }
  } catch (e) { console.error('panel chair note:', (e as Error)?.message || e); }
  return { closed: true, ...agg, provisional: prov };
}

// خطوة السُّلّم لنسخة واحدة وتنفيذها
async function stepVersion(versionId: string, now: number, list?: any[], settings?: any, closed?: Set<string>) {
  const as = list || (((await db.from('panel_assignments').select('*').eq('version_id', versionId)).data || []) as any[]);
  if (!as.length) return 'none';
  const s = settings || await getPanel(as[0].cohort_id);
  const isClosed = (closed || await closedVersions([versionId])).has(versionId);
  const st = panelStep({ assignments: as, closed: isClosed }, now, s);
  if (st.action === 'remind') for (const a of as.filter((x: any) => (st.ids || []).includes(x.id))) await note(a.expert_id, refItem(a.id), 'due_soon', { participantId: a.participant_id, due: a.due_date });
  if (st.action === 'close' || st.action === 'close_provisional') await closeItem(versionId, st.reason, null, now, st.action === 'close_provisional');
  else if (st.action === 'release_expired' || st.action === 'route_single') {
    for (const id of st.ids || []) await release(null, 'system', id, st.reason === 'panel_off' ? 'panel_off' : 'expired');
    if (st.action === 'route_single') await audit('system', null, 'panel.route-single', 'capstone_versions', versionId, null, { reason: st.reason });
  }
  return st.action;
}

async function sweepCohort(cohortId: string, now: number) {
  const { data } = await db.from('panel_assignments').select('version_id').eq('cohort_id', cohortId).eq('status', 'assigned');
  for (const v of new Set(((data || []) as any[]).map((x) => x.version_id))) await stepVersion(v as string, now);
}

// احتفاظ: العضويات المرفوضة تُنظَّف بعد 90 يومًا من قرارها (لا مهمة تنظيف عامة في المنظومة)
export const PANEL_DECLINED_KEEP_DAYS = 90;
export async function cleanupMembers(now: number = Date.now()) {
  const cut = new Date(now - PANEL_DECLINED_KEEP_DAYS * 86400000).toISOString();
  const r: any = await db.from('panel_members').delete().eq('status', 'declined').lt('decided_at', cut).select('cohort_id');
  if (r.error) { if (!absent(r.error)) console.error('panel cleanup:', r.error.message || r.error); return 0; }
  return (r.data || []).length;
}

/** النبضة كل ساعة (cron.expert-offers): السُّلّم لكل نسخة فيها إسناد قائم أو مسلَّم لم يُغلق. لا جداول بعد: تخطٍّ */
/**
 * إصلاح اليتيم: تقييم لجنة كُتب (صف expert بصفة panel) ولم يُربط بإسناده القائم (انقطع التسليم بين الكتابة والربط).
 * يُربط بإسناد كاتبه على النسخة نفسها إن كان بعد الإسناد، بمعرّفيه، ثم يمضي السُّلّم كما لو سُلّم للتو. يعيد عدد ما رُبط
 */
export async function reconcileOrphans(assigned: any[]) {
  const open = (assigned || []).filter((a) => a.status === 'assigned' && !a.assessment_id);
  if (!open.length) return 0;
  const versions = [...new Set(open.map((a) => a.version_id))];
  const r: any = await db.from('capstone_assessments').select('id, version_id, author, author_role, created_at').in('version_id', versions).eq('kind', 'expert');
  if (r.error) return 0;
  const rowsP = ((r.data || []) as any[]).filter((x) => x.author_role === PANEL_ROLE);
  if (!rowsP.length) return 0;
  // journey-guard: عناوين أصحاب إسنادات قائمة لمطابقة تقييمهم المكتوب فعلًا بإسناده، لا اختيار ولا صلاحية
  const ex: any = await db.from('experts').select('id, email').in('id', [...new Set(open.map((a) => a.expert_id))]);
  const mail = new Map(((ex.data || []) as any[]).map((e) => [e.id, String(e.email || '').toLowerCase()]));
  let n = 0;
  for (const a of open) {
    const em = mail.get(a.expert_id);
    const hit = rowsP.filter((x) => x.version_id === a.version_id && String(x.author || '').toLowerCase() === em && String(x.created_at || '') >= String(a.created_at || ''))
      .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))[0];
    if (!hit || !em) continue;
    if (await linkSubmission(a.participant_id, a.version_id, em, { assignmentId: a.id, assessmentId: hit.id })) {
      n++;
      await audit('system', null, 'panel.reconcile', 'panel_assignments', a.id, null, { assessment_id: hit.id });
    }
  }
  return n;
}

export async function tick(now: number = Date.now()) {
  const since = new Date(now - 120 * 86400000).toISOString();
  // اليتيم أولًا، فيدخل السُّلّم مسلَّمًا لا متأخرًا
  let healed = 0;
  try {
    const o: any = await db.from('panel_assignments').select('*').eq('status', 'assigned').gte('created_at', since);
    if (o.error) { if (absent(o.error)) return { skipped: true }; throw o.error; }
    healed = await reconcileOrphans(o.data || []);
  } catch (e) { console.error('panel reconcile:', (e as Error)?.message || e); }
  const r: any = await db.from('panel_assignments').select('*').in('status', ['assigned', 'submitted']).gte('created_at', since);
  if (r.error) { if (absent(r.error)) return { skipped: true }; throw r.error; }
  const live = (r.data || []) as any[];
  const versions = [...new Set(live.map((a) => a.version_id))] as string[];
  const closed = await closedVersions(versions);
  const open = versions.filter((v) => !closed.has(v));
  const all: any[] = open.length ? ((await db.from('panel_assignments').select('*').in('version_id', open)).data || []) : [];
  const counts: Record<string, number> = {};
  const settingsBy = new Map<string, any>();
  for (const v of open) {
    const as = all.filter((a) => a.version_id === v);
    const cid = as[0]?.cohort_id || '';
    if (!settingsBy.has(cid)) settingsBy.set(cid, await getPanel(cid));
    try {
      const act = await stepVersion(v, now, as, settingsBy.get(cid), closed);
      counts[act] = (counts[act] || 0) + 1;
    } catch (e) {
      console.error('panel tick:', v, (e as Error)?.message || e);
      counts.error = (counts.error || 0) + 1;
    }
  }
  return { versions: open.length, ...counts, ...(healed ? { healed } : {}), cleaned: await cleanupMembers(now) };
}
