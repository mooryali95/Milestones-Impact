// النسخة السابقة من بطاقة المبادرة (20261214090000، قرار المالك 2026-12-14): حفظها عند إرسال البطاقة المعادة، وقراءتها المتسامحة،
// و«ما تغيّر» منها. كتابة متسامحة خارج participant.ts عمدًا: حارس content-release يمنع التسامح هناك (ختم المحتوى)
import { db } from './core.ts';
import { chapterDiff } from './capstone-versions.js';
import { missingColumn } from './missing-column.ts';

// «ما تغيّر» في بطاقة أُعيد تسليمها: إجاباتها الآن مقابل نسختها المعادة (previous_answers)، بالحقول كما سُئل عنها المشارك،
// بمنطق فرق الوثيقة نفسه (chapterDiff في capstone-versions.js). null بلا نسخة سابقة أو لغير المسلّمة. fields: [{ key, label, before, after }]
export function cardChangesOf(s: any, fields: any[]) {
  const was = s?.previous_answers;
  if (s?.status !== 'submitted' || !was || typeof was !== 'object' || Array.isArray(was)) return null;
  const snap = (a: any) => ({ sections: [{ key: 'card', title: '', fields: (fields || []).filter((f: any) => f?.key).map((f: any) => ({ key: f.key, label: f.label || f.key, value: a?.[f.key] ?? null })) }] });
  const ch = chapterDiff(snap(was), snap(s.answers || {}));
  return { at: s.previous_at || null, fields: ch[0]?.fields || [] };
}

// قراءة متسامحة لعمودي النسخة السابقة: q تُستدعى بالأعمدة ثم بدونها إن لم يُطبَّق الترحيل بعد (missingColumn)
export const PREVIOUS_COLS = ', previous_answers, previous_at';
export async function withPrevious(q: (cols: string) => any) {
  const r = await q(PREVIOUS_COLS);
  return r?.error && missingColumn(r.error) ? await q('') : r;
}

// حفظ التسليم: row كما كان، ومعه النسخة السابقة إن أُعطيت (previous)، ويُعاد بدونها إن غاب العمود
export async function upsertWithPrevious(row: Record<string, unknown>, previous: any | null) {
  const upsert = (r: Record<string, unknown>) => db.from('model_submissions').upsert(r, { onConflict: 'participant_id,model_id' }).select('*').single();
  if (!previous) return await upsert(row);
  const res = await upsert({ ...row, previous_answers: previous, previous_at: new Date().toISOString() });
  return res.error && missingColumn(res.error) ? await upsert(row) : res;
}

// المشارك لا يُرسل إليه عمودا النسخة السابقة (للخبير وحده): يُنزعان من صف التسليم قبل ردّ المشارك (modelGet وmodelSave)
export function withoutPrevious<T extends Record<string, any> | null>(s: T): T {
  if (!s) return s;
  const { previous_answers: _a, previous_at: _b, ...rest } = s as any;
  return rest as T;
}
