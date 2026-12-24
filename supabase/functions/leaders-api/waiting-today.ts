// «ينتظرك»: رأس الملخص اليومي. ما ينتظر قرار الإدارة الآن من صندوقها نفسه (admin.ts inbox)، فالعدد هو عدد الرئيسية بعينه، ومعه
// طلبات التواصل التي لم يُرد عليها. أعداد وأعمار وروابط، بلا اسم. حساب العرض التوضيحي خارجه.
// تعذّر القراءة يُقال ولا يُكتب صفرًا: الصندوق كله، أو نوع منه (skipped)، أو طلبات التواصل.
import { ageAr, firstOf, INBOX_KINDS, kindLateAr, kindRows, lateAr, oldestDays, waitingAr } from './inbox.js';
import { QUEUE_KIND_AR } from './labels.js';
import { awaitingAr, replyLate } from '../_shared/contact-due.js';
import { SITES } from '../_shared/sites.js';
import { awaitingContacts } from './contact-due.ts';

// n وlate: العدد كما يُعرض، وما تأخر من النوع وحده («4 متأخرة»)
export type WaitingLine = { label: string; n: string; late: string; href: string };
// title وsub: الرأس مقسومًا للبريد (العدد، ثم المتأخر والأقدم). start: صفحة أقدم ما تأخر نفسه
export type Waiting = { head: string; title: string; sub: string; start: { href: string; label: string }; lines: WaitingLine[]; notes: string[]; total: number; late: number; contacts: number; lateContacts: number; href: string; any: boolean };
type Box = { success?: boolean; items: any[]; counts: Record<string, number>; total: number; late: number; skipped: string[]; capped: string[] };

export const WAITING_EVENT = 'waiting_today';
const screen = (hash: string) => `${SITES.admin}/${hash}`;
const nameOf = (k: string) => (QUEUE_KIND_AR as Record<string, string>)[k] || (INBOX_KINDS as any)[k]?.label || k;

export function waitingOf(box: Box | null, contacts: { created_at: string; status: string }[] | null, now = Date.now()): Waiting {
  let href = screen('#/leaders/waiting');
  const lines: WaitingLine[] = [], notes: string[] = [];
  let title = 'تعذّرت قراءة ما ينتظر قرارك، فافتح القائمة', sub = '';
  let start = { href, label: 'افتح القائمة' };
  if (box) {
    const plus = box.skipped.length || box.capped.length ? '+' : '';
    const days = oldestDays(box.items);
    const age = days ? `${box.total === 1 ? '' : 'أقدمها '}${ageAr(days)}` : '';
    sub = box.total ? [box.late ? lateAr(box.late, plus ? 0 : box.total) : '', age].filter(Boolean).join('، ') : '';
    title = box.total ? waitingAr(box.total, plus) : box.skipped.length ? 'لا قرار ينتظرك فيما قُرئ' : 'لا قرار ينتظرك';
    for (const r of kindRows({ ...box, success: true })) {
      lines.push({ label: r.label, href: screen(`#/leaders/review?kind=${r.kind}`),
        n: `${r.n}${r.plus ? '+' : ''}`, late: r.late ? kindLateAr(r) : '' });
    }
    const first = firstOf(box.items) as any;
    if (first?.id) start = { href: screen(`#/leaders/review?${new URLSearchParams({ kind: first.kind, item: String(first.id) })}`), label: box.total === 1 ? 'افتحه' : 'ابدأ بالأقدم' };
    if (box.skipped.length) notes.push(`تعذّرت قراءة: ${box.skipped.map(nameOf).join('، ')}`);
  }
  const n = contacts?.length || 0;
  const late = (contacts || []).filter((c) => replyLate(c, now)).length;
  const lateText = late ? (n === 1 ? 'تأخر الرد عليه' : late === n ? 'تأخر الرد عليها كلها' : `تأخر الرد على ${late === 1 ? 'واحد' : late} منها`) : '';
  if (n) lines.push({ label: 'طلبات تواصل بلا رد', href: screen('#/contacts'), n: `${n}`, late: late ? kindLateAr({ n, late }) : '' });
  // لا قرار ينتظر وهناك من ينتظر الرد: هو رأس القسم، لا «لا قرار ينتظرك»
  if (box && !box.total && !box.skipped.length && n) { title = awaitingAr(n); sub = lateText; href = screen('#/contacts'); start = { href, label: 'اقرأ ورد' }; }
  if (!contacts) notes.push('تعذّرت قراءة طلبات التواصل');
  return { head: [title, sub].filter(Boolean).join('، '), title, sub, start, lines, notes, total: box?.total || 0, late: box?.late || 0, contacts: n, lateContacts: late, href, any: !box || !!lines.length || !!notes.length };
}

/** الصندوق بلا حساب العرض، وnull إن تعذّر */
export const waitingBox = (): Promise<Box | null> => import('./admin.ts').then((m) => m.inbox({}, { real: true })).then((b: any) => b as Box, (e) => { console.error('digest inbox:', e); return null; });
export async function waitingToday(box: Box | null, now = Date.now()): Promise<Waiting> {
  const contacts = await awaitingContacts().catch((e) => { console.error('digest contacts:', e); return null; });
  return waitingOf(box, contacts, now);
}
