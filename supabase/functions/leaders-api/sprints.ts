// ════════════════════════════════════════════════════════════════
// لوحة السبرنتات للإدارة (تصور 2026-12-22 v2): القراءة، وحفظ التوزيع كله، وإنشاء برنامج من قالب، وعدد سبرنتات مشارك بعينه
// ════════════════════════════════════════════════════════════════
// السبرنت مرحلة من مراحل البرنامج (rules.sprint) وبنوده متطلباته، والقواعد كلها في sprint.js وjourney.js وlogic.js: هنا الربط بالقاعدة وحده.
// الحفظ كله أو لا شيء (apply_sprint_layout، ترحيل 20261222100000) وببصمة ما رآه المدير، ولا يُحذف صف: ما خرج من التوزيع يُخفى فيبقى تقدمه.
// قبل الترحيل تُفتح اللوحة للقراءة وحدها (ready: false)، ويرد الحفظ والإنشاء والتعديل بـnot_migrated بلا أثر.
import type { Admin } from './admin.ts';
import { SYSTEM_REQUIREMENT_CODES } from './content-lock.js';
import { audit, db, Fail, must } from './core.ts';
import { refuseOwn } from './own-work.ts';
import { sprintOpens, stageWindows } from './stage-windows.js';
import { cleanConfig, cleanStageRules, DIMENSIONS, hardcodedFacts, LEVELS, PLACEMENT_COLS, stageRulesIssues, unknownTokens, VERIFIED_KINDS } from './logic.js';
import { journeyChanged } from './notice-rules.js';
import * as OB from './observations.ts';
import { journeyFor } from './participant.ts';
import { defaultProgramId, firstVersion, journeyDefinition, personalDefinition, publishedState } from './programs.ts';
import { missingFunction } from './rpc-missing.ts';
import { autoCounts, cleanSprintRule, isSprint, isSprintReading, relinkRules, SPRINT_MAX, sprintIssues, sprintLayout, sprintReviewOpen, sprintRule, sprintSettings, TRACK_KEYS, tracksAt } from './sprint.js';
import { type Library, liveSprintLoads, type Loads, sprintLibrary } from './sprint-library.ts';
import { SPRINT_TEMPLATES, sprintProgram } from './sprint-template.js';
import { boardPulse } from './sprint-pulse.ts';

type Body = Record<string, any>;
type Issue = { level: 'error' | 'warn'; code: string; at: number | null; msg: string; fix?: string };
type Live = { stages: any[]; requirements: any[] };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME_MAX = 120, TITLE_MAX = 200, HELP_MAX = 1000, ITEMS_MAX = 60, READS_MAX = 60;
export const SPRINT_NOTE_MIN = 10;
const NOT_MIGRATED_AR = 'لوحة السبرنتات للقراءة وحدها الآن: يلزم تطبيق ترحيل القاعدة قبل الحفظ';
const CONFLICT_AR = 'عدّل مدير آخر هذا البرنامج بعد أن فتحت اللوحة، فلم يُحفظ شيء. حدّث الصفحة وأعد التعديل';
// ما يُنشأ في سبرنت من اللوحة. «آلي» يحسمه النظام برمزه وحده، فلا يُنشأ بندًا جديدًا
const NEW_KINDS = ['check', 'upload', 'form', 'meeting', 'reading', 'video', 'workshop', 'coaching', 'curriculum', 'model', 'capstone', 'survey', 'lab'];
const notMigrated = () => new Fail(NOT_MIGRATED_AR, 409, 'not_migrated');
const conflict = () => new Fail(CONFLICT_AR, 409, 'conflict');

const bySort = (a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0);
const live = (r: any) => r.active !== false;
// مقارنة لا يغيّرها ترتيب المفاتيح: jsonb يعيد ترتيبها
const norm = (v: any): any => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, norm(v[k])])) : v ?? null);
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));
const STAGE_COLS = ['key', 'sort', 'title_ar', 'duration_label', 'duration_days', 'description_ar', 'active', 'activities_ar', 'outcome_ar', 'phase', 'mode', 'mode_note_ar', 'builds_on_ar', 'rules'];
const REQ_COLS = ['id', 'stage_key', 'dimension', 'level', 'code', 'sort', 'title_ar', 'help_ar', 'kind', 'required', 'needs_review', 'active', 'config'];
const cols = (row: any, list: string[]) => Object.fromEntries(list.map((c) => [c, row[c] ?? null]));

async function rowsOf(pid: string): Promise<Live> {
  const [st, rq] = await Promise.all([
    db.from('journey_stages').select('*').eq('program_id', pid).order('sort'),
    db.from('stage_requirements').select('*').eq('program_id', pid).order('sort'),
  ]);
  return { stages: must(st) ?? [], requirements: must(rq) ?? [] };
}
// معالم البرنامج بأسمائها ومراحلها وحدها، للعرض تحت كل سبرنت
const marksOf = async (pid: string) => ((must(await db.from('program_milestones').select('*').eq('program_id', pid).order('sort')) || []) as any[])
  .filter((m) => m.active !== false && m.stage_key).map((m) => ({ id: m.id, stage_key: m.stage_key, title_ar: m.title_ar }));
// بصمة التوزيع، أو null إن لم يُطبَّق الترحيل
async function stampOf(pid: string): Promise<string | null> {
  const { data, error } = await db.rpc('sprint_stamp', { p_program: pid });
  if (!error) return String(data);
  if (missingFunction(error)) return null;
  console.error('sprint_stamp:', (error as any).message);
  throw new Fail('تعذّرت قراءة البرنامج', 500, 'db_error');
}
async function programRow(id: unknown) {
  if (!UUID_RE.test(String(id || ''))) throw new Fail('اختر البرنامج');
  const pr = must(await db.from('programs').select('*').eq('id', String(id)).maybeSingle()) as any;
  if (!pr) throw new Fail('البرنامج غير موجود', 404);
  return pr;
}

// ── القراءة ──
export async function sprintBoard(b: Body) {
  const pr = await programRow(b.program_id);
  // البصمة قبل الصفوف: تعديل يقع بينهما يُرد عند الحفظ تعارضًا، ولا يمر بصمت
  const stamp = await stampOf(pr.id);
  const [rows, library, loads, milestones, cohorts] = await Promise.all([
    rowsOf(pr.id), sprintLibrary(), liveSprintLoads(), marksOf(pr.id),
    db.from('cohorts').select('id, name, status, program_version_id').eq('program_id', pr.id).then((r: any) => (must(r) || []) as any[]),
  ]);
  return {
    success: true, ready: stamp !== null, ...(stamp === null ? { message: NOT_MIGRATED_AR } : {}),
    program: { id: pr.id, name: pr.name, is_default: !!pr.is_default, archived_at: pr.archived_at || null },
    stamp: stamp ?? '', ...rows, milestones, pulse: await boardPulse(pr.id, rows.requirements), published: await publishedState(pr, rows), library, loads, settings: sprintSettings(rows.stages), templates: SPRINT_TEMPLATES,
    cohorts: cohorts.map((c) => ({ id: c.id, name: c.name, status: c.status, program_version_id: c.program_version_id || null })),
  };
}

// ── الحفظ ──
// رمز فريد في البرنامج، والمخفي منه أيضًا: القيد على (البرنامج، الرمز) يشمله
const codeMaker = (used: Set<string>) => (base: string) => { let c = base, i = 2; while (used.has(c)) c = `${base}-${i++}`; used.add(c); return c; };
const CODE: Record<string, string> = { reading: 'READ', workshop: 'DAY', coaching: 'COACH' };
const codeBase = (n: number, kind: string, config: any) => `S${n}-${kind === 'model' && config?.model_key ? `DOC-${config.model_key}` : kind === 'lab' && config?.lab_key ? `LAB-${config.lab_key}` : CODE[kind] || kind.toUpperCase()}`;


/** الصفوف كما ستكون بعد الحفظ، بلا كتابة: نقية على ما قُرئ. issues فيها كل ما يمنع الحفظ وما ينبه إليه */
export function planLayout(b: Body, now: Live, milestones: any[], library: Library, loads: Loads, stampKey: string) {
  const issues: Issue[] = [];
  const bad = (at: number | null, code: string, msg: string) => { issues.push({ level: 'error', code, at, msg }); };
  const guard = <T>(at: number | null, code: string, fn: () => T): T | null => { try { return fn(); } catch (e) { bad(at, code, (e as Error).message); return null; } };
  const draft: Body[] = Array.isArray(b.sprints) ? b.sprints.filter((s: any) => s && typeof s === 'object') : [];
  const s0 = b.settings && typeof b.settings === 'object' ? b.settings : {};
  const rule = guard(null, 'settings', () => cleanSprintRule({ unit: s0.unit, cap: s0.cap, min: s0.min, auto: s0.auto })) || {};
  const settings = sprintSettings([{ rules: { sprint: rule } }]);

  const stageOf = new Map(now.stages.map((s) => [s.key, s]));
  const reqOf = new Map(now.requirements.map((r) => [String(r.id), r]));
  const sprintKeys = new Set(now.stages.filter(isSprint).map((s) => s.key));
  const code = codeMaker(new Set(now.requirements.map((r) => String(r.code))));
  const modules = new Set(library.modules.map((m) => m.id));
  const models = new Map(library.models.map((m) => [m.key, m]));
  const labs = new Map(library.labs.map((x) => [x.key, x]));

  // المفاتيح أولًا: الجديد يأخذ مفتاحه الآن، فتُربط به بنوده والمراجع
  const usedKeys = new Set(now.stages.map((s) => s.key));
  const seenKeys = new Set<string>();
  const keys = draft.map((s, i) => {
    if (s.key) {
      const k = String(s.key);
      if (!sprintKeys.has(k)) bad(i, 'scope', 'في الطلب سبرنت ليس من هذا البرنامج. حدّث الصفحة وأعد المحاولة');
      if (seenKeys.has(k)) bad(i, 'scope', 'السبرنت نفسه مرتين في الطلب');
      seenKeys.add(k);
      return k;
    }
    let k = `sp-${stampKey}-${i + 1}`;
    while (usedKeys.has(k)) k += 'x';
    usedKeys.add(k);
    return k;
  });
  const kept = new Set(keys);

  // نص المدير: الجديد أو المعدّل وحده يُفحص، فلا يمنع نص قديم حفظ ما لا يمسه
  const text = (at: number, value: unknown, before: unknown, codes: string[], where: string) => {
    const t = String(value ?? '').trim();
    if (t === String(before ?? '').trim()) return t;
    const why = hardcodedFacts(t);
    if (why) bad(at, 'hardcoded', `${where}: احذف العدد أو المدة من النص، فالمنصة تعرضهما من إعداد البند والسبرنت`);
    const unknown = unknownTokens(t, codes.map((c) => ({ code: c })));
    if (unknown.length) bad(at, 'token', `${where}: الرمز يشير إلى نشاط غير موجود: ${[...new Set(unknown)].join('، ')}`);
    return t;
  };
  const codes = now.requirements.map((r) => String(r.code));

  // ── البنود ──
  const requirements: any[] = [];
  const seenIds = new Set<string>();
  draft.forEach((s, i) => {
    const unitName = String(s.title_ar || '').trim() || `${settings.unit} ${i + 1}`;
    let sort = 0;
    const items: Body[] = Array.isArray(s.items) ? s.items.filter((x: any) => x && typeof x === 'object') : [];
    // optional-exempt: سقف حجم الطلب من اللوحة، لا عدّ أنشطة المشارك
    if (items.length > ITEMS_MAX) bad(i, 'too_many_items', `«${unitName}» فيه ${items.length} بندًا، والحد ${ITEMS_MAX}`);
    const asReading = (x: Body) => isSprintReading({ kind: x.kind ?? reqOf.get(String(x.id))?.kind, config: x.config ?? reqOf.get(String(x.id))?.config, dimension: x.dimension });
    // أبواب السبرنت بند قراءة واحد. تأتي في reads، ومن أرسل البند نفسه بين items بلا reads تُقرأ منه
    const reads = [...new Set((Array.isArray(s.reads) ? s.reads : items.filter(asReading).flatMap((x) => x.config?.module_ids || [])).map(String))] as string[];
    if (reads.some((id) => !modules.has(id))) bad(i, 'scope', `«${unitName}»: باب غير موجود في الكتاب`);
    if (reads.length > READS_MAX) bad(i, 'too_many_items', `«${unitName}» فيه ${reads.length} بابًا، والحد ${READS_MAX}`);
    if (reads.length) {
      const row = now.requirements.filter((r) => r.stage_key === keys[i] && isSprintReading(r)).sort((x, y) => Number(live(y)) - Number(live(x)) || bySort(x, y))[0];
      const config = same(row?.config?.module_ids, reads) ? row.config : cleanConfigOr(guard, i, 'reading', { quiz: true, ...(row?.config || {}), scope: 'list', module_ids: reads });
      if (row) seenIds.add(String(row.id));
      requirements.push(row ? { ...row, active: true, sort: (sort += 10), config }
        : { id: null, stage_key: keys[i], code: code(codeBase(i + 1, 'reading', null)), kind: 'reading', title_ar: 'أبواب الكتاب', help_ar: null, dimension: null, level: null, required: true, needs_review: false, active: true, sort: (sort += 10), config });
    }
    for (const x of items) {
      if (asReading(x)) continue;
      const row = x.id ? reqOf.get(String(x.id)) : null;
      if (x.id && (!row || !sprintKeys.has(row.stage_key))) { bad(i, 'scope', `«${unitName}»: بند ليس من سبرنتات هذا البرنامج. حدّث الصفحة وأعد المحاولة`); continue; }
      if (row && seenIds.has(String(row.id))) { bad(i, 'scope', `«${unitName}»: البند «${row.title_ar}» مكرر في الطلب`); continue; }
      if (row) seenIds.add(String(row.id));
      const kind = String(row?.kind || x.kind || '');
      if (row && x.kind && x.kind !== row.kind) bad(i, 'kind', `نوع «${row.title_ar}» لا يتغير بعد إنشائه: احذفه وأضف بندًا بالنوع الجديد`);
      if (!row && !NEW_KINDS.includes(kind)) { bad(i, 'kind', `«${unitName}»: نوع بند غير معروف`); continue; }
      const title = 'title_ar' in x || !row ? text(i, x.title_ar, row?.title_ar, codes, `«${unitName}»`) : row.title_ar;
      if (!title) bad(i, 'title', `«${unitName}»: اكتب اسم كل بند`);
      if (title.length > TITLE_MAX) bad(i, 'title', `«${unitName}»: اسم البند حتى ${TITLE_MAX} حرف`);
      const help = 'help_ar' in x ? text(i, x.help_ar, row?.help_ar, codes, `«${title}»`) || null : row?.help_ar ?? null;
      if (help && help.length > HELP_MAX) bad(i, 'help', `«${title}»: الشرح حتى ${HELP_MAX} حرف`);
      const dimension = ('dimension' in x ? x.dimension : row?.dimension) || null;
      const level = ('level' in x ? x.level : row?.level) || null;
      if (dimension && !DIMENSIONS.includes(dimension)) bad(i, 'dimension', `«${title}»: الإطار غير معروف`);
      if (level && (!LEVELS.includes(level) || !dimension)) bad(i, 'level', `«${title}»: اختر الإطار مع المستوى`);
      const fresh = !row || ('config' in x && !same(x.config, row.config));
      const config = fresh ? cleanConfigOr(guard, i, kind, x.config, row?.config, title) : row.config;
      if (fresh && config && kind === 'model' && !models.get(config.model_key)) bad(i, 'scope', `«${title}»: النموذج غير موجود`);
      else if (fresh && config && kind === 'model' && !live(models.get(config.model_key)) && config.model_key !== row?.config?.model_key) bad(i, 'inactive', `«${title}»: النموذج موقوف، فعّله أولًا`);
      if (fresh && config && kind === 'lab' && !labs.get(config.lab_key)) bad(i, 'scope', `«${title}»: أداة المختبر غير موجودة`);
      else if (fresh && config && kind === 'lab' && !live(labs.get(config.lab_key)) && config.lab_key !== row?.config?.lab_key) bad(i, 'inactive', `«${title}»: أداة المختبر موقوفة، فعّلها أولًا`);
      const review = 'needs_review' in x ? x.needs_review === true : !!row?.needs_review;
      requirements.push({
        ...(row || { id: null, code: code(codeBase(i + 1, kind, config)), kind }), stage_key: keys[i], title_ar: title, help_ar: help, dimension, level, config,
        // optional-exempt: كتابة الحقل كما اختاره المدير، لا قراءة له
        required: 'required' in x ? x.required !== false : row ? row.required : true, needs_review: VERIFIED_KINDS.includes(kind) && fresh ? false : review, active: true, sort: (sort += 10),
      });
    }
  });
  // سبرنت لم يتغير ترتيب بنوده يبقى ترقيمها كما هو: لا يُكتب صف لأن رقمه 510 بدل 20، ولا تتغير البصمة بلا تعديل
  for (const k of keys) {
    const list = requirements.filter((r) => r.stage_key === k);
    const was = list.map((r) => { const row = r.id ? reqOf.get(String(r.id)) : null; return row && row.stage_key === k && live(row) ? Number(row.sort) || 0 : null; });
    if (was.every((n, i) => n !== null && (i === 0 || n > (was[i - 1] as number)))) list.forEach((r, i) => { r.sort = was[i]; });
  }
  // ما خرج من التوزيع يُخفى ولا يُحذف. وما يحسمه النظام برمزه (كتقييم 360 واستبيان التدريب) يُنقل بين السبرنتات ولا يخرج منها
  const active = new Set(now.stages.filter((s) => isSprint(s) && live(s)).map((s) => s.key));
  for (const r of now.requirements) {
    if (!live(r) || seenIds.has(String(r.id)) || !(active.has(r.stage_key) || kept.has(r.stage_key))) continue;
    if (SYSTEM_REQUIREMENT_CODES.includes(r.code)) bad(keys.includes(r.stage_key) ? keys.indexOf(r.stage_key) : null, 'system', `«${r.title_ar}» يحسمه النظام ولا يُحذف: انقله إلى أي ${settings.unit} آخر`);
    requirements.push({ ...r, active: false });
  }

  // ── السبرنتات: التوزيع كما سيكون، وعدد كل مسار منه ──
  const mine = (k: string) => requirements.filter((r) => live(r) && r.stage_key === k);
  const layout = keys.map((k) => ({
    reads: mine(k).filter(isSprintReading).flatMap((r) => r.config?.module_ids || []),
    docs: mine(k).filter((r) => r.kind === 'model').map((r) => String(r.config?.model_key || '')),
  }));
  const counts = settings.auto ? autoCounts(layout, loads, { cap: settings.cap, min: settings.min }).counts : null;
  const sprints = draft.map((s, i) => {
    const row = stageOf.get(keys[i]);
    const title = text(i, s.title_ar, row?.title_ar, codes, 'الاسم');
    if (title.length > NAME_MAX) bad(i, 'title', `الاسم حتى ${NAME_MAX} حرفًا`);
    const ask = String(s.ask ?? '').trim();
    if (ask !== sprintRule(row)?.ask) {
      const why = hardcodedFacts(ask);
      if (why || ask.includes('{')) bad(i, 'hardcoded', `سؤال «${title}»: ${why || 'اكتبه بلا رموز'}`);
    }
    const days = Number(s.duration_days);
    if (!Number.isInteger(days) || days < 1 || days > 365) bad(i, 'duration', `مدة «${title || `${settings.unit} ${i + 1}`}» عدد أيام من 1 إلى 365`);
    // قائمة فارغة تصل إلى الفحص المشترك (sprintIssues: nobody) فيسميها مع حلها
    const target: string[] | null = counts ? tracksAt(counts, i) : Array.isArray(s.for) ? s.for.map(String) : null;
    const sprint = guard(i, 'rules', () => cleanSprintRule({ ...rule, ask, ...(target?.length ? { for: target } : {}) })) || {};
    return {
      row: {
        ...(row || { duration_label: '', description_ar: null, activities_ar: null, outcome_ar: null, mode: null, mode_note_ar: null, builds_on_ar: null, phase: 'qualification' }),
        key: keys[i], title_ar: title, duration_days: Number.isInteger(days) ? days : 0, active: true, rules: { ...(row?.rules || {}), sprint },
      }, target,
    };
  });

  // ── ترتيب الرحلة: مواضع ما ليس سبرنتًا كما هي، والسبرنتات بترتيب الطلب. ما وُضع بين سبرنتين يتبع الذي قبله ──
  const old = [...now.stages].sort(bySort);
  const first = old.findIndex((s) => active.has(s.key));
  const last = old.length - 1 - [...old].reverse().findIndex((s) => active.has(s.key));
  const lastBefore = old.reduce((at, s, i) => (['admission', 'qualification'].includes(s.phase) ? i + 1 : at), 0);
  const head = first < 0 ? old.slice(0, lastBefore) : old.slice(0, first);
  const tail = first < 0 ? old.slice(lastBefore) : old.slice(last + 1);
  const follow = new Map<string, any[]>();
  let anchor: string | null = null;
  for (const s of first < 0 ? [] : old.slice(first, last + 1)) {
    if (kept.has(s.key)) { anchor = s.key; continue; }
    if (anchor) follow.set(anchor, [...(follow.get(anchor) || []), s]); else head.push(s);
  }
  const others = (list: any[]) => list.filter((s) => !kept.has(s.key));
  let stages = [...others(head), ...sprints.flatMap((s) => [s.row, ...(follow.get(s.row.key) || [])]), ...others(tail)]
    .map((s, i) => ({ ...s, sort: i + 1, active: active.has(s.key) && !kept.has(s.key) ? false : s.active }));

  // ── المراجع إلى سبرنت خرج من التوزيع ──
  const gone = new Set(old.filter((s) => isSprint(s) && !kept.has(s.key)).map((s) => s.key));
  const line = old.filter(isSprint).map((s) => s.key);
  const nearest = (k: string) => {
    const at = line.indexOf(k);
    return line.slice(0, at).reverse().find((x) => kept.has(x)) || line.slice(at + 1).find((x) => kept.has(x)) || keys[0] || k;
  };
  const ref = (k: string) => (gone.has(k) ? nearest(k) : k);
  stages = stages.map((s) => (gone.has(s.key) ? s : { ...s, rules: relinkRules(s, ref, stages) }));
  stages = stages.map((s) => {
    if (gone.has(s.key) || (!kept.has(s.key) && same(s.rules, stageOf.get(s.key)?.rules))) return s;
    const clean = guard(kept.has(s.key) ? keys.indexOf(s.key) : null, 'rules', () => cleanStageRules(s.rules, stages, s.key));
    return clean ? { ...s, rules: clean } : s;
  });
  const known = new Set(stageRulesIssues(now.stages).map((x: any) => `${x.rule || ''}:${x.stage}`));
  for (const x of stageRulesIssues(stages) as any[]) if (x.level === 'error' && !known.has(`${x.rule || ''}:${x.stage}`)) bad(kept.has(x.stage) ? keys.indexOf(x.stage) : null, 'rules', x.msg);
  const marks = milestones.filter((m) => m.stage_key && gone.has(m.stage_key)).map((m) => ({ id: m.id, stage_key: nearest(m.stage_key) }));

  // ── الفحص المشترك مع اللوحة (sprint.js) ──
  const view = sprints.map((s, i) => ({ title_ar: s.row.title_ar, for: s.target, ...layout[i], others: mine(keys[i]).filter((r) => r.kind !== 'model' && !isSprintReading(r)) }));
  issues.push(...sprintIssues(view, { library: library as any, loads, cap: settings.cap, unit: settings.unit }) as Issue[]);

  const changedStages = stages.filter((s) => !stageOf.has(s.key) || !same(cols(s, STAGE_COLS), cols(stageOf.get(s.key), STAGE_COLS)));
  const changedReqs = requirements.filter((r) => !r.id || !same(cols(r, REQ_COLS), cols(reqOf.get(String(r.id)), REQ_COLS)));
  return { stages, requirements, milestones: marks, issues, settings, changed: { stages: changedStages.map((s) => cols(s, STAGE_COLS)), requirements: changedReqs.map((r) => cols(r, REQ_COLS)) } };
}
function cleanConfigOr(guard: <T>(at: number | null, code: string, fn: () => T) => T | null, at: number, kind: string, config: any, prev: any = {}, title = 'أبواب الكتاب') {
  return guard(at, 'config', () => { try { return cleanConfig(kind, config, prev || {}); } catch (e) { throw new Error(`«${title}»: ${(e as Error).message}`); } }) as any;
}

// خلاصة التوزيع لسطر السجل: ما يكفي ليُعرف ما كان وما صار، بلا نص الصفوف
const summary = (stages: any[], requirements: any[]) => ({
  settings: sprintSettings(stages),
  // optional-exempt: خلاصة التوزيع لسطر السجل، والاختياري منه
  sprints: sprintLayout(stages, requirements).map((s) => ({ key: s.key, title: s.title_ar, days: s.duration_days, tracks: s.for ? s.for.length : TRACK_KEYS.length, reads: s.reads.length, docs: s.docs, items: s.others.length })),
});

export async function sprintSave(a: Admin, b: Body) {
  const pr = await programRow(b.program_id);
  if (!Array.isArray(b.sprints)) throw new Fail('قائمة السبرنتات مطلوبة');
  if (b.sprints.length > SPRINT_MAX * 2) throw new Fail(`الحد ${SPRINT_MAX} في البرنامج الواحد`);
  const stamp = await stampOf(pr.id);
  if (stamp === null) throw notMigrated();
  if (!b.stamp || String(b.stamp) !== stamp) throw conflict();
  const [now, library, loads, ms] = await Promise.all([
    rowsOf(pr.id), sprintLibrary(), liveSprintLoads(),
    db.from('program_milestones').select('id, stage_key').eq('program_id', pr.id).then((r: any) => (must(r) || []) as any[]),
  ]);
  const plan = planLayout(b, now, ms, library, loads, Date.now().toString(36));
  const errors = plan.issues.filter((x) => x.level === 'error');
  if (errors.length) throw new Fail(errors[0].msg, 400, 'sprints', { issues: errors });
  const issues = plan.issues.filter((x) => x.level === 'warn');
  const writes = plan.changed.stages.length + plan.changed.requirements.length + plan.milestones.length;
  if (!writes) return { success: true, stamp, ...now, milestones: await marksOf(pr.id), published: await publishedState(pr, now), issues };
  const { data, error } = await db.rpc('apply_sprint_layout', {
    p_program: pr.id, p_stamp: stamp, p_stages: plan.changed.stages, p_requirements: plan.changed.requirements, p_milestones: plan.milestones, p_by: a.email,
  });
  if (error) {
    if ((error as any).code === 'P0006') throw conflict();
    if (missingFunction(error)) throw notMigrated();
    console.error('apply_sprint_layout:', (error as any).message);
    throw new Fail('تعذّر الحفظ، ولم يتغير شيء', 500, 'db_error');
  }
  const after = await rowsOf(pr.id);
  await audit('admin', a.email, 'program.sprint-save', 'programs', pr.id, summary(now.stages, now.requirements), {
    ...summary(after.stages, after.requirements), written: { stages: plan.changed.stages.length, requirements: plan.changed.requirements.length, milestones: plan.milestones.length },
  });
  return { success: true, stamp: String(data), ...after, milestones: await marksOf(pr.id), published: await publishedState(pr, after), issues };
}

// ── الإنشاء من قالب ──
export async function sprintCreate(a: Admin, b: Body) {
  const name = String(b.name || '').trim();
  if (!name) throw new Fail('اسم البرنامج مطلوب');
  if (name.length > NAME_MAX) throw new Fail(`اسم البرنامج حتى ${NAME_MAX} حرفًا`);
  const template = SPRINT_TEMPLATES.find((t) => t.key === String(b.template || 'leader'));
  if (!template) throw new Fail('قالب غير معروف');
  const count = b.count == null || b.count === '' ? template.count : Number(b.count);
  if (!Number.isInteger(count) || count < 1 || count > SPRINT_MAX) throw new Fail(`العدد من 1 إلى ${SPRINT_MAX}`);
  let unit: string;
  try { unit = sprintSettings([{ rules: { sprint: cleanSprintRule({ unit: b.unit }) } }]).unit; } catch (e) { throw new Fail((e as Error).message); }
  const source = await programRow(b.from || await defaultProgramId());
  if (await stampOf(source.id) === null) throw notMigrated();
  const [rows, ms, library, loads] = await Promise.all([
    rowsOf(source.id), db.from('program_milestones').select('*').eq('program_id', source.id).order('sort').then((r: any) => (must(r) || []) as any[]),
    sprintLibrary(), liveSprintLoads(),
  ]);
  const made = sprintProgram({ template: template.key, count, source: { ...rows, milestones: ms }, library, loads, unit, stamp: Date.now().toString(36) });
  // الشهادة ونقاط كاتون والتقييم الختامي وإعداد الوثيقة كما في المصدر، والفصول الختامية بعد التنفيذ للمستويات كلها
  const { data, error } = await db.rpc('create_sprint_program', {
    p_program: { name, description_ar: null, cert: source.cert || {}, final_eval: source.final_eval || {}, katon_points: source.katon_points || {}, capstone_settings: { ...(source.capstone_settings || {}), ...made.capstone_settings } },
    p_stages: made.stages.map((s: any) => cols(s, STAGE_COLS)), p_requirements: made.requirements.map((r: any) => cols({ ...r, id: null }, REQ_COLS)), p_milestones: made.milestones, p_by: a.email,
  });
  if (error) {
    if (missingFunction(error)) throw notMigrated();
    console.error('create_sprint_program:', (error as any).message);
    throw new Fail('تعذّر إنشاء البرنامج، ولم يُحفظ شيء', 500, 'db_error');
  }
  const id = String(data);
  await audit('admin', a.email, 'program.create', 'programs', id, null, { from: source.id, template: template.key, count, unit });
  // نسخته الأولى إن لم يكن فيه ما يمنعها. القالب الفارغ بلا نسخة حتى يُملأ
  const version = await firstVersion(a, id, 'program.create');
  return { success: true, program: must(await db.from('programs').select('*').eq('id', id).maybeSingle()), version };
}

// ── عدد سبرنتات مشارك بعينه (admin.stage-override) ──
const RIYADH_MS = 3 * 36e5;
const touchedItem = (it: any) => {
  const x = it.activity || {};
  return (!!it.status && it.status !== 'pending') || !!it.evidence_path || Number(x.count) > 0 || Number(x.pct) > 0 || Number(x.attempts) > 0 || Number(x.saved) > 0
    || (['model', 'capstone'].includes(x.type) && !!x.status)
    || (x.type === 'coaching' && (x.sessions || []).some((s: any) => ['requested', 'booked', 'attended'].includes(s.status)))
    || (x.type === 'reading' && (x.chapters || []).some((c: any) => Number(c.pct) > 0));
};
// سبرنتات المشارك كما ستكون بتدخلاته هذه. القاعدة في receivedSprints وحدها، فلا تُعاد هنا
async function sprintsWith(p: any, def: any, overrides: any[], placements: any[]): Promise<string[]> {
  return (await personalDefinition(p, def, { placements, overrides })).stages.filter((s: any) => isSprint(s) && s.active !== false).map((s: any) => s.key as string);
}
/** فُتحت رحلته: كل مستوياته معتمدة أو مبدئية (القاعدة نفسها في approvalOf) */
const openedRows = (pl: any[]) => pl.length > 0 && pl.every((x) => x.approved_at || x.source === 'provisional');
const placementsOf = async (p: any) => (must(await db.from('placements').select(PLACEMENT_COLS).eq('participant_id', p.id)) || []) as any[];
const overridesOf = async (p: any, program: string) => ((must(await db.from('participant_stage_overrides').select('program_id, stage_key, action').eq('participant_id', p.id)) || []) as any[]).filter((o) => o.program_id === program);
/** حذف تدخل عن سبرنت أُضيف لهذا المشارك وحده يُخرجه من رحلته (أما كتابة فتح أو إكمال فوق الإضافة فتبقيه). يعيد مفاتيح ما يخرج */
export async function droppedSprints(p: any, def: any, clears: string[]): Promise<string[]> {
  const [placements, now] = await Promise.all([placementsOf(p), overridesOf(p, def.program_id)]);
  const next = now.filter((o) => !clears.includes(o.stage_key));
  const after = await sprintsWith(p, def, next, placements);
  return (await sprintsWith(p, def, now, placements)).filter((k) => !after.includes(k));
}

/** سبرنتات مساره الآن بمفاتيحها، أو null قبل فتح رحلته (لم ير رحلته بعد) */
export async function sprintsNow(p: any, def: any): Promise<string | null> {
  const placements = await placementsOf(p);
  if (!openedRows(placements)) return null;
  return (await sprintsWith(p, def, await overridesOf(p, def.program_id), placements)).join('|');
}
/** سطر محايد في رحلة المشارك بعد تغيّر سبرنتاته (notice-rules.js)، بلا سبب ولا بريد. تعذّره لا يُسقط التعديل */
export async function noticeChange(pid: string, by: 'advisor' | 'team') {
  await OB.record(pid, { code: 'journey_changed', ref: new Date().toISOString(), ...journeyChanged(by) });
}

/** زيادة سبرنت لمشارك (include) أو إنقاصه (exclude) أو إلغاء ذلك (null). def رحلة دفعته كاملة (journeyDefinition).
 * يعيد true إن كتب، وfalse إن كان التدخل من الأنواع الأخرى ولا مانع منه فيكتبه المستدعي */
export async function sprintOverride(a: Admin, p: any, def: any, stage: any, action: string | null, rawNote: unknown, dry = false): Promise<boolean> {
  const name = `«${stage.title_ar}»`;
  const own = action === 'include' || action === 'exclude';
  if (own && !isSprint(stage)) throw new Fail(`${name} تصل إلى الجميع، فلا تُضاف لمشارك ولا تُزال. استعمل الإعفاء`, 400);
  if (!isSprint(stage)) return false;
  const note = String(rawNote ?? '').trim();
  if (own && note.length < SPRINT_NOTE_MIN) throw new Fail(`اكتب السبب (${SPRINT_NOTE_MIN} أحرف على الأقل)، ويُحفظ في السجل`, 400, 'note');
  const [placements, all] = await Promise.all([placementsOf(p), overridesOf(p, def.program_id)]);
  const cur = all.find((o) => o.stage_key === stage.key)?.action || null;
  const has = (overrides: any[]) => sprintsWith(p, def, overrides, placements);
  const mine = await has(all);
  const native = (await has(all.filter((o) => o.stage_key !== stage.key))).includes(stage.key);
  const received = mine.includes(stage.key);

  if (action === 'include' && received) throw new Fail(`${name} في رحلته أصلًا`, 400);
  if (action === 'exclude' && !received) throw new Fail(`${name} ليس في رحلته أصلًا`, 400);
  if (action === 'exclude' && mine.length < 2) throw new Fail(`${name} وحده في رحلته، فلا يُزال: تبقى الرحلة بلا محتوى`, 400);
  if (action && !own) {
    if (!received) throw new Fail(`${name} ليس في رحلته: أضفه أولًا`, 409, 'sprint');
    return false;
  }
  // الإزالة، وإلغاء إضافة سابقة، كلاهما يُخرج السبرنت من رحلته: لا بعد بدايته ولا بعد أن عمل فيه
  if (action === 'exclude' || (action === null && cur && cur !== 'exclude' && !native)) {
    const from = (sprintOpens(def.stages, def.cohort) as Record<string, string>)[stage.key];
    if (from && new Date(Date.now() + RIYADH_MS).toISOString().slice(0, 10) >= from) throw new Fail(`بدأ ${name} في ${from}، فلا يُزال من رحلته`, 409, 'sprint_started');
    const j: any = await journeyFor(p, { lite: true });
    if ((j.journey.find((s: any) => s.key === stage.key)?.items || []).some(touchedItem)) throw new Fail(`له عمل في ${name}، فلا يُزال من رحلته`, 409, 'sprint_progress');
  }
  // وما انتهى موعده لا يُضاف: يصير صاحبه متأخرًا لحظة الإضافة
  if (action === 'include' && def.cohort?.starts_on && !def.cohort.is_default) {
    const to = (stageWindows(def.stages, def.cohort) as Record<string, any>)[stage.key]?.to;
    if (to && new Date(Date.now() + RIYADH_MS).toISOString().slice(0, 10) > to) throw new Fail(`انتهى موعد ${name} في ${to}، فلا يُضاف إلى رحلته`, 409, 'sprint_ended');
  }
  if (!own) return false;
  if (dry) return true;
  const { error } = await db.from('participant_stage_overrides').upsert({
    participant_id: p.id, program_id: def.program_id, stage_key: stage.key, action, note: note.slice(0, 1000), by_email: a.email, created_at: new Date().toISOString(),
  }, { onConflict: 'participant_id,program_id,stage_key' });
  // القيد القديم يرفض القيمتين قبل الترحيل
  if ((error as any)?.code === '23514') throw new Fail('تعديل عدد سبرنتات المشارك غير مفعّل بعد: يلزم تطبيق ترحيل القاعدة', 409, 'not_migrated');
  must({ data: null, error });
  return true;
}

// ── مراجعة المستشار لعدد السبرنتات في نهاية الثاني (التصور 5.2) ──
// ثلاثة خيارات: يبقى العدد، أو يزيد واحدًا، أو ينقص واحدًا، عن عدد مستواه لا عن آخر تعديل. والتعديل هو sprintOverride نفسه بكل ما يرفضه،
// والمراجعة سطر واحد في السجل باسم المستشار، فلا جدول ولا عمود لها
export const SPRINT_REVIEW_ACTION = 'sprint.review';
const riyadhToday = () => new Date(Date.now() + RIYADH_MS).toISOString().slice(0, 10);
/** آخر مراجعة لكل مشارك في برنامجه @returns {Promise<Map<string, any>>} */
export async function sprintReviews(ids: string[]): Promise<Map<string, any>> {
  if (!ids.length) return new Map();
  const rows = (must(await db.from('audit_log').select('entity_id, actor, after, created_at').eq('action', SPRINT_REVIEW_ACTION).in('entity_id', ids).order('created_at')) || []) as any[];
  return new Map(rows.map((r) => [`${r.entity_id}|${r.after?.program || ''}`, r]));
}
async function reviewChoices(p: any) {
  const def: any = await journeyDefinition(p);
  const all = [...(def.stages || [])].filter((s: any) => isSprint(s) && live(s)).sort(bySort);
  const [placements, overrides] = await Promise.all([placementsOf(p), overridesOf(p, def.program_id)]);
  const mine = await sprintsWith(p, def, overrides, placements);
  // عدد مستواه وحده، بلا أي تدخل على سبرنت: الفتح والإتمام يحلان محل «include» في السطر نفسه، فلا يُقرأ منهما عدد
  const keys = new Set(all.map((s: any) => s.key));
  const base = (await sprintsWith(p, def, overrides.filter((o) => !keys.has(o.stage_key)), placements)).length;
  const opened = openedRows(placements);
  const rest = all.filter((s: any) => !mine.includes(s.key));
  const lastAt = all.findIndex((s: any) => s.key === mine[mine.length - 1]);
  return { def, mine, base, opened, unit: sprintSettings(all).unit,
    // ما يلي آخر سبرنت له، وإلا أول ما خرج من رحلته
    more: mine.length < base + 1 ? rest.find((s: any) => all.indexOf(s) > lastAt) || rest[0] || null : null,
    less: mine.length > base - 1 ? all.find((s: any) => s.key === mine[mine.length - 1]) || null : null };
}
/** بطاقة المراجعة في ملف المشارك عند مستشاره، أو null: ليس وقتها، أو لا سبرنتات، أو رحلته لم تُفتح */
export async function sprintReviewCard(p: any, journey: any[]) {
  if (!sprintReviewOpen(journey, riyadhToday())) return null;
  const c = await reviewChoices(p);
  if (!c.opened || !c.mine.length) return null;
  const option = async (stage: any, action: 'include' | 'exclude') => {
    if (!stage) return null;
    const out = { title: stage.title_ar, ask: sprintRule(stage)?.ask || '' };
    try { await sprintOverride({ email: '' } as Admin, p, c.def, stage, action, 'فحص قبل الاختيار', true); return { ...out, no: '' }; }
    catch (e) { if (e instanceof Fail) return { ...out, no: e.message }; throw e; }
  };
  const [more, less, done] = await Promise.all([option(c.more, 'include'), option(c.less, 'exclude'), sprintReviews([p.id])]);
  const last = done.get(`${p.id}|${c.def.program_id || ''}`);
  return { unit: c.unit, count: c.mine.length, base: c.base, more, less, reviewed: last ? { at: last.created_at, choice: last.after?.choice || 'keep' } : null };
}
/** قرار المستشار: keep أو more أو less. الزيادة والإنقاص بسبب مكتوب */
export async function sprintReviewSave(by: { email: string }, p: any, b: Body) {
  const choice = ['keep', 'more', 'less'].includes(b.choice) ? String(b.choice) : null;
  if (!choice) throw new Fail('اختر: يبقى العدد أو يزيد أو ينقص');
  await refuseOwn(by.email, p.id);
  const j: any = await journeyFor(p, { lite: true });
  if (!sprintReviewOpen(j.journey, riyadhToday())) throw new Fail('مراجعة العدد تُفتح في آخر أسبوع من الثاني، وتنتهي بانتهاء رحلته', 409, 'review_closed');
  const c = await reviewChoices(p);
  if (!c.opened || !c.mine.length) throw new Fail('لم يُعتمد مساره بعد', 409, 'review_closed');
  // عدد ما رآه المستشار: طلب معاد أو تعديل من الإدارة بينهما لا يزيد مرتين
  if (choice !== 'keep' && Number(b.count) !== c.mine.length) throw new Fail('تغيّر عدده بعد أن فتحت الملف. حدّث الملف ثم أعد الاختيار', 409, 'stale');
  const stage = choice === 'more' ? c.more : choice === 'less' ? c.less : null;
  if (choice !== 'keep') {
    if (!stage) throw new Fail(choice === 'more' ? 'لا زيادة فوق واحد على عدد مستواه، أو لا مزيد في البرنامج' : 'لا إنقاص أكثر من واحد عن عدد مستواه', 409, 'review_limit');
    await sprintOverride(by as Admin, p, c.def, stage, choice === 'more' ? 'include' : 'exclude', b.note);
    await noticeChange(p.id, 'advisor');
  }
  const count = c.mine.length + (choice === 'more' ? 1 : choice === 'less' ? -1 : 0);
  await audit('expert', by.email, SPRINT_REVIEW_ACTION, 'participants', p.id, { count: c.mine.length },
    { program: c.def.program_id || null, choice, count, ...(stage ? { stage: stage.key, note: String(b.note || '').trim().slice(0, 1000) } : {}) });
  return { success: true, choice, count };
}

/** المراحل المفتوحة له الآن (نشطة أو متاحة أو مكتملة)، تُقرأ قبل كتابة مستوى جديد */
export async function openStages(p: any): Promise<string[]> {
  return (await journeyFor(p, { lite: true }) as any).journey.filter((s: any) => s.status !== 'locked').map((s: any) => s.key as string);
}
/** مستوى أعلى يزيد مطلوب مرحلة أنهاها، فتُقفل ما بعدها: ما كان مفتوحًا قبل كتابة المستوى يبقى مفتوحًا، والمطلوب الجديد يبقى مطلوبًا */
export async function keepOpen(a: Admin, p: any, was: string[]): Promise<string[]> {
  const j: any = await journeyFor(p, { lite: true });
  const shut = j.journey.filter((s: any) => s.status === 'locked' && was.includes(s.key));
  if (!shut.length) return [];
  const program = (await journeyDefinition(p)).program_id;
  // سبرنت أضافه المستشار بسبب مكتوب: سببه يبقى في الصف الذي تقرؤه الإدارة
  const had = new Map(((must(await db.from('participant_stage_overrides').select('program_id, stage_key, note').eq('participant_id', p.id)) || []) as any[]).filter((o) => o.program_id === program).map((o) => [o.stage_key, o.note]));
  must(await db.from('participant_stage_overrides').upsert(shut.map((s: any) => ({
    participant_id: p.id, program_id: program, stage_key: s.key, action: 'open', note: [had.get(s.key), 'بقيت مفتوحة بعد تغيير مستواه لأنه وصل إليها'].filter(Boolean).join('، ').slice(0, 1000), by_email: a.email, created_at: new Date().toISOString(),
  })), { onConflict: 'participant_id,program_id,stage_key' }));
  return shut.map((s: any) => s.key);
}

/** تغيير مستوى معتمد يغيّر سبرنتات صاحبه: ما بدأه أو عمل فيه يبقى في رحلته (include) كما يمنع «أنقص» إخراجه. يُستدعى قبل كتابة المستوى.
 * يعيد كاتب الإبقاء ليعمل بعد نجاح الاعتماد، أو null إن لم يخرج شيء بدأه */
export async function keepBegun(a: Admin, p: any, def: any, before: any[], after: any[]): Promise<null | (() => Promise<string[]>)> {
  if (!(def.stages || []).some(isSprint)) return null;
  const overrides = await overridesOf(p, def.program_id);
  const next = await sprintsWith(p, def, overrides, after);
  const lost = (await sprintsWith(p, def, overrides, before)).filter((k) => !next.includes(k));
  if (!lost.length) return null;
  const today = new Date(Date.now() + RIYADH_MS).toISOString().slice(0, 10);
  const opens = sprintOpens(def.stages, def.cohort) as Record<string, string>;
  const j: any = await journeyFor(p, { lite: true });
  const keep = lost.filter((k) => (opens[k] && today >= opens[k]) || (j.journey.find((s: any) => s.key === k)?.items || []).some(touchedItem));
  if (!keep.length) return null;
  return async () => {
    must(await db.from('participant_stage_overrides').upsert(keep.map((k) => ({
      participant_id: p.id, program_id: def.program_id, stage_key: k, action: 'include', note: 'بقي في رحلته بعد تغيير مستواه لأنه بدأه', by_email: a.email, created_at: new Date().toISOString(),
    })), { onConflict: 'participant_id,program_id,stage_key' }));
    return keep.map((k) => def.stages.find((s: any) => s.key === k)?.title_ar || k);
  };
}
