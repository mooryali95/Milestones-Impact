// ════════════════════════════════════════════════════════════════
// مراجعة نماذج مبادرتي: «بوابتان، والباقي ملاحظات» (قرار المالك 2026-11-23)
// ════════════════════════════════════════════════════════════════
// دوال صرفة يشترك فيها الخادم (model-digest.ts وadmin.ts) ولوحة الإدارة وبوابة الخبير، فلا تُكتب القاعدة مرتين:
// • التسليم يُحتسب فورًا، والمراجع يقرأ ويكتب ملاحظة أو يطلب تعديلًا. بطاقة المبادرة وحدها بوابة تنتظر الاعتماد.
// • المراجع مستشار المشارك الفعلي (advisorOf)، وبلا مستشار فريق البرنامج (الإدارة، بريد LEADERS_ALERT_EMAIL).
// • يصل المراجعَ ملخص يومي بما سُلّم منذ آخر ملخص، مجمّعًا بالمشارك. والبطاقة وحدها تُبلَّغ فور تسليمها لأنها تحبس المشارك.
import { CHARTER_KEY } from './capstone.js';
import { unitAr } from './count-ar.js';

// ساعة الملخص اليومي بتوقيت الرياض: يخرج في أول تشغيل للمهمة الساعية بعدها (الدقيقة 17، فنحو 8:17)
export const MODEL_DIGEST_HOUR = 8;
export const MODEL_DIGEST_SUBJECT = 'ما سُلّم من نماذج منذ أمس';

// النموذج البوابة: بطاقة المبادرة، اعتمادها قرار يسبق بناء الوثيقة
export const isGateModel = (key) => key === CHARTER_KEY;

// فصل في وثيقة المبادرة غير البطاقة («الوثيقة الحية»، 2026-11-25): المراجع يكتب ملاحظة لا تقفله، ولا يُعاد وحده.
// m: { key, capstone_sort }. النموذج خارج الوثيقة يبقى كما كان (ملاحظة أو «يحتاج تعديلًا»)
export const chapterNoteOnly = (m) => !!m && m.capstone_sort != null && !isGateModel(m.key);

// من يراجع: advisor أو team
export const reviewerKind = (adv) => (adv ? 'advisor' : 'team');

// حالة المراجع كما يحسبها الخادم من advisorOf نفسه (تصور صدق حالة المراجع، المرحلة 1): assigned مستشار معيَّن للمجموعة أو
// الدفعة، وfallback المشرف الافتراضي، وnone لا أحد. undefined (تعذّر القراءة) يعيد null: المجهول لا يُقال إنه «بلا مراجع»
export const REVIEWER_STATES = Object.freeze(['assigned', 'fallback', 'none']);
export const reviewerState = (adv) => (adv === undefined ? null : !adv ? 'none' : adv.via === 'fallback' ? 'fallback' : 'assigned');

// هل ينتظر التسليم الملخص؟ مسلَّم ولم يدخل ملخصًا بعد آخر تسليم له (إعادة التسليم بعد تعديل تدخل الملخص التالي)
// و«الوثيقة الحية»: فصل قرأه المراجع ثم عدّله المشارك يدخل الملخص أيضًا (تغيّر منذ قراءته)، مرة لكل تغيير
const ms = (x) => (x ? Date.parse(x) : 0);
export function needsDigest(s) {
  if (s?.status === 'reviewed' && s.updated_at && s.reviewed_at && ms(s.updated_at) > ms(s.reviewed_at) + 1000) return ms(s.digested_at) < ms(s.updated_at);
  if (s?.status !== 'submitted' || !s.submitted_at) return false;
  if (!s.digested_at) return true;
  return Date.parse(s.digested_at) < Date.parse(s.submitted_at);
}

// تجميع ما ينتظر الملخص بالمراجع ثم بالمشارك.
// rows: تسليمات بحقولها (participant_id, status, submitted_at, digested_at, participants{full_name,is_demo}, learning_models{key,title_ar})
// reviewers: Map معرّف المشارك ← خبيره (أو null: فريق البرنامج). مشارك غائب عن الخريطة لم يُعرف مراجعه الآن فيُترك لليوم التالي
// يعيد: [{ key, kind, reviewer, total, ids, participants: [{ id, name, count, titles }] }]، الفريق آخرًا، والمشاركون بالأحدث تسليمًا
export function digestGroups(rows, reviewers) {
  const groups = new Map();
  for (const r of rows || []) {
    if (!needsDigest(r) || r.participants?.is_demo || isGateModel(r.learning_models?.key)) continue;
    if (!reviewers.has(r.participant_id)) continue;
    const adv = reviewers.get(r.participant_id);
    const key = adv ? adv.id : 'team';
    if (!groups.has(key)) groups.set(key, { key, kind: reviewerKind(adv), reviewer: adv || null, total: 0, ids: [], people: new Map() });
    const g = groups.get(key);
    g.total += 1;
    g.ids.push(r.id);
    if (!g.people.has(r.participant_id)) g.people.set(r.participant_id, { id: r.participant_id, name: r.participants?.full_name || '', count: 0, titles: [], last: '' });
    const p = g.people.get(r.participant_id);
    p.count += 1;
    if (r.learning_models?.title_ar) p.titles.push(r.learning_models.title_ar);
    if (String(r.submitted_at) > p.last) p.last = String(r.submitted_at);
  }
  return [...groups.values()]
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'team' ? 1 : -1))
    .map(({ people, ...g }) => ({ ...g, participants: [...people.values()].sort((a, b) => b.last.localeCompare(a.last)).map(({ last: _l, ...p }) => p) }));
}

// قائمة «للقراءة»: ما سُلّم ولم يُقرأ، مجمّعًا بالمشارك. البطاقة تُستثنى لأنها قرار يُعتمد واحدًا واحدًا (gates)
// items: تسليمات القائمة كما يعيدها الخادم (participants وlearning_models مضمّنة). noAdvisor: Set معرّفات المشاركين بلا مستشار
// order: 'newest' (الافتراضي، كتيب الإدارة) الأحدث أولًا، أو 'oldest' (بوابة الخبير، تصور لوحة الخبير المرحلة 1) ترتيب واحد
// للقسم كله: الأطول انتظارًا أولًا، مجموعاتٍ (بأقدم ما ينتظر فيها) وتسليماتٍ وبطاقاتٍ، كما يرتّب الخادم ما تحت السقف
export function readingList(items, noAdvisor = new Set(), order = 'newest') {
  const groups = new Map();
  const gates = [];
  for (const x of items || []) {
    if (x.status !== 'submitted') continue;
    if (isGateModel(x.learning_models?.key)) { gates.push(x); continue; }
    if (!groups.has(x.participant_id)) groups.set(x.participant_id, { id: x.participant_id, name: x.participants?.full_name || '', org: x.participants?.organization_name || '', test: !!x.participants?.is_test, items: [], last: '', first: '', team: noAdvisor.has(x.participant_id) });
    const g = groups.get(x.participant_id);
    g.items.push(x);
    const at = String(x.submitted_at || '');
    if (at > g.last) g.last = at;
    if (at && (!g.first || at < g.first)) g.first = at;
  }
  const at = (x) => String(x.submitted_at || '');
  if (order === 'oldest') {
    const list = [...groups.values()].sort((a, b) => a.first.localeCompare(b.first));
    for (const g of list) g.items.sort((a, b) => at(a).localeCompare(at(b)));
    gates.sort((a, b) => at(a).localeCompare(at(b)));
    return { groups: list, gates };
  }
  const list = [...groups.values()].sort((a, b) => b.last.localeCompare(a.last));
  for (const g of list) g.items.sort((a, b) => at(b).localeCompare(at(a)));
  return { groups: list, gates };
}

// العدّ الواحد لـ«للقراءة» وبطاقات الاعتماد: من readingList نفسها، فلا يختلف عدّاد الكتيب وصندوق «ينتظرني» عن القائمة.
// rows: تسليمات بـstatus وlearning_models{key} وparticipants{is_demo} إن قُرئت. الحساب التجريبي لا يُعدّ (كـlisted في الخادم)
// يعيد { read: عدد ما ينتظر القراءة (المسلَّم غير المقروء، بلا البطاقة)، gates: عدد بطاقات المبادرة بانتظار الاعتماد }
export function readingCounts(rows) {
  const live = (rows || []).filter((x) => !x.participants?.is_demo);
  const { groups, gates } = readingList(live);
  // optional-exempt: عدّ تسليمات نماذج في قائمة القراءة، لا بنود رحلة ولا نشاط اختياري
  return { read: groups.reduce((n, g) => n + g.items.length, 0), gates: gates.length };
}

// «قرأتها كلها»: معرّفات ما يُعلَّم مقروءًا لمشارك واحد. المسلَّم وحده، والبطاقة لا تُعتمد جملةً
export function bulkReadIds(items, participantId) {
  return (items || []).filter((x) => x.participant_id === participantId && x.status === 'submitted' && !isGateModel(x.learning_models?.key)).map((x) => x.id);
}

// H10: تأكيد «قرأتها كلها» بعدد ما سيُعلَّم مقروءًا واسم صاحبه، لأنه جماعي بلا تراجع. البطاقات (البوابات) خارجه أصلًا (readingList)
/** @param {{ name?: string, items?: any[] }} g */
export function readAllConfirm(g) {
  // optional-exempt: تسليمات نماذج في قائمة القراءة لا أنشطة ولا ورش
  const n = (g?.items || []).length;
  const what = n === 1 ? 'تسليمًا واحدًا' : n === 2 ? 'تسليمين' : `${n} ${unitAr(n, 'تسليمات', 'تسليمًا')}`;
  return `ستُعلِّم ${what} من ${g?.name || 'هذا المشارك'} مقروءًا بلا ملاحظة، ولا يُتراجع عن ذلك. متابعة؟`;
}

// H12/NEW-2: سقف قائمة القراءة في الخادم (advisor.ts reviews)، يُقال حين يُبلغ ولا يُقطع صامتًا
export const READ_CAP = 200;
// سطر القطع: null إن ظهر الكل. المرحلة 3 (الخادم): لكل قائمة سقفها وعددها الدقيق، فالسطر صادق لكل منها وحدها:
//   'read'  «للقراءة» بسقف READ_CAP، الأقدم أولًا، وما بعده يظهر كلما قرأ مما هنا (read_total)
//   'gates' طابور القرارات صفحات بترتيبه، والباقي بـ«اعرض المزيد» (queue_total)، فلا تسقط بطاقة ولا وثيقة صامتة
// tests: ما في العدد من حسابات الاختبار (تُعرض بشارتها ولا تُعدّ)، فيتفق السطر مع عدّاد رأس القسم (العدد بلاها)
export function readCapAr(shown, total, list = 'read', tests = 0) {
  if (!Number.isFinite(total) || !Number.isFinite(shown) || total <= shown) return null;
  const t = Number.isFinite(tests) && tests > 0 ? `، منها ${fmtNum(tests)} في حسابات اختبار لا تُعدّ` : '';
  return list === 'gates'
    ? `يظهر ${fmtNum(shown)} من ${fmtNum(total)} قرارًا بترتيب الطابور${t}. ما بعدها يُحمَّل بـ«اعرض المزيد».`
    : `يظهر أقدم ${fmtNum(shown)} من ${fmtNum(total)} تسليمًا للقراءة${t}. ما بعدها يظهر كلما قرأت مما هنا.`;
}

// «حسب النموذج» (H12): تسليمات النموذج الواحد من كل الدفعة متتالية، والمعيار ثابت بجانبها، و«التالي» ينتقل بينها.
// المصدر readingList نفسه (المسلَّم غير المقروء، بلا البطاقة)، فلا يختلف العدد بين العرضين.
// الترتيب: النموذج حسب موضعه في الوثيقة (capstone_sort) ثم اسمه، وداخله الأقدم تسليمًا أولًا (أطولها انتظارًا)
export function readingByModel(items, noAdvisor = new Set()) {
  const { groups } = readingList(items, noAdvisor);
  const models = new Map();
  for (const g of groups) for (const x of g.items) {
    const key = x.learning_models?.key || '';
    if (!models.has(key)) models.set(key, { key, title: x.learning_models?.title_ar || key, sort: Number(x.learning_models?.capstone_sort ?? 1e9), model: x.learning_models || null, items: [] });
    models.get(key).items.push(x);
  }
  const list = [...models.values()].sort((a, b) => a.sort - b.sort || String(a.title).localeCompare(String(b.title), 'ar'));
  for (const m of list) m.items.sort((a, b) => String(a.submitted_at || '').localeCompare(String(b.submitted_at || '')));
  return list;
}

// NUM-1: صيغة الأرقام والمبالغ الواحدة في labels.js، وتُعاد من هنا لمستهلكيها القدامى
import { fmtNum } from './labels.js';
export { fmtNum };

// H8: جدول نموذج (type: 'table') للقارئ بأعمدته من تعريف الحقل، لا عبارة «جدول (4 صفوف)».
// الأعمدة الظاهرة cols_view وعناوينها col_labels كما يراها المشارك (Models.jsx)، والصفوف الفارغة كلها تُسقط،
// وعمود المبلغ (columnKind) يُنسَّق بـfmtNum. يعيد null إن لم يكن جدولًا
export function readerTable(field, value, kindOf = () => 'text') {
  if (!field || field.type !== 'table' || !Array.isArray(value)) return null;
  const cols = field.columns || [];
  const view = Array.isArray(field.cols_view) ? field.cols_view : cols.map((_, i) => i);
  const kinds = cols.map((c) => kindOf(c));
  const cell = (r, ci) => { const v = String((Array.isArray(r) ? r[ci] : r?.[cols[ci]]) ?? '').trim(); return kinds[ci] === 'amount' && v ? fmtNum(v) : v; };
  const rows = value.map((r) => view.map((ci) => cell(r, ci))).filter((r) => r.some(Boolean));
  return { head: view.map((ci) => field.col_labels?.[ci] || cols[ci]), rows };
}

// بطاقة المبادرة لا تسقط تحت سقف القراءة (ملاحظة المالك 2026-12-11، البند 1): الطابور يُقطع عند READ_CAP بالأقدم أولًا،
// والبطاقات المنتظرة تُجلب وحدها (advisor.ts gateCards) وتُدمج هنا بلا تكرار، والأقدم تسليمًا أولًا كما يرتب الطابور
/** @param {any[]} pending @param {any[]} gates @returns {any[]} */
export function withGates(pending, gates) {
  const seen = new Set((pending || []).map((x) => x.id));
  const out = [...(pending || []), ...(gates || []).filter((x) => !seen.has(x.id))];
  return out.sort((a, b) => String(a.submitted_at || '').localeCompare(String(b.submitted_at || '')));
}
