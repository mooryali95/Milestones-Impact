// رحلة الموظف كما تراها جهته في برنامج السبرنتات: المستوى لا يُستنتج، والتواريخ تواريخ المشارك نفسه (org-journey.js)
import { describe, expect, it } from 'vitest';
import fx from './sprint.fixture.json';
import { journeyMap, mapLanes } from '../../supabase/functions/leaders-api/journey-map.js';
import { addDays } from '../../supabase/functions/leaders-api/milestones.js';
import { orgMap, orgMute, orgStages, orgView, ORG_WORK_KEY, ORG_WORK_TITLE } from '../../supabase/functions/leaders-api/org-journey.js';
import { orgAsk } from '../../supabase/functions/leaders-api/org-ask.js';
import { personalSprints } from '../../supabase/functions/leaders-api/sprint.js';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { cohortPlan, participantWindows, personalCohort, sprintOpens } from '../../supabase/functions/leaders-api/stage-windows.js';
import { buildJourney, trackLevels } from '../../supabase/functions/leaders-api/logic.js';

const p0 = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library: { modules: fx.modules, models: fx.models, labs: fx.labs }, loads: fx.loads, stamp: 't' });
const d = { ...p0, requirements: p0.requirements.map((r, i) => ({ ...r, id: `r${i}` })) };
const S = d.stages.filter((s) => s.rules.sprint).map((s) => s.key);
const END = 'sp-t-end';
const THREE = 'M1I1L1', FIVE = 'M3I3L3';
const cohort = { starts_on: '2027-01-03', schedule: {} };
const plan = cohortPlan(d.stages, cohort).windows;
// done: مفاتيح المراحل (بموضعها الأصلي) التي أنجز المشارك كل ما فيها
// states: لكل مرحلة حال عملها: handed سلّمه وينتظر مراجعًا، وpart أنجز بعضه، وhalf(x) يختار ما أنجزه
const jOf = (key, done, { today, on = cohort, joined = null, overrides = {}, states = {}, hour = '09:00', stages = d.stages } = {}) => {
  const me = personalSprints(d, key, { overrides });
  const opens = sprintOpens(d.stages, on);
  const gate = d.stages.filter((s) => s.sort < d.stages.find((x) => x.key === S[0]).sort).map((s) => s.key);
  const all = new Set([...gate, ...done]);
  const fin = Object.fromEntries(me.requirements.map((r) => [r.id, all.has(r.folded_from || r.stage_key) ? { status: 'done', completed_at: '2027-01-05T08:00:00Z' } : {}]));
  for (const [k, st] of Object.entries(states)) {
    const list = me.requirements.filter((r) => (r.folded_from || r.stage_key) === k && r.required !== false);
    const doc = list.find((r) => r.kind === 'model' && fx.models.find((m) => m.key === r.config.model_key)?.capstone_sort == null) || list.at(-1);
    for (const r of list) fin[r.id] = st === 'handed' ? (r === doc ? { status: 'submitted' } : { status: 'done', completed_at: '2027-01-05T08:00:00Z' }) : r === doc || !st(r) ? {} : { status: 'done', completed_at: '2027-01-05T08:00:00Z' };
  }
  const load = fx.loads[key];
  const activity = Object.fromEntries(me.requirements.filter((r) => ['reading', 'model', 'workshop', 'coaching', 'lab'].includes(r.kind)).map((r) => {
    const na = r.kind === 'model' ? !(r.config.model_key in load.write) && fx.models.find((m) => m.key === r.config.model_key)?.capstone_sort != null
      : r.kind === 'reading' && r.config.scope === 'list' && !r.config.module_ids.some((id) => id in load.read);
    return [r.id, na ? { done: true, na: true } : { type: r.kind, done: fin[r.id]?.status === 'done' }];
  }));
  const mine = personalCohort(on, joined);
  const w = on.starts_on ? participantWindows(d.stages, on, mine) : {};
  const journey = buildJourney({ stages: me.stages.map((s) => ({ ...s, ...(opens[s.key] ? { opens_on: opens[s.key] } : {}) })), requirements: me.requirements, progress: fin, levels: trackLevels(key),
    state: { profileCompleted: true, hasCv: true, baselineSubmitted: true, placementApproved: true, preRated: true }, activity, today: new Date(`${today}T${hour}:00Z`), cohortStart: on.starts_on || null })
    .map((s) => (w[s.key] ? { ...s, window: w[s.key] } : s));
  return { journey, plan_stages: stages, def: { cohort: on } };
};
const seen = (j, today, joined = null) => {
  const v = orgView(j, { joined, today: `${today}T09:00:00Z` });
  // ما بعد الختام ليس من السبرنتات: يُقارن بمفتاحه وحالته وحدهما
  return { stage: v.stage, progress: v.progress, rows: v.rows.map((s) => (s.step ? { key: s.key, state: s.state, status: s.status, window: s.window, items: s.items.length > 0 && s.key.startsWith(ORG_WORK_KEY) ? s.items : null } : [s.key, s.status])) };
};
// كل ما يخرج للجهة عن شخص، ومعه الخريطة وتذكيره
const out = (j, today, hour = '09:00', stages = d.stages) => {
  const at = `${today}T${hour}:00Z`, v = orgView(j, { today: at, created: '2026-12-20T08:00:00Z' });
  const { stages: st, planner } = orgMap(stages, j.def.cohort);
  const map = journeyMap({ stages: st, planner, people: [{ id: 'x', name: 'x', status: 'enrolled', created_at: '2026-12-20T08:00:00Z', journey: v.journey, milestones: [], dates: [] }], cohort: j.def.cohort, list: true, activity: true, today: new Date(at) });
  return { stage: v.stage, progress: v.progress, wait: v.wait, rows: v.rows.map((s) => [s.key, s.status, s.state || null, s.window || null]), map: map.stages.map((s) => [s.key, s.here, s.done, s.late]) };
};
const days = Array.from({ length: 40 }, (_, i) => addDays('2027-01-01', i * 3));
const everyone = [THREE, 'M2I2L2', FIVE];

describe('الجهة لا تستنتج المستوى', () => {
  it('من أنجزوا السبرنت المشترك نفسه يخرج عنهم الشيء نفسه في كل يوم', () => {
    for (const today of days) for (const n of [0, 1, 2]) {
      const out = everyone.map((k) => seen(jOf(k, S.slice(0, n), { today }), today));
      expect(out[1], `${today} بعد ${n}`).toEqual(out[0]);
      expect(out[2], `${today} بعد ${n}`).toEqual(out[0]);
    }
  });
  it('من أنهى سبرنتاته الثلاثة كلها ومن بقي له الرابع أو الخامس سواء، بتاريخ وبلا تاريخ', () => {
    const work = [S.slice(0, 3), S.slice(0, 4), S];
    for (const on of [cohort, { schedule: {} }, { is_default: true, starts_on: '2027-01-03', schedule: {} }]) for (const today of days) {
      const base = seen(jOf(THREE, S, { today, on }), today);
      for (const done of work) expect(seen(jOf(FIVE, done, { today, on }), today), `${today} ${done.length} ${JSON.stringify(on)}`).toEqual(base);
    }
  });
  it('عمل عشوائي في المشترك: ينجز ويسلّم وينتظر ويترك بعضه، فلا فرق بين ثلاثة وأربعة وخمسة في شيء مما يخرج', () => {
    let h = 7;
    const rnd = (n) => { h = (Math.imul(h, 1103515245) + 12345) & 0x7fffffff; return (h >> 8) % n; };
    const ons = [cohort, { schedule: {} }, { is_default: true, starts_on: '2027-01-03', schedule: {} }];
    for (let c = 0; c < 260; c++) {
      const on = ons[rnd(5) % 3], today = addDays('2027-01-01', rnd(120)), hour = ['09:00', '22:30'][rnd(2)];
      const states = {}, done = [];
      const pick = rnd(97);
      for (const k of S.slice(0, 3)) { const x = rnd(5); if (x < 3) done.push(k); else if (x === 3) states[k] = 'handed'; else states[k] = (r) => (r.id.length * 7 + Number(r.id.slice(1)) + pick) % 3 > 0; }
      const closed = on === cohort && today > plan[END].to && rnd(2) === 1;
      const mine = (key) => {
        const extra = S.slice(3).filter(() => rnd(2)), own = {};
        for (const k of S.slice(3)) if (!extra.includes(k) && rnd(2)) own[k] = (r) => Number(r.id.slice(1)) % 2 > 0;
        return out(jOf(key, [...done, ...extra, ...(closed ? [END] : [])], { today, on, hour, states: { ...own, ...states } }), today, hour);
      };
      const base = mine(THREE), label = JSON.stringify({ c, on, today, hour, done, st: Object.fromEntries(Object.entries(states).map(([k, v]) => [k, String(v).slice(0, 6)])), closed });
      expect(mine('M2I2L2'), label).toEqual(base);
      expect(mine(FIVE), label).toEqual(base);
    }
  });
  it('ومن أتم الختام كذلك', () => {
    const today = addDays(plan[END].to, 3);
    expect(seen(jOf(FIVE, [...S, END], { today }), today)).toEqual(seen(jOf(THREE, [...S, END], { today }), today));
  });
  it('سبرنت استبعده المستشار من رحلة واحد لا يظهر غيابه للجهة', () => {
    const today = plan[S[1]].from;
    const v = seen(jOf(FIVE, [S[0]], { today, overrides: { [S[2]]: 'exclude' } }), today);
    expect(v.rows.map((r) => r.key || r[0])).toEqual(seen(jOf(FIVE, [S[0]], { today }), today).rows.map((r) => r.key || r[0]));
  });
  it('لا بند ولا عدد ولا اسم سبرنت خاص في ما يخرج', () => {
    const today = plan[S[3]].from;
    const j = jOf(FIVE, S.slice(0, 3), { today });
    const v = orgView(j, { today: `${today}T09:00:00Z` });
    const flat = JSON.stringify(v.rows.filter((s) => s.step));
    for (const s of d.stages.filter((x) => [S[3], S[4]].includes(x.key))) expect(flat).not.toContain(s.title_ar);
    expect(v.rows.find((s) => s.key === ORG_WORK_KEY)).toMatchObject({ title_ar: ORG_WORK_TITLE, state: 'current' });
    expect(v.rows.filter((s) => s.step).some((s) => 'done' in s || 'total' in s || s.items.some((x) => x.title_ar || x.title || x.id))).toBe(false);
    const mute = orgMute(j, v);
    expect([mute.stage(S[3]), mute.stage(S[0]), mute.stage(END)]).toEqual([true, true, true]);
    expect(j.journey.find((s) => s.key === S[4]).items.every((x) => mute.req({ requirement_id: x.id }))).toBe(true);
    // بنود القبول تبقى في السجل
    expect(mute.req({ requirement_id: j.journey[0].items[0].id })).toBe(false);
  });
});

describe('تواريخ الجهة هي تواريخ المشارك', () => {
  const view = (joined = null) => { const today = '2027-01-10'; return orgView(jOf(FIVE, [], { today, joined }), { joined, today: `${today}T09:00:00Z` }); };
  it('كل محطة بموعدها عند المشارك، والعمل على المبادرات من أول خاص إلى عشية الختام', () => {
    for (const joined of [null, '2027-01-08']) {
      const w = participantWindows(d.stages, cohort, personalCohort(cohort, joined));
      const by = Object.fromEntries(view(joined).rows.filter((s) => s.step).map((s) => [s.key, s.window]));
      for (const k of [...S.slice(0, 3), END]) expect(by[k], `${k} ${joined}`).toEqual(w[k]);
      expect(by[ORG_WORK_KEY].from).toBe(w[S[3]].from);
      expect(by[ORG_WORK_KEY].to >= addDays(w[END].from, -1)).toBe(true);
    }
  });
  it('خريطة الجهة بالنوافذ نفسها، ولا يُحسب متأخرًا من يعمل في موعده', () => {
    const { stages, planner } = orgMap(d.stages, cohort);
    const today = addDays(plan[S[4]].from, 5);
    const who = [[THREE, S], [FIVE, S.slice(0, 3)], [FIVE, S.slice(0, 4)]].map(([k, done], i) => {
      const v = orgView(jOf(k, done, { today }), { today: `${today}T09:00:00Z` });
      return { id: String(i), name: `م${i}`, status: 'enrolled', created_at: '2026-12-01T00:00:00Z', journey: v.journey, milestones: [], dates: [] };
    });
    const m = journeyMap({ stages, planner, people: who, cohort, list: true, activity: true, today: new Date(`${today}T09:00:00Z`) });
    expect(m.stages.map((s) => [s.key, s.window])).toEqual(stages.map((s) => [s.key, s.key === ORG_WORK_KEY ? { from: plan[S[3]].from, to: addDays(plan[END].from, -1) } : plan[s.key] || null]));
    expect(m.stages.find((s) => s.key === ORG_WORK_KEY)).toMatchObject({ here: 3, late: 0 });
    expect(m.totals).toMatchObject({ late: 0 });
    expect(m.stages.flatMap((s) => s.people).every((x) => x.needs === null)).toBe(true);
    expect(new Set(m.stages.find((s) => s.key === ORG_WORK_KEY).people.map((x) => x.days)).size).toBe(1);
    expect(mapLanes(stages).tracks.length).toBeGreaterThanOrEqual(0);
  });
  it('المتأخر في سبرنت مشترك متأخر بموعده هو وبمهلته', () => {
    const at = (n) => orgView(jOf(FIVE, [], { today: addDays(plan[S[0]].to, n) }), { today: `${addDays(plan[S[0]].to, n)}T09:00:00Z` }).rows.find((s) => s.key === S[0]).state;
    expect([at(0), at(3), at(4)]).toEqual(['current', 'current', 'late']);
  });
});

describe('ما لا يتغير', () => {
  it('برنامج بلا سبرنتات: لا نظرة خاصة، والخريطة على مراحلها', () => {
    expect(orgStages(fx.stages)).toBe(null);
    expect(orgView({ plan_stages: fx.stages, journey: [], def: {} })).toBe(null);
    expect(orgMap(fx.stages, cohort).planner).toBe(null);
  });
  it('سبرنتات كلها للجميع: بأسمائها بلا محطة جامعة', () => {
    const stages = d.stages.map((s) => (s.rules.sprint ? { ...s, rules: { sprint: {} } } : s));
    const o = orgStages(stages);
    expect(o.runs).toEqual([]);
    expect(o.stages.map((s) => s.key)).toEqual(stages.map((s) => s.key));
  });
});

describe('«المطلوب من جهتك» من تقويم الدفعة وحده', () => {
  const on = { id: 'c1', name: 'دفعة', starts_on: '2027-01-03', schedule: {} };
  const reqOf = (k) => d.requirements.find((r) => r.stage_key === k && r.kind === 'workshop');
  const secret = d.stages.filter((s) => s.rules.sprint?.for);
  const askOn = (day, sessions = []) => orgAsk({ stages: d.stages, requirements: d.requirements, cohort: on, sessions, now: `${day}T09:00:00Z` });
  const live = (k, day, x = {}) => ({ id: day, requirement_id: reqOf(k).id, cohort_id: 'c1', active: true, starts_at: `${day}T06:00:00Z`, ends_at: `${day}T12:00:00Z`, ...x });

  it('السبرنت المشترك بسؤاله ونهايته، ثم اسم عام للجميع، ولا اسم سبرنت خاص في أي يوم', () => {
    const a = askOn('2027-01-05');
    expect(a).toMatchObject({ state: 'now', title: d.stages.find((s) => s.key === S[0]).title_ar, to: plan[S[0]].to });
    expect(a.ask).not.toBe('');
    // قبل البدء يُخبَر بالموعد ولا يُسأل أحد عن سؤال لم يُفتح
    expect(askOn('2026-12-28')).toMatchObject({ state: 'soon', ask: '', need: expect.stringContaining('أخبر مشاركيك بموعد البدء') });
    expect(askOn('2026-11-01')).toBeNull();
    const seen = new Set();
    for (const day of days) {
      const x = askOn(day);
      if (!x) continue;
      seen.add(x.title);
      for (const s of secret) { expect(x.title).not.toBe(s.title_ar); expect(JSON.stringify(x)).not.toContain(s.rules.sprint.ask || s.title_ar); }
    }
    expect(seen).toContain(ORG_WORK_TITLE);
  });
  it('اليوم الحي القادم للجميع يصير هو الطلب قبل عشرة أيام، ويوم سبرنت خاص لا يُذكر', () => {
    expect(askOn('2027-01-04', [live(S[0], '2027-01-06')])).toMatchObject({ day: '2027-01-06', need: expect.stringContaining('الأربعاء، 6 يناير') });
    expect(askOn('2027-01-04', [live(S[0], '2027-01-06', { cohort_id: 'other' }), live(S[0], '2027-01-06', { active: false }), live(S[0], '2027-01-06', { optional: true })]).day).toBeNull();
    // يوم في سبرنت خاص، ويوم لمستوى بعينه في سبرنت مشترك: لبعضهم وحدهم
    const requirements = [...d.requirements, { id: 'own-day', stage_key: secret[0].key, kind: 'workshop', active: true }, { id: 'lvl-day', stage_key: S[0], kind: 'workshop', active: true, dimension: 'impact', level: 'advanced' }];
    for (const requirement_id of ['own-day', 'lvl-day']) {
      expect(orgAsk({ stages: d.stages, requirements, cohort: on, sessions: [{ ...live(S[0], '2027-01-06'), requirement_id }], now: '2027-01-04T09:00:00Z' }).day).toBeNull();
    }
  });
  it('أيام المجموعات المختلفة لا تصير يومًا واحدًا للجميع، والمتفقة تبقى يومًا واحدًا', () => {
    const g = (group_id, day) => live(S[0], day, { id: group_id, group_id, day_key: 'k1' });
    for (const day of ['2027-01-05', '2027-01-07']) {
      const a = askOn(day, [g('a', '2027-01-06'), g('b', '2027-01-13')]);
      expect(a.day).toBeNull();
      expect(a.need).toBe('اليوم الحي بين الأربعاء، 6 يناير والأربعاء، 13 يناير بحسب المجموعة. فرّغ كل مشارك في يومه.');
    }
    expect(askOn('2027-01-05', [g('a', '2027-01-06'), g('b', '2027-01-06')])).toMatchObject({ day: '2027-01-06', need: expect.stringContaining('فرّغ مشاركيك يوم الأربعاء، 6 يناير') });
  });
  it('يوم الختام يُسمى ويُطلب قبله بعشرة أيام وفي يومه، من جلسته أو من الخطة، ولا طلب بعده', () => {
    const end = d.stages.find((s) => s.key === END), on_ = plan[end.key].from, back = (n) => new Date(Date.parse(on_) - n * 864e5).toISOString().slice(0, 10);
    const need = expect.stringMatching(/^يوم الختام .+: فرّغ مشاركيك لعرض مبادراتهم\.$/);
    for (const sessions of [[], [live(end.key, on_)]]) for (const n of [9, 0]) expect(askOn(back(n), sessions)).toMatchObject({ need, ask: '' });
    expect(orgAsk({ stages: d.stages, requirements: d.requirements, cohort: on, sessions: [live(end.key, on_)], now: `${on_}T15:00:00Z` })).toBeNull();
    expect(askOn(back(20)).need).not.toContain('يوم الختام');
  });
  it('بلا تواريخ أو بلا سبرنتات لا بطاقة', () => {
    expect(orgAsk({ stages: d.stages, cohort: { id: 'c1', schedule: {} } })).toBeNull();
    expect(orgAsk({ stages: [{ key: 'a', title_ar: 'أ', sort: 1, rules: {}, active: true }], cohort: on })).toBeNull();
  });
});
