// المرحلة 2.5: مسار المبادرة (الترتيب، وخطوة الراعي بإعداد البرنامج وحده، والأدوار، وكيف اعتُمدت) والتقييم الختامي بإعداد البرنامج
import './_test_env.ts';
import { assert, assertEquals } from 'jsr:@std/assert@1.0.19';
const { capstonePath, approvalMethod, returnsLeft, returnsLeftAr, finalScoreVisible, finalScoreView, PATH_ACTIONS }: any = await import('./capstone-path.js');
const { capstoneConfig, capstoneSettingsDiff, CAPSTONE_DEFAULTS } = await import('./capstone.js');

const { JOURNEY_WHO_AR }: any = await import('./labels.js');
const PID = 'p-1', CARD = 'card-1';
const ev = (action: string, at: string, extra: Record<string, any> = {}) => ({ action, created_at: at, entity_id: PID, actor_type: 'admin', actor: 'boss@mi.sa', after: {}, ...extra });
const approvedCap = { status: 'approved', submitted_at: '2026-11-02T00:00:00Z', reviewed_at: '2026-11-03T00:00:00Z', reviewed_by: 'adv@mi.sa', score: 82,
  approved_at: '2026-11-03T00:00:01Z', approved_by: 'adv@mi.sa', revisions: 1 };
const events = [
  ev('submission.review', '2026-10-20T00:00:00Z', { entity_id: CARD, actor_type: 'system', actor: 'adv@mi.sa', after: { status: 'reviewed', as: 'advisor' } }),
  ev('capstone.submit', '2026-10-25T00:00:00Z', { actor_type: 'participant', actor: 'leader@x.sa' }),
  ev('capstone.return', '2026-10-27T00:00:00Z', { actor_type: 'system', actor: 'adv@mi.sa', after: { as: 'advisor', revisions: 1 } }),
  ev('capstone.submit', '2026-11-02T00:00:00Z', { actor_type: 'participant', actor: 'leader@x.sa' }),
  ev('capstone.accept', '2026-11-03T00:00:00Z', { actor_type: 'system', actor: 'adv@mi.sa', after: { as: 'advisor', score: 82 } }),
];
const card = { id: CARD, status: 'reviewed', reviewed_at: '2026-10-20T00:00:00Z' };

Deno.test('الترتيب: بطاقة ← فصول ← تقديم ← قبول ← اعتماد، وبلا خطوة الراعي حين يُطفأ التأييد', () => {
  const path = capstonePath({ capstone: approvedCap, card, readiness: 100, cfg: capstoneConfig(null), events, participant: { full_name: 'سارة' } });
  assertEquals(path.map((s: any) => s.key), ['card', 'chapters', 'submitted', 'accepted', 'approved']);
  assert(path.every((s: any) => s.state === 'done'));
  assertEquals(path[2].at, '2026-11-02T00:00:00Z');
  assertEquals(path[2].by, 'سارة');
});

Deno.test('خطوة الراعي حين يُشترط التأييد، وكيف اعتُمدت بتأييده (بلا بريد الراعي)', () => {
  const cap = { ...approvedCap, sponsor_status: 'endorsed', sponsor_at: '2026-11-04T00:00:00Z', sponsor_name: 'م. خالد', approved_by: 'sponsor:s@x.sa', approved_at: '2026-11-04T00:00:00Z' };
  const path = capstonePath({ capstone: cap, card, readiness: 100, cfg: capstoneConfig({ sponsor_endorsement: true }), events });
  assertEquals(path.map((s: any) => s.key), ['card', 'chapters', 'submitted', 'accepted', 'sponsor', 'approved']);
  assertEquals(path[4].by_role, 'الراعي');
  assertEquals(path[5].method, 'sponsor');
  assertEquals(path[5].by, 'م. خالد');
  assert(!JSON.stringify(path).includes('s@x.sa'));
});

Deno.test('الأدوار من after.as ونوع الفاعل', () => {
  const path = capstonePath({ capstone: approvedCap, card, readiness: 100, cfg: null, events });
  const by = Object.fromEntries(path.map((s: any) => [s.key, s.by_role]));
  assertEquals(by.card, 'المستشار');
  assertEquals(by.submitted, 'القائد');
  assertEquals(by.accepted, 'المستشار');
  assertEquals(by.approved, 'المستشار');
  // بلا دليل فريق: «فريق البرنامج» بصفته، لا البريد
  assertEquals(path.find((s: any) => s.key === 'accepted').by, JOURNEY_WHO_AR.team);
  const admin = capstonePath({ capstone: approvedCap, card, cfg: null, events: [...events.slice(0, 4), ev('capstone.accept', '2026-11-03T00:00:00Z', { after: { as: 'admin' } })] });
  assertEquals(admin.find((s: any) => s.key === 'accepted').by_role, 'الإدارة');
  const sup = capstonePath({ capstone: approvedCap, card, cfg: null, events: [ev('capstone.accept', '2026-11-03T00:00:00Z', { after: { as: 'supervisor' } })] });
  assertEquals(sup.find((s: any) => s.key === 'accepted').by_role, 'المشرف العام');
});

Deno.test('كيف اعتُمدت: فرديًا، ضمن دفعة، تلقائيًا، دون تأييد', () => {
  assertEquals(approvalMethod(approvedCap, events), 'single');
  assertEquals(approvalMethod(approvedCap, [ev('capstone.approve-pending', '2026-11-05T00:00:00Z')]), 'bulk');
  assertEquals(approvalMethod({ ...approvedCap, approved_by: 'system' }, [ev('capstone.approve-held', '2026-11-05T00:00:00Z', { actor_type: 'system', actor: null })]), 'auto');
  assertEquals(approvalMethod(approvedCap, [ev('capstone.approve-waived', '2026-11-05T00:00:00Z')]), 'waived');
  assertEquals(approvalMethod({ status: 'accepted' }, events), null);
  const auto = capstonePath({ capstone: { ...approvedCap, approved_by: 'system' }, card, cfg: null, events: [ev('capstone.approve-held', '2026-11-05T00:00:00Z', { actor_type: 'system', actor: null })] });
  assertEquals(auto.at(-1).by_role, 'المنصة');
  assertEquals(auto.at(-1).method_ar, 'تلقائيًا بعد المهلة');
  assertEquals(auto.at(-1).by, null);
});

Deno.test('الخطوة الحالية: أول ما لم يتم، والمعادة ترجع إلى التقديم', () => {
  const draft = capstonePath({ capstone: { status: 'draft' }, card: { id: CARD, status: 'submitted' }, readiness: 40, cfg: null, events: [] });
  assertEquals(draft.map((s: any) => s.state), ['current', 'todo', 'todo', 'todo', 'todo']);
  assertEquals(draft[0].note, 'بانتظار الاعتماد');
  const ret = capstonePath({ capstone: { status: 'returned', submitted_at: '2026-10-25T00:00:00Z', revisions: 1 }, card, readiness: 90, cfg: null, events: events.slice(0, 3) });
  assertEquals(ret.find((s: any) => s.state === 'current').key, 'submitted');
  assert(ret.find((s: any) => s.key === 'submitted').note.startsWith('أُعيدت للتحسين'));
  const none = capstonePath({});
  assertEquals(none.length, 5);
  assert(PATH_ACTIONS.includes('capstone.approve-pending'));
});

Deno.test('الإعادة المتاحة', () => {
  assertEquals(returnsLeft({ revisions: 1 }, { max_revisions: 2 }), { used: 1, max: 2, left: 1 });
  assertEquals(returnsLeft({ revisions: 5 }, { max_revisions: 2 }).left, 0);
  assertEquals(returnsLeftAr(returnsLeft(null, { max_revisions: 2 })), 'الإعادة المتاحة: 2 من 2');
});

Deno.test('show_final_before_submit: مفتوح افتراضيًا، يُنظَّف ويُحفظ حين يُطفأ وحده', () => {
  assertEquals(CAPSTONE_DEFAULTS.show_final_before_submit, true);
  assertEquals(capstoneConfig(null).show_final_before_submit, true);
  assertEquals(capstoneConfig({ show_final_before_submit: 'no' }).show_final_before_submit, true);
  assertEquals(capstoneConfig({ show_final_before_submit: false }).show_final_before_submit, false);
  assertEquals(capstoneSettingsDiff({ show_final_before_submit: true }), {});
  assertEquals(capstoneSettingsDiff({ show_final_before_submit: false }), { show_final_before_submit: false });
});

Deno.test('finalScoreVisible وfinalScoreView: الحجب قبل التقديم بالإعداد، و«جزئي» بما لم يُقس', () => {
  const leader = { score: 70, coverage: 100, components: [{ key: 'a', label: 'المعالم', value: 80 }, { key: 'b', label: 'الوثيقة', value: 60 }] };
  const off = capstoneConfig({ show_final_before_submit: false }), on = capstoneConfig(null);
  assertEquals(finalScoreVisible({ status: 'draft' }, off), false);
  assertEquals(finalScoreVisible({ status: 'draft' }, on), true);
  assertEquals(finalScoreVisible({ status: 'returned' }, off), true);
  assertEquals(finalScoreVisible(null, off), false);
  assertEquals(finalScoreView(leader, { status: 'draft' }, off), null);
  const before = finalScoreView(leader, { status: 'draft' }, on);
  assertEquals(before.partial, true);
  assertEquals(before.partial_note, 'الوثيقة لم تُقدَّم بعد');
  const full = finalScoreView(leader, { status: 'approved' }, off);
  assertEquals(full.partial, false);
  assertEquals(full.score, 70);
  const missing = finalScoreView({ ...leader, coverage: 60, components: [{ label: 'المعالم', value: 80 }, { label: 'القياس النهائي', value: null }] }, { status: 'submitted' }, off);
  assertEquals(missing.partial, true);
  assertEquals(missing.unmeasured, ['القياس النهائي']);
  assertEquals(missing.partial_note, 'لم يُقس بعد: القياس النهائي. تغطية الأوزان 60٪');
  assertEquals(finalScoreView(null, { status: 'approved' }, on), null);
});

// ── حارس دائم: لا بريد في أي خطوة من مسار المبادرة، للإدارة والخبير والمشارك ──
const { pathEmails }: any = await import('./capstone-path.js');
const { staffDirectory }: any = await import('./journey-who.js');
const noAt = (path: any[]) => path.every((s: any) => !JSON.stringify(s).includes('@'));

Deno.test('مسار المبادرة: الفريق اسمًا وصفة من دليل الفريق، و«الفريق» لمن لم يُعرف، ولا بريد أبدًا', () => {
  const people = staffDirectory({ experts: [{ email: 'ADV@mi.sa', full_name: 'د. نورة', roles: ['advisor'] }], admins: [{ email: 'boss@mi.sa', name: 'أحمد', role_id: 'r1' }], roles: [{ id: 'r1', name_ar: 'مدير البرنامج' }] });
  const path = capstonePath({ capstone: approvedCap, card, readiness: 100, cfg: null, events, participant: { full_name: 'سارة' }, people });
  const acc = path.find((s: any) => s.key === 'accepted');
  assertEquals(acc.by, 'د. نورة');
  assert(acc.by_role);
  assertEquals(path.find((s: any) => s.key === 'approved').by, 'د. نورة');
  assert(noAt(path));
  assertEquals(pathEmails({ capstone: approvedCap, events }).sort(), ['adv@mi.sa', 'leader@x.sa'].sort());
  // غير معروف في الدليل
  const unknown = capstonePath({ capstone: { ...approvedCap, approved_by: 'ghost@mi.sa', reviewed_by: 'ghost@mi.sa' }, card, cfg: null, events: [], people });
  assertEquals(unknown.find((s: any) => s.key === 'approved').by, JOURNEY_WHO_AR.team);
  assert(noAt(unknown));
});

Deno.test('حارس: لا «@» في أي خطوة لحمولات الإدارة والخبير والمشارك، مهما كانت المدخلات', () => {
  const caps = [
    approvedCap,
    { ...approvedCap, approved_by: 'sponsor:s@x.sa', sponsor_status: 'endorsed', sponsor_name: 'sp@x.sa' },
    { ...approvedCap, approved_by: 'x@y.z', sponsor_waived: true },
    { status: 'accepted', reviewed_by: 'r@y.z', score: 70 },
    { status: 'returned', submitted_at: '2026-11-02T00:00:00Z' },
    { status: 'draft' },
  ];
  const evs = [...events, ev('capstone.approve-waived', '2026-11-04T00:00:00Z', { actor: 'w@mi.sa' }), ev('capstone.approve-pending', '2026-11-05T00:00:00Z', { actor: 'bulk@mi.sa' })];
  const cfgs = [null, { sponsor_endorsement: true }];
  const parts = [{ full_name: 'سارة' }, { full_name: 'leader@x.sa' }, null];
  for (const capstone of caps) for (const cfg of cfgs) for (const participant of parts) for (const people of [new Map(), staffDirectory({ experts: [{ email: 'adv@mi.sa', full_name: 'د. نورة' }] })]) {
    // الإدارة والخبير يقرآن المسار كاملًا (adminGet)، والمشارك خطوة البطاقة وحدها (cardStepFor)
    const path = capstonePath({ capstone, card, readiness: 90, cfg, events: evs, participant, people });
    assert(noAt(path), JSON.stringify(path));
    const own = capstonePath({ card, events: evs }).find((s: any) => s.key === 'card');
    assert(!JSON.stringify(own).includes('@'));
  }
});

Deno.test('مسار المبادرة: الصفة صفة التصرف من السجل لا لقب الدليل، واسم راعٍ كُتب بريدًا يبقى «الراعي»', () => {
  // خبير بصفتين قبل الوثيقة مشرفًا عامًا: الصفة من after.as، والاسم من الدليل
  const people = staffDirectory({ experts: [{ email: 'two@mi.sa', full_name: 'د. هند', roles: ['advisor', 'supervisor'] }] });
  const evs = [ev('capstone.accept', '2026-11-03T00:00:00Z', { actor: 'two@mi.sa', actor_type: 'system', after: { as: 'supervisor' } })];
  const acc = capstonePath({ capstone: { status: 'accepted', reviewed_by: 'two@mi.sa' }, events: evs, people }).find((s: any) => s.key === 'accepted');
  assertEquals(acc.by, 'د. هند');
  assertEquals(acc.by_role, 'المشرف العام');
  const sp = capstonePath({ capstone: { ...approvedCap, sponsor_status: 'endorsed', sponsor_name: 'sp@x.sa' }, cfg: { sponsor_endorsement: true }, events: [] }).find((s: any) => s.key === 'sponsor');
  assertEquals(sp.by, 'الراعي');
  assertEquals(sp.by_role, 'الراعي');
});
