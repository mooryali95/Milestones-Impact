// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): العروض الجاهزة والتصفيات الحرة على نموذج الصف، والجاهزية وسببها من مصدريهما،
// وأعمدة التنزيل هي أعمدة الشاشة ومعها التواصل وحده، ووسوم الحالات من مصادرها (قائمة الدفعة والبطاقة)، ولا شرطات في النصوص
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  approvedSplit, chaptersAr, filterFields, headAr, hideableCols, LAYOUT, layoutOf, progressCols, PRESETS, readyAr, requestOf, screenCols, soleOrg, stayAr, summaryOf, tickUnit, ticksOf, toneOf, unitAr,
} from './progress-table.js';
import { rosterExportCols, STATE_AR } from './cohort-roster.js';
import { cleanQuery, matcher, needsDerived, presetCounts, PROGRESS_IDLE_DAYS, PROGRESS_PRESETS, progressRow, sortProgress, withDerived } from '../../supabase/functions/leaders-api/progress-table.js';
import { readinessHeadAr } from '../../supabase/functions/leaders-api/capstone.js';
import { CARD_STATE_AR, PROGRESS_TABLE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { initiativeTracks } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { docCompleteness } from '../../supabase/functions/leaders-api/doc-summary.js';

const NOW = Date.parse('2026-12-13T09:00:00Z');
const DAY = 864e5;
const at = (d) => new Date(NOW - d * DAY).toISOString();
const member = (id, more = {}) => ({ id, name: `قائد ${id}`, organization_name: 'جهة أ', state: 'ontime', progress: 40, late: false, days: 3, last_active_at: at(1), ...more });
const init = (status, card = null) => ({ participant_id: 'x', status, card_state: card, cap: status && status !== 'draft_card' ? { status } : null });
const row = (id, m = {}, i = null, enriched = null, min = 80) => withDerived(progressRow({ member: member(id, m), init: i }), enriched, min);

describe('نموذج الصف', () => {
  it('حالة الوثيقة من initiativeTracks على صف الوثيقة نفسه، ومن لا وثيقة له بلا حالة', () => {
    const r = progressRow({ member: member('a'), init: init('submitted', 'approved') });
    expect([r.doc_state, r.doc_label]).toEqual([initiativeTracks({ doc: { status: 'submitted' } })[0].state, initiativeTracks({ doc: { status: 'submitted' } })[0].label]);
    expect(progressRow({ member: member('b') }).doc_state).toBe(null);
  });
  it('الجاهزية سؤال ما قبل الإرسال: جاهزة أو غير جاهزة بسببها من رأس رسالة المنع، وبعد الإرسال رقم بلا حكم', () => {
    const no = row('a', {}, init('draft'), { status: 'draft', readiness: 60.4 });
    expect([no.ready, no.readiness, no.readiness_reason]).toEqual([false, 60, readinessHeadAr(60, 80)]);
    const yes = row('b', {}, init('returned'), { status: 'returned', readiness: 85 });
    expect([yes.ready, yes.readiness_reason]).toEqual([true, null]);
    const sent = row('c', {}, init('submitted'), { status: 'submitted', readiness: 85 });
    expect([sent.ready, sent.readiness_shown]).toEqual([null, true]);
    const done = row('d', {}, init('approved'), { status: 'approved', readiness: 85 });
    expect(done.readiness_shown).toBe(false);
    expect([readyAr(no), readyAr(yes), readyAr(done)]).toEqual([`${PROGRESS_TABLE_AR.ready.no} 60٪`, `${PROGRESS_TABLE_AR.ready.yes} 85٪`, '']);
    // حد البرنامج لا الثابت
    expect(row('e', {}, init('draft'), { status: 'draft', readiness: 70 }, 65).ready).toBe(true);
  });
});

describe('العروض الجاهزة والتصفيات', () => {
  const rows = [
    row('cardok', {}, init('draft', 'approved'), { status: 'draft', readiness: 40 }),
    row('late', { state: 'late', late: true }, null),
    row('ready', {}, init('draft', 'approved'), { status: 'draft', readiness: 95 }),
    row('full', {}, init('submitted', 'approved'), { status: 'submitted', readiness: 90, completeness: { done: 10, total: 10, pct: 100 } }),
    row('part', {}, init('accepted', 'approved'), { status: 'accepted', readiness: 90, completeness: { done: 8, total: 10, pct: 80 } }),
    row('idle', { last_active_at: at(PROGRESS_IDLE_DAYS + 1) }, null),
    row('never', { last_active_at: null }, null),
    row('out', { state: 'out', last_active_at: null }, null),
    row('appr', {}, init('approved', 'approved'), { status: 'approved', completeness: { done: 10, total: 10, pct: 100 }, fully_complete: true }),
  ];
  const ids = (q) => rows.filter(matcher(q, NOW)).map((r) => r.participant_id);
  it('كل عرض بشرطه', () => {
    expect(ids({ preset: 'card_ok_doc_not' })).toEqual(['cardok', 'ready', 'full', 'part']);
    expect(ids({ preset: 'late' })).toEqual(['late']);
    expect(ids({ preset: 'ready_unsent' })).toEqual(['ready']);
    expect(ids({ preset: 'complete_waiting' })).toEqual(['full']);
    // الخارج والمتم لا يُعدّان بلا نشاط
    expect(ids({ preset: 'idle' })).toEqual(['idle', 'never']);
    expect(PRESETS.map((p) => p.key)).toEqual(['card_ok', 'doc_ok', 'card_ok_doc_not', 'late', 'ready_unsent', 'complete_waiting', 'idle']);
    expect(ids({ preset: 'card_ok' })).toEqual(['cardok', 'ready', 'full', 'part', 'appr']);
    expect(ids({ preset: 'doc_ok' })).toEqual(['appr']);
    expect(PROGRESS_TABLE_AR.presets.idle).toContain(String(PROGRESS_IDLE_DAYS));
    expect(PROGRESS_TABLE_AR.summary.idle).toContain(String(PROGRESS_IDLE_DAYS));
  });
  it('التصفيات الحرة يجمعها «و»، والمشتق منها يُعلَم به الخادم', () => {
    expect(ids({ card: 'approved', complete: '1' })).toEqual(['full', 'appr']);
    expect(ids({ card: 'none', state: 'ontime' })).toEqual(['idle', 'never']);
    expect(needsDerived({ preset: 'complete_waiting' })).toBe(true);
    expect(needsDerived({ preset: 'late', card: 'approved' })).toBe(false);
    expect(presetCounts(rows, false, NOW).ready_unsent).toBe(null);
    expect(presetCounts(rows, true, NOW).ready_unsent).toBe(1);
    // بطاقة معتمدة ووثيقة معتمدة: العدد هو تصفية العمود نفسها، ويُعد دائمًا بلا المشتق
    expect(presetCounts(rows, false, NOW).card_ok).toBe(ids({ card: 'approved' }).length);
    expect(presetCounts(rows, false, NOW).doc_ok).toBe(ids({ doc: 'approved' }).length);
    expect(needsDerived({ preset: 'card_ok' }) || needsDerived({ preset: 'doc_ok' })).toBe(false);
  });
  it('الاستعلام بالمفاتيح المعروفة وحدها، والترتيب مستقر والفارغ آخرًا', () => {
    expect(cleanQuery({ preset: 'late', q: 'اسم', sort: '-progress' })).toEqual({ preset: 'late', sort: '-progress' });
    const s = sortProgress([{ participant_id: 'b', progress: null }, { participant_id: 'a', progress: 10 }, { participant_id: 'c', progress: 50 }], '-progress');
    expect(s.map((r) => r.participant_id)).toEqual(['c', 'a', 'b']);
    expect(requestOf({ cohort: 'c1', preset: 'late', card: '', other: 'x' })).toEqual({ cohort_id: 'c1', preset: 'late' });
  });
});

describe('الأعمدة', () => {
  const fmt = { date: (d) => (d ? String(d).slice(0, 10) : '') };
  it('التنزيل بأعمدة الشاشة نفسها ومعها التواصل والسبب وحدهما، والتواصل معلَّم حساسًا', () => {
    const all = progressCols(fmt), shown = screenCols(fmt);
    expect(all.filter((c) => !c.contact && c.key !== 'reason').map((c) => c.key)).toEqual(shown.map((c) => c.key));
    expect(all.map((c) => c.key)).toContain('reason');
    expect(all.filter((c) => c.contact).map((c) => [c.key, c.sensitive])).toEqual([['email', true], ['phone', true]]);
    expect(shown.map((c) => c.key)).toEqual(['name', 'org', 'track', 'state', 'progress', 'late', 'days', 'card', 'doc', 'ready', 'completeness', 'seen']);
  });
  it('وسوم الرحلة هي وسوم قائمة الدفعة، والبطاقة من CARD_STATE_AR', () => {
    const m = { ...member('a', { state: 'late', late: true, days: 9, progress: 55 }), last_login_at: null };
    const r = progressRow({ member: m, init: init('draft', 'waiting') });
    const roster = Object.fromEntries(rosterExportCols(fmt).map((c) => [c.key, c.get(m)]));
    const mine = Object.fromEntries(progressCols(fmt).map((c) => [c.key, c.get(r)]));
    expect([mine.state, mine.progress, mine.days, mine.seen]).toEqual([roster.state, roster.progress, roster.days, roster.seen]);
    expect(mine.state).toBe(STATE_AR.late);
    expect(mine.card).toBe(CARD_STATE_AR.waiting);
  });
  it('خيارات التصفية: الحالات من مصادرها، والجهات وحالات الوثيقة من الصفوف', () => {
    const f = Object.fromEntries(filterFields([progressRow({ member: member('a'), init: init('submitted', 'approved') })]).map((x) => [x.key, x.options]));
    expect(f.state.map(([k]) => k)).toEqual(Object.keys(STATE_AR));
    expect(f.org).toEqual([['جهة أ', 'جهة أ']]);
    expect(f.doc[0][0]).toBe(initiativeTracks({ doc: { status: 'submitted' } })[0].state);
  });
  it('لا شرطات في نصوص الجدول', () => {
    const strings = [];
    const walk = (v) => { if (typeof v === 'string') strings.push(v); else if (typeof v === 'function') strings.push(String(v(1, 2))); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(PROGRESS_TABLE_AR);
    expect(strings.length).toBeGreaterThan(20);
    for (const s of strings) expect(s, s).not.toMatch(/[-‐-―]/);
    expect(PROGRESS_PRESETS.length).toBe(Object.keys(PROGRESS_TABLE_AR.presets).length);
  });
});

describe('المشهد', () => {
  it('جملة الدفعة من أعداد الخادم متفقة نحويًا، والعدد الغائب بلا حكم', () => {
    expect([headAr(24, 3), headAr(24, 1), headAr(24, 2), headAr(60, 15)]).toEqual(['3 من 24 متأخرون عن موعدهم', 'عضو واحد من 24 متأخر عن موعده', 'عضوان من 24 متأخران عن موعدهما', '15 من 60 متأخرون عن موعدهم']);
    expect([headAr(1, 1), headAr(2, 2), headAr(5, 5), headAr(24, 0)]).toEqual(['عضوها الوحيد متأخر عن موعده', 'العضوان متأخران عن موعدهما', 'كل أعضائها متأخرون عن موعدهم', 'لا أحد متأخر عن موعده']);
    expect([headAr(24, undefined), headAr(0, 0)]).toEqual(['24 عضوًا في الدفعة', 'لا أعضاء في هذه الدفعة']);
  });
  const split = (rows) => approvedSplit(presetCounts(rows, false, NOW), rows.length);
  const rows = [row('a'), row('b', {}, init('draft', 'draft')), row('c', {}, init('draft', 'approved')), row('d', {}, init('submitted', 'approved')), row('e', {}, init('approved', 'approved'))];
  it('كل عضو في مجموعة واحدة ومجموعها عدد الأعضاء', () => {
    expect(split(rows).map((g) => [g.key, g.n, g.label])).toEqual([['none', 2, 'لم تُعتمد بطاقتهم'], ['card', 2, 'اعتُمدت بطاقتهم وحدها'], ['doc', 1, 'اعتُمدت وثيقتهم']]);
  });
  it('حارس: وثيقة معتمدة بلا بطاقة معتمدة تُعد مع الوثائق مرة واحدة، ولا يُقال عن الباقي إن بطاقتهم وحدها لم تُعتمد', () => {
    const g = split([...rows, row('f', {}, init('approved', 'draft')), row('g', {}, init('approved', null))]);
    expect(g.map((x) => x.n)).toEqual([2, 2, 3]);
    expect(g.reduce((s, x) => s + x.n, 0)).toBe(7);
    expect(g[0].label).toBe('لم يُعتمد لهم شيء بعد');
  });
  it('حارس: ما غاب من الأعداد أو لا يجمعه عدد الأعضاء لا يُرسم', () => {
    expect(approvedSplit({ card_ok: 9, doc_ok: 2, card_ok_doc_not: 7 }, 5)).toBeNull();
    expect(approvedSplit({ card_ok: 9, doc_ok: 0, card_ok_doc_not: 7 }, 24)).toBeNull();
    expect(approvedSplit({ card_ok: 9, doc_ok: 2 }, 24)).toBeNull();
    expect(approvedSplit({}, 24)).toBeNull();
    expect(approvedSplit({ card_ok: 0, doc_ok: 0, card_ok_doc_not: 0 }, 0)).toBeNull();
  });
  it('عمود لكل عضو في الدفعة المعتادة، ولعدة أعضاء في الكبيرة ويُقال ذلك، والصفر بلا عمود، ولا يختفي عدد', () => {
    const g = (...n) => n.map((x) => ({ n: x }));
    expect([tickUnit(g(15, 7, 2)), tickUnit(g(28, 1, 1)), unitAr(1)]).toEqual([1, 1, '']);
    expect([tickUnit(g(40, 15, 5)), unitAr(5), unitAr(20)]).toEqual([5, 'كل عمود حتى 5 أعضاء', 'كل عمود حتى 20 عضوًا']);
    for (const n of [[195, 91, 26], [498, 1, 1], [0, 0, 5000]]) {
      const u = tickUnit(g(...n));
      expect(n.reduce((s, x) => s + ticksOf(x, u).length, 0)).toBeLessThanOrEqual(30);
      for (const x of n) expect(ticksOf(x, u).reduce((s, v) => s + v, 0) * u).toBeCloseTo(x);
    }
    expect([ticksOf(0, 1), ticksOf(1, 20)]).toEqual([[], [0.05]]);
  });
  it('العروض السبعة كلها تبويبات باسمها الكامل في title، وما لم يُحسب بلا عدد', () => {
    const v = summaryOf({ late: 3, idle: 0 });
    expect(v.map((x) => x.key).sort()).toEqual(PROGRESS_PRESETS.map((x) => x.key).sort());
    expect(v.map((x) => x.label)).toEqual(['متأخر', 'بطاقة معتمدة', 'البطاقة دون الوثيقة', 'وثيقة معتمدة', 'جاهز ولم يُرسل', 'وثيقة للاعتماد', 'بلا نشاط 10 أيام']);
    expect(v.every((x) => x.title === PROGRESS_TABLE_AR.presets[x.key])).toBe(true);
    expect([v[0].count, v[4].count, v[6].count]).toEqual([3, null, 0]);
  });
});

describe('خلايا الجدول', () => {
  const fmt = { date: (d) => String(d || '') };
  it('حقول الشاشة كلها في الأعمدة الستة مرة واحدة، والمخفي يغيب من خليته', () => {
    expect(LAYOUT.flatMap((c) => c.parts).sort()).toEqual(screenCols(fmt).map((c) => c.key).sort());
    expect(layoutOf(['org', 'seen']).map((c) => c.key)).toEqual(['name', 'journey', 'card', 'doc', 'ready']);
    expect(layoutOf(['org'])[0].parts).toEqual(['name', 'track']);
    expect(layoutOf(hideableCols(fmt).map((c) => c.key)).map((c) => c.key)).toEqual(['name']);
  });
  it('سطر الرحلة: المتأخر وحده مُعلَّم، والموعد يُسمع ولا يُكتب، والمخفي لا يُقال', () => {
    const all = LAYOUT[1].parts;
    expect(stayAr({ state: 'late', late: true, days: 21 }, all)).toEqual({ late: true, state: '', quiet: false, days: '21 يومًا في المرحلة' });
    expect(stayAr({ state: 'ontime', late: false, days: 1 }, all)).toEqual({ late: false, state: STATE_AR.ontime, quiet: true, days: 'يوم واحد في المرحلة' });
    expect(stayAr({ state: 'out', late: false, days: null }, all)).toMatchObject({ state: STATE_AR.out, quiet: false, days: '' });
    expect(stayAr({ state: 'late', late: true, days: 3 }, ['progress'])).toMatchObject({ late: false, state: '', days: '' });
  });
  it('وحدة الاكتمال «فصل» كما يعدّه الخادم (docCompleteness على فصول الوثيقة)، بعددها ومعدودها', () => {
    const c = docCompleteness([...Array.from({ length: 11 }, (_, i) => ({ key: `k${i}`, required: true, complete: i < 8 }))]);
    expect(chaptersAr(c)).toBe(`${c.done} من 11 فصلًا`);
    expect([chaptersAr({ done: 1, total: 10 }), chaptersAr({ done: 0, total: 2 }), chaptersAr(null), chaptersAr({ done: 0, total: 0 })]).toEqual(['1 من 10 فصول', '0 من فصلين', '', '']);
  });
  it('لون الحالة: ما لم يبدأ خافت، والمسودة بلا لون، وما ينتظر قرارًا واحد في البطاقة والوثيقة', () => {
    expect([toneOf('card', {}), toneOf('card', { card_state: 'draft' }), toneOf('card', { card_state: 'waiting' }), toneOf('doc', { doc_state: 'submitted' }), toneOf('doc', { doc_state: 'returned' }), toneOf('doc', { doc_state: 'approved' })]).toEqual(['none', '', 'wait', 'wait', 'bad', 'ok']);
  });
  it('الجهة الواحدة لا تُقال إلا بوصول الأعضاء كلهم واتفاقهم', () => {
    const a = { organization: 'جهة أ' };
    expect([soleOrg([a, a], 2), soleOrg([a, a], 3), soleOrg([a, { organization: 'جهة ب' }], 2), soleOrg([a, { organization: null }], 2), soleOrg([], 0)]).toEqual(['جهة أ', '', '', '', '']);
  });
  it('المختار في التصفية يبقى خيارًا ظاهرًا ولو لم يطابقه أحد', () => {
    const f = Object.fromEntries(filterFields([], { org: 'جهة ج', doc: 'rated' }).map((x) => [x.key, x.options]));
    expect(f.org).toEqual([['جهة ج', 'جهة ج']]);
    expect(f.doc[0]).toEqual(['rated', initiativeTracks({ doc: { status: 'accepted' } })[0].label]);
  });
});

describe('أنماط الجدول', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  it('شريط التقدم أسمك من خيط برمز محصور في الجدول، وما زال صغيرًا', () => {
    const css = read('./progress-table.css');
    const scope = /\.prt \{[^}]*--t-line: (\d+)px;/.exec(css);
    expect(scope).not.toBeNull();
    expect(Number(scope[1])).toBeGreaterThanOrEqual(6);
    expect(Number(scope[1])).toBeLessThanOrEqual(10);
    expect(css).toMatch(/\.prt-line \{[^}]*height: var\(--t-line\);/);
    // الرمز لا يُعرَّف خارج الجدول
    expect(css.match(/--t-line:/g)).toHaveLength(1);
  });
  it('ألوان الملف رموز تنقلب في الهاتف الداكن: مسجل بين مصادر كتلته', () => {
    expect(read('../../scripts/brand/admin-phone-dark.mjs')).toContain("'admin-app/src/progress-table.css'");
    expect(read('./progress-table.css')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
