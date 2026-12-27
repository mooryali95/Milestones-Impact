import { describe, expect, it } from 'vitest';
import { buildJourney, cleanSurvey, surveyQuestions, surveySummary, workshopStatus } from '../../supabase/functions/leaders-api/logic.js';
import { nextStep, openOpinion } from '../../supabase/functions/leaders-api/journey-map.js';
import { rowsWithoutAnswers, withoutAnswers } from '../../supabase/functions/leaders-api/journey-scope.js';

const cfg = { questions: 'ما مدى إفادتك؟\n(نص) ما أكثر ما أفادك؟\n(نص اختياري) ما تقترح؟' };

describe('الاستبانة تكتمل من إجاباتها', () => {
  it('تُقرأ الأسئلة من سطورها بأنواعها', () => {
    expect(surveyQuestions(cfg).map((q) => [q.type, q.required])).toEqual([['rating', true], ['text', true], ['text', false]]);
  });
  it('الإجابة الناقصة تُرفض، والكاملة تُنظَّف', () => {
    expect(cleanSurvey(cfg, { q1: 4 }).error).toMatch('أجب عن');
    expect(cleanSurvey(cfg, { q1: 9, q2: 'كثير' }).error).toMatch('ما مدى إفادتك');
    expect(cleanSurvey(cfg, { q1: '5', q2: ' الأمثلة ', q3: '' }).answers).toEqual({ q1: 5, q2: 'الأمثلة' });
  });
  it('إجاباتها تصل إلى بندها في الرحلة', () => {
    const j = buildJourney({
      stages: [{ key: 'training', sort: 1 }],
      requirements: [{ id: 'r1', stage_key: 'training', code: 'T-REACT', kind: 'survey', required: false, sort: 1, config: cfg }],
      progress: { r1: { status: 'done', answers: { q1: 5, q2: 'x' } } }, levels: {}, state: {},
    });
    expect(j[0].items[0]).toMatchObject({ status: 'done', answers: { q1: 5, q2: 'x' } });
  });
});

import { cleanConfig, SURVEY_MAX } from '../../supabase/functions/leaders-api/logic.js';
import { formToReq, reqToForm } from '../../admin-app/src/methodology.js';
// التدقيق 2026-11-11 (admin-program-1): cleanConfig بلا فرع للاستبانة كانت تعيد {} فتُمحى الأسئلة عند كل حفظ
describe('حفظ متطلب الاستبانة يحفظ أسئلتها', () => {
  it('الأسئلة تبقى بسطورها بعد التنظيف، ولا يُقبل حفظها بلا سؤال', () => {
    const saved = cleanConfig('survey', { questions: ' ما مدى رضاك؟ \n\n(نص) ماذا تقترح؟\n', scope: 'all', quiz: true }, {});
    expect(saved).toEqual({ questions: 'ما مدى رضاك؟\n(نص) ماذا تقترح؟' });
    expect(surveyQuestions(saved).map((q) => q.type)).toEqual(['rating', 'text']);
    expect(() => cleanConfig('survey', { questions: ' \n ' })).toThrow('اكتب سؤالًا واحدًا على الأقل');
    expect(() => cleanConfig('survey', {})).toThrow('اكتب سؤالًا واحدًا على الأقل');
  });
  // مراجعة الجولة أ: القص عند عشرين كان يحذف ما بعده ويقول «تم الحفظ»، فالحد يُرفض صراحة
  it('أكثر من عشرين سؤالًا يُرفض برسالة، ولا يُقص بصمت', () => {
    const lines = (n) => Array.from({ length: n }, (_, i) => `سؤال ${i + 1}`).join('\n');
    expect(SURVEY_MAX).toBe(20);
    expect(surveyQuestions(cleanConfig('survey', { questions: lines(20) }))).toHaveLength(20);
    expect(() => cleanConfig('survey', { questions: lines(23) })).toThrow('الحد الأقصى للاستبانة عشرون سؤالًا، وكتبت 23');
  });
  it('تعديل عنوان T-REACT وحده من نموذج اللوحة لا يمحو أسئلته', () => {
    const req = { id: 'r1', code: 'T-REACT', kind: 'survey', title_ar: 'رأيك في أيام التدريب', config: { questions: cfg.questions } };
    const { config, ...row } = formToReq({ ...reqToForm(req), title_ar: 'رأيك في أيام التدريب الثلاثة' });
    expect(row.title_ar).toBe('رأيك في أيام التدريب الثلاثة');
    expect(surveyQuestions(cleanConfig('survey', config, req.config))).toHaveLength(3);
  });
});

describe('الحضور الآلي لدفعة الجهة', () => {
  it('تُحتسب الجلسة المنتهية لكل عضو دون مسح رمز، ولا تُحتسب القادمة', () => {
    const now = Date.parse('2026-11-10T12:00:00Z');
    const s = [{ id: 'a', starts_at: '2026-11-04T06:00:00Z', ends_at: '2026-11-04T10:00:00Z' }, { id: 'b', starts_at: '2026-11-20T06:00:00Z', ends_at: '2026-11-20T10:00:00Z' }];
    const st = workshopStatus({ verify: 'auto', sessions_required: 2 }, s, new Set(), now);
    expect([st.count, st.done]).toEqual([1, false]);
  });
});

describe('تجميع استبانة رد الفعل (كيركباتريك 1)', () => {
  it('لكل تقدير عدده ومتوسطه وتوزيعه ونسبة أعلى تقديرين، ولكل نص إجاباته', () => {
    const cfg = { questions: 'أفادتك؟\n(نص) ما أكثر ما أفادك؟\n(نص اختياري) اقتراح' };
    const s = surveySummary(cfg, [{ q1: 5, q2: 'هـ' }, { q1: 4, q2: 'ب', q3: 'وقت أطول' }, { q1: 2, q2: 'ج' }, { q1: 5, q2: 'أ' }, { q1: 4, q2: 'د' }, null]);
    expect(s.n).toBe(5);
    expect(s.min).toBeUndefined();
    expect(s.questions[0]).toMatchObject({ type: 'rating', n: 5, mean: 4, top2_pct: 80, dist: { 1: 0, 2: 1, 3: 0, 4: 2, 5: 2 } });
    // النصوص بترتيب هجائي لا بترتيب أصحابها، فلا تُجمع إجابتا سؤالين لشخص واحد
    expect(s.questions[1]).toMatchObject({ type: 'text', n: 5, texts: ['أ', 'ب', 'ج', 'د', 'هـ'] });
    // سؤال أجاب عنه واحد: عدده وحده
    expect(s.questions[2]).toMatchObject({ n: 1, min: 5, texts: [] });
  });
  it('دون خمس إجابات: العدد وحده، بلا متوسط ولا نص', () => {
    const four = [1, 2, 3, 4].map((n) => ({ q1: n, q2: `رأي ${n}` }));
    expect(surveySummary(cfg, four)).toEqual({ n: 4, min: 5, questions: [] });
    expect(surveySummary(cfg, [])).toEqual({ n: 0, min: 5, questions: [] });
  });
  it('خلاصة جهة وحدها لا تُعرض حين تكشف بالطرح جهة أجاب منها قليل', () => {
    const say = (n, o = {}) => Array.from({ length: n }, (_, i) => ({ q1: 4, q2: `رأي ${i}`, ...o }));
    expect(surveySummary(cfg, say(5), [say(5), say(2)])).toEqual({ n: 5, min: 5, split: true, questions: [] });
    const open = surveySummary(cfg, say(6, { q3: 'وقت' }), [say(6, { q3: 'وقت' }), [...say(4), ...say(2, { q3: 'قاعة' })]]);
    expect(open.questions[0].mean).toBe(4);
    // سؤال نص اختياري أجاب عنه اثنان من الجهة الأخرى: نصوصه وحدها تُحجب
    expect(open.questions[2]).toMatchObject({ n: 6, min: 5, texts: [] });
  });
});

describe('رأيك في أيام التدريب: يُفتح بعد آخر يوم لمن حضر', () => {
  const NOW = '2026-11-25T10:00:00Z';
  const day = (id, d, o = {}) => ({ id, title_ar: id, mode: 'in_person', starts_at: `2026-11-${d}T06:00:00Z`, ends_at: `2026-11-${d}T12:00:00Z`, active: true, ...o });
  const journey = (days, attended, { required = 2, react = {}, att = {}, more = [], activity = {}, group = null } = {}) => buildJourney({
    stages: [{ key: 'training', sort: 1 }, { key: 'next', sort: 2 }],
    requirements: [{ id: 'att', stage_key: 'training', code: 'T-ATTEND', kind: 'workshop', required: true, sort: 1, config: { verify: 'qr', sessions_required: required } },
      { id: 'react', stage_key: 'training', code: 'T-REACT', kind: 'survey', required: false, sort: 2, config: cfg }, { id: 'n', stage_key: 'next', code: 'N', kind: 'manual', required: true, sort: 1 }, ...more],
    progress: { react, att }, levels: {}, state: {}, activity: { att: workshopStatus({ verify: 'qr', sessions_required: required }, days, new Set(attended), Date.parse(NOW), group), ...activity }, today: new Date(NOW),
  });
  const waits = (...a) => !!journey(...a)[0].items.find((i) => i.id === 'react').waits;
  it('ينتظر ما دام له يوم قادم أو جارٍ أو بلا موعد، ومن لم يحضر لا يُسأل', () => {
    expect(waits([day('d1', 20), day('d2', 28)], ['d1'])).toBe(true);
    expect(waits([day('d1', 20), day('d2', 25)], ['d1', 'd2'])).toBe(true); // سُجّل حضوره واليوم لم ينته
    expect(waits([day('d1', 20), day('d2', 21, { starts_at: null, ends_at: null })], ['d1'])).toBe(true);
    expect(waits([day('d1', 20), day('d2', 21)], [])).toBe(true);
  });
  it('يُفتح بعد آخر يوم، ولو فاته بعضه، ولا تؤخره ورشة اختيارية ولا يوم بلا موعد بعد إتمام المطلوب', () => {
    expect(waits([day('d1', 20), day('d2', 21)], ['d1', 'd2'])).toBe(false);
    expect(waits([day('d1', 20), day('d2', 21)], ['d1'])).toBe(false);
    expect(waits([day('d1', 20), day('d2', 21), day('x', 28, { optional: true })], ['d1', 'd2'])).toBe(false);
    expect(waits([day('d1', 20), day('d2', 21), day('d3', 21, { starts_at: null, ends_at: null })], ['d1', 'd2'])).toBe(false);
    expect(waits([], [], { att: { status: 'done' } })).toBe(false);
  });
  it('أتم المطلوب أو اعتمد الفريق حضوره وبقي يوم قادم: ينتظر آخر يوم', () => {
    expect(waits([day('d1', 20), day('d2', 28)], ['d1'], { required: 1 })).toBe(true);
    expect(waits([day('d1', 27), day('d2', 28)], [], { att: { status: 'done' } })).toBe(true);
  });
  it('ورشة إضافية في المرحلة لم يحضرها لا تحبس رأيه في الأيام التي حضرها، والقادمة يُنتظر يومها', () => {
    const more = [{ id: 'x', stage_key: 'training', code: 'W-EXTRA-1', kind: 'workshop', required: true, sort: 3, config: { verify: 'qr', sessions_required: 1 } }];
    const extra = (d, o) => ({ x: workshopStatus(more[0].config, [day('x1', d, o)], new Set(), Date.parse(NOW)) });
    const at = (activity) => waits([day('d1', 20), day('d2', 21)], ['d1', 'd2'], { more, activity });
    expect([at(extra(22)), at(extra(22, { starts_at: null, ends_at: null })), at(extra(28))]).toEqual([false, false, true]);
  });
  it('حضر يومه مع مجموعة أخرى: يوم مجموعته نظيره لا يُنتظر', () => {
    const days = [day('b1', 20, { day_key: '1', group_id: 'B' }), day('a1', 28, { day_key: '1', group_id: 'A' }), day('a2', 21, { day_key: '2', group_id: 'A' })];
    expect(waits(days, ['b1'], { group: { group: 'A' } })).toBe(false);
    expect(waits([...days.slice(0, 2), day('a2', 28, { day_key: '2', group_id: 'A' })], ['b1'], { group: { group: 'A' } })).toBe(true);
  });
  it('سطره في الرئيسية يبقى بعد اكتمال مرحلته، ويختفي بإرساله، وليس خطوة ولا تذكيرًا', () => {
    const days = [day('d1', 20), day('d2', 21)], j = journey(days, ['d1', 'd2']);
    expect(j[0].status).toBe('done');
    expect(openOpinion(j).item.id).toBe('react');
    expect(nextStep(j, new Date(NOW)).item.id).toBe('n');
    expect(openOpinion(journey(days, ['d1', 'd2'], { react: { status: 'done', answers: { q1: 5, q2: 'x' } } }))).toBeNull();
    expect(openOpinion(journey(days, []))).toBeNull();
    // رحلة السبرنتات تطلبه في ختام سبرنتها، فلا يُطلب مرتين
    expect(openOpinion(j.map((s) => ({ ...s, sprint: { n: 1 } })))).toBeNull();
  });
  it('ما كتبه لا يخرج باسمه إلى من يفتح ملفه، وحالته ووصف الملف المرفوع يبقيان', () => {
    const [react] = withoutAnswers(journey([day('d1', 20)], ['d1'], { required: 1, react: { status: 'done', answers: { q1: 5, q2: 'x' } } }))[0].items.filter((i) => i.id === 'react');
    expect([react.status, react.answers]).toEqual(['done', undefined]);
    const rows = rowsWithoutAnswers([{ answers: { q1: 1 }, stage_requirements: { kind: 'survey' } }, { answers: { file: {} }, stage_requirements: { kind: 'upload' } }]);
    expect(rows.map((r) => r.answers)).toEqual([null, { file: {} }]);
  });
});
