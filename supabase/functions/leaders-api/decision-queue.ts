// ════════════════════════════════════════════════════════════════
// البريد المجمّع لما ينتظر القرار (تصور طابور القرار، اعتمده المالك 2026-12-04، المرحلة أ): القراءة والكتابة والإرسال
// ════════════════════════════════════════════════════════════════
// الإمساك عند الكتابة في الصندوق (core.ts notifyStaff، mail_held_at). وهنا: مسح المهمة الساعية (decisionSweep) يجمع
// الممسَك لكل خبير، ويسقط ما أنجزه أو قرأه قبل الإرسال، ويحكم بالنافذة والسقف والهدوء (planSend في decision-queue.js)، ثم
// يرسل بريدًا واحدًا بعدد ما ينتظر في «ينتظرك» كله (المصدر الواحد). وإعادة تعيين المستشار تخرج بريدًا واحدًا الآن
// (flushExperts). ما أُرسل أو أُسقط يُعلَّم mail_done_at فلا يُذكر مرتين، وكل بريد مجمّع سطر تدقيق بعدده (للفاصل والسقف).
// البريد بلا recipient: لا يُكتب في الصندوق إشعار عن الإشعارات، ولا أسماء فيه (عدد وحده).
import { audit, db, sendMail } from './core.ts';
import { mailButton, mailHello, mailNote, mailRows, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { appSettings } from './settings.ts';
import { firstName } from './hall.js';
import { actedOn, cleanDelivery, countOpen, DQ_DIGEST_AR, DQ_DIGESTS, DQ_MAIL, DQ_MODE_AR, DQ_MODES, kindOfRef, mailRowsOf, planSend, queueOn, resolveDelivery } from './decision-queue.js';

// deno-lint-ignore no-explicit-any
type Row = any;
export const DQ_SENT_ACTION = 'mail.decision-queue';
const READ_LIMIT = 2000;
const HELD_COLS = 'id, expert_id, ref, created_at, read_at, resolved_at, action_until';

export function decisionMail(name: string | null, open: { total: number; by: Record<string, number> }) {
  return mailShell(mailHello(firstName(name || '')),
    mailText(DQ_MAIL.lead(open.total))
    + mailRows(mailRowsOf(open.by))
    + mailNote(DQ_MAIL.note)
    + mailButton(`${SITES.leaders}/x?tab=messages`, DQ_MAIL.button),
    { family: 'experts', preheader: DQ_MAIL.preheader, footnote: DQ_MAIL.footnote });
}

const dqConfig = async () => (await appSettings() as Row).decision_queue;

// أوقات البريد المجمّع لهذا الخبير (ms)، الأحدث أولًا: يكفي آخر عشرين لسقف اليوم والفاصل. after.at وقت الإرسال كما حُكم به
async function sentTimes(expertId: string): Promise<number[]> {
  const { data, error } = await db.from('audit_log').select('created_at, after').eq('action', DQ_SENT_ACTION).eq('entity_id', expertId)
    .order('created_at', { ascending: false }).limit(20);
  if (error) throw new Error(`decision queue history: ${error.message || error}`);
  return ((data || []) as Row[]).map((r) => Date.parse(r.after?.at || r.created_at)).filter(Number.isFinite);
}

// تفضيل الخبير المحفوظ (أو لا شيء قبل الترحيل وقبل حفظه)
async function savedDelivery(expertId: string) {
  const { data, error } = await db.from('participant_mail_prefs').select('delivery').eq('expert_id', expertId).maybeSingle();
  return error ? null : (data as Row)?.delivery ?? null;
}

// «ينتظرك» كما يراه الخبير: كل ما لم يُغلق بمهلته، أُمسك بريده أو لا
async function openCount(expertId: string) {
  const { data, error } = await db.from('participant_notifications').select('ref, action_until, resolved_at').eq('expert_id', expertId)
    .not('action_until', 'is', null).is('resolved_at', null).limit(500);
  if (error) throw new Error(`decision queue open: ${error.message || error}`);
  return countOpen((data || []) as Row[]);
}

async function settle(ids: string[], patch: Record<string, unknown>) {
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await db.from('participant_notifications').update(patch).in('id', ids.slice(i, i + 200)).is('mail_done_at', null);
    if (error) throw new Error(`decision queue settle: ${error.message || error}`);
  }
}

export type SendResult = { sent: boolean; reason: string; items?: number; open?: number; dropped?: number; due?: number; error?: string };

// خبير واحد بعناصره الممسَكة: ما أُنجز أو قُرئ يُسقط، والباقي يُرسل الآن إن حكم planSend، وإلا ينتظر الدورة التالية
export async function sendFor(expertId: string, items: Row[], { now = Date.now(), settings = null as Row, force = false } = {}): Promise<SendResult> {
  const cfg = settings ?? await dqConfig();
  const acted = items.filter((i) => actedOn(i, now));
  const live = items.filter((i) => !actedOn(i, now));
  const stamp = new Date(now).toISOString();
  if (acted.length) await settle(acted.map((i) => i.id), { mail_done_at: stamp });
  if (!live.length) return { sent: false, reason: 'acted', dropped: acted.length };
  const plan = planSend({ now, delivery: await savedDelivery(expertId), settings: cfg, pending: live, sent: await sentTimes(expertId), force });
  if (!plan.send) return { sent: false, reason: plan.reason, dropped: acted.length, ...(plan.due ? { due: plan.due } : {}) };
  // journey-guard: عنوان صاحب صندوق «ينتظرك» نفسه، وعناصره كتبتها مسارات الرحلة بعد قاعدتها
  const { data: e } = await db.from('experts').select('id, full_name, email, status').eq('id', expertId).maybeSingle();
  // خبير بلا بريد أو موقوف: لا بريد، وتبقى العناصر في صندوقه كما هي. تُعلَّم فلا تُعاد كل ساعة
  if (!(e as Row)?.email || ['suspended', 'rejected'].includes((e as Row).status)) {
    await settle(live.map((i) => i.id), { mail_done_at: stamp });
    return { sent: false, reason: 'no_recipient', dropped: acted.length + live.length };
  }
  const open = await openCount(expertId);
  // الإجمالي من الصندوق نفسه، ولا يقل عما يُرسل عنه الآن (قراءة متأخرة عن إدراج)
  const liveRefs = new Set(live.map((i) => i.ref));
  if (open.total < liveRefs.size) {
    const by: Record<string, number> = {};
    for (const r of liveRefs) { const k = kindOfRef(r) || 'other'; by[k] = (by[k] || 0) + 1; }
    open.total = liveRefs.size; open.by = by;
  }
  await sendMail((e as Row).email, DQ_MAIL.subject(open.total), decisionMail((e as Row).full_name, open), [], { category: 'expert_work', kind: 'notify', ref: `decision-queue:${expertId}` });
  await settle(live.map((i) => i.id), { mail_done_at: stamp, emailed: true });
  await audit('system', 'decision-queue', DQ_SENT_ACTION, 'experts', expertId, null, { at: stamp, items: live.length, open: open.total, reason: plan.reason })
    .catch((x) => console.error('decision queue audit:', x));
  return { sent: true, reason: plan.reason, items: live.length, open: open.total, dropped: acted.length };
}

async function heldItems(expertIds: string[] | null = null) {
  let q = db.from('participant_notifications').select(HELD_COLS).not('mail_held_at', 'is', null).is('mail_done_at', null);
  if (expertIds) q = q.in('expert_id', expertIds);
  const { data, error } = await q.order('created_at', { ascending: true }).limit(READ_LIMIT);
  if (error) throw new Error(`decision queue read: ${error.message || error}`);
  const by = new Map<string, Row[]>();
  for (const r of (data || []) as Row[]) if (r.expert_id) by.set(r.expert_id, [...(by.get(r.expert_id) || []), r]);
  return by;
}

// من المهمة الساعية (cron.expert-offers): كل خبير له عناصر ممسَكة. يعمل والمفتاح مطفأ أيضًا، فما أُمسك قبل إطفائه يخرج.
// تعذّر خبير لا يوقف غيره، وما لم يُرسل يبقى للدورة التالية
export async function decisionSweep(now = Date.now()) {
  const by = await heldItems();
  if (!by.size) return { experts: 0, sent: 0, waiting: 0, dropped: 0 };
  const settings = await dqConfig();
  let sent = 0, waiting = 0, dropped = 0, failed = 0;
  for (const [expertId, items] of by) {
    try {
      const r = await sendFor(expertId, items, { now, settings });
      if (r.sent) sent++; else if (r.reason !== 'acted' && r.reason !== 'no_recipient') waiting++;
      dropped += r.dropped || 0;
    } catch (e) { failed++; console.error('decision queue:', expertId, (e as Error)?.message || e); }
  }
  return { experts: by.size, sent, waiting, dropped, ...(failed ? { failed } : {}) };
}

// إعادة تعيين مستشار (capstone.ts renotifyOrphans): ما أُمسك للتو بريد واحد الآن بعدده، بدل رسالة لكل وثيقة وبطاقة.
// للهدوء والسقف حكمهما، فما لم يخرج الآن يخرج في المسح الساعي
export async function flushExperts(expertIds: string[], now = Date.now()) {
  const ids = [...new Set(expertIds.filter(Boolean))];
  if (!ids.length) return { sent: 0 };
  const by = await heldItems(ids);
  const settings = await dqConfig();
  let sent = 0;
  for (const [expertId, items] of by) {
    const r = await sendFor(expertId, items, { now, settings, force: true }).catch((e) => { console.error('decision queue flush:', (e as Error)?.message || e); return null; });
    if (r?.sent) sent++;
  }
  return { sent };
}

// ── تفضيل الخبير (مركز رسائله، xp.messages وxp.mail-prefs) ──
// active: الطابور مفعّل له الآن. القيم بعد دمج تفضيله فوق افتراضي الإدارة، والخيارات بأسمائها للعرض
export async function deliveryView(expertId: string) {
  const cfg = await dqConfig();
  const saved = await savedDelivery(expertId);
  return {
    active: queueOn(cfg, expertId), ...resolveDelivery(saved, cfg),
    modes: DQ_MODES.map((k) => ({ key: k, label: (DQ_MODE_AR as Record<string, string>)[k] })),
    digests: DQ_DIGESTS.map((k) => ({ key: k, label: (DQ_DIGEST_AR as Record<string, string>)[k] })),
  };
}
// يحفظ ما صح من الحقول فوق المحفوظ. يعيد null إن لم يُحفظ (قبل الترحيل)، أو { error } لقيمة مرفوضة
export async function saveDelivery(expertId: string, input: unknown) {
  const c = cleanDelivery(input);
  if (!c.ok) return { error: c.error || 'اختيار غير صالح' };
  const cur = await db.from('participant_mail_prefs').select('delivery').eq('expert_id', expertId).maybeSingle();
  if (cur.error) return null;
  const delivery = { ...((cur.data as Row)?.delivery || {}), ...c.value };
  const { error } = await db.from('participant_mail_prefs').upsert({ expert_id: expertId, delivery, updated_at: new Date().toISOString() }, { onConflict: 'expert_id' });
  if (error) return null;
  await audit('system', expertId, 'mail.delivery-save', 'experts', expertId, null, c.value).catch((x) => console.error('delivery audit:', x));
  return { delivery: await deliveryView(expertId) };
}
