// الحكم على العمل لا على صاحبه (قرار المالك): محكّم اللجنة والرأي الثاني لا يصلهما اسم المشارك ولا جهته ولا بريده ولا هاتفه
// في أي رد أو إشعار، ومكانها اسم محايد ثابت. ومن يرشد المشارك ومن يشرف عليه يقرؤونه كما كان. قاعدة في الذاكرة بلا شبكة.
import './_test_env.ts';
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1.0.19';
import { installFake } from './_fake_db.ts';
import { BLIND_AR, PANEL_AR } from './labels.js';
const { blindJudgeDoc, blindOwnerCell } = await import('./blind-doc.js');
const { blindLabel, blindNumbers } = await import('./blind-name.js');
const BN = await import('./blind-name.ts');
const JT = await import('./panel-judge.ts');
const PN = await import('./panel.ts');
const S = await import('./capstone-second.ts');
const F = await import('./file.ts');
const IL = await import('./initiative-list.ts');
const M = await import('./messages.ts');
const { docFingerprint } = await import('./doc-quality.js');
const { resetFallbackCache } = await import('./fallback-advisor.ts');
const { resetSettingsCache } = await import('./settings.ts');

type Row = Record<string, any>;
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const P = U(970001), P2 = U(970002), C = U(970010), V1 = U(970020), V2 = U(970021), PR = U(970030), O = U(970035), LEAD = U(970040), JUDGE = U(970041), PEER = U(970042), SECOND = U(970043);
const A1 = U(970050), A2 = U(970051), A3 = U(970052), S1 = U(970055), CARD = U(970060), RACI = U(970061);
const at = '2026-12-02T00:00:00Z';
// كل ما يعرّف بالمشارك وجهته وفريقه بصيغه المبنية
const PHONE = `+966${'5'}${'01234567'}`;
const IDENTITY = ['سلمان الحربي', 'Salman Alharbi', 'salman@example.test', PHONE, 'مدير المشاريع في الأمانة', 'أمانة المدينة', 'https://example.test/logo.png', 'بلدية الشاطئ', 'هند القحطاني', 'hind@example.test', 'فهد الدوسري', 'نورة السبيعي', P, P2, `MI-CP-${P.slice(0, 8).toUpperCase()}`];
const none = (r: unknown, what: string) => { const s = JSON.stringify(r); for (const x of IDENTITY) assert(!s.includes(x), `${what}: ${x}`); };
const expert = (id: string, k: string) => ({ id, email: `${k}@example.test`, full_name: `خبير ${k}`, status: 'active', roles: ['advisor'] });
const person = (id: string, over: Row = {}) => ({ id, full_name: 'سلمان الحربي', name_en: 'Salman Alharbi', email: 'salman@example.test', phone: PHONE, job_title: 'مدير المشاريع في الأمانة', employer_name: 'بلدية الشاطئ', organization_id: O, organization_name: 'أمانة المدينة',
  is_demo: false, is_test: false, status: 'enrolled', ...over });
const model = (id: string, key: string, title_ar: string, dimension: string | null, fields: Row[], sort: number) => ({ id, key, title_ar, dimension, fields, capstone_sort: sort, status: 'published' });
const FREE = 'كتبت هذا الهدف بنفسي عن أثر المبادرة على المراجعين';

function world(o: { status?: string; guided?: boolean; team?: boolean } = {}) {
  const t: Record<string, Row[]> = {
    participants: [person(P), person(P2, { full_name: 'نورة السبيعي', email: 'noura@example.test' })],
    organizations: [{ id: O, name: 'أمانة المدينة', logo: 'https://example.test/logo.png', color: '#112233', status: 'active' }],
    capstones: [P, P2].map((id) => ({ id, participant_id: id, status: o.status || 'accepted', revisions: 2, submitted_at: '2026-12-01T00:00:00Z', reviewed_at: at, reviewed_by: 'lead@example.test', approved_at: o.status === 'approved' ? at : null,
      score: 83, scores: { a: 4 }, sponsor_status: 'endorsed', sponsor_name: 'هند القحطاني', sponsor_email: 'hind@example.test', doc_options: {}, summary_ar: 'خلاصة المبادرة' })),
    cohorts: [{ id: C, name: 'الدفعة الأولى', status: 'running', is_default: false, organization_id: null, starts_on: '2026-10-01', ends_on: null, advisor_expert_id: LEAD, program_id: PR, team_enabled: true }],
    programs: [{ id: PR, name: 'برنامج', is_default: true, capstone_settings: {}, final_eval: null }],
    enrollments: [P, P2].map((participant_id) => ({ participant_id, cohort_id: C, status: 'active', created_at: '2026-10-01T00:00:00Z' })),
    cohort_group_members: [], cohort_groups: [], app_settings: [], final_evaluations: [], audit_log: [], participant_mail_prefs: [],
    learning_models: [
      model(CARD, 'initiative-charter', 'بطاقة المبادرة', 'impact', [{ key: 'title', label: 'اسم المبادرة', type: 'text' }, { key: 'objective', label: 'الهدف', type: 'textarea' }, { key: 'host', label: 'الجهة المستضيفة', type: 'text' }, { key: 'sponsor', label: 'الراعي', type: 'text' }, { key: 'sponsor_email', label: 'بريد الراعي', type: 'text' }], 1),
      model(RACI, 'governance', 'الحوكمة', 'leadership', [{ key: 'raci', label: 'مصفوفة المسؤوليات', type: 'table', columns: ['حزمة العمل أو القرار', 'المسؤول R', 'المحاسب A', 'المستشار C', 'المُطّلع I'] }], 2)],
    model_submissions: [
      { id: U(970070), participant_id: P, model_id: CARD, status: 'reviewed', answers: { title: 'تسريع الخدمة', objective: FREE, host: 'بلدية الشاطئ', sponsor: 'هند القحطاني: وكيلة الأمانة', sponsor_email: 'hind@example.test' }, submitted_at: at },
      { id: U(970071), participant_id: P, model_id: RACI, status: 'reviewed', answers: { raci: [['1.1 التصميم', 'فهد الدوسري', 'سلمان الحربي', 'مدير المشروع', 'فريق التقنية'], ['1.2 التنفيذ', 'مدير المشروع: فهد الدوسري', 'اللجنة التوجيهية', '', 'فهد الدوسري']] }, submitted_at: at }],
    capstone_versions: [V1, V2].map((id, i) => ({ id, participant_id: i ? P2 : P, version: 3, kind: 'submit', snapshot: { sections: [] }, created_at: at })),
    capstone_assessments: [], experts: [expert(LEAD, 'lead'), expert(JUDGE, 'judge'), expert(PEER, 'peer'), expert(SECOND, 'second')],
    cohort_experts: o.team === false ? [] : [{ cohort_id: C, expert_id: JUDGE, role: 'member', status: 'active' }],
    expert_requests: o.guided ? [{ participant_id: P, expert_id: JUDGE, role: 'coach', status: 'accepted' }] : [],
    placements: [P, P2].flatMap((participant_id) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ participant_id, dimension, level: 'intermediate', approved_at: at }))),
    cohort_panels: [{ cohort_id: C, enabled: true, seats: 3, per_initiative: 2, review_days: 7, grace_days: 2, chair_expert_id: JUDGE }],
    panel_members: [JUDGE, PEER].map((expert_id) => ({ cohort_id: C, expert_id, status: 'accepted', brief_ack_at: at })),
    panel_assignments: [[A1, P, V1, JUDGE], [A2, P, V1, PEER], [A3, P2, V2, JUDGE]].map(([id, participant_id, version_id, expert_id], i) => ({ id, participant_id, version_id, cohort_id: C, expert_id, status: 'assigned', due_date: '2026-12-30T00:00:00Z', no_conflict_at: at,
      opened_at: at, settings_snapshot: {}, created_at: `2026-12-0${2 + i}T00:00:00Z` })),
    capstone_second_opinions: [{ id: S1, participant_id: P, version_id: V1, first_id: null, expert_id: SECOND, status: 'open', due_date: '2026-12-30', triggers: ['borderline'], created_at: at }],
    participant_notifications: [],
  };
  installFake(t, { embed: (n, r, all) => (n === 'model_submissions' ? { learning_models: all.learning_models.find((x) => x.id === r.model_id) || null, participants: all.participants.find((x) => x.id === r.participant_id) || null }
    : n === 'capstones' ? { participants: all.participants.find((x) => x.id === r.participant_id) || null } : n === 'cohort_group_members' ? { cohort_groups: null } : null) });
  resetFallbackCache(); resetSettingsCache();
  return t;
}
const quiet = async <T>(fn: () => Promise<T>) => { const real = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = real; } };
const who = (t: Record<string, Row[]>, id: string) => t.experts.find((x) => x.id === id) as any;
const LABEL = /^مشارك \d{3}$/;

Deno.test('الرقم المحايد: ثابت عند كل اللجنة، لا يتغير بإضافة إسناد ولا بترتيب الصفوف، ولا يتكرر، ولا يتبع ترتيب التقديم', () => {
  const rows = Array.from({ length: 300 }, (_, i) => ({ id: `a${i}`, participant_id: `p${i}`, seed: `v-${i * 7919}`, created_at: new Date(Date.UTC(2026, 0, 1) + i * 6e4).toISOString() }));
  const all = blindNumbers(rows);
  assertEquals(new Set(all.values()).size, 300, 'بلا تصادم');
  assertEquals([...blindNumbers([...rows].reverse())].sort(), [...all].sort(), 'بأي ترتيب قراءة');
  const first = blindNumbers(rows.slice(0, 200));
  for (const [p, n] of first) assertEquals(all.get(p), n, 'إسناد لاحق لا يغيّر رقمًا سابقًا');
  // نسخة ثانية للمشارك نفسه: رقمه الأول
  assertEquals(blindNumbers([...rows, { id: 'z', participant_id: 'p3', seed: 'أخرى', created_at: '2027-01-01T00:00:00Z' }]).get('p3'), all.get('p3'));
  const seq = rows.map((r) => all.get(r.participant_id) as number);
  const up = seq.slice(1).filter((n, i) => n > seq[i]).length;
  assert(up > 100 && up < 200, 'لا يصعد مع الإسناد ولا ينزل');
  assertEquals([blindLabel(312), blindLabel(null)], ['مشارك 312', 'مشارك']);
  // أكثر من الخانات الثلاث: يبقى فريدًا
  assertEquals(new Set(blindNumbers(Array.from({ length: 1200 }, (_, i) => ({ id: `b${i}`, participant_id: `q${i}`, seed: `s${i}` }))).values()).size, 1200);
});

Deno.test('أعمدة المسؤولية: الدور يبقى واسم الشخص يصير رقمًا واحدًا أينما تكرر، والخلية الفارغة تبقى فارغة', () => {
  const seen: string[] = [];
  const alias = (n: string) => { if (!seen.includes(n)) seen.push(n); return BLIND_AR.owner(seen.indexOf(n) + 1); };
  const cell = (v: unknown) => blindOwnerCell(v, alias);
  assertEquals(['مدير المشروع', 'فريق التقنية', 'اللجنة التوجيهية', 'مدير الموارد البشرية', '', '3', null].map(cell), ['مدير المشروع', 'فريق التقنية', 'اللجنة التوجيهية', 'مدير الموارد البشرية', '', '3', null]);
  assertEquals(['فهد الدوسري', 'مدير المشروع فهد الدوسري', 'مدير المشروع: فهد الدوسري', 'العتيبي', 'فهد الدوسري، Sara Ali'].map(cell), ['عضو 1', 'مدير المشروع عضو 1', 'مدير المشروع: عضو 1', 'عضو 2', 'عضو 1، عضو 3']);
  // اسم العائلة بعد كلمة دور يُحجب ولو بدأ بأل، والكلمة المجهولة اسم حتى تُعرف
  const one = (v: string) => blindOwnerCell(v, () => 'عضو');
  assertEquals(['المهندس العتيبي', 'مدير المشروع القحطاني', 'المدير الحربي', 'الاستشاري الحربي', 'أمين الحربي', 'المدير سلامة', 'مدير عام السعيد', 'علي'].map(one),
    ['المهندس عضو', 'مدير المشروع عضو', 'المدير عضو', 'الاستشاري عضو', 'عضو', 'المدير عضو', 'مدير عام عضو', 'عضو']);
  // ولا يُحجب دور ولا إدارة
  for (const v of ['أخصائية التمريض', 'مسؤول تواصل', 'مدير الجودة والتميز', 'أمين المستودع', 'مسؤول سلامة', 'المدير التنفيذي', 'إدارة السلامة', 'فريق الأمن السيبراني']) assertEquals(one(v), v);
});

Deno.test('المحكّم: القائمة والوثيقة والملخص والرسائل بلا اسم ولا جهة ولا بريد ولا هاتف، والاسم المحايد واحد عند اللجنة', async () => {
  for (const status of ['submitted', 'accepted', 'approved']) {
    const t = world({ status });
    const list: Row = await quiet(() => JT.xpPanelItems(who(t, JUDGE), {}));
    none(list, `panel-items ${status}`);
    assertEquals(list.items.length, 2);
    for (const x of list.items) assert(LABEL.test(x.name), x.name);
    assert(!('orgs' in list) && list.items.every((x: Row) => !('org' in x) && x.cohort === 'الدفعة الأولى'));
    const mine = list.items.find((x: Row) => x.id === A1).name;
    const peer: Row = await quiet(() => JT.xpPanelItems(who(t, PEER), {}));
    assertEquals(peer.items[0].name, mine, 'الاسم نفسه عند زميله');
    const open: Row = await quiet(() => JT.xpPanelOpen(who(t, JUDGE), { id: A1 }));
    none(open, `panel-open ${status}`);
    assertEquals([open.name, open.doc.meta.participant.name, open.doc.meta.version, open.doc.meta.status, open.doc.meta.approved_at, open.doc.meta.org], [mine, mine, null, 'submitted', null, null]);
    const s = JSON.stringify(open);
    assert(!s.includes('"score":83') && !s.includes('"approved"') && !('tracking' in open.doc) && !('issued' in open.doc));
    // العمل نفسه يصل كما كتبه المشارك
    assert(s.includes(FREE) && s.includes('تسريع الخدمة') && s.includes('مدير المشروع') && s.includes(BLIND_AR.owner(1)));
    // وما أخفي يُقال إنه محجوب لا ناقص
    const card = open.doc.sections.find((x: Row) => x.key === 'initiative-charter');
    assertEquals(card.fields.filter((f: Row) => ['host', 'sponsor', 'sponsor_email'].includes(f.key)).map((f: Row) => f.value), [BLIND_AR.hidden, BLIND_AR.hidden, BLIND_AR.hidden]);
  }
});

Deno.test('ملخص الرئيس: صفه ورسالة نجاحه وإشعاره بالاسم المحايد', async () => {
  const t = world();
  t.panel_assignments.forEach((a) => { if (a.version_id === V1) a.status = 'submitted'; });
  t.capstone_assessments.push({ id: U(970090), participant_id: P, version_id: V1, kind: 'panel', decision: 'panel_close', created_at: at });
  const list: Row = await quiet(() => JT.xpPanelItems(who(t, JUDGE), {}));
  assertEquals(list.summaries.length, 1);
  assertEquals(list.summaries[0].name, list.items.find((x: Row) => x.id === A1).name);
  none(list, 'summaries');
  const r: Row = await quiet(() => JT.xpPanelSummary(who(t, JUDGE), { version_id: V1, text: 'رأت اللجنة أن المبادرة واضحة الهدف وقابلة للقياس.' }));
  assertEquals(r.success, true);
  none(r, 'summary');
  none(t.participant_notifications, 'summary note');
  assertEquals(t.participant_notifications[0].title, PANEL_AR.notes.summary_done.title(list.summaries[0].name));
});

Deno.test('إشعارات اللجنة: تُكتب بالاسم المحايد، وما حُفظ بالاسم قبل الحجب يُعرض محايدًا في مركز الرسائل ولا يعود غير مقروء', async () => {
  const t = world();
  const name = (await JT.xpPanelItems(who(t, JUDGE), {}) as Row).items.find((x: Row) => x.id === A1).name;
  await quiet(() => PN.dueChanged(A1, JUDGE, P, '2026-12-31T00:00:00Z'));
  assertEquals(t.participant_notifications.length, 1);
  assertEquals(t.participant_notifications[0].title, PANEL_AR.notes.assigned.title(name));
  none(t.participant_notifications, 'note');
  // عناوين قديمة بالاسم، لبند ولملخص، ومعها عضوية بلا اسم
  t.participant_notifications.length = 0;
  const note = (ref: string, title: string): Row => ({ id: `n-${ref}`, expert_id: JUDGE, category: 'panel', ref, title, excerpt: '', created_at: at, read_at: at, action_until: '2027-01-01T00:00:00Z', resolved_at: null });
  t.participant_notifications.push(note(`panel:a:${A1}`, PANEL_AR.notes.late.title('سلمان الحربي')), note(`panel:s:${V1}`, PANEL_AR.notes.summary.title('سلمان الحربي')), note(`panel:m:${C}`, PANEL_AR.notes.invited.title()));
  const box: Row = await quiet(() => M.list(M.expertOwner(who(t, JUDGE))));
  none(box.items.map((x: Row) => x.title), 'messages');
  assertEquals(box.items.map((x: Row) => x.title).sort(), [PANEL_AR.notes.late.title(name), PANEL_AR.notes.summary.title(name), PANEL_AR.notes.invited.title()].sort());
  const { panelNote } = await import('./panel-notes.ts');
  await panelNote(JUDGE, `panel:a:${A1}`, 'late', { name });
  const row = t.participant_notifications.find((x) => x.ref === `panel:a:${A1}`) as Row;
  assertEquals([row.title, row.read_at], [PANEL_AR.notes.late.title(name), at], 'صُحح العنوان وبقي مقروءًا');
});

Deno.test('الرأي الثاني: الصندوق والوثيقة والبريد بلا هوية، ولا دفعة، ومستقل عن الجهات', async () => {
  const t = world();
  const box: Row = await quiet(() => S.xpSecondInbox(who(t, SECOND)));
  none(box, 'second inbox');
  assertEquals([box.items.length, box.items[0].independent, LABEL.test(box.items[0].name)], [1, true, true]);
  const got: Row = await quiet(() => S.xpSecondGet(who(t, SECOND), { id: S1 }));
  none(got, 'second doc');
  assertEquals([got.name, got.doc.meta.participant.name, got.doc.meta.cohort], [box.items[0].name, box.items[0].name, null]);
  none(S.secondRequestMail('خبير', 'https://example.test/x', '2026-12-30'), 'second mail');
});

Deno.test('مسار الفريق: محكّم لا يصل المشارك إلا بفريق الدفعة يقرؤه بلا هوية ولا يُبحث عنه باسمه، ومن يرشده والمشرف كما كان', async () => {
  let t = world();
  const name = (await JT.xpPanelItems(who(t, JUDGE), {}) as Row).items.find((x: Row) => x.id === A1).name;
  // الصف يُفتح بمفتاح بنده، فلا يخرج معرّف المشارك في رد ولا تُفتح الوثيقة به
  const key = `item-${A1}`;
  for (const f of [F.capstoneDoc, F.capstoneDocExport]) assertEquals(((await assertRejects(() => quiet(() => f(who(t, JUDGE), { participant_id: P }) as Promise<any>))) as any).code, 'blind');
  const doc: Row = await quiet(() => F.capstoneDoc(who(t, JUDGE), { participant_id: key }));
  none(doc, 'team doc');
  assertEquals([doc.doc.meta.participant.name, doc.org_name ?? null, doc.changes ?? null], [name, null, null]);
  none(await quiet(() => F.capstoneDocExport(who(t, JUDGE), { participant_id: key })), 'team export doc');
  assertEquals(((await assertRejects(() => quiet(() => F.capstoneJourney(who(t, JUDGE), { participant_id: key })))) as any).code, 'independent');
  const list: Row = await quiet(() => IL.xpList(who(t, JUDGE), { page: 1, ids: true }));
  none(list, 'team list');
  assertEquals(list.rows.find((r: Row) => r.full_name === name).participant_id, key);
  assertEquals([...list.ids].sort(), [`item-${A1}`, `item-${A3}`]);
  assertEquals((await quiet(() => IL.xpList(who(t, JUDGE), { page: 1, q: 'سلمان' })) as Row).total, 0);
  none(await quiet(() => IL.xpExport(who(t, JUDGE), {})), 'team list export');
  // المستشار: الاسم والجهة والدفعة كما كانت، ومعها في رأس الصفحة
  const adv: Row = await quiet(() => F.capstoneDoc(who(t, LEAD), { participant_id: P }));
  assertEquals([adv.doc.meta.participant.name, adv.doc.meta.version, adv.org_name, adv.cohort_name], ['سلمان الحربي', 3, 'أمانة المدينة', 'الدفعة الأولى']);
  // محكّم يرشد المشارك بخدمة: رؤية الإرشاد كما كانت، ورؤية التحكيم محجوبة
  t = world({ guided: true });
  assertEquals((await quiet(() => F.capstoneDoc(who(t, JUDGE), { participant_id: P })) as Row).doc.meta.participant.name, 'سلمان الحربي');
  none(await quiet(() => JT.xpPanelOpen(who(t, JUDGE), { id: A1 })), 'judge who guides');
  // القاعدة نفسها في القائمة والبحث والتنزيل: من يرشده باسمه، ومن لا يرشده محايد، وتقييم غيره محجوب عن الاثنين
  for (const role of ['coach', 'mentor', 'advisor']) {
    t = world({ guided: true });
    t.expert_requests[0].role = role;
    const rows: Row = await quiet(() => IL.xpList(who(t, JUDGE), { page: 1 }));
    const byId = (id: string, l: Row) => l.rows.find((r: Row) => r.participant_id === id);
    assertEquals([byId(P, rows).full_name, byId(P, rows).score, byId(P, rows).status], ['سلمان الحربي', null, 'submitted'], role);
    assert(LABEL.test(byId(`item-${A3}`, rows).full_name) && !JSON.stringify(rows).includes('نورة السبيعي'), role);
    assertEquals((await quiet(() => IL.xpList(who(t, JUDGE), { page: 1, q: 'سلمان' })) as Row).total, 1, role);
    assertEquals((await quiet(() => IL.xpList(who(t, JUDGE), { page: 1, q: 'نورة' })) as Row).total, 0, role);
    assertEquals(byId(P, await quiet(() => IL.xpExport(who(t, JUDGE), {})) as Row).full_name, 'سلمان الحربي', role);
  }
});

Deno.test('صندوق المحكّم (xp.reviews وتحميل اللوحة المسبق): ما يحكم عليه لا يظهر في «للاطلاع» باسم صاحبه، وتعذّر معرفته يُغلق القائمة', async () => {
  let t = world({ status: 'submitted' });
  const V = await import('./advisor.ts');
  const r: Row = await quiet(() => V.reviews(who(t, JUDGE)));
  none(r, 'reviews');
  assertEquals([r.success, r.team_items, r.to_read, r.team_error ?? null], [true, [], 0, null]);
  // اللوحة نفسها كما يجمعها الموجّه: القرارات والمشاركون والأقران والتحكيم والرأي الثاني
  const e = who(t, JUDGE);
  const PR_ = await import('./peer.ts');
  for (const [k, f] of Object.entries({ participants: () => F.participants(e), peer: () => PR_.expertList(e), panel: () => JT.xpPanelItems(e, {}), second: () => S.xpSecondInbox(e) })) none(await quiet(f as () => Promise<any>), `dashboard ${k}`);
  // عضو فريق لا يحكم على أحد: يرى الاسم كما كان. ومن يرشد من يحكم عليه يراه بلا عدد جولاته
  t = world({ status: 'submitted' }); t.panel_assignments = t.panel_assignments.filter((x) => x.expert_id !== JUDGE); t.panel_members = t.panel_members.filter((x) => x.expert_id !== JUDGE);
  assertEquals(((await quiet(() => V.reviews(who(t, JUDGE)))) as Row).team_items.map((x: Row) => [x.participants.full_name, x.revisions]).sort(), [['سلمان الحربي', 2], ['نورة السبيعي', 2]].sort());
  t = world({ status: 'submitted', guided: true });
  assertEquals(((await quiet(() => V.reviews(who(t, JUDGE)))) as Row).team_items.map((x: Row) => [x.participants.full_name, x.revisions]), [['سلمان الحربي', null]]);
  // تعذّرت قراءة مهامه: لا قائمة ولا أسماء، ويُقال إنها تعذّرت
  t = world({ status: 'submitted' });
  installFake(t, { fail: (table: string) => (table === 'panel_assignments' ? { message: 'down' } : null) } as any);
  const bad: Row = await quiet(() => V.reviews(who(t, JUDGE)));
  assertEquals([bad.team_items, bad.team_error], [[], true]);
  none(bad, 'reviews when blind scope is down');
});

Deno.test('الإجراء الجماعي لا يحوّل معرّفًا إلى اسم: ما لا يقرّره المحكّم يعود بلا اسم، ومن الفلتر بمفتاح صفه', async () => {
  const t = world();
  const { xpBulk } = await import('./capstone-bulk.ts');
  const names = (r: Row) => [...(r.skipped || []), ...(r.failed || [])].map((x: Row) => x.name);
  for (const dry of [true, false]) {
    const ids: Row = await quiet(() => xpBulk(who(t, JUDGE), { op: 'approve', ids: [P, P2], dry }));
    // الرقم المحايد كذلك لا يعود بجانب معرّف أرسله هو
    assertEquals(names(ids), [null, null]);
    for (const x of ['سلمان الحربي', 'نورة السبيعي', 'مشارك ']) assert(!JSON.stringify([ids.skipped, ids.failed, ids.names]).includes(x), x);
    const got: Row = await quiet(() => xpBulk(who(t, JUDGE), { op: 'approve', filters: {}, dry }));
    none(got, 'bulk by filter');
    assert(names(got).length === 2 && names(got).every((n) => LABEL.test(n)));
  }
  // غير المحكّم يقرأ الاسم كما كان
  const lead: Row = await quiet(() => xpBulk(who(t, LEAD), { op: 'approve', ids: [P], dry: true }));
  assert(JSON.stringify(lead).includes('سلمان الحربي'));
});

Deno.test('رئيس اللجنة: يبقى لا يعرف صاحب العمل بعد الإغلاق حتى يكتب الملخص، ولغيره تُفتح المسيرة بالإغلاق كما كانت', async () => {
  const t = world();
  t.cohort_experts.push({ cohort_id: C, expert_id: PEER, role: 'member', status: 'active' });
  t.panel_assignments = t.panel_assignments.filter((a) => a.version_id === V1);
  t.panel_assignments.forEach((a) => { a.status = 'submitted'; });
  t.capstone_assessments.push({ id: U(970090), participant_id: P, version_id: V1, kind: 'panel', decision: 'panel_close', created_at: at });
  const chair = who(t, JUDGE), peer = who(t, PEER), key = `item-${A1}`;
  const row = async (e: any) => ((await quiet(() => IL.xpList(e, { page: 1 }))) as Row).rows;
  const blinded = async () => { const rows = await row(chair); return rows.some((x: Row) => x.participant_id === key && LABEL.test(x.full_name)) && !JSON.stringify(rows).includes('سلمان الحربي'); };
  assert(await blinded(), 'القائمة بعد الإغلاق وقبل الملخص');
  none(await quiet(() => F.capstoneDoc(chair, { participant_id: key })), 'chair doc');
  assertEquals(((await assertRejects(() => quiet(() => F.capstoneDoc(chair, { participant_id: P })))) as any).code, 'blind');
  await assertRejects(() => quiet(() => F.capstoneJourney(chair, { participant_id: key })));
  // زميله ليس رئيسًا: انتهت مهمته بالإغلاق
  assertEquals((await JT.independentPids(PEER)).size, 0);
  assertEquals((await row(peer)).find((x: Row) => x.participant_id === P).full_name, 'سلمان الحربي');
  assertEquals(((await quiet(() => F.capstoneJourney(peer, { participant_id: P }))) as Row).success, true);
  // رئيس بلا بند له فيها كذلك، وبالرقم المحايد نفسه
  const label = (await row(chair)).find((x: Row) => x.participant_id === key).full_name;
  const own = t.panel_assignments.splice(t.panel_assignments.findIndex((a) => a.id === A1), 1)[0];
  const alone = (await row(chair)).find((x: Row) => LABEL.test(x.full_name || ''));
  assertEquals([alone.participant_id, JSON.stringify(await row(chair)).includes(P)], [`item-${A2}`, false]);
  t.panel_assignments.push(own);
  assertEquals((await row(chair)).find((x: Row) => x.participant_id === key).full_name, label);
  // كُتب الملخص: يقرأ كما يقرأ فريقه
  t.capstone_assessments.push({ id: U(970091), participant_id: P, version_id: V1, kind: 'panel', decision: 'panel_summary', created_at: at });
  assertEquals((await row(chair)).find((x: Row) => x.participant_id === P).full_name, 'سلمان الحربي');
  assertEquals(((await quiet(() => F.capstoneDoc(chair, { participant_id: P }))) as Row).doc.meta.participant.name, 'سلمان الحربي');
});

Deno.test('من هو مستشار الدفعة ومحكّم فيها: صفحة القرار باسمه، وصفحة التحكيم بلا اسم', async () => {
  const t = world();
  t.panel_assignments.push({ ...t.panel_assignments[0], id: U(970059), expert_id: LEAD, created_at: '2026-12-09T00:00:00Z' });
  const lead = who(t, LEAD);
  none(await quiet(() => JT.xpPanelItems(lead, {})), 'lead items');
  none(await quiet(() => JT.xpPanelOpen(lead, { id: U(970059) })), 'lead open');
  assertEquals((await quiet(() => F.capstoneDoc(lead, { participant_id: P })) as Row).doc.meta.participant.name, 'سلمان الحربي');
});

Deno.test('تعذّر قراءة الإسنادات لا يعيد الاسم: «مشارك» بلا رقم', async () => {
  installFake({ panel_assignments: [{ id: A1, participant_id: P, cohort_id: C, version_id: V1, created_at: at }], participants: [person(P)] }, { fail: (table: string) => (table === 'panel_assignments' ? { message: 'down' } : null) } as any);
  assertEquals(await quiet(() => BN.panelNameOf(P, C)), BLIND_AR.unknown);
});

Deno.test('الوثيقة المحايدة: قائمة سماح، فحقل جديد لا يصل، والأصل لا يتغير، والبصمة منها', () => {
  const doc: Row = { meta: { ref: 'MI-CP-AAAA', version: 4, status: 'approved', participant: { name: 'سلمان الحربي' }, org: { name: 'أمانة المدينة' }, initiative: 'م', cohort: 'د', future_field: 'أمانة المدينة' }, future: 'سلمان الحربي', sections: [], issued: { fingerprint: 'X' }, tracking: {}, review_levels: { live: true, frameworks: [] } };
  const b: Row = blindJudgeDoc(doc, 'مشارك 312');
  none(b, 'allow list');
  assertEquals([b.meta.ref, b.meta.version, b.meta.status, b.review_levels.live, b.decisions], ['MI-CP-312', null, 'submitted', false, []]);
  assertEquals(doc.meta.participant.name, 'سلمان الحربي');
  assert(docFingerprint(b) !== docFingerprint(doc));
  assertEquals(blindJudgeDoc(null, 'x'), null);
});
