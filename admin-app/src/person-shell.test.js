// ملف المشارك: التبويب الافتتاحي، وأرقام ما ينتظر في كل تبويب، والإجراء الأهم، ومساره وحقائقه وتغيّر قياسه
import { describe, expect, it } from 'vitest';
import { primaryAction, seenAt, startTab, tabBadges, tabOf, TABS, urlTab } from './screens/PersonShell.jsx';
import { facts, gainRows, personPath, resultHidden } from './screens/PersonStage.jsx';

const file = (o = {}) => ({ participant: { status: 'enrolled', created_at: '2026-10-01', ...o.p }, journey: [], models: [], observations: [], sessions: [], book: [], ...o });

describe('التبويب الافتتاحي', () => {
  it('من لم يُعتمد بعد يفتح على القياس ولو اختار المدير تبويبًا آخر قبله', () => {
    for (const status of ['registered', 'profiled', 'assessing', 'pending_approval']) expect(startTab({ status }, 'log'), status).toBe('measure');
  });
  it('المعتمد يفتح على آخر تبويب في الجلسة، وإلا الملخص، ولا يقبل تبويبًا مجهولًا', () => {
    expect(startTab({ status: 'enrolled' }, 'learning')).toBe('learning');
    expect(startTab({ status: 'enrolled' }, null)).toBe('summary');
    expect(startTab({ status: 'placed' }, 'xyz')).toBe('summary');
    expect(startTab({ status: 'withdrawn' }, 'log')).toBe('log');
  });
  it('التبويبات بالترتيب المعتمد، والاسم القديم يصل إلى مكانه الجديد', () => {
    expect(TABS.map(([, l]) => l)).toEqual(['الملخص', 'الرحلة', 'التعلم', 'المبادرة', 'القياس والأثر', 'الجلسات', 'الرسائل', 'السجل', 'البيانات']);
    expect(tabOf('decision')).toBe('measure');
    expect(tabOf('initiative')).toBe('initiative');
    // موعد قادم: الجلسة في «الجلسات»، والخادم يسميه بباب المبادرة (now.js)
    expect(tabOf('initiative', true)).toBe('sessions');
    expect(tabOf('zzz')).toBeNull();
  });
});

describe('ما ينتظر المراجع والإجراء الأهم', () => {
  const journey = [{ items: [{ status: 'submitted' }, { status: 'done' }] }, { items: [{ status: 'submitted' }] }];
  it('الأرقام على التبويبات من بيانات الملف نفسها', () => {
    expect(tabBadges(file({ p: { status: 'pending_approval' } })).measure).toBe('!');
    const b = tabBadges(file({ journey, models: [{ status: 'submitted' }, { status: 'draft' }], observations: [{}, {}] }));
    expect(b).toEqual({ measure: null, journey: 2, learning: 1, initiative: null, log: 2 });
  });
  it('إجراء واحد بالأولوية: الاعتماد، ثم الوثيقة، ثم المسلَّم باسمه، ثم النماذج، ثم الختامي، ثم الملاحظة. ولا شيء لمن لا يكتب', () => {
    expect(primaryAction(file({ p: { status: 'pending_approval' }, journey }), true)).toMatchObject({ tab: 'measure', label: 'اعتمد مستواه' });
    const named = [{ key: 'a', items: [{ status: 'done', title_ar: 'سابق' }] }, { key: 'b', items: [{ status: 'submitted', title_ar: 'خطة التطوير' }] }];
    expect(primaryAction(file({ journey: named }), true)).toMatchObject({ tab: 'journey', label: 'راجع خطة التطوير', stage: 'b' });
    expect(primaryAction(file({ journey }), true).label).toBe('راجع ما سلّمه');
    const card = { status: 'submitted', learning_models: { key: 'initiative-charter', title_ar: 'بطاقة المبادرة', capstone_sort: 1 } };
    expect(primaryAction(file({ models: [card] }), true)).toMatchObject({ tab: 'initiative', label: 'راجع بطاقة المبادرة' });
    expect(primaryAction(file({ p: { id: 'p1' }, capstone: { status: 'submitted' }, journey: named }), true).label).toBe('راجع وثيقة المبادرة');
    expect(primaryAction(file({ needs: [{ key: 'final' }] }), true)).toMatchObject({ tab: 'measure', focus: 'pf-final' });
    expect(primaryAction(file({ models: [{ status: 'submitted' }] }), true)).toMatchObject({ tab: 'learning' });
    expect(primaryAction(file(), true)).toMatchObject({ tab: 'log', label: 'أضف ملاحظة', quiet: true });
    // الوثيقة المسلَّمة: الزر يفتح صفحة قرارها نفسها
    expect(primaryAction(file({ p: { id: 'p1' }, capstone: { status: 'submitted' } }), true)).toMatchObject({ label: 'راجع وثيقة المبادرة', href: '#/leaders/capstones/p1' });
    // وطلب تعديل البطاقة يُقرر فيها أيضًا (CardReopenAdmin)
    expect(primaryAction(file({ p: { id: 'p1' }, needs: [{ key: 'card_reopen' }] }), true)).toEqual({ tab: null, label: 'راجع طلب تعديل البطاقة', href: '#/leaders/capstones/p1' });
    expect(primaryAction(file({ p: { status: 'pending_approval' } }), false)).toBeNull();
  });
});

describe('المسار في رأس الملف', () => {
  const S = (key, sort, status, o = {}) => ({ key, sort, status, title_ar: key, phase: 'admission', ...o });
  it('تم بتاريخ آخر بند، والآن بمن هي عنده، والقادمة بموعدها، ولا تاريخ يُخترع', () => {
    const path = personPath({ journey: [S('a', 1, 'done', { items: [{ completed_at: '2026-09-01T09:00:00Z' }] }), S('b', 2, 'active'), S('c', 3, 'locked', { window: { from: '2027-02-28' } }), S('d', 4, 'locked')], now: { waiting_on: { who: 'admin' } } });
    expect(path.map((x) => x.st)).toEqual(['done', 'now', 'next', 'next']);
    expect(path.map((x) => x.note)).toEqual(['1 سبتمبر', 'عندك الآن', '28 فبراير', '']);
  });
  it('مرحلتان تسيران معًا نشطتان: كلتاهما الآن (currentStages)', () => {
    const path = personPath({ journey: [S('p', 1, 'done'), S('a', 2, 'active'), S('b', 3, 'active', { rules: { unlock: 'with', with: 'a' } })] });
    expect(path.filter((x) => x.st === 'now').map((x) => x.key)).toEqual(['a', 'b']);
  });
  it('الوثيقة المسلَّمة تُسمى، وما أُعيد له عنده، وبلا رحلة لا مسار', () => {
    const j = [S('a', 1, 'active')];
    // تحت مرحلة المبادرة وحدها، ولو كانت غيرها هي الحالية
    const doc = (journey) => personPath({ journey, capstone: { status: 'submitted' }, now: { waiting_on: { who: 'admin' } } }).map((x) => x.note);
    expect(doc([S('project', 1, 'active')])).toEqual(['الوثيقة عندك']);
    expect(doc([S('training', 1, 'active', { window: { to: '2027-03-20' } }), S('project', 2, 'locked', { window: { from: '2027-04-01' } })])).toEqual(['حتى 20 مارس', 'الوثيقة عندك']);
    expect(doc([S('training', 1, 'active', { items: [{ status: 'submitted' }] }), S('x', 2, 'locked', { items: [{ kind: 'capstone' }] })])).toEqual(['عندك الآن', 'الوثيقة عندك']);
    expect(personPath({ journey: j, now: { waiting_on: { who: 'participant' } } })[0].note).toBe('عند المشارك');
    expect(personPath({ journey: [] })).toEqual([]);
  });
});

describe('الحقائق الجانبية وتغيّر القياس', () => {
  const of = (o) => Object.fromEntries(facts(file(o)).map(([k, , v, sub]) => [k, [v, sub]]));
  it('ما لا يُعرف لا يُدّعى: بلا خبير ولا مستوى ولا حضور', () => {
    const f = of();
    expect(f.expert[0]).toBe('لم يُسند');
    expect(f.level[0]).toBe('لم يُعتمد بعد');
    expect(f.attendance[0]).toBe('لا حضور بعد');
    expect(f.activity[0]).toBe('لم يدخل بعد');
    expect(f.next).toBeUndefined();
  });
  it('المستوى واحد حين تتساوى الأبعاد، والحضور ورشًا وجلسات', () => {
    // كما يرسله admin.participant: المستوى والمسار في profile، والمشارك بلا تسكين
    const RANK = { beginner: 1, intermediate: 2, advanced: 3 };
    const profile = (l) => ({ approved: true, track: { key: `M${RANK[l[0]]}I${RANK[l[1]]}L${RANK[l[2]]}` }, dimensions: ['milestone', 'impact', 'leadership'].map((dimension, i) => ({ dimension, level: l[i] })) });
    expect(of({ profile: profile(['advanced', 'advanced', 'advanced']) }).level[0]).toBe('احترافي');
    expect(of({ profile: profile(['advanced', 'beginner', 'advanced']) }).level[0]).toContain('·');
    expect(of({ attendance: [{}, {}, {}], sessions: [{ status: 'attended', expert: 'أحمد' }, { status: 'no_show' }] })).toMatchObject({ attendance: ['3 ورش، جلسة واحدة', ''], expert: ['أحمد', ''] });
  });
  // تصور تشغيل الدفعة 2026-11-19: «آخر نشاط» من الخادم (last_active_at)، و«آخر دخول» تحته حين يختلف يومه
  it('آخر نشاط بدل آخر دخول، وآخر دخول تحته إن كان في يوم آخر', () => {
    const at = (p) => of({ p }).activity;
    const [v, sub] = at({ last_login_at: '2026-11-01T08:00:00Z', last_active_at: '2026-11-18T19:30:00Z' });
    expect(v).toContain('18');
    expect(sub).toMatch(/^آخر دخول .*1/);
    // اليوم نفسه: لا تكرار
    expect(at({ last_login_at: '2026-11-18T08:00:00Z', last_active_at: '2026-11-18T19:30:00Z' })[1]).toBe('');
    // خادم لم يرسل آخر نشاط بعد: آخر دخول نفسه
    expect(at({ last_login_at: '2026-11-01T08:00:00Z' })[0]).toContain('1');
    expect(seenAt({ last_login_at: 'a', last_active_at: 'b' })).toBe('b');
    expect(seenAt({ last_login_at: 'a' })).toBe('a');
    expect(seenAt({})).toBe(null);
  });
  it('التغيّر من القبلي إلى البعدي، وبلا بعدي القياس الأول وحده', () => {
    const latest = { assessment_results: [{ dimension: 'milestone', evaluation: { composite: 59.6 } }] };
    expect(gainRows({ dimensions: [{ dimension: 'impact', composite_pre: 44, composite_post: 63 }] }, latest)).toEqual({ kind: 'change', rows: [{ key: 'impact', from: 44, to: 63 }] });
    expect(gainRows({ dimensions: null }, latest)).toEqual({ kind: 'first', rows: [{ key: 'milestone', to: 60 }] });
    expect(gainRows(null, null)).toEqual({ kind: 'none', rows: [] });
  });
});

describe('التبويب من رابط الملف', () => {
  it('المعروف وحده يُفتح', () => {
    expect(urlTab('tab=log')).toBe('log');
    expect(urlTab('answers=all&tab=profile')).toBe('profile');
    expect(urlTab('tab=zzz')).toBeNull();
    expect(urlTab('')).toBeNull();
  });
});

describe('المستوى المبدئي في ملف المشارك', () => {
  // الشكل الذي يرسله admin.participant: المستويات في profile، ولا تسكين على المشارك
  const dims = (level) => ['milestone', 'impact', 'leadership'].map((dimension) => ({ dimension, level }));
  const base = { track: { key: 'M2I2L2' }, dimensions: dims('intermediate') };
  const level = (o) => facts(file({ p: { status: 'placed' }, ...o })).find(([k]) => k === 'level')[2];
  it('ما دامت إجابته لم تُقرأ لا يُقال مستواه ولا مساره، وبعدها يُقال بوسم المبدئي', () => {
    const waiting = { profile: { ...base, provisional: true }, level_proof: { hidden: true } };
    expect(resultHidden(waiting)).toBe(true);
    expect(level(waiting)).toBe('يثبت من عمله');
    const read = { profile: { ...base, provisional: true }, level_proof: { hidden: false } };
    expect(resultHidden(read)).toBe(false);
    expect(level(read)).toMatch(/مبدئي/);
    // من اعتُمد مستواه كما كان
    expect(resultHidden({ profile: { approved: true }, level_proof: { hidden: true } })).toBe(false);
    expect(level({ profile: { ...base, approved: true } })).toBe('متوسط');
    // سلّم قياسه ولم يُعتمد بعد: مستواه المحسوب لا يُقال في الحقائق
    expect(level({ profile: { ...base, approved: false } })).toBe('لم يُعتمد بعد');
  });
});
