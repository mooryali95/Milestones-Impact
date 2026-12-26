// م1 «الوضوح» من تصور وثيقة المبادرة الموحد: لا زر معطل بلا سبب ظاهر، وقائمة المهام من مدخلات الزر نفسها،
// والفصلان الختاميان المؤجلان خارج الجاهزية، ووزن الوثيقة من إعداد التقييم النهائي، والنقاط بالمعدود العربي
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { canSubmit, CHARTER_KEY, READY_MIN, readiness, submitTasks } from '../../supabase/functions/leaders-api/capstone.js';
import { FINAL_DEFAULTS, finalConfig, projectShare } from '../../supabase/functions/leaders-api/final.js';
import { pointsAr } from '../../supabase/functions/leaders-api/labels.js';
import { taskTarget } from './screens/Capstone.jsx';

const sec = (key, over = {}) => ({ key, title: `فصل ${key}`, complete: true, missing: [], ...over });
const base = (over = {}) => ({
  status: 'draft', scope: 'project', initiative: 'مبادرة', card: { status: 'reviewed' },
  sections: [sec(CHARTER_KEY), sec('wbs')], checks: [], readiness: 100, ...over,
});

const STATES = [
  base(),
  base({ scope: null }),
  base({ initiative: null }),
  base({ card: { status: 'submitted' } }),
  base({ card: { status: 'returned' } }),
  base({ card: { status: null } }),
  base({ sections: [sec(CHARTER_KEY), sec('wbs', { complete: false, missing: ['a', 'b'] })] }),
  base({ checks: [{ key: 'raci-a', title: 'محاسب واحد', ok: false, blocking: true }] }),
  base({ readiness: 70, checks: [{ key: 'evidence', title: 'خطة الأدلة', ok: false }] }),
  base({ readiness: 60, checks: [] }),
  base({ sections: [sec(CHARTER_KEY), sec('impact-report', { complete: false, deferred: true, opens_at: '2027-01-01' })] }),
];

describe('لا زر معطل بلا سبب ظاهر', () => {
  it('كل منع من canSubmit له سبب مكتوب، وبند لازم في قائمة المهام، والسماح بلا بند لازم', () => {
    for (const st of STATES) {
      const g = canSubmit(st);
      const t = submitTasks(st);
      if (g.ok) expect(t.required).toEqual([]);
      else {
        expect(String(g.reason || '').trim().length).toBeGreaterThan(5);
        expect(t.required.length).toBeGreaterThan(0);
      }
    }
  });
  it('الواجهة تكتب السبب تحت زر التقديم كلما تعطل، وتحت زر إنهاء الفصل', () => {
    const cap = readFileSync('leaders-app/src/screens/Capstone.jsx', 'utf8');
    // المرحلة 1 من تصور سهولة الاستخدام: التعطيل بـ aria-disabled فيبقى الزر قابلًا للتركيز ويُقرأ سببه (aria-describedby)
    expect(cap).toMatch(/aria-disabled=\{!d\.can_submit \|\| undefined\} aria-describedby=\{!d\.can_submit \? 'cp-submit-why' : undefined\}/);
    // قاعدة واحدة للزر والإجراء اللاصق على الهاتف (trySubmit، المرحلة 2)
    expect(cap).toMatch(/const trySubmit = \(\) => \{\s*if \(d\.can_submit && !attest\) \{ setMsg\([\s\S]*?else if \(d\.can_submit\) \{ setAskSubmit\(true\);/);
    expect(cap).toMatch(/onClick=\{trySubmit\}>\{busy === 'submit'/);
    // السبب عقدة واحدة: فوق الزر حين يكون التقديم هو الخطوة، ورأس «ما يلزم» فيما عداه، فلا يغيب في الحالين
    expect(cap).toMatch(/const blockerNode = !d\.can_submit && <p [^>]*data-testid="submit-blocker">\{d\.blocker \|\|/);
    expect(cap).toMatch(/\{submitting && blockerNode\}/);
    expect(cap).toMatch(/\{!submitting && blockerNode\}/);
    const mod = readFileSync('leaders-app/src/screens/Models.jsx', 'utf8');
    expect(mod).toMatch(/filled < req\.length && <p [^>]*data-testid="finish-blocker"/);
  });
  it('سبب الجاهزية يسمي الفحوص المفتوحة', () => {
    const g = canSubmit(base({ readiness: 70, checks: [{ key: 'evidence', title: 'خطة الأدلة تقيس كل المؤشرات', ok: false }, { key: 'x', title: 'سليم', ok: true }] }));
    expect(g.reason).toContain(`وتلزم ${READY_MIN}%`);
    expect(g.reason).toContain('خطة الأدلة تقيس كل المؤشرات');
    expect(g.reason).not.toContain('سليم');
  });
});

describe('قائمة المهام بثلاث مجموعات', () => {
  it('اللازم والتحسين والمؤجل، ولكل بند وجهة قفز', () => {
    const st = base({
      sections: [sec(CHARTER_KEY), sec('wbs', { complete: false, missing: ['a'] }), sec('impact-report', { complete: false, deferred: true, opens_at: '2027-01-01' })],
      checks: [{ key: 'raci-a', title: 'محاسب واحد', ok: false, blocking: true }, { key: 'evidence', title: 'خطة الأدلة', ok: false }],
    });
    const t = submitTasks(st);
    expect(t.required.map((x) => x.key)).toEqual(['section:wbs', 'check:raci-a']);
    expect(t.required[0].detail).toBe('حقل واحد ناقص');
    expect(t.improve.map((x) => x.key)).toEqual(['check:evidence']);
    expect(t.deferred).toEqual([expect.objectContaining({ section: 'impact-report', opens_at: '2027-01-01' })]);
    const sections = [{ id: 'c1', key: CHARTER_KEY, title: 'البطاقة' }, { id: 'w1', key: 'wbs', title: 'الهيكل' }, { id: 'r1', key: 'raci', title: 'المسؤوليات' }];
    expect(taskTarget(t.required[0], sections)).toEqual({ kind: 'section', id: 'w1', title: 'الهيكل' });
    expect(taskTarget({ target: 'profile' }, sections)).toEqual({ kind: 'profile' });
    expect(taskTarget(submitTasks(base({ initiative: null })).required[0], sections)).toMatchObject({ id: 'c1' });
  });
  it('الوثيقة المقدَّمة لا مهام لازمة عليها', () => {
    expect(submitTasks(base({ status: 'submitted', scope: null })).required).toEqual([]);
  });
});

describe('الفصلان الختاميان المؤجلان خارج الجاهزية', () => {
  // build في capstone.ts يجعل المؤجل counted: false و deferred: true، فلا يُحسب فصلًا ناقصًا ولا يمنع
  it('فصلان مؤجلان ناقصان لا يخفضان الجاهزية ولا يمنعان التقديم', () => {
    const done = Array.from({ length: 11 }, () => ({ complete: true }));
    const deferred = [{ complete: false, counted: false, deferred: true }, { complete: false, counted: false, deferred: true }];
    const checks = [{ ok: true }, { ok: true }, { ok: false }];
    expect(readiness([...done, ...deferred], checks)).toBe(readiness(done, checks));
    const st = base({ sections: [sec(CHARTER_KEY), sec('impact-report', { complete: false, counted: false, deferred: true }), sec('transformation-story', { complete: false, counted: false, deferred: true })] });
    expect(canSubmit(st).ok).toBe(true);
  });
});

describe('وزن الوثيقة في النتيجة من إعداد التقييم النهائي نفسه', () => {
  it('الافتراضي 30%، ويتبع إعداد البرنامج', () => {
    expect(projectShare(finalConfig(null))).toBe(FINAL_DEFAULTS.weights.project);
    expect(projectShare(finalConfig({ weights: { continuous: 25, milestones: 25, project: 50, post: 0 } }))).toBe(50);
    expect(projectShare({ weights: { project: 0, other: 0 } })).toBe(0);
  });
});

describe('النقاط بالمعدود العربي', () => {
  it('لا «10 نقطة»', () => {
    expect(pointsAr(10)).toBe('10 نقاط');
    expect(pointsAr(1)).toBe('نقطة واحدة');
    expect(pointsAr(2)).toBe('نقطتان');
    expect(pointsAr(25)).toBe('25 نقطة');
    const mod = readFileSync('leaders-app/src/screens/Models.jsx', 'utf8');
    expect(mod).not.toMatch(/\{m\.points\} نقطة`/);
  });
});
