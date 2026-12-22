// تنبيه المالك قبل انتهاء عقد جهة نشطة: قبل 30 يومًا ثم قبل 7 (contractEnding في org-sponsor.js)، مرة لكل حد ولكل تاريخ نهاية،
// فتمديد العقد يبدأ تنبيهه من جديد. للمالك وحده: التمديد قراره، ولا بريد للمنسق. يعمل من المهمة الساعية بعد 9:00 بالرياض
import { audit, db } from './core.ts';
import { bdi, esc, mailButton, mailShell, mailText } from '../_shared/mail.ts';
import { SITES } from '../_shared/sites.js';
import { ORG_SEATS_AR } from './labels.js';
import { ownerNotice } from './notify.ts';
import { contractEnding, localDay } from './org-sponsor.js';

export const CONTRACT_ALERT_HOUR = 9;
const ACTION = 'contract.alert';

export async function contractSweep(now = Date.now()) {
  if (new Date(now + 3 * 36e5).getUTCHours() < CONTRACT_ALERT_HOUR) return { due: false, alerted: 0 };
  const { data, error } = await db.from('organizations').select('id, name, contract_starts, contract_ends').eq('status', 'active').not('contract_ends', 'is', null);
  if (error) throw new Error(error.message);
  const today = localDay(new Date(now)) as string;
  const due = ((data || []) as any[]).map((o) => ({ o, end: contractEnding(o, today) })).filter((x) => x.end) as { o: any; end: { ends: string; left: number; stage: number } }[];
  if (!due.length) return { due: true, alerted: 0 };
  const seen = await db.from('audit_log').select('entity_id, after').eq('action', ACTION).in('entity_id', due.map((x) => x.o.id));
  // تعذّر قراءة ما أُرسل: لا إرسال، ويُعاد في الساعة التالية بدل تنبيه كل ساعة
  if (seen.error) throw new Error(seen.error.message);
  const sent = new Set(((seen.data || []) as any[]).map((r) => `${r.entity_id}:${r.after?.ends}:${r.after?.stage}`));
  let alerted = 0, failed = 0;
  for (const { o, end } of due) {
    if (sent.has(`${o.id}:${end.ends}:${end.stage}`)) continue;
    const when = ORG_SEATS_AR.ending(end.left);
    const r = await ownerNotice('seat_limit_owner', {
      line: `📅 عقد جهة يقترب من نهايته: ${when}`, ref: `organization:${o.id}`,
      mail: { subject: `${when}: ${o.name}`, html: mailShell(when, mailText(`جهة ${bdi(o.name)}: ${esc(when)}. ${esc(ORG_SEATS_AR.endingNext)}`)
        + mailButton(`${SITES.admin}/#/leaders/orgs/${encodeURIComponent(o.id)}`, 'افتح ملف الجهة'), { family: 'admin', footnote: '' }) },
    }).catch((e) => { console.error('contract alert', e); return null; });
    // ما لم يصل من أي قناة لا يُعلَّم مرسلًا، فيُعاد في الساعة التالية
    if (!r || !(r.slack || r.email || r.digest)) { failed++; continue; }
    await audit('system', 'seats', ACTION, 'organizations', o.id, null, { ends: end.ends, stage: end.stage });
    alerted++;
  }
  return { due: true, alerted, ...(failed ? { failed } : {}) };
}
