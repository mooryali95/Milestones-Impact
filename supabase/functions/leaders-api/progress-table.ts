// ════════════════════════════════════════════════════════════════
// admin.progress-table: جدول التقدم الموحد لأعضاء دفعة (تصور جدول التقدم، المرحلة 1، اعتمده المالك 2026-12-13)
// ════════════════════════════════════════════════════════════════
// الصفوف من مصادرها القائمة لا من حساب ثانٍ: cohortRoster (صفوف «المتابعة» في ملف الدفعة، بقراءات مجمعة للدفعة كلها)،
// وinitiativeRowsFor (حساب قائمة المبادرات نفسه لمعرّفات الدفعة، بقراءات in (...))، وenrichPage (الجاهزية الحية والاكتمال
// كما في القائمة). الحقول المشتقة تُحسب للدفعة كلها حين تطلبها تصفية أو تنزيل (الخيار أ)، وإلا للصفحة وحدها، والزمن يُسجَّل.
// الصلاحية: قراءة لكل حساب إدارة كـ admin.cohort-journey، والبريد والجوال في التنزيل للكاتب وحده (contactFor).
import { allFor, audit, db, Fail } from './core.ts';
import { cohortRoster, COHORT_JOURNEY_MAX } from './coordinator.ts';
import { enrichPage, initiativeRowsFor } from './initiative-list.ts';
import { capstoneSettingsMany } from './programs.ts';
import { capstoneConfig } from './capstone.js';
import { approvalOf, PLACEMENT_COLS, trackKey } from './logic.js';
import { markProvisional } from './labels.js';
import { displayTitles } from './profiles.ts';
import { contactFor, type Admin } from './admin.ts';
import { readinessChecksFor } from './capstone.ts';
import { cachedScope } from './list-cache.ts';
import { cleanQuery, cursorOf, matcher, needsDerived, offsetOf, presetCounts, PROGRESS_PER, progressRow, sortProgress, withDerived } from './progress-table.js';
import { peopleAr } from './count-ar.js';

type Body = Record<string, any>;
type Row = Record<string, any>;
export const PROGRESS_EXPORT_CAP = COHORT_JOURNEY_MAX;
const ENRICH_CHUNK = 200;

// المسار المعروض لكل عضو: مفتاحه من مستويات تسكينه (trackKey) واسمه المعروض (displayTitles)، كما في لوحة الجهة. قراءة واحدة
async function tracksFor(ids: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  if (!ids.length) return out;
  try {
    const [rows, shown] = await Promise.all([
      allFor(ids, () => db.from('placements').select(`participant_id, ${PLACEMENT_COLS}`).order('participant_id')),
      displayTitles(),
    ]);
    const by = new Map<string, Row[]>();
    for (const x of rows as Row[]) (by.get(x.participant_id) || by.set(x.participant_id, []).get(x.participant_id)!).push(x);
    for (const id of ids) {
      const { levels, provisional } = approvalOf(by.get(id));
      const k = by.has(id) ? trackKey(levels) : null;
      out.set(id, k ? markProvisional(shown[k]?.ar || '', provisional) || null : null);
    }
  } catch (e) { console.error('progress table tracks:', (e as Error)?.message || e); }
  return out;
}

// حد الجاهزية لبرنامج كل عضو (capstoneSettingsMany بدفعته المعروفة)، وتعذّره: الحد الافتراضي
async function readyMinFor(ids: string[], cohort: any): Promise<Map<string, number>> {
  const fallback = capstoneConfig(null).ready_min;
  const out = new Map<string, number>(ids.map((id) => [id, fallback]));
  try {
    const many = await capstoneSettingsMany(ids.map((id) => ({ id })), new Map(ids.map((id) => [id, cohort])));
    for (const [id, cfg] of many) out.set(id, capstoneConfig(cfg).ready_min);
  } catch (e) { console.error('progress table ready_min:', (e as Error)?.message || e); }
  return out;
}

// الإثراء بدفعات (كالتنزيل في القائمة): القراءات in (...) لكل دفعة، والبناء الحي بسقف التزامن القائم في docFactsFor
async function enrich(rows: Row[], inits: Map<string, Row>, readyMin: Map<string, number>): Promise<Row[]> {
  const page = rows.map((r) => inits.get(r.participant_id)).filter(Boolean) as Row[];
  const got = new Map<string, Row>();
  for (let i = 0; i < page.length; i += ENRICH_CHUNK) for (const x of await enrichPage(page.slice(i, i + ENRICH_CHUNK))) got.set(x.participant_id, x);
  return rows.map((r) => withDerived(r, got.get(r.participant_id) || null, readyMin.get(r.participant_id) ?? capstoneConfig(null).ready_min));
}

// أساس الدفعة (الأعضاء وصفوف المبادرات والمسارات وحد الجاهزية) يُحسب مرة ويُقرأ منه كل تغيير تصفية أو ترتيب أو صفحة
// LIST_CACHE_MS (list-cache.ts): ذاكرة النسخة وحدها، تُفرغ مع أي كتابة تصلها وبطلب fresh من الشاشة بعد كتابتها،
// والتنزيل يحسب من القاعدة دائمًا. الفشل (دفعة غير موجودة أو أكبر من الحد) لا يُحفظ
type Base = { cohort: any; members: Row[]; inits: Map<string, Row>; readyMin: Map<string, number>; rows: Row[]; stamp: number };
async function baseOf(cohortId: string): Promise<Base> {
  const r = await cohortRoster(cohortId);
  if (!r) throw new Fail('الدفعة غير موجودة', 404);
  if ('over' in r) throw new Fail(`الدفعة أكبر من أن يُحسب جدولها هنا (${peopleAr(r.over)}، والحد ${COHORT_JOURNEY_MAX})`, 413);
  const members = (r.roster || []) as Row[];
  const ids = members.map((m) => m.id as string);
  const [initRows, tracks, readyMin] = await Promise.all([initiativeRowsFor(ids), tracksFor(ids), readyMinFor(ids, r.cohort)]);
  const inits = new Map((initRows as Row[]).map((x) => [x.participant_id, x]));
  const rows: Row[] = members.map((m) => progressRow({ member: m, init: inits.get(m.id) || null, trackTitle: tracks.get(m.id) ?? null }));
  return { cohort: r.cohort, members, inits, readyMin, rows, stamp: Date.now() };
}

export async function adminProgressTable(a: Admin, b: Body) {
  const t0 = Date.now();
  const cohortId = String(b.cohort_id || '');
  if (!cohortId) throw new Fail('حدد الدفعة', 400);
  const all = !!b.export;
  const fresh = all || !!b.fresh;
  const base = await cachedScope(`progress:${cohortId}`, () => baseOf(cohortId), { fresh });
  const { members, inits, readyMin } = base;
  const ids = members.map((m) => m.id as string);
  const r = { cohort: base.cohort };
  const tBase = Date.now();
  const q = cleanQuery(b);
  const derived = all || needsDerived(q);
  // المشتق للدفعة كلها يُحفظ مع أساسه (stamp): التصفية التالية به لا تعيد بناء الجاهزية الحية. ودفعة تسعها دفعة إثراء واحدة
  // تُثرى كلها مرة ولو لم تطلبه التصفية، فصفحاتها تُقرأ من المحفوظ. counts يبقى على derived كما كان (ما لم يُطلب لا يُعدّ)
  const whole = derived || members.length <= ENRICH_CHUNK;
  const full: Row[] | null = whole ? await cachedScope(`progress-derived:${cohortId}:${base.stamp}`, () => enrich(base.rows, inits, readyMin), { fresh }) : null;
  const rows: Row[] = derived ? full! : base.rows;
  const now = Date.now();
  const counts = presetCounts(rows, derived, now);
  const hits = sortProgress(rows.filter(matcher(q, now)), q.sort);
  const from = all ? 0 : offsetOf(b.cursor);
  let out = all ? hits.slice(0, PROGRESS_EXPORT_CAP) : hits.slice(from, from + PROGRESS_PER);
  if (!derived) {
    if (full) { const by = new Map(full.map((x) => [x.participant_id, x])); out = out.map((x) => by.get(x.participant_id) || x); }
    else out = await enrich(out, inits, readyMin);
  }
  const next = !all && from + PROGRESS_PER < hits.length ? cursorOf(from + PROGRESS_PER) : null;
  const timing = { total_ms: Date.now() - t0, base_ms: tBase - t0, derived_ms: Date.now() - tBase };
  console.log(JSON.stringify({ at: 'progress-table', cohort: cohortId, members: ids.length, derived, export: all, hits: hits.length, ...timing }));
  if (all) {
    const byId = new Map(members.map((m) => [m.id, m]));
    out = contactFor(a, out.map((x) => ({ ...x, email: byId.get(x.participant_id)?.email || null, phone: byId.get(x.participant_id)?.phone || null })));
    await audit('admin', a.email, 'progress-table.export', 'cohorts', cohortId, null, { filters: Object.fromEntries(Object.entries(q)), count: out.length });
  }
  return {
    success: true, cohort: { id: cohortId, name: r.cohort?.name || null }, rows: out, total: hits.length, members: members.length,
    per: PROGRESS_PER, next_cursor: next, counts, derived, query: q, timing,
  };
}

// admin.progress-readiness: الفحوص المفتوحة لعضو واحد عند نقر خلية الجاهزية (تصور جدول التقدم، اعتمده المالك 2026-12-13).
// تُحسب عند الطلب من readinessChecksFor (build وsubmitTasks نفسيهما)، لا في الجدول. الصلاحية كـ admin.progress-table: قراءة
// لكل حساب إدارة، ولا تكتب، وزمنها يُسجَّل كسطر الجدول
export async function adminProgressReadiness(_a: Admin, b: Body) {
  const t0 = Date.now();
  const id = String(b.participant_id || '');
  if (!id) throw new Fail('حدد المشارك', 400);
  const r = await readinessChecksFor(id);
  // optional-exempt: required هنا ما يمنع إرسال الوثيقة من submitTasks، لا عدّ نشاط أو ورشة
  console.log(JSON.stringify({ at: 'progress-readiness', participant: id, required: r.required.length, improve: r.improve.length, total_ms: Date.now() - t0 }));
  return { success: true, ...r };
}
