// ════════════════════════════════════════════════════════════════
// نسخ وثيقة المبادرة (تصور تعديل الوثيقة بعد التقديم، المرحلة 2، قرار المالك 2026-11-30): منطق خالص بلا قاعدة
// ════════════════════════════════════════════════════════════════
// النسخة تحفظ ما في الإجابات أصلًا وحده: الخلاصة، وكل فصل بمفتاحه وعنوانه، وكل حقل بمفتاحه وعنوانه وقيمته.
// لا اسم ولا جهة ولا مستوى ولا درجة. ومعها التاريخ وصاحب الفعل في أعمدة الجدول (capstone_versions).
// الفرق يُحسب عند العرض ولا يُخزَّن، ولا يراه إلا المستشار المسند والإدارة، ولا رقم نسخة يصل المشارك.
import { fingerprint } from './doc-quality.js';
import { SUMMARY_CHAPTER } from './capstone-change-request.js';

// baseline: خط الأساس (الوثيقة الحية، المرحلة الأولى، الترحيل 20261204100100). لا يُقارن به المراجع آليًا ولا يُربط به قرار المراجعة
export const VERSION_KINDS = ['submit', 'approve', 'update', 'baseline'];

const clip = (s, n) => (s == null ? null : String(s).slice(0, n));

/** لقطة النسخة من وثيقة مبنية (docOf أو لقطة الاعتماد) أو من فصول البناء الحي (sectionsFromBuild) */
export function versionSnapshot(doc) {
  return {
    summary: doc?.summary || '',
    sections: (doc?.sections || []).map((s) => ({
      key: s.key, title: s.title || null,
      fields: (s.fields || []).map((f) => ({ key: f.key, label: f.label || null, value: f.value ?? null })),
    })),
  };
}

/** فصول البناء الحي (build في capstone.ts) بشكل الوثيقة: الإجابات كما هي بلا تحويل عرض */
export function sectionsFromBuild(d, summary = '') {
  return {
    summary: summary || '',
    sections: (d?.sections || []).map((s) => ({
      key: s.model.key, title: s.model.title_ar || null,
      fields: (s.fields || []).map((f) => ({ key: f.key, label: f.label || null, value: s.answers?.[f.key] ?? null })),
    })),
  };
}

/** بصمة النسخة: البصمة المجمدة للمعتمدة إن وُجدت، وإلا بصمة محتواها بالصيغة نفسها (doc-quality.js fingerprint) */
/** @param {any} snap @param {string | null} [issued] */
export const versionFingerprint = (snap, issued = null) => issued || fingerprint({ meta: {}, sections: snap?.sections || [] });

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);

/** الفرق فصلًا بفصل بين نسختين: الفصول المتغيرة وحدها، وفي كل منها الحقول المتغيرة بقيمتيها.
 * state: changed أو added أو removed. الخلاصة فصل باسم summary إن تغيّرت */
export function chapterDiff(prev, next) {
  const out = [];
  if (!same(prev?.summary || '', next?.summary || '')) out.push({ key: SUMMARY_CHAPTER.key, title: SUMMARY_CHAPTER.title, state: 'changed', fields: [{ key: 'summary', label: SUMMARY_CHAPTER.title, before: prev?.summary || '', after: next?.summary || '' }] });
  const before = new Map((prev?.sections || []).map((s) => [s.key, s]));
  const after = new Map((next?.sections || []).map((s) => [s.key, s]));
  for (const s of next?.sections || []) {
    const p = before.get(s.key);
    const pf = new Map((p?.fields || []).map((f) => [f.key, f]));
    const fields = (s.fields || [])
      .filter((f) => !same(pf.get(f.key)?.value, f.value) && !(empty(pf.get(f.key)?.value) && empty(f.value)))
      .map((f) => ({ key: f.key, label: f.label, before: pf.get(f.key)?.value ?? null, after: f.value ?? null }));
    if (!p && fields.length) out.push({ key: s.key, title: s.title, state: 'added', fields });
    else if (fields.length) out.push({ key: s.key, title: s.title, state: 'changed', fields });
  }
  for (const p of prev?.sections || []) {
    if (after.has(p.key)) continue;
    const fields = (p.fields || []).filter((f) => !empty(f.value)).map((f) => ({ key: f.key, label: f.label, before: f.value, after: null }));
    if (fields.length) out.push({ key: p.key, title: p.title, state: 'removed', fields });
  }
  return out;
}

/** ما يراه المراجع حين تعود الوثيقة: آخر نسخة إرسال مقابل النسخة التي قبلها. rows بترتيب version تنازليًا.
 * null إن لم تكن آخر نسخة إرسالًا أو لم تسبقها نسخة (أول تقديم) */
export function changesView(rows) {
  const [cur, prev] = rows || [];
  if (!cur || cur.kind !== 'submit' || !prev) return null;
  const at = (r) => ({ version: r.version, kind: r.kind, at: r.created_at || null });
  return { from: at(prev), to: at(cur), chapters: chapterDiff(prev.snapshot, cur.snapshot) };
}

/** نص القيمة للعرض: جدول صفوفه مفصولة بسطر، وقائمة بفاصلة */
export function valueText(v) {
  if (v == null || v === '') return '';
  if (Array.isArray(v)) return v.map((r) => (Array.isArray(r) ? r.filter((x) => x != null && x !== '').join('، ') : typeof r === 'object' ? Object.values(r || {}).filter(Boolean).join('، ') : String(r))).filter(Boolean).join('\n');
  if (typeof v === 'object') return Object.values(v).filter(Boolean).join('، ');
  return clip(v, 4000);
}

export const CHANGE_STATE_AR = { changed: 'عُدّل', added: 'أُضيف', removed: 'حُذف' };

/**
 * وثيقة نسخة محفوظة للعرض والطباعة (الوثيقة الحية، المرحلة الرابعة): الفصول والخلاصة من لقطة النسخة كما هي، وشكل كل حقل
 * (نوعه وأعمدة جدوله) من الوثيقة الحية بمفتاحه، وما غاب عنها يُعرض نصًا أو جدولًا بحسب قيمته. الغلاف والهوية من الحية،
 * والحالة «نسخة محفوظة» باسم محطتها وتاريخها وبصمتها (meta.saved)، فلا تُقرأ على أنها المعتمدة ولا الحالية. بلا فحوص ولا سجل
 * قرارات ولا متابعة ولا جاهزية: ذلك كله حي لا يخص النسخة. review: تقييم بشري على النسخة نفسها للفريق، أو null.
 * @param {any} live الوثيقة الحية (docOf) @param {{ id: string, version: number, kind: string, created_at?: string|null, fingerprint?: string|null, snapshot: any }} v
 * @param {{ label: string, review?: any }} o
 */
export function versionDoc(live, v, { label, review = null }) {
  const lm = live?.meta || {};
  const liveSecs = new Map((live?.sections || []).map((s) => [s.key, s]));
  const sections = (v?.snapshot?.sections || []).map((s) => {
    const L = liveSecs.get(s.key);
    const lf = new Map((L?.fields || []).map((f) => [f.key, f]));
    return {
      key: s.key, title: s.title || L?.title || s.key, icon: L?.icon || '◆', dimension: L?.dimension || null,
      fields: (s.fields || []).map((f) => {
        const m = lf.get(f.key);
        const table = m ? m.type === 'table' : Array.isArray(f.value) && f.value.some((r) => Array.isArray(r));
        return {
          key: f.key, label: f.label || m?.label || f.key, type: m?.type || (table ? 'table' : 'textarea'),
          columns: m?.columns || null, ...(m?.labels ? { labels: m.labels } : {}), value: f.value ?? null,
        };
      }),
    };
  });
  return {
    meta: {
      ...lm, status: 'saved', status_title: label, version: v.version, readiness: null, generated_at: new Date().toISOString(),
      saved: { id: v.id, kind: v.kind, label, at: v.created_at || null, fingerprint: v.fingerprint || null, version: v.version },
    },
    summary: v?.snapshot?.summary || '',
    sections,
    cost: null, checks: [], decisions: [], sponsor: null,
    review: review && review.scores ? { score: review.score ?? null, scores: review.scores, notes: review.notes || {}, note: review.note || null, priority: live?.review?.priority || null } : null,
    rubric: live?.rubric || [],
  };
}

/** التقييم المطبوع مع نسخة الوثيقة (T-04): تقييم القرار الرسمي وحده بدرجاته. لا نتيجة لجنة ولا تجاوزها، وبلا قرار لا تقييم @param {any[]} rows */
export const printedReview = (rows) => (rows || []).find((x) => x && x.kind !== 'panel' && x.author_role !== 'panel' && x.scores && Object.keys(x.scores).length) || null;
