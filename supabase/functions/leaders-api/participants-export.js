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
import { DIMENSIONS, LEVEL_AR, PARTICIPANT_STATUS } from './labels.js';
import { FINAL_DECISION_AR } from './final.js';

export const WITHHELD = 'غير متاح';
export const PEXPORT_MAX_IDS = 5000;
export const PEXPORT_FORMATS = ['xlsx', 'csv'];

// المجموعات بترتيب عرضها. sensitive: لا تُختار افتراضيًا وتنبيه عند اختيارها
export const PEXPORT_GROUPS = Object.freeze([
  { key: 'identity', label: 'الهوية', hint: 'الاسم والمسمى والجهة والدفعة' },
  { key: 'contact', label: 'التواصل', hint: 'البريد والجوال', sensitive: true },
  { key: 'levels', label: 'القياس لكل بُعد', hint: 'المستوى والدرجة ومعتمد أو مبدئي' },
  { key: 'results', label: 'النتائج الكاملة', hint: 'القبلي والبعدي والنمو لكل بُعد' },
  { key: 'final', label: 'النتيجة النهائية', hint: 'الدرجة والقرار ودرجة الوثيقة' },
  { key: 'status', label: 'الحضور والحالة', hint: 'الحالة والمرحلة والإنجاز والحضور وآخر نشاط' },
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
    const groups = who.role === 'viewer' ? PEXPORT_GROUP_KEYS.filter((k) => k !== 'contact') : [...PEXPORT_GROUP_KEYS];
    return { groups, levelOnly: false, consent: false, activity: true };
  }
  if (who?.kind === 'coordinator') {
    const p = who.perms || {};
    const groups = ['identity', ...(p.contact ? ['contact'] : []), ...(p.scores ? ['levels'] : []), 'status'];
    return { groups, levelOnly: true, consent: true, activity: !!p.activity };
  }
  if (who?.kind === 'advisor') return { groups: ['identity', 'levels', 'status'], levelOnly: true, consent: false, activity: true };
  return { groups: [], levelOnly: true, consent: true, activity: false };
}

/** المجموعات المطلوبة بعد حصرها في المسموح وبترتيب التعريف. بلا طلب صالح: المسموح عدا الحساس */
export function pickGroups(asked, allowed) {
  const ok = PEXPORT_GROUP_KEYS.filter((k) => allowed.includes(k));
  const want = Array.isArray(asked) ? ok.filter((k) => asked.includes(k)) : [];
  if (want.length) return want;
  const base = ok.filter((k) => !PEXPORT_GROUPS.find((g) => g.key === k)?.sensitive);
  return base.length ? base : ok;
}

/** الأعمدة لمجموعات مختارة: [{ key, label, group, width }] */
export function exportColumns(groups, { levelOnly = false, activity = true } = {}) {
  const has = (k) => groups.includes(k);
  const cols = [];
  const add = (group, key, label, width = 16) => cols.push({ key, label, group, width });
  if (has('identity')) { add('identity', 'name', 'الاسم', 26); add('identity', 'title', 'المسمى', 22); add('identity', 'org', 'الجهة', 24); add('identity', 'cohort', 'الدفعة', 22); }
  if (has('contact')) { add('contact', 'email', 'البريد', 30); add('contact', 'phone', 'الجوال', 16); }
  if (has('levels')) for (const d of DIMENSIONS) {
    add('levels', `${d.key}_level`, `${d.title}: المستوى`, 18);
    if (!levelOnly) { add('levels', `${d.key}_score`, `${d.title}: الدرجة`, 12); add('levels', `${d.key}_approved`, `${d.title}: الاعتماد`, 12); }
  }
  if (has('results')) for (const d of DIMENSIONS) {
    add('results', `${d.key}_pre`, `${d.title}: القبلي`, 12); add('results', `${d.key}_post`, `${d.title}: البعدي`, 12); add('results', `${d.key}_growth`, `${d.title}: النمو`, 12);
  }
  if (has('final')) { add('final', 'final_score', 'الدرجة النهائية', 12); add('final', 'final_decision', 'القرار', 16); add('final', 'final_status', 'حالة التقييم', 16); add('final', 'doc_score', 'درجة الوثيقة', 12); }
  if (has('status')) {
    add('status', 'status', 'حالة الحساب', 18); add('status', 'stage', 'المرحلة الحالية', 28); add('status', 'progress', 'الإنجاز %', 10); add('status', 'attendance', 'مرات الحضور', 12);
    if (activity) add('status', 'seen', 'آخر نشاط', 16);
  }
  return cols;
}

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 10) / 10);
const day = (iso) => (iso ? String(iso).slice(0, 10) : null);

/**
 * صف لكل مشارك بقيم الأعمدة. data: { people, cohortOf?, placements, baseline, compare, finals, capstones, journeys, attendance, active }
 * كل خريطة بمعرّف المشارك. people مرتبون كما يُراد ظهورهم.
 */
export function exportRows(data, columns, policy) {
  const by = (xs, k = 'participant_id') => { const m = new Map(); for (const x of xs || []) { if (!m.has(x[k])) m.set(x[k], []); m.get(x[k]).push(x); } return m; };
  const place = by(data.placements);
  return (data.people || []).map((p) => {
    const hidden = policy.consent && !p.org_share_consented_at;
    const lv = Object.fromEntries((place.get(p.id) || []).map((x) => [x.dimension, x]));
    const base = data.baseline?.[p.id] || {};
    const cmp = Object.fromEntries((data.compare?.[p.id]?.dimensions || []).map((d) => [d.dimension, d]));
    const fin = data.finals?.[p.id] || null;
    const j = data.journeys?.[p.id] || null;
    const att = data.attendance?.[p.id];
    const v = {
      name: p.full_name, title: p.job_title, org: p.organization_name, cohort: data.cohortOf?.[p.id] || null,
      email: p.email, phone: p.phone,
      final_score: num(fin?.score), final_decision: fin?.decision ? FINAL_DECISION_AR[fin.decision] || fin.decision : null,
      final_status: fin?.status ? FINAL_STATUS_AR[fin.status] || fin.status : null, doc_score: num(data.capstones?.[p.id]?.score),
      status: PARTICIPANT_STATUS[p.status] || p.status || null, stage: j?.stage || null, progress: j?.progress ?? null,
      attendance: att == null ? null : att, seen: day(data.active?.[p.id] ?? p.last_login_at),
    };
    for (const d of DIMENSIONS) {
      const x = lv[d.key];
      v[`${d.key}_level`] = hidden ? WITHHELD : x?.level ? LEVEL_AR[x.level] || x.level : null;
      v[`${d.key}_score`] = hidden ? WITHHELD : num(base[d.key]);
      v[`${d.key}_approved`] = hidden ? WITHHELD : x ? (x.approved_at ? 'معتمد' : 'مبدئي') : null;
      const c = cmp[d.key];
      v[`${d.key}_pre`] = num(c?.composite_pre ?? base[d.key]);
      v[`${d.key}_post`] = num(c?.composite_post);
      v[`${d.key}_growth`] = num(c?.change);
    }
    return columns.map((c) => cellSafe(v[c.key] === undefined ? null : v[c.key]));
  });
}

/** خلية نصية تبدأ بـ= + - @ أو مسافة جدولة أو رجوع سطر تُسبق بفاصلة عليا لئلا تُنفَّذ صيغةً في Excel (الأرقام كما هي) */
export const cellSafe = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

/** هل يُحتاج كل مصدر للمجموعات المختارة (لا يُقرأ ما لن يُكتب) */
export function needs(groups) {
  const has = (k) => groups.includes(k);
  return { levels: has('levels'), baseline: has('levels') || has('results'), compare: has('results'), final: has('final'), status: has('status') };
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

export const exportFormatOf = (f) => (PEXPORT_FORMATS.includes(String(f)) ? String(f) : 'xlsx');

/** CSV بترميز UTF-8 مع BOM ليفتحه Excel بالعربية */
export function toCsv(head, rows) {
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [head, ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}

/** تنزيل في المتصفح: Excel بالهوية نفسها أو CSV. exportWorkbook تُمرَّر لئلا يُحمَّل هذا الملف مكتبة الجداول */
export async function downloadExport(r, { title, file, format = 'xlsx', exportWorkbook, kind = 'PEX' }) {
  const head = (r.columns || []).map((c) => c.label);
  if (format === 'csv') {
    const url = URL.createObjectURL(new Blob([toCsv(head, r.rows || [])], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${file}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await exportWorkbook({ kind, title, sheet: 'المشاركون', file, subtitle: `${(r.rows || []).length} مشارك` },
    (r.columns || []).map((c) => ({ label: c.label, width: c.width || 16 })), (r.rows || []).map((row) => row.map((v) => (v == null ? '' : v))));
}
