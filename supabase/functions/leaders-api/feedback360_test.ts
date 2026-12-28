// تقييم 360، المرحلة 2 على قاعدة مزيفة تطبّق المرشحات: الترشيح لا يتجاوز سقف المجموعة المضبوط في الإعدادات،
// ولا يُعدَّل بعد إرسال القائمة، والشاشة تقول «غير متاح» قبل الترحيل بدل أن تفشل.
import './_test_env.ts';
import { assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
const { db, Fail, hash } = await import('./core.ts');
const FB = await import('./feedback360.ts');
const { resetSettingsCache } = await import('./settings.ts');
const { raterGet, raterSubmit } = await import('./impact.ts');
const { cycleRules } = await import('./feedback360.js');
const { DEFAULTS } = await import('./settings.js');

type Row = Record<string, any>;
function install(tables: Record<string, Row[] | 'missing'>) {
  const from = (table: string) => {
    const filters: ((r: Row) => boolean)[] = [];
    let single = false;
    let op: { kind: 'select' | 'insert' | 'update' | 'delete'; value?: any } = { kind: 'select' };
    const run = () => {
      const t = tables[table];
      if (t === 'missing') return { data: null, error: { code: '42P01', message: `relation ${table} does not exist` } };
      const rows = (t || (tables[table] = [])) as Row[];
      if (op.kind === 'insert') {
        const r = { id: crypto.randomUUID(), ...op.value };
        rows.push(r);
        return { data: single ? r : [r], error: null };
      }
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op.kind === 'update') hit.forEach((r) => Object.assign(r, op.value));
      if (op.kind === 'delete') hit.forEach((r) => rows.splice(rows.indexOf(r), 1));
      return { data: single ? hit[0] ?? null : hit, error: null };
    };
    const q: any = {
      select: () => q, order: () => q, limit: () => q, range: () => q,
      insert: (v: any) => { op = { kind: 'insert', value: v }; return q; },
      update: (v: any) => { op = { kind: 'update', value: v }; return q; },
      delete: () => { op = { kind: 'delete' }; return q; },
      upsert: (v: any) => { op = { kind: 'insert', value: v }; return q; },
      eq: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; },
      neq: (c: string, v: unknown) => { filters.push((r) => r[c] !== v); return q; },
      is: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return q; },
      in: (c: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[c])); return q; },
      contains: (c: string, vs: unknown[]) => { filters.push((r) => Array.isArray(r[c]) && vs.every((v) => r[c].includes(v))); return q; },
      maybeSingle: () => { single = true; return q; }, single: () => { single = true; return q; },
      then: (ok: (x: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad),
    };
    return q;
  };
  Object.assign(db as any, { from });
  resetSettingsCache();
  return tables;
}
const P = { id: '00000000-0000-4000-8000-000000000001', email: 'sara@org.sa', full_name: 'سارة', organization_id: null };
const CYCLE = '00000000-0000-4000-8000-0000000000c1';

Deno.test('360: قبل الترحيل يقول «غير متاح» ولا يفشل', async () => {
  install({ feedback_cycles: 'missing', app_settings: 'missing' });
  const r: any = await FB.mine(P);
  assertEquals([r.success, r.enabled, r.ready], [true, false, false]);
});

Deno.test('360: الترشيح لا يتجاوز سقف المجموعة من الإعدادات، ولا يُعدَّل بعد الإرسال', async () => {
  const t = install({
    app_settings: [{ key: 'feedback360', value: { enabled: true, max_stakeholder: 3 } }],
    feedback_cycles: [{ id: CYCLE, participant_id: P.id, wave: 't1', instrument_id: 'i1', status: 'nominating', created_at: '2026-11-12' }],
    raters: [], audit_log: [], organizations: [], questions: [],
  });
  for (const n of [1, 2, 3]) await FB.nominate(P, { cycle_id: CYCLE, email: `s${n}@other.sa`, relation: 'stakeholder' });
  await assertRejects(() => FB.nominate(P, { cycle_id: CYCLE, email: 's4@other.sa', relation: 'stakeholder' }), Fail, 'الحد');
  await assertRejects(() => FB.nominate(P, { cycle_id: CYCLE, email: 's1@other.sa', relation: 'peer' }), Fail, 'من قبل');
  const rows = t.raters as Row[];
  assertEquals(rows.length, 3);
  // المرشح بلا رابط صالح، ومرحلته f360 ومربوط بدورته
  assertEquals(rows.every((r) => r.status === 'nominated' && r.phase === 'f360' && r.cycle_id === CYCLE), true);
  (t.feedback_cycles as Row[])[0].status = 'approval';
  await assertRejects(() => FB.nominate(P, { cycle_id: CYCLE, email: 'p1@other.sa', relation: 'peer' }), Fail, 'أُرسلت القائمة');
});

Deno.test('360: القائمة لا تُرسل بلا تقدير ذاتي ولا بأقل من الحد', async () => {
  install({
    app_settings: [{ key: 'feedback360', value: { enabled: true } }],
    feedback_cycles: [{ id: CYCLE, participant_id: P.id, wave: 't1', instrument_id: 'i1', status: 'nominating' }],
    raters: [{ id: 'r1', cycle_id: CYCLE, relation: 'peer', status: 'nominated', email: 'a@x.sa' }], audit_log: [],
  });
  await assertRejects(() => FB.submitList(P, { cycle_id: CYCLE }), Fail, 'من غير مديرك');
});

Deno.test('360: المشارك لا يرى تقريره قبل التسليم، والإدارة بدور العرض لا تفتح تقرير فرد', async () => {
  install({
    app_settings: [{ key: 'feedback360', value: { enabled: true } }],
    feedback_cycles: [{ id: CYCLE, participant_id: P.id, wave: 't1', instrument_id: 'i1', status: 'closed' }],
    raters: [], questions: [], audit_log: [],
  });
  await assertRejects(() => FB.participantReport(P, { cycle_id: CYCLE }), Fail, 'جلسة التوجيه');
  await assertRejects(() => FB.adminReport({ email: 'v@x.sa', role: 'viewer' }, { cycle_id: CYCLE }), Fail, 'للعرض فقط');
});

Deno.test('360: بعد التسليم يقرأ المشارك تقريره، والخطة تُقص إلى ثلاثة سلوكيات', async () => {
  const opts = [0, 1, 2, 3, 4].map((score) => ({ score }));
  const t = install({
    app_settings: [{ key: 'feedback360', value: { enabled: true } }],
    feedback_cycles: [{ id: CYCLE, participant_id: P.id, wave: 't1', instrument_id: 'i1', status: 'released', self_answers: { q1: 2 } }],
    questions: [{ id: 'q1', instrument_id: 'i1', active: true, tier: 'behavior', dimension: 'impact', text_rater_ar: 'يسأل عن الأثر', options: opts }],
    raters: [1, 2, 3].map((n) => ({ id: `r${n}`, cycle_id: CYCLE, relation: 'peer', status: 'submitted', answers: { q1: { now: 3 } } })),
    audit_log: [],
  });
  const r: any = await FB.participantReport(P, { cycle_id: CYCLE });
  assertEquals([r.report.releasable, r.report.dims[0].cells.all.avg, r.report.dims[0].self], [true, 4, 3]);
  // ما يصل متصفح المشارك بلا أي عدد، ولو في حقل لا تعرضه الشاشة
  assertEquals([r.report.response, r.report.counts, r.report.items[0].na, r.report.items[0].cells.all], [undefined, undefined, undefined, { avg: 4 }]);
  await FB.savePlan(P, { cycle_id: CYCLE, items: [1, 2, 3, 4].map((n) => ({ behavior: `سلوك ${n}`, action: 'أفعل' })) });
  assertEquals((t.feedback_cycles as Row[])[0].plan.items.length, 3);
});

// ── تثبيت القواعد والأرقام مع الدورة (تصور حد الإخفاء، 2026-12-28) ──
// التقرير لا يتغير بعد أول فتح له، فلا نسختان يُستخرج من فرقهما تقدير فرد
const OPTS = [0, 1, 2, 3, 4].map((score) => ({ score, label: `خيار ${score}` }));
const RULES = cycleRules(DEFAULTS.feedback360) as Row;
const W = { email: 'm@x.sa', role: 'super_admin', method: 'passkey' } as any;
const rated = (id: string, relation: string, v: number, extra: Row = {}) => ({ id, cycle_id: CYCLE, participant_id: P.id, phase: 'f360', relation, status: 'submitted', answers: { q1: { now: v - 1 } }, open_answers: { start: `ملاحظة ${id}` }, ...extra });
function frozenWorld(cycle: Row = {}, raters?: Row[]) {
  return install({
    app_settings: [{ key: 'feedback360', value: { enabled: true } }],
    feedback_cycles: [{ id: CYCLE, participant_id: P.id, wave: 't1', instrument_id: 'i1', status: 'closed', self_answers: { q1: 2 }, rules: RULES, participants: P, created_at: '2026-11-12', ...cycle }],
    questions: [{ id: 'q1', instrument_id: 'i1', active: true, tier: 'behavior', dimension: 'impact', text_ar: 'أسأل', text_rater_ar: 'يسأل عن الأثر', options: OPTS }],
    raters: raters || [rated('r1', 'peer', 4), rated('r2', 'peer', 4), rated('r3', 'peer', 5), rated('r4', 'peer', 1)],
    audit_log: [], mail_queue: [],
  });
}
const setLimits = (t: any, value: Row) => { t.app_settings[0].value = { enabled: true, ...value }; resetSettingsCache(); };
const open = async () => ((await FB.adminReport(W, { cycle_id: CYCLE })) as any).report;
const cyc = (t: any): Row => t.feedback_cycles[0];

Deno.test('360: البدء يثبّت قواعد الدورة، وما يُحفظ بعده في الإعدادات لا يصلها', async () => {
  const t: any = install({
    app_settings: [{ key: 'feedback360', value: { enabled: true, min_group: 5, min_others: 5 } }],
    feedback_cycles: [], raters: [], audit_log: [], questions: [],
    assessments: [{ id: 'a1', participant_id: P.id, 'instruments.kind': 'baseline', status: 'submitted', instrument_id: 'i1', submitted_at: '2026-11-01' }],
  });
  await FB.start(P);
  assertEquals([cyc(t).rules.min_group, cyc(t).rules.min_others, cyc(t).rules.scale_labels.length], [5, 5, 5]);
  setLimits(t, { min_group: 3, min_others: 3 });
  const m: any = await FB.mine(P);
  assertEquals([m.settings.min_group, m.settings.min_others], [5, 5]);
  // والقائمة تُقاس بحد الدورة لا بحد اليوم
  t.raters.push(...[1, 2, 3, 4].map((n) => ({ id: `n${n}`, cycle_id: CYCLE, relation: 'peer', status: 'nominated' })));
  t.raters.forEach((r: Row) => { r.cycle_id = cyc(t).id; });
  Object.assign(cyc(t), { status: 'nominating', self_submitted_at: '2026-11-12' });
  await assertRejects(() => FB.submitList(P, { cycle_id: cyc(t).id }), Fail, 'بأقل من 5');
});

Deno.test('360: قبل ترحيل عمود القواعد لا تبدأ دورة، ولا يُكتب صف', async () => {
  const t: any = install({
    app_settings: [{ key: 'feedback360', value: { enabled: true } }], feedback_cycles: [], raters: [], audit_log: [], questions: [],
    assessments: [{ id: 'a1', participant_id: P.id, 'instruments.kind': 'baseline', status: 'submitted', instrument_id: 'i1', submitted_at: '2026-11-01' }],
  });
  const from = (db as any).from;
  Object.assign(db as any, { from: (name: string) => {
    const q = from(name);
    if (name !== 'feedback_cycles') return q;
    const none: any = { select: () => none, single: () => Promise.resolve({ data: null, error: { code: 'PGRST204', message: "Could not find the 'rules' column of 'feedback_cycles' in the schema cache" } }) };
    return { ...q, insert: () => none };
  } });
  const e: any = await assertRejects(() => FB.start(P), Fail, 'غير متاح بعد');
  assertEquals([e.code, t.feedback_cycles.length], ['not_migrated', 0]);
});

Deno.test('360: نموذج المقيّم يَعِد بحد دورته لا بحد اليوم، وكذلك مراسي سلمه', async () => {
  const labels = ['أ', 'ب', 'ج', 'د', 'هـ'];
  const mark = await hash('t'.repeat(43));
  frozenWorld({ status: 'open', rules: { ...RULES, min_group: 5, min_others: 5, scale_labels: labels } }, [
    { id: 'r1', cycle_id: CYCLE, participant_id: P.id, instrument_id: 'i1', phase: 'f360', relation: 'peer', status: 'invited', token_hash: mark, token_hashes: [mark], expires_at: new Date(Date.now() + 864e5).toISOString(), participants: { full_name: P.full_name } }]);
  const f: any = await raterGet({ t: 't'.repeat(43) });
  assertEquals(f.promise.includes('4 مقيّمين آخرين'), true);
  assertEquals(f.questions[0].options.map((o: any) => o.label), labels);
});

Deno.test('360: بعد أول فتح لا يغيّر الأرقامَ حذف مقيّم ولا إعداد ولا عبارة، للإدارة وللمشارك', async () => {
  const t: any = frozenWorld();
  const first = await open();
  assertEquals([first.items[0].cells.peer, first.counts.peer.submitted], [{ avg: 3.5, n: 4 }, 4]);
  // المحفوظ أرقام بلا ملاحظة مكتوبة ولا معرّف مقيّم
  const kept = JSON.stringify(cyc(t).report);
  assertEquals([/ملاحظة|"r1"/.test(kept), 'comments' in cyc(t).report], [false, false]);
  cyc(t).status = 'released';
  const shown: any = await FB.participantReport(P, { cycle_id: CYCLE });
  assertEquals(shown.report.items[0].cells.peer, { avg: 3.5 });
  // بلا الحفظ كان المتوسط يصير 4.3 فيخرج أن المحذوف أعطى 1
  t.raters.splice(t.raters.findIndex((r: Row) => r.id === 'r4'), 1);
  setLimits(t, { min_group: 5, min_others: 5, gap_points: 2 });
  t.questions[0].active = false;
  const again = await open();
  assertEquals({ ...again, comments: null }, { ...first, comments: null });
  const p2: any = await FB.participantReport(P, { cycle_id: CYCLE });
  assertEquals({ ...p2.report, comments: null }, { ...shown.report, comments: null });
  // وملاحظة المحذوف ذهبت مع صفه
  assertEquals([first.comments.start.length, again.comments.start.length], [4, 3]);
});

Deno.test('360: حجب ملاحظة بعد حفظ الأرقام يسري، ورفعه يعيدها', async () => {
  const t: any = frozenWorld();
  await open();
  t.raters[1].comment_hidden = true;
  assertEquals((await open()).comments.start.includes('ملاحظة r2'), false);
  t.raters[1].comment_hidden = false;
  assertEquals((await open()).comments.start.includes('ملاحظة r2'), true);
});

Deno.test('360: حذف مقيّم قبل أول فتح يُخرجه كاملًا، وتقرير دون الحد يبقى دونه', async () => {
  const t: any = frozenWorld();
  t.raters.pop();
  assertEquals((await open()).items[0].cells.peer, { avg: 4.3, n: 3 });
  const few: any = frozenWorld({}, [rated('r1', 'peer', 4), rated('r2', 'peer', 4)]);
  assertEquals([(await open()).releasable, cyc(few).report.releasable], [false, false]);
  setLimits(few, {});
  few.raters.push(rated('r9', 'peer', 1));
  assertEquals((await open()).releasable, false);
});

Deno.test('360: فتحان معًا يقرآن ما حُفظ أولًا', async () => {
  const t: any = frozenWorld();
  const from = (db as any).from;
  // بين حساب هذا الفتح وحفظه حفظ فتح آخر أرقامًا غيرها
  let once = false;
  Object.assign(db as any, { from: (name: string) => {
    const q = from(name);
    if (name === 'feedback_cycles') { const up = q.update; q.update = (v: any) => { if (v.report && !once) { once = true; cyc(t).report = { ...v.report, response: { invited: 9, submitted: 9 } }; } return up(v); }; }
    return q;
  } });
  assertEquals((await open()).response, { invited: 9, submitted: 9 });
});

Deno.test('360: الموجة الثانية تقارن بأرقام الأولى كما سُلّمت', async () => {
  const t: any = frozenWorld({ status: 'released' });
  await open();
  const T2 = '00000000-0000-4000-8000-0000000000c2';
  t.feedback_cycles.push({ ...cyc(t), id: T2, wave: 't2', status: 'closed', report: null, rules: { ...RULES, gap_points: 1 } });
  t.raters.push(...[1, 2, 3].map((n) => rated(`s${n}`, 'peer', 5, { cycle_id: T2 })));
  t.raters.splice(t.raters.findIndex((r: Row) => r.id === 'r4'), 1);
  const r: any = ((await FB.adminReport(W, { cycle_id: T2 })) as any).report;
  assertEquals([r.dims[0].prev.all, r.dims[0].cells.all.avg, r.gap_points], [3.5, 5, 1]);
});

Deno.test('360: دورة سبقت العمود تُحسب كما كانت ولا يُحفظ لها تقرير', async () => {
  const t: any = frozenWorld({ rules: null });
  assertEquals((await open()).items[0].cells.peer.n, 4);
  assertEquals(cyc(t).report ?? null, null);
  setLimits(t, { min_group: 5, min_others: 5 });
  assertEquals((await open()).releasable, false);
});

// جهة بتقارير مُسلَّمة محفوظة: لكل صف شخصه ويومه ودرجته
const ORG = '00000000-0000-4000-8000-0000000000a1';
const orgWorld = (xs: [string, number, number][]) => {
  const t: any = frozenWorld({ status: 'released' });
  const base = t.feedback_cycles[0];
  t.feedback_cycles.length = 0;
  t.add = (p: string, day: number, v: number) => t.feedback_cycles.push({ ...base, id: `${p}-${day}`, participant_id: p, released_at: new Date(Date.UTC(2027, 0, day)).toISOString(),
    report: { releasable: true, response: { invited: 5, submitted: 4 }, dims: ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, self: v, cells: { all: { avg: v, n: 4 } } })) } });
  xs.forEach((x) => t.add(...x));
  t.feedback_org_averages = [];
  t.see = async () => { const r: any = await FB.orgFeedback(ORG, [...new Set(t.feedback_cycles.map((c: Row) => c.participant_id))] as string[]); return [r.reports, r.dims?.[0].all ?? null]; };
  return t;
};

Deno.test('360: مجاميع الجهة من الأرقام المحفوظة نفسها، وأعدادها حية', async () => {
  const t: any = frozenWorld({ status: 'released' });
  await open();
  const before = await FB.orgFeedback(ORG, [P.id]);
  t.raters.pop();
  assertEquals(await FB.orgFeedback(ORG, [P.id]), before);
  assertEquals([before?.invited, before?.submitted, before?.dims], [4, 4, null]);
});

Deno.test('360: متوسط الجهة يعدّ الأشخاص، ويبقى كما حُفظ حتى تصل تقارير خمسة', async () => {
  const t = orgWorld([['a', 1, 2], ['a', 9, 2], ['b', 2, 2], ['b', 8, 2], ['c', 3, 2]]);
  assertEquals([await t.see(), t.feedback_org_averages.length], [[5, null], 0]);
  t.add('d', 10, 2); t.add('e', 11, 2);
  assertEquals(await t.see(), [7, 2]);
  assertEquals([t.feedback_org_averages[0].revision, JSON.stringify(t.feedback_org_averages[0].averages).includes('"a"')], [1, false]);
  for (const [i, p] of ['f', 'g', 'h', 'i'].entries()) { t.add(p, 12 + i, 5); assertEquals((await t.see())[1], 2); }
  t.add('j', 20, 5);
  assertEquals([await t.see(), t.feedback_org_averages[0].revision], [[12, 3.5], 2]);
  // خرج أكثرهم من الجهة: تُحجب المتوسطات والمحفوظ كما هو، وتعود بعودتهم
  const all = t.feedback_cycles;
  t.feedback_cycles = all.filter((c: Row) => ['a', 'b'].includes(c.participant_id));
  assertEquals([await t.see(), t.feedback_org_averages[0].revision], [[4, null], 2]);
  t.feedback_cycles = all;
  assertEquals(await t.see(), [12, 3.5]);
});

Deno.test('360: قارئان معًا لمتوسط الجهة يريان المحفوظ نفسه، وتعذّر الحفظ لا يعرض رقمًا لم يُحفظ', async () => {
  const t = orgWorld(['a', 'b', 'c', 'd', 'e'].map((p, i) => [p, i + 1, 2] as [string, number, number]));
  await t.see();
  for (const [i, p] of ['f', 'g', 'h', 'i', 'j'].entries()) t.add(p, 12 + i, 5);
  const from = db.from.bind(db);
  // قارئ آخر يحفظ قبله بلحظة
  let raced = false;
  Object.assign(db as any, { from: (n: string) => { const q: any = from(n); if (n === 'feedback_org_averages') { const up = q.update.bind(q); q.update = (v: Row) => { if (!raced) { raced = true; t.feedback_org_averages[0] = { organization_id: ORG, revision: 2, averages: { 'milestone:all': { v: 3.1, n: 9, at: new Date(Date.UTC(2027, 0, 15)).toISOString() } } }; } return up(v); }; } return q; } });
  assertEquals([await t.see(), raced], [[10, 3.1], true]);
  t.feedback_org_averages = 'missing';
  assertEquals(await t.see(), [10, null]);
});

Deno.test('360: سقوف المجموعات من قواعد الدورة، فخفضها بعد البدء لا يترك قائمة لا تكتمل', async () => {
  const t: any = frozenWorld({ status: 'nominating', rules: { ...RULES, max_peer: 4 } }, []);
  t.organizations = [];
  setLimits(t, { max_peer: 3 });
  for (const n of [1, 2, 3, 4]) await FB.nominate(P, { cycle_id: CYCLE, email: `p${n}@other.sa`, relation: 'peer' });
  await assertRejects(() => FB.nominate(P, { cycle_id: CYCLE, email: 'p5@other.sa', relation: 'peer' }), Fail, 'الحد');
});

Deno.test('360: تقدير يصل والدورة تُغلق أثناء إرساله يُرد، فلا ملاحظة بلا تقديرها', async () => {
  const mark = await hash('t'.repeat(43));
  const t: any = frozenWorld({ status: 'open' }, [rated('r1', 'peer', 4), rated('r2', 'peer', 4), rated('r3', 'peer', 5),
    { id: 'r4', cycle_id: CYCLE, participant_id: P.id, instrument_id: 'i1', phase: 'f360', relation: 'peer', status: 'invited', token_hash: mark, token_hashes: [mark], expires_at: new Date(Date.now() + 864e5).toISOString(), participants: { full_name: P.full_name } }]);
  const from = (db as any).from;
  // الإغلاق يقع بعد الفحص الأول: حين تُقرأ عبارات النموذج
  Object.assign(db as any, { from: (n: string) => { if (n === 'questions') cyc(t).status = 'closed'; return from(n); } });
  const e: any = await assertRejects(() => raterSubmit({ t: 't'.repeat(43), contact_freq: 'weekly', answers: { q1: { now: 0 } }, open: {} }), Fail, 'أُغلقت');
  assertEquals([e.code, t.raters[3].status], ['closed', 'invited']);
});

// ── محو مقيّم بطلبه (المرحلة 2 من تصور حد الإخفاء) ──
const MGR = 'boss@x.sa';
const withManager = () => [rated('r1', 'peer', 4), rated('r2', 'peer', 4), rated('r3', 'peer', 5), rated('m1', 'manager', 2, { email: MGR }), rated('r4', 'peer', 1, { email: 'left@x.sa' })];

Deno.test('360: محو المقيّم للمدير الأعلى وحده، والبحث يعيد أعدادًا بلا اسم من قيّم', async () => {
  const t: any = frozenWorld({}, [...withManager(), { id: 'i1', phase: 'pre', email: MGR, relation: 'manager', status: 'submitted' }]);
  t.agreement_confirmations = [{ participant_id: 'p9', manager_email: MGR }];
  for (const f of [FB.adminRaterFind, FB.adminRaterErase]) await assertRejects(() => f({ ...W, role: 'admin' }, { email: MGR }), Fail, 'للمدير الأعلى');
  await open();
  assertEquals(await FB.adminRaterFind(W, { email: ' Boss@X.sa ' }), { success: true, email: MGR, cycles: 1, reported: 1, archived: 0, manager: true, impact: 1, agreements: 1 });
  await assertRejects(() => FB.adminRaterErase(W, { email: 'none@x.sa' }), Fail, 'لا تقدير لهذا البريد');
  assertEquals(t.raters.length, 6);
});

Deno.test('360: المحو بعد إعداد التقرير يحذف الصف وملاحظته ودعوته المنتظرة، والأرقام كما قُرئت', async () => {
  const t: any = frozenWorld({}, withManager());
  t.mail_queue.push({ id: 1, ref: 'rater:r4' }, { id: 2, ref: 'rater:r1' });
  const first = await open();
  assertEquals(await FB.adminRaterErase(W, { email: 'left@x.sa' }), { success: true, erased: 1, impact: 0 });
  const again = await open();
  assertEquals({ ...again, comments: null }, { ...first, comments: null });
  assertEquals([first.comments.start.length, again.comments.start.length], [5, 4]);
  assertEquals([t.raters.some((r: Row) => r.id === 'r4'), t.mail_queue.map((m: Row) => m.id)], [false, [2]]);
  // السجل يثبت التنفيذ ببصمة البريد لا بالبريد
  const line = t.audit_log.find((x: Row) => x.action === 'admin.f360-rater-erase');
  assertEquals([line.after.after_report, line.after.email_hash, JSON.stringify(line).includes('left@x.sa')], [true, await hash('left@x.sa'), false]);
  // وأعداد القائمة لا تنقص، فلا يُربط اختفاء ملاحظة بمجموعة
  const c = cyc(t); Object.assign(c, { saved_counts: c.report.counts, 'participants.is_demo': false });
  assertEquals(((await FB.adminList({})) as any).cycles[0].counts.peer, { invited: 4, submitted: 4 });
});

Deno.test('360: محو المدير بعد إعداد التقرير يخرج عموده من التقرير كله، وما عداه كما هو', async () => {
  const t: any = frozenWorld({ status: 'released' }, withManager());
  const first = await open();
  assertEquals([first.columns[0].key, first.items[0].cells.manager], ['manager', { avg: 2, n: 1 }]);
  await FB.adminRaterErase(W, { email: MGR });
  const again = await open();
  assertEquals([JSON.stringify([again.columns, again.items, again.dims]).includes('manager'), again.items[0].cells.all], [false, first.items[0].cells.all]);
  assertEquals([again.items[0].cells.peer, again.strengths, again.response], [first.items[0].cells.peer, first.strengths, first.response]);
  const p: any = await FB.participantReport(P, { cycle_id: CYCLE });
  assertEquals([p.report.columns.map((c: any) => c.key), 'manager' in p.report.items[0].cells], [['peer', 'all'], false]);
  assertEquals(t.raters.some((r: Row) => r.email === MGR), false);
});

Deno.test('360: المحو قبل إعداد التقرير يُخرجه من الحساب كاملًا', async () => {
  const t: any = frozenWorld({}, withManager());
  assertEquals(((await FB.adminRaterFind(W, { email: 'left@x.sa' })) as any).reported, 0);
  await FB.adminRaterErase(W, { email: 'left@x.sa' });
  assertEquals([(await open()).items[0].cells.peer, t.audit_log.find((x: Row) => x.action === 'admin.f360-rater-erase').after.after_report], [{ avg: 4.3, n: 3 }, false]);
});

Deno.test('360: من بقيت نسخته في سجل دمج الحسابات وحده يُمحى منها ومن عمود المدير فيها', async () => {
  const t: any = frozenWorld({}, []);
  const path = (id: number, tbl: string, row: Row) => ({ id, tbl, kind: 'deleted', ref: { row }, ...Object.fromEntries(Object.entries(row).map(([k, v]) => [`ref->row->>${k}`, v])) });
  const report = { releasable: true, columns: [{ key: 'manager' }, { key: 'all' }], dims: [], items: [{ id: 'q1', cells: { manager: 2, all: 3 } }] };
  t.mail_queue.push({ id: 7, ref: 'rater:x1' });
  t.participant_merge_rows = [path(1, 'leaders.raters', { id: 'x1', email: MGR, phase: 'f360', relation: 'manager', cycle_id: 'c9' }), path(2, 'leaders.raters', { id: 'x2', email: MGR, phase: 'pre', relation: 'manager' }), path(3, 'leaders.feedback_cycles', { id: 'c9', report })];
  assertEquals(await FB.adminRaterFind(W, { email: MGR }), { success: true, email: MGR, cycles: 0, reported: 0, archived: 1, manager: false, impact: 0, agreements: 0 });
  assertEquals(((await FB.adminRaterErase(W, { email: MGR })) as any).erased, 1);
  assertEquals([t.participant_merge_rows.map((m: Row) => m.id), t.mail_queue.length], [[2, 3], 0]);
  assertEquals(t.participant_merge_rows[1].ref.row.report, { ...report, columns: [{ key: 'all' }], items: [{ id: 'q1', cells: { all: 3 } }] });
});

Deno.test('360: محو المدير أثناء إعداد التقرير: عموده لا يبقى في ما حُفظ بعده', async () => {
  const t: any = frozenWorld({}, withManager());
  const from = db.from.bind(db);
  // المحو يقع كله بين قراءة الصفوف وحفظ الأرقام
  let armed = true;
  Object.assign(db as any, { from: (n: string) => { const q: any = from(n); if (n === 'feedback_cycles' && armed) { const up = q.update.bind(q); q.update = (v: Row) => { if (v.report && armed) { armed = false; t.raters = t.raters.filter((r: Row) => r.relation !== 'manager'); } return up(v); }; } return q; } });
  const got = await open();
  assertEquals([armed, JSON.stringify([got.columns, got.items, got.dims]).includes('manager'), cyc(t).report.columns.some((c: Row) => c.key === 'manager')], [false, false, false]);
});
