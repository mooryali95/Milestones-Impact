// جدول التقدم الموحد (تصور جدول التقدم، المرحلة 1): العروض الجاهزة والتصفيات الحرة على نموذج الصف، والجاهزية وسببها من مصدريهما،
// وأعمدة التنزيل هي أعمدة الشاشة ومعها التواصل وحده، ووسوم الحالات من مصادرها (قائمة الدفعة والبطاقة)، ولا شرطات في النصوص
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { progressCols, PRESETS, readyAr, requestOf, screenCols, filterFields } from './progress-table.js';
import { rosterExportCols, STATE_AR } from './cohort-roster.js';
import { cleanQuery, matcher, needsDerived, presetCounts, PROGRESS_IDLE_DAYS, PROGRESS_PRESETS, progressRow, sortProgress, withDerived } from '../../supabase/functions/leaders-api/progress-table.js';
import { readinessHeadAr } from '../../supabase/functions/leaders-api/capstone.js';
import { CARD_STATE_AR, PROGRESS_TABLE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { initiativeTracks } from '../../supabase/functions/leaders-api/capstone-stage.js';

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
    expect([readyAr(no), readyAr(yes), readyAr(done)]).toEqual([`${PROGRESS_TABLE_AR.ready.no} 60%`, `${PROGRESS_TABLE_AR.ready.yes} 85%`, '']);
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

describe('أنماط الجدول', () => {
  const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
  it('شريط التقدم أسمك برمزين محصورين في الجدول، وما زال صغيرًا بسطر واحد', () => {
    const css = read('./leaders-admin.css');
    const scope = /\.pt-progress \{[^}]*--prg-bar-w: (\d+)px; --prg-bar-h: (\d+)px;/.exec(css);
    expect(scope).not.toBeNull();
    expect(Number(scope[2])).toBeGreaterThanOrEqual(6);
    expect(Number(scope[2])).toBeLessThanOrEqual(10);
    expect(css).toMatch(/\.prg-bar \{[^}]*inline-size: var\(--prg-bar-w\); block-size: var\(--prg-bar-h\);/);
    // الرمزان لا يُعرَّفان خارج الجدول
    expect(css.match(/--prg-bar-h:/g)).toHaveLength(1);
  });
  it('الهاتف الداكن: اسم العضو بلون النص الأساسي، وطيّ التصفية تحت علم الهاتف', () => {
    const css = read('./mobile-ui.css');
    expect(css).toContain(':root[data-mobile-ui="on"] .prg-card .prg-name { color: var(--adm-dk-fg);');
    expect(css).toMatch(/:root\[data-mobile-ui="on"\] \.prg-phone-filters \{/);
  });
});
