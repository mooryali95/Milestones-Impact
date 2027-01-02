// عروض قائمة المبادرات (capstone-views.js، تصور صفحة المبادرات المرحلة 1أ): المصدر الواحد للخادم والشاشة. الشرائح والأعلام
// والعروض القديمة، والعدادات الوجهية، والترتيب المستقر، وحالة الشاشة إلى جسم الطلب
import { describe, expect, it } from 'vitest';
import { CAP_FLAGS, CAP_PRESETS, CAP_VIEWS, defaultSort, facetCounts, inReadyBand, passes, predicates, sortInitiatives, viewCounts, viewQuery, waitedDays, waitingSince } from '../../supabase/functions/leaders-api/capstone-views.js';
import { INITIATIVE_STAGE_KEYS } from '../../supabase/functions/leaders-api/capstone-stage.js';
import { capQuery, CAP_PER, isServerList } from './screens/Capstones.jsx';

const row = (id, stage, extra = {}) => ({ participant_id: id, initiative_stage: stage, ...extra });

describe('الشرائح والانتظار', () => {
  it('الجاهزية: حدود صريحة والفارغ خارج كل شريحة', () => {
    expect([49, 50, 79, 80, 100].map((n) => ['lt50', '50_79', '80p'].find((b) => inReadyBand(n, b)))).toEqual(['lt50', '50_79', '50_79', '80p', '80p']);
    expect(inReadyBand(null, 'lt50')).toBe(false);
    expect(inReadyBand(10, 'bogus')).toBe(true);
  });
  it('منذ متى ينتظر بحسب المرحلة، ولا بداية موثوقة للبطاقة والفصول ولم يبدأ', () => {
    const c = { submitted_at: 'S', reviewed_at: 'R', sponsor_invited_at: 'I' };
    expect(['submitted', 'returned', 'accepted', 'sponsor', 'card', 'chapters', 'not_started'].map((s) => waitingSince(s, c))).toEqual(['S', 'R', 'R', 'I', null, null, null]);
    expect(waitingSince('sponsor', { reviewed_at: 'R' })).toBe('R');
    expect(waitedDays(new Date(Date.now() - 3.5 * 864e5).toISOString())).toBe(3);
    expect(waitedDays(null)).toBe(null);
  });
});

describe('العروض والأعلام', () => {
  it('view وstatus القديمان يُترجمان إلى stage أو flag، فتبقى الروابط المحفوظة صالحة', () => {
    expect(viewQuery('submitted')).toEqual({ stage: 'submitted', flag: '' });
    expect(viewQuery('draft')).toEqual({ stage: 'chapters', flag: '' });
    expect(viewQuery('no_reviewer')).toEqual({ stage: '', flag: 'no_reviewer' });
    expect(viewQuery('sponsor_expired')).toEqual({ stage: '', flag: 'sponsor_expired' });
    expect(viewQuery('all')).toEqual({ stage: '', flag: '' });
  });
  it('شريط العروض: كل المراحل والأعلام مرة واحدة ثم «الكل»، والعروض القديمة باقية بمفاتيحها', () => {
    const keys = CAP_VIEWS.map((v) => v.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((k) => INITIATIVE_STAGE_KEYS.includes(k)).sort()).toEqual([...INITIATIVE_STAGE_KEYS].sort());
    expect(keys.at(-1)).toBe('all');
    expect(CAP_FLAGS.every((f) => keys.includes(f.key))).toBe(true);
    expect(CAP_PRESETS.map((p) => p.key)).toEqual(['submitted', 'no_reviewer', 'accepted', 'sponsor_expired', 'returned', 'approved', 'draft', 'all']);
  });
  it('العدادات الوجهية: المراحل بغير شرط المرحلة، والأعلام بغير شرطي المرحلة والعلم (توحيد الفلاتر)، و«الكل» مجموع المراحل', () => {
    const rows = [row('a', 'submitted', { reviewer: { state: 'none' }, org_id: 'o1' }), row('b', 'submitted', { reviewer: { state: 'assigned' }, org_id: 'o2' }),
      row('c', 'accepted', { sponsor_state: 'expired', org_id: 'o1' }), row('d', 'not_started', { org_id: 'o1' })];
    const c = facetCounts(rows, predicates({ stage: 'submitted' }));
    expect(c.stages).toMatchObject({ submitted: 2, accepted: 1, not_started: 1 });
    // الأعلام على الصفحة كلها: «انتهت مهلة الراعي» في «مقيَّمة» تُعدّ ولو اختيرت «قيد المراجعة»
    expect(c.flags).toEqual({ no_reviewer: 1, sponsor_expired: 1, over_sla: 0, mine_late: 0, card_ready: 0, appeal: 0 });
    const o = facetCounts(rows, predicates({ org: 'o1' }));
    expect(Object.values(o.stages).reduce((a, n) => a + n, 0)).toBe(rows.filter((r) => passes(predicates({ org: 'o1' }), r)).length);
    expect(viewCounts(o).all).toBe(3);
  });
  it('القرار والمراجع والانتظار', () => {
    const r = [row('a', 'returned', { decided: true, decided_by: 'admin', waited_days: 20, reviewer: { state: 'fallback' } }), row('b', 'returned', { decided: true, decided_by: 'supervisor', waited_days: 3 }), row('c', 'chapters', { decided: false })];
    const ids = (q) => r.filter((x) => passes(predicates(q), x)).map((x) => x.participant_id);
    expect([ids({ decided: 'admin' }), ids({ decided: 'advisor' }), ids({ decided: 'none' })]).toEqual([['a'], ['b'], ['c']]);
    expect([ids({ waited: 'gt7' }), ids({ waited: 'gt14' }), ids({ reviewer: 'fallback' })]).toEqual([['a'], ['a'], ['a']]);
  });
  it('المراجع بمعرّفه (reviewer_id في الصف المحسوب)', () => {
    const r = [row('a', 'submitted', { reviewer: { state: 'assigned', name: 'خبير' }, reviewer_id: 'x1' }), row('b', 'submitted', { reviewer: { state: 'assigned' }, reviewer_id: 'x2' })];
    expect(r.filter((x) => passes(predicates({ reviewer: 'x1' }), x)).map((x) => x.participant_id)).toEqual(['a']);
  });
});

describe('الترتيب', () => {
  it('مستقر بمعرّف المشارك، والفارغ آخرًا في الاتجاهين، والافتراضي طابور المراجعة الأقدم أولًا', () => {
    const rows = [row('c', 'submitted', { submitted_at: '2026-11-02' }), row('a', 'submitted', { submitted_at: '2026-11-01' }), row('b', 'chapters'), row('d', 'submitted', { submitted_at: '2026-11-01' })];
    expect(sortInitiatives(rows, 'at').map((x) => x.participant_id)).toEqual(['a', 'd', 'c', 'b']);
    expect(sortInitiatives(rows, '-at').map((x) => x.participant_id)).toEqual(['c', 'a', 'd', 'b']);
    expect([defaultSort({ stage: 'submitted' }), defaultSort({}), defaultSort({ sort: '-score' }), defaultSort({ sort: 'bogus' })]).toEqual(['at', '-at', '-score', '-at']);
  });
});

describe('الشاشة إلى جسم الطلب', () => {
  it('العرض يُترجم، والصفحة رقم، والفارغ لا يُرسل', () => {
    expect(capQuery({ view: 'no_reviewer', page: '2', org: 'o1', q: ' منى ' })).toEqual({ stage: '', flag: 'no_reviewer', page: 2, per: CAP_PER, org: 'o1', q: 'منى' });
    expect(capQuery({ view: 'submitted' }, '')).toEqual({ stage: 'submitted', flag: '', page: 1, per: CAP_PER });
  });
  it('مفاتيح الترتيب القديمة في الروابط تُترجم، وما لا يعرفه الخادم يُسقط', () => {
    expect([capQuery({ sort: 'lead' }).sort, capQuery({ sort: '-lead' }).sort, capQuery({ sort: '-score' }).sort]).toEqual(['name', '-name', '-score']);
    // المرحلة 1ب: ترتيب الجاهزية يُرسل، والخادم يتجاهله ما لم تُعبأ (ready_enabled)
    expect(capQuery({ sort: 'ready' }).sort).toBe('ready');
    expect('sort' in capQuery({ sort: 'bogus' })).toBe(false);
  });
  it('رد بلا عدادات (قديم أو محاكاة) يبقى في الوضع القديم', () => {
    expect(isServerList({ success: true, capstones: [] })).toBe(false);
    expect(isServerList({ success: true, items: [] })).toBe(false);
    expect(isServerList({ success: true, rows: [], capstones: [], counts: { stages: {}, flags: {} } })).toBe(true);
  });
});
