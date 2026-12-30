import { describe, expect, it } from 'vitest';
import { ownFigures, peopleFilters, roomStage, splitChoices } from './hall-room.js';
import { closedText } from '../../shared/hall/useHall.js';
import { parseXpRoute, xpHallPath, xpScreenPath } from './xp-route.js';

const P = (id, o = {}) => ({ id, name: id, team: 'lead', table: 1, joined: true, present: true, answered: false, ...o });
const S = (n) => ({ id: `k${n}`, sort: n, text_ar: `الجملة ${n}`, explain_ar: `شرح ${n}`, key: 'false' });
const hall = (stage, o = {}) => ({ sentences: [S(1), S(2)], sentence: null, revealed: false, answered: 2, total: 4, tables: [], people: [P('a', { hand: true }), P('b'), P('c', { present: false }), P('d', { joined: false, present: false, team: null, table: null })], ...o, session: { id: 's', mode: 'live', stage, ...o.session } });
const DIST = { true1: 1, true3: 2, false2: 4, none: 1 };

describe('زر واحد لكل مرحلة', () => {
  it('الدخول فالتدريب فالتقسيم فالجولة، وكل عدد من حاله', () => {
    expect(roomStage(hall('enter'), null, '')).toMatchObject({ title: 'الدخول', big: 3, unit: 'من 4 دخلوا', rows: [['out', 1]], go: ['train', 'ابدأ التدريب'] });
    expect(roomStage(hall('train'), null, '')).toMatchObject({ big: 2, go: ['split', 'قسّم الفرق'], rows: [['hand', 1], ['away', 2]] });
    expect(roomStage(hall('split'), null, '')).toMatchObject({ head: 'فريق واحد', rows: [['free', 1]], go: ['round', 'ابدأ الجولة الأولى'] });
    expect(roomStage(hall('split', { tables: [{}, {}, {}], people: [P('a'), P('b', { team: 'eval' })] }), null, '')).toMatchObject({ big: 3, unit: 'طاولات، فريقان' });
    expect(roomStage(hall('split', { session: { split_method: 'choose' } }), null, '')).toMatchObject({ big: 3, unit: 'من 4 اختاروا' });
    expect(roomStage(hall('split', { people: [P('a', { team: null })], session: { split_method: 'manual' } }), null, '')).toMatchObject({ head: 'لا فرق بعد' });
  });
  it('الجولة: المؤقت والإجابات، وما للخبير وحده، وتمديد الوقت ولو انتهى', () => {
    const v = hall('round', { sentence: S(1), distribution: DIST });
    const st = roomStage(v, 42, '0:42');
    expect(st).toMatchObject({ title: 'الجملة 1 من 2', clock: '0:42', say: 'أجاب 2 من 4', text: 'الجملة 1', go: ['reveal', 'اكشف الجواب'], plus: true, soon: false });
    expect(st.own.line).toBe('صحيحة 3، خاطئة 4');
    expect(st.own.by).toEqual(['صحيحة: متيقن 2، أرجّح 1', 'خاطئة: واثق 4']);
    expect(roomStage(v, 0, 'انتهى الوقت')).toMatchObject({ head: 'انتهى الوقت', plus: true });
    expect(roomStage(v, 0, 'انتهى الوقت').clock).toBeUndefined();
  });
  it('بعد الكشف: من أصاب والشرح، والتالية أو الختام في آخر جملة، ولا «لك وحدك»', () => {
    const v = hall('reveal', { sentence: S(1), revealed: true, distribution: DIST, answered: 7 });
    expect(roomStage(v, null, '')).toMatchObject({ head: 'الجملة خاطئة', say: 'أصاب 4 ممن أجابوا، وهم 7', text: 'شرح 1', go: ['next', 'الجملة التالية'] });
    expect(ownFigures(v)).toBeNull();
    expect(roomStage({ ...v, sentence: S(2) }, null, '')).toMatchObject({ note: 'هذه آخر جملة في الموضوع.', go: ['close', 'اختم القاعة'] });
  });
  it('الرجوع إلى التقسيم بعد جولات لا يعيد جملة كُشفت', () => {
    expect(roomStage(hall('split', { sentence: S(1), revealed: true }), null, '').go).toEqual(['next', 'الجملة التالية']);
    expect(roomStage(hall('split', { sentence: S(1) }), null, '').go).toEqual(['round', 'أعد عرض الجملة 1']);
  });
  it('المسار الذاتي بلا مؤقت ولا تمديد، وقاعة بلا جمل لا زر فيها يفشل', () => {
    expect(roomStage(hall('round', { sentence: S(1), session: { mode: 'self' } }), 0, 'انتهى الوقت')).toMatchObject({ head: 'أجاب 2 من 4', plus: false, note: '' });
    expect(roomStage(hall('round', { sentences: [] }), null, '').go).toEqual(['close', 'أغلق القاعة']);
  });
});

describe('التقسيم والقائمة والإغلاق', () => {
  it('الفرق السابقة أولًا قبل التوزيع، والتقسيم الحالي أولًا بعده', () => {
    expect(splitChoices(hall('train', { previous: 3 })).map((x) => x.k)).toEqual(['keep', 'mixed', 'level', 'choose', 'manual']);
    expect(splitChoices(hall('round', { previous: 3, session: { split_method: 'mixed' } }))[0].k).toBe('stay');
    expect(splitChoices(hall('train')).map((x) => x.k)).toEqual(['mixed', 'level', 'choose', 'manual']);
  });
  it('التصفية بما له عدد، و«لم يجيبوا» والجملة معروضة وحدها', () => {
    const keys = (v, k) => peopleFilters(v, k).map((f) => f[0]);
    expect(keys(hall('enter'))).toEqual(['hand', 'out', 'free', 'all']);
    expect(keys(hall('round', { sentence: S(1) }))).toEqual(['hand', 'pending', 'away', 'free', 'all']);
    expect(keys(hall('reveal', { sentence: S(1), revealed: true, people: [P('a')] }))).toEqual(['all']);
    expect(keys(hall('train', { people: [P('a')] }), 'hand')).toEqual(['hand', 'all']);
  });
  it('نتيجة الإغلاق: ما كُتب أو لماذا لم يُكتب', () => {
    expect(closedText({ written: 31, workshop: 'اليوم الأول' })).toEqual(['أُغلقت القاعة، وحضور 31 مشاركًا مكتوب في «اليوم الأول»', false]);
    expect(closedText({ reason: 'not_written' })[1]).toBe(true);
    expect(closedText(null)).toEqual(['أُغلقت القاعة', false]);
    expect([1, 2, 5, 11].map((written) => closedText({ written, workshop: 'و' })[0].match(/حضور (.*) مكتوب/)[1])).toEqual(['مشارك واحد', 'مشاركين اثنين', '5 مشاركين', '11 مشاركًا']);
  });
});

it('لكل دفعة عنوانان: غرفتها وشاشة عرضها، ولا يختلطان بغيرهما', () => {
  expect(parseXpRoute(xpHallPath('c-1'), '')).toMatchObject({ hall: 'c-1', file: null, decide: null });
  expect(parseXpRoute(xpScreenPath('c-1'), '')).toMatchObject({ screen: 'c-1', decide: null });
  expect(parseXpRoute('/x/s/<b>', '')).not.toHaveProperty('screen');
});
