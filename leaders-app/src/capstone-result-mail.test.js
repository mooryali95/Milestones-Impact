// م2 «صحة النتيجة والبريد» من تصور وثيقة المبادرة الموحد: الدرجة تدخل النتيجة عند القبول أو الاعتماد وحدهما وتُعلَّق عند الإعادة،
// وبريد التقديم وفتح الفصلين الختاميين بلا تكرار وبلا ذكر الخصوصية، وجولة ما بعد إعادة الراعي والإعادة الاستثنائية
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CLOSING_AFTER, closingOpened, CLOSING_CHAPTERS, MAX_REVISIONS, returnKind } from '../../supabase/functions/leaders-api/capstone.js';
import { computeFinal, finalComponents, PROJECT_SCORED, projectComponent } from '../../supabase/functions/leaders-api/final.js';

const project = (cap, ctx = {}) => computeFinal(finalComponents({ capstone: cap }), {}, {}, ctx).rows?.find((r) => r.key === 'project')
  ?? computeFinal(finalComponents({ capstone: cap }), {}, {}, ctx).components?.find((r) => r.key === 'project');

describe('مكوّن المشروع بحالة الوثيقة', () => {
  it('accepted وapproved وحدهما تدخل درجتهما', () => {
    expect(PROJECT_SCORED).toEqual(['accepted', 'approved']);
    // فتح الختامي بلا نهاية معروفة (CLOSING_AFTER) بالحالات نفسها التي تُحسب بها الوثيقة بعد نهاية الدفعة
    expect([...CLOSING_AFTER]).toEqual([...PROJECT_SCORED]);
    expect(projectComponent({ status: 'accepted', score: 72.4 }).value).toBe(72);
    expect(projectComponent({ status: 'approved', score: 90 }).value).toBe(90);
  });
  it('returned معلّقة: لا درجة ولو بقيت درجة قديمة محفوظة، ولا صفر قبل نهاية الدفعة', () => {
    const c = projectComponent({ status: 'returned', score: 80 });
    expect(c.value).toBeNull();
    expect(c.suspended).toBe(true);
    expect(c.reason).toMatch(/معلّقة/);
    const r = project({ status: 'returned', score: 80 });
    expect(r.value).toBeNull();
    expect(r.zeroed).toBe(false);
  });
  it('submitted وdraft وغياب الوثيقة بلا درجة', () => {
    expect(projectComponent({ status: 'submitted', score: 60 }).value).toBeNull();
    expect(projectComponent({ status: 'submitted' }).suspended).toBe(true);
    expect(projectComponent({ status: 'draft', score: 60 }).value).toBeNull();
    expect(projectComponent(null).reason).toBe('لم تُسلَّم المبادرة بعد');
  });
  // قرار المالك 2026-11-29: المعادة صفر بعد انقضاء مهلتها وحده، ومعلّقة داخلها (capstone-end.test.js)
  it('بعد نهاية الدفعة: الغائب صفر بإعلان، والمعادة صفر بعد مهلتها ومعلّقة قبلها، والمقبول بدرجته', () => {
    expect(project({ status: 'returned', score: 80 }, { ended: true, ends: '2026-12-01', today: '2026-12-16' })).toMatchObject({ value: 0, zeroed: true });
    expect(project({ status: 'returned', score: 80 }, { ended: true, ends: '2026-12-01', today: '2026-12-15' })).toMatchObject({ value: null, zeroed: false, pending: { state: 'grace' } });
    expect(project(null, { ended: true })).toMatchObject({ value: 0, zeroed: true });
    expect(project({ status: 'accepted', score: 70 }, { ended: true })).toMatchObject({ value: 70, zeroed: false });
  });
});

describe('نوع إعادة المستشار', () => {
  it('ضمن التحسين المتاح تُحسب', () => expect(returnKind({ revisions: 0 })).toBe('counted'));
  it('بعد الاستنفاد لا إعادة إلا استثنائية بطلب صريح', () => {
    expect(returnKind({ revisions: MAX_REVISIONS })).toBe('exhausted');
    expect(returnKind({ revisions: MAX_REVISIONS, exceptional: 'yes' })).toBe('exhausted');
    expect(returnKind({ revisions: MAX_REVISIONS, exceptional: true })).toBe('exceptional');
  });
  it('بعد إعادة الراعي جولة واحدة لا تُحسب، ولو استُنفد التحسين', () => {
    expect(returnKind({ revisions: MAX_REVISIONS, sponsor_status: 'declined' })).toBe('sponsor_round');
    expect(returnKind({ revisions: 0, sponsor_status: 'declined' })).toBe('sponsor_round');
    expect(returnKind({ revisions: MAX_REVISIONS, sponsor_status: 'declined', sponsor_round_used: true })).toBe('exhausted');
  });
});

describe('فتح الفصلين الختاميين', () => {
  const day = 864e5, end = Date.UTC(2026, 11, 31);
  const models = [...CLOSING_CHAPTERS.map((key) => ({ key, title_ar: key, dimension: 'impact' })), { key: 'wbs', dimension: 'impact' }];
  it('التأسيسي في آخر أسبوعين: الفصلان وحدهما', () => {
    expect(closingOpened(models, { impact: 'beginner' }, end, end - 5 * day).map((m) => m.key)).toEqual(CLOSING_CHAPTERS);
  });
  it('قبل الموعد، أو بعد نهاية البرنامج، أو لغير التأسيسي، أو بلا نهاية: لا شيء', () => {
    expect(closingOpened(models, { impact: 'beginner' }, end, end - 20 * day)).toEqual([]);
    expect(closingOpened(models, { impact: 'beginner' }, end, end + day)).toEqual([]);
    expect(closingOpened(models, { impact: 'advanced' }, end, end - 5 * day)).toEqual([]);
    expect(closingOpened(models, { impact: 'beginner' }, null, end)).toEqual([]);
    expect(closingOpened(models, { impact: 'beginner' }, null, end, 'approved').map((m) => m.key)).toEqual(CLOSING_CHAPTERS);
  });
});

describe('البريد ومنع التكرار في المصدر', () => {
  const src = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
  const fn = (name) => src.slice(src.indexOf(`function ${name}`), src.indexOf('\n}\n', src.indexOf(`function ${name}`)));
  it('التقديم يرسل تأكيدًا للمشارك وإشعارًا لمراجعه بعد التسجيل', () => {
    const submit = fn('submit(');
    expect(submit.indexOf("'capstone.submit'")).toBeLessThan(submit.indexOf('submitMails('));
    expect(fn('submitMails')).toMatch(/category: 'journey'/);
    // إشعار المراجع في notifyReviewer (يستدعيها التقديم وإسناد مراجع لمبادرة مقدَّمة)
    expect(fn('submitMails')).toMatch(/notifyReviewer\(/);
    expect(fn('notifyReviewer')).toMatch(/category: 'expert_work'/);
  });
  it('فتح الختاميين: مفتاح منع التكرار يُكتب قبل البريد، ويُتخطى من سُجّل له', () => {
    const f = fn('closingOpenings');
    expect(f.indexOf('audit(')).toBeLessThan(f.indexOf('sendMail('));
    expect(f).toMatch(/sentIds\.has\(p\.id\)/);
    expect(readFileSync('supabase/functions/leaders-api/index.ts', 'utf8')).toMatch(/X\.closingOpenings\(\)/);
  });
  it('لا يذكر البريد سياسة الخصوصية ولا أرقام نسخ', () => {
    for (const name of ['submitConfirmMail', 'submitReviewerMail', 'closingOpenMail']) {
      expect(fn(name)).not.toMatch(/الخصوصية|الشروط|نسخة|version/);
    }
  });
  it('الإعادة الاستثنائية بسبب مكتوب في سجل التدقيق، وجولة الراعي لا تزيد العداد', () => {
    const r = fn('adminReview');
    expect(r).toMatch(/kind === 'exceptional' \? \{ reason: why \}/);
    expect(r).toMatch(/kind === 'counted' \? 1 : 0/);
  });
  it('الأسماء المستعملة في مجدول فتح الختاميين مستوردة أو معرّفة في capstone.ts (لا ReferenceError)', () => {
    const src = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
    const imp = src.match(/import \{([^}]*)\} from '\.\/capstone\.js'/)[1];
    for (const name of ['CLOSING_CHAPTERS', 'closingOpened', 'CHARTER_KEY']) expect(imp).toMatch(new RegExp(`\\b${name}\\b`));
    for (const name of ['levelsOf', 'contentLevelsFor', 'programEndOf', 'closingOpenSubject', 'CLOSING_SCAN_MAX']) expect(src).toMatch(new RegExp(`(function|const) ${name}\\b|^import \\{[^}]*\\b${name}\\b`, 'm'));
  });
  it('بريد فتح الختاميين بالمفرد لفصل واحد وبالمثنى لفصلين', () => {
    const f = fn('closingOpenMail');
    expect(f).toMatch(/one \? 'يُكتب بعد التنفيذ، فاكتب فيه'/);
    expect(f).toMatch(/preheader: closingOpenSubject\(titles\.length\)/);
    expect(fn('closingOpenings')).toMatch(/closingOpenSubject\(open\.length\)/);
  });
  it('بلا نهاية معروفة يقول البريد «بعد اعتماد وثيقتك» لا «قبل نهاية برنامجك»، والمجدول يقرأ بالصفحات', () => {
    expect(fn('closingOpenMail')).toMatch(/afterApproval \? ' بعد اعتماد وثيقتك' : ' قبل نهاية برنامجك'/);
    expect(fn('closingOpenings')).toMatch(/open\.map\(\(m: any\) => m\.title_ar\), !end\)/);
    expect(fn('closingOpenings')).toMatch(/\.range\(from, from \+ CLOSING_SCAN_MAX - 1\)/);
  });
  it('الختامي يبقى later بعد الاعتماد فلا تنزل جاهزية وثيقة معتمدة', () => {
    const src = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
    expect(src).toContain('closingExcluded(m.key, lv) ? { ...base, counted: false, later: true }');
    expect(src).not.toContain('closingExcluded(m.key, lv, docStatus)');
  });
  it('طلب إعادة استثنائية والإعادة المتاحة ليست استثنائية يُرفض صراحة، وتعذّر السجل لا يُعدّ استنفادًا', () => {
    expect(fn('adminReview')).toMatch(/b\.exceptional === true && kind !== 'exceptional' && kind !== 'exhausted'/);
    const src = readFileSync('supabase/functions/leaders-api/capstone.ts', 'utf8');
    expect(src).not.toMatch(/sponsorRoundUsed\([^)]*\)\.catch\(\(\) => true\)/);
    expect(src).toMatch(/return_kind_unknown: true/);
  });
});
