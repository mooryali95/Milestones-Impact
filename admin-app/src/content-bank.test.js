// الرف وجملة الصدر ولمن المادة: لا فراغ يُدّعى، ولا رمز مسار يظهر، ولا مادة طويلة تسوّي الرف
import { describe, expect, it } from 'vitest';
import { audienceParts, bankLine, barsOf, chaptersBy, CUT_AT, isOpt, kindAr, minutesAr, shelfAr, shelfKey, shelfOf, trackName } from './content-bank.js';
import { contentApplies, LEVELS, trackKey, trackLevels } from '../../supabase/functions/leaders-api/logic.js';

const c = (dimension, x = {}) => ({ id: `${dimension}${Math.random()}`, dimension, title_ar: 'مادة', kind: 'video', minutes: 10, active: true, required: true, sort: 1, ...x });
const every = [c(null), c('milestone'), c('impact'), c('leadership')];
const say = (items) => bankLine(items).say;

describe('جملة الصدر', () => {
  it('إطار فارغ واثنان وثلاثة، وكلها مغطاة، وبنك فارغ', () => {
    expect(say(every.slice(0, 3))).toBe('3 مواد، وتمكين القائد بلا مادة واحدة');
    expect(say([c(null), c('impact')])).toBe('مادتان، وإدارة المشروعات وتمكين القائد بلا مادة');
    expect(say([c(null)])).toBe('مادة واحدة للجميع، ولا مادة لأي إطار');
    // المحصور في مسارات لا يُقال إنه للجميع
    expect(say([c(null), c(null, { track_keys: ['M1I1L1'] })])).toBe('مادتان، ولا مادة لأي إطار');
    expect(say([c(null, { exclude_tracks: ['M1I1L1'] })])).toBe('مادة واحدة، ولا مادة لأي إطار');
    expect(bankLine(every)).toEqual({ say: '4 مواد، وفي كل إطار مادة تعمل', sub: null });
    expect(say([])).toBe('لا مواد في البنك بعد');
    expect(say(Array.from({ length: 100 }, () => c('impact')))).toContain('100 مادة، ');
  });
  it('إطار مواده كلها موقوفة لا يُقال إنه فارغ', () => {
    const off = [...every.slice(0, 3), c('leadership', { active: false }), c('leadership', { active: false })];
    expect(bankLine(off)).toEqual({ say: '5 مواد، ومواد تمكين القائد كلها موقوفة', sub: 'مادتان موقوفتان' });
    // ومعه إطار فارغ حقًا: كلاهما يُقال
    expect(bankLine([c(null), c('milestone'), c('impact', { active: false })])).toEqual({ say: '3 مواد، وتمكين القائد بلا مادة واحدة', sub: 'مادة تحويل المشروع إلى أثر الوحيدة موقوفة' });
    expect(say([c('impact', { active: false })])).toBe('مادة واحدة، وهي موقوفة');
    expect(say([c('impact', { active: false }), c(null, { active: false }), c(null, { active: false })])).toBe('3 مواد، وكلها موقوفة');
  });
  it('حقل active الذي لم يصل لا يُقرأ إيقافًا، كما في contentApplies', () => expect(bankLine([...every, { id: 'x', title_ar: 'م', dimension: null }]).sub).toBeNull());
  it('وحقل required الذي لم يصل لا يُقرأ اختيارًا، كما في curriculumStatus', () => {
    expect([{}, { required: true }, { required: null }, { required: false }].map(isOpt)).toEqual([false, false, false, true]);
    expect(shelfKey([{ id: 'x', minutes: 5 }])).toBe('كل عمود مادة وارتفاعه مدتها');
  });
});

describe('الرف', () => {
  it('الأقسام الأربعة بترتيبها دائمًا، ومواد كل قسم بترتيب البنك', () => {
    expect(shelfOf([]).map((g) => [g.label, g.list.length])).toEqual([['للجميع', 0], ['إدارة المشروعات', 0], ['تحويل المشروع إلى أثر', 0], ['تمكين القائد', 0]]);
    expect(shelfOf([c('impact', { id: 'b', sort: 2 }), c('impact', { id: 'a', sort: 1 })])[2].list.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('الارتفاع مدتها، وبلا مدة أقله، والأطول من ساعة تُقطع ولا تسوّي البقية', () => {
    const items = [c(null, { minutes: 30 }), c(null, { minutes: 15 }), c(null, { minutes: null })];
    expect(items.map((x) => barsOf(items)(x).h)).toEqual([100, 50, 3]);
    const long = [...items, c(null, { minutes: 240 })], bar = barsOf(long);
    expect(long.map((x) => bar(x))).toEqual([{ h: 50, cut: false }, { h: 25, cut: false }, { h: 3, cut: false }, { h: 100, cut: true }]);
    expect(barsOf([c(null, { minutes: CUT_AT })])(c(null, { minutes: CUT_AT })).cut).toBe(false);
    expect(barsOf([c(null, { minutes: 3 })])(c(null, { minutes: 3 })).h).toBe(15);
    for (const m of [undefined, '', 0, 'x']) expect(barsOf([])({ minutes: m }).h).toBe(3);
  });
  it('المفتاح يذكر ما في الرف وحده، والرف كله نص لقارئ الشاشة', () => {
    expect(shelfKey(every)).toBe('كل عمود مادة وارتفاعه مدتها');
    expect(shelfKey([c(null, { required: false }), c(null, { active: false }), c(null, { minutes: null }), c(null, { minutes: 90 })]))
      .toBe('كل عمود مادة وارتفاعه مدتها، والباهت اختياري، والمفرغ موقوف، والخط الرفيع بلا مدة، والمقطوع أعلاه أطول من ساعة');
    expect(shelfAr(shelfOf([c(null), c(null, { active: false }), c('impact', { active: false })])))
      .toBe('للجميع: مادتان، الموقوف منها 1. إدارة المشروعات: فارغ. تحويل المشروع إلى أثر: مادة واحدة موقوفة. تمكين القائد: فارغ');
  });
});

describe('المادة بكلمات', () => {
  const tracks = [{ key: 'M1I2L1', title_ar: 'مسار التأسيس بعين الأثر' }, { key: 'M1I1L1', title_ar: 'التأسيس' }];
  it('المدة متفقة مع عددها، والغائبة تُقال', () => expect([1, 2, 3, 10, 11, 180, null].map((minutes) => minutesAr({ minutes })))
    .toEqual(['دقيقة واحدة', 'دقيقتان', '3 دقائق', '10 دقائق', '11 دقيقة', '180 دقيقة', 'بلا مدة']));
  it('النوع باسمه القصير', () => expect(['video', 'file', 'link', undefined].map(kindAr)).toEqual(['فيديو', 'ملف', 'رابط', 'مادة']));
  it('لمن هي بأسماء المسارات لا رموزها، والمستوى بكلمته', () => {
    expect(audienceParts(c('impact'), tracks)).toEqual([]);
    expect(audienceParts(c('impact', { min_level: 'intermediate' }), tracks)).toEqual(['من المتوسط فأعلى']);
    expect(audienceParts(c('impact', { only_level: 'advanced' }), tracks)).toEqual(['للاحترافي وحده']);
    // المسارات المسماة تتقدم على المستوى، والاستثناء معهما
    expect(audienceParts(c('impact', { min_level: 'intermediate', track_keys: ['M1I2L1'], exclude_tracks: ['M1I1L1'] }), tracks)).toEqual(['لمسار «التأسيس بعين الأثر» وحده', 'عدا مسار «التأسيس»']);
    expect(trackName('M3I1L2', tracks)).toBe('مسار بلا اسم (احترافي، تأسيسي، متوسط)');
    expect(trackName('x', undefined)).toBe('مسار بلا اسم');
    const many = c(null, { track_keys: ['M1I1L1', 'M1I2L1', 'M1I1L2', 'M1I1L3', 'M2I1L1', 'M2I2L2'] });
    expect(audienceParts(many, tracks, 3)[0]).toMatch(/^لمسارات «التأسيس» و«التأسيس بعين الأثر» و.* و3 مسارات غيرها$/);
    expect(audienceParts(many, tracks)[0]).not.toContain('غيرها');
    expect(audienceParts(many, tracks).join()).not.toMatch(/M\dI\dL\d/);
  });
  it('ما يقوله الصف هو ما تفعله contentApplies: «من الاحترافي فأعلى» هي الاحترافي وحده', () => {
    const item = c('impact', { min_level: 'advanced' });
    const seen = LEVELS.filter((l) => contentApplies(item, trackLevels(trackKey({ milestone: 'beginner', impact: l, leadership: 'beginner' }))));
    expect(seen).toEqual(['advanced']);
    expect(audienceParts(item, tracks)).toEqual(['للاحترافي وحده']);
  });
  it('أبواب الكتاب بإطارها وترتيبها', () => expect(chaptersBy([{ id: 1, dimension: 'impact' }, { id: 2, dimension: 'milestone' }, { id: 3, dimension: 'impact' }]).map((g) => [g.label, g.list.map((x) => x.id)]))
    .toEqual([['تحويل المشروع إلى أثر', [1, 3]], ['إدارة المشروعات', [2]]]));
});
