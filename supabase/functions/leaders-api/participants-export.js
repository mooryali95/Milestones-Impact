// ════════════════════════════════════════════════════════════════
// تنزيل بيانات المشاركين (تصور 2026-12-01، المراحل 1 إلى 4): المصدر الواحد لمجموعات الأعمدة وصلاحياتها وبناء الصفوف
// ════════════════════════════════════════════════════════════════
// بلا قاعدة ولا واجهة ليُختبر وحده، ويقرؤه الخادم (participants-export.ts) ولوحة الإدارة وبوابتا الجهة والخبير معًا،
// فلا تعرّف شاشة أعمدتها أو صلاحياتها مرة ثانية. قرارات المالك (2026-12-01):
//   1) مشرف الجهة يبقى على ما يراه اليوم: المستوى وحده بصلاحية المستويات وموافقة المشارك، بلا درجات رقمية ولا نتيجة نهائية.
//   2) مسؤول الدفعة هو مستشار الدفعة القائم (cohorts.advisor_expert_id)، يرى المستوى والحالة وحدهما، بلا تواصل ولا نهائية.
//   3) الإدارة للقراءة فقط لا تصلها أعمدة التواصل أبدًا.
// المجموعة غير المسموحة للدور لا تُبنى أعمدتها أصلًا، والمسموحة التي تُحجب لمشارك بعينه (لم يوافق على اطلاع جهته) تُكتب
// خليتها «غير متاح» ولا يُحذف صفه. كل ذلك يُطبَّق على الخادم، والواجهة تعرض ما يرده فقط.
import { CARD_FILTER_AR, CARD_STATE_AR, DIMENSIONS, LEVEL_AR, LEVEL_HIDDEN_AR, markProvisional, participantStatusAr, riyadhDay } from './labels.js';
import { FINAL_DECISION_AR } from './final.js';
import { orgShared } from './org-share.js';
import { approvalOf, coordSeesAllStates, trackKey } from './logic.js';
import { stageOf } from './participant-stage.js';
import { peopleAr } from './count-ar.js';

export const WITHHELD = 'غير متاح';
export const PEXPORT_MAX_IDS = 5000;
export const PEXPORT_FORMATS = ['xlsx', 'csv'];
// الحضور والحالة تقرأ رحلة كل مشارك، والمبادرة تبني جاهزية ما قيد البناء (نحو عشرة استعلامات لكل واحد): سقف للنطاق وعدد القراءات المتوازية
export const PEXPORT_STATUS_MAX = 400;
export const PEXPORT_STATUS_CONCURRENCY = 16;
export const statusOverMessage = () => `الحضور والحالة والمبادرة حدها ${PEXPORT_STATUS_MAX} مشارك في الطلب الواحد، فيُنزَّل النطاق الأكبر على أجزاء`;

// المجموعات بترتيب عرضها. sensitive: لا تُختار افتراضيًا وتنبيه عند اختيارها. optIn: لا تُختار افتراضيًا (قراءة أثقل) بلا تنبيه
export const pickedByDefault = (g) => !g.sensitive && !g.optIn;
export const PEXPORT_GROUPS = Object.freeze([
  { key: 'identity', label: 'الهوية', hint: 'الاسم والمسمى والجهة والدفعة وتاريخ التسجيل' },
  { key: 'contact', label: 'التواصل', hint: 'البريد والجوال', sensitive: true },
  { key: 'levels', label: 'القياس لكل بُعد', hint: 'المسار والمستوى والدرجة ومعتمد أو مبدئي' },
  { key: 'results', label: 'النتائج الكاملة', hint: 'القبلي والبعدي والنمو لكل بُعد' },
  { key: 'final', label: 'النتيجة النهائية', hint: 'الدرجة والقرار ودرجة الوثيقة' },
  { key: 'status', label: 'الحضور والحالة', hint: 'الحالة والمرحلة والإنجاز والحضور وآخر نشاط' },
  // قرار المالك 2026-12-02: المبادرة للإدارة، ولمشرف الجهة بإذن «المبادرات» الفردي (coordSeesAllStates)، ولمستشار الدفعة
  { key: 'initiative', label: 'المبادرة', hint: 'اسم المبادرة وحالة الوثيقة وبطاقة المبادرة وأتمّ ونسبة الإكمال', optIn: true },
]);
export const PEXPORT_GROUP_KEYS = PEXPORT_GROUPS.map((g) => g.key);
export const groupLabel = (k) => PEXPORT_GROUPS.find((g) => g.key === k)?.label || k;

const FINAL_STATUS_AR = { draft: 'مسودة', pending: 'بانتظار الاعتماد', approved: 'معتمد', returned: 'أُعيد' };

/**
 * ما يحق لكل دور. who: { kind: 'admin' | 'coordinator' | 'advisor', role?, perms? }
 * @returns {{ groups: string[], levelOnly: boolean, consent: boolean, activity: boolean }}
 *   levelOnly: المستوى وحده من مجموعة القياس (بلا درجة ولا حالة اعتماد)، consent: المستوى يُحجب لمن لم يوافق على اطلاع جهته
 */
export function exportPolicy(who) {
  if (who?.kind === 'admin') {
    const writer = who.role === 'admin' || who.role === 'super_admin';
    const groups = writer ? [...PEXPORT_GROUP_KEYS] : PEXPORT_GROUP_KEYS.filter((k) => k !== 'contact');
    return { groups, levelOnly: false, consent: false, activity: true };
  }
  if (who?.kind === 'coordinator') {
    const p = who.perms || {};
    const groups = ['identity', ...(p.contact ? ['contact'] : []), ...(p.scores ? ['levels'] : []), 'status', ...(coordSeesAllStates(p) ? ['initiative'] : [])];
    return { groups, levelOnly: true, consent: true, activity: !!p.activity };
  }
  if (who?.kind === 'advisor') return { groups: ['identity', 'levels', 'status', ...(who.initiatives ? ['initiative'] : [])], levelOnly: true, consent: false, activity: true };
  return { groups: [], levelOnly: true, consent: true, activity: false };
}

/** إذن «المبادرات» لمستشار الدفعة من رؤية دفعته النافذة (visibility.js adv_initiatives، مغلق افتراضيًا): المصدر الواحد للخادم والواجهة */
export const advisorSeesInitiatives = (vis) => vis?.adv_initiatives === true;

/** المجموعات المطلوبة بعد حصرها في المسموح وبترتيب التعريف. بلا طلب صالح: المسموح عدا الحساس */
export function pickGroups(asked, allowed) {
  const ok = PEXPORT_GROUP_KEYS.filter((k) => allowed.includes(k));
  const want = Array.isArray(asked) ? ok.filter((k) => asked.includes(k)) : [];
  if (want.length) return want;
  const base = ok.filter((k) => pickedByDefault(PEXPORT_GROUPS.find((g) => g.key === k) || {}));
  return base.length ? base : ok;
}

// أسماء قصيرة لرسالة الرفض، ولماذا تُحجب المجموعة عن الدور (سطر خافت في الواجهتين)
const SHORT = { initiative: 'المبادرة', identity: 'الهوية', contact: 'التواصل', levels: 'المستويات', results: 'النتائج الكاملة', final: 'النتيجة النهائية', status: 'الحضور والحالة' };

/** طلب صريح كل مجموعاته المعروفة خارج المسموح: رسالة رفض، وإلا null */
export function deniedAll(asked, allowed) {
  const known = Array.isArray(asked) ? PEXPORT_GROUP_KEYS.filter((k) => asked.includes(k)) : [];
  if (!known.length || known.some((k) => allowed.includes(k))) return null;
  return `صلاحيتك لا تشمل ${known.map((k) => SHORT[k]).join(' ولا ')}`;
}

/** المجموعات التي لا يصلها الدور ولماذا، للعرض: [{ key, label, why }] */
export function withheldGroups(who) {
  const allowed = exportPolicy(who).groups;
  const why = {
    admin: { contact: 'لمن له صلاحية التعديل' },
    coordinator: { contact: 'بصلاحية التواصل', levels: 'بصلاحية المستويات', initiative: 'بصلاحية المبادرات', results: 'للإدارة وحدها', final: 'للإدارة وحدها' },
    advisor: { contact: 'للإدارة ومشرف الجهة', initiative: 'بصلاحية المبادرات', results: 'للإدارة وحدها', final: 'للإدارة وحدها' },
  }[who?.kind] || {};
  return PEXPORT_GROUP_KEYS.filter((k) => !allowed.includes(k)).map((k) => ({ key: k, label: SHORT[k], why: why[k] || 'خارج صلاحيتك' }));
}

/** سطر واحد بما لا يصله الدور: «التواصل لمن له صلاحية التعديل، والنتائج الكاملة للإدارة وحدها» */
export const withheldLine = (who) => withheldGroups(who).map((g) => `${g.label} ${g.why}`).join('، و') || '';

/** الحضور من بنود الورش في الرحلة (workshopStatus مصدرها الواحد): مجموع count وtotal */
export function attendanceOf(journey) {
  let count = 0, total = 0;
  for (const st of journey || []) for (const it of st?.items || []) {
    const a = it?.activity;
    if (a?.type !== 'workshop') continue;
    count += Number(a.count) || 0; total += Number(a.total) || 0;
  }
  return { count, total };
}

/** الأعمدة لمجموعات مختارة: [{ key, label, group, width }] */
export function exportColumns(groups, { levelOnly = false, activity = true } = {}) {
  const has = (k) => groups.includes(k);
  const cols = [];
  const add = (group, key, label, width = 16) => cols.push({ key, label, group, width });
  if (has('identity')) { add('identity', 'name', 'الاسم', 26); add('identity', 'title', 'المسمى', 22); add('identity', 'org', 'الجهة', 24); add('identity', 'cohort', 'الدفعة', 22); add('identity', 'joined', 'تاريخ التسجيل', 14); }
  if (has('contact')) { add('contact', 'email', 'البريد', 30); add('contact', 'phone', 'الجوال', 16); }
  // المسار مشتق من المستويات (trackKey) فهو ببوابتها نفسها، باسم ملف التعريف الذي تراه الجهة (displayTitles)
  if (has('levels')) add('levels', 'track', 'المسار', 28);
  if (has('levels')) for (const d of DIMENSIONS) {
    add('levels', `${d.key}_level`, `${d.title}: المستوى`, 18);
    // الدرجة مع النتائج الكاملة هي قبلي المقارنة نفسه، ووحدها آخر قياس قبلي (تُسمى كذلك لئلا يلتبس)
    if (!levelOnly) { add('levels', `${d.key}_score`, has('results') ? `${d.title}: الدرجة` : `${d.title}: الدرجة (آخر قياس قبلي)`, 14); add('levels', `${d.key}_approved`, `${d.title}: الاعتماد`, 12); }
  }
  if (has('results')) for (const d of DIMENSIONS) {
    add('results', `${d.key}_pre`, `${d.title}: القبلي`, 12); add('results', `${d.key}_post`, `${d.title}: البعدي`, 12); add('results', `${d.key}_growth`, `${d.title}: النمو`, 12);
  }
  if (has('final')) { add('final', 'final_score', 'الدرجة النهائية', 12); add('final', 'final_decision', 'القرار', 16); add('final', 'final_status', 'حالة التقييم', 16); add('final', 'doc_score', 'درجة الوثيقة', 12); }
  if (has('status')) {
    add('status', 'status', 'حالة الحساب', 18); add('status', 'stage', 'المرحلة الحالية', 28); add('status', 'progress', 'الإنجاز %', 10); add('status', 'pass', 'شروط الشهادة', 14); add('status', 'attendance', 'الحضور (أيام)', 14);
    if (activity) add('status', 'seen', 'آخر نشاط', 16);
  }
  // «أتمّ» المعتمدة المكتملة بكل بنودها و«نسبة الإكمال» الاكتمال لا الجاهزية (initiativeStatusFor، قرار المالك 2026-12-09)
  if (has('initiative')) { add('initiative', 'initiative', 'اسم المبادرة', 30); add('initiative', 'doc_stage', 'حالة الوثيقة', 16); add('initiative', 'card_state', CARD_FILTER_AR.column, 16); add('initiative', 'doc_done', 'أتمّ', 8); add('initiative', 'completion', 'نسبة الإكمال', 12); }
  return cols;
}

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
const day = (iso) => (iso ? String(iso).slice(0, 10) : null);

/**
 * صف لكل مشارك بقيم الأعمدة. data: { people, cohortOf?, placements, baseline, compare, finals, capstones, journeys, attendance, active }
 * provisional: معرّفات من مستواه مبدئي (لمجموعة الحالة بلا مجموعة القياس)، وlevelHidden: من لا يرى القارئ مستواه قبل حفظ قراءته (Set)
 * كل خريطة بمعرّف المشارك. people مرتبون كما يُراد ظهورهم.
 */
export function exportRows(data, columns, policy) {
  const by = (xs, k = 'participant_id') => { const m = new Map(); for (const x of xs || []) { if (!m.has(x[k])) m.set(x[k], []); m.get(x[k]).push(x); } return m; };
  const place = by(data.placements);
  return (data.people || []).map((p) => {
    const hidden = policy.consent && !orgShared(p);
    const lv = Object.fromEntries((place.get(p.id) || []).map((x) => [x.dimension, x]));
    // المبدئي لا يخرج في ملف بلا كلمة «مبدئي»: في المسار والحالة، وفي المستوى حيث لا عمود اعتماد بجانبه
    const provisional = !!data.provisional?.has(p.id) || approvalOf(place.get(p.id)).provisional;
    const unread = !!data.levelHidden?.has(p.id);
    const base = data.baseline?.[p.id] || {};
    const cmp = Object.fromEntries((data.compare?.[p.id]?.dimensions || []).map((d) => [d.dimension, d]));
    const fin = data.finals?.[p.id] || null;
    const j = data.journeys?.[p.id] || null;
    const att = data.attendance?.[p.id];
    const v = {
      name: p.full_name, title: p.job_title, org: p.organization_name, cohort: data.cohortOf?.[p.id] || null,
      email: p.email, phone: p.phone, joined: day(p.created_at),
      track: hidden ? WITHHELD : unread ? LEVEL_HIDDEN_AR : markProvisional(trackTitleOf(lv, data.trackTitles), provisional),
      final_score: num(fin?.score), final_decision: fin?.decision ? FINAL_DECISION_AR[fin.decision] || fin.decision : null,
      final_status: fin?.status ? FINAL_STATUS_AR[fin.status] || fin.status : null, doc_score: num(data.capstones?.[p.id]?.score),
      status: participantStatusAr({ status: p.status, level_provisional: provisional }) || p.status || null,
      stage: stageOf({ status: p.status, stage: j?.stage, level_provisional: provisional }) || null, progress: j?.progress ?? null,
      // شروط الشهادة فيها حكم مشتق من درجة الوثيقة: ببوابة المستويات (مجموعتها في السياسة وموافقة المشارك، D18)
      pass: policy.groups && !policy.groups.includes('levels') ? null : hidden ? WITHHELD : j?.pass ?? null,
      initiative: data.initiatives?.[p.id]?.initiative ?? null, doc_stage: data.initiatives?.[p.id]?.doc_stage ?? null,
      // حالة البطاقة لكل من له بطاقة (تصور البطاقة والوثيقة، المرحلة 3)، منفصلة عن «حالة الوثيقة»
      card_state: CARD_STATE_AR[data.initiatives?.[p.id]?.card_state] ?? null,
      doc_done: data.initiatives?.[p.id]?.doc_done == null ? null : data.initiatives[p.id].doc_done ? 'نعم' : 'لا', completion: data.initiatives?.[p.id]?.completion ?? null,
      attendance: att && Number(att.total) > 0 ? `حضر ${att.count} من ${att.total}` : null, seen: day(data.active?.[p.id] ?? p.last_login_at),
    };
    for (const d of DIMENSIONS) {
      const x = lv[d.key];
      v[`${d.key}_level`] = hidden ? WITHHELD : unread ? LEVEL_HIDDEN_AR : x?.level ? markProvisional(LEVEL_AR[x.level] || x.level, policy.levelOnly && provisional && !x.approved_at) : null;
      // قيمة قبلية واحدة في الملف: قبلي المقارنة حين يوجد (المقترن بالبعدي)، وإلا آخر قبلي
      v[`${d.key}_score`] = hidden ? WITHHELD : unread ? LEVEL_HIDDEN_AR : num(cmp[d.key]?.composite_pre ?? base[d.key]);
      v[`${d.key}_approved`] = hidden ? WITHHELD : x ? (x.approved_at ? 'معتمد' : 'مبدئي') : null;
      const c = cmp[d.key];
      v[`${d.key}_pre`] = num(c?.composite_pre ?? base[d.key]);
      v[`${d.key}_post`] = num(c?.composite_post);
      v[`${d.key}_growth`] = num(c?.change);
    }
    return columns.map((c) => cellSafe(v[c.key] === undefined ? null : v[c.key]));
  });
}

/** عنوان المسار من مستويات المشارك: لا مسار بلا مستويات كاملة (trackKey) @param {any} lv @param {any} titles */
function trackTitleOf(lv, titles) {
  const key = trackKey(Object.fromEntries(Object.entries(lv || {}).map(([k, x]) => [k, x?.level])));
  return key ? titles?.[key] || null : null;
}

/** «المعروضون على الشاشة»: معرّفات uuid وحدها بسقف، تضيّق النطاق المحصور ولا توسّعه، أو null @param {any} b */
export const PEXPORT_ONLY_MAX = 5000;
export function onlyIdsOf(b) {
  if (!Array.isArray(b?.only_ids)) return null;
  return new Set(b.only_ids.map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, PEXPORT_ONLY_MAX));
}

/** خلية نصية تبدأ بـ= + - @ أو مسافة جدولة أو رجوع سطر تُسبق بفاصلة عليا لئلا تُنفَّذ صيغةً في Excel (الأرقام كما هي) */
export const cellSafe = (v) => (typeof v === 'string' && /^[=+\-@\t\r\n]/.test(v) ? `'${v}` : v);

/** هل يُحتاج كل مصدر للمجموعات المختارة (لا يُقرأ ما لن يُكتب) */
export function needs(groups) {
  const has = (k) => groups.includes(k);
  return { levels: has('levels'), baseline: has('levels') || has('results'), compare: has('results'), final: has('final'), status: has('status'), initiative: has('initiative') };
}

/** النطاق المطلوب: organization | cohort | ids (المفلتر أو المحدد) | all. يعيد { scope, id?, ids? } أو { error } */
export function readScope(b) {
  const s = String(b?.scope || '');
  const uuid = (x) => /^[0-9a-f-]{36}$/i.test(String(x || ''));
  if (s === 'organization') return uuid(b.organization_id) ? { scope: s, id: String(b.organization_id) } : { scope: s, error: 'حدد الجهة' };
  if (s === 'cohort') return uuid(b.cohort_id) ? { scope: s, id: String(b.cohort_id) } : { scope: s, error: 'حدد الدفعة' };
  if (s === 'selected' || s === 'filtered') {
    const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String).filter(uuid))];
    if (!ids.length) return { scope: s, error: 'لا مشاركين في هذا الاختيار' };
    if (ids.length > PEXPORT_MAX_IDS) return { scope: s, error: `الحد ${PEXPORT_MAX_IDS} مشارك في التنزيل الواحد` };
    return { scope: s, ids };
  }
  if (s === 'all' || !s) return { scope: 'all' };
  return { scope: s, error: 'نطاق غير معروف' };
}

// ── التنزيل على أجزاء (تصور صفحة مشرف الجهة، المرحلة 1، قرار المالك 2026-12-12) ──
// الحالة والمبادرة تقرأ رحلة كل مشارك فحدها PEXPORT_STATUS_MAX للطلب الواحد. النطاق الأكبر يُطلب أجزاءً بالنطاق نفسه (الجهة أو الدفعة)
// ومعه chunk_ids من معرّفات المعاينة: الجزء يضيّق ما حصره الخادم بالصلاحية ولا يوسّعه، فتبقى منح المبادرة وهدف التدقيق كما في الطلب
// الواحد، ويُسجَّل كل جزء برقمه، ثم يُجمع ملفًا واحدًا
export const PEXPORT_CHUNK = PEXPORT_STATUS_MAX;
/** @param {any[]} ids @param {number} [size] */
export const exportChunks = (ids, size = PEXPORT_CHUNK) => {
  const out = [];
  for (let i = 0; i < (ids || []).length; i += size) out.push(ids.slice(i, i + size));
  return out;
};
/** معرّفات الجزء من الجسم: نص uuid وحده، بحد الجزء، أو null بلا تضييق @param {any} b */
export function chunkIdsOf(b) {
  if (!Array.isArray(b?.chunk_ids)) return null;
  return new Set(b.chunk_ids.map(String).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, PEXPORT_CHUNK));
}
/** أجزاء ← نتيجة واحدة: الأعمدة والمجموعات وما حُجب من الجزء الأول، والصفوف بترتيبها. فشل أي جزء: فشل التنزيل كله
 * @param {any[]} parts */
export function mergeExportParts(parts) {
  const bad = parts.find((r) => !r?.success);
  if (bad) return bad || { success: false };
  const [first] = parts;
  return { ...first, rows: parts.flatMap((r) => r.rows || []) };
}
/** يطلب التنزيل كاملًا: طلب واحد حين يتسع، وأجزاء متتالية حين تقول المعاينة إنه فوق الحد. بلا معاينة بعد (لم تصل أو فشلت)
 * يطلبها أولًا، فلا يُرسل طلب واحد يرفضه الخادم لحجمه
 * @param {(b: any) => Promise<any>} call @param {any} body @param {{ ids?: string[]|null, over?: boolean } | null} preview @param {(i: number, n: number) => void} [onPart] */
export async function fetchExport(call, body, preview, onPart = () => {}) {
  let pre = preview;
  if (!pre) {
    const { format: _f, scope_name: _n, ...ask } = body;
    pre = await call({ ...ask, preview: true });
    if (!pre?.success) return pre || { success: false };
  }
  const ids = pre?.over && Array.isArray(pre.ids) ? pre.ids : null;
  if (!ids) return call(body);
  const chunks = exportChunks(ids);
  const parts = [];
  for (let i = 0; i < chunks.length; i++) {
    onPart(i + 1, chunks.length);
    const r = await call({ ...body, chunk_ids: chunks[i], part: `${i + 1}/${chunks.length}` });
    parts.push(r);
    if (!r?.success) break;
  }
  return mergeExportParts(parts);
}

export const exportFormatOf = (f) => (PEXPORT_FORMATS.includes(String(f)) ? String(f) : 'xlsx');

/** CSV بترميز UTF-8 مع BOM ليفتحه Excel بالعربية */
export function toCsv(head, rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}

/** اسم الملف الواحد للتنزيل: <file>_<النطاق>_<YYYY-MM-DD>. Chromium يُسقط اسم a[download] كله إلى «download» إن حمل
 *  حرفًا عربيًا (تحقق e2e 2026-12-01، وهي علة اسم xlsx.js الإنجليزي نفسها)، فيبقى من النطاق ما كان لاتينيًا وأرقامًا، والاسم
 *  العربي للنطاق في ترويسة Excel وسطر التدقيق */
export function exportFileName(file, scopeName, d = new Date()) {
  const clean = (x) => String(x || '').replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  // التاريخ بتوقيت الرياض كتاريخ الإصدار داخل الملف، لا UTC (تصدير بين 00:00 و03:00 كان يحمل اليوم السابق)
  return [clean(file) || 'Participants', clean(scopeName), riyadhDay(d)].filter(Boolean).join('_');
}

/** CSV بلا تنسيق ولا اتجاه: سطر التلميح تحت اختيار الصيغة في الواجهتين */
export const CSV_HINT = 'CSV بلا تنسيق ولا اتجاه، Excel أنسب للقراءة';

/** تنزيل في المتصفح: Excel بالهوية نفسها أو CSV. exportWorkbook تُمرَّر لئلا يُحمَّل هذا الملف مكتبة الجداول. scope اسم النطاق للعنوان الفرعي والاسم */
export async function downloadExport(r, { title, file, scope = '', format = 'xlsx', exportWorkbook, kind = 'PEX', now = new Date() }) {
  const head = (r.columns || []).map((c) => c.label);
  const name = exportFileName(file, scope, now);
  if (format === 'csv') {
    const url = URL.createObjectURL(new Blob([toCsv(head, r.rows || [])], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${name}.csv`;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    return name;
  }
  const subtitle = [peopleAr((r.rows || []).length), scope ? `النطاق: ${scope}` : null].filter(Boolean).join('   ·   ');
  await exportWorkbook({ kind, title, sheet: 'المشاركون', file, name, subtitle },
    (r.columns || []).map((c) => ({ label: c.label, width: c.width || 16 })), (r.rows || []).map((row) => row.map((v) => (v == null ? '' : v))));
  return name;
}
