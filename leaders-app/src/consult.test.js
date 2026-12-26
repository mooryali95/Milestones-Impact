// «استشارة» (تصور 2026-12-10، المرحلة م1): قواعد المدخل الواحد للعون. من يراه، وسياقه من الشاشة، وشارته من حالات قائمة،
// وحالات بطاقة المساعد، وموضعه في التطبيق بلا مصدر جديد. م2 «توحيد المداخل»: openConsult من كل مدخل بسياقه، ونسخة واحدة.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aiCard, askContext, bindConsult, consultChoices, consultDot, consultReady, consultShown, entryChoice, fieldContext, followUps, leftAr, openConsult, trackingContext, waitingAr, whenShort } from './consult.js';
import { CONSULT_TEXT, PARTICIPANT_REQUEST_STATUS } from '../../supabase/functions/leaders-api/labels.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const me = (over = {}) => ({ participant: { id: 'p1' }, profile: { approved: true }, ...over });

describe('من يرى المدخل', () => {
  it('المشارك المعتمد في رحلته وحده', () => {
    expect(consultShown(me(), { inJourney: true })).toBe(true);
    expect(consultShown(null, { inJourney: true })).toBe(false);
    expect(consultShown(me({ profile: { approved: false } }), { inJourney: true })).toBe(false);
    expect(consultShown(me(), { inJourney: false })).toBe(false);
  });
  it('لا فوق ما يحجب الرحلة (الموافقة، الترحيب، الحضور)', () => {
    expect(consultShown(me(), { inJourney: true, blocked: true })).toBe(false);
  });
  it('App يرسمه من Participant وحده، وبوابات الخبير والجهة والعامة تعود قبله', () => {
    const app = read('leaders-app/src/App.jsx');
    expect(app).toMatch(/\{consultOn && <ConsultLauncher /);
    expect(app.indexOf('<ConsultLauncher')).toBeGreaterThan(app.indexOf('function Participant()'));
    expect(app.indexOf("return <Shell tag=\"لوحة الخبير\"")).toBeLessThan(app.indexOf('function Participant()'));
  });
});

describe('السياق من الشاشة الحالية', () => {
  it('الباب المفتوح في «كتابي» أولًا ثم القسم ثم رحلتك كلها، وبادئة يراها المشارك', () => {
    const c = consultChoices('handbook', { view: 'handbook', kind: 'chapter', id: 'hb-3', title: 'تحليل الأثر وقياسه', n: 3, dimension: 'impact' });
    expect(c.map((x) => x.key)).toEqual(['spot', 'section', 'general']);
    expect(c[0]).toMatchObject({ label: 'الباب 3 · تحليل الأثر وقياسه', prefill: 'في باب «تحليل الأثر وقياسه»: ', guide: 'handbook', expert: 'program', chapterId: 'hb-3', dimension: 'impact' });
    expect(c[1]).toMatchObject({ label: 'كتابي', chapterId: null });
    expect(c[2]).toMatchObject({ label: CONSULT_TEXT.general, prefill: '', guide: 'program', expert: 'program' });
  });
  it('الفصل في «مبادرتي» موضعه capstone عند المساعد والخبير، ولا يُرسل معرّفه بابًا', () => {
    const [s] = consultChoices('capstone', { view: 'capstone', kind: 'section', id: 's1', title: 'سجل المخاطر', n: 4 });
    expect(s).toMatchObject({ label: 'الفصل 4 · سجل المخاطر', prefill: 'في فصل «سجل المخاطر»: ', guide: 'capstone', expert: 'capstone', chapterId: null });
  });
  it('«أثري» طلب خبير أثناء التنفيذ، و«رحلتي» عام بلا بادئة', () => {
    expect(consultChoices('impact')[0]).toMatchObject({ key: 'section', expert: 'tracking', guide: 'program' });
    expect(consultChoices('home')).toEqual([expect.objectContaining({ key: 'general', prefill: '' })]);
  });
  it('موضع نشرته شاشة أخرى لا يُقبل لغير قسمه', () => {
    expect(consultChoices('impact', { view: 'handbook', kind: 'chapter', title: 'س' }).map((x) => x.key)).toEqual(['section', 'general']);
  });
  it('«كتابي» و«مبادرتي» تنشران موضعهما بـuseConsultSpot', () => {
    expect(read('leaders-app/src/screens/Handbook.jsx')).toMatch(/useConsultSpot\(spotCh\?\.title \? \{ view: 'handbook', kind: 'chapter'/);
    expect(read('leaders-app/src/screens/Capstone.jsx')).toMatch(/useConsultSpot\(spotSec\?\.title \? \{ view: 'capstone', kind: 'section'/);
  });
});

describe('الشارة والمتابعات من حالات قائمة', () => {
  const experts = { success: true, requests: [{ id: 'r1', status: 'accepted', status_ar: PARTICIPANT_REQUEST_STATUS.accepted, expert: 'د. سارة', note: 'مؤشرات' }, { id: 'r2', status: 'open', status_ar: PARTICIPANT_REQUEST_STATUS.open, role_ar: 'مرشد', expert: null }], recent: [{ id: 'r3', status: 'unmatched', status_ar: PARTICIPANT_REQUEST_STATUS.unmatched, role_ar: 'مستشار' }] };
  const peers = { success: true, items: [{ id: 'q1', mine: true, status: 'answered', status_ar: 'أُجيب', text: 'أ', at: '2026-12-09T10:00:00Z' }, { id: 'q2', mine: false, status: 'open', text: 'ب' }, { id: 'q3', mine: true, status: 'closed', text: 'ج' }] };
  it('النقطة: قبِل الخبير، أو ما ينتظر في أسئلة الفريق (pendingPeers نفسه)', () => {
    expect(consultDot({ experts, peers })).toEqual({ fresh: 1, waiting: 2, dot: true });
    expect(consultDot({})).toEqual({ fresh: 0, waiting: 0, dot: false });
    expect(consultDot({ experts: { success: false }, peers: { success: false } }).dot).toBe(false);
  });
  it('«ردّ جديد» أولًا، وحالة الطلب كما يراها المشارك، والمغلق لا يظهر، وآخر رد للمساعد', () => {
    const guide = { success: true, messages: [{ id: 1, role: 'user', body: 'س' }, { id: 2, role: 'assistant', body: 'ج', created_at: '2026-12-08T10:00:00Z' }] };
    const all = followUps({ experts, peers, guide }, 10, Date.parse('2026-12-10T10:00:00Z'));
    expect(all.filter((x) => x.fresh).map((x) => x.key)).toEqual(['xr1', 'pq1']);
    expect(all.slice(0, 2).every((x) => x.fresh)).toBe(true);
    expect(all.find((x) => x.key === 'xr2')).toMatchObject({ status: 'قيد الإسناد', title: 'مرشد' });
    expect(all.find((x) => x.key === 'xr3').status).toBe('لدى فريق البرنامج');
    expect(all.some((x) => x.key === 'pq3')).toBe(false);
    expect(all.at(-1)).toMatchObject({ kind: 'ai', text: 'ج' });
    expect(followUps({ experts, peers, guide })).toHaveLength(3);
    expect(followUps({})).toEqual([]);
  });
  it('المعدود العربي في الحد وما ينتظر', () => {
    expect(leftAr(8)).toBe('بقي لك 8 أسئلة اليوم');
    expect(leftAr(1)).toBe('بقي لك سؤال واحد اليوم');
    expect(leftAr(2)).toBe('بقي لك سؤالان اليوم');
    expect(leftAr(12)).toBe('بقي لك 12 سؤالًا اليوم');
    expect([0, 1, 2, 5, 11].map(waitingAr)).toEqual(['', 'سؤال واحد ينتظرك', 'سؤالان ينتظرانك', '5 أسئلة تنتظرك', '11 سؤالًا ينتظرك']);
  });
  it('الوقت المختصر', () => {
    const now = Date.parse('2026-12-10T12:00:00');
    expect(whenShort(Date.parse('2026-12-10T08:00:00'), now)).toBe('اليوم');
    expect(whenShort(Date.parse('2026-12-09T08:00:00'), now)).toBe('أمس');
    expect(whenShort(0, now)).toBe('');
  });
});

describe('بطاقة المساعد', () => {
  const ok = { gate: { ok: true }, left: { day: 8, month: 30 } };
  it('مفتوح: فوري وما بقي اليوم', () => expect(aiCard({ ai: true, state: ok })).toEqual({ kind: 'open', message: 'بقي لك 8 أسئلة اليوم' }));
  it('مخفي: لم يُفعَّل، أو حساب العرض، أو قبل وصول البوابة، أو سبب عام', () => {
    expect(aiCard({ ai: false, state: ok }).kind).toBe('hidden');
    expect(aiCard({ ai: true, demo: true, state: ok }).kind).toBe('hidden');
    expect(aiCard({ ai: true }).kind).toBe('hidden');
    expect(aiCard({ ai: true, state: { gate: { ok: false, reason: 'policy' } } }).kind).toBe('hidden');
  });
  it('سبب يعالجه المشارك (الموافقة أو البداية): سطر السبب', () => {
    expect(aiCard({ ai: true, state: { gate: { ok: false, reason: 'start', message: 'ابدأ' } } })).toEqual({ kind: 'line', message: 'ابدأ' });
  });
  it('بلغ حد اليوم أو الشهر: تتجه إلى الخبير', () => {
    expect(aiCard({ ai: true, state: { gate: { ok: true }, left: { day: 0, month: 4 } } })).toEqual({ kind: 'spent', message: CONSULT_TEXT.ai.spent_day });
    expect(aiCard({ ai: true, state: { gate: { ok: true }, left: { day: 3, month: 0 } } })).toEqual({ kind: 'spent', message: CONSULT_TEXT.ai.spent_month });
  });
});

describe('المصدر الواحد والشكل', () => {
  const src = read('leaders-app/src/screens/ConsultLauncher.jsx');
  it('يعيد استعمال الدرج والمكونات القائمة، ولا نقطة نهاية جديدة', () => {
    expect(src).toMatch(/<GuideDrawer /);
    for (const c of ['<GuideChat', '<ChooseExpert', '<PeerRequests']) expect(src).toContain(c);
    const actions = [...src.matchAll(/call\('([a-z.-]+)'/g)].map((m) => m[1]);
    expect([...new Set(actions)].sort()).toEqual(['guide.state']);
    expect([...src.matchAll(/watchCall\('([a-z.-]+)'/g)].map((m) => m[1]).sort()).toEqual(['experts.suggest', 'guide.state', 'peer.list']);
    expect(src).not.toMatch(/'(guide\.ask|experts\.choose|peer\.ask)'/);
    expect(read('leaders-app/src/screens/Guidance.jsx')).toMatch(/<GuideDrawer open=\{open\}/);
  });
  it('اللسان والحبة بوصف وحالة فتح، والدرج باسم ثابت', () => {
    expect(src.match(/aria-expanded=\{open\}/g)).toHaveLength(2);
    expect(src.match(/aria-haspopup="dialog"/g)).toHaveLength(2);
    expect(src).toMatch(/className="cs-drawer" aria-label=\{T\.name\}/);
  });
  it('CSS: طرف السطر، وورقة سفلية مع شريط التنقل، وحركة تحترم تقليلها، وبلا تباعد حروف', () => {
    const css = read('leaders-app/src/styles.css');
    const block = css.slice(css.indexOf('/* ══ «استشارة»'), css.indexOf(':root[data-theme="dark"] .cs-item.fresh'));
    expect(block).toMatch(/\.cs-tab \{\s*position: fixed; inset-inline-end: 0;/);
    expect(block).toMatch(/@media \(max-width: 759px\) \{\s*\.cs-tab \{ display: none; \}/);
    expect(block).toMatch(/\.gd-drawer\.cs-drawer \{ margin: auto 0 0;/);
    expect(block).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.cs-drawer\[open\]/);
    expect(block).not.toContain('letter-spacing');
  });
});

describe('م2: openConsult يفتح المدخل الواحد من كل مدخل بسياقه', () => {
  it('بلا مدخل مركّب: false، فيبقى المدخل القديم يعمل (لا يُحذف ما يعمل قبل بديله)', () => {
    expect(consultReady()).toBe(false);
    expect(openConsult({ context: askContext({ chapterTitle: 'س' }) })).toBe(false);
  });
  it('نسخة واحدة: الثانية لا تُربط، وفك الأولى يحرر الموضع', () => {
    const got = [];
    const a = (o) => got.push(['a', o]);
    const offA = bindConsult(a);
    expect(typeof offA).toBe('function');
    expect(bindConsult(() => {})).toBeNull();
    expect(openConsult({ context: fieldContext('هيكل تجزئة العمل', 'الهدف الأعلى'), path: 'ai' })).toBe(true);
    expect(got[0][1]).toEqual({ path: 'ai', context: expect.objectContaining({ key: 'entry', from: 'field', label: 'هيكل تجزئة العمل · الهدف الأعلى', prefill: 'في فصل «هيكل تجزئة العمل»، حقل «الهدف الأعلى»: ', guide: 'capstone', expert: 'capstone', need: false }) });
    // بلا سياق: سياق الشاشة الحالية، وطريق غير معروف يعود إلى البداية
    openConsult({ path: 'x' });
    expect(got[1][1]).toEqual({ context: null, path: 'home' });
    offA();
    expect(consultReady()).toBe(false);
    const offB = bindConsult(() => {});
    expect(typeof offB).toBe('function');
    offB();
  });
  it('فصل الوثيقة (بطاقة التعثر وفحص ونموذج الفصل): نص «عندي سؤال هنا» نفسه ونوع الحاجة', () => {
    expect(askContext({ chapterTitle: 'الموارد والتكلفة', detail: 'التكلفة ضمن الموازنة', dimension: 'milestone' })).toEqual({
      from: 'stuck', label: 'الموارد والتكلفة · التكلفة ضمن الموازنة', prefill: 'فصل «الموارد والتكلفة» في وثيقة مبادرتي (التكلفة ضمن الموازنة). سؤالي: ',
      guide: 'capstone', expert: 'capstone', dimension: 'milestone', need: true,
    });
    expect(askContext({ chapterTitle: 'سجل المخاطر', from: 'model' })).toMatchObject({ from: 'model', label: 'الفصل · سجل المخاطر', prefill: 'فصل «سجل المخاطر» في وثيقة مبادرتي. سؤالي: ' });
  });
  it('المتابعة: ما يحتاجه القائد أول طلبه إلى خبير أثناء التنفيذ', () => {
    expect(trackingContext('مراجعة مؤشر الرضا')).toEqual({ from: 'tracking', label: CONSULT_TEXT.entry.support, prefill: 'مراجعة مؤشر الرضا ', guide: 'program', expert: 'tracking' });
    expect(trackingContext('')).toMatchObject({ label: CONSULT_TEXT.entry.follow, prefill: '' });
  });
  it('السياق في شكل اختيارات «تغيير» نفسها، وبلا اسم لا سياق', () => {
    expect(entryChoice(trackingContext('x'))).toEqual({ key: 'entry', from: 'tracking', label: CONSULT_TEXT.entry.support, prefill: 'x ', guide: 'program', expert: 'tracking', chapterId: null, dimension: '', need: false });
    expect(entryChoice({ from: 'x' })).toBeNull();
    expect(Object.keys(entryChoice(trackingContext('x')))).toEqual(expect.arrayContaining(Object.keys(consultChoices('home')[0])));
  });
});

describe('م2: المداخل القائمة تنادي openConsult، والقديم بديل حين لا يُركَّب المدخل', () => {
  const src = (f) => read(`leaders-app/src/screens/${f}`);
  it('مبادرتي: زر الرأس وبطاقة التعثر والفحوص والحقل', () => {
    const cp = src('Capstone.jsx');
    expect(cp).toMatch(/const askAbout = \(a\) => \{ if \(!openConsult\(\{ context: askContext\(a\) \}\)\) setAsk\(a\); \}/);
    expect(cp.match(/onClick=\{\(\) => askAbout\(/g)).toHaveLength(2);
    expect(cp).toMatch(/open: \(text, at\) => \{ if \(!openConsult\(\{ context: fieldContext\(at\?\.chapter, at\?\.field\), path: 'ai' \}\)\) setAsst\(\{ text \}\); \}/);
    expect(read('leaders-app/src/screens/Assistant.jsx')).toContain('a.open(fieldQuestion(chapter, field), { chapter, field })');
  });
  it('النماذج والمتابعة و«رحلتي»: زر يفتح المدخل، والمضمّن القديم خلف !consultOn', () => {
    const md = src('Models.jsx');
    expect(md).toMatch(/openConsult\(\{ context: askContext\(\{ chapterTitle: m\.title_ar, dimension: m\.dimension, from: 'model' \}\) \}\)/);
    expect(md).toMatch(/!consultOn && \(asking[\s\S]{0,20}<AskExpert/);
    const tr = src('Tracking.jsx');
    expect(tr).toMatch(/openConsult\(\{ context: trackingContext\(d\.current\?\.support\) \}\)/);
    expect(tr).toMatch(/\) : <ChooseExpert context="tracking"/);
    const jr = src('Journey.jsx');
    expect(jr).toMatch(/if \(!on \|\| tour\) return <Fold id="guidance"/);
    expect(jr).toContain('tour={!!me.participant?.is_demo}');
    expect(jr).toMatch(/<RowLink title=\{CONSULT_TEXT\.entry\.button\} value=\{news\} aria-haspopup="dialog" data-consult-entry="journey" onClick=\{\(\) => openConsult\(\)\}/);
  });
  it('الاسم الواحد «استشارة» من labels.js، وطريق الخبير يعيد اختيار نوع الحاجة القائم', () => {
    expect(CONSULT_TEXT.entry.button).toBe(CONSULT_TEXT.name);
    expect(CONSULT_TEXT.entry.go.startsWith(CONSULT_TEXT.name)).toBe(true);
    const l = src('ConsultLauncher.jsx');
    expect(l).toContain('<NeedPicker value={need} onChange={setNeed} />');
    expect(l).toMatch(/bindConsult\(/);
    expect(l).toContain('if (!owner) return null;');
    // لا إرسال تلقائي: المدخل لا ينادي نقاط الإرسال، والسياق يُملأ في النص وحده
    expect(l).not.toMatch(/'(guide\.ask|experts\.choose|peer\.ask)'/);
  });
});
