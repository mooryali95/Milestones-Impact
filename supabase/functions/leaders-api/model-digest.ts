// ════════════════════════════════════════════════════════════════
// الملخص اليومي لمراجعي نماذج مبادرتي، وإشعار البطاقة الفوري («بوابتان، والباقي ملاحظات»، قرار المالك 2026-11-23)
// ════════════════════════════════════════════════════════════════
// بدل بريد لكل تسليم (notifyAdvisor سابقًا): بريد واحد في اليوم لكل مراجع بما سُلّم منذ ملخصه السابق، مجمّعًا بالمشارك،
// ورابط قائمة «للقراءة». المراجع مستشار المشارك الفعلي، وبلا مستشار فريق البرنامج (LEADERS_ALERT_EMAIL، model-review.js).
// من المهمة الساعية القائمة (cron.expert-offers، الدقيقة 17)، مرة في يوم الرياض بعد الساعة 8 (MODEL_DIGEST_HOUR): لا جدولة
// ولا سر جديد. علامة اليوم سطر system.model-digest في audit_log بالتاريخ، وما أُرسل يُعلَّم digested_at فلا يُذكر مرتين.
// ما لم يُرسل (تعذّر مراجعه أو بريده) لا يُعلَّم، فيدخل ملخص الغد. وبطاقة المبادرة لا تدخل الملخص: تُبلَّغ فور تسليمها (notifyGate).
import { actionDeadline, audit, CONFIG, db, Fail, raiseAlert, sendMail } from './core.ts';
import { bdi, mailButton, mailHello, mailNote, mailRows, mailShell, mailText } from '../_shared/mail.ts';
import { riyadhDay } from '../_shared/slack.ts';
import { SITES } from '../_shared/sites.js';
import { advisorOf, advisorsOf, fallbackCoverage, resolveAdvisors } from './advisor.ts';
import { fallbackExpert } from './fallback-advisor.ts';
import { cardGateOf, fallbackDigestLine, peopleCount } from './logic.js';
import { listed } from './counting.ts';
import { firstName } from './hall.js';
import { countAr, participantsAr, REVIEWER_AR, XP_CARD_LINK_AR } from './labels.js';
import { cardPath } from './decision-form.js';
import { digestGroups, isGateModel, MODEL_DIGEST_HOUR, MODEL_DIGEST_SUBJECT } from './model-review.js';
import { cardGateMailLineAr, CHARTER_KEY, CLOSING_CHAPTERS } from './capstone.js';
import { withoutAnnexes } from './capstone-annexes.js';
import { pendingLineAr } from './decision-queue.js';

export const MODEL_DIGEST_ACTION = 'system.model-digest';
const READ_LIMIT = 2000;
const riyadhHour = (now: number) => new Date(now + 3 * 36e5).getUTCHours();
// رابط قائمة «للقراءة»: بوابة الخبير للمستشار، وكتاب القائد في لوحة الإدارة لفريق البرنامج
export const reviewLink = (kind: 'advisor' | 'team') => (kind === 'advisor' ? `${SITES.leaders}/x` : `${SITES.admin}/#/leaders/handbook`);
// رابط قرار البطاقة نفسها في بوابة الخبير (/x/g/<التسليم>): يفتحها على قرارها بعد الدخول، بدل اللوحة العامة
export const cardLink = (subId: string) => `${SITES.leaders}${cardPath(subId)}`;

type Group = ReturnType<typeof digestGroups>[number];
// العدد بتمييزه العربي (countAr): «24 نموذجًا من 4 مشاركين»، «نموذجان من مشاركَين». و«منذ أمس» كعنوانه (MODEL_DIGEST_SUBJECT)
export const modelsAr = (n: number) => countAr(n, 'نموذج واحد', 'نموذجان', 'نماذج', 'نموذجًا');
export const modelDigestLine = (total: number, people: number, weekly = false) => `سُلّم أو تغيّر ${weekly ? 'منذ ملخصك الأسبوعي السابق' : 'منذ أمس'} ${modelsAr(total)} من ${participantsAr(people)}`;
export const MODEL_DIGEST_WEEKLY_SUBJECT = 'ما سُلّم من نماذج هذا الأسبوع';
// عائلة بريد المراجع: الخبير EXPERT NETWORK لا YOUR JOURNEY (رحلة المشارك)، وفريق البرنامج ADMIN REPORT.
// opts (طابور القرار، المرحلة ب، لمن فُعّل له وحده): pending عدد ما ينتظر قراره في «ينتظرك» سطرًا واحدًا، وweekly ملخصه أسبوعي
export function modelDigestMail(g: Group, { pending = 0, weekly = false }: { pending?: number; weekly?: boolean } = {}) {
  const team = g.kind === 'team';
  const line = pendingLineAr(pending);
  // الاسم خام، يعزله mailHello مرة واحدة. والجدول يعزل قيمه بنفسه (mailRows): لا bdi() قبله
  return mailShell(team ? 'أهلًا فريق البرنامج' : mailHello(firstName(g.reviewer?.full_name || '')),
    mailText(bdi(modelDigestLine(g.total, g.participants.length, weekly))
      + `${team ? ' بلا مستشار، فمراجعتها عند فريق البرنامج' : ''}. التسليم يُحتسب للمشارك فور تسليمه، فاقرأ واكتب ملاحظتك أو اطلب تعديلًا حين تراه لازمًا.`)
    + mailRows(g.participants.map((p: any) => [String(p.name ?? ''), p.titles.join('، ') || String(p.count)] as [string, string]))
    + (line ? mailText(line) : '')
    + mailNote('بطاقة المبادرة لا تدخل هذا الملخص: تصلك فور تسليمها لأن المشارك ينتظر اعتمادها.')
    + mailButton(reviewLink(g.kind), 'افتح قائمة «للقراءة»'),
    { family: team ? 'admin' : 'experts', preheader: weekly ? MODEL_DIGEST_WEEKLY_SUBJECT : MODEL_DIGEST_SUBJECT, footnote: team ? 'يصلك هذا لأن بريدك مضبوط في LEADERS_ALERT_EMAIL.' : `يصلك هذا مرة في ${weekly ? 'الأسبوع' : 'اليوم'} بصفتك مستشار هؤلاء المشاركين.` });
}

// علامة اليوم في هذه النسخة
let doneDay = '';
export const resetModelDigest = () => { doneDay = ''; };

export type ModelDigestResult = { due: boolean; sent?: number; marked?: number; skipped?: number; error?: string };

export async function modelDigest(now = Date.now()): Promise<ModelDigestResult> {
  const day = riyadhDay(now);
  if (doneDay === day || riyadhHour(now) < MODEL_DIGEST_HOUR) return { due: false };
  const last = await db.from('audit_log').select('entity_id').eq('action', MODEL_DIGEST_ACTION).eq('entity_id', day).limit(1);
  if (last.error) return { due: true, error: `marker: ${last.error.message || last.error}` };
  if (last.data?.length) { doneDay = day; return { due: false }; }
  const rd = await readingGroups();
  if ('error' in rd) return { due: true, error: rd.error };
  // البريد اليومي الواحد مفعّل (CONFIG.expertDaily): مجموعات الخبراء له (expertDaily يعلّمها)، ويبقى هنا فريق البرنامج وحده
  const groups = CONFIG.expertDaily ? rd.groups.filter((g) => g.kind === 'team') : rd.groups;
  let skipped = rd.skipped;
  let sent = 0, marked = 0;
  const stamp = new Date(now).toISOString();
  // تفضيل الملخص لمن فُعّل له طابور القرار (المرحلة ب): يومي، أو أسبوعي ينتظر يومه بما تجمّع، أو مطفأ يُعلَّم ما فيه فلا
  // يتراكم. ومعه سطر بعدد ما ينتظر قراره. غيره كما كان. تعذّر قراءة الإعداد يُبقي الملخص اليومي بلا سطر
  const DQ = await import('./decision-queue.ts');
  const dqCfg = await DQ.dqConfig().catch(() => null);
  let held = 0, off = 0;
  for (const g of groups) {
    const to = g.kind === 'team' ? CONFIG.alertEmail : g.reviewer?.email;
    if (!to) { skipped += g.total; continue; }
    const plan = g.kind !== 'team' && g.reviewer?.id ? await DQ.digestPlanFor(g.reviewer.id, { now, settings: dqCfg }).catch(() => null) : null;
    if (plan?.due === 'hold') { held += g.total; continue; }
    if (plan?.due === 'off') {
      const { error: e } = await db.from('model_submissions').update({ digested_at: stamp }).in('id', g.ids);
      if (e) console.error('model digest mark:', e); else { marked += g.ids.length; off += g.total; }
      continue;
    }
    const weekly = !!plan?.weekly;
    const ok = await sendMail(to, `${weekly ? MODEL_DIGEST_WEEKLY_SUBJECT : MODEL_DIGEST_SUBJECT} · ${g.total}`, modelDigestMail(g, { pending: plan?.pending || 0, weekly }), [], { category: g.kind === 'team' ? 'ops' : 'expert_digest', kind: 'notify', ref: `model-digest:${day}:${g.key}`, recipient: g.reviewer?.id ? { kind: 'expert', id: g.reviewer.id } : null })
      .then(() => true, (e) => { console.error('model digest mail:', e); return false; });
    if (!ok) { skipped += g.total; continue; }
    sent++;
    const { error: e } = await db.from('model_submissions').update({ digested_at: stamp }).in('id', g.ids);
    if (e) console.error('model digest mark:', e); else marked += g.ids.length;
  }
  doneDay = day;
  await audit('system', 'model-digest', MODEL_DIGEST_ACTION, 'model_submissions', day, null, { sent, marked, skipped, groups: groups.length, ...(held ? { held } : {}), ...(off ? { off } : {}) })
    .catch((e) => console.error('model digest marker:', e));
  return { due: true, sent, marked, skipped };
}

// ما سُلّم ولم يُذكر بعد (digested_at فارغ) مجمّعًا بالمراجع: مصدر واحد لملخص النماذج القديم وقسم «للقراءة» في البريد اليومي الواحد
export async function readingGroups(): Promise<{ groups: Group[]; skipped: number } | { error: string }> {
  // قبل الترحيل (digested_at) يفشل هنا ولا يرسل شيئًا: لا بريد يتكرر كل ساعة بلا علامة
  const { data, error } = await listed(db.from('model_submissions')
    .select('id, participant_id, status, submitted_at, updated_at, reviewed_at, digested_at, participants!inner(id, full_name, organization_id, is_demo), learning_models(key, title_ar)')
    .in('status', ['submitted', 'reviewed']), 'participants').order('updated_at', { ascending: false }).limit(READ_LIMIT);
  if (error) return { error: `submissions: ${error.message || error}` };
  let rows = (data || []) as any[];
  // الفصل الختامي بعد اعتماد الوثيقة ملحق مؤرخ لا يُشعَر به المستشار (تصور تعديل الوثيقة، المرحلة 3): يراه في خط الملاحق.
  // تعذّر قراءة الاعتماد يُبقي السلوك السابق (يدخل الملخص) بدل إسقاط تسليم
  const closingIds = [...new Set(rows.filter((r) => CLOSING_CHAPTERS.includes(r.learning_models?.key)).map((r) => r.participant_id))];
  if (closingIds.length) {
    const caps = await db.from('capstones').select('participant_id, approved_at').eq('status', 'approved').in('participant_id', closingIds);
    if (!caps.error) rows = withoutAnnexes(rows, Object.fromEntries(((caps.data || []) as any[]).map((c) => [c.participant_id, c.approved_at])));
  }
  // مراجع كل مشارك مرة: تعذّر معرفته يترك تسليماته للغد بدل أن تذهب لغير مراجعها
  // بقراءات معدودة للجميع (advisorsOf) بدل قراءات لكل مشارك؛ من غاب عن الخريطة تعذّر تحديده
  const people = new Map<string, any>();
  for (const r of rows) if (!people.has(r.participant_id)) people.set(r.participant_id, { ...r.participants, id: r.participant_id });
  let reviewers = new Map<string, any>();
  try { reviewers = await advisorsOf([...people.values()]); } catch (e) { console.error('model digest reviewers:', e); }
  const skipped = [...people.keys()].filter((pid) => !reviewers.has(pid)).length;
  return { groups: digestGroups(rows, reviewers), skipped };
}

// تسليم بطاقة المبادرة: يُبلَّغ مراجعها فورًا لأنها تحبس المشارك (المستشار، وبلاه فريق البرنامج). غيرها ينتظر الملخص اليومي
// modelId إلزامي (H17): مرجع «ينتظرك» model:<المشارك>:<النموذج> هو ما يغلقه اعتماد البطاقة أو إعادتها (reviewSubmissionBy)
export const gateNoteRef = (participantId: string, modelId: string) => `model:${participantId}:${modelId}`;
// بريد «بطاقة مبادرة بانتظار اعتمادك» ومساره: مصدر واحد للإشعار الفوري (notifyGate) ولإعادة الإشعار بعد تعيين مستشار
// (renotifyGateOrphans). adv الخبير المستلم، وبلاه فريق البرنامج على بريد التنبيه. يرمي إن تعذّر الإرسال.
// gate: إعداد دفعة المشارك (cardGateOf)، ومنه جملة شرط الوثيقة (cardGateMailLineAr): لا يُقال «لا يسلّم وثيقته قبل اعتمادها»
// في دفعة with_document. غيابه (تعذّرت قراءة الدفعة) يعني الأصل: الاعتماد شرط
// العنوان باسم المشارك كبريد الوثيقة («وثيقة مبادرة بانتظار مراجعتك: <المشارك>»)، لا باسم النموذج الثابت. العائلة CAPSTONE كبريد الوثيقة
export const gateMailSubject = (participant: string | null | undefined) => `بطاقة مبادرة بانتظار اعتمادك: ${participant || ''}`.trim().replace(/:$/, '');
// subId: معرّف التسليم، فزر الخبير يفتح قرار البطاقة نفسها (cardLink). بلاه (نداء أقدم) لوحة الخبير كما كان
export function gateMail(p: any, title: string, adv: any, gate: string | null = null, subId: string | null = null) {
  const team = !adv;
  return mailShell(team ? 'أهلًا فريق البرنامج' : mailHello(firstName(adv.full_name)),
    mailText(`سلّم ${bdi(p.full_name)} «${bdi(title)}»، وهي بانتظار ${team ? `اعتماد ${REVIEWER_AR.team} لأنه بلا مستشار` : 'اعتمادك بصفتك مستشاره'}. ${cardGateMailLineAr(gate)}`)
    + mailButton(team ? reviewLink('team') : subId ? cardLink(subId) : reviewLink('advisor'), team ? 'افتح لوحة الإدارة' : subId ? XP_CARD_LINK_AR.mailOpen : 'افتح لوحة الخبير'),
    { family: team ? 'admin' : 'capstone', preheader: 'بطاقة مبادرة بانتظار اعتمادك' });
}
async function sendGateMail(p: any, title: string, modelId: string, adv: any, gate: string | null = null, subId: string | null = null) {
  const team = !adv;
  const html = gateMail(p, title, adv, gate, subId);
  // فريق البرنامج: مباشرة كما كان، أو عبر «التوجيه» حين يُفعَّل (طابور القرار، المرحلة ب)
  if (team) { await (await import('./decision-queue.ts')).initiativeTeamMail('card_team_review', { subject: gateMailSubject(p.full_name), html, about: p.id }); return; }
  return await sendMail(adv.email, gateMailSubject(p.full_name), html, [], { category: 'expert_work', recipient: { kind: 'expert' as const, id: adv.id }, about: p.id, actionUntil: actionDeadline(), noteRef: gateNoteRef(p.id, modelId) });
}
// بطاقة سُلّمت ولم يصل إشعارها إلى أحد (المرحلة ج2): كانت تسقط بصمت وتبقى في صندوق الإدارة وعدّاد التأخر وحدهما.
// كوثيقة المبادرة (capstone.ts noReviewerAlert): سطر تدقيق بالسبب وتنبيه تشغيلي مفتاح تهدئته المشارك، فإعادة التسليم في
// المهلة لا تكرره. التفاصيل معرّف المشارك وسببه، والاسم في متن بريد الإدارة وحده (mail). لا بريد للمشارك
export const GATE_MAIL_SKIPPED = 'model.gate-mail-skipped';
export const CARD_NO_REVIEWER_ALERT = 'card_no_reviewer';
async function gateSkipped(p: any, modelId: string, reason: string, extra: Record<string, unknown> = {}) {
  await audit('system', 'model-gate', GATE_MAIL_SKIPPED, 'model_submissions', gateNoteRef(p.id, modelId), null, { reason, participant_id: p.id, ...extra })
    .catch((x) => console.error('gate mail audit:', x));
  // حساب الاختبار لا يرفع تنبيهًا تشغيليًا (قاعدة العد counted)
  if (!p.is_test) {
    await raiseAlert(CARD_NO_REVIEWER_ALERT, { participant_id: p.id, reason }, { key: p.id, mail: { 'المشارك': p.full_name || 'مشارك' } })
      .catch((x) => console.error('card no reviewer alert:', x));
  }
  return { sent: false, to: null, reason };
}
export async function notifyGate(p: any, title: string, modelId: string, subId: string | null = null) {
  if (p?.is_demo) return { sent: false, to: null };
  if (!modelId) throw new Error('notifyGate: modelId مطلوب لمرجع الإشعار');
  // تعذّر معرفة المستشار لا يحوّل البطاقة إلى الفريق بتخمين: تبقى ظاهرة في قوائم المراجعة، ويُرفع تنبيهها
  let adv: any = null;
  try { adv = await advisorOf(p); } catch (e) { if (e instanceof Fail) return gateSkipped(p, modelId, 'advisor_unknown', { detail: e.message }); throw e; }
  // المشرف الافتراضي يصله الملخص اليومي وحده (قرار المالك 2026-11-30): البطاقة تُعدّ في ملخصه (fallbackDigest) لا ببريد فوري
  if (adv?.via === 'fallback') return { sent: false, to: 'fallback', digest: true };
  const team = !adv;
  // لا مستشار ولا مشرف افتراضي ولا بريد فريق، أو مستشار بلا بريد: لا مستلم
  if (!(team ? CONFIG.alertEmail : adv.email)) return gateSkipped(p, modelId, 'no_recipient');
  // إعداد الدفعة لجملة البريد وحدها؛ تعذّر قراءته لا يوقف الإشعار
  const gate = await import('./programs.ts').then((m) => m.cohortOf(p)).then((x: any) => cardGateOf(x?.cohort), () => null);
  try { await sendGateMail(p, title, modelId, adv, gate, subId); } catch (e) {
    return { ...(await gateSkipped(p, modelId, 'send_failed', { to_expert: adv?.id || null, detail: String((e as Error)?.message || e).slice(0, 300) })), to: team ? 'team' : 'advisor' };
  }
  return { sent: true, to: team ? 'team' : 'advisor' };
}

// إعادة إشعار البطاقات اليتيمة: حين يُعيَّن مستشار لدفعة أو مجموعة، يصله عن كل بطاقة مسلّمة صار هو مراجعها بريد «بانتظار
// اعتمادك» مرة واحدة، كما تُعاد الوثائق (capstone.ts renotifyOrphans، ومنه تُستدعى فلا موضع استدعاء ثانٍ). منع التكرار
// بسطر تدقيق مفتاحه مرجع البطاقة والخبير، ومن وصله بريد التسليم نفسه (إشعار في صندوقه بالمرجع) لا يُعاد. المشرف الافتراضي
// خارجها: بطاقاته في ملخصه اليومي (قرار المالك 2026-11-30)
export const GATE_RENOTIFY_ACTION = 'model.gate-renotified';
export const gateRenotifyKey = (participantId: string, modelId: string, expertId: string) => `${gateNoteRef(participantId, modelId)}:${expertId}`;
// expertId: الخبير الذي عُيّن للتو (الدفعة أو المجموعة). به تُحصر الإعادة في البطاقات التي صار هو مراجعها، فلا يصل مستشارًا
// قائمًا في الدفعة نفسها بريد ثانٍ عن بطاقات أُبلغ بها يوم تسليمها ولا إشعار لها في صندوقه (ما سُلّم قبل ترحيل عمود الخبير
// في الإشعارات). بلاه (المشرف الافتراضي من الإعدادات) كما كان
export async function renotifyGateOrphans(scope: { cohortId?: string | null; expertId?: string | null } = {}) {
  // review_owner (ترحيل 20261130160000): ما أُسند إلى الفريق خرج من قائمة المستشار وقراره (advisor.ts teamOwnedIds)، فلا يُبلَّغ
  // به مستشار جديد. قبل الترحيل لا عمود فيُقرأ بلاه كما في الملخص (digest.ts)
  const q = (cols: string) => db.from('model_submissions').select(cols)
    .eq('status', 'submitted').eq('learning_models.key', CHARTER_KEY).order('submitted_at', { ascending: true }).limit(500);
  const COLS = 'id, participant_id, model_id, submitted_at, participants!inner(*), learning_models!inner(key, title_ar)';
  let { data, error }: any = await q(`${COLS}, review_owner`);
  if (error && /review_owner/.test(String(error.message || ''))) ({ data, error } = await q(COLS) as any);
  if (error) throw new Error(`gate renotify: ${error.message || error}`);
  // القاعدة نفسها التي تُعاد بها الوثائق: لا عرض ولا اختبار ولا موقوف. والبطاقة بمفتاح البوابة وحده (isGateModel)
  const cards = ((data || []) as any[]).filter((r) => isGateModel(r.learning_models?.key) && r.review_owner !== 'team' && r.participants && !r.participants.is_demo && !r.participants.is_test && r.participants.status !== 'suspended');
  if (!cards.length) return { sent: 0, held: [] as string[] };
  const map = await resolveAdvisors(cards.map((r) => r.participants)).catch(() => new Map<string, any>());
  const want = cards.map((r) => ({ r, x: map.get(r.participant_id) }))
    .filter(({ x }) => x?.expert?.email && x.expert.via !== 'fallback' && (!scope.cohortId || x.cohort_id === scope.cohortId) && (!scope.expertId || x.expert.id === scope.expertId));
  if (!want.length) return { sent: 0, held: [] as string[] };
  // إعداد كل دفعة لجملة البريد (cardGateMailLineAr)؛ تعذّر القراءة يعني الأصل
  const cohortIds = [...new Set(want.map(({ x }) => x.cohort_id).filter(Boolean))] as string[];
  const gates = new Map<string, string>();
  if (cohortIds.length) {
    const co = await db.from('cohorts').select('*').in('id', cohortIds);
    for (const c of ((co.error ? [] : co.data || []) as any[])) gates.set(c.id, cardGateOf(c));
  }
  const keys = want.map(({ r, x }) => gateRenotifyKey(r.participant_id, r.model_id, x.expert.id));
  const done = new Set<string>();
  for (let i = 0; i < keys.length; i += 200) {
    const seen = await db.from('audit_log').select('entity_id').eq('action', GATE_RENOTIFY_ACTION).in('entity_id', keys.slice(i, i + 200));
    if (seen.error) throw new Error(`gate renotify: ${seen.error.message || seen.error}`);
    for (const a of (seen.data || []) as any[]) done.add(a.entity_id);
  }
  let sent = 0;
  // من أُمسك بريده لطابور القرار: يصله بريد واحد بعدد ما أُمسك (capstone.ts renotifyOrphans)
  const held = new Set<string>();
  for (const { r, x } of want) {
    const key = gateRenotifyKey(r.participant_id, r.model_id, x.expert.id);
    if (done.has(key)) continue;
    // تعذّر قراءة صندوقه يُعدّ «لم يصل» كما في الوثائق
    const got = await db.from('participant_notifications').select('id', { count: 'exact', head: true }).eq('ref', gateNoteRef(r.participant_id, r.model_id)).eq('expert_id', x.expert.id);
    if (!got.error && (got.count ?? 0) > 0) continue;
    // السطر بعد نجاح البريد: تعذّر البريد يُعاد في الحفظ التالي، وتعذّر سطر التدقيق لا يوقف بقية البطاقات
    try { const out = await sendGateMail(r.participants, r.learning_models?.title_ar || 'بطاقة المبادرة', r.model_id, x.expert, gates.get(x.cohort_id) || null, r.id || null); sent += 1; if (out === 'held') held.add(x.expert.id); }
    catch (e) { console.error('gate renotify:', (e as Error)?.message || e); continue; }
    await audit('system', 'model-gate', GATE_RENOTIFY_ACTION, 'model_submissions', key, null, { participant_id: r.participant_id, expert_id: x.expert.id })
      .catch((e) => console.error('gate renotify audit:', e));
  }
  return { sent, held: [...held] };
}

// ── الملخص اليومي للمشرف الافتراضي (الميزة 2): «N مشاركًا في M دفعات تحت إشرافك»، وكم بطاقة مبادرة تنتظر اعتماده ──
// من المهمة الساعية نفسها بعد MODEL_DIGEST_HOUR، مرة في يوم الرياض (سطر system.fallback-digest بالتاريخ). من تغطيهم
// من advisorsOf نفسه (fallbackCoverage)، فلا قائمة ثانية. لا أحد تحت إشرافه: لا بريد
export const FALLBACK_DIGEST_ACTION = 'system.fallback-digest';
let fbDoneDay = '';
export const resetFallbackDigest = () => { fbDoneDay = ''; };

export function fallbackDigestMail(name: string, n: number, m: number, cards: number) {
  return mailShell(mailHello(firstName(name || '')),
    mailText(bdi(fallbackDigestLine(n, m)) + '، بصفتك المشرف الافتراضي لمن لا محكّم له. تراجع أعمالهم وتعتمدها كما يفعل المحكّم، حتى يُعيَّن لهم محكّم.')
    + (cards ? mailRows([['بطاقات مبادرة بانتظار اعتمادك', String(cards)]]) : '')
    + mailButton(reviewLink('advisor'), 'افتح قائمة «للقراءة»'),
    { family: 'experts', preheader: fallbackDigestLine(n, m), footnote: 'يصلك هذا مرة في اليوم بصفتك المشرف الافتراضي في البرنامج.' });
}

export async function fallbackDigest(now = Date.now()): Promise<ModelDigestResult> {
  // البريد اليومي الواحد يحمل «من تحت إشرافك» في قسم «للعلم» (expert-daily.ts)، فلا بريد ثانٍ
  if (CONFIG.expertDaily) return { due: false };
  const day = riyadhDay(now);
  if (fbDoneDay === day || riyadhHour(now) < MODEL_DIGEST_HOUR) return { due: false };
  const last = await db.from('audit_log').select('entity_id').eq('action', FALLBACK_DIGEST_ACTION).eq('entity_id', day).limit(1);
  if (last.error) return { due: true, error: `marker: ${last.error.message || last.error}` };
  if (last.data?.length) { fbDoneDay = day; return { due: false }; }
  const fb = await fallbackExpert();
  const cov = await fallbackCoverage();
  const n = cov.covered.length, m = cov.byCohort.size;
  let sent = 0, cards = 0;
  if (fb?.email && n) {
    const { isGateModel } = await import('./model-review.js');
    const { data } = await db.from('model_submissions').select('participant_id, learning_models(key)').in('participant_id', cov.covered.slice(0, 1000)).eq('status', 'submitted');
    cards = ((data || []) as any[]).filter((r) => isGateModel(r.learning_models?.key)).length;
    const ok = await sendMail(fb.email, `تحت إشرافك: ${peopleCount(n)}`, fallbackDigestMail(fb.full_name, n, m, cards), [], { category: 'expert_digest', kind: 'notify', ref: `fallback-digest:${day}`, recipient: { kind: 'expert', id: fb.id } })
      .then(() => true, (e) => { console.error('fallback digest mail:', e); return false; });
    if (!ok) return { due: true, sent: 0, error: 'mail' };
    sent = 1;
  }
  fbDoneDay = day;
  await audit('system', 'fallback-digest', FALLBACK_DIGEST_ACTION, 'app_settings', day, null, { sent, participants: n, cohorts: m, cards, nobody: cov.nobody.length })
    .catch((e) => console.error('fallback digest marker:', e));
  return { due: true, sent };
}
