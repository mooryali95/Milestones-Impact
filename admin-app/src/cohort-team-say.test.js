// جمل تبويبات الفريق الثلاثة وحصصها: من الأعداد التي يرسلها الخادم وحدها، بإعراب صحيح
import { describe, expect, it } from 'vitest';
import { coverLanes, dutyLine, groupsSay, hoursLine, judgeLoadAr, levelParts, panelLanes, panelSay, policyNow, seatsLeftAr, teamGaps, teamSay } from './team.js';

const row = (name, serves_here, x = {}) => ({ expert_id: name, serves_here, groups: [], expert: { full_name: name, status: 'active', roles: ['advisor'] }, ...x });
const cv = (x) => ({ members: 24, without_advisor: 0, fallback_covered: 0, uncovered: 0, groups: 2, groups_without_expert: 0, ungrouped: 0, ...x });
const say = (rows, coverage, x = {}) => teamSay({ cohort: {}, rows, coverage, ...x });

describe('من يتابع من', () => {
  const g = [row('خالد', 7, { groups: [{ name: 'المجموعة 1' }] }), row('هند', 6, { groups: [{ name: 'المجموعة 2' }] }), row('سارة', 0)];
  it('مجموع الحصص هو أعضاء الدفعة، ومن لا يتولى أحدًا لا يُرسم', () => {
    const l = coverLanes({ rows: g, coverage: cv({ without_advisor: 11, fallback_covered: 11, ungrouped: 11 }) });
    expect(l.map((x) => [x.n, x.name, x.note, x.bare])).toEqual([[7, 'خالد', 'المجموعة 1', undefined], [6, 'هند', 'المجموعة 2', undefined], [11, 'بلا مستشار', 'وبلا مجموعة', 'warn']]);
    expect(l.reduce((a, x) => a + x.n, 0)).toBe(24);
  });
  it('الأحمر لمن لا أحد له فعلًا وحده، والرد الأقدم بلا الحقلين ذهبي', () => {
    expect(coverLanes({ rows: [], coverage: cv({ uncovered: 2, without_advisor: 2, ungrouped: 1 }) })[0]).toMatchObject({ n: 2, name: 'بلا أحد', bare: 'bad', note: 'منهم 1 بلا مجموعة' });
    expect(coverLanes({ rows: [], coverage: { members: 5, without_advisor: 5 } })[0]).toMatchObject({ n: 5, bare: 'warn' });
    expect(coverLanes({ rows: [], coverage: null })).toEqual([]);
  });
  it('الجملة: من بلا مستشار ومن يغطيه، بالمفرد والمثنى والجمع', () => {
    const by = (n) => say([], cv({ without_advisor: n, fallback_covered: n }), { fallback: { full_name: 'نايف' } });
    expect(by(11)).toEqual({ say: '11 مشاركًا بلا مستشار', sub: 'يتابعهم الآن المشرف الافتراضي نايف' });
    expect(by(2).sub).toBe('يتابعهما الآن المشرف الافتراضي نايف');
    expect(by(1)).toEqual({ say: 'مشارك واحد بلا مستشار', sub: 'يتابعه الآن المشرف الافتراضي نايف' });
    expect(say([], cv({ uncovered: 3, without_advisor: 3 }))).toEqual({ say: '3 مشاركين بلا أحد', sub: 'لا مستشار ولا مشرف افتراضي معتمد', late: true });
  });
  it('مستشار يتولى الجميع يُقال، ومستشار لم يُعتمد يُقال سببًا', () => {
    expect(say([row('ماجد', 24, { advisor: true })], cv())).toEqual({ say: 'الجميع مع مستشار الدفعة', sub: 'ماجد' });
    expect(say([row('ماجد', 11, { advisor: true }), g[0]], cv()).say).toBe('لكل مشارك مستشار');
    const invited = row('ماجد', 0, { advisor: true, expert: { full_name: 'ماجد', status: 'invited', roles: ['advisor'] } });
    expect(say([invited], cv({ without_advisor: 24, fallback_covered: 24 })).sub).toBe('مستشار الدفعة ماجد مدعو، لم يُعتمد بعد، يتابعهم الآن المشرف الافتراضي');
  });
  it('الدفعة المفتوحة والدفعة بلا مشاركين', () => {
    expect(say([], cv(), { cohort: { is_default: true } }).say).toBe('الدفعة المفتوحة بلا فريق خاص');
    expect(say([], cv({ members: 0 }))).toEqual({ say: 'لا مشاركين في الدفعة بعد', sub: 'لم يُعيَّن مستشار الدفعة بعد' });
  });
  it('ما لا يقوله الرسم: مجموعة بلا خبير، ومن بلا مجموعة وله مستشار', () => {
    expect(teamGaps(cv({ groups_without_expert: 2, ungrouped: 3 })).map((x) => x.text)).toEqual(['مجموعتان بلا خبير، فيتبع أعضاؤهما مستشار الدفعة', '3 مشاركين بلا مجموعة']);
    expect(teamGaps(cv({ without_advisor: 3, uncovered: 3, ungrouped: 3 }))).toEqual([]);
  });
});
describe('ساعات العضو وتكليفه', () => {
  it('مربع لكل ساعة، وفوق اثنتي عشرة بالنسبة، والسعة تُقال', () => {
    expect(hoursLine({ hours: 8, used: 3 })).toEqual({ of: 8, on: 3, full: false, text: '3 من 8 ساعات أسبوعيًا' });
    expect(hoursLine({ hours: 40, used: 30 })).toMatchObject({ of: 12, on: 9, text: '30 من 40 ساعة أسبوعيًا' });
    expect(hoursLine({ hours: 6, used: 6, full: true })).toMatchObject({ full: true, text: 'بلغ سعته، 6 ساعات أسبوعيًا' });
    expect(hoursLine({ hours: 6, used: 9, full: true })).toMatchObject({ on: 6, text: 'تجاوز سعته، 9 من 6 ساعات أسبوعيًا' });
    expect(hoursLine({ hours: 0, used: 0 }).text).toBe('لم يعلن ساعاته الأسبوعية');
    expect(hoursLine(null)).toBeNull();
  });
  it('«وحدها» حين تكون هذه الدفعة هي الوحيدة فعلًا', () => {
    expect([dutyLine({ cohorts: 1 }), dutyLine({ cohorts: 1 }, false), dutyLine({ cohorts: 2 }), dutyLine({ cohorts: 0 }), dutyLine(null)]).toEqual(['مكلّف في هذه الدفعة وحدها', 'مكلّف في دفعة واحدة', 'مكلّف في دفعتين', 'بلا تكليف في دفعة قائمة', '']);
  });
  it('من يعتمد الشهادة: القيمة ومصدرها، بلا رمز داخلي', () => {
    expect(policyNow({ ready: true, program_method: 'expert' })).toEqual({ value: 'خبير واحد', from: 'كإعداد البرنامج' });
    expect(policyNow({ ready: true, program_method: 'x' }).value).toBe('كإعداد البرنامج');
    expect(policyNow({ ready: true, pending: true }).late).toBe(true);
    expect(policyNow({ ready: true, policy: { signers: 'all', separation: 'block', min_evaluations: 2 } }).from).toBe('خاص بهذه الدفعة، ومن قيّم لا يعتمد وحده، والحد الأدنى للتقييمات 2');
    expect(policyNow(null)).toBeNull();
  });
});
describe('المجموعات واللجنة', () => {
  const m = (n, group_id) => Array.from({ length: n }, () => ({ group_id }));
  it('جملة المجموعات', () => {
    expect(groupsSay({ members: m(24, 'g'), groups: [1, 2, 3, 4] }, true)).toEqual({ say: '24 مشاركًا في 4 مجموعات', sub: 'لكل مشارك مجموعته.' });
    expect(groupsSay({ members: [...m(13, 'g'), ...m(11, null)], groups: [1, 2] }, true)).toEqual({ say: '11 مشاركًا بلا مجموعة', sub: 'والبقية 13 مشاركًا في مجموعتين.' });
    expect(groupsSay({ members: m(5, null), groups: [] }, true).say).toBe('5 مشاركين بلا مجموعات بعد');
    expect(groupsSay({ members: m(5, null), groups: [] }, false).say).toBe('لا مجموعات في هذه الدفعة');
    expect(groupsSay({ members: [], groups: [] }, true).say).toBe('لا مشاركين في الدفعة بعد');
  });
  it('المستويات من التأسيسي، ومن لم يُقس آخرًا', () => {
    expect(levelParts([{ l: 'advanced' }, { l: null }, { l: 'beginner' }], (x) => x.l)).toEqual([{ level: 'beginner', n: 1 }, { level: 'advanced', n: 1 }, { level: null, n: 1 }]);
  });
  it('جملة اللجنة بأول ما ينتظر فعلًا', () => {
    const p = (x) => panelSay({ settings: { enabled: true, seats: 3 }, accepted: 2, initiatives: 9, judged: 0, ...x }).say;
    expect(panelSay({ settings: { enabled: false } }).say).toBe('لجنة التحكيم مطفأة');
    expect(p({ states: { late: 2 }, members: [{ status: 'volunteered' }] })).toBe('تأخر تحكيم مبادرتين');
    expect(p({ members: [{ status: 'volunteered' }] })).toBe('متطوع واحد بانتظار قبولك');
    expect(p({ accepted: 0 })).toBe('لا محكّمين في اللجنة بعد');
    expect([p({}), p({ judged: 4 }), p({ judged: 9 }), p({ initiatives: 0 })]).toEqual(['9 مبادرات بانتظار التحكيم', 'حُكّم 4 من 9 مبادرات', 'حُكّمت المبادرات كلها', 'لا مبادرات للتحكيم بعد']);
  });
  it('حصص المبادرات تساوي عددها، وسطر المحكّم والمقاعد', () => {
    const l = panelLanes({ states: { closed: 4, open: 5 }, items: 9, initiatives: 12 }, { closed: 'أُغلقت', open: 'قيد التحكيم' });
    expect(l.map((x) => [x.key, x.n])).toEqual([['closed', 4], ['open', 5], ['rest', 3]]);
    expect(judgeLoadAr({ assigned: 5, submitted: 2, late: 1, unopened: 1 })).toBe('سلّم 2 من 5، تأخر في 1، لم يفتح 1');
    expect(judgeLoadAr({ assigned: 0 })).toBe('لم يُسند إليه شيء بعد');
    expect([seatsLeftAr(2, 5), seatsLeftAr(0, 5)]).toEqual(['بقي مقعدان من 5', 'شُغلت المقاعد كلها، وهي 5']);
  });
});
