// مكتبة السبرنتات (الأبواب والنماذج وأدوات المختبر) وحمل كل منها على كل مسار، من المحتوى الحي.
// متون الأبواب كبيرة، فلا تُقرأ إلا حين يُطلب الحمل، ويبقى الناتج في ذاكرة النسخة حتى يُحفظ باب أو نموذج أو مسار
// (المفتاح معرّف كل صف ووقت حفظه). خارج sprints.ts لأن فحص النسخة (programs.ts) يقرؤها أيضًا.
import { db, must } from './core.ts';
import { sprintLoads } from './sprint-load.js';
import { SPRINT_DIMS } from './sprint.js';

export type Library = { modules: any[]; models: any[]; labs: any[] };
export type Loads = Record<string, { read: Record<string, number>; write: Record<string, number> }>;

const pick = (cols: string[]) => (r: any) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
const MODULE_COLS = ['id', 'dimension', 'chapter_key', 'sort', 'min_level', 'title_ar'];
const MODEL_COLS = ['id', 'key', 'dimension', 'min_level', 'capstone_sort', 'scopes', 'active', 'title_ar'];
const LAB_COLS = ['key', 'dimension', 'min_level', 'minutes', 'active', 'title_ar'];

export async function sprintLibrary(): Promise<Library> {
  const [modules, models, labs] = await Promise.all([
    db.from('handbook_modules').select(MODULE_COLS.join(', ')).order('sort'),
    db.from('learning_models').select(MODEL_COLS.join(', ')).order('sort'),
    db.from('lab_items').select(LAB_COLS.join(', ')).order('sort'),
  ]);
  const rows = (res: any, cols: string[]) => ((must(res) || []) as any[]).map(pick(cols));
  // ترتيب ثابت: الباب ثم الإطار، فلا يختلف توزيع القالب بين قراءتين لأبواب متساوية الترتيب
  const mods = rows(modules, MODULE_COLS).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || SPRINT_DIMS.indexOf(a.dimension) - SPRINT_DIMS.indexOf(b.dimension));
  return { modules: mods, models: rows(models, MODEL_COLS), labs: rows(labs, LAB_COLS) };
}

let memo: { key: string; loads: Loads } | null = null;
export const resetSprintLoads = () => { memo = null; };

export async function liveSprintLoads(): Promise<Loads> {
  const marks = await Promise.all([['handbook_modules', 'id, updated_at'], ['learning_models', 'id, updated_at'], ['tracks', 'key, updated_at']]
    .map(([t, cols]) => db.from(t).select(cols).then((r: any) => (must(r) || []) as any[])));
  // العلامة تُقرأ قبل المتون: حفظ يقع بينهما يغيّر العلامة التالية فيُعاد الحساب، ولا يبقى حمل قديم بمفتاح جديد
  const key = marks.map((rows) => rows.map((r) => `${r.id ?? r.key}@${r.updated_at ?? ''}`).sort().join()).join('|');
  if (memo?.key === key) return memo.loads;
  const [modules, models, tracks] = await Promise.all([
    db.from('handbook_modules').select('id, dimension, chapter_key, sort, min_level, title_ar, body_md, quiz_md, reflection_ar').order('sort').then((r: any) => must(r) as any[]),
    db.from('learning_models').select('*').order('sort').then((r: any) => must(r) as any[]),
    db.from('tracks').select('key, priority_dimension').then((r: any) => must(r) as any[]),
  ]);
  const loads = sprintLoads({ modules: modules || [], models: models || [], tracks: tracks || [] }) as Loads;
  memo = { key, loads };
  return loads;
}
