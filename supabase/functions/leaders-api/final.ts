// ════════════════════════════════════════════════════════════════
// التقييم الختامي على الخادم: يجمع المصادر، ويحفظ التعديل والقرار، ويدير الاعتماد
// ════════════════════════════════════════════════════════════════
import { alertOps, audit, db, Fail, finalDecisionMail, FINAL_MAIL_SUBJECT, finalSignMail, must, mailLater, sendMail } from './core.ts';
import { certificateNotice, onFinalApproved, suspendForReopen } from './certificates.ts';
import { capstoneSettingsOf, finalEvalOf, finalEvalOfCohort, gradingEndOf, rulesLock, runningCohort } from './programs.ts';
import { APPROVAL_KEYS, rulesDiff } from './version-rules.js';
import { movedSince } from './initiative-archive.ts';
import { cohortDays, passFloorOf, passFormulaOf, trainingFacts } from './pass.js';
import { rubricMinLevel } from './capstone.js';
import { insertDecisionRow } from './decision-log.js';
import { separationNoSigner, signNotices, signerMissingAr, seatTiming, remindableSeats, ABSENT_HOURS_DEFAULT, minEvaluationsBlock, selfApproveConfirm, separationBlock, ADMIN_REASON_AR, ADMIN_REASON_MIN, blockedSeats, canSign, cleanAdjust, cohortPolicyOf, POLICY_SIGNERS, POLICY_SEPARATION, MIN_EVALUATIONS_MAX, decisionEvaluators, frozenPolicy, isTeamPolicy, teamPolicy, policyMethod, policySnapshot, resolvePolicy, cleanFinalConfig, computeFinal, finalComponents, finalConfig, finalEditors, statusAfterFinal, statusAfterReopen, todayUtc, voteBlock } from './final.js';
import { DEFAULT_MODEL, journeyApproved } from './logic.js';
import { mePayload } from './participant.ts';
import { compareFor } from './impact.ts';
import type { Actor } from './admin.ts';
import { simulated } from './counting.ts';
import { missingColumn } from './missing-column.ts';
import { ownPairs, refuseOwn } from './own-work.ts';
import { seenOf, staleSeen } from './queue-guard.ts';
import { ofProgram, programSinceOf } from './program-since.ts';
import { STALE_DECISION_AR } from './capstone.ts';
import { docHoldAr } from './grade-wait.js';
import { missingTable } from './missing-column.ts';

// حساب العرض لا يُرفع له تقييم ختامي ولا يُصوَّت عليه ولا يُعاد فتحه (تصور الحساب التجريبي 2026-11-19، المرحلة 0): القرار
// يغيّر حالة المشارك ويصدر شهادة ويدخل لوحات الإدارة. القراءة (get) تبقى، وحارس الشهادة نفسه في certificates.ts
const noDemo = (p: any) => { if (simulated(p)) throw new Fail('الحساب التجريبي لا يُقيَّم ختاميًا: لا قرار له ولا شهادة', 400, 'demo'); };

type Body = Record<string, any>;

// الكتابة المشروطة (تصور قرار الشهادة، المرحلة 1، DB-N02): كل كتابة على التقييم الختامي مشروطة بالصف كما قُرئ (updated_at،
// والحالة حيث تلزم)، فمن سبقه غيره بين القراءة والكتابة يُرد 409 stale ولا يُطمس قرار، ولا تصدر شهادة لقرار لم يُعتمد
const finalStale = () => new Fail(STALE_DECISION_AR, 409, 'stale');
// حفظ خسر أمام حفظ أو تقديم متزامن (لا قرار بالضرورة)
export const FINAL_SAVE_STALE_AR = 'عدّل غيرك التقييم للتو، فعرضنا آخر نسخة';
const saveStale = () => new Fail(FINAL_SAVE_STALE_AR, 409, 'stale');

// سجل قرار الشهادة (المرحلة 1، و): سطر لكل قرار (اعتماد أو إعادة أو إعادة فتح)، بالمعرّفات وحدها: من قيّم ومن اعتمد وبأي طريقة
// وبأي صيغة وعتبة، وهل اجتمع التقييم والاعتماد في شخص. الجدول للإضافة وحدها (ترحيل 20261205150000 يمنع التعديل إلا نقل الصف إلى حساب آخر عند دمج الحسابين،
// ولا يُحذف سطر إلا مع مشاركه أو برنامجه: المحو، أو الحذف المتتابع بالمفتاح الأجنبي).
// يُكتب بعد نجاح الكتابة المشروطة. قبل الترحيل (لا جدول) يُتجاوز بسطر في السجل، وأي خطأ آخر ينبّه الفريق ولا يرد قرارًا كُتب
export function decisionRow(kind: 'approve' | 'return' | 'reopen', record: any, programId: string, cfg: any, by: string, votes: any[] = [], as: string = 'admin', docDecider: string | null = null) {
  const snap = record?.snapshot || {};
  const approvers = [...new Set((votes || []).filter((v: any) => v.vote === 'approve').map((v: any) => String(v.by).toLowerCase()))];
  // من قيّم (المرحلة 2أ): من رفع الختامي أو عدّله، ومقرر الوثيقة
  const editors = decisionEvaluators(record, docDecider);
  return {
    participant_id: record.participant_id, program_id: programId, kind,
    decision: kind === 'reopen' ? null : (record.decision || snap.decision || null),
    score: kind === 'reopen' ? null : (record.score ?? snap.score ?? null),
    // الطريقة من السياسة المثبّتة في اللقطة (2ج: cohort:any|lead|all)، وإلا طريقة البرنامج كما كانت
    method: policyMethod(frozenPolicy(snap, { final_eval: cfg })),
    formula_version: snap.config_version ?? null,
    pass_formula: snap.pass?.formula ?? null,
    threshold: snap.pass?.document?.threshold ?? null,
    // حد المعيار (P-04) كما كان يوم القرار، من اللقطة المجمّدة: null في الصيغة 1 أو لقطة سبقت القاعدة
    pass_floor: typeof snap.pass?.floor === 'boolean' ? snap.pass.floor : null,
    evaluated_by: record.submitted_by ? String(record.submitted_by).toLowerCase() : null,
    approved_by: kind === 'approve' ? approvers : [],
    self_approved: kind === 'approve' ? approvers.some((e) => editors.includes(e)) : false,
    decided_by: String(by || '').toLowerCase(),
    decided_as: as,
  };
}
async function logDecision(row: Record<string, unknown>) {
  const { error } = await insertDecisionRow((r) => db.from('certificate_decision_log').insert(r) as any, row);
  if (!error) return true;
  if (missingTable(error)) { console.error('final: certificate_decision_log missing (migration pending)'); return false; }
  console.error('final: decision log', error);
  await alertOps('decision_log', { participant: row.participant_id, kind: row.kind, message: String(error.message || error).slice(0, 200) }).catch(() => {});
  return false;
}
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));

// ── سياسة الاعتماد في الدفعة (تصور قرار الشهادة، المرحلة 2ج) ──
export const POLICY_REQUIRED_AR = 'لم تُحدَّد بعد في هذه الدفعة من يعتمد قرار الشهادة. يحددها المدير من «الفريق» في الدفعة، ثم يُرفع التقييم';
export const LEAD_ONLY_AR = 'الاعتماد في هذه الدفعة للمسؤول وحده';
export const LEAD_ONLY_INITIATIVE_AR = 'الاعتماد في هذه المبادرة للمسؤول وحده';
// استثناء المبادرة (2هـ): يُقرأ في استعلام مستقل، وقبل الترحيل 20261205200000 (عمود غائب) أو بلا وثيقة فلا استثناء
export async function initiativeOverrideFor(participantId: string): Promise<{ ready: boolean; row: any }> {
  const r: any = await db.from('capstones').select('approval_policy_override').eq('participant_id', participantId).maybeSingle();
  if (r.error) { if (missingColumn(r.error)) return { ready: false, row: null }; throw new Fail('تعذّر قراءة سياسة المبادرة الآن، حاول بعد قليل', 503, 'busy'); }
  return { ready: true, row: r.data || null };
}
const policyOf = (record: any, program: any) => frozenPolicy(record?.snapshot, program);
// سياسة دفعة المشارك ونصابها من فريقها: القائد، والنائب المعتمد حين يُفتح الفريق ويقرّر على مستوى الدفعة (roleFor).
// pending: دفعة جديدة لم يختر لها المدير (قرار 2)؛ القائمة قبل الترحيل والمفتوحة لا تُلزم. قبل الترحيل لا عمود فيرث الجميع
export async function cohortPolicyFor(p: any): Promise<{ cohort: any; initiative: any; quorum: number; pending: boolean; holders: { lead: string | null; deputy: string[] }; own: string[] }> {
  const { advisorDetail, teamOpen } = await import('./advisor.ts');
  const d = await advisorDetail(p);
  const c: any = d.cohort;
  // 2هـ: استثناء المبادرة يغلب الدفعة ويُغني عن إلزام الاختيار فيها
  const io = (await initiativeOverrideFor(p.id)).row;
  const initiative = cohortPolicyOf(io?.approval_policy_override) ? io : null;
  if (!c || c.is_default) return { cohort: null, initiative, quorum: 1, pending: false, holders: { lead: null, deputy: [] }, own: [] };
  const chosen = cohortPolicyOf(initiative?.approval_policy_override) || cohortPolicyOf(c.approval_policy);
  let quorum = 1;
  const holders = { lead: d.via === 'cohort' && d.expert?.id === c.advisor_expert_id ? (d.expert?.email || null) : null, deputy: [] as string[] };
  if (chosen && teamOpen(c) && d.via === 'cohort' && d.expert?.id === c.advisor_expert_id) {
    const deps = (must(await db.from('cohort_experts').select('expert_id, deputy_approved_at').eq('cohort_id', c.id).eq('team_role', 'deputy')) as any[] || [])
      .filter((x) => x.deputy_approved_at && x.expert_id !== c.advisor_expert_id);
    if (deps.length) {
      const team = (must(await db.from('experts').select('id, email, status, roles').in('id', deps.map((x) => x.expert_id))) as any[] || []).filter(journeyApproved);
      // نائب هو صاحب التقييم نفسه ليس من الموقّعين عليه، فلا يُنتظر توقيعه
      const isOwn = team.length ? await ownPairs(team) : () => false;
      const ex = team.filter((x: any) => !isOwn(x.id, p.id));
      quorum += ex.length ? 1 : 0;
      holders.deputy = ex.map((x: any) => x.email).filter(Boolean);
    }
  }
  // قائد الدفعة هو صاحب التقييم ولا مشرف عام بعده: مقعده محجوب، فيملؤه المدير بسبب مكتوب ولا يعلق التقييم
  let own: string[] = [];
  if (!d.expert && c.advisor_expert_id) {
    // journey-guard: بريد قائد الدفعة بمعرّفه ليُعرف هل هو صاحب التقييم، لا صلاحية تُمنح به
    const lead = must(await db.from('experts').select('id, email').eq('id', c.advisor_expert_id).maybeSingle()) as any;
    if (lead && (await ownPairs([lead]))(lead.id, p.id)) own = ['lead'];
  }
  return { cohort: c, initiative, quorum, pending: c.approval_policy_pending === true && !chosen, holders, own };
}
const mean = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => x != null && Number.isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

// (أ) حد المعيار مع درجة قائمة بلا مستويات كاملة (صف قديم بمعيار مخصص عُدِّلت مفاتيحه): لا يُحكم بالحد، ويُنبَّه الفريق مرة لكل مشارك
const floorNullSeen = new Set<string>();
export function floorNullAlert(pid: string, score: unknown, minLevel: number | null) {
  if (minLevel != null || score == null || floorNullSeen.has(pid)) return;
  floorNullSeen.add(pid);
  console.error('pass floor: min_level null with score');
  alertOps('pass_floor_null', { participant: pid }).catch(() => {});
}

// المصادر الأربعة من جداولها، وإعداد برنامج المشارك، وسياق الحساب (هل انتهت الدفعة؟)
async function sources(p: any, forceFormula: 1 | 2 | null = null) {
  const state: any = await mePayload(p, 'admin', { checklist: false });
  const programId = state.program.id;
  // قواعد التقييم من نسخة دفعته (finalEvalOf)، لا من مسودة البرنامج: وزن يتغير الآن لا يمس من بدأ
  const [prog, rules, cap, post, rec, since, cmp] = await Promise.all([
    db.from('programs').select('id, name').eq('id', programId).single(),
    finalEvalOf(p, programId),
    db.from('capstones').select('score, scores, status, reviewed_by, doc_options').eq('participant_id', p.id).maybeSingle(),
    db.from('assessments').select('id, submitted_at, instruments!inner(kind), assessment_results(composite_pct, knowledge_pct, skill_pct)')
      .eq('participant_id', p.id).eq('status', 'submitted').eq('instruments.kind', 'post').order('submitted_at', { ascending: false }).limit(1),
    db.from('final_evaluations').select('*').eq('participant_id', p.id).eq('program_id', programId).maybeSingle(),
    // بعدي برنامج سابق أنهاه لا يدخل ختامي هذا البرنامج (program-since.ts)
    programSinceOf(p.id),
    // المكسب الموثوق (اتجاه RCI الكلي) والاختبار الموضوعي قبل وبعد، من تقرير الأثر نفسه.
    // D06: فشل المقارنة يُوسم «تعذر الحساب» ولا يُبتلع فيسقط إلى اختبار خام غير معادل
    compareFor([p.id]).catch((e) => { console.error('final: compareFor', e); return { rows: {} as Record<string, any>, failed: true }; }),
  ]);
  const last = (post.data || []).filter((a: any) => ofProgram(a.submitted_at, since))[0];
  const results: any[] = last?.assessment_results || [];
  const row = (cmp as any).rows?.[p.id];
  const dims: any[] = row?.dimensions || [];
  // الاختبار الموضوعي (معرفة ومواقف بلا تقدير ذاتي) بعد البرنامج من نتائج البعدي حين لا زوج مقارن
  const wk = Number(DEFAULT_MODEL.w_knowledge), ws = Number(DEFAULT_MODEL.w_skill);
  const objective = mean(results.map((r: any) => (r.knowledge_pct != null && r.skill_pct != null ? (Number(r.knowledge_pct) * wk + Number(r.skill_pct) * ws) / (wk + ws) : null)));
  const components = finalComponents({
    continuous: state.continuous,
    milestones: state.milestone_summary,
    capstone: cap.data || null,
    post: last ? {
      failed: !!(cmp as any).failed,
      pct: mean(results.map((r: any) => Number(r.composite_pct))), submitted_at: last.submitted_at,
      test_pre: mean(dims.map((d: any) => d.test_pre)), test_post: mean(dims.map((d: any) => d.test_post)) ?? objective,
      direction: row?.overall?.direction ?? null,
    } : null,
  }, rules);
  const ends = state.program?.cohort?.ends_on ? await gradingEndOf(p) : null;
  const today = todayUtc();
  const ended = !!ends && today > String(ends);
  // صيغة الاجتياز (المرحلة هـ، pass.js): الجارية على القائمة ما لم يخترها المدير، والجديدة على المركّبة
  const cohort = state.program?.cohort || null;
  const formula = forceFormula ?? passFormulaOf(cohort);
  let pass: any = null;
  if (formula === 2) {
    const cfgDoc: any = await capstoneSettingsOf(p).catch(() => null);
    const journey: any[] = Array.isArray(state.journey) ? state.journey : [];
    const docEnabled = journey.some((s: any) => (s?.items || []).some((r: any) => r?.kind === 'capstone'));
    // حد المعيار (P-04): من صف الوثيقة نفسه الذي تُقرأ منه الدرجة (القرار الرسمي)، لا من اللجنة ولا من التجاوز (T-04)
    const floor = passFloorOf(cohort);
    const lv = floor ? rubricMinLevel((cap.data as any)?.scores, cfgDoc?.rubric ?? null) : { min_level: null, floor: [] };
    if (floor) floorNullAlert(p.id, (cap.data as any)?.score, lv.min_level);
    pass = {
      formula, days: cohortDays(cohort), training: trainingFacts(journey),
      document: { enabled: docEnabled, status: (cap.data as any)?.status || null, score: (cap.data as any)?.score ?? null, threshold: cfgDoc?.doc_threshold ?? null,
        floor, min_level: lv.min_level, floor_titles: lv.floor.map((x) => x.title) },
    };
  }
  return { program: { ...(must(prog) as any), final_eval: rules }, components, record: rec.data || null, // مقيّم الوثيقة من قيّمها فعلًا (reviewed_by، PRD-N18)، لا من اعتمدها: approved_by يكون «sponsor:…» أو «system» أو مديرًا لم يقيّم
    docDecider: (cap.data as any)?.reviewed_by || null, cap: cap.data || null, ctx: { ended, ends: ends || null, today, config: rules || null, ...(pass ? { pass } : {}) } };
}

// بعد الرفع تُعرض لقطة الحساب كما رُفعت (بإصدار معادلتها)، لا حسابًا حيًا بإعداد قد تغيّر
export async function get(b: Body, a?: { email: string; actor?: string }) {
  const p = must(await db.from('participants').select('*').eq('id', String(b.participant_id || '')).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const { program, components, record, ctx, cap } = await sources(p);
  const frozen = !!record && ['pending', 'approved'].includes(record.status) && !!record.snapshot;
  const live = frozen ? record.snapshot : computeFinal(components, program.final_eval, record?.adjust || {}, ctx);
  return {
    success: true, program: { id: program.id, name: program.name }, live, record, frozen,
    current_version: finalConfig(program.final_eval).version,
    // تظلّم مفتوح أو رأي ثانٍ لم يُحسم على درجة الوثيقة: لا يُرفع ولا يُعتمد قبل حسمه، فتقوله الشاشة قبل الضغط
    doc_hold: record?.status === 'approved' ? null : docHoldAr(cap, a?.actor === 'system'),
    // الحال بالسياسة المثبّتة في اللقطة (2ج)؛ بلا لقطة سياسة فهي approvalState بإعداد البرنامج كما كانت
    approval: canSign(policyOf(record, program), 'lead', { votes: record?.votes || [], largeAdjust: !!live.large_adjust, timing: seatTiming(record?.snapshot) }).state,
    // قرار 8: بسياسة الدفعة يعتمد المدير خارجها بسبب مكتوب، فتطلبه شاشته
    admin_reason: isTeamPolicy(policyOf(record, program)),
    vote_block: a && record?.status === 'pending' ? voteBlock(a.email, record, program.final_eval, { team: isTeamPolicy(policyOf(record, program)) }) : null,
    // من رفع التقييم أو عدّله يسحبه مسودة (save يقبل المعلّق ويُسقط الأصوات)، فلا يبقى بلا إجراء حين يمنعه
    // ضابط الأعين الأربع من التصويت (التدقيق 2026-11-11)
    can_withdraw: !!a && record?.status === 'pending' && finalEditors(record).includes(String(a.email || '').toLowerCase()),
  };
}

// حفظ التعديلات، أو رفعها للاعتماد (submit). أي تعديل بعد الرفع يعيدها مسودة ويُسقط الأصوات.
export async function save(a: Actor, b: Body) {
  const p = must(await db.from('participants').select('*').eq('id', String(b.participant_id || '')).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  noDemo(p);
  // لا يقيّم أحد نفسه ولا يعتمد تقييمه (own-work.ts)
  await refuseOwn(a.email, p.id);
  const { program, components, record, ctx, docDecider, cap } = await sources(p);
  if (record?.status === 'approved') throw new Fail('التقييم معتمد؛ أعد فتحه أولًا لتعديله', 409);
  let adjust: any;
  try { adjust = cleanAdjust(b.adjust || {}, components, ctx); } catch (err) { throw new Fail((err as Error).message); }
  const live = computeFinal(components, program.final_eval, adjust, ctx);
  // من حفظ تعديلًا يُسجَّل، ولو في مسودة رفعها غيره بعده، فلا يعتمد ما عدّله (4.6). القائمة يكتبها الخادم وحده
  const touched = Object.keys(adjust.components || {}).length > 0 || !!adjust.score || !!adjust.decision;
  const prior = Array.isArray(record?.adjust?.edited_by) ? record.adjust.edited_by : [];
  adjust = { ...adjust, edited_by: touched ? [...new Set([...prior, String(a.email).toLowerCase()])] : prior };
  const submit = b.submit === true;
  // التثبيت (2ج، القسم هـ): السياسة الفعلية تُقرأ عند الرفع وتُحفظ في اللقطة، فتُحكم بها الأصوات بعده.
  // دفعة جديدة لم يختر لها المدير سياستها بعد لا يُرفع فيها تقييم (قرار 2)
  const cp = submit ? await cohortPolicyFor(p) : null;
  if (cp?.pending) throw new Fail(POLICY_REQUIRED_AR, 409, 'policy_required');
  // وثيقة مبادرة معلّقة بعد انتهاء الدفعة (مرسلة لم تُقيَّم، أو معادة داخل مهلتها): لا يُرفع تقييم على رقم ناقص
  if (submit && live.project_pending) throw new Fail(`وثيقة المبادرة معلّقة: ${live.project_pending.reason}. يُرفع التقييم بعد تقييمها أو انقضاء مهلتها`, 409, 'project_pending');
  // درجة الوثيقة متظلَّم منها أو عليها رأي ثانٍ لم يُحسم: قد تتغير، فلا يُرفع تقييم عليها ثم يُعاد فتحه (قرارا المالك 2026-12-29 و30)
  const hold = submit ? docHoldAr(cap, a.actor === 'system') : null;
  if (hold) throw new Fail(hold, 409, 'doc_hold');
  // حد الأدلة الموحد (C2، قرار المالك 2026-11-29): لا يُرفع قرار نهائي، ولو حدده الخبير بنفسه، قبل حضور المكوّنات الإلزامية
  // وبلوغ التغطية حدها. الموانع من computeFinal نفسها التي تعرضها الواجهة
  if (submit && live.blockers?.length) throw new Fail(`لا يُرفع التقييم الختامي بأدلة غير كافية: ${live.blockers.join('؛ ')}. الدرجة الحالية ${live.score ?? '—'}٪، والحد الأدنى إن احتُسب الغائب صفرًا ${live.floor_score ?? '—'}٪`, 409, 'evidence_insufficient');
  if (submit && !live.decision) throw new Fail(`لا يُقترح قرار والتغطية ${live.coverage}٪ دون الحد ${live.config.min_coverage}٪. اكتمل: ${live.missing.join('، ') || '—'}، أو حدد القرار بنفسك بتعليل`);
  let snapshot: any = live;
  const now = new Date().toISOString();
  let notice: { seats: { seat: string; emails: string[] }[]; missing: string[] } = { seats: [], missing: [] };
  if (submit) {
    const policy = resolvePolicy({ program, cohort: cp!.cohort, initiative: cp!.initiative, quorum: cp!.quorum, blocked: [...blockedSeats({ submitted_by: a.email, adjust }, cp!.holders), ...cp!.own] });
    // 2د: الحد الأدنى للتقييمات المستقلة من «من قيّم» كما سيكون بعد الرفع (مقرر الوثيقة، ومن عدّل، والرافع)
    const short = minEvaluationsBlock(policy, decisionEvaluators({ submitted_by: a.email, adjust }, docDecider));
    if (short) throw new Fail(short, 409, 'min_evaluations');
    const lone = separationNoSigner(policy, cp!.holders, decisionEvaluators({ submitted_by: a.email, adjust }, docDecider));
    if (lone) throw new Fail(lone, 409, 'separation_no_independent_signer');
    // السياسة كلها (ومعها الفصل والحد الأدنى) تُثبَّت في اللقطة، فلا يمس تغييرها بعد الرفع هذا التقييم
    // P-05: المستلمون يُحسبون قبل الكتابة، ووقت إشعارهم (وقت الرفع) والمهلة يُكتبان في كتابة الرفع نفسها، فلا كتابة
    // في اللقطة المجمّدة بعدها. مقعد مطلوب بلا بريد صالح لا يُشعَر فلا يُملأ بالغياب أبدًا: يُرفض الرفع ويُسمّى المقعد
    notice = signNotices(policy, cp!.holders);
    if (notice.missing.length) throw new Fail(signerMissingAr(notice.missing), 409, 'signer_email_missing');
    const timing = notice.seats.length ? { notified: Object.fromEntries(notice.seats.map((x) => [x.seat, now])), absent_hours: ABSENT_HOURS_DEFAULT } : {};
    snapshot = { ...live, policy: { ...policySnapshot(policy), ...timing } };
  }
  const row: Record<string, any> = {
    participant_id: p.id, program_id: program.id, adjust, updated_at: now,
    score: live.score, decision: live.decision,
    status: submit ? 'pending' : 'draft', votes: [],
    ...(submit ? { snapshot, submitted_by: a.email, submitted_at: now } : { snapshot: null, submitted_by: null, submitted_at: null }),
  };
  // مشروطة بالصف كما قُرئ: لا تُسحب مسودةً قرارٌ اعتُمد أو أُعيد بين القراءة والكتابة، ولا يُطمس حفظ متزامن
  if (record) {
    const hit = must(await db.from('final_evaluations').update(row).eq('participant_id', p.id).eq('program_id', program.id)
      .eq('updated_at', record.updated_at).neq('status', 'approved').select('participant_id')) as any[] | null;
    if (!hit?.length) throw saveStale();
  } else {
    const ins = await db.from('final_evaluations').insert(row).select('participant_id');
    if ((ins.error as any)?.code === '23505') throw saveStale();
    must(ins);
  }
  await audit(a.actor || 'admin', a.email, submit ? 'final.submit' : record?.status === 'pending' ? 'final.withdraw' : 'final.save', 'participants', p.id, null, { score: live.score, decision: live.decision, adjust, config_version: live.config_version, large_adjust: live.large_adjust });
  // بعد الكتابة الناجحة: إشعار واحد لكل موقّع مطلوب، مرة لكل رفع (المرجع بوقت الرفع، فإعادة الرفع إشعار جديد وعدّ من الصفر).
  // الإرسال في الخلفية، وفشله تنبيه تشغيلي بمعرّف المشارك وحده
  if (submit) sendSignNotices(p, notice.seats, now, false);
  return { success: true, live, status: row.status };
}

// صوت الاعتماد أو الإعادة. يكتمل الاعتماد بحسب طريقة البرنامج (خبير، أو لجنة بالأغلبية أو الإجماع)،
// ولا يعتمد المُعدِّل تقييمه، ولا يصوّت غير أعضاء اللجنة المسمّين، والتعديل الكبير يحتاج توقيعين.
export async function vote(a: Actor, b: Body) {
  const pid = String(b.participant_id || '');
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle());
  noDemo(p);
  await refuseOwn(a.email, pid);
  const { program, record, docDecider, cap } = await sources(p);
  if (!record || record.status !== 'pending') throw new Fail('لا تقييم بانتظار الاعتماد', 409);
  // الرفع الذي قُرئ نفسه (submitted_at لا updated_at، فصوت موقّع آخر يغيّر الثاني)
  const seen = seenOf(b);
  if (seen && seen !== record.submitted_at) throw staleSeen();
  // المحلل الواحد: السياسة من مصدرها والدور من البوابة (role)؛ من لا يوقّع 403 not_decider (المرحلة 2ب).
  // الدور من signer_role الذي تضعه البوابة وحدها (finalVoteActor)؛ role في كائن المدير دور حسابه (super_admin) لا دور توقيع،
  // فمسار المدير يبقى 'admin' أيًّا كان دور حسابه، كما كان؛ as وحده (مسار قديم) دور بالاسم نفسه
  const role = (a as any).signer_role || (a as any).as || 'admin';
  // السياسة المثبّتة عند الرفع (2ج)، لا سياسة الدفعة الحالية: تغييرها بعد الرفع لا يغيّر هذا التقييم
  const frozen = policyOf(record, program);
  // المقاعد المحجوبة: المثبّتة في اللقطة، ومعها ما يُحجب الآن بمنع من عدّل (finalEditors)، فلا يعلق التقييم إن غابت من اللقطة
  const seats = isTeamPolicy(frozen) ? await cohortPolicyFor(p) : null;
  const live = seats ? [...blockedSeats(record, seats.holders), ...seats.own] : [];
  const policy = live.length ? teamPolicy(program, frozen.source, frozen, frozen.quorum, [...(frozen.blocked || []), ...live]) : frozen;
  if (!canSign(policy, role).allowed) throw new Fail(isTeamPolicy(policy) && policy.signers === 'lead' ? (policy.source === 'initiative' ? LEAD_ONLY_INITIATIVE_AR : LEAD_ONLY_AR) : 'الاعتماد لقائد الفريق أو نائبه المعتمد', 403, 'not_decider');
  // المنع نفسه للقائد والنائب المعتمد (قائمة committee ومن عدّل لا يعتمد): النائب يقرّر مكان القائد لا بصلاحية أوسع.
  // بسياسة الدفعة يحل الفريق محل قائمة committee (قرار 7)
  const block = voteBlock(a.email, record, program.final_eval, { team: isTeamPolicy(policy) });
  if (block) throw new Fail(block, 403, 'vote_blocked');
  const v = b.vote === 'approve' ? 'approve' : b.vote === 'return' ? 'return' : null;
  if (!v) throw new Fail('اختر: اعتماد أو إعادة');
  const note = String(b.note || '').trim().slice(0, 1000);
  if (v === 'return' && note.length < 10) throw new Fail('اكتب سبب الإعادة');
  // ما رُفع وعلى درجة وثيقته تظلّم مفتوح أو رأي ثانٍ لم يُحسم: يُعاد أو ينتظر الحسم، ولا يُعتمد
  const hold = v === 'approve' ? docHoldAr(cap, a.actor === 'system') : null;
  if (hold) throw new Fail(hold, 409, 'doc_hold');
  // قرار 8: بسياسة الدفعة يعتمد المدير خارجها، فموافقته لا تُقبل بلا سبب مكتوب. سياسة البرنامج كما كانت
  if (v === 'approve' && isTeamPolicy(policy) && canSign(policy, role).decided_as === 'admin' && note.length < ADMIN_REASON_MIN) throw new Fail(ADMIN_REASON_AR, 400, 'admin_reason_required');
  // as: مقعد الموقّع (lead/deputy/admin/member) يُحفظ مع الصوت، فتعدّ «الجميع» المقاعد لا الموافقات
  const seat = canSign(policy, role).decided_as || 'admin';
  // البريد بحروف صغيرة في المقارنة والتخزين، فلا يُحسب صوت الشخص نفسه مرتين باختلاف حالة الأحرف
  const me = String(a.email || '').toLowerCase();
  const votes = [...(record.votes || []).filter((x: any) => String(x.by || '').toLowerCase() !== me), { by: me, vote: v, as: seat, note: note || null, at: new Date().toISOString() }];
  // الحال من canSign نفسه (في مصدر البرنامج هي approvalState حرفيًا)، وdecided_as منه: lead أو deputy أو admin
  const sign = canSign(policy, role, { votes, largeAdjust: !!record.snapshot?.large_adjust, timing: seatTiming(record.snapshot) });
  const st = sign.state;
  // 2د (PRD-N01): بالفصل المثبّت block، صوت من قيّم لا يكمل وحده اعتمادًا ليس فيه موافق مستقل
  const sep = v === 'approve' ? separationBlock(policy, me, votes, st, decisionEvaluators(record, docDecider)) : null;
  if (sep) throw new Fail(sep, 403, 'separation_blocked');
  // warn: من قيّم يؤكد صراحة قبل اعتماده (confirm_self)، فيُسجَّل self_approved بتأكيد لا صامتًا
  const ask = v === 'approve' ? selfApproveConfirm(policy, me, decisionEvaluators(record, docDecider), b.confirm_self === true) : null;
  if (ask) throw new Fail(ask, 409, 'self_approve_confirm');
  const patch: any = { votes, updated_at: new Date().toISOString() };
  if (st.done) { patch.status = 'approved'; patch.decided_at = patch.updated_at; }
  else if (st.returned) patch.status = 'returned';
  const logRow = patch.status ? decisionRow(patch.status === 'approved' ? 'approve' : 'return', { ...record }, program.id, program.final_eval, a.email, votes, sign.decided_as || 'admin', docDecider) : null;
  // DB-N02: الصوت مشروط بأن التقييم ما زال معلّقًا كما قُرئ (updated_at). سحب أو تعديل أو صوت آخر سبقه: 409 ولا شهادة
  const write = db.from('final_evaluations').update(patch).eq('participant_id', pid).eq('program_id', program.id).eq('status', 'pending').eq('updated_at', record.updated_at);
  const hit = must(await (seen ? write.eq('submitted_at', seen) : write).select('participant_id')) as any[] | null;
  if (!hit?.length) {
    // رُفع من جديد بين القراءة والكتابة: نسخة أحدث لا قرار غيره
    const now: any = seen ? (await db.from('final_evaluations').select('status, submitted_at').eq('participant_id', pid).eq('program_id', program.id).maybeSingle()).data : null;
    throw now?.status === 'pending' && now.submitted_at !== seen ? staleSeen() : finalStale();
  }
  if (logRow) await logDecision(logRow);
  // P-05: مقعد غائب ملأه صوت المدير: سطر تدقيق بالمقعد وساعات الغياب، بمعرّف المشارك وحده
  if (patch.status === 'approved') for (const f of (st as any).filled || []) if (f.reason === 'absent') await audit('admin', f.by || a.email, 'final.seat_absent', 'participants', pid, null, { seat: f.seat, hours: f.hours, by: f.by || null, voted_at: f.at || null });
  await audit(a.actor || 'admin', a.email, `final.${v}`, 'participants', pid, null, { note: note || null, status: patch.status || 'pending' });
  // D05: الاعتماد وحده يصدر الشهادة (اجتاز أو اجتاز بملاحظات)، أو يلغي المعلّقة، ثم بريد القرار بخطوته التالية
  if (patch.status === 'approved') {
    const decision = String(record.decision || record.snapshot?.decision || '');
    // الاجتياز يجعل المشارك «أنهى البرنامج»: يتبع القرار لا الشهادة، فالشهادة قد تُحجب حتى يؤكد اسمه
    await setStatusAfter(p, statusAfterFinal(p.status, decision), a.email, `final.${decision}`);
    const certificate: any = await onFinalApproved(pid, { decision, formula_version: record.snapshot?.config_version ?? null, program_id: program.id }, a.email)
      .catch(async (e) => { await alertOps('certificate_issue', { participant: pid, message: String((e as Error)?.message || e).slice(0, 200) }); return { failed: true }; });
    // البريد لا يَعِد بشهادة لم تصدر: حُجبت لتوقف الإصدار التلقائي، أو تعذّر إصدارها
    const held = !!(certificate?.skipped || certificate?.failed);
    // حساب العرض لا يصله بريد القرار (demo.ts)، وحساب الاختبار يصله كأي حساب
    if (p.email && !p.is_demo) mailLater(sendMail(p.email, FINAL_MAIL_SUBJECT[decision] || 'نتيجة تقييمك الختامي', finalDecisionMail(p.full_name, decision, record.snapshot?.notes_to_participant || null, { held }), [], { category: 'journey', ref: `participant:${pid}` }), 'final decision mail');
    return { success: true, status: patch.status, approval: st, certificate, notice: certificateNotice(certificate) };
  }
  return { success: true, status: patch.status || 'pending', approval: st };
}

// حالة المشارك بعد قرار التقييم الختامي أو إعادة فتحه، بسجل تدقيق كتغيير الحالة اليدوي
async function setStatusAfter(p: any, to: string | null, by: string, why: string) {
  if (!to || to === p.status) return;
  must(await db.from('participants').update({ status: to, updated_at: new Date().toISOString() }).eq('id', p.id));
  await audit('admin', by, 'participant.status', 'participants', p.id, { status: p.status }, { status: to, reason: why });
}

// إعادة فتح تقييم معتمد للتعديل (بسبب مكتوب)
export async function reopen(a: Actor, b: Body) {
  const pid = String(b.participant_id || '');
  const note = String(b.note || '').trim();
  if (note.length < 10) throw new Fail('اكتب سبب إعادة الفتح');
  const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle());
  noDemo(p);
  const { program, record } = await sources(p);
  if (!record) throw new Fail('لا تقييم', 404);
  // سطر القرار من الصف كما قُرئ، قبل الكتابة. بلا docDecider عمدًا: self_approved لا يكون إلا في approve،
  // وevaluated_by لا يتأثر به، فلا أثر له في سطر reopen
  const reopenRow = record.status === 'approved' ? decisionRow('reopen', { ...record }, program.id, program.final_eval, a.email, [], (a as any).as || 'admin') : null;
  const hit = must(await db.from('final_evaluations').update({ status: 'draft', votes: [], decided_at: null, updated_at: new Date().toISOString() })
    .eq('participant_id', pid).eq('program_id', program.id).eq('updated_at', record.updated_at).select('participant_id')) as any[] | null;
  if (!hit?.length) throw finalStale();
  if (reopenRow) await logDecision(reopenRow);
  await audit(a.actor || 'admin', a.email, 'final.reopen', 'participants', pid, null, { note });
  await setStatusAfter(p, statusAfterReopen(p.status), a.email, 'final.reopen');
  // D05: شهادة هذا البرنامج السارية تُعلَّق حتى يُعتمد التقييم من جديد
  await suspendForReopen(pid, a.email, note, program.id);
  return { success: true };
}

// حفظ الإعداد يرفع إصدار المعادلة؛ التقييمات المرفوعة تبقى بلقطة إصدارها
export async function config(a: Actor, b: Body) {
  if (!isUuid(b.program_id)) throw new Fail('اختر البرنامج');
  const prev = (must(await db.from('programs').select('final_eval').eq('id', b.program_id).maybeSingle()) as any)?.final_eval;
  // D06 وD02: قواعد التقييم تُجمَّد في نسخة الدفعة، فتعديلها هنا مسودة تصل دفعة بدأت بالترقية وحدها (rulesLock في programs.ts:
  // المدير العام وتعليل مكتوب). ويبقى القفل هنا لما يصل دفعة جارية فورًا: من يعتمد التقييم، ودفعة بلا قواعد في نسختها
  const now = finalConfig(prev) as any, next = finalConfig(b.config) as any;
  const who = APPROVAL_KEYS.some((k) => JSON.stringify(now[k]) !== JSON.stringify(next[k]));
  const running = await runningCohort(String(b.program_id), { live: !who });
  if (running && ((a as any).role !== 'super_admin' || String(b.reason || '').trim().length < 10)) {
    throw new Fail(`للبرنامج دفعة جارية (${running}). إعداد التقييم الختامي مقفل أثناءها إلا للمدير العام بتعليل مكتوب`, 409, 'cohort_running');
  }
  let cfg;
  try { cfg = cleanFinalConfig(b.config, prev); } catch (err) { throw new Fail((err as Error).message); }
  must(await db.from('programs').update({ final_eval: cfg, updated_at: new Date().toISOString() }).eq('id', b.program_id));
  await audit('admin', a.email, 'program.final-eval', 'programs', String(b.program_id), prev || null, { ...cfg, ...(running ? { reason: String(b.reason).trim().slice(0, 500), cohort: running } : {}) });
  return { success: true, config: cfg, ...(rulesDiff(prev, cfg).length ? { draft: true } : {}) };
}

// معاينة صيغة الاجتياز لمشارك (المرحلة هـ، admin.cohort-pass): الحساب الحي بالصيغتين دون كتابة شيء. المجمَّد (مرفوع أو
// معتمد بلقطته) يُعاد كما هو ويُعلَّم، فلا يُعاد حساب نتيجة مجمدة أبدًا
export async function passPreview(p: any) {
  const [a, b] = await Promise.all([sources(p, 1), sources(p, 2)]);
  const record = a.record;
  const frozen = !!record && ['pending', 'approved'].includes(record.status) && !!record.snapshot;
  if (frozen) return { participant_id: p.id, frozen: true, decision: record.decision || record.snapshot?.decision || null, score: record.score ?? record.snapshot?.score ?? null };
  const v1 = computeFinal(a.components, a.program.final_eval, record?.adjust || {}, a.ctx);
  const v2 = computeFinal(b.components, b.program.final_eval, record?.adjust || {}, b.ctx);
  return {
    participant_id: p.id, frozen: false,
    legacy: { score: v1.score, suggested: v1.suggested },
    combined: { score: v2.score, suggested: v2.suggested, reasons: v2.pass?.reasons || [], document_line: v2.pass?.document_line || null },
    changed: v1.suggested !== v2.suggested,
  };
}

// ── استثناء المبادرة من سياسة الاعتماد (تصور قرار الشهادة، المرحلة 2هـ، القسم د) ──
// من ملف المشارك في اللوحة: «سياسة خاصة بهذه المبادرة» بحقول سياسة الدفعة نفسها، وسبب مكتوب إلزامي، ويُسجَّل في التدقيق.
// يُثبَّت بعد أول توقيع: أي صوت (اعتماد أو إعادة) سُجّل على تقييم ختامي للمشارك، قائمًا في votes أو في سجل القرار بعد إعادة فتح.
// التقييم المرفوع قبل ذلك تحكمه سياسته المثبّتة في لقطته (frozenPolicy)، فالاستثناء يسري على ما يُرفع بعده
export const OVERRIDE_REASON_MIN = 5;
export const OVERRIDE_REASON_MAX = 500;
export const OVERRIDE_FROZEN_AR = 'لا تُغيَّر سياسة هذه المبادرة بعد أول توقيع على تقييمها الختامي';
export const OVERRIDE_NO_DOC_AR = 'لا وثيقة مبادرة لهذا المشارك بعد، فلا تُحدَّد لها سياسة خاصة';
const SOURCE_AR: Record<string, string> = { initiative: 'المبادرة', cohort: 'الدفعة', program: 'البرنامج', default: 'البرنامج' };

// توقيعات المبادرة الجارية وحدها: من انتقل إلى برنامج جديد بمبادرة جديدة لا تُقفل سياستها بتوقيع برنامجه السابق (movedSince)
async function overrideFrozen(pid: string): Promise<boolean> {
  const since = await movedSince(pid);
  const fresh = (q: any) => (since ? q.gt('created_at', since.at) : q);
  const fe = must(await db.from('final_evaluations').select('program_id, status, votes').eq('participant_id', pid)) as any[] | null;
  if ((fe || []).filter((r) => !since?.programs.includes(r.program_id)).some((r) => (Array.isArray(r.votes) && r.votes.length > 0) || r.status === 'approved' || r.status === 'returned')) return true;
  // بعد إعادة الفتح تُفرَّغ الأصوات، والقرار السابق باقٍ في سجل القرار (متسامح قبل ترحيله)
  const lg: any = await fresh(db.from('certificate_decision_log').select('id').eq('participant_id', pid).in('kind', ['approve', 'return'])).limit(1);
  if (!lg.error && (lg.data || []).length > 0) return true;
  // الصوت الجزئي (نصاب لم يكتمل) لا يكتب سجل قرار، وسحب التقييم أو تعديله يفرّغ votes؛ سطر التدقيق لكل صوت باقٍ فهو الأثر الدائم
  const au: any = await fresh(db.from('audit_log').select('id').eq('entity', 'participants').eq('entity_id', pid).in('action', ['final.approve', 'final.return'])).limit(1);
  if (au.error) throw new Fail('تعذّر التحقق من توقيعات المبادرة الآن، حاول بعد قليل', 503, 'busy');
  return (au.data || []).length > 0;
}

// السبب يُحفظ في التدقيق وحده: آخر سطر initiative.approval-policy للمشارك
async function overrideReason(pid: string): Promise<string | null> {
  const r: any = await db.from('audit_log').select('after, created_at').eq('entity', 'participants').eq('entity_id', pid).eq('action', 'initiative.approval-policy').order('created_at', { ascending: false }).limit(1);
  if (r.error) return null;
  return r.data?.[0]?.after?.reason || null;
}

async function overrideContext(pid: string) {
  if (!isUuid(pid)) throw new Fail('بيانات ناقصة');
  const p = must(await db.from('participants').select('*').eq('id', pid).maybeSingle());
  if (!p) throw new Fail('المشارك غير موجود', 404);
  noDemo(p);
  const { advisorDetail } = await import('./advisor.ts');
  const c: any = (await advisorDetail(p)).cohort;
  const programId = c?.program_id || null;
  const program = { final_eval: (programId ? await finalEvalOfCohort(c) : null) || null };
  const io = await initiativeOverrideFor(pid);
  return { p, cohort: c && !c.is_default ? c : null, program, io };
}

// admin.initiative-approval-policy: العرض (بلا signers) أو الحفظ (signers = any|lead|all، أو inherit لإزالة الاستثناء) بسبب إلزامي
export async function initiativePolicyGet(b: Body) {
  const pid = String(b.participant_id || '');
  const { cohort, program, io } = await overrideContext(pid);
  const override = io.ready ? cohortPolicyOf(io.row?.approval_policy_override) : null;
  const eff = resolvePolicy({ program, cohort, initiative: override ? io.row : null });
  return {
    success: true, ready: io.ready, has_doc: !!io.row, override, reason: override ? await overrideReason(pid) : null,
    frozen: io.ready ? await overrideFrozen(pid) : false,
    cohort_policy: cohort ? cohortPolicyOf(cohort.approval_policy) : null,
    program_method: finalConfig(program.final_eval).approval,
    effective: { source: eff.source, source_ar: SOURCE_AR[eff.source] || 'البرنامج', ...(isTeamPolicy(eff) ? { signers: eff.signers, ...(eff.separation ? { separation: eff.separation } : {}), ...(eff.min_evaluations ? { min_evaluations: eff.min_evaluations } : {}) } : {}) },
  };
}

export async function initiativePolicySave(a: { email: string }, b: Body) {
  const pid = String(b.participant_id || '');
  if (b.signers == null) return initiativePolicyGet(b);
  const want = String(b.signers || '');
  if (want !== 'inherit' && !POLICY_SIGNERS.includes(want)) throw new Fail('اختر من يعتمد قرار الشهادة في هذه المبادرة');
  const reason = String(b.reason || '').trim();
  if (reason.length < OVERRIDE_REASON_MIN) throw new Fail('اكتب سبب السياسة الخاصة بهذه المبادرة', 400, 'reason_required');
  if (reason.length > OVERRIDE_REASON_MAX) throw new Fail(`السبب ${OVERRIDE_REASON_MAX} حرف على الأكثر`, 400, 'reason_too_long');
  const sep = b.separation == null || b.separation === '' ? 'warn' : String(b.separation);
  if (!POLICY_SEPARATION.includes(sep)) throw new Fail('اختر الفصل: تنبيه أو منع', 400, 'bad_separation');
  const min = b.min_evaluations == null || b.min_evaluations === '' ? 0 : Number(b.min_evaluations);
  if (!Number.isInteger(min) || min < 0 || min > MIN_EVALUATIONS_MAX) throw new Fail(`الحد الأدنى للتقييمات عدد من 0 إلى ${MIN_EVALUATIONS_MAX}`, 400, 'bad_min_evaluations');
  const { cohort, io } = await overrideContext(pid);
  if (!io.ready) throw new Fail('ميزة سياسة المبادرة تنتظر تحديث قاعدة البيانات', 409, 'migration_pending');
  if (!io.row) throw new Fail(OVERRIDE_NO_DOC_AR, 409, 'no_capstone');
  if (await overrideFrozen(pid)) throw new Fail(OVERRIDE_FROZEN_AR, 409, 'override_frozen');
  const next = want === 'inherit' ? null : cohortPolicyOf({ signers: want, separation: sep, min_evaluations: min });
  // «المنع» يحتاج مخوّلَين من فريق الدفعة على الأقل (القسم ج)، وإلا لم يبق من يعتمد غير من قيّم
  if (next?.separation === 'block') {
    const { teamSigners } = await import('./team.ts');
    const n = cohort ? await teamSigners(cohort, want) : 0;
    if (n < 2) throw new Fail('المنع يحتاج مخوّلَين على الأقل بالاعتماد في فريق الدفعة (القائد ونائبًا معتمدًا، وبقاعدة غير «المسؤول وحده»)', 409, 'separation_single_signer');
    if ((next.min_evaluations || 0) >= n) throw new Fail(`المنع مع حد أدنى ${next.min_evaluations} تقييمات يجعل كل المخوّلين بالاعتماد (${n}) مقيّمين، فلا يبقى من يعتمد. اخفض الحد أو اختر التنبيه`, 409, 'separation_min_conflict');
  }
  const prev = cohortPolicyOf(io.row.approval_policy_override);
  const prevReason = prev ? await overrideReason(pid) : null;
  if (JSON.stringify(prev) === JSON.stringify(next) && (!next || prevReason === reason)) return { success: true, unchanged: true, override: next };
  const r: any = await db.from('capstones').update({ approval_policy_override: next }).eq('participant_id', pid).select('participant_id');
  if (r.error) { if (missingColumn(r.error)) throw new Fail('ميزة سياسة المبادرة تنتظر تحديث قاعدة البيانات', 409, 'migration_pending'); throw new Fail('تعذّر حفظ السياسة', 503, 'busy'); }
  if (!(r.data || []).length) throw new Fail(OVERRIDE_NO_DOC_AR, 409, 'no_capstone');
  await audit('admin', a.email, 'initiative.approval-policy', 'participants', pid, { approval_policy_override: prev, reason: prevReason }, { approval_policy_override: next, reason });
  return { success: true, override: next };
}

// ── P-05: إشعار الموقّعين وتذكيرهم ──
export const signRef = (pid: string, submittedAt: string, reminder: boolean, seat?: string) =>
  reminder ? `final-sign-reminder:${pid}:${submittedAt}:${seat}` : `final-sign:${pid}:${submittedAt}`;
function sendSignNotices(p: any, seats: { seat: string; emails: string[] }[], submittedAt: string, reminder: boolean, hoursLeft = 0) {
  for (const { seat, emails } of seats) for (const to of emails) {
    const m = finalSignMail(p.full_name, seat, { reminder, hoursLeft, participantId: p.id });
    mailLater(sendMail(to, m.subject, m.html, [], { category: 'expert_work', ref: signRef(p.id, submittedAt, reminder, seat) })
      .catch(async (e) => { await alertOps('final_sign_mail', { participant: p.id, seat, reminder, message: String((e as Error)?.message || e).slice(0, 200) }, { key: `${p.id}:${submittedAt}:${seat}:${reminder ? 'r' : 'n'}` }).catch(() => {}); }), 'final sign mail');
  }
}
// المجدول الساعي: تذكير واحد لكل مقعد لكل رفع. لا كتابة في اللقطة المجمّدة (ولا في updated_at، فلا يُسقط تصويتًا متزامنًا):
// التكرار يُمنع بمرجع البريد في سجله وطابوره. القائمة تُحسب من حاملي المقاعد الآن (cohortPolicyFor) لا من اللقطة
export async function finalSignReminders(now = Date.now()) {
  const rows = (must(await db.from('final_evaluations').select('participant_id, program_id, status, votes, snapshot, submitted_at').eq('status', 'pending')) as any[] | null) || [];
  return await runSignReminders(rows, {
    participant: async (id) => must(await db.from('participants').select('*').eq('id', id).maybeSingle()),
    holders: async (p) => (await cohortPolicyFor(p)).holders,
    seen: (ref) => mailRefSeen(ref),
    send: (p, seat, emails, submittedAt, hoursLeft) => sendSignNotices(p, [{ seat, emails }], submittedAt, true, hoursLeft),
  }, now);
}
type ReminderDeps = {
  participant: (id: string) => Promise<any>;
  holders: (p: any) => Promise<any>;
  seen: (ref: string) => Promise<boolean>;
  send: (p: any, seat: string, emails: string[], submittedAt: string, hoursLeft: number) => void;
};
// قلب المجدول بتبعيات محقونة (للاختبار): مقعد يحين تذكيره، لا للتجريبي، ولا بمرجع سبق، ولا بلا بريد
export async function runSignReminders(rows: any[], deps: ReminderDeps, now = Date.now()) {
  let sent = 0;
  for (const r of rows) {
    const due = r.submitted_at ? remindableSeats(r, now) : [];
    if (!due.length) continue;
    const p = await deps.participant(r.participant_id);
    if (!p || p.is_demo) continue;
    const holders = await deps.holders(p);
    for (const d of due) {
      if (await deps.seen(signRef(p.id, r.submitted_at, true, d.seat))) continue;
      const emails = signNotices({ source: 'cohort', signers: 'all', quorum: d.seat === 'deputy' ? 2 : 1 }, holders).seats.find((x) => x.seat === d.seat)?.emails || [];
      if (!emails.length) continue;
      deps.send(p, d.seat, emails, r.submitted_at, d.hoursLeft);
      sent++;
    }
  }
  return { sent };
}
// هل خرج بريد بهذا المرجع أو ينتظر في الطابور. تعذّر القراءة = «خرج»، فلا يفيض التذكير
export async function mailRefSeen(ref: string, client: any = db) {
  const [ev, q] = await Promise.all([
    client.from('mail_events').select('id', { count: 'exact', head: true }).eq('ref', ref),
    client.from('mail_queue').select('id', { count: 'exact', head: true }).eq('ref', ref).is('gave_up_at', null),
  ]);
  if (ev.error || q.error) {
    await alertOps('final_sign_mail_log', { message: String((ev.error || q.error)?.message || 'read error').slice(0, 200) }, { key: 'final-sign-mail-log' }).catch(() => {});
    return true;
  }
  return ((ev.count ?? 0) + (q.count ?? 0)) > 0;
}
