// ════════════════════════════════════════════════════════════════
// البريد اليومي الواحد للخبير (تصور بريد الخبير وأرقامه، المرحلة 2، اعتمده المالك 2026-12-13)
// ════════════════════════════════════════════════════════════════
// بريد واحد في اليوم لكل خبير بدل ملخص النماذج (modelDigest) وملخص المشرف الافتراضي (fallbackDigest) وسطر «ينتظرك» (pendingLineAr):
//   الرأس: «يحبس مشاركًا وينتظرك N · للقراءة K · للعلم L» بأعداد countsOf (expert-counts.js) لنطاق نظرة المشرف نفسه (supervisor.ts overview)،
//          فيطابق البريد لوحة الخبير ونظرته في لحظته. القراءة رصيد لا يتأخر أبدًا.
//   ثم ثلاثة أقسام بترتيب ثابت: ما يحبس مشاركًا (والمتأخر موسوم)، وما سُلّم للقراءة منذ أمس مجمّعًا بالمشارك، وللعلم
//          (من تحت الإشراف والتوجيه والاستشارات). القسم الفارغ يُحذف من المتن ويبقى صفره في الرأس، وإن فرغت الثلاثة فلا بريد.
// الموعد كما كان: المهمة الساعية بعد الساعة 8 بالرياض (MODEL_DIGEST_HOUR، نحو 8:17). علامة اليوم system.expert-daily، ومرجع البريد
// expert-daily:<الخبير>:<اليوم>، وسطر لكل خبير أُرسل له (system.expert-daily.sent) فلا يصله اثنان في اليوم ولو أُعيد التشغيل.
// ما سُلّم وذُكر يُعلَّم digested_at كما في الملخص القديم. والسقف اليومي (LEADERS_MAIL_DAILY_CAP) يحكمه sendMail: ما زاد ينتظر الطابور.
// الخصوصية: الاسم وعنوان البند كما في البريد القائم، بلا حقل جديد.
import { audit, CONFIG, db, sendMail } from './core.ts';
import { bdi, esc, mailButton, mailHello, mailRows, mailShell, mailText } from '../_shared/mail.ts';
import { riyadhDay } from '../_shared/slack.ts';
import { SITES } from '../_shared/sites.js';
import { firstName } from './hall.js';
import { EXPERT_DAILY_AR, XP_CARD_LINK_AR, XP_COUNTS_AR } from './labels.js';
import { cardPath } from './decision-form.js';
import { countsOf } from './expert-counts.js';
import { MODEL_DIGEST_HOUR } from './model-review.js';
import { modelDigestLine } from './model-digest.ts';

export const EXPERT_DAILY_ACTION = 'system.expert-daily';
export const EXPERT_DAILY_SENT = 'system.expert-daily.sent';
export const expertDailyRef = (expertId: string, day: string) => `expert-daily:${expertId}:${day}`;
// صفوف قسم الحابس في المتن: الأقدم تأخرًا أولًا (ترتيب overviewOf)، والباقي سطر بعدده
export const DAILY_BLOCKING_ROWS = 12;
const riyadhHour = (now: number) => new Date(now + 3 * 36e5).getUTCHours();

type Row = Record<string, any>;
type ReadingGroup = { key: string; kind: string; reviewer?: Row | null; total: number; ids: string[]; participants: { id: string; name: string; count: number; titles: string[] }[] };
/** خبير واحد: بنود نطاقه بأنواعها (بنود overviewOf) وعدد من تحت إشرافه بلا محكّم، ومن ينتظر إثبات مستواه (خارج أعداد الرأس) */
export type DailyExpert = { expert: Row; items: ({ kind: string } & Row)[]; supervised?: number; proofs?: number };
export type DailySources = { experts: DailyExpert[]; reading: ReadingGroup[] };

const section = (title: string) => mailText(`<strong>${esc(title)}</strong>`);
// صف الحابس: المشارك ونوع البند ومتأخره. صف البطاقة (model_gate، معرّفه معرّف التسليم) رابط يفتح قرارها نفسه (/x/g/<التسليم>)
// لمحكّمها وحده (judge_id): بطاقة غيره في نطاق المشرف العام تُقرَّر من نظرته، فلا رابط يقول له «ليست لك»
export function blockingRow(i: Row, expertId: string | null = null): [string, string, boolean?, string?] {
  const text = [i.kind_ar || '', i.late_ar || ''].filter(Boolean).join('، ');
  if (i.kind === 'model_gate' && i.id && expertId && i.judge_id === expertId) return [String(i.participant ?? ''), `${text}${text ? '، ' : ''}${XP_CARD_LINK_AR.dailyOpen}`, false, `${SITES.leaders}${cardPath(String(i.id))}`];
  return [String(i.participant ?? ''), text];
}

/** متن البريد. counts من countsOf، وreading مجموعة ما سُلّم منذ أمس لهذا الخبير أو null. ومنه تذكير المشرف (supervisor.ts) بسطر ذيله */
export function expertDailyMail(x: DailyExpert, counts: ReturnType<typeof countsOf>, reading: ReadingGroup | null, { footnote = EXPERT_DAILY_AR.footnote }: { footnote?: string } = {}) {
  const head = EXPERT_DAILY_AR.header(counts.blocking, counts.reading, counts.fyi);
  let body = mailText(bdi(head));
  if (counts.blocking > 0) {
    const rows = x.items.filter((i) => i.bucket === 'blocking' || (!i.bucket && ['model_gate', 'capstone', 'final', 'core_update', 'card_reopen', 'f360'].includes(i.kind)));
    body += section(EXPERT_DAILY_AR.blockingTitle)
      + mailText(bdi(XP_COUNTS_AR.blocking(counts.blocking, counts.blocking_late)) + '.')
      + mailRows(rows.slice(0, DAILY_BLOCKING_ROWS).map((i) => blockingRow(i, x.expert?.id || null)))
      + (counts.blocking > DAILY_BLOCKING_ROWS ? mailText(bdi(EXPERT_DAILY_AR.more(counts.blocking - DAILY_BLOCKING_ROWS))) : '');
  }
  if (reading && reading.total > 0) {
    body += section(EXPERT_DAILY_AR.readingTitle)
      + mailText(bdi(modelDigestLine(reading.total, reading.participants.length)) + '. ' + EXPERT_DAILY_AR.readingNote)
      + mailRows(reading.participants.map((p) => [String(p.name ?? ''), p.titles.join('، ') || String(p.count)] as [string, string]));
  }
  if (counts.fyi > 0) {
    const by = counts.fyi_by;
    const rows: [string, string][] = [];
    if (by.supervised) rows.push([EXPERT_DAILY_AR.supervised, EXPERT_DAILY_AR.people(by.supervised)]);
    if (by.guidance) rows.push([EXPERT_DAILY_AR.guidance, EXPERT_DAILY_AR.items(by.guidance)]);
    if (by.book_question) rows.push([EXPERT_DAILY_AR.book_question, EXPERT_DAILY_AR.items(by.book_question)]);
    if (by.consultation) rows.push([EXPERT_DAILY_AR.consultation, EXPERT_DAILY_AR.items(by.consultation)]);
    body += section(EXPERT_DAILY_AR.fyiTitle) + mailRows(rows);
  }
  if (x.proofs) body += section(EXPERT_DAILY_AR.proofTitle) + mailText(bdi(EXPERT_DAILY_AR.proofs(x.proofs)));
  body += mailButton(`${SITES.leaders}/x`, EXPERT_DAILY_AR.open);
  return mailShell(mailHello(firstName(x.expert?.full_name || '')), body, { family: 'experts', preheader: head, footnote });
}

// المصادر من القاعدة: ما سُلّم للقراءة (readingGroups، مصدر الملخص القديم نفسه)، ونطاق كل خبير بنظرة المشرف نفسها (overview)،
// فالأعداد هي ما يراه في نظرته ورأس لوحته. المرشحون: المستشارون المعتمدون والمشرف العام ومن له ما يُقرأ
export async function loadDaily(): Promise<DailySources | { error: string }> {
  const MD = await import('./model-digest.ts');
  const rd = await MD.readingGroups();
  if ('error' in rd) return { error: rd.error };
  const reading = (rd.groups as ReadingGroup[]).filter((g) => g.kind !== 'team' && g.reviewer?.id);
  const { fallbackAdvisorId } = await import('./fallback-advisor.ts');
  const { canAdvise, EXPERT_APPROVED } = await import('./logic.js');
  const fb = await fallbackAdvisorId().catch(() => null);
  const readers = new Set(reading.map((g) => g.reviewer!.id));
  const { data, error } = await db.from('experts').select('id, full_name, email, status, roles').in('status', EXPERT_APPROVED).limit(5000);
  if (error) return { error: `experts: ${error.message || error}` };
  const rows = ((data || []) as Row[]).filter((e) => canAdvise(e) || e.id === fb || readers.has(e.id));
  for (const g of reading) if (!rows.some((e) => e.id === g.reviewer!.id)) rows.push(g.reviewer!);
  const { overview } = await import('./supervisor.ts');
  const experts: DailyExpert[] = [];
  const proofs = await (await import('./level-proofs.ts')).waitingByExpert();
  for (const e of rows) {
    // تعذّر نطاق خبير لا يُسقط بريد غيره: يُرسل بما يُقرأ له وحده، ولا يُختلق عدد
    const o: any = await overview(e, {}).catch((err: unknown) => { console.error('expert daily scope:', (err as Error)?.message || err); return null; });
    experts.push({ expert: e, items: o?.items || [], supervised: o?.fyi_by?.supervised || 0, proofs: proofs.get(e.id) || 0 });
  }
  return { experts, reading };
}

let doneDay = '';
export const resetExpertDaily = () => { doneDay = ''; };
export type ExpertDailyResult = { due: boolean; off?: boolean; sent?: number; queued?: number; marked?: number; skipped?: number; empty?: number; error?: string };

export async function expertDaily(now = Date.now(), load: () => Promise<DailySources | { error: string }> = loadDaily): Promise<ExpertDailyResult> {
  if (!CONFIG.expertDaily) return { due: false, off: true };
  const day = riyadhDay(now);
  if (doneDay === day || riyadhHour(now) < MODEL_DIGEST_HOUR) return { due: false };
  const last = await db.from('audit_log').select('entity_id').eq('action', EXPERT_DAILY_ACTION).eq('entity_id', day).limit(1);
  if (last.error) return { due: true, error: `marker: ${last.error.message || last.error}` };
  if (last.data?.length) { doneDay = day; return { due: false }; }
  const src = await load();
  if ('error' in src) return { due: true, error: src.error };
  const byReviewer = new Map(src.reading.map((g) => [g.reviewer?.id, g]));
  const stamp = new Date(now).toISOString();
  // تفضيل الملخص لمن فُعّل له طابور القرار (المرحلة ب) يحكم قسم القراءة وحده: أسبوعي ينتظر يومه فلا يُذكر ولا يُعلَّم،
  // ومطفأ يُعلَّم ما فيه فلا يتراكم. الحابس وللعلم يبقيان. تعذّر الإعداد يُبقي اليومي
  const DQ = await import('./decision-queue.ts');
  const dqCfg = await DQ.dqConfig().catch(() => null);
  let sent = 0, queued = 0, marked = 0, skipped = 0, empty = 0;
  const seen = new Set<string>();
  for (const x of src.experts) {
    const id = x.expert?.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    let reading: ReadingGroup | null = byReviewer.get(id) || null;
    const plan = reading ? await DQ.digestPlanFor(id, { now, settings: dqCfg }).catch(() => null) : null;
    if (reading && plan?.due === 'hold') reading = null;
    if (reading && plan?.due === 'off') {
      const { error: e } = await db.from('model_submissions').update({ digested_at: stamp }).in('id', reading.ids);
      if (e) console.error('expert daily mark:', e); else marked += reading.ids.length;
      reading = null;
    }
    const counts = countsOf(x.items, { now, supervised: x.supervised || 0 });
    if (!counts.blocking && !counts.fyi && !reading && !x.proofs) { empty++; continue; }
    if (!x.expert.email) { skipped++; continue; }
    // بريد واحد للخبير في اليوم: سطره يمنع الثاني ولو انقطع التشغيل قبل علامة اليوم
    const dup = await db.from('audit_log').select('entity_id').eq('action', EXPERT_DAILY_SENT).eq('entity_id', `${id}:${day}`).limit(1);
    if (dup.error) { skipped++; continue; }
    if (dup.data?.length) continue;
    const r = await sendMail(x.expert.email, EXPERT_DAILY_AR.subject(counts.blocking), expertDailyMail(x, counts, reading), [], { category: 'expert_digest', kind: 'notify', ref: expertDailyRef(id, day), recipient: { kind: 'expert', id } })
      .then((v) => (v === 'queued' ? 'queued' : 'sent'), (e) => { console.error('expert daily mail:', e); return null; });
    if (!r) { skipped++; continue; }
    if (r === 'queued') queued++; else sent++;
    await audit('system', 'expert-daily', EXPERT_DAILY_SENT, 'experts', `${id}:${day}`, null, { blocking: counts.blocking, late: counts.blocking_late, reading: counts.reading, fyi: counts.fyi, ...(r === 'queued' ? { queued: true } : {}) })
      .catch((e) => console.error('expert daily sent mark:', e));
    if (reading) {
      const { error: e } = await db.from('model_submissions').update({ digested_at: stamp }).in('id', reading.ids);
      if (e) console.error('expert daily mark:', e); else marked += reading.ids.length;
    }
  }
  doneDay = day;
  await audit('system', 'expert-daily', EXPERT_DAILY_ACTION, 'experts', day, null, { sent, queued, marked, skipped, empty })
    .catch((e) => console.error('expert daily marker:', e));
  return { due: true, sent, queued, marked, skipped, empty };
}
