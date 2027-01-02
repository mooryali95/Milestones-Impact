// ════════════════════════════════════════════════════════════════
// البحث الشامل (Ctrl+K): مطابقة وترتيب بلا واجهة
// ════════════════════════════════════════════════════════════════
// يطابق النص العربي بعد توحيد الهمزات والتاء المربوطة والألف المقصورة
// وحذف التشكيل، فـ«اسامه» تجد «أسامة». الأولوية: تطابق تام ثم بداية ثم احتواء.

// التوحيد من search-text.js: المصدر نفسه لبحث قائمة المشاركين وبحث الخادم
import { foldText, foldWords, hasWords, phoneMatches, phoneNeedle } from '../../supabase/functions/leaders-api/search-text.js';

export const norm = foldText;

// درجة تطابق نص واحد: 3 تام · 2 بداية كلمة · 1 احتواء · 0 لا شيء
export function scoreText(q, text) {
  const t = norm(text);
  if (!q || !t) return 0;
  if (t === q) return 3;
  if (t.startsWith(q) || t.includes(` ${q}`)) return 2;
  return t.includes(q) ? 1 : 0;
}

// كلمات متفرقة («أحمد القحطاني» لـ«أحمد محمد القحطاني»، أو اسم مع جهته). من يبدأ اسمه بأول كلمة مكتوبة يسبق من هي اسم أبيه
const spread = (words, it) => {
  if (words.length < 2 || !hasWords(words, norm([it.title, ...(it.keys || [])].join(' ')))) return 0;
  const t = norm(it.title);
  return hasWords(words, t) ? (t.startsWith(words[0]) ? 3.75 : 0.75) : 0.5;
};
/** درجة اسم القسم: اسمه الحالي ثم ما كان اسمه (was) ثم لا شيء. فمن كتب الاسم القديم يجد القسم نفسه أولًا، لا قسمًا يذكره في كلماته.
 *  مصدر الترتيب الواحد للبحث الشامل ولوحة «كل الأقسام» */
export const nameScore = (q, name, was = []) => Math.max(scoreText(q, name) * 2, ...was.map((x) => { const n = scoreText(q, x); return n ? n * 2 - 0.5 : 0; }));
const START = 0.5;
// كلمة مكتوبة هي نفسها إحدى كلمات قسم أو أمر («الدفع» للمدفوعات) تسبق اسمًا يبدأ بها («الدفعة المفتوحة»)، ولا تسبق اسمه التام
const WORD = 5;
const isPlace = (it) => it.kind === 'tab' || it.kind === 'command';

// items: [{ kind, id, title, sub?, was?: [أسماء سابقة], keys?: [نصوص إضافية], phone? }] → أفضل النتائج مرتبة، بحد لكل نوع.
// phone: جوال المشارك، يُطابَق بأي صيغة يُكتب بها (05 و5 و9665 و+9665) ولا يدخل في النصوص
export function rank(query, items, { perKind = 6 } = {}) {
  const q = norm(query);
  if (q.length < 2) return [];
  const words = foldWords(query);
  const byPhone = !!phoneNeedle(query);
  const scored = items
    .map((it) => ({ it, s: Math.max(nameScore(q, it.title, it.was), ...(it.keys || []).map((k) => { const n = scoreText(q, k); return n === 3 && isPlace(it) ? WORD : n; }), byPhone && phoneMatches(query, it.phone) ? 2 : 0, spread(words, it)) }))
    .filter((x) => x.s > 0)
    .map((x) => (words.length > 1 && norm(x.it.title).startsWith(words[0]) ? { ...x, s: x.s + START } : x))
    .sort((a, b) => b.s - a.s || String(a.it.title).localeCompare(String(b.it.title), 'ar'));
  const per = {};
  return scored.filter(({ it }) => (per[it.kind] = (per[it.kind] || 0) + 1) <= perKind).map(({ it }) => it);
}

export const KIND_LABEL = { participant: 'مشارك', org: 'جهة', expert: 'خبير', cohort: 'دفعة', capstone: 'مبادرة', track: 'مسار', chapter: 'باب', model: 'نموذج', tab: 'قسم', command: 'أمر' };

// عناوين المجموعات في نافذة البحث: الأقسام والأوامر مجموعة واحدة، والأبواب والنماذج محتوى واحد
const GROUP_OF_KIND = { participant: 'أشخاص', org: 'جهات', expert: 'خبراء', cohort: 'دفعات', capstone: 'مبادرات', track: 'مسارات', chapter: 'أبواب ونماذج', model: 'أبواب ونماذج', tab: 'أقسام وأوامر', command: 'أقسام وأوامر' };
/** النتائج في مجموعات بعناوينها: المجموعة التي فيها أقرب نتيجة أولًا، والترتيب داخلها كما جاء من rank، فأول صف هو أقرب نتيجة دائمًا.
 * قبل الكتابة: «آخر ما فتحت» مجموعة وحدها
 * @param {{ kind: string, recent?: boolean }[]} hits @returns {{ title: string, items: any[] }[]} */
export function groupHits(hits) {
  const out = new Map();
  for (const h of hits) { const t = h.recent ? 'آخر ما فتحت' : GROUP_OF_KIND[h.kind]; out.set(t, [...(out.get(t) || []), h]); }
  return [...out].map(([title, items]) => ({ title, items }));
}
