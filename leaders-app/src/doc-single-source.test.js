// حارس المصدر الواحد لرحلة الوثيقة (تدقيق 2026-12-04، طلب المالك «توحيد المصادر فيتوحد التداخل والتضارب»):
// لكل مفهوم دالة أو ثابت واحد، وكل مستهلك يقرؤه ولا يعيد حسابه.
//   المقام (أي فصل يُعد):        isRequiredChapter في chapter-state.js
//   المنتهي والتام وما بقي:      docProgress في doc-summary.js (ومنه chapterTally وspineSummary وbeforeSubmit)
//   موضع الفصل «الفصل n من N»:   chapterPosition وpositionAr في doc-summary.js
//   فعل التقديم وعناوين ما بقي: TERMS.submit وDOC_TERMS_AR في labels.js
//   اسم حالة الوثيقة للمشارك:    capstoneStage في capstone-stage.js
//   ظهور مرحلة الراعي:           sponsorStepOn في capstone-stage.js
//   ظهور الجاهزية بعد القرار:    readinessShown في doc-summary.js
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isClosingSection, isRequiredChapter } from '../../supabase/functions/leaders-api/chapter-state.js';
import { beforeSubmit, chapterPosition, chapterStateAr, chapterTally, docLineAr, docProgress, DOC_READY_AR, positionAr, progressAr, readinessShown } from '../../supabase/functions/leaders-api/doc-summary.js';
import { canSubmit, readiness, submitTasks } from '../../supabase/functions/leaders-api/capstone.js';
import { capstoneStage, sponsorStepOn, STAGE_STEPS } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { DOC_RETURNED_AR, DOC_TERMS_AR, PROGRESS_TERMS_AR, TERMS } from '../../supabase/functions/leaders-api/labels.js';
import { MILESTONE_AR } from '../../supabase/functions/leaders-api/capstone-journey.js';
import { spineSummary, STATE_AR, whereOf } from '../../supabase/content/initiative-guide/v1/spine.js';
import { chapterNavOf } from './ChapterNav.jsx';
import { countedChapters, nextChapter } from './screens/InitiativeMap.jsx';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
// التعليقات توثيق لا مصدر، فلا تُفحص
const code = (s) => s.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

// مستهلكو رحلة الوثيقة
const CONSUMERS = [
  'leaders-app/src/screens/Capstone.jsx', 'leaders-app/src/screens/InitiativeMap.jsx', 'leaders-app/src/ChapterNav.jsx',
  'leaders-app/src/screens/Activities.jsx', 'supabase/content/initiative-guide/v1/spine.js', 'supabase/functions/leaders-api/doc-summary.js',
  'supabase/functions/leaders-api/capstone.js', 'supabase/functions/leaders-api/stuck.js',
];

// وثيقة تأسيسي فيها كل الحالات: منتهٍ، وتام لم يُنهَ، وناقص، واختياري، وختامي مفتوح (later)، وختامي مقفل (deferred)
const S = [
  { id: 'a', key: 'initiative-charter', title: 'بطاقة المبادرة', complete: true, status: 'submitted', updated_at: '2026-11-01' },
  { id: 'b', key: 'why', title: 'لماذا', complete: true, status: 'draft', updated_at: '2026-11-02' },
  { id: 'c', key: 'value', title: 'القيمة', complete: false, status: 'draft', updated_at: '2026-11-03', missing: 2 },
  { id: 'd', key: 'alt', title: 'البدائل', complete: true, optional: true, status: null },
  { id: 'e', key: 'impact-report', title: 'تقرير الأثر', complete: false, later: true, closing: true, status: null },
  { id: 'f', key: 'transformation-story', title: 'قصة التحول', complete: false, deferred: true, closing: true, status: null },
];

describe('المقام الواحد: أي فصل يُعد', () => {
  it('المطلوب: لا اختياري ولا ختامي ولا مستثنى من الجاهزية', () => {
    expect(S.filter(isRequiredChapter).map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(isRequiredChapter({ complete: false, counted: false })).toBe(false);
    expect(S.filter(isClosingSection).map((s) => s.id)).toEqual(['e', 'f']);
  });
  it('كل عدّ يقول المقام نفسه: الرأس والخط وسطر «ملخصك» والجاهزية ومنع التقديم وقائمة المهام', () => {
    const p = docProgress(S);
    expect(p).toEqual({ done: 1, total: 3, complete: 2, unfinished: ['لماذا'], left: ['القيمة'] });
    expect(chapterTally(S)).toEqual({ done: p.done, total: p.total });
    expect(spineSummary(S)).toMatchObject({ done: p.done, total: p.total });
    expect(countedChapters(S).map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(nextChapter(S).id).toBe('c');
    expect(docLineAr({ chapters: chapterTally(S) }).line).toContain(`${p.done} من 3 فصول`);
    // الخادم: الجاهزية ومنع التقديم و«يلزم» بالمقام نفسه
    expect(readiness(S, [])).toBe(Math.round(((p.complete / p.total) * 0.5 + 0.5) * 100));
    expect(canSubmit({ status: 'draft', scope: 'project', initiative: 'م', sections: S, checks: [], readiness: 100 }).reason).toBe('فصول لم تكتمل: القيمة');
    expect(submitTasks({ status: 'draft', scope: 'project', initiative: 'م', sections: S, checks: [], readiness: 100 }).required.map((t) => t.section)).toEqual(['value']);
    expect(beforeSubmit({ sections: S, checks: [], readiness: 100, ready_min: 80 }).left).toEqual(p.left);
  });
  it('التام غير المُنهى يوسم «مكتمل، لم تُنهه» في الخط والرأس، فلا يتعارض «أنجزت 1» مع «جاهزة للتقديم»', () => {
    expect(chapterStateAr(S[1], STATE_AR)).toBe(DOC_TERMS_AR.unfinished);
    expect(chapterStateAr(S[0], STATE_AR)).toBe(STATE_AR.done);
    expect(progressAr(docProgress(S))).toBe('أنجزت 1 من 3 فصول أساسية · فصل مكتمل لم تُنهه');
    expect(spineSummary(S).line.startsWith(`${DOC_TERMS_AR.progress} 1 من 3`)).toBe(true);
  });
});

describe('الموضع الواحد: «الفصل n من N»', () => {
  it('الخط داخل الفصل وشريط الهاتف وشريط السابق والتالي برقم واحد', () => {
    // الفصول المرقمة: كل ما ليس ختاميًا (الاختياري يُرقم على الخط)، فالمقام 4 لا 6
    expect(chapterPosition(S, 'c')).toEqual({ n: 3, total: 4, closing: false });
    expect(whereOf(S, 'c').startsWith(positionAr(chapterPosition(S, 'c')))).toBe(true);
    expect(chapterNavOf(S, 'c').pos).toEqual(chapterPosition(S, 'c'));
    expect(positionAr(chapterPosition(S, 'e'))).toBe(DOC_TERMS_AR.closing);
    expect(whereOf(S, 'e')).toBe(DOC_TERMS_AR.closing);
  });
});

describe('«قبل التقديم» بقاعدة الخادم', () => {
  const checks = [{ key: 'k1', title: 'فحص مانع', ok: false, blocking: true }, { key: 'k2', title: 'فحص يحسّن', ok: false }];
  it('ما بقي: الفصول الناقصة ثم الفحوص المانعة، والمحسِّن لا يُذكر ما دام غيره باقيًا', () => {
    expect(beforeSubmit({ sections: S, checks, readiness: 50, ready_min: 80 }).left).toEqual(['القيمة', 'فحص مانع']);
  });
  it('الجاهزية دون حدها وحدها: الفحوص التي ترفعها، كسبب الخادم', () => {
    const full = S.map((s) => ({ ...s, complete: true }));
    expect(beforeSubmit({ sections: full, checks: [checks[1]], readiness: 70, ready_min: 80 })).toEqual({ ready: false, left: ['فحص يحسّن'] });
    expect(beforeSubmit({ sections: full, checks: [checks[1]], readiness: 90, ready_min: 80 })).toEqual({ ready: true, left: [] });
  });
  it('لا «جاهزة للتقديم» والخادم يمنع التقديم (البطاقة أو النطاق)', () => {
    const full = S.map((s) => ({ ...s, complete: true }));
    expect(beforeSubmit({ sections: full, checks: [], readiness: 90, ready_min: 80, can_submit: false }).ready).toBe(false);
  });
});

describe('فعل واحد للتقديم', () => {
  it('الثوابت من TERMS', () => {
    expect(TERMS.submit).toBe('التقديم');
    expect(DOC_READY_AR).toBe(DOC_TERMS_AR.ready);
    expect(PROGRESS_TERMS_AR.readiness).toBe(`جاهزية ${TERMS.submit}`);
    expect(DOC_RETURNED_AR).toContain(TERMS.resubmit);
    for (const v of Object.values(DOC_TERMS_AR)) expect(v).not.toMatch(/الإرسال|التسليم|للإرسال/);
  });
  it('محطات مسيرة الوثيقة بالمسرد نفسه: التقديم وإعادة التقديم، والإعادة للتحسين، والتقييم', () => {
    expect([MILESTONE_AR.submit, MILESTONE_AR.resubmit]).toEqual([TERMS.submit, TERMS.resubmit]);
    for (const v of Object.values(MILESTONE_AR)) expect(v).not.toMatch(/التسليم|الإرسال|بملاحظات|قُبلت/);
  });
  it('لا «الإرسال» ولا «التسليم» لتقديم الوثيقة في مستهلكيها', () => {
    const bad = /(قبل|جاهزة لل|جاهزية|إعادة) ?(الإرسال|التسليم|إرسال|تسليم)|للإرسال|قبل التسليم/;
    const files = [...CONSUMERS, 'supabase/functions/leaders-api/pass.js', 'supabase/functions/leaders-api/capstone.ts'];
    expect(files.filter((p) => bad.test(code(read(p))))).toEqual([]);
  });
});

describe('لا مستهلك يعيد الحساب', () => {
  const src = Object.fromEntries(CONSUMERS.map((p) => [p, code(read(p))]));
  const offenders = (re, allow = []) => CONSUMERS.filter((p) => !allow.includes(p) && re.test(src[p]));
  it('لا مرشح فصول مطلوبة مكتوب بيده', () => {
    expect(offenders(/!\s*\w+\.optional\s*&&\s*!\s*\w+\.(later|deferred)|!\s*\w+\.(deferred|later)\s*&&\s*!\s*\w+\.(later|deferred)|counted\s*!==\s*false|!\s*\w+\.optional\s*&&\s*!isClosingSection/)).toEqual([]);
  });
  it('لا عدّ منتهٍ ولا مقام خارج docProgress، ولا «اكتمل n من» في الرأس', () => {
    expect(offenders(/chapterState\(\w+\)\s*===\s*'done'\)\.length/, ['supabase/functions/leaders-api/doc-summary.js'])).toEqual([]);
    expect(offenders(/اكتمل \{|countAr\(req\.length/)).toEqual([]);
  });
  it('لا موضع فصل يُحسب من طول القائمة أو فهرسها', () => {
    expect(offenders(/الفصل \$?\{|من \$\{sections\.length\}|من \{total\}/, ['supabase/functions/leaders-api/doc-summary.js'])).toEqual([]);
  });
  it('اسم حالة الوثيقة للمشارك من capstoneStage، لا STATUS_TITLES', () => {
    expect(['leaders-app/src/screens/Activities.jsx', 'leaders-app/src/screens/Capstone.jsx'].filter((p) => /STATUS_TITLES\b/.test(src[p]))).toEqual([]);
    expect(capstoneStage({ status: 'approved' }).label).toBe('معتمدة');
  });
  it('مرحلة الراعي بقاعدة واحدة، ومحطته على الخط لا تُرسم بلا إعداد صريح', () => {
    expect(src['leaders-app/src/screens/Capstone.jsx']).not.toMatch(/sponsor_endorsement\s*===/);
    expect(src['leaders-app/src/screens/InitiativeMap.jsx']).toMatch(/\(sponsor \? \['sponsor', 'final'\] : \['final'\]\)/);
    expect(src['leaders-app/src/screens/InitiativeMap.jsx']).toContain('final: STAGE_STEPS[2][1]');
    expect(STAGE_STEPS[2][1]).toBe('الاعتماد');
    expect(sponsorStepOn({ sponsor_email: 'x@y' })).toBe(false);
    expect(sponsorStepOn({ sponsor_endorsement: true, sponsor_email: 'x@y' })).toBe(true);
    expect(sponsorStepOn({ sponsor_endorsement: true })).toBe(false);
  });
  it('ظهور الجاهزية بقاعدة واحدة في الوثيقة والرحلة وبوابة الجهة، تغيب بعد القرار', () => {
    for (const st of ['draft', 'submitted', 'returned', null]) expect(readinessShown(st)).toBe(true);
    for (const st of ['accepted', 'approved']) expect(readinessShown(st)).toBe(false);
    const files = ['leaders-app/src/screens/Capstone.jsx', 'leaders-app/src/screens/Activities.jsx', 'leaders-app/src/screens/OrgPortal.jsx'];
    for (const p of files) {
      const s = code(read(p));
      expect(s, p).toMatch(/readinessShown\(\w+\.status\)/);
      expect(s, p).not.toMatch(/\bDECIDED\b|status\s*!==\s*'approved'\s*&&\s*\w+\.readiness|[{]\s*\w+\.readiness\s*!=\s*null\s*\?/);
    }
  });
});
