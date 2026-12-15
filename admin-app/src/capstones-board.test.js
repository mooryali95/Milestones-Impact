// تصور صفحة المبادرات، المرحلة 4: التجميع ومراحل المبادرات ومهل الانتظار لكل طرف و«قرره»
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAP_FLAGS, facetCounts, groupKeyOf, groupsOf, orderByGroup, predicates, SLA_PARTY, waitingAr, waitingFor } from '../../supabase/functions/leaders-api/capstone-views.js';
import { CAPSTONE_DEFAULTS, capstoneConfig, capstoneSettingsDiff, SPONSOR_REMIND_DAYS, sponsorReminderDue } from '../../supabase/functions/leaders-api/capstone.js';
import { INITIATIVE_STAGE_KEYS } from '../../supabase/functions/leaders-api/capstone-stage.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const row = (id, stage, x = {}) => ({ participant_id: id, initiative_stage: stage, ...x });

describe('التجميع', () => {
  const rows = [
    row('a', 'submitted', { org_id: 'o1', organization: 'ب', cohort_id: 'c1', cohort: { id: 'c1', name: 'الأولى' }, reviewer_id: 'x1', reviewer: { name: 'خبير' } }),
    row('b', 'returned', { org_id: 'o2', organization: 'أ', cohort_id: 'c1', cohort: { id: 'c1', name: 'الأولى' } }),
    row('c', 'submitted', { org_id: 'o1', organization: 'ب' }),
    row('d', 'not_started', {}),
  ];
  it('عدّ المجموعات يساوي المجموع لكل مفتاح', () => {
    for (const by of ['org', 'cohort', 'reviewer', 'stage']) {
      const g = groupsOf(rows, by);
      expect(g.reduce((n, x) => n + x.count, 0)).toBe(rows.length);
      expect(new Set(g.map((x) => x.key)).size).toBe(g.length);
    }
  });
  it('الترتيب: المراحل بترتيب الرحلة، والأسماء أبجديًا، و«بلا …» آخرًا، والصفوف بالمجموعة ثم بترتيبها', () => {
    expect(groupsOf(rows, 'stage').map((g) => g.key)).toEqual(['not_started', 'submitted', 'returned']);
    const org = groupsOf(rows, 'org');
    expect(org.map((g) => g.label)).toEqual(['أ', 'ب', 'بلا جهة']);
    expect(orderByGroup(rows, 'org', org).map((r) => r.participant_id)).toEqual(['b', 'a', 'c', 'd']);
    expect(groupKeyOf(rows[0], 'cohort')).toBe('c1');
    expect(groupsOf(rows, 'nope')).toEqual([]);
  });
});

describe('مهل الانتظار لكل طرف', () => {
  it('المقدَّمة للمراجع، والمعادة للمشارك، وبانتظار الراعي للراعي، وما سواها بلا مهلة', () => {
    expect(SLA_PARTY).toEqual({ submitted: 'reviewer', returned: 'participant', sponsor: 'sponsor' });
    for (const s of ['card', 'chapters', 'not_started', 'accepted', 'approved']) expect(waitingFor(s, 30, null)).toBeNull();
    expect(waitingFor('submitted', null, null)).toBeNull();
    expect(waitingFor('submitted', 9, null)).toEqual({ party: 'reviewer', days: 9, limit: 7, over: true });
    expect(waitingFor('returned', 9, null)).toMatchObject({ party: 'participant', limit: 14, over: false });
    expect(waitingFor('sponsor', 7, null)).toMatchObject({ party: 'sponsor', limit: SPONSOR_REMIND_DAYS, over: false });
    expect(waitingAr({ party: 'reviewer', days: 9 })).toBe('المراجع منذ 9 أيام');
  });
  it('المهلة من إعداد كل برنامج، منظفة بين 1 و60، والافتراض لا يُحفظ', () => {
    expect([CAPSTONE_DEFAULTS.sla_reviewer_days, CAPSTONE_DEFAULTS.sla_participant_days, CAPSTONE_DEFAULTS.sla_sponsor_days]).toEqual([7, 14, SPONSOR_REMIND_DAYS]);
    const a = { sla_reviewer_days: 3 }, b = { sla_reviewer_days: 20 };
    expect(waitingFor('submitted', 5, a).over).toBe(true);
    expect(waitingFor('submitted', 5, b).over).toBe(false);
    expect(capstoneConfig({ sla_reviewer_days: 0, sla_participant_days: 999, sla_sponsor_days: 'x' })).toMatchObject({ sla_reviewer_days: 1, sla_participant_days: 60, sla_sponsor_days: SPONSOR_REMIND_DAYS });
    expect(capstoneSettingsDiff({ sla_reviewer_days: 7, sla_sponsor_days: 10 })).toEqual({ sla_sponsor_days: 10 });
  });
  it('علم «تجاوز المهلة» يُعدّ مع الأعلام', () => {
    expect(CAP_FLAGS.map((f) => f.key)).toContain('over_sla');
    const rows = [row('a', 'submitted', { waiting: { over: true } }), row('b', 'returned', { waiting: { over: false } }), row('c', 'card', { waiting: null })];
    expect(facetCounts(rows, predicates({})).flags.over_sla).toBe(1);
    expect(rows.filter((x) => Object.values(predicates({ flag: 'over_sla' })).every((f) => f(x))).map((x) => x.participant_id)).toEqual(['a']);
  });
  it('تذكير الراعي يقرأ مهلة البرنامج، والثابت افتراضها وحده', () => {
    const NOW = Date.parse('2026-11-26T08:00:00Z');
    const c = { status: 'accepted', sponsor_status: 'pending', sponsor_invited_at: new Date(NOW - 20 * 864e5).toISOString(), sponsor_expires_at: new Date(NOW + 10 * 864e5).toISOString() };
    expect(sponsorReminderDue(c, NOW)).toBe(false);
    expect(sponsorReminderDue(c, NOW, capstoneConfig({ sla_sponsor_days: 12 }).sla_sponsor_days)).toBe(true);
    const ts = read('supabase/functions/leaders-api/capstone.ts');
    expect(ts).toMatch(/sponsorReminderDue\(c, now, cfg\.sla_sponsor_days\)/);
    expect(ts).toMatch(/capstoneSettingsMany\(maybe\.map/);
  });
});

describe('الشاشة', () => {
  const src = read('admin-app/src/screens/Capstones.jsx');
  it('مراحل المبادرات من counts.stages، والتجميع في الرابط، و«قرره»', () => {
    expect(read('admin-app/src/screens/StageBoard.jsx')).toMatch(/مراحل المبادرات/);
    expect(read('admin-app/src/screens/StageBoard.jsx')).toMatch(/INITIATIVE_STAGE_KEYS\.map/);
    expect(INITIATIVE_STAGE_KEYS.length).toBe(8);
    expect(src).toMatch(/<StageBoard stages=\{list\.counts\.stages\}/);
    expect(src).toMatch(/'decided', label: JOURNEY_COL_AR\.decided/);
    expect(read('admin-app/src/screens/CapstoneSettings.jsx')).toMatch(/مهل الانتظار لكل طرف/);
  });
});

import { capQuery, deciderAr } from './screens/Capstones.jsx';
describe('قرره والجسم', () => {
  it('«المستشار: فلان» و«الإدارة» بلا اسم', () => {
    expect(deciderAr({ decided_by: 'advisor', decider_name: 'سعد' })).toBe('المستشار: سعد');
    expect(deciderAr({ decided_by: 'admin', decider_name: 'x' })).toBe('الإدارة');
    expect(deciderAr({})).toBe('');
  });
  it('group يصل الخادم بمفاتيحه وحدها', () => {
    expect(capQuery({ view: 'all', group: 'org' }).group).toBe('org');
    expect(capQuery({ view: 'all', group: 'bad' }).group).toBeUndefined();
  });
});
