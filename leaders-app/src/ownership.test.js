import { describe, expect, it } from 'vitest';
import { ownerOf, OWNER_AR, OWNERS, reachesAdminAt } from '../../supabase/functions/leaders-api/ownership.js';
import { bucketOf, COUNT_KINDS, slaOf } from '../../supabase/functions/leaders-api/expert-counts.js';
import { INBOX_LADDER_AR, ROLE_AR } from '../../supabase/functions/leaders-api/labels.js';
import { INBOX_KINDS, inboxOf } from '../../supabase/functions/leaders-api/inbox.js';
import { daysToAdmin, ELSEWHERE_MAX, LADDER_KINDS, ladderInbox } from '../../supabase/functions/leaders-api/inbox-ladder.js';
import { overviewItems } from '../../supabase/functions/leaders-api/supervisor-view.js';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const ago = (d) => new Date(NOW - d * 864e5).toISOString();
const own = (x) => ownerOf({ kind: 'model_gate', reviewer_id: 'e1', ...x }, NOW);

describe('سلّم الملكية: المراجع في المهلة، ثم المشرف العام، ثم الإدارة بعد ضعفها', () => {
  it('الحدود من مهلة النوع نفسها لكل نوع له مهلة', () => {
    const timed = Object.keys(COUNT_KINDS).filter((k) => Number.isFinite(slaOf(k)) && bucketOf(k) !== 'fyi');
    expect(timed.length).toBeGreaterThan(2);
    for (const kind of timed) {
      const s = slaOf(kind);
      expect(own({ kind, at: ago(0) }), kind).toBe('reviewer');
      expect(own({ kind, at: ago(s) }), kind).toBe('reviewer');
      expect(own({ kind, at: ago(s + 1) }), kind).toBe('supervisor');
      expect(own({ kind, at: ago(2 * s) }), kind).toBe('supervisor');
      expect(own({ kind, at: ago(2 * s + 1) }), kind).toBe('admin');
    }
  });
  it('بلا مراجع: المشرف من اليوم الأول، والإدارة بعد ضعف المهلة كغيره', () => {
    expect(own({ reviewer_id: null, at: ago(0) })).toBe('supervisor');
    expect(own({ reviewer_id: null, at: ago(2 * slaOf('model_gate') + 1) })).toBe('admin');
  });
  it('ما أُحيل إلى فريق البرنامج صراحة عند الإدارة ولو في مهلته', () => {
    expect(own({ review_owner: 'team', at: ago(0) })).toBe('admin');
    expect(own({ review_owner: 'expert', at: ago(0) })).toBe('reviewer');
  });
  it('نوع بلا مهلة أو تاريخ لا يُقرأ لا يصعد بالزمن، ومهلة صريحة تُحترم', () => {
    expect(own({ kind: 'unknown', at: ago(90) })).toBe('reviewer');
    expect(own({ at: 'ليس تاريخًا' })).toBe('reviewer');
    expect(own({ at: null, reviewer_id: null })).toBe('supervisor');
    expect(own({ kind: 'unknown', sla: 1, at: ago(2) })).toBe('supervisor');
  });
  it('أسماء الملّاك من مسرد الأدوار', () => {
    expect(Object.keys(OWNER_AR)).toEqual([...OWNERS]);
    expect(OWNER_AR.supervisor).toBe(ROLE_AR.supervisor);
    expect([ROLE_AR.advisor, ROLE_AR.supervisor, ROLE_AR.org]).toEqual(['مستشار الدفعة', 'المشرف العام', 'مسؤول الجهة']);
  });
});

// خاصية واحدة على كل الحالات: نوع × مراجع × مشرف × (في المهلة، بعدها، بعد ضعفها، بلا تاريخ) × إحالة إلى الفريق
describe('صندوق الإدارة بسلّم الملكية: لا بند بلا صاحب، والشاشات متفقة على صاحبه', () => {
  const agesOf = (kind) => { const s = slaOf(kind) ?? 5; return [0, s, s + 1, 2 * s, 2 * s + 1, 90].map(ago).concat(null); };
  const cases = [];
  for (const kind of LADDER_KINDS) for (const reviewer of ['e1', null]) for (const supervisor of [true, false]) for (const at of agesOf(kind)) for (const team of [null, 'team', 'expert']) {
    cases.push({ kind, reviewer, supervisor, at, team, id: `i${cases.length}`, pid: `p${cases.length}` });
  }
  const row = (c) => ({ id: c.id, participant_id: c.pid, person: c.pid, title: c.id, at: c.at, review_owner: c.team });
  const src = Object.fromEntries(LADDER_KINDS.map((k) => [k, cases.filter((c) => c.kind === k).map(row)]));
  const who = new Map(cases.map((c) => [c.pid, { reviewer_id: c.reviewer, reviewer: c.reviewer ? 'مراجع' : '', supervisor: c.supervisor }]));
  const box = ladderInbox(src, who, NOW, Infinity);
  const mine = new Set(box.items.map((i) => i.id)), away = new Map(box.elsewhere.items.map((i) => [i.id, i]));

  it('كل بند في مكان واحد وحده: عند الإدارة، أو عند مراجع موجود، أو عند مشرف موجود', () => {
    expect(cases.length).toBeGreaterThan(400);
    expect(LADDER_KINDS).toEqual(expect.arrayContaining(['model', 'model_gate', 'capstone', 'final', 'core_update', 'card_reopen', 'f360']));
    for (const c of cases) {
      const label = JSON.stringify(c);
      expect(mine.has(c.id) !== away.has(c.id), label).toBe(true);
      const o = away.get(c.id)?.owner;
      if (o === 'reviewer') expect(c.reviewer, label).toBeTruthy();
      else if (o === 'supervisor') expect(c.supervisor, label).toBe(true);
      else expect(o, label).toBe(undefined);
      if (c.team === 'team' || (!c.reviewer && !c.supervisor)) expect(mine.has(c.id), label).toBe(true);
    }
    expect(box.total + box.elsewhere.total).toBe(cases.length);
  });
  it('نظرة المشرف وصندوق الخبير وصندوق الإدارة: الصاحب نفسه للبند نفسه', () => {
    for (const c of cases) {
      const [x] = overviewItems({ items: [{ kind: c.kind, id: c.id, participant_id: c.pid, at: c.at, review_owner: c.team }], supervisor: c.supervisor, now: NOW,
        people: [{ id: c.pid, judge_id: c.reviewer || (c.supervisor ? 'sup' : null), judge_fallback: !c.reviewer && c.supervisor }] });
      expect(x.owner, JSON.stringify(c)).toBe(mine.has(c.id) ? 'admin' : away.get(c.id).owner);
    }
  });
  it('الأعداد والتأخر وعدّادات التبويبات مما عند الإدارة وحده، وما عند غيرها بلا علامة تأخر', () => {
    const only = inboxOf(Object.fromEntries(LADDER_KINDS.map((k) => [k, src[k].filter((r) => mine.has(r.id))])), NOW);
    expect([box.total, box.late, box.counts, box.by_tab]).toEqual([only.total, only.late, only.counts, only.by_tab]);
    expect(box.elsewhere.items.some((i) => 'late' in i)).toBe(false);
    expect(box.elsewhere.by_owner.reviewer + box.elsewhere.by_owner.supervisor).toBe(box.elsewhere.total);
  });
  it('موعد وصول الإدارة هو لحظة تغيّر الصاحب في ownerOf نفسه', () => {
    for (const c of cases) {
      const i = away.get(c.id);
      if (!i) continue;
      const x = { kind: c.kind, at: c.at, reviewer_id: c.reviewer, review_owner: c.team, supervisor: c.supervisor };
      expect(i.reaches_at).toBe(reachesAdminAt(x));
      if (!i.reaches_at) { expect(ownerOf(x, NOW + 900 * 864e5), JSON.stringify(c)).not.toBe('admin'); continue; }
      const t = Date.parse(i.reaches_at);
      expect([ownerOf(x, t - 1) === 'admin', ownerOf(x, t)], JSON.stringify(c)).toEqual([false, 'admin']);
      expect(t).toBeGreaterThan(NOW);
    }
  });
  it('مجهول المراجع عند الإدارة، والأنواع الأخرى كما هي حرفًا', () => {
    const r = ladderInbox({ model_gate: [{ id: 'x', person: 'zz', at: ago(0) }] }, new Map(), NOW);
    expect([r.total, r.items[0].why_ar]).toEqual([1, INBOX_LADDER_AR.why.unread]);
    const other = Object.fromEntries(Object.keys(INBOX_KINDS).filter((k) => !LADDER_KINDS.includes(k)).map((k) => [k, [{ id: k, participant_id: 'p', title: k, at: ago(4) }]]));
    const { elsewhere, ...rest } = ladderInbox(other, new Map(), NOW);
    expect(rest).toEqual(inboxOf(other, NOW));
    expect(elsewhere.total).toBe(0);
  });
  it('ما هو للعلم ليس نوعًا في صندوق الإدارة فلا يُقال إنه عندها: مع المشرف أو المراجع، وبلا أيهما لا صاحب', () => {
    const fyi = Object.keys(COUNT_KINDS).filter((k) => bucketOf(k) === 'fyi');
    expect(fyi).toEqual(['guidance', 'book_question', 'consultation']);
    for (const kind of fyi) {
      expect(INBOX_KINDS[kind]).toBe(undefined);
      for (const at of [0, 1, 3, 4, 7, 90].map(ago).concat(null)) {
        expect(own({ kind, at, supervisor: false }), kind).toBe('reviewer');
        expect(own({ kind, at, reviewer_id: null, supervisor: false }), kind).toBe(null);
        expect(own({ kind, at, reviewer_id: null }), kind).toBe('supervisor');
      }
      expect(own({ kind, at: ago(90) })).toBe('supervisor');
    }
  });
  it('مهلة كل نوع في السلّم واحدة في الصندوق وفي أعداد الخبير، والقراءة بلا مهلة ولا تأخر', () => {
    for (const k of LADDER_KINDS) expect(INBOX_KINDS[k].sla, k).toBe(COUNT_KINDS[k].sla);
    const r = ladderInbox({ model: [{ id: 'm', person: 'zz', at: ago(8) }] }, new Map(), NOW);
    expect([r.total, r.late, r.by_tab.handbook]).toEqual([1, 0, { n: 1, late: 0 }]);
  });
  it('أكثر من ثلاثمئة بند عند غيرها: كل نوع له عدد يصل منه بنود، والأقرب وصولًا أولًا', () => {
    const at = (n, d) => Array.from({ length: n }, (_, i) => ({ id: `${d}-${i}`, person: 'p', at: ago(d + i / 1000) }));
    const p = new Map([['p', { reviewer_id: 'e1', reviewer: 'مراجع', supervisor: true }]]);
    const { elsewhere: e } = ladderInbox({ model: at(400, 30), model_gate: at(90, 2), final: at(1, 0) }, p, NOW);
    const got = (k) => e.items.filter((i) => i.kind === k);
    expect([e.total, e.counts.model, e.counts.final]).toEqual([491, 400, 1]);
    expect([got('model').length, got('model_gate').length, got('final').length]).toEqual([ELSEWHERE_MAX, ELSEWHERE_MAX, 1]);
    expect(e.items[0].kind).toBe('model_gate');
    expect(got('model')[0].id).toBe('30-399');
  });
  it('نصوص الوصول بالأيام', () => {
    expect([null, 0, 1, 2, 5].map(INBOX_LADDER_AR.reaches)).toEqual(['بلا مهلة، فلا يصعد', 'يصل الإدارة خلال يوم', 'يصل الإدارة خلال يوم', 'يصل الإدارة بعد يومين', 'يصل الإدارة بعد 5 أيام']);
    expect([daysToAdmin(null, NOW), daysToAdmin(ago(-1.5), NOW)]).toEqual([null, 2]);
  });
});
