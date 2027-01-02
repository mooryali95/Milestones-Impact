// بوابة بطاقة المبادرة لكل دفعة (قرار المالك 2026-11-30: «تنطلق، مع إعداد لكل دفعة»): الحسم في acceptOf وحدها،
// والإنصاف في انتظار المراجع، وبند «راجع بطاقتك»، والتصعيد بعد يومي عمل، وإجراء الفريق
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acceptOf, cardGateOf, cleanCardGate, CARD_GATES, CARD_GATE_AR, CARD_WITH_DOCUMENT, modelStatus, milestoneStatuses, cardWaitStages, cardReviewGrace } from '../../supabase/functions/leaders-api/logic.js';
import { docHead } from './doc-step.js';
import { canSubmit, cardBoundChapters, cardGate, cardPasses, cardReadLineAr, cardStartLineAr, cardStartTitleAr, cardWaitLineAr, cardWaitTitleAr, cardReviewTask, cardTeamActionOpen, cardGateMailLineAr, cardPendingNote, cardReturnLockedAr, cardSubmittedLineAr, CARD_PENDING_MAIL_AR, CARD_PENDING_REVIEWER_AR, CARD_RETURN_ACCEPTED_AR, CARD_RETURN_LOCKED_AR, CARD_WAIT_LINE_AR, submitTasks, workingDaysSince } from '../../supabase/functions/leaders-api/capstone.js';
import { MIGRATIONS, MIGRATION_GATES } from '../../supabase/functions/leaders-api/migrations.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const CARD = { model_key: 'initiative-charter', accept: 'reviewed' };
const models = (status, extra = {}) => ({ 'initiative-charter': { model_id: 'm1', status, ...extra } });

describe('acceptOf: المصدر الواحد لبوابة البطاقة', () => {
  it('الأصل provisional، والدفعة المفتوحة تنطلق دائمًا', () => {
    expect(CARD_GATES).toEqual(['provisional', 'approval', 'with_document']);
    expect(cardGateOf(null)).toBe('provisional');
    expect(cardGateOf({ card_gate: 'approval' })).toBe('approval');
    expect(cardGateOf({ card_gate: 'approval', is_default: true })).toBe('provisional');
    expect(cleanCardGate('')).toBe('provisional');
    expect(() => cleanCardGate('x')).toThrow();
  });
  it('إعداد الدفعة يُلغي config.accept للبطاقة وحدها', () => {
    expect(acceptOf(CARD, 'provisional')).toBe('submitted');
    expect(acceptOf({ ...CARD, accept: 'submitted' }, 'approval')).toBe('reviewed');
    expect(acceptOf({ model_key: 'raid', accept: 'reviewed' }, 'provisional')).toBe('reviewed');
  });
  it('provisional: تكتمل بالتسليم، والمعادة لا تقفل الرحلة ولو عُلّق احتسابها (returnSuspended لا يسري على البطاقة)', () => {
    expect(modelStatus(CARD, models('submitted')).done).toBe(true);
    expect(modelStatus(CARD, models('returned', { return_counts: false })).done).toBe(true);
    expect(modelStatus(CARD, models(null)).done).toBe(false);
  });
  it('approval: لا تكتمل إلا بالاعتماد', () => {
    expect(modelStatus(CARD, models('submitted'), 'approval').done).toBe(false);
    expect(modelStatus(CARD, models('reviewed'), 'approval').done).toBe(true);
  });
  it('اعتماد البطاقة يبقى شرط تسليم الوثيقة (cardGate بلا تغيير)', () => {
    expect(cardGate('submitted').ok).toBe(false);
    expect(cardGate('reviewed').ok).toBe(true);
  });
});

describe('with_document: اعتماد البطاقة ليس شرطًا لتقديم الوثيقة (القيمة الثالثة للإعداد نفسه)', () => {
  const W = CARD_WITH_DOCUMENT;
  const base = { status: 'draft', scope: 'project', initiative: 'م', sections: [], readiness: 100, checks: [] };
  const STATUSES = ['reviewed', 'submitted', 'returned', 'draft', null];
  it('الإعداد: قيمة معروفة تُحفظ وتُقرأ، والدفعة المفتوحة provisional دائمًا', () => {
    expect(W).toBe('with_document');
    expect(cardGateOf({ card_gate: W })).toBe(W);
    expect(cardGateOf({ card_gate: W, is_default: true })).toBe('provisional');
    expect(cardGateOf({ card_gate: 'x' })).toBe('provisional');
    expect(cleanCardGate(W)).toBe(W);
    expect(Object.keys(CARD_GATE_AR)).toEqual([...CARD_GATES]);
  });
  it('الرحلة كما في provisional تمامًا (acceptOf وmodelStatus)', () => {
    expect(acceptOf(CARD, W)).toBe(acceptOf(CARD, 'provisional'));
    for (const st of STATUSES) {
      const m = models(st, { return_counts: false });
      expect(modelStatus(CARD, m, W)).toEqual(modelStatus(CARD, m, 'provisional'));
    }
  });
  it('provisional وapproval وغياب الإعداد كما كانت: الاعتماد وحده يمر، بالنصوص نفسها', () => {
    const before = {
      reviewed: { state: 'approved', ok: true, reason: null },
      submitted: { state: 'waiting', ok: false, reason: 'بطاقة المبادرة بانتظار اعتماد المستشار. تُقدَّم الوثيقة بعد اعتمادها.' },
      returned: { state: 'returned', ok: false, reason: 'أُعيدت بطاقة المبادرة بملاحظات. عدّلها وقدّمها ليُعتمد اختيارها.' },
      draft: { state: 'none', ok: false, reason: 'قدّم بطاقة المبادرة ليعتمد المستشار اختيارها قبل تقديم الوثيقة.' },
    };
    for (const g of [undefined, null, 'provisional', 'approval', 'x']) {
      for (const st of STATUSES) expect(cardGate(st, g), `${g}/${st}`).toEqual(before[st || 'draft']);
      expect(canSubmit({ ...base, card: { status: 'submitted', gate: g } }).ok).toBe(false);
      expect(canSubmit({ ...base, card: { status: 'reviewed', gate: g } }).ok).toBe(true);
      expect(submitTasks({ ...base, card: { status: 'submitted', gate: g } }).required.map((x) => x.key)).toEqual(['card']);
    }
  });
  it('with_document: المسلَّمة تمر قبل اعتمادها، والمعادة وغير المسلَّمة تمنعان', () => {
    expect(cardGate('submitted', W)).toEqual({ state: 'waiting', ok: true, reason: null });
    expect(cardGate('reviewed', W)).toEqual(cardGate('reviewed'));
    expect(cardGate('returned', W)).toEqual(cardGate('returned'));
    expect(cardGate(null, W)).toEqual({ state: 'none', ok: false, reason: 'قدّم بطاقة المبادرة قبل تقديم الوثيقة.' });
    expect(canSubmit({ ...base, card: { status: 'submitted', gate: W } })).toEqual({ ok: true });
    expect(canSubmit({ ...base, card: { status: 'returned', gate: W } }).ok).toBe(false);
    expect(canSubmit({ ...base, card: { status: null, gate: W } }).reason).toBe('قدّم بطاقة المبادرة قبل تقديم الوثيقة.');
    // قائمة المهام لا تقول غير ما يقوله الزر: لا بند للبطاقة المسلَّمة، و«راجع بطاقتك» للمعادة كما هو
    expect(submitTasks({ ...base, card: { status: 'submitted', gate: W } }).required).toEqual([]);
    expect(submitTasks({ ...base, card: { status: 'returned', gate: W, bound: [] } }).required.map((x) => x.key)).toEqual(['card-review']);
    expect(submitTasks({ ...base, card: { status: null, gate: W } }).required.map((x) => x.key)).toEqual(['card']);
    // بقية شروط التقديم لا تتأثر
    expect(canSubmit({ ...base, readiness: 10, card: { status: 'submitted', gate: W } }).ok).toBe(false);
  });
  it('الواجهة تقرأ القاعدة من حمولة الخادم (cardPasses) ولا تعيدها', () => {
    expect(cardPasses(null)).toBe(true);
    expect(cardPasses({ state: 'waiting', ok: true })).toBe(true);
    expect(cardPasses({ state: 'waiting', ok: false })).toBe(false);
    // خادم أقدم بلا ok: الاعتماد وحده يمر كما كان
    expect(cardPasses({ state: 'approved' })).toBe(true);
    expect(cardPasses({ state: 'waiting' })).toBe(false);
    const cap = read('leaders-app/src/screens/Capstone.jsx');
    expect(cap).toContain('const cardOk = cardPasses(d.card);');
    expect(cap).not.toContain("d.card.state === 'approved';");
    const map = read('leaders-app/src/screens/InitiativeMap.jsx');
    expect(map).toContain("card.state === 'waiting' ? (cardPasses(card) ? 'with' : 'wait')");
    expect(map).toContain('تُراجَع مع الوثيقة');
  });
  it('الخادم هو الحارس: الإعداد يُقرأ من الدفعة في العرض والإرسال، وتعذّر قراءته اشتراط للاعتماد', () => {
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    const submit = ts.slice(ts.indexOf('export async function submit('), ts.indexOf('export function submitConfirmMail'));
    expect(submit).toMatch(/cardOf\(d, cardGateOf\(\(await cohortOf\(p\)\.catch\(\(\) => \(\{ cohort: null \}\)\)/);
    expect(submit.indexOf('cardGateOf(')).toBeLessThan(submit.indexOf('canSubmit('));
    expect(submit.indexOf("'not_ready'")).toBeLessThan(submit.indexOf(".upsert("));
    expect(ts).toContain('ok: cardGate(card.status, cardSetting).ok');
    expect(ts).toContain('wait_line: cardWaitLineAr(cardSetting)');
    // الحفظ يقبل القيمة من القائمة الواحدة (cleanCardGate)، ونموذج الأدمن يقرؤها من المصدر نفسه
    const adm = read('admin-app/src/methodology.js');
    // أسماء القيم من مصدرها الواحد (CARD_GATE_AR في logic.js)، لا نسخة ثانية في نموذج الأدمن
    expect(adm).toContain('options: { ...CARD_GATE_AR },');
    expect(adm).not.toContain('تنطلق الرحلة');
    expect(CARD_GATE_AR[CARD_WITH_DOCUMENT]).toBe('تنطلق الرحلة، واعتماد البطاقة ليس شرطًا لتقديم الوثيقة');
    expect(adm).toContain("card_gate: CARD_GATES.includes(c.card_gate) ? c.card_gate : 'provisional'");
    expect(adm).toContain('وقد تُبنى وثيقة كاملة على مبادرة لم يُقبل اختيارها فتُعاد كلها');
  });
  it('المراجع يعرف: سطر في شاشة المراجعة وبريد التقديم وسجل التدقيق، والبطاقة لا تُعاد وحدها والوثيقة عنده', () => {
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect(ts).toMatch(/card_note: cardPendingNote\(c\?\.status, .*\?\.state\?\.status\),/);
    expect(ts).toContain("const cardPending = card?.status === 'submitted';");
    expect(ts).toContain("...(cardPending ? { card: 'submitted' } : {})");
    expect(ts).toContain("cardPending ? ` ${CARD_PENDING_MAIL_AR}` : ''");
    expect(read('admin-app/src/screens/Capstones.jsx')).toContain('{d.card_note && <p className="la-warn" role="note" data-card-pending>{d.card_note}</p>}');
    const admin = read('supabase/functions/leaders-api/admin.ts');
    // القفل بقائمته الواحدة (CAPSTONE_LOCKED): عند المراجعة ومقبولة ومعتمدة، لا «عند المراجعة» وحدها
    expect(admin).toContain("if (CAPSTONE_LOCKED.includes((doc as any)?.status)) throw new Fail(cardReturnLockedAr((doc as any).status), 409, 'capstone_locked');");
    // بريد «رحلتك مستمرة» للبطاقة المعادة يسري على كل دفعة تنطلق بعد التسليم
    expect(admin).toContain(".cohort) !== 'approval' ? CARD_RETURNED_MAIL_AR : null;");
    for (const s of [CARD_PENDING_REVIEWER_AR, CARD_PENDING_MAIL_AR, CARD_RETURN_LOCKED_AR]) expect(s).not.toMatch(/[-–—]/);
  });
  it('نصوص المشارك: لا تعد باعتماد يسبق التقديم، وسطر provisional كما هو', () => {
    expect(cardStartTitleAr(W)).toBe('الخطوة الأولى: بطاقة المبادرة');
    expect(cardStartLineAr(W)).toBe('اكتب بطاقة المبادرة وقدّمها، ثم تابع بقية الفصول. يراجعها مستشارك، وتقديم وثيقتك لا ينتظر اعتمادها.');
    expect(cardReadLineAr(W, 'المستشار')).toBe('يراجع المستشار بطاقتك وأنت تتابع بقية الفصول، وتقديم وثيقتك لا ينتظر اعتمادها.');
    expect(cardWaitLineAr(W)).toBe(`${CARD_WAIT_LINE_AR}، وتقديم وثيقتك لا ينتظر اعتمادها`);
    expect(cardWaitTitleAr(W)).toBe('بطاقة مبادرتك عند المراجعة');
    for (const g of ['provisional', 'approval', null, undefined]) expect(cardWaitLineAr(g)).toBe(CARD_WAIT_LINE_AR);
    // العنوان: provisional تمضي رحلته فلا يقال «بانتظار الاعتماد»، وapproval وغياب الإعداد كما كانا
    expect(cardWaitTitleAr('provisional')).toBe('سُلّمت بطاقتك، والمستشار يراجعها');
    for (const g of ['approval', null, undefined]) expect(cardWaitTitleAr(g)).toBe('بطاقة مبادرتك بانتظار الاعتماد');
    const all = [cardStartTitleAr(W), cardStartLineAr(W), cardReadLineAr(W, 'المستشار'), cardWaitLineAr(W), cardWaitTitleAr(W), cardGate(null, W).reason, ...Object.values(CARD_GATE_AR)].join(' ');
    expect(all).not.toMatch(/بعد اعتمادها|قبل أن تبني|[-–—]/);
    const cap = read('leaders-app/src/screens/Capstone.jsx');
    expect(cap).toContain("d.card.gate !== 'approval' ? `${d.card.wait_line || CARD_WAIT_LINE_AR}.`");
    expect(cap).toContain('CARD_GATE_TITLE.waiting(d.card.gate)');
  });
});

describe('سطر المشارك وبند «راجع بطاقتك»', () => {
  it('السطر الواحد بوعد يومي العمل', () => {
    expect(CARD_WAIT_LINE_AR).toBe('تابع رحلتك وفصول وثيقتك، والمستشار يراجع بطاقتك خلال يومي عمل');
    expect(read('leaders-app/src/screens/Capstone.jsx')).toContain('d.card.wait_line');
  });
  it('نص ما قبل التسليم يتبع إعداد الدفعة ولا يوحي بقفل الفصول', () => {
    // provisional (الأصل، وكل قيمة غير approval): يسلّم ويتابع الفصول والمستشار يراجع
    for (const g of ['provisional', null, undefined, 'x']) {
      expect(cardStartTitleAr(g)).toBe('الخطوة الأولى: بطاقة المبادرة');
      expect(cardStartLineAr(g)).toBe('اكتب بطاقة المبادرة وقدّمها، ثم تابع بقية الفصول ومستشارك يراجعها خلال يومي عمل.');
      expect(cardReadLineAr(g, 'المستشار')).toBe('يراجع المستشار بطاقتك وأنت تتابع بقية الفصول، وتُقدَّم الوثيقة بعد اعتمادها.');
    }
    // approval: الرحلة تنتظر الاعتماد
    expect(cardStartTitleAr('approval')).toBe('الخطوة الأولى: اعتماد بطاقة المبادرة');
    expect(cardStartLineAr('approval', 'ثلاثة أيام')).toBe('اكتب بطاقة المبادرة وقدّمها أولًا: تنتظر رحلتك اعتماد مستشارك لها، وهو عادةً خلال ثلاثة أيام.');
    expect(cardReadLineAr('approval', 'فريق البرنامج')).toBe('يعتمد فريق البرنامج بطاقتك قبل أن تمضي رحلتك.');
    // لا نص في الحالين يقول إن الفصول تُبنى بعد الاعتماد، ولا شرطة ترقيم
    const all = ['provisional', 'approval'].flatMap((g) => [cardStartTitleAr(g), cardStartLineAr(g), cardReadLineAr(g, 'المستشار')]).join(' ');
    expect(all).not.toMatch(/قبل أن تبني|[-–—]/);
    // الشاشتان تقرآن من المصدر، والخادم يرسل الإعداد لورقة البطاقة من cardGateOf
    const cap = read('leaders-app/src/screens/Capstone.jsx');
    expect(read('leaders-app/src/doc-step.js')).toContain('cardStartLineAr(card.gate, card.sla)');
    expect(docHead({ c: { status: 'draft' }, act: { kind: 'open' }, next: { key: 'initiative-charter', title: 'بطاقة المبادرة', minutes: 20 }, card: { state: 'none', gate: 'approval', sla: 'ثلاثة أيام' } }).line).toContain(cardStartLineAr('approval', 'ثلاثة أيام'));
    expect(cap).toContain('CARD_GATE_TITLE.waiting(d.card.gate)');
    expect(cap).not.toContain('قبل أن تبني عليها');
    const mod = read('leaders-app/src/screens/Models.jsx');
    expect(mod).toContain('cardReadLineAr(d.card_gate, who)');
    expect(mod).not.toContain('قبل أن تبني عليها');
    expect(read('supabase/functions/leaders-api/participant.ts')).toMatch(/isCharter \? cohortOf\(p\)[^\n]*cardGateOf\([\s\S]*card_gate: cardGate,/);
  });
  it('الفصول المتأثرة من حقول مربوطة بالبطاقة (charterBinds)', () => {
    const bound = cardBoundChapters([
      { key: 'initiative-charter', title: 'البطاقة', fields: [{ key: 't', bind: 'initiative' }] },
      { key: 'raid', title: 'المخاطر', fields: [{ key: 'n', bind: 'initiative' }] },
      { key: 'goals', title: 'الأهداف', fields: [{ key: 'o', bind: 'objective' }] },
      { key: 'other', title: 'أخرى', fields: [{ key: 'x' }] },
    ]);
    expect(bound.map((b) => b.key)).toEqual(['raid', 'goals']);
    const t = cardReviewTask('returned', bound);
    expect(t.title).toBe('راجع بطاقتك');
    expect(t.chapters).toEqual(['raid', 'goals']);
    expect(cardReviewTask('submitted', bound)).toBe(null);
  });
  it('قائمة المهام تضع «راجع بطاقتك» مكان سبب البوابة حين تُعاد', () => {
    const base = { status: 'draft', scope: 'project', initiative: 'م', sections: [], readiness: 100, checks: [] };
    const r = submitTasks({ ...base, card: { status: 'returned', bound: [{ key: 'raid', title: 'المخاطر' }] } }).required;
    expect(r.map((x) => x.key)).toEqual(['card-review']);
    expect(submitTasks({ ...base, card: { status: 'submitted' } }).required.map((x) => x.key)).toEqual(['card']);
  });
});

// ── إصلاحات المراجعة (2026-11-30): ما بعد قبول الوثيقة، وما يقرؤه المراجع والمشارك في with_document ──
describe('with_document بعد المراجعة: البطاقة تُحسم بقبول وثيقتها، والنصوص تتبع الإعداد', () => {
  const W = CARD_WITH_DOCUMENT;
  it('سطر المراجع من الحالتين وحدهما، ومصدره واحد للإدارة وبوابة الخبير', () => {
    expect(cardPendingNote('submitted', 'submitted')).toBe(CARD_PENDING_REVIEWER_AR);
    for (const [doc, card] of [['submitted', 'reviewed'], ['submitted', null], ['accepted', 'submitted'], ['approved', 'submitted'], ['returned', 'submitted'], [null, 'submitted']]) expect(cardPendingNote(doc, card)).toBe(null);
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    const noteFor = ts.slice(ts.indexOf('export async function cardNoteFor('), ts.indexOf('// لمن يفتح رابط المشاركة'));
    expect(noteFor).toContain('return cardPendingNote(docStatus,');
    const file = read('supabase/functions/leaders-api/file.ts');
    expect(file).toContain('const cardNote = decides ? await cardNoteFor(pid, doc?.meta?.status).catch(() => null) : null;');
    expect(file).toContain('...(cardNote ? { card_note: cardNote } : {})');
    const screen = read('leaders-app/src/screens/CapstoneReview.jsx');
    expect(screen).toContain('cardNote: r.card_note || null');
    expect(screen).toContain('{x.cardNote && <p className="alert warn small" role="note" data-card-pending>{x.cardNote}</p>}');
  });
  it('إعادة البطاقة وحدها مرفوضة في كل حالة قفل، بنص يناسب الحالة', () => {
    expect(cardReturnLockedAr('submitted')).toBe(CARD_RETURN_LOCKED_AR);
    expect(cardReturnLockedAr('accepted')).toBe(CARD_RETURN_ACCEPTED_AR);
    expect(cardReturnLockedAr('approved')).toBe(CARD_RETURN_ACCEPTED_AR);
    expect(CARD_RETURN_ACCEPTED_AR).not.toContain('أعد الوثيقة');
    expect(CARD_RETURN_ACCEPTED_AR).not.toMatch(/[-–—]/);
    // القائمة الواحدة التي يرفض بها modelSave تعديل المشارك
    expect(read('supabase/functions/leaders-api/participant.ts')).toContain("export const CAPSTONE_LOCKED = ['submitted', 'accepted', 'approved'];");
  });
  it('قبول الوثيقة يحسم البطاقة المسلَّمة: بعد حفظ القبول، بلا بريد ولا نقاط، وتعذّره لا يرد القبول', () => {
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    const review = ts.slice(ts.indexOf('export async function adminReview('));
    const call = "await settleCardWithDocument(p.id, a.email, actor, by, now).catch(";
    expect(review).toContain(call);
    expect(review.indexOf("status: 'accepted'")).toBeLessThan(review.indexOf(call));
    // الإعادة لا تحسمها: البطاقة تبقى مسلَّمة ويعدّلها المشارك مع وثيقته
    expect(review.indexOf("'capstone.return'")).toBeLessThan(review.indexOf(call));
    const settle = ts.slice(ts.indexOf('export async function settleCardWithDocument('), ts.indexOf('export async function adminReview('));
    expect(settle).toContain(".eq('id', s.id).eq('status', 'submitted')");
    expect(settle).toContain("'submission.review'");
    expect(settle).not.toMatch(/sendMail|award\(|points_ledger/);
  });
  it('بريد المراجع عن البطاقة لا يقول «لا يسلّم وثيقته قبل اعتمادها» حيث لا يُشترط', () => {
    for (const g of [undefined, null, 'provisional', 'approval']) expect(cardGateMailLineAr(g)).toBe('لا يسلّم وثيقة مبادرته قبل اعتمادها.');
    expect(cardGateMailLineAr(W)).toBe('تقديم وثيقة مبادرته لا ينتظر اعتمادها، فقد تصلك الوثيقة معها.');
    const dg = read('supabase/functions/leaders-api/model-digest.ts');
    expect(dg).toContain('${cardGateMailLineAr(gate)}');
    expect(dg).not.toContain('لا يسلّم وثيقة مبادرته قبل اعتمادها');
    expect(dg).toContain('await sendGateMail(p, title, modelId, adv, gate, subId);');
    expect(dg).toContain("gates.get(x.cohort_id) || null, r.id || null); sent += 1;");
  });
  it('رسالة ما بعد تسليم البطاقة للمشارك تتبع الإعداد كعنوان الانتظار', () => {
    for (const g of [undefined, null, 'provisional', 'approval']) expect(cardSubmittedLineAr(g, 'مستشارك')).toBe('وهي بانتظار اعتماد مستشارك.');
    expect(cardSubmittedLineAr(W, 'مستشارك')).toBe('وهي عند مستشارك للمراجعة، وتقديم وثيقتك لا ينتظر اعتمادها.');
    expect(read('leaders-app/src/screens/Models.jsx')).toContain('const counted = gate ? cardSubmittedLineAr(d.card_gate, who) :');
    for (const s of [cardSubmittedLineAr(W, 'مستشارك'), cardGateMailLineAr(W)]) expect(s).not.toMatch(/[-–—]/);
  });
  it('إعادة الإشعار: ما أُسند إلى الفريق لا يُبلَّغ به مستشار جديد، والإعادة لمن عُيّن للتو وحده', () => {
    const dg = read('supabase/functions/leaders-api/model-digest.ts');
    expect(dg).toContain("r.review_owner !== 'team'");
    expect(dg).toContain('(!scope.expertId || x.expert.id === scope.expertId)');
    expect(read('supabase/functions/leaders-api/programs.ts')).toContain('await renotify(saved.id, row.advisor_expert_id)');
    expect(read('supabase/functions/leaders-api/team.ts')).toContain('await renotifyAfterAssign(c.id, e.id);');
  });
});

describe('الإنصاف: معلم الوثيقة «بانتظار المراجع» ما دامت البطاقة تنتظر', () => {
  const reqs = [{ stage_key: 'training', kind: 'model', config: { model_key: 'initiative-charter' } }, { stage_key: 'evaluation', kind: 'capstone', config: {} }];
  it('مراحل البطاقة والوثيقة وحدها، وحين تنتظر فقط', () => {
    expect([...cardWaitStages(reqs, 'submitted')].sort()).toEqual(['evaluation', 'training']);
    expect(cardWaitStages(reqs, 'reviewed').size).toBe(0);
  });
  it('with_document: تقديم الوثيقة لا ينتظر أحدًا، فالإنصاف لمرحلة البطاقة وحدها ومعلم الوثيقة يتأخر على صاحبه', () => {
    const docWaits = !cardGate('submitted', CARD_WITH_DOCUMENT).ok;
    expect(docWaits).toBe(false);
    expect(!cardGate('submitted', 'provisional').ok && !cardGate('submitted', 'approval').ok).toBe(true);
    expect([...cardWaitStages(reqs, 'submitted', docWaits)]).toEqual(['training']);
    const ms = [{ id: 'a', title_ar: 'الوثيقة', stage_key: 'evaluation', anchor: 'date', fixed_date: '2026-11-01', complete: 'manual', sort: 1 }];
    const a = milestoneStatuses(ms, { cohort: {}, today: '2026-11-20', waiting: cardWaitStages(reqs, 'submitted', docWaits) })[0];
    expect(a.status).toBe('late');
    const grace = cardReviewGrace(reqs, { status: 'reviewed', submitted_at: '2026-11-05T09:00:00Z', reviewed_at: '2026-11-15T09:00:00Z' }, docWaits);
    expect([...grace.stages]).toEqual(['training']);
    expect(milestoneStatuses(ms, { cohort: {}, today: '2026-11-20', grace })[0].due).toBe('2026-11-01');
    const p = read('supabase/functions/leaders-api/participant.ts');
    expect(p).toContain("const docWaits = !cardGate('submitted', cardGateOf(def.cohort)).ok;");
    expect(p).toContain('waiting: cardWaitStages(def.requirements, charterAct?.status || null, docWaits),');
    expect(p).toContain('grace: cardReviewGrace(def.requirements, charterAct, docWaits),');
  });
  it('لا يُحسب متأخرًا ولا يحبس ما بعده', () => {
    const ms = [
      { id: 'a', title_ar: 'الوثيقة', stage_key: 'evaluation', anchor: 'date', fixed_date: '2026-11-01', complete: 'manual', sort: 1 },
      { id: 'b', title_ar: 'بعدها', stage_key: 'closing', anchor: 'date', fixed_date: '2026-11-10', complete: 'manual', sort: 2 },
    ];
    const plain = milestoneStatuses(ms, { cohort: {}, today: '2026-11-20' });
    expect(plain.find((m) => m.id === 'a').status).toBe('late');
    const fair = milestoneStatuses(ms, { cohort: {}, today: '2026-11-20', waiting: cardWaitStages(reqs, 'submitted') });
    const a = fair.find((m) => m.id === 'a');
    expect(a.status).toBe('awaiting_reviewer');
    expect(a.late_days).toBe(0);
    expect(fair.find((m) => m.id === 'b').status).toBe('late');
  });
  it('بعد القرار تُضاف أيام الانتظار إلى موعد معالم البطاقة فلا تُحسب تأخرًا', () => {
    const ms = [{ id: 'a', title_ar: 'الوثيقة', stage_key: 'evaluation', anchor: 'date', fixed_date: '2026-11-10', complete: 'manual', sort: 1 }];
    expect(cardReviewGrace(reqs, { status: 'submitted', submitted_at: '2026-11-05', reviewed_at: null })).toBe(null);
    const grace = cardReviewGrace(reqs, { status: 'reviewed', submitted_at: '2026-11-05T09:00:00Z', reviewed_at: '2026-11-15T09:00:00Z' });
    expect(grace.days).toBe(10);
    const a = milestoneStatuses(ms, { cohort: {}, today: '2026-11-18', grace }).find((m) => m.id === 'a');
    expect(a.due).toBe('2026-11-20');
    expect(a.status).toBe('due_soon');
    expect(a.late_days).toBe(0);
    expect(milestoneStatuses(ms, { cohort: {}, today: '2026-11-18' })[0].status).toBe('late');
  });
});

describe('التصعيد بعد يومي عمل وإجراء الفريق', () => {
  it('أيام العمل بلا الجمعة والسبت', () => {
    expect(workingDaysSince('2026-11-26T08:00:00Z', Date.parse('2026-11-30T08:00:00Z'))).toBe(2);
    expect(workingDaysSince('2026-11-26T08:00:00Z', Date.parse('2026-12-01T08:00:00Z'))).toBe(3);
  });
  it('الإجراء متاح بعد المهلة وحدها، ومسجل في التدقيق', () => {
    const sub = (at, status = 'submitted') => ({ status, submitted_at: at, learning_models: { key: 'initiative-charter' } });
    const now = Date.parse('2026-12-01T08:00:00Z');
    expect(cardTeamActionOpen(sub('2026-11-26T08:00:00Z'), now)).toBe(true);
    expect(cardTeamActionOpen(sub('2026-11-29T08:00:00Z'), now)).toBe(false);
    expect(cardTeamActionOpen(sub('2026-11-20T08:00:00Z', 'reviewed'), now)).toBe(false);
    const admin = read('supabase/functions/leaders-api/admin.ts');
    expect(admin).toContain("'card.approve-on-behalf'");
    expect(admin).toContain("'card.reassign'");
    expect(read('supabase/functions/leaders-api/index.ts')).toContain("'admin.card-action': notOwn(A.cardAction");
  });
});

describe('الترحيل', () => {
  it('عمود بقيد وقيمة افتراضية provisional، ومسجل ببوابته', () => {
    const name = '20261130160000_leaders_cohort_card_gate';
    expect(MIGRATIONS).toContain(name);
    expect(MIGRATION_GATES[name][0]).toBe('tolerant');
    const sql = read(`supabase/migrations/${name}.sql`);
    expect(sql).toMatch(/card_gate text not null default 'provisional'/);
    expect(sql).toMatch(/check \(card_gate in \('provisional', 'approval'\)\)/);
    expect(read('supabase/schema/baseline.sql')).toContain('cohorts_card_gate_chk');
  });
  it('القيمة الثالثة: القيد يتسع وحده، بلا تغيير القيمة الافتراضية ولا صف قائم، ويُعاد تشغيله بأمان', () => {
    const name = '20261201310000_leaders_card_gate_with_document';
    expect(MIGRATIONS).toContain(name);
    expect(MIGRATION_GATES[name][0]).toBe('tolerant');
    const sql = read(`supabase/migrations/${name}.sql`);
    expect(sql).toContain('drop constraint if exists cohorts_card_gate_chk');
    expect(sql).toContain(`check (card_gate in (${CARD_GATES.map((g) => `'${g}'`).join(', ')}))`);
    expect(sql).not.toMatch(/\bupdate\b|\bdelete\b|set default|drop column/i);
    expect(sql).toMatch(/on conflict do nothing/);
    expect(read('supabase/schema/baseline.sql')).toContain(`card_gate = ANY (ARRAY[${CARD_GATES.map((g) => `'${g}'::text`).join(', ')}])`);
  });
});
