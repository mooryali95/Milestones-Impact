// حارس المرحلة 1 من تقرير خبراء وثيقة المبادرة (2026-12-04): إصلاحات سريعة بلا قرار جديد، ولا تعود.
// تأكيد قرار المراجع نص واحد للإدارة والخبير (capstone.js decisionSummaryAr وDECISION_ASK_AR وacceptAskAr)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { acceptAskAr, DECISION_ASK_AR, decisionSummaryAr, rubricScore } from '../../supabase/functions/leaders-api/capstone.js';
import { beforeSubmit } from '../../supabase/functions/leaders-api/doc-summary.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (s) => s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const RUB = [{ key: 'a', title: 'الربط', dimension: 'milestone' }, { key: 'b', title: 'القيمة', dimension: 'impact' }, { key: 'c', title: 'التنفيذ', dimension: 'leadership' }, { key: 'd', title: 'المخاطر', dimension: 'milestone' }];

describe('ملخص القرار من مصدر واحد', () => {
  it('الدرجات لكل بُعد ومجموعها بمعادلة rubricScore نفسها، وما يصل المشارك', () => {
    const scores = { a: 3, b: 4, c: 2, d: 3 };
    const [line, note] = decisionSummaryAr({ rubric: RUB, scores, note: 'أحسنت', priority: null, by: 'expert' });
    expect(line).toBe(`الدرجات: 4 من 4 أبعاد (الربط 3، القيمة 4، التنفيذ 2، المخاطر 3)، ومجموعها ${Math.round(rubricScore(scores, null, RUB))} من 100`);
    expect(line).toContain('ومجموعها 75 من 100');
    expect(note).toBe('ملاحظتك تصل المشارك.');
    // الإطار الموزون يغيّر المجموع كما يغيّره في الخادم
    expect(decisionSummaryAr({ rubric: RUB, scores, priority: 'milestone' })[0]).toContain(`ومجموعها ${Math.round(rubricScore(scores, 'milestone', RUB))} من 100`);
  });
  it('بلا كل الأبعاد لا مجموع، وبلا ملاحظة تنبيه، وبلا معيار لا سطر درجات', () => {
    expect(decisionSummaryAr({ rubric: RUB, scores: { a: 1 } })[0]).not.toContain('مجموعها');
    expect(decisionSummaryAr({ rubric: RUB, scores: {}, note: ' ', by: 'admin' })[1]).toEqual({ text: 'لم تكتب خلاصة للمشارك.', tone: 'warn' });
    expect(decisionSummaryAr({ rubric: null, scores: {}, note: 'حسّن الفصل الثالث', by: 'expert' })).toEqual(['ملاحظتك تصل المشارك.']);
  });
  it('سؤال القبول بقاعدة تأييد الراعي', () => {
    expect(acceptAskAr({ endorse: false })).toBe(DECISION_ASK_AR.accept);
    expect(acceptAskAr({ endorse: true })).toBe(DECISION_ASK_AR.acceptEndorseAny);
    expect(acceptAskAr({ endorse: true, noSponsor: true })).toBe(DECISION_ASK_AR.acceptNoSponsor);
    expect(acceptAskAr({ endorse: true, noSponsor: false, waive: 'سبب مكتوب كاف' })).toBe(DECISION_ASK_AR.acceptWaive);
    expect(acceptAskAr({ endorse: true, noSponsor: false })).toBe(DECISION_ASK_AR.acceptEndorse);
  });
  it('الإدارة والخبير يقرآن النص نفسه ولا يكتبانه بأيديهما', () => {
    const admin = code(read('admin-app/src/screens/CapReview.jsx') + read('admin-app/src/screens/Capstones.jsx'));
    const xp = code(read('leaders-app/src/screens/CapstoneReview.jsx'));
    // مكوّن قرار واحد (المرحلة 3): الملخص من decisionLinesAr التي تبني على decisionSummaryAr، والسؤال من acceptAskAr
    const form = code(read('shared/ui/DecisionForm.jsx'));
    expect(read('supabase/functions/leaders-api/decision-form.js')).toMatch(/const lines = decisionSummaryAr\(/);
    expect(form).toMatch(/decisionLinesAr\(/);
    expect(form).toMatch(/acceptAskAr\(\{ endorse \}\)/);
    for (const s of [admin, xp, form]) {
      expect(s).not.toMatch(/`الدرجات: /);
      expect(s).not.toMatch(/تُعاد الوثيقة للمشارك ليحسّنها/);
    }
    expect(admin).toMatch(/acceptAskAr\(/);
    expect(xp).toMatch(/<DecisionForm role="expert"/);
  });
});

describe('قرار الخبير بلا اختيار مسبق وبتأكيد', () => {
  const xp = code(read('leaders-app/src/screens/CapstoneReview.jsx'));
  const form = code(read('shared/ui/DecisionForm.jsx'));
  it('يبدأ بلا قرار، ويؤكد قبل الإرسال', () => {
    // مكوّن القرار الواحد (المرحلة 3): بلا قرار إلا ما استُعيد من مسودة القرار نفسه، والتأكيد بملخص قبل أي إرسال
    // العرض الآخر (view) في الإدارة يبدأ بالتقييم، وزره لا يعمل قبل اكتماله ثم التأكيد نفسه. وهاتف الخبير يمرر startWith: null فيُسأل أولًا
    expect(form).toMatch(/const \[picked, setDecision\] = useState\(seed\.decision \|\| null\)/);
    expect(form).toMatch(/const decision = picked \|\| startWith;/);
    expect(form).toMatch(/onTrack = null, view = null, startWith = view \? 'accept' : null,/);
    const review = read('leaders-app/src/screens/CapstoneReview.jsx');
    expect(review.match(/\bview: /g)).toHaveLength(1);
    expect(review).toMatch(/\? \{ startWith: null, view: \(s\) => <DecisionPhone /);
    expect(xp).not.toMatch(/\bview=\{/);
    expect(form).not.toMatch(/useState\('accept'\)/);
    expect(form).toMatch(/if \(!\(await confirm\(askFor\(\), \{ ok: sendLabel, lines \}\)\)\) return;/);
    expect(xp).toMatch(/confirm=\{askConfirm\}/);
  });
  it('صنف الخطأ المعرّف (err)، وحقول الخبير بعناوين ظاهرة لا بنص نائب وحده', () => {
    expect(read('leaders-app/src/screens/CapstoneReview.jsx')).not.toMatch(/alert error/);
    expect(xp).not.toMatch(/placeholder=\{decision ===/);
    expect(xp).not.toMatch(/placeholder=\{SECOND_AR\.summary\}/);
    expect(xp).not.toMatch(/placeholder="سبب الإعادة الاستثنائية/);
  });
});

describe('الوصول في صفحة الوثيقة والفصل', () => {
  it('قائمة الفصول وشريطها في الجوال بحلقة تركيز ظاهرة رغم all: unset', () => {
    expect(read('leaders-app/src/spine.css')).toMatch(/\.sp-node:focus-visible, \.sp-bar:focus-visible \{ outline: 2px solid var\(--gold\)/);
  });
  it('خطأ منطقة التقديم يُعلن، والإقرار يُوسم ويأخذ التركيز', () => {
    const c = code(read('leaders-app/src/screens/Capstone.jsx'));
    expect(c).toMatch(/<p className="stp-note bad" role="alert" id="cp-act-err"/);
    expect(c).toMatch(/aria-invalid=\{msg\?\.attest && !attest/);
    expect(c).toMatch(/const a = document\.getElementById\('cp-attest'\);[\s\S]{0,80}a\?\.focus\(\)/);
  });
  it('سطر الحفظ الظاهر ليس منطقة حية، والإعلان للخطأ والاستعادة وحدهما', () => {
    const m = code(read('leaders-app/src/screens/Models.jsx'));
    expect(m).not.toMatch(/<small role="status" data-testid="save-state"/);
    expect(m).toMatch(/data-testid="save-announce"/);
    expect(m).not.toMatch(/mf-quality" role="status"/);
  });
});

describe('صفحة الوثيقة بعد التقديم والقرار', () => {
  const c = code(read('leaders-app/src/screens/Capstone.jsx'));
  it('المعيار مطوي، و«ما المبادرة؟» سطر مطوي مرة واحدة، وفي أول اكتشاف الفكرة', () => {
    expect(c).toMatch(/<details className="card cp-rubric" data-testid="doc-rubric">/);
    expect(c.match(/<Meaning [^>]*open=\{false\}/g)).toHaveLength(2);
    expect(c).toMatch(/meaning=\{<Meaning /);
  });
  it('لا حلقة جاهزية بعد القرار، و«أعد التقديم» ثانوي إن لم تكن الدرجة دون العتبة', () => {
    expect(c).toMatch(/readinessShown\(c\.status\) && <Meter/);
    expect(c).toMatch(/btn sm\$\{pass\.below \? '' : ' ghost'\}/);
  });
  it('سطر الوزن مرة واحدة، والنسب عبر fmtPct', () => {
    expect(c.match(/وزن وثيقتك في نتيجتك/g)).toHaveLength(1);
    expect(c).not.toMatch(/\}%/);
    for (const f of ['admin-app/src/screens/Capstones.jsx', 'leaders-app/src/screens/OrgPortal.jsx']) expect(code(read(f))).not.toMatch(/readiness\}%/);
  });
  it('«بقي» يعد الفصول المفتوحة في طلب التعديل وحدها', () => {
    expect(c).toMatch(/beforeSubmit\(\{ \.\.\.d, sections: openSecs \}\)/);
    const sec = (key, complete, outside = false) => ({ key, title: key, complete, status: complete ? 'submitted' : 'draft', ...(outside ? { outside: true } : {}) });
    const all = [sec('a', false), sec('b', false, true)];
    const open = all.filter((s) => !s.outside);
    expect(beforeSubmit({ sections: open, readiness: 100, ready_min: 80 }).left).not.toContain('b');
  });
});
