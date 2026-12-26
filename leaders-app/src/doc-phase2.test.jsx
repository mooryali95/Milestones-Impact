// @vitest-environment jsdom
// حارس المرحلة 2 من تقرير خبراء وثيقة المبادرة (2026-12-04): الوضوح والتقدم. كل مفهوم من مصدر واحد، فلا يتعارض رقمان ولا زران:
// العدّ الرئيس «أنجزت n من N فصول أساسية»، وزر الإكمال الواحد، والقائمة الواحدة «ما بقي على وثيقتك»، والإجراء اللاصق على الهاتف،
// والملخص التنفيذي فصلًا بالحفظ التلقائي، وتوقع القرار من إعداد قائم، ومعيار الوثيقة داخل الفصل
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import ChapterNav from './ChapterNav.jsx';
import { continueOf } from './screens/InitiativeMap.jsx';
import { continueAr, docLineAr, docProgress, finishAr, ofChaptersAr, progressAr } from '../../supabase/functions/leaders-api/doc-summary.js';
import { spineSummary } from '../../supabase/content/initiative-guide/v1/spine.js';
import { capstoneStage, expectLineAr } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { DOC_TERMS_AR } from '../../supabase/functions/leaders-api/labels.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const code = (s) => s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
const render = (el) => { const div = document.createElement('div'); document.body.appendChild(div); const r = createRoot(div); act(() => r.render(el)); return div; };
const cap = code(read('leaders-app/src/screens/Capstone.jsx'));

// ثلاثة فصول أساسية: منتهٍ، وتام لم يُنهَ، وفارغ. وختامي مؤجل لا يُعد
const S = [
  { id: 'a', key: 'a', title: 'البطاقة', status: 'submitted', complete: true },
  { id: 'b', key: 'b', title: 'المبرر', status: 'draft', complete: true, updated_at: '2026-12-01' },
  { id: 'c', key: 'c', title: 'المخاطر', complete: false },
  { id: 'z', key: 'transformation-story', title: 'قصة التحول', closing: true, deferred: true, later: true, complete: false },
];

describe('الرقم الرئيس الواحد: «أنجزت n من N فصول أساسية»', () => {
  it('الرأس والخط وسطر الرحلة يقرؤون العبارة نفسها بالمقام نفسه', () => {
    const p = docProgress(S);
    expect(ofChaptersAr(p)).toBe('1 من 3 فصول أساسية');
    expect(progressAr(p)).toBe('أنجزت 1 من 3 فصول أساسية · فصل مكتمل لم تُنهه');
    expect(spineSummary(S).line.startsWith(`أنجزت ${ofChaptersAr(p)}`)).toBe(true);
    expect(docLineAr({ chapters: p }).line).toContain(ofChaptersAr(p));
    expect(ofChaptersAr({ done: 1, total: 1 })).toBe('1 من فصل أساسي واحد');
    expect(ofChaptersAr({ done: 0, total: 2 })).toBe('0 من فصلين أساسيين');
  });
  it('الرأس يعرض العدّ رقمًا رئيسًا، والجاهزية في الحلقة وحدها بسطرها الثانوي', () => {
    expect(cap).toMatch(/progressAr\(progress\)[\s\S]*?className="cp-progress" data-testid="cp-progress">/);
    expect(cap).toMatch(/function Meter[\s\S]*?READINESS_NOT_QUALITY_AR/);
    expect(cap.match(/fmtPct\(d\.readiness\)/g) || []).toHaveLength(0);
    expect(cap).not.toMatch(/before-readiness/);
  });
});

describe('زر الإكمال الواحد في الفصل، والتخطي ثانوي', () => {
  it('«أنهيت ثم التالي» من مصدر واحد، بلا شرطة ولا سهم في الفعل', () => {
    expect(finishAr({ hasNext: true })).toBe('أنهيت ثم التالي');
    expect(finishAr({ unitLast: true, hasNext: true })).toBe('أنهيت الوحدة ثم التالي');
    expect(finishAr({})).toBe('أنهيت الفصل');
    expect(finishAr({ unitLast: true })).toBe('أنهيت الوحدة');
    const m = code(read('leaders-app/src/screens/Models.jsx'));
    expect(m).toMatch(/finishAr\(\{ unitLast: !!chapter\?\.unitLast, hasNext: !!chapter\?\.nextId \}\)/);
    expect(m).not.toMatch(/'أنهيت الفصل'|← التالي'/);
  });
  it('قبل الإنهاء يقول شريط التنقل «تخطَّ الآن» ولا يلبس ثوب الزر الرئيس، وبعده «التالي»', () => {
    const secs = [{ id: 'a', title: 'أ' }, { id: 'b', title: 'ب' }];
    let el = render(<ChapterNav sections={secs} current="a" done={false} onGo={() => {}} onBack={() => {}} />);
    expect(el.querySelector('[data-testid="ch-next"]').textContent).toContain(DOC_TERMS_AR.skip);
    expect(el.querySelector('[data-testid="ch-next"]').className).toContain('skip');
    el = render(<ChapterNav compact sections={secs} current="a" done={false} onGo={() => {}} onBack={() => {}} />);
    const c = el.querySelector('[data-testid="ch-next-c"]');
    expect(c.textContent).toContain(DOC_TERMS_AR.skip);
    expect(c.className).not.toContain('btn');
    el = render(<ChapterNav sections={secs} current="a" done onGo={() => {}} onBack={() => {}} />);
    expect(el.querySelector('[data-testid="ch-next"]').textContent).toContain(DOC_TERMS_AR.next);
    expect(el.textContent).not.toMatch(/[–—]/);
    // حال الفصل من chapterState نفسه على الخط
    expect(cap.match(/done=\{chapterState\(cur\) === 'done'\}/g)).toHaveLength(2);
  });
});

describe('«ما بقي على وثيقتك»: قائمة واحدة تُطوى فيها القوائم الأربع', () => {
  it('سبب المنع رأسها، وإشارة التعثر ظاهرة قبل الأسطر، والمجموعات الثلاث، والفحوص مطوية في ذيلها', () => {
    expect(cap).toMatch(/<TaskList[\s\S]*?head=\{\([\s\S]*?blockerNode[\s\S]*?tail=\{\([\s\S]*?\{checksList\}/);
    expect(cap).toMatch(/\[\['required', DOC_TERMS_AR\.required\], \['improve', DOC_TERMS_AR\.improve\], \['deferred', DOC_TERMS_AR\.later\]\]/);
    expect(cap).toMatch(/<h3 id="cp-tasks-h">\{DOC_TERMS_AR\.left\}<\/h3>/);
    // إشارة التعثر ظاهرة قبل الأسطر المطوية، فلا يلزم فتح سطر لرؤيتها
    expect(cap.indexOf('{stuckNow}')).toBeGreaterThan(0);
    expect(cap.indexOf('{stuckNow}')).toBeLessThan(cap.indexOf('<div className="stp-rows">'));
    // لا بطاقة مستقلة باقية لما طُوي: التعثر و«قبل التقديم» وقائمة الفحوص تُكتب مرة واحدة
    expect(cap).not.toMatch(/className="card stuck"/);
    expect(cap).not.toMatch(/className="card stack cp-before"/);
    expect(cap.match(/data-testid="submit-blocker"/g)).toHaveLength(1);
    expect(cap.match(/<ul className="cp-checks">\s*\{shownChecks/g)).toHaveLength(1);
    expect(cap.match(/\{checksList\}/g)).toHaveLength(2);
  });
});

describe('الإجراء الرئيس اللاصق على الهاتف', () => {
  it('«تابع: الفصل التالي» من مصدر الخط نفسه، ثم «قدّم الوثيقة» بقاعدة زر التقديم', () => {
    expect(continueOf(S)).toBe(spineSummary(S).next);
    expect(continueOf([{ ...S[2], outside: true }, S[1]]).id).toBe('b');
    expect(continueAr(S[1])).toBe(DOC_TERMS_AR.continue);
    expect(continueAr(S[2])).toBe(DOC_TERMS_AR.start);
    expect(continueAr({ ...S[1], note: 'حسّنه', updated_at: '2026-12-01', reviewed_at: '2026-12-02' })).toBe(DOC_TERMS_AR.openNote);
    expect(cap).toMatch(/const nextSec = editable \? continueOf\(d\.sections\) : null;/);
    // الفعل الواحد من docAct (doc-step.js): فصل يُفتح، أو تقديم بقاعدته، ذهبيًا حين يتاح وحده
    expect(cap).toMatch(/const act = docAct\(\{ editable, overdue, canSubmit: d\.can_submit, next: nextSec/);
    expect(cap).toMatch(/btn \$\{d\.can_submit \? 'gold' : 'ghost cp-submit-off'\}[\s\S]*?data-act="submit"[\s\S]*?onClick=\{trySubmit\}/);
    const im = code(read('leaders-app/src/screens/InitiativeMap.jsx'));
    expect(im).toMatch(/const next = continueOf\(sections\);/);
    expect(im).toMatch(/\{continueAr\(next\)\}: \{next\.title\}/);
    const css = read('leaders-app/src/spine.css');
    expect(css).toMatch(/\n\.sp-act \{ display: none; \}/);
    expect(css).toMatch(/\.sp-top > \.sp-act \{ display: block;/);
  });
});

describe('الفصل للكتابة أولًا على الهاتف', () => {
  it('وضع التركيز افتراضي في فصول الوثيقة على الهاتف، والترويسة للطباعة وحدها', () => {
    const m = code(read('leaders-app/src/screens/Models.jsx'));
    expect(m).toMatch(/useState\(\(\) => !!chapter && onPhone\(\)\)/);
    expect(read('leaders-app/src/spine.css')).toMatch(/@media screen and \(max-width: 900px\) \{\s*\.ch-layout \.ws-head \{ display: none; \}/);
  });
});

describe('الملخص التنفيذي فصلًا بالحفظ التلقائي', () => {
  it('على الخط بعد الفصول، ويحفظ بالوحدة الواحدة وإجراء الخادم القائم، ولا زر حفظ يدوي', () => {
    const sc = code(read('leaders-app/src/screens/SummaryChapter.jsx'));
    expect(sc).toMatch(/createAutosave\(\{\s*save: \(summary, \{ keepalive \}\) => call\('capstone\.summary', \{ summary \}/);
    expect(sc).toMatch(/useUnsavedGuard\(/);
    expect(cap).not.toMatch(/>حفظ الملخص<|'حُفظ الملخص\.'|saveSummary/);
    expect(cap).toMatch(/open === 'summary'[\s\S]*?<SummaryChapter/);
    expect(code(read('leaders-app/src/screens/InitiativeMap.jsx'))).toMatch(/if \(summary\) \{[\s\S]*?data-chapter="summary"[\s\S]*?rows\.push\(<Gate key="g-submit"/);
  });
});

describe('توقع القرار من إعداد قائم', () => {
  // المرحلة 5: المصدر مدة المراجعة المعلنة بأيام العمل (review_days_announced)، مطفأة افتراضيًا، لا مهلة المراجع الداخلية
  it('من مدة المراجعة المعلنة في إعداد البرنامج وحدها، وللوثيقة قيد المراجعة وحدها', () => {
    expect(expectLineAr('submitted', 7, '2026-12-03T10:00:00Z')).toBe('يصلك القرار عادةً خلال 7 أيام عمل، وقُدّمت في 3 ديسمبر 2026.');
    expect(expectLineAr('submitted', 2, null)).toBe('يصلك القرار عادةً خلال يومي عمل.');
    expect(expectLineAr('submitted', null, null)).toBe(null);
    expect(expectLineAr('draft', 7, null)).toBe(null);
    expect(capstoneStage({ status: 'submitted' }, { reviewDays: 5 }).expect).toContain('خلال 5 أيام عمل');
    expect(capstoneStage({ status: 'submitted' }).expect).toBe(null);
    expect(read('supabase/functions/leaders-api/capstone.ts')).toMatch(/reviewDays: d\.cfg\.review_days_announced, submittedAt: c\?\.submitted_at \|\| null/);
    expect(cap).toMatch(/\{c\.status === 'submitted' && stage\?\.expect && <p data-testid="decision-expect">\{stage\.expect\}<\/p>\}/);
  });
});

describe('معيار الوثيقة داخل الفصل', () => {
  it('من criteria التي يرسلها الخادم في الفصل، داخل «كيف يُقرأ عملك»', () => {
    expect(cap).toMatch(/criteria: d\.sections\.find\(\(x\) => x\.id === id\)\?\.criteria \|\| \[\]/);
    expect(read('supabase/functions/leaders-api/capstone.ts')).toMatch(/criteria: s\.chapter\.criteria/);
    expect(code(read('leaders-app/src/screens/Models.jsx'))).toMatch(/<summary>كيف يُقرأ عملك<\/summary>[\s\S]*?chapter\.criteria\.map/);
  });
});
