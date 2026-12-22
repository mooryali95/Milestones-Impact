// ════════════════════════════════════════════════════════════════
// تحكم الإدارة من تبويب «الرحلة» في ملف المشارك (ملف الرحلة الموحد، المرحلة 6)
// ════════════════════════════════════════════════════════════════
// لا جدول جديد ولا عمود: قراءة واحدة لما يقبل التحكم الآن (طلبات الخبراء، وبطاقة المبادرة، ومحكّمو اللجنة، وطلبات التعديل والرأي
// الثاني بمواعيدها)، وثلاثة أفعال كتابة كلها بسبب مكتوب ومسجّل في السجل على المشارك نفسه (entity_id = المشارك) فيظهر في سجل رحلته:
//  - admin.due-extend: تمديد موعد لبند يحمل موعده لهذا المشارك وحده (due_date في الرأي الثاني والتحكيم وطلب التعديل)، أو
//    موعد مرحلة جارية له (participant_due_extensions، 20261215100000، يقرؤه حساب التأخر بـ effectiveDue)
//  - admin.journey-judge: إعادة محكّم إلى المجمع أو إسناد محكّم بعينه، بالفعلين القائمين (PN.release وadminPanelAssign)
// وتغيير الخبير وإسناد البطاقة إلى الفريق بالفعلين القائمين نفسيهما (admin.expert-reassign، admin.card-action) من الواجهة.
// والترحيل قد لا يكون مطبّقًا بعد: غياب الجدول يُقرأ «لا تمديد»، والكتابة ترد برسالة بلا أثر (missingTable).
import { audit, db, Fail } from './core.ts';
import { cardActionBlock, requireWrite, type Admin } from './admin.ts';
import { DUE_EXTEND_KINDS, dueExtendBlock, JC_REASON_MIN } from './journey-controls.js';
import { itemDue, PANEL_DEFAULTS } from './panel.js';
import { DUE_EXT_TABLE, effectiveDue, missingTable } from './due-extensions.js';
import { JOURNEY_DUE_EXT_AR as DX } from './labels.js';
import { localDay } from './org-sponsor.js';
import { isSprint } from './sprint.js';

type Body = Record<string, any>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (x: unknown) => typeof x === 'string' && UUID.test(x);
const rows = (r: any) => (r?.error ? [] : (r?.data || [])) as any[];
const reasonOf = (b: Body) => String(b.reason || '').trim();

// الجداول التي تحمل موعدًا لكل مشارك، وحالة «المفتوح» في كل منها
const DUE_TABLES: Record<string, { table: string; open: string; ts: boolean }> = {
  second: { table: 'capstone_second_opinions', open: 'open', ts: false },
  panel: { table: 'panel_assignments', open: 'assigned', ts: true },
  change: { table: 'capstone_change_requests', open: 'open', ts: false },
};

// مراحل المشارك الجارية بموعد (نافذة من خطة دفعته) من رحلته نفسها (journeyFor)، وموعد كل منها الفعلي بالتمديد إن وُجد
// مصدر الرحلة قابل للاستبدال في الاختبار وحده (journeyFor الكامل يحتاج تعريف برنامج ودفعة)
export const stageSource = {
  async journey(pid: string): Promise<{ p: any; j: any }> {
    const p = (await db.from('participants').select('*').eq('id', pid).maybeSingle()).data as any;
    if (!p) return { p: null, j: null };
    const { journeyFor } = await import('./participant.ts');
    return { p, j: await journeyFor(p, { lite: true }) };
  },
};
const EXTENDABLE = new Set(['active', 'available', 'locked']);
async function stageDues(pid: string) {
  const { p, j } = await stageSource.journey(pid);
  if (!p) return { p: null, def: null, list: [] as any[] };
  const today = localDay() as string;
  const list = ((j?.journey || []) as any[])
    // الجارية وحدها: مفتوحة الآن (active/available)، أو مقفلة وقد بدأت نافذتها (قرار المالك 2026-12-18: تمديد موعد مرحلة أُقفلت
    // بانقضاء موعدها يعيد فتحها)، وبدأت نافذتها، فلا يُمدّ موعد مرحلة لم تبدأ ولا منجزة (stageExtend يقرأ القائمة نفسها)
    .filter((s: any) => s.window?.to && EXTENDABLE.has(s.status) && (!s.window.from || String(s.window.from).slice(0, 10) <= today)
      && s.lane !== 'track' && s.lane !== 'service')
    .map((s: any) => ({ key: s.key, title: s.title_ar || s.key, base: String(s.window.to).slice(0, 10), due_ext: s.due_ext || null, due_date: effectiveDue(s.window.to, s.due_ext) }));
  return { p, def: j?.def || null, list };
}

// قابل للاستبدال في الاختبار وحده كمصدر الرحلة. تعريف الدفعة كما يقرؤه admin.stage-override نفسه (journeyDefinition)، فما يُعرض يُقبل
export const sprintSource = {
  async list(pid: string): Promise<{ key: string; title_ar: string }[]> {
    const p = (await db.from('participants').select('id, organization_id').eq('id', pid).maybeSingle()).data as any;
    if (!p) return [];
    const { journeyDefinition } = await import('./programs.ts');
    const def = await journeyDefinition(p);
    return ((def?.stages || []) as any[]).filter((s) => s.active !== false && isSprint(s)).map((s) => ({ key: s.key, title_ar: s.title_ar || s.key }));
  },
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
  const [reqs, subs, panel, seconds, items, changes] = await Promise.all([
    db.from('expert_requests').select('id, role, status, expert_id, updated_at').eq('participant_id', pid).in('status', ['open', 'offered', 'unmatched', 'accepted']),
    db.from('model_submissions').select('id, participant_id, model_id, status, submitted_at, learning_models(key)').eq('participant_id', pid).eq('status', 'submitted'),
    db.from('panel_assignments').select('id, cohort_id, version_id, expert_id, status, due_date').eq('participant_id', pid).eq('status', 'assigned'),
    db.from('capstone_second_opinions').select('id, status, due_date, expert_id').eq('participant_id', pid).eq('status', 'open'),
    // دفعة اللجنة ولو لم يبق محكّم قائم (أُعيد آخرهم): يبقى «أسند محكّمًا» ظاهرًا لمن له بند لجنة
    db.from('panel_assignments').select('cohort_id, created_at').eq('participant_id', pid).order('created_at', { ascending: false }).limit(1),
    db.from('capstone_change_requests').select('id, status, due_date').eq('participant_id', pid).eq('status', 'open'),
  ].map((q: any) => q.then((r: any) => r, () => ({ data: [] }))));
  // مواعيد المراحل من رحلته: تعذّرها لا يُسقط بقية التحكم
  const stages = await stageDues(pid).then((r) => r.list, (e) => { console.error('journey-controls stages', pid, e); return [] as any[]; });
  // السبرنتات كلها في نسخة برنامج دفعته (المثبتة)، فيُعرض ما ليس في رحلته منها ولا يُعرض ما في المسودة وحدها
  const sprints = await sprintSource.list(pid).catch((e) => { console.error('journey-controls sprints', pid, e); return [] as any[]; });
  const nm = await names([...rows(reqs), ...rows(panel), ...rows(seconds)].map((x: any) => x.expert_id));
  const card = rows(subs).find((s: any) => s?.learning_models?.key === 'initiative-charter') || null;
  return {
    success: true,
    sprints,
    advisors: rows(reqs).map((r: any) => ({ id: r.id, role: r.role, status: r.status, expert: nm.get(r.expert_id) || null, changeable: r.status !== 'accepted' })),
    card: card ? { id: card.id, submitted_at: card.submitted_at, block: cardActionBlock(card, 'reassign', 'x'.repeat(JC_REASON_MIN)) } : null,
    panel_cohort: rows(panel)[0]?.cohort_id || rows(items)[0]?.cohort_id || null,
    judges: rows(panel).map((x: any) => ({ id: x.id, cohort_id: x.cohort_id, expert: nm.get(x.expert_id) || null, due_date: x.due_date })),
    dues: [
      ...rows(seconds).map((x: any) => ({ kind: 'second', id: x.id, due_date: x.due_date, expert: nm.get(x.expert_id) || null })),
      ...rows(panel).map((x: any) => ({ kind: 'panel', id: x.id, due_date: x.due_date, expert: nm.get(x.expert_id) || null })),
      ...rows(changes).map((x: any) => ({ kind: 'change', id: x.id, due_date: x.due_date, expert: null })),
      ...stages.map((x: any) => ({ kind: 'stage', id: x.key, title: x.title, due_date: x.due_date, extended: !!x.due_ext && x.due_date !== x.base, expert: null })),
    ],
  };
}

/** admin.due-extend {participant_id, kind, id, due_date, reason}: يمدّ موعد بند مفتوح لهذا المشارك وحده، ولا يُرجعه */
export async function dueExtend(a: Admin, b: Body) {
  requireWrite(a);
  if (!isUuid(b.participant_id) || !DUE_EXTEND_KINDS.includes(String(b.kind))) throw new Fail('بيانات ناقصة');
  if (b.kind === 'stage') return stageExtend(a, b);
  if (!isUuid(b.id)) throw new Fail('بيانات ناقصة');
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
  // قيد طلب التعديل قبل الترحيل 20261215100000 يمنع تغيير موعده (55000): رسالة صادقة بلا أثر
  if (error && b.kind === 'change' && String(error.code) === '55000') throw new Fail(DX.changeLocked, 409, 'not_ready');
  if (error) throw new Fail('تعذّر حفظ الموعد الآن', 503, 'busy');
  if ((hit || []).length !== 1) throw new Fail('تغيّر البند قبل الحفظ (أُغلق أو مُدّد). حدّث الصفحة وأعد المحاولة', 409, 'not_open');
  await audit('admin', a.email, 'due.extend', 'participants', row.participant_id,
    { kind: b.kind, id: row.id, due_date: before }, { kind: b.kind, id: row.id, due_date: next, reason: reasonOf(b).slice(0, 300) });
  // المحكّم يرى موعده في إشعاره: يُحدَّث في مكانه بالموعد الجديد (تعذّره لا يُفشل التمديد)
  if (t.ts) { const PN = await import('./panel.ts'); await PN.dueChanged(row.id, row.expert_id, row.participant_id, next); }
  return { success: true, due_date: next };
}

// تمديد موعد مرحلة جارية لهذا المشارك: صف واحد لكل مشارك وبرنامج ومرحلة (requirement_code فارغ)، يُقرأ بدل نهاية النافذة
// إن كان أبعد (effectiveDue في خريطة الرحلة). الموعد الجديد بعد اليوم وبعد الموعد الفعلي الحالي، ولا يُرجع تمديدًا قائمًا
async function stageExtend(a: Admin, b: Body) {
  const key = String(b.id || b.stage_key || '');
  if (!key || key.length > 100) throw new Fail('بيانات ناقصة');
  const pid = String(b.participant_id);
  const { p, def, list } = await stageDues(pid);
  if (!p) throw new Fail('المشارك غير موجود', 404);
  const st = list.find((x: any) => x.key === key);
  if (!st || !def?.program_id) throw new Fail(DX.notStage, 409, 'not_open');
  const why = dueExtendBlock(st.due_date, String(b.due_date || ''), reasonOf(b));
  if (why) throw new Fail(why, 400, 'invalid');
  const next = String(b.due_date);
  const reason = reasonOf(b).slice(0, 1000);
  const keyOf = { participant_id: pid, program_id: def.program_id, stage_key: key };
  const cur = await db.from(DUE_EXT_TABLE).select('due_until').eq('participant_id', pid).eq('program_id', def.program_id).eq('stage_key', key).eq('requirement_code', '').maybeSingle();
  if (cur.error && missingTable(cur.error)) throw new Fail(DX.pending, 409, 'not_ready');
  if (cur.error) throw new Fail('تعذّر حفظ الموعد الآن', 503, 'busy');
  const row = { due_until: next, note: reason, by_email: a.email, created_at: new Date().toISOString() };
  let res: any;
  if (cur.data) {
    // يُحدَّث إن بقي التمديد كما قُرئ، فلا يُرجع تمديدٌ متزامن موعدًا أبعد
    res = await db.from(DUE_EXT_TABLE).update(row).eq('participant_id', pid).eq('program_id', def.program_id).eq('stage_key', key)
      .eq('requirement_code', '').eq('due_until', (cur.data as any).due_until).select('stage_key');
  } else {
    res = await db.from(DUE_EXT_TABLE).insert({ ...keyOf, requirement_code: '', ...row }).select('stage_key');
  }
  if (res.error && missingTable(res.error)) throw new Fail(DX.pending, 409, 'not_ready');
  if (res.error && String(res.error.code) !== '23505') throw new Fail('تعذّر حفظ الموعد الآن', 503, 'busy');
  if (res.error || (res.data || []).length !== 1) throw new Fail('تغيّر الموعد قبل الحفظ (مُدّد). حدّث الصفحة وأعد المحاولة', 409, 'not_open');
  await audit('admin', a.email, 'due.extend', 'participants', pid,
    { kind: 'stage', stage_key: key, due_date: st.due_date }, { kind: 'stage', stage_key: key, title: st.title, due_date: next, reason: reason.slice(0, 300) });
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
