// تبويب «الرحلة» في صفحة الجهة (بلاغ المالك 2026-12-12: "not having enough compute resources"): رحلة كل عضو بـ journeyFor
// كانت تقرأ نحو أربعين استعلامًا لكل مشارك. في نطاق withBatchedReads تُجمع قراءات الأعضاء ويُشارك المتطابق، فيبقى العدد
// محدودًا بأشكال القراءة لا بعدد المشاركين، والرحلة نفسها حرفًا بحرف
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { db } = await import('./core.ts');
const { journeyFor } = await import('./participant.ts');
const { withBatchedReads, BATCH_CHUNK } = await import('./batch-reads.ts');

type Row = Record<string, any>;
// جداول في الذاكرة: eq وin وis وnot(is null)، وما سواها من المرشحات لا يغيّر النتيجة هنا
function install(tables: Record<string, Row[]>) {
  const reads: string[] = [];
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let head = false, single = false;
    const run = () => {
      reads.push(table);
      const out = (tables[table] || []).filter((r) => filters.every((f) => f(r)));
      if (head) return { data: null, count: out.length, error: null };
      return { data: single ? out[0] ?? null : out, error: null };
    };
    const q: any = new Proxy({}, {
      get: (_t, k: string) => {
        if (k === 'then') return (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad);
        if (k === 'select') return (_c?: string, o?: any) => { if (o?.head) head = true; return q; };
        if (k === 'eq') return (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; };
        if (k === 'in') return (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; };
        if (k === 'is') return (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; };
        if (k === 'not') return (c: string, op: string, v: unknown) => { if (op === 'is' && v === null) filters.push((r) => r[c] != null); return q; };
        if (k === 'maybeSingle' || k === 'single') return () => { single = true; return q; };
        return () => q;
      },
    });
    return q;
  };
  const prev = (db as any).from;
  Object.assign(db as any, { from });
  return { reads, restore: () => { (db as any).from = prev; } };
}

const P = { id: 'p1', full_name: 'سارة', status: 'enrolled', organization_id: null, profile_completed_at: '2026-10-01T08:00:00Z', created_at: '2026-09-30T08:00:00Z' };
const world = () => ({
  participants: [P],
  programs: [{ id: 'prog', is_default: true, name: 'البرنامج', final_eval: null }],
  cohorts: [{ id: 'c1', name: 'الدفعة', is_default: true, organization_id: null, status: 'running', program_id: 'prog', starts_on: '2026-10-01' }],
  // مراحل البرنامج ومتطلباته ومعلمه: بدونها تُبنى رحلة فارغة فلا تقارن المقارنةُ شيئًا
  journey_stages: [
    { program_id: 'prog', key: 'start', sort: 1, title_ar: 'البداية', active: true },
    { program_id: 'prog', key: 'path', sort: 2, title_ar: 'المسار', active: true },
  ],
  stage_requirements: [
    { id: 'r1', program_id: 'prog', stage_key: 'start', code: 'P-INFO', kind: 'auto', sort: 1, title_ar: 'الملف', active: true },
    { id: 'r2', program_id: 'prog', stage_key: 'start', code: 'A-DONE', kind: 'auto', sort: 2, title_ar: 'القياس', active: true },
    { id: 'r3', program_id: 'prog', stage_key: 'path', code: 'AP-OK', kind: 'auto', sort: 1, title_ar: 'اعتماد المسار', active: true },
    { id: 'r4', program_id: 'prog', stage_key: 'path', code: 'P-PROJECT', kind: 'auto', sort: 2, title_ar: 'المبادرة', active: true },
  ],
  program_milestones: [{ id: 'm1', program_id: 'prog', active: true, sort: 1, complete: 'stage', stage_key: 'start', title_ar: 'إتمام البداية' }],
  placements: [
    { participant_id: 'p1', dimension: 'milestone', level: 'L2', approved_at: '2026-10-05T08:00:00Z' },
    { participant_id: 'p1', dimension: 'impact', level: 'L1', approved_at: '2026-10-05T08:00:00Z' },
    { participant_id: 'p1', dimension: 'leadership', level: 'L2', approved_at: '2026-10-05T08:00:00Z' },
  ],
  assessments: [{ id: 'a1', participant_id: 'p1', status: 'submitted', submitted_at: '2026-10-03T08:00:00Z', instruments: { kind: 'baseline' } }],
  cohort_group_members: [{ cohort_id: 'c1', participant_id: 'p1', group_id: 'g1', cohort_groups: { name: 'المجموعة أ' } }],
  handbook_progress: [{ participant_id: 'p1', quiz_score: 4, quiz_total: 5, completed_at: '2026-10-10T08:00:00Z', handbook_modules: { title_ar: 'وحدة' } }],
});

const N = 60;
const people = Array.from({ length: N }, (_, i) => ({ ...P, id: `p${i}`, full_name: `مشارك ${i}`, profile_completed_at: i % 3 ? P.profile_completed_at : null }));
const many = () => {
  const w: any = world();
  w.participants = people;
  w.placements = people.filter((_, i) => i % 2).flatMap((p) => w.placements.map((x: any) => ({ ...x, participant_id: p.id })));
  w.assessments = people.filter((_, i) => i % 2).map((p, i) => ({ ...w.assessments[0], id: `a${i}`, participant_id: p.id }));
  return w;
};
const view = (j: any) => ({ journey: j.journey, progress: j.progress, milestones: j.milestones, approved: j.approved, baselineAt: j.baselineAt });

async function journeys(batched: boolean) {
  const t = install(many());
  const out: Record<string, any> = {};
  try {
    const work = async () => { for (const p of people) out[p.id] = view(await journeyFor(p, { lite: true })); };
    if (batched) await withBatchedReads(people.map((p) => p.id), work); else await work();
  } finally { t.restore(); }
  return { out, reads: t.reads.length };
}

Deno.test('رحلات ستين مشاركًا مجمّعة: النتيجة نفسها وعدد استعلامات محدود لا يكبر بعدد المشاركين', async () => {
  const plain = await journeys(false);
  const batched = await journeys(true);
  console.log(`reads: plain=${plain.reads} batched=${batched.reads}`);
  assertEquals(batched.out, plain.out);
  assert(plain.reads > N * 10, `بلا تجميع يكبر العدد بعدد المشاركين (${plain.reads})`);
  // كل شكل قراءة مرة لكل شريحة على الأكثر: ستون مشاركًا في ثلاث شرائح
  const bound = 40 * Math.ceil(N / BATCH_CHUNK);
  assert(batched.reads <= bound, `مجمّعة: ${batched.reads} استعلامًا، والحد ${bound}`);
});

Deno.test('خارج النطاق لا تجميع: db.from هي الدالة الخام نفسها', () => {
  const t = install({});
  try { assertEquals(typeof (db as any).from, 'function'); } finally { t.restore(); }
});
