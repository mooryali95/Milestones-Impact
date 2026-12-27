// معرض الرسائل: عائلاته بترتيبها، والبحث فيها، والتالية. عرض وحده، والرسائل من admin.mail-gallery
import { countAr } from '../../supabase/functions/leaders-api/labels.js';
import { norm } from './search.js';

const FAMILIES = [['access', 'الدخول والأمان'], ['journey', 'الرحلة'], ['sessions', 'الجلسات'], ['capstone', 'وثيقة المبادرة'], ['experts', 'شبكة الخبراء'], ['organization', 'الجهات'], ['admin', 'تقارير الإدارة'], ['general', 'عامة']];
const KNOWN = new Set(FAMILIES.map(([k]) => k));

/** [{ key, label, list }] لما فيه رسائل وحده. عائلة لا اسم لها هنا تُجمع في «عامة»، فلا يظهر رمزها الداخلي ولا تضيع رسائلها */
export function familiesOf(mails) {
  const by = Object.fromEntries(FAMILIES.map(([k]) => [k, []]));
  for (const m of mails || []) if (m?.key) by[KNOWN.has(m.family) ? m.family : 'general'].push({ ...m, label: m.label || m.subject || 'رسالة بلا اسم' });
  return FAMILIES.filter(([k]) => by[k].length).map(([key, label]) => ({ key, label, list: by[key] }));
}

/** ما يطابق البحث في اسم الرسالة وعنوانها، من كل العائلات بترتيبها. ومعه اسم عائلته */
export function searchMails(families, q) {
  const n = norm(q || '').trim();
  return n ? families.flatMap((f) => f.list.filter((m) => norm(`${m.label} ${m.subject || ''}`).includes(n)).map((m) => ({ ...m, familyAr: f.label }))) : [];
}

/** الرسالة بعد هذه: في نتائج البحث إن كانت منها، وإلا في المعرض كله عائلة بعد عائلة. والأخيرة لا تالية لها */
export function nextMail(families, hits, key) {
  const run = hits.some((m) => m.key === key) ? hits : families.flatMap((f) => f.list);
  const i = run.findIndex((m) => m.key === key);
  return i < 0 ? null : run[i + 1] || null;
}

export const galleryLine = (n) => (n === 0 ? 'لا رسائل في المعرض الآن' : n === 2 ? 'رسالتان، كما تصلان إلى صاحبهما'
  : `${countAr(n, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة')}، كما تصل إلى صاحبها`);
