// ════════════════════════════════════════════════════════════════
// حماية التكرار (اعتمدها المالك 2026-11-30): كشف «قد يكون مكررًا» للإدارة وحدها، والدمج، و«ليس مكررًا»
// ════════════════════════════════════════════════════════════════
// الكشف يُحسب عند القراءة (duplicatePeers في phone-key.js بـnameKey نفسه الذي يحذّر به الإضافة والاستيراد)، فلا عمود ولا ترحيل،
// ويشمل التسجيل الذاتي برابط الدعوة دون أن يُمنع المشارك أو يُبلَّغ بشيء.
// «ليس مكررًا» سطر تدقيق (participant.not-duplicate، المعرّف مفتاح الزوج) يُقرأ هنا فيُسقط الزوج.
// الدمج لا يحذف صفًا: نسخة احتياطية في سطر التدقيق أولًا، ثم نقل ما ليس للمُبقى عليه مثله وحده، ثم أرشفة الآخر بمسار الحالة القائم.
import { allFor, audit, db, Fail, must } from './core.ts';
import { listed } from './counting.ts';
import { followMerged } from './followups.ts';
import { pickCohort } from './logic.js';
import { dupPairKey, duplicatePeers, nameKey } from './phone-key.js';
import { changeStatus, requireWrite, type Admin } from './admin.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);
export const DUP_DISMISS_ACTION = 'participant.not-duplicate';
export const DUP_REASON_MIN = 5;

// ما يُنقل عند الدمج: الجدول ومفتاح البند فيه (المفتاح الأساسي participant_id ومعه البند)
export const MERGE_TABLES = [
  { table: 'handbook_progress', key: 'module_id' },
  { table: 'reading_progress', key: 'module_id' },
  { table: 'participant_requirements', key: 'requirement_id' },
] as const;

export async function dismissedPairs(): Promise<Set<string>> {
  const { data, error } = await db.from('audit_log').select('entity_id').eq('action', DUP_DISMISS_ACTION).order('created_at', { ascending: false }).limit(20000);
  if (error) { console.error('dup dismissed:', error); return new Set(); }
  return new Set(((data || []) as any[]).map((r) => String(r.entity_id)));
}

// خريطة المعرّف إلى نظرائه المشتبه بهم، بدفعة كل مشارك بالقاعدة التي تحكم رحلته (pickCohort). تعذّر القراءة: خريطة فارغة لا خطأ
export async function suspectedDuplicates(): Promise<Map<string, string[]>> {
  try {
    const rows = (must(await listed(db.from('participants').select('id, full_name, organization_id, status, is_demo')).limit(5000)) ?? []) as any[];
    const ids = rows.map((r) => r.id);
    const [cohorts, enr, dismissed] = await Promise.all([
      db.from('cohorts').select('id, name, status, is_default, organization_id, starts_on, created_at').then((r: any) => (r.data || []) as any[]),
      allFor(ids, () => db.from('enrollments').select('participant_id, cohort_id, status, created_at').order('participant_id').order('cohort_id')).catch(() => [] as any[]),
      dismissedPairs(),
    ]);
    const enrBy = new Map<string, any[]>();
    for (const e of enr as any[]) { if (!enrBy.has(e.participant_id)) enrBy.set(e.participant_id, []); enrBy.get(e.participant_id)!.push(e); }
    const withCohort = rows.map((r) => ({ ...r, cohort_id: pickCohort({ enrollments: enrBy.get(r.id) || [], cohorts, organizationId: r.organization_id || null }).cohort?.id || null }));
    return duplicatePeers(withCohort, dismissed);
  } catch (e) {
    console.error('suspected duplicates:', e);
    return new Map();
  }
}

// عدد الحسابات المشتبه بها لصفحة الصحة
export async function duplicateCount() {
  return (await suspectedDuplicates()).size;
}

async function pair(b: Body) {
  const keep = String(b.keep_id || ''), other = String(b.other_id || '');
  if (!isUuid(keep) || !isUuid(other) || keep === other) throw new Fail('اختر الحسابين');
  // counting-exempt: حسابان اختارهما المدير من قائمته
  const rows = (must(await db.from('participants').select('*').in('id', [keep, other])) ?? []) as any[];
  const k = rows.find((r) => r.id === keep), o = rows.find((r) => r.id === other);
  if (!k || !o) throw new Fail('أحد الحسابين غير موجود', 404);
  if (nameKey(k.full_name) !== nameKey(o.full_name) || (k.organization_id || null) !== (o.organization_id || null)) throw new Fail('الحسابان ليسا بالاسم نفسه في الجهة نفسها', 400, 'not_lookalike');
  return { k, o };
}

export async function dismissDuplicate(a: Admin, b: Body) {
  requireWrite(a);
  const { k, o } = await pair(b);
  await audit('admin', a.email, DUP_DISMISS_ACTION, 'participants', dupPairKey(k.id, o.id), null, { ids: [k.id, o.id], ...(b.reason ? { reason: String(b.reason).slice(0, 500) } : {}) });
  return { success: true };
}

async function mergeStarted(other: string, keep: string) {
  const rows = (must(await db.from('audit_log').select('after').eq('action', 'participant.merge-backup').eq('entity_id', other)) ?? []) as any[];
  return rows.some((r) => r?.after?.keep === keep);
}

export async function mergeDuplicate(a: Admin, b: Body) {
  requireWrite(a);
  const reason = String(b.reason || '').trim().slice(0, 500);
  if (reason.length < DUP_REASON_MIN) throw new Fail('اكتب سبب الدمج', 400, 'reason');
  const { k, o } = await pair(b);
  // إعادة دمج تعثّر بعد الأرشفة وقبل وسم merged_into: الآخر مؤرشف بلا وسم وله نسخة دمج احتياطية إلى الباقي نفسه، فتُكمَل المحاولة
  if (['withdrawn', 'suspended'].includes(o.status) && (o.merged_into || !(await mergeStarted(o.id, k.id)))) throw new Fail('الحساب الآخر مؤرشف أصلًا', 409, 'already_archived');
  if (['withdrawn', 'suspended'].includes(k.status)) throw new Fail('الحساب الباقي منسحب أو موقوف؛ اختر الحساب النشط ليبقى', 409, 'keep_archived');
  // النسخة الاحتياطية قبل أي كتابة: الحسابان وكل صف يمسه الدمج، في سطر تدقيق يرمي إن تعذّر فلا يكتمل شيء
  const backup: Record<string, any> = { participants: [k, o] };
  const plan: { table: string; key: string; move: string[]; kept: number }[] = [];
  for (const t of MERGE_TABLES) {
    const [mine, theirs] = await Promise.all([
      db.from(t.table).select('*').eq('participant_id', k.id).then((r: any) => must(r) ?? []),
      db.from(t.table).select('*').eq('participant_id', o.id).then((r: any) => must(r) ?? []),
    ]) as [any[], any[]];
    backup[t.table] = theirs;
    const has = new Set(mine.map((r) => String(r[t.key])));
    const move = theirs.map((r) => String(r[t.key])).filter((x) => !has.has(x));
    plan.push({ table: t.table, key: t.key, move, kept: theirs.length - move.length });
  }
  await audit('admin', a.email, 'participant.merge-backup', 'participants', o.id, backup, { keep: k.id });
  // D20 يُحكم قبل النقل: من فتح بابًا في حسابه الآخر لا يُرد مقعده لأن صفوفه نُقلت
  const seatReturn = !(backup.handbook_progress as any[]).length;
  const moved: Record<string, number> = {}, left: Record<string, number> = {};
  try {
    for (const p of plan) {
      // نقل لا حذف: يتغير صاحب الصف إلى المُبقى عليه، وما له مثله يبقى على الآخر كما هو
      moved[p.table] = 0;
      for (const item of p.move) { must(await db.from(p.table).update({ participant_id: k.id }).eq('participant_id', o.id).eq(p.key, item)); moved[p.table]++; }
      left[p.table] = p.kept;
    }
    await followMerged(o.id, k.id);
    await changeStatus(a, { participant_id: o.id, status: 'withdrawn', reason: `دمج مكرر: ${reason}` }, { notify: false, seatReturn });
    // المدموج في غيره يُعلَّم بالباقي (merged_into، ترحيل 20261209100000): يبقى في القوائم التشغيلية بشارته، ويخرج من أرقام الجهة وتصديرها
    must(await db.from('participants').update({ merged_into: k.id }).eq('id', o.id));
  } catch (e) {
    // دمج لم يكتمل: يُسجَّل ما نُقل فيظهر في السجل، وإعادة المحاولة آمنة (يُنقل ما بقي وحده)
    await audit('admin', a.email, 'participant.merge-failed', 'participants', o.id, null, { keep: k.id, reason, moved, error: String((e as any)?.message || e).slice(0, 300) }).catch((x: unknown) => console.error('merge-failed audit:', x));
    throw e;
  }
  await audit('admin', a.email, 'participant.merge', 'participants', k.id, null, { keep: k.id, archived: o.id, reason, moved, left_on_archived: left });
  return { success: true, keep: k.id, archived: o.id, moved, left_on_archived: left };
}
