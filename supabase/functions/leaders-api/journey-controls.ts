// ════════════════════════════════════════════════════════════════
// تحكم الإدارة من تبويب «الرحلة» في ملف المشارك (ملف الرحلة الموحد، المرحلة 6)
// ════════════════════════════════════════════════════════════════
// لا جدول جديد ولا عمود: قراءة واحدة لما يقبل التحكم الآن (طلبات الخبراء، وبطاقة المبادرة، ومحكّمو اللجنة، وطلبات التعديل والرأي
// الثاني بمواعيدها)، وثلاثة أفعال كتابة كلها بسبب مكتوب ومسجّل في السجل على المشارك نفسه (entity_id = المشارك) فيظهر في سجل رحلته:
//  - admin.due-extend: تمديد موعد لبند يحمل موعده لهذا المشارك وحده (due_date في الجداول الثلاثة القائمة)
//  - admin.journey-judge: إعادة محكّم إلى المجمع أو إسناد محكّم بعينه، بالفعلين القائمين (PN.release وadminPanelAssign)
// وتغيير الخبير وإسناد البطاقة إلى الفريق بالفعلين القائمين نفسيهما (admin.expert-reassign، admin.card-action) من الواجهة.
// تمديد موعد مرحلة أو متطلب لمشارك واحد يحتاج ترحيلًا (لا موعد مخزّنًا لكل مشارك)، فلا يُبنى هنا.
import { audit, db, Fail } from './core.ts';
import { cardActionBlock, requireWrite, type Admin } from './admin.ts';
import { DUE_EXTEND_KINDS, dueExtendBlock, JC_REASON_MIN } from './journey-controls.js';
import { itemDue, PANEL_DEFAULTS } from './panel.js';

type Body = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (x: unknown) => typeof x === 'string' && UUID.test(x);
const rows = (r: any) => (r?.error ? [] : (r?.data || [])) as any[];
const reasonOf = (b: Body) => String(b.reason || '').trim();

// الجداول التي تحمل موعدًا لكل مشارك، وحالة «المفتوح» في كل منها
const DUE_TABLES: Record<string, { table: string; open: string; ts: boolean }> = {
  second: { table: 'capstone_second_opinions', open: 'open', ts: false },
  panel: { table: 'panel_assignments', open: 'assigned', ts: true },
};

// journey-guard: أسماء من أُسند إليه فعلًا (طلب خبير أو محكّم أو رأي ثانٍ) للعرض في ملف المشارك، لا اختيار ولا صلاحية
async function names(ids: string[]) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return new Map<string, string>();
  const r = await db.from('experts').select('id, full_name').in('id', list);
  return new Map(rows(r).map((e: any) => [e.id, e.full_name]));
}

/** admin.journey-controls {participant_id}: ما يقبل التحكم الآن. قراءة فقط، وما تعذّرت قراءته يعود فارغًا */
export async function controls(b: Body) {
  if (!isUuid(b.participant_id)) throw new Fail('بيانات ناقصة');
  const pid = String(b.participant_id);
  const [reqs, subs, panel, seconds, items] = await Promise.all([
    db.from('expert_requests').select('id, role, status, expert_id, updated_at').eq('participant_id', pid).in('status', ['open', 'offered', 'unmatched', 'accepted']),
    db.from('model_submissions').select('id, participant_id, model_id, status, submitted_at, learning_models(key)').eq('participant_id', pid).eq('status', 'submitted'),
    db.from('panel_assignments').select('id, cohort_id, version_id, expert_id, status, due_date').eq('participant_id', pid).eq('status', 'assigned'),
    db.from('capstone_second_opinions').select('id, status, due_date, expert_id').eq('participant_id', pid).eq('status', 'open'),
    // دفعة اللجنة ولو لم يبق محكّم قائم (أُعيد آخرهم): يبقى «أسند محكّمًا» ظاهرًا لمن له بند لجنة
    db.from('panel_assignments').select('cohort_id, created_at').eq('participant_id', pid).order('created_at', { ascending: false }).limit(1),
  ].map((q: any) => q.then((r: any) => r, () => ({ data: [] }))));
  const nm = await names([...rows(reqs), ...rows(panel), ...rows(seconds)].map((x: any) => x.expert_id));
  const card = rows(subs).find((s: any) => s?.learning_models?.key === 'initiative-charter') || null;
  return {
    success: true,
    advisors: rows(reqs).map((r: any) => ({ id: r.id, role: r.role, status: r.status, expert: nm.get(r.expert_id) || null, changeable: r.status !== 'accepted' })),
    card: card ? { id: card.id, submitted_at: card.submitted_at, block: cardActionBlock(card, 'reassign', 'x'.repeat(JC_REASON_MIN)) } : null,
    panel_cohort: rows(panel)[0]?.cohort_id || rows(items)[0]?.cohort_id || null,
    judges: rows(panel).map((x: any) => ({ id: x.id, cohort_id: x.cohort_id, expert: nm.get(x.expert_id) || null, due_date: x.due_date })),
    dues: [
      ...rows(seconds).map((x: any) => ({ kind: 'second', id: x.id, due_date: x.due_date, expert: nm.get(x.expert_id) || null })),
      ...rows(panel).map((x: any) => ({ kind: 'panel', id: x.id, due_date: x.due_date, expert: nm.get(x.expert_id) || null })),
    ],
  };
}

/** admin.due-extend {participant_id, kind, id, due_date, reason}: يمدّ موعد بند مفتوح لهذا المشارك وحده، ولا يُرجعه */
export async function dueExtend(a: Admin, b: Body) {
  requireWrite(a);
  if (!isUuid(b.participant_id) || !isUuid(b.id) || !DUE_EXTEND_KINDS.includes(String(b.kind))) throw new Fail('بيانات ناقصة');
  const t = DUE_TABLES[String(b.kind)];
  const cols = t.ts ? 'id, participant_id, status, due_date, version_id, expert_id' : 'id, participant_id, status, due_date';
  const row = (await db.from(t.table).select(cols).eq('id', String(b.id)).maybeSingle()).data as any;
  if (!row || row.participant_id !== b.participant_id) throw new Fail('البند غير موجود', 404);
  if (row.status !== t.open) throw new Fail('البند ليس مفتوحًا، فلا موعد يُمدّ', 409, 'not_open');
  const why = dueExtendBlock(row.due_date, String(b.due_date || ''), reasonOf(b));
  if (why) throw new Fail(why, 400, 'invalid');
  const before = row.due_date ?? null;
  const next = t.ts ? `${b.due_date}T23:59:59+03:00` : String(b.due_date);
  // سلّم اللجنة يحسب نهاية البند من أقرب موعد بين إسناداته (itemDue) ثم المهلة الإضافية، فلا يُمدّ محكّم إلى ما بعدها
  // وإلا أُغلق البند أو أُعيد إلى المقرّر الواحد قبل موعده الجديد والتمديد لا أثر له
  if (t.ts && row.version_id) {
    const others = rows(await db.from('panel_assignments').select('id, due_date, status, settings_snapshot').eq('version_id', row.version_id))
      .filter((x: any) => x.id !== row.id);
    const due = itemDue(others);
    if (Number.isFinite(due)) {
      const grace = Number(others[0]?.settings_snapshot?.grace_days ?? PANEL_DEFAULTS.grace_days) * 864e5;
      const cap = due + grace;
      if (Date.parse(next) > cap) {
        const last = new Date(cap + 3 * 3600e3).toISOString().slice(0, 10);
        throw new Fail(`لا يتجاوز موعد هذا المحكّم نهاية تحكيم البند (${last})، وإلا أُغلق البند قبله`, 400, 'invalid');
      }
    }
  }
  // يُحدَّث إن بقي البند مفتوحًا وموعده كما قُرئ، فلا يمضي تمديد على بند أُغلق ولا يُرجع تمديدٌ متزامن موعدًا أبعد
  let q: any = db.from(t.table).update({ due_date: next }).eq('id', row.id).eq('status', t.open);
  q = before == null ? q.is('due_date', null) : q.eq('due_date', before);
  const { data: hit, error } = await q.select('id');
  if (error) throw new Fail('تعذّر حفظ الموعد الآن', 503, 'busy');
  if ((hit || []).length !== 1) throw new Fail('تغيّر البند قبل الحفظ (أُغلق أو مُدّد). حدّث الصفحة وأعد المحاولة', 409, 'not_open');
  await audit('admin', a.email, 'due.extend', 'participants', row.participant_id,
    { kind: b.kind, id: row.id, due_date: before }, { kind: b.kind, id: row.id, due_date: next, reason: reasonOf(b).slice(0, 300) });
  // المحكّم يرى موعده في إشعاره: يُحدَّث في مكانه بالموعد الجديد (تعذّره لا يُفشل التمديد)
  if (t.ts) { const PN = await import('./panel.ts'); await PN.dueChanged(row.id, row.expert_id, row.participant_id, next); }
  return { success: true, due_date: next };
}

/** admin.journey-judge {participant_id, op: release|assign, id|expert_id, reason}: تغيير محكّم من ملفه، بالفعلين القائمين وسبب مسجّل */
export async function journeyJudge(a: Admin, b: Body) {
  requireWrite(a);
  const reason = reasonOf(b);
  if (!isUuid(b.participant_id)) throw new Fail('بيانات ناقصة');
  if (reason.length < JC_REASON_MIN) throw new Fail('اكتب السبب (عشرة أحرف على الأقل)', 400, 'reason');
  const pid = String(b.participant_id);
  const PN = await import('./panel.ts');
  if (b.op === 'release') {
    const row = (await db.from('panel_assignments').select('id, participant_id, expert_id, status').eq('id', String(b.id || '')).maybeSingle()).data as any;
    if (!row || row.participant_id !== pid) throw new Fail('الإسناد غير موجود', 404);
    if (!(await PN.release(a.email, 'admin', row.id, 'admin'))) throw new Fail('الإسناد ليس قائمًا (سُلّم أو أُعيد)', 409, 'not_open');
    await audit('admin', a.email, 'panel.judge-change', 'participants', pid, { assignment: row.id, expert_id: row.expert_id }, { op: 'release', reason: reason.slice(0, 300) });
    return { success: true };
  }
  if (b.op === 'assign') {
    if (!isUuid(b.cohort_id) || !isUuid(b.expert_id)) throw new Fail('بيانات ناقصة');
    const { adminPanelAssign } = await import('./panel-admin.ts');
    const out: any = await adminPanelAssign(a, { cohort_id: b.cohort_id, participant_id: pid, mode: 'manual', expert_id: b.expert_id, allow_advisor: b.allow_advisor === true, reason, dry_run: false, dryRun: false });
    if (!out?.assigned) throw new Fail(out?.failed?.[0] || 'تعذّر إسناد المحكّم', 409, 'not_assigned');
    await audit('admin', a.email, 'panel.judge-change', 'participants', pid, null, { op: 'assign', expert_id: b.expert_id, reason: reason.slice(0, 300) });
    return { ...out, success: true };
  }
  throw new Fail('إجراء غير معروف');
}
