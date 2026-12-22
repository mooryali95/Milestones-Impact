// بوابة الخبير، البنود الأخيرة (اعتمدها المالك 2026-12-13): رابط قرار البطاقة (/x/g/<التسليم>) وحالاته، وبريد البطاقة واليومي
// يحملانه، و«أعدتُها وتنتظر المشارك» من الحالات القائمة، وملاحظة الإعادة السابقة بجانب البطاقة المعاد تسليمها.
// قاعدة في الذاكرة (installFake)، بلا شبكة.
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
const V = await import('./advisor.ts');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { cardPath } = await import('./decision-form.js');
const MD = await import('./model-digest.ts');
const ED = await import('./expert-daily.ts');
const { mailRows } = await import('../_shared/mail.ts');
const { XP_CARD_LINK_AR } = await import('./labels.js');

type Row = Record<string, any>;
const XA = 'xA', XB = 'xB';
const expert = (id: string) => ({ id, full_name: `خبير ${id}`, email: `${id}@example.test`, status: 'active', roles: ['advisor'] });

function world(fail: any = undefined) {
  const tables: Record<string, Row[]> = {
    experts: [expert(XA), expert(XB)],
    cohorts: [
      { id: 'cA', name: 'دفعة أ', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XA },
      { id: 'cB', name: 'دفعة ب', status: 'running', is_default: false, organization_id: null, advisor_expert_id: XB },
    ],
    participants: ['p0', 'p1', 'p2', 'q0', 'd0'].map((id) => ({ id, full_name: `قائد ${id}`, organization_name: `جهة ${id}`, organization_id: null, is_demo: id === 'd0', is_test: false, status: 'active' })),
    enrollments: ['p0', 'p1', 'p2', 'd0'].map((id) => ({ participant_id: id, cohort_id: 'cA', status: 'active', created_at: '2026-10-01T00:00:00Z' }))
      .concat([{ participant_id: 'q0', cohort_id: 'cB', status: 'active', created_at: '2026-10-01T00:00:00Z' }]),
    learning_models: [
      { id: 'm-card', key: 'initiative-charter', title_ar: 'بطاقة المبادرة', fields: [{ key: 'goal', label: 'الهدف' }] },
      { id: 'm-reg', key: 'milestone-register', title_ar: 'سجل المعالم', fields: [{ key: 'x', label: 'س' }] },
    ],
    model_submissions: [], capstones: [], cohort_groups: [], cohort_group_members: [], cohort_experts: [], app_settings: [], audit_log: [],
    final_evaluations: [], programs: [{ id: 'prog', is_default: true, name: 'البرنامج' }], organizations: [],
  };
  const fake = installFake(tables, {
    fail,
    embed: (t, r, all) => (t === 'model_submissions'
      ? { participants: all.participants.find((p) => p.id === r.participant_id) || null, learning_models: all.learning_models.find((m) => m.id === r.model_id) || null }
      : t === 'capstones' ? { participants: all.participants.find((p) => p.id === r.participant_id) || null }
      : t === 'cohort_group_members' ? { cohort_groups: all.cohort_groups.find((g) => g.id === r.group_id) || null } : null),
  });
  resetFallbackCache?.();
  let k = 0;
  const sub = (pid: string, model: string, extra: Row = {}) => { const row = { id: `s${++k}`, participant_id: pid, model_id: model, status: 'submitted', submitted_at: '2026-12-10T08:00:00Z', answers: { goal: 'نص' }, ...extra }; tables.model_submissions.push(row); return row; };
  return { tables, fake, sub, ex: (id: string) => tables.experts.find((x) => x.id === id)! };
}

Deno.test('cardPath: مسار قرار البطاقة بمعرّف تسليمها، مرمّزًا', () => {
  assertEquals(cardPath('abc-1'), '/x/g/abc-1');
  assertEquals(cardPath('a/b'), '/x/g/a%2Fb');
});

Deno.test('xp.card: مفتوحة لمحكّمها بإجاباتها، وقُرّرت بحالتها، وليست لك لغيره ولما أسنده الفريق، وغير موجودة لغير البطاقة', async () => {
  const w = world();
  try {
    const open = w.sub('p0', 'm-card');
    const done = w.sub('p1', 'm-card', { status: 'reviewed', reviewed_at: '2026-12-11T08:00:00Z' });
    const team = w.sub('p2', 'm-card', { review_owner: 'team' });
    const reg = w.sub('p0', 'm-reg');
    const r: any = await V.cardLink(w.ex(XA), { id: open.id });
    assertEquals(r.state, 'open');
    assertEquals([r.item.id, r.item.participant_id, r.item.participants.full_name, r.item.learning_models.key, r.item.answers.goal], [open.id, 'p0', 'قائد p0', 'initiative-charter', 'نص']);
    assertEquals(r.item.prev, undefined, 'تسليم أول بلا ملاحظة سابقة');
    const d: any = await V.cardLink(w.ex(XA), { id: done.id });
    assertEquals([d.state, d.status, d.at], ['decided', 'reviewed', '2026-12-11T08:00:00Z']);
    const f: any = await V.cardLink(w.ex(XB), { id: open.id });
    assertEquals(f.state, 'forbidden');
    assertEquals(f.item, undefined, 'لا تفاصيل لمن ليست له');
    // قُرّرت لا يُكشف لغير محكّمها
    assertEquals(((await V.cardLink(w.ex(XB), { id: done.id })) as any).state, 'forbidden');
    assertEquals(((await V.cardLink(w.ex(XA), { id: team.id })) as any).state, 'forbidden');
    assertEquals(((await V.cardLink(w.ex(XA), { id: reg.id })) as any).state, 'missing');
    assertEquals(((await V.cardLink(w.ex(XA), { id: 'nope' })) as any).state, 'missing');
  } finally { w.fake.restore(); }
});

Deno.test('ملاحظة الإعادة السابقة: البطاقة المعاد تسليمها تحمل ملاحظة الإعادة من الصف نفسه، ومن أعادها، في القائمة والرابط', async () => {
  const w = world();
  try {
    const s = w.sub('p0', 'm-card', { reviewed_at: '2026-12-08T08:00:00Z', reviewed_by: 'xA@example.test', feedback_ar: 'وضّح المؤشر' });
    const other = w.sub('p1', 'm-card', { reviewed_at: '2026-12-08T08:00:00Z', reviewed_by: 'admin@example.test', feedback_ar: 'ناقص' });
    const one: any = await V.reviewItem(w.ex(XA), { id: s.id });
    assertEquals(one.item.prev, { note: 'وضّح المؤشر', at: '2026-12-08T08:00:00Z', mine: true });
    const link: any = await V.cardLink(w.ex(XA), { id: s.id });
    assertEquals(link.item.prev?.note, 'وضّح المؤشر');
    assertEquals(((await V.reviewItem(w.ex(XA), { id: other.id })) as any).item.prev, { note: 'ناقص', at: '2026-12-08T08:00:00Z', mine: false });
    // خالصة: لا ملاحظة لغير المسلّم، ولا بلا وقت مراجعة، ولا لملاحظة فارغة
    assertEquals(V.prevNoteOf({ status: 'returned', reviewed_at: 'x', feedback_ar: 'n' }), null);
    assertEquals(V.prevNoteOf({ status: 'submitted', reviewed_at: null, feedback_ar: 'n' }), null);
    assertEquals(V.prevNoteOf({ status: 'submitted', reviewed_at: 'x', feedback_ar: '  ' }), null);
  } finally { w.fake.restore(); }
});

Deno.test('xp.returned-mine: ما أعاده الخبير من بطاقة ووثيقة ولم يُعد تسليمه، الأقدم أولًا بملاحظته، بلا غيره ولا العرض ولا النماذج الأخرى', async () => {
  const w = world();
  try {
    w.sub('p0', 'm-card', { status: 'returned', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-09T08:00:00Z', feedback_ar: 'أعد صياغة الهدف' });
    w.sub('p1', 'm-card', { status: 'returned', reviewed_by: 'xB@example.test', reviewed_at: '2026-12-09T08:00:00Z', feedback_ar: 'غيره' });
    w.sub('p2', 'm-reg', { status: 'returned', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-09T08:00:00Z', feedback_ar: 'نموذج' });
    w.sub('d0', 'm-card', { status: 'returned', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-09T08:00:00Z', feedback_ar: 'عرض' });
    w.sub('p2', 'm-card', { status: 'submitted', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-01T08:00:00Z', feedback_ar: 'أُعيد تسليمها' });
    w.tables.capstones.push({ participant_id: 'p1', status: 'returned', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-05T08:00:00Z', review_note: 'الأثر غير مقيس' });
    w.tables.capstones.push({ participant_id: 'p2', status: 'submitted', reviewed_by: 'xA@example.test', reviewed_at: '2026-12-04T08:00:00Z', review_note: 'قديم' });
    const r: any = await V.returnedMine(w.ex(XA));
    assertEquals(r.total, 2);
    assertEquals(r.items.map((x: any) => [x.kind, x.participant_id, x.note, x.at]), [
      ['doc', 'p1', 'الأثر غير مقيس', '2026-12-05T08:00:00Z'],
      ['card', 'p0', 'أعد صياغة الهدف', '2026-12-09T08:00:00Z'],
    ]);
    // من ليس في نطاقه الآن لا يُعرض اسمه ولا جهته ولو كان هو من أعاده
    assertEquals(((await V.returnedMine(w.ex(XB))) as any).items, []);
  } finally { w.fake.restore(); }
});

Deno.test('بريد البطاقة: زر الخبير يفتح قرارها نفسه بمعرّف التسليم، وبلاه لوحة الخبير، والفريق لوحة الإدارة', () => {
  const p = { id: 'p0', full_name: 'سارة' };
  const adv = { id: XA, full_name: 'منى', email: 'x@y' };
  const html = MD.gateMail(p, 'بطاقة المبادرة', adv, null, 'sub-1');
  assert(html.includes(`${cardPath('sub-1')}"`), 'رابط القرار');
  assert(html.includes(XP_CARD_LINK_AR.mailOpen));
  assert(!MD.gateMail(p, 'بطاقة المبادرة', adv).includes('/x/g/'), 'نداء بلا معرّف: اللوحة');
  assert(!MD.gateMail(p, 'بطاقة المبادرة', null, null, 'sub-1').includes('/x/g/'), 'الفريق: لوحة الإدارة');
});

Deno.test('البريد اليومي: صف البطاقة لمحكّمها رابط قرارها، وغيرها وبطاقة غيره بلا رابط، والرابط في الجدول مرمّز', () => {
  const card = { kind: 'model_gate', id: 's9', participant: 'سارة', kind_ar: 'بطاقة المبادرة', late_ar: '', judge_id: XA };
  const row = ED.blockingRow(card, XA);
  assertEquals(row[3]?.endsWith(cardPath('s9')), true);
  assert(row[1].includes(XP_CARD_LINK_AR.dailyOpen));
  assertEquals(ED.blockingRow(card, XB).length, 2, 'بطاقة غيره في نطاق المشرف');
  assertEquals(ED.blockingRow({ kind: 'capstone', id: 'p0', participant: 'سارة', kind_ar: 'وثيقة' }, XA).length, 2);
  const html = mailRows([row]);
  assert(html.includes(`href="${row[3]}"`));
  assert(!mailRows([['أ', 'ب']]).includes('<a '));
});

Deno.test('«أعدتُها»: الترتيب الأقدم أولًا، فالمقطوع بعد الحد أحدث لا أقدم', async () => {
  const { XP_RETURNED_AR } = await import('./labels.js');
  assert(XP_RETURNED_AR.more(3).includes('أحدث'));
  assert(!XP_RETURNED_AR.more(3).includes('أقدم'));
});

Deno.test('ما تغيّر في البطاقة المعاد تسليمها (20261214090000): الفرق من النسخة المعادة بحقولها، في اللوحة والرابط', async () => {
  const w = world();
  try {
    const s = w.sub('p0', 'm-card', { reviewed_at: '2026-12-08T08:00:00Z', reviewed_by: 'xA@example.test', feedback_ar: 'وضّح الهدف',
      answers: { goal: 'هدف أوضح' }, previous_answers: { goal: 'هدف' }, previous_at: '2026-12-09T08:00:00Z' });
    const want = { at: '2026-12-09T08:00:00Z', fields: [{ key: 'goal', label: 'الهدف', before: 'هدف', after: 'هدف أوضح' }] };
    assertEquals(((await V.reviewItem(w.ex(XA), { id: s.id })) as any).item.prev.changes, want);
    assertEquals(((await V.cardLink(w.ex(XA), { id: s.id })) as any).item.prev.changes, want);
    // بلا نسخة سابقة (أُعيدت قبل الترحيل): الملاحظة وحدها كما كانت
    const old = w.sub('p1', 'm-card', { reviewed_at: '2026-12-08T08:00:00Z', reviewed_by: 'xA@example.test', feedback_ar: 'ناقص' });
    assertEquals(((await V.reviewItem(w.ex(XA), { id: old.id })) as any).item.prev, { note: 'ناقص', at: '2026-12-08T08:00:00Z', mine: true });
    // خالصة: لا فرق لغير المسلّم ولا بلا نسخة، وبلا تغيير قائمة فارغة
    assertEquals(V.cardChangesOf({ status: 'returned', previous_answers: { goal: 'a' }, answers: {} }, [{ key: 'goal' }]), null);
    assertEquals(V.cardChangesOf({ status: 'submitted', answers: {} }, [{ key: 'goal' }]), null);
    assertEquals(V.cardChangesOf({ status: 'submitted', previous_answers: { goal: 'a' }, answers: { goal: 'a' } }, [{ key: 'goal', label: 'ه' }]), { at: null, fields: [] });
  } finally { w.fake.restore(); }
});

Deno.test('ما تغيّر متسامح: بلا عمود النسخة السابقة (الترحيل لم يُطبَّق) تُقرأ البطاقة بملاحظتها كما كانت', async () => {
  const w = world((t: string, op: any) => (t === 'model_submissions' && op.kind === 'select' && String(op.cols || '').includes('previous_') ? { code: '42703', message: 'column previous_answers does not exist' } : null));
  try {
    const s = w.sub('p0', 'm-card', { reviewed_at: '2026-12-08T08:00:00Z', reviewed_by: 'xA@example.test', feedback_ar: 'وضّح' });
    assertEquals(((await V.reviewItem(w.ex(XA), { id: s.id })) as any).item.prev, { note: 'وضّح', at: '2026-12-08T08:00:00Z', mine: true });
    assertEquals(((await V.cardLink(w.ex(XA), { id: s.id })) as any).state, 'open');
  } finally { w.fake.restore(); }
});
