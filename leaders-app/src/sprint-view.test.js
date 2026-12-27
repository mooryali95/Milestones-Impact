// رحلة السبرنتات كما يراها المشارك: الحساب الصرف (sprint-view.js) على رحلة يبنيها المحرك الحقيقي من المحتوى المحفوظ
// (e2e/support/sprint-scene.js)، ومعه ما يقرأ الموضع نفسه: الخريطة والتذكير والتوجيه.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COHORT, moments, program, scene, TRACKS } from '../../e2e/support/sprint-scene.js';
import { currentStages, handedIn as handedInMap, journeyMap, stageNow } from '../../supabase/functions/leaders-api/journey-map.js';
import { nudgeFor } from '../../supabase/functions/leaders-api/nudge.js';
import { TRACK_KEYS } from '../../supabase/functions/leaders-api/sprint.js';
import { holdLine, opensLine } from './journey-copy.js';
import { pathOf } from './screens/Paywall.jsx';
import {
  aboutAr, closingDay, readTarget, timeLeft, afterThis, APPLY_DAYS_MIN, applyNow, applyWindow, completionMoment, COUNT_LATER_AR, handedIn, isSprintJourney, itemState, nextIn, shownItemId, sprintItems, sprintMap, sprintNext, sprintNo, sprintNow, sprintOf, sprintSteps,
  STEPS, stepAction, stepOf, unitOf, waitingOn, weekLine,
} from './sprint-view.js';

const def = program();
// برنامج يشترط اعتماد المستشار لكل وثيقة: ما سُلّم فيه ينتظر ولا يكتمل
const strict = { ...def, requirements: def.requirements.map((r) => (r.kind === 'model' ? { ...r, config: { ...r.config, accept: 'reviewed' } } : r)) };
const M = Object.fromEntries(Object.values(TRACKS).map((t) => [t, moments(t, def)]));
const at = (sc, approved = true) => sprintNow(sc.journey, { approved, now: sc.now });
const sprints = (sc) => sc.journey.filter((s) => s.sprint);
const gate = (r) => ['profile', 'assessment', 'approval'].includes(r.stage_key);

describe('زر القراءة والزمن الباقي', () => {
  const sc = M[TRACKS.four].first;
  const lead = at(sc).lead;
  const item = sprintItems(lead).find((i) => i.activity?.type === 'reading');
  const withState = (f) => ({ ...item, activity: { ...item.activity, chapters: item.activity.chapters.map((c, n) => ({ ...c, ...f(n) })) } });
  it('يفتح أول باب لم يُقرأ من هذا السبرنت، وما بدأه يسبق', () => {
    const ids = item.activity.chapters.map((c) => String(c.id));
    expect(ids.length).toBeGreaterThan(2);
    expect(readTarget(lead, item)).toEqual({ ids, start: ids[0], from: lead.title_ar, via: 'sprint' });
    expect(readTarget(lead, withState((n) => (n === 0 ? { state: 'read', quiz: true } : {}))).start).toBe(ids[1]);
    // قرأه وبقي اختباره: لم يتمه
    expect(readTarget(lead, withState((n) => (n === 0 ? { state: 'read', quiz: false } : {}))).start).toBe(ids[0]);
    expect(readTarget(lead, withState((n) => (n === 2 ? { state: 'partial', pct: 30 } : {}))).start).toBe(ids[2]);
    expect(readTarget(lead, { kind: 'model' })).toBeNull();
  });
  it('«نحو» بتقريب يقرؤه الإنسان', () => {
    expect([3, 24, 57, 60, 88, 118, 152, 215, 660].map(aboutAr)).toEqual(['5 دقائق', '25 دقيقة', '55 دقيقة', 'ساعة', 'ساعة ونصف', 'ساعتين', 'ساعتين ونصف', '3 ساعات ونصف', '11 ساعة']);
  });
  it('الباقي من حمل مساره على ما لم ينجزه، ولا سطر بلا تقدير أو بعد التسليم', () => {
    const load = { read: Object.fromEntries(item.activity.chapters.map((c) => [c.id, 10])), write: Object.fromEntries(sprintItems(lead).filter((i) => i.activity?.type === 'model').map((i) => [i.activity.model_key, 30])) };
    const n = item.activity.chapters.length, w = Object.keys(load.write).length;
    expect(timeLeft(lead, load, sc.now)).toBe(`بقي لك في «${lead.title_ar}»: القراءة نحو ${aboutAr(n * 10)}، والكتابة نحو ${aboutAr(w * 30)}، عدا الجلسات.`);
    expect(timeLeft(lead, null, sc.now)).toBe('');
    expect(timeLeft(sprints(M[TRACKS.four].done)[0], load, sc.now)).toBe('');
  });
});

describe('يوم الختام: موعد واحد وفعل واحد', () => {
  const c = M[TRACKS.four].closing;
  const here = at(c);
  const patch = (f) => ({ ...here, lead: { ...here.lead, items: here.lead.items.map((i) => (i.activity?.type === 'workshop' ? { ...i, activity: { ...i.activity, sessions: i.activity.sessions.map((s) => ({ ...s, ...f })) } } : i)) } });
  it('حالاته من الجلسة نفسها', () => {
    expect(closingDay(here, c.now)).toMatchObject({ state: 'open', attended: false, session: { verify: 'qr' } });
    expect(closingDay(patch({ attended: true }), c.now)).toMatchObject({ state: 'open', attended: true });
    expect(closingDay(patch({ open: false }), new Date(c.now.getTime() - 864e5)).state).toBe('before');
    expect(closingDay(patch({ open: false }), new Date(c.now.getTime() + 864e5)).state).toBe('after');
    expect(closingDay(patch({ starts_at: null, ends_at: null, open: false }), c.now).state).toBe('undated');
  });
  it('لا يظهر في سبرنت ولا في مرحلة بلا جلسة', () => {
    expect(closingDay(at(M[TRACKS.four].first), c.now)).toBeNull();
    expect(closingDay({ kind: 'stage', lead: { items: [{ kind: 'upload' }] } }, c.now)).toBeNull();
  });
});

describe('الرقم الواحد «سبرنت 2 من 5»', () => {
  it.each([[TRACKS.three, 3], [TRACKS.four, 4], [TRACKS.five, 5]])('%s: العدد مما يتلقاه (%i)، والأول يقود في أسبوعه', (t, of) => {
    const here = at(M[t].first);
    expect(here.kind).toBe('sprint');
    expect(sprintOf(here.lead)).toBe(`سبرنت 1 من ${of}`);
    expect(sprints(M[t].first).map((s) => s.sprint.n)).toEqual(Array.from({ length: of }, (_, i) => i + 1));
  });
  it('كل مسار من السبعة والعشرين: خطوة تالية، وخطوات كلها فيها بنود، وعقدة واحدة «أنت هنا»', () => {
    for (const t of TRACK_KEYS) {
      const sc = scene({ track: t, today: '2027-01-04', done: gate, def });
      const here = at(sc);
      expect(here.lead?.sprint?.n, t).toBe(1);
      expect(nextIn(here, sc.now), t).toBeTruthy();
      for (const s of sprints(sc)) for (const x of sprintSteps(s, { now: sc.now })) { expect(x.items.length, `${t} ${s.key}`).toBeGreaterThan(0); expect(x.line, `${t} ${s.key} ${x.key}`).toBeTruthy(); }
      const map = sprintMap(sc.journey, { now: sc.now });
      expect(map.filter((n) => n.state === 'current'), t).toHaveLength(1);
      expect(map.filter((n) => n.kind === 'sprint'), t).toHaveLength(here.lead.sprint.of);
    }
  });
  it('الوحدة من البرنامج: «دورة» في الرقم والخريطة، والصيغة تتبعها', () => {
    const m = moments(TRACKS.four, program({ unit: 'دورة' }));
    expect(unitOf(m.first.journey)).toBe('دورة');
    expect(sprintOf(at(m.first).lead)).toBe('دورة 1 من 4');
    const map = sprintMap(m.two.journey, { now: m.two.now });
    expect(map.filter((n) => n.no).map((n) => n.no)).toEqual(['دورة 1', 'دورة 2', 'دورة 3', 'دورة 4']);
    expect(map.find((n) => n.state === 'open').sub).toBe('مفتوحة لك الآن');
    expect(JSON.stringify([map, completionMoment(m.done.journey, { now: m.done.now }), opensLine(sprints(m.first)[1], m.first.now)])).not.toContain('سبرنت');
  });
  it('رحلة بلا سبرنتات لا تدخل هنا', () => {
    expect(isSprintJourney([{ key: 'a', items: [] }])).toBe(false);
    expect(isSprintJourney(undefined)).toBe(false);
  });
});

describe('قبل الاعتماد لا يُعرض رقم ولا عدد', () => {
  it.each(Object.values(TRACKS))('%s', (t) => {
    const sc = M[t].before;
    expect(at(sc, false)).toEqual({ kind: 'before', lead: null, others: [], waiting: false });
    const map = sprintMap(sc.journey, { approved: false, now: sc.now });
    expect(map.filter((n) => n.no)).toEqual([]);
    expect(map.filter((n) => n.kind === 'later').map((n) => n.title)).toEqual([COUNT_LATER_AR]);
    expect(JSON.stringify(map)).not.toMatch(/من \d/);
    expect(sprintOf(sprints(sc)[0], false)).toBe('');
    expect(completionMoment(sc.journey, { approved: false, now: sc.now })).toBeNull();
  });
});

describe('الخطوات الخمس من أنواع البنود', () => {
  it('كل نوع في خطوته، والمجهول يُطبَّق', () => {
    expect(STEPS.map((s) => s.title)).toEqual(['اقرأ', 'احضر', 'تدرّب', 'طبّق', 'راجع']);
    const of = (kind) => stepOf({ kind });
    expect(['reading', 'video', 'curriculum'].map(of)).toEqual(['read', 'read', 'read']);
    expect(['workshop', 'meeting'].map(of)).toEqual(['attend', 'attend']);
    expect(of('lab')).toBe('practice');
    expect(['model', 'capstone', 'upload', 'check', 'form', 'survey'].map(of)).toEqual(Array(6).fill('apply'));
    expect(of('coaching')).toBe('review');
    expect(of('نوع جديد')).toBe('apply');
  });
  it('خطوة بلا بنود لا تظهر', () => {
    const s = { ...sprints(M[TRACKS.four].first)[0] };
    s.items = s.items.filter((i) => i.kind !== 'lab');
    expect(sprintSteps(s, { now: M[TRACKS.four].first.now }).map((x) => x.key)).toEqual(['read', 'attend', 'apply', 'review']);
  });
  it('ما انطوى من سبرنت لا يتلقاه يندمج في «اقرأ» بندًا واحدًا، بمجموع أبوابه', () => {
    let seen = 0;
    for (const t of TRACK_KEYS) for (const s of sprints(scene({ track: t, today: '2027-01-04', done: gate, def }))) {
      const reads = s.items.filter((i) => i.kind === 'reading' && i.required !== false);
      const shown = sprintItems(s).filter((i) => i.kind === 'reading' && i.required !== false);
      expect(shown.length, `${t} ${s.key}`).toBeLessThanOrEqual(1);
      if (reads.length < 2) continue;
      seen += 1;
      expect(shown[0].activity.total).toBe(reads.reduce((n, i) => n + i.activity.total, 0));
      expect(new Set(shown[0].activity.chapters.map((c) => c.id)).size).toBe(shown[0].activity.chapters.length);
      for (const r of reads) expect(shownItemId(s, r.id)).toBe(shown[0].id);
    }
    expect(seen).toBeGreaterThan(0);
  });
  it('المدمجة لا تكتمل باكتمال بعضها', () => {
    const read = (id, status) => ({ id, kind: 'reading', status, required: true, activity: { type: 'reading', count: status === 'done' ? 1 : 0, total: 1, done: status === 'done', chapters: [{ id: `c${id}` }] } });
    const [x] = sprintItems({ items: [read('a', 'done'), read('b', 'pending')] });
    expect([x.status, x.activity.count, x.activity.total, x.activity.done]).toEqual(['pending', 1, 2, false]);
  });
});

describe('هذا الأسبوع: خطوة واحدة', () => {
  it('أول أسبوع: القراءة، وموعدها خميس الأسبوع', () => {
    const sc = M[TRACKS.four].first;
    const n = nextIn(at(sc), sc.now);
    expect(stepAction(n.item)).toEqual({ label: 'ابدأ القراءة', target: 'book' });
    expect(weekLine(n.stage, sc.now)).toBe('هذا الأسبوع، حتى الخميس 7 يناير');
  });
  it('بعد نافذة السبرنت لا موعد ولا لوم', () => {
    const sc = M[TRACKS.four].two;
    expect(weekLine(at(sc).lead, sc.now)).toBe('هذا الأسبوع');
  });
  it('المعاد بملاحظة يسبق غيره', () => {
    const s = structuredClone(sprints(M[TRACKS.four].first)[0]);
    const doc = s.items.find((i) => i.kind === 'model');
    doc.status = 'returned';
    expect(sprintNext(s, M[TRACKS.four].first.now).id).toBe(doc.id);
    expect(stepAction(doc).label).toBe(`عدّل «${doc.title_ar}»`);
  });
  it('ما بعدها: اسم التالي ويوم فتحه', () => {
    const sc = M[TRACKS.four].first;
    expect(afterThis(sc.journey, at(sc).lead, sc.now)).toMatchObject({ title: 'سبرنت 2، البناء', when: 'الأحد 17 يناير' });
  });
});

describe('سبرنتان مفتوحان معًا', () => {
  it.each(Object.values(TRACKS))('%s: الأقدم يقود، والثاني مفتوح لا متأخر', (t) => {
    const sc = M[t].two;
    const here = at(sc);
    expect(here.lead.sprint.n).toBe(1);
    expect(here.others.map((s) => s.sprint.n)).toEqual([2]);
    const map = sprintMap(sc.journey, { now: sc.now });
    expect(map.filter((n) => n.kind === 'sprint').slice(0, 2).map((n) => [n.state, n.sub])).toEqual([['current', 'أنت هنا'], ['open', 'مفتوح لك الآن']]);
    expect(JSON.stringify([map, sprintSteps(here.lead, { now: sc.now }).map((x) => x.line)])).not.toMatch(/متأخر|تأخر|فات/);
  });
  it('سلّم كل الأول وينتظر مستشاره: الثاني يقود، والخريطة والتذكير والتوجيه معه', () => {
    const w = M[TRACKS.four].two.windows;
    const [k1, k2] = M[TRACKS.four].two.keys;
    const today = new Date(new Date(`${w[k2].from}T07:00:00Z`).getTime() + 864e5).toISOString();
    const sc = scene({ track: TRACKS.four, today, done: (r, n) => gate(r) || n === 1, pending: (r) => r.kind === 'model', def: strict });
    const first = sc.journey.find((s) => s.key === k1);
    expect([first.status, handedIn(first, sc.now)]).toEqual(['active', true]);
    expect(waitingOn(first, sc.now).review.length).toBeGreaterThan(0);
    expect(at(sc).lead.key).toBe(k2);
    expect(currentStages(sc.journey, sc.now).stage.key).toBe(k2);
    const n = nudgeFor({ p: { status: 'enrolled', email: 'a@example.com', created_at: '2027-01-01' }, journey: sc.journey, progress: 20, now: sc.now });
    expect(n).toMatchObject({ ok: true, key: `stage:${k2}` });
    expect(n.text).toContain('أنت في سبرنت «البناء»');
    // النص يعاينه منسق الجهة، والعدد يدل على المستوى فلا يُذكر
    expect(n.text).not.toMatch(/سبرنت \d|من \d+ /);
  });
  it('سلّم كل ما فُتح له ولم يُفتح ما بعده: ينتظر، ولا يُذكَّر بشيء', () => {
    const w = M[TRACKS.four].two.windows, [k1] = M[TRACKS.four].two.keys;
    const sc = scene({ track: TRACKS.four, today: w[k1].to, done: (r, n) => gate(r) || n === 1, pending: (r) => r.kind === 'model', def: strict });
    expect(at(sc)).toMatchObject({ kind: 'sprint', waiting: true });
    expect(currentStages(sc.journey, sc.now).stage.key).toBe(k1);
    expect(nudgeFor({ p: { status: 'enrolled', email: 'a@example.com' }, journey: sc.journey, now: sc.now })).toMatchObject({ ok: false, why: 'nothing' });
  });
});

describe('القفل: يُفتح بتاريخه أو حين يكمل ما قبله', () => {
  it('السطر نفسه في السبرنت وفي سبب القفل', () => {
    const sc = M[TRACKS.four].first;
    const locked = sprints(sc)[1];
    expect(locked.lock).toMatchObject({ sprint: true, date: '2027-01-17' });
    expect(opensLine(locked, sc.now)).toBe('يُفتح يوم الأحد 17 يناير');
    expect(JSON.stringify(holdLine(locked, sc.journey, sc.now))).toContain('الأحد 17 يناير');
  });
});

describe('لحظة الإتمام', () => {
  it.each(Object.values(TRACKS))('%s: ما أنجزه، وما يُفتح بعده', (t) => {
    const sc = M[t].done;
    const m = completionMoment(sc.journey, { now: sc.now });
    expect(m.title).toBe('أتممت «الجدوى»');
    expect(m.facts.length).toBe(3);
    expect(m.next.stage.sprint.n).toBe(2);
    expect(m.nextLine).toBeTruthy();
  });
  it('لا لحظة قبل الإتمام، ولا فوق عمل باقٍ، ولا بعد أن بدأ التالي', () => {
    const { first, two, done } = M[TRACKS.four];
    expect(completionMoment(first.journey, { now: first.now })).toBeNull();
    expect(completionMoment(two.journey, { now: two.now })).toBeNull();
    const j = structuredClone(done.journey);
    j.filter((s) => s.sprint)[1].items.find((i) => i.kind === 'model').status = 'submitted';
    expect(completionMoment(j, { now: done.now })).toBeNull();
  });
  it('ما بقي عند المستشار يُذكر ولا يؤخر', () => {
    const sc = M[TRACKS.four].done;
    const p = scene({ track: TRACKS.four, today: sc.now.toISOString(), done: (r, n) => gate(r) || n === 1, pending: (r) => r.kind === 'model', def });
    expect(completionMoment(p.journey, { now: p.now }).note).toBe('ملاحظات مستشارك تصلك هنا، ولا تؤخر ما بعدها.');
  });
  it('يوم الختام: السبرنتات كلها مكتملة، وهو موضعه', () => {
    const sc = M[TRACKS.five].closing;
    expect(at(sc)).toMatchObject({ kind: 'stage', lead: { title_ar: 'يوم الختام' } });
    expect(sprintMap(sc.journey, { now: sc.now }).filter((n) => n.kind === 'sprint').every((n) => n.state === 'done')).toBe(true);
  });
});

describe('الموضع نفسه خارج شاشة المشارك', () => {
  const person = (id, track, done = gate) => { const sc = scene({ track, today: '2027-01-04', done, def }); return { id, name: id, status: 'enrolled', journey: sc.journey, created_at: '2027-01-01' }; };
  const all = def.stages.filter((s) => s.rules?.sprint);
  it('الخريطة تعد السبرنت لمن يتلقاه وحده، فلا يُحسب متجاوزًا لما لا يخصه', () => {
    const three = person('three', TRACKS.three, () => true), five = person('five', TRACKS.five);
    const map = journeyMap({ stages: def.stages, people: [three, five], cohort: COHORT, today: new Date('2027-01-04T07:00:00Z') });
    for (const s of all) {
      const row = map.stages.find((x) => x.key === s.key);
      const got = [three, five].filter((p) => p.journey.some((x) => x.key === s.key)).length;
      expect(row.of, s.key).toBe(got);
      expect(row.done + row.here, s.key).toBeLessThanOrEqual(got);
    }
    expect(map.stages.filter((x) => 'of' in x && !x.service)).toHaveLength(all.length);
  });
  it('ما يصل الجهة من الموضع اسم السبرنت بلا رقمه وعدده', () => {
    const now = stageNow(person('x', TRACKS.five).journey);
    expect(now.stage).toBe('الجدوى');
    expect(JSON.stringify(now)).not.toMatch(/\d/);
  });
  it('قاعدة التسليم واحدة للمشارك والخريطة', () => expect(handedIn).toBe(handedInMap));
  it('صفحة الاشتراك تسمي السبرنتات بوحدتها', () => {
    expect(pathOf(M[TRACKS.three].first.journey).sprints).toEqual({ unit: 'سبرنت', titles: sprints(M[TRACKS.three].first).map((s) => s.title_ar) });
    expect(pathOf([{ key: 'a', title_ar: 'أ', items: [] }])).not.toHaveProperty('sprints');
  });
  it('حالة البند: موعد قادم لا يُطلب، وجلسة مفتوحة الآن تُطلب', () => {
    const now = new Date('2027-01-05T09:00:00Z');
    const ws = (s) => ({ kind: 'workshop', status: 'pending', activity: { type: 'workshop', sessions: [s] } });
    expect(itemState(ws({ ends_at: '2027-01-06T09:00:00Z' }), now)).toBe('event');
    expect(itemState(ws({ open: true, ends_at: '2027-01-05T12:00:00Z' }), now)).toBe('todo');
    expect(itemState(ws({ ends_at: '2027-01-04T09:00:00Z' }), now)).toBe('wait');
  });
});

describe('الأنماط لا تصطدم بغيرها', () => {
  // spine.css تعرّف .sp-bar و.sp-top وتُحمَّل بعد زيارة المبادرة، فلو تشارك الاسمان لانكسر الرأس عند العودة إلى الرحلة
  it('أصناف رحلة السبرنتات (.spr-) لا يعرّفها ملف آخر، ولا يعرّف ملفها صنفًا عامًا', () => {
    const dir = 'leaders-app/src';
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.css') && x !== 'sprint.css')) expect(readFileSync(`${dir}/${f}`, 'utf8'), f).not.toMatch(/\.spr-/);
    const css = readFileSync(`${dir}/sprint.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((x) => x && !x.startsWith('@') && !/^(from|to|\d+%)/.test(x));
    for (const x of selectors) if (!/^:root(\[data-theme="dark"\])?$/.test(x)) expect(x).toContain('.spr-');
  });
});

describe('اليوم الحي في الشاشة', () => {
  const now = new Date('2027-01-20T09:00:00Z');
  const day = (over) => ({ id: 'w', kind: 'workshop', title_ar: 'اليوم الحي', status: 'pending', required: true, activity: { type: 'workshop', sessions: [{ starts_at: '2027-01-20T08:00:00Z', ends_at: '2027-01-20T12:00:00Z', attended: false, ...over }] } });
  const doc = { id: 'm', kind: 'model', title_ar: 'بطاقة', status: 'pending', required: true, activity: { type: 'model', model_key: 'x' } };
  const sp = (n, items, x = {}) => ({ key: `s${n}`, title_ar: `س${n}`, status: 'active', phase: 'qualification', sprint: { n, of: 2, unit: 'سبرنت' }, items, ...x });
  it('الجلسة المفتوحة الآن تقود قبل عمل سبرنت أقدم، ويوم الختام كذلك', () => {
    const j = [sp(1, [doc]), sp(2, [day({ open: true })])];
    expect(nextIn(sprintNow(j, { now }), now).item.id).toBe('w');
    const c = [sp(1, [doc]), { key: 'closing', title_ar: 'الختام', status: 'active', phase: 'qualification', items: [day({ open: true })] }];
    expect(sprintNow(c, { now })).toMatchObject({ kind: 'stage', lead: { key: 'closing' } });
    expect(nextIn(sprintNow([sp(1, [doc]), sp(2, [day({})])], { now }), now).item.id).toBe('m');
  });
  it('يوم انقضى بلا حضور مسجَّل: لا يُقال «أتممت» ولا «يكتمل من غيرك»', () => {
    const j = [sp(1, [{ ...doc, status: 'done' }, day({ starts_at: '2027-01-10T08:00:00Z', ends_at: '2027-01-10T12:00:00Z' })])];
    expect(waitingOn(j[0], now)).toEqual({ booked: [], review: [], wait: [], day: ['اليوم الحي'] });
    const m = completionMoment(j, { now });
    expect(m.title).toBe('سلّمت ما عليك في «س1»');
    expect(m.note).toContain('لم يُسجَّل حضورك بعد');
  });
});

describe('جلسة توجيه بلا رابط حجز ولا موعد: ينتظرها المشارك ولا تحبس ما بعدها', () => {
  const now = new Date('2027-01-20T09:00:00Z');
  const coach = (activity = {}, x = {}) => ({ id: 'c', kind: 'coaching', title_ar: 'جلسة مع مستشارك', status: 'pending', required: true, activity: { type: 'coaching', can_book: true, book_url: null, instant: false, sessions: [], count: 0, total: 1, ...activity }, ...x });
  const doc = (o = {}) => ({ id: 'm', kind: 'model', title_ar: 'بطاقة', status: 'pending', required: true, activity: { type: 'model', model_key: 'x' }, ...o });
  const sp = (n, items, x = {}) => ({ key: `s${n}`, title_ar: `س${n}`, status: 'active', phase: 'qualification', sprint: { n, of: 2, unit: 'سبرنت' }, items, ...x });
  it('حالة البند من طريق الحجز: الرابط والغرفة والموعد القائم، في رحلة المشارك وقراءة الخادم معًا', () => {
    expect(itemState(coach(), now)).toBe('wait');
    expect(itemState(coach({ book_url: 'https://cal.com/x' }), now)).toBe('todo');
    expect(itemState(coach({ instant: true }), now)).toBe('todo');
    expect(itemState(coach({ sessions: [{ status: 'booked', awaiting: false }] }), now)).toBe('event');
    expect(itemState(coach({ sessions: [{ status: 'booked', awaiting: true }] }), now)).toBe('wait');
    expect(itemState(coach({ sessions: [{ status: 'cancelled' }] }), now)).toBe('wait');
    const server = (config) => { const i = coach({}, { config }); delete i.activity.book_url; delete i.activity.instant; return i; };
    expect(itemState(server({}), now)).toBe('wait');
    expect(itemState(server({ booking_url: 'https://cal.com/x' }), now)).toBe('todo');
    expect(itemState(server({ instant_url: 'https://meet/x', instant_until: '2999-01-01T00:00:00Z' }), now)).toBe('todo');
    // بلا إعداد مقروء لا دليل، فيبقى على حاله
    expect(itemState(server(undefined), now)).toBe('todo');
  });
  it('الخطوة التالية تنتقل إلى عمل السبرنت التالي، وما سبق يُحسب مسلَّمًا', () => {
    const j = [sp(1, [doc({ status: 'done' }), coach()]), sp(2, [doc()])];
    expect(handedIn(j[0], now)).toBe(true);
    const here = sprintNow(j, { now });
    expect([here.lead.key, here.waiting]).toEqual(['s2', false]);
    expect(nextIn(here, now)).toMatchObject({ stage: { key: 's2' }, item: { id: 'm' } });
    expect(currentStages(j, now).stage.key).toBe('s2');
    // وفي السبرنت نفسه: عمله قبل جلسة لا يملك حجزها
    expect(sprintNext(sp(1, [coach(), doc()]), now).id).toBe('m');
    // وبرابط حجز تبقى خطوته كما كانت
    expect(nextIn(sprintNow([sp(1, [doc({ status: 'done' }), coach({ book_url: 'https://cal.com/x' })]), sp(2, [doc()])], { now }), now).item.id).toBe('c');
  });
  it('لم يبق إلا الانتظار: يُقال ما ينتظره ومن يحدده، ولا يُقال «أتممت»', () => {
    const j = [sp(1, [doc({ status: 'done' }), coach()], { sprint: { n: 1, of: 1, unit: 'سبرنت' } })];
    const here = sprintNow(j, { now });
    expect([here.lead.key, here.waiting, nextIn(here, now)]).toEqual(['s1', true, null]);
    expect(waitingOn(here.lead, now)).toEqual({ booked: [], review: [], wait: ['جلسة مع مستشارك (يحدد فريق البرنامج موعدها ويصلك)'], day: [] });
    expect(completionMoment(j, { now }).title).toBe('سلّمت ما عليك في «س1»');
  });
});

describe('نافذة التطبيق: من تنتهي سبرنتاته قبل الختام بأسبوع فأكثر', () => {
  const free = (t, day, done = (r, n) => gate(r) || n > 0) => scene({ track: t, today: day, done, def });
  const w0 = (t) => applyWindow(M[t].first.journey);
  it('مشتقة من تاريخي رحلته: الثلاثة تُرى لها أسابيع، والخمسة لا نافذة لها', () => {
    const w = w0(TRACKS.three);
    expect(w.days).toBeGreaterThanOrEqual(APPLY_DAYS_MIN);
    expect(w.last.sprint.n).toBe(3);
    expect(w.next.sprint).toBeFalsy();
    expect(w.from > w.last.window.to && w.to < w.next.window.from).toBe(true);
    expect(w0(TRACKS.five)).toBeNull();
    expect(applyWindow([])).toBeNull();
    const node = sprintMap(M[TRACKS.three].first.journey, { now: M[TRACKS.three].first.now }).find((n) => n.kind === 'apply');
    expect(node).toMatchObject({ title: 'نافذة التطبيق', state: 'next', stage: null });
    expect(sprintMap(M[TRACKS.five].first.journey, { now: M[TRACKS.five].first.now }).some((n) => n.kind === 'apply')).toBe(false);
    expect(sprintMap(M[TRACKS.three].before.journey, { approved: false, now: M[TRACKS.three].before.now }).some((n) => n.kind === 'apply')).toBe(false);
  });
  it('يدخلها حين يسلّم ما عليه: هي «أنت هنا» وحدها، ومن بقي عليه عمل يبقى في سبرنته', () => {
    const w = w0(TRACKS.three);
    const sc = free(TRACKS.three, `${w.from}T07:00:00Z`);
    const here = at(sc);
    expect(here).toMatchObject({ kind: 'sprint', waiting: true });
    expect(applyNow(sc.journey, here, sc.now)).toMatchObject({ from: w.from, to: w.to });
    const map = sprintMap(sc.journey, { now: sc.now });
    expect(map.filter((n) => n.state === 'current').map((n) => n.key)).toEqual(['apply']);
    expect(completionMoment(sc.journey, { now: sc.now }).note).toContain('نافذة تطبيق حتى');
    const late = free(TRACKS.three, `${w.from}T07:00:00Z`, (r, n) => gate(r) || (n > 0 && n < 3));
    expect(applyNow(late.journey, at(late), late.now)).toBeNull();
  });
  it('سلّم كل ما عليه وبقي في الأول ما يكتمل من غيره (حضور لم يُسجَّل): هو فيها، في كل يوم منها', () => {
    const w = w0(TRACKS.three);
    for (let d = w.from; d <= w.to; d = new Date(Date.parse(d) + 5 * 864e5).toISOString().slice(0, 10)) {
      const sc = free(TRACKS.three, `${d}T07:00:00Z`, (r, n) => gate(r) || (n > 0 && !(n === 1 && r.kind === 'workshop')));
      expect(applyNow(sc.journey, at(sc), sc.now), d).toMatchObject({ to: w.to });
      expect(sprintMap(sc.journey, { now: sc.now }).filter((n) => n.state === 'current').map((n) => n.key), d).toEqual(['apply']);
    }
  });
  it('من مضت عنه ولم يُنهِ سبرنتاته لا تُعرض له منجزة', () => {
    const w = w0(TRACKS.three), next = new Date(Date.parse(w.to) + 864e5).toISOString().slice(0, 10);
    const sc = free(TRACKS.three, `${next}T07:00:00Z`, (r, n) => gate(r) || (n > 0 && n < 3));
    expect(sprintMap(sc.journey, { now: sc.now }).some((n) => n.kind === 'apply')).toBe(false);
  });
  it('يوم الختام يُغلقها', () => {
    const c = M[TRACKS.three].closing;
    expect(applyNow(c.journey, at(c), c.now)).toBeNull();
    expect(sprintMap(c.journey, { now: c.now }).find((n) => n.kind === 'apply').state).toBe('done');
  });
});
