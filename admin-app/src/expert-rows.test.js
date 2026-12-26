// سطر الخبير في الإدارة: حِمله من طاقته، وما ينتظر قراره، وترتيبه (التصميم المعتمد 2026-12-24)
import { describe, expect, it } from 'vitest';
import { backlogLine, EXPERT_VIEWS, expertsSay, expertSorts, expertTabs, loadLine, loadOf, loadRatio, peopleAr, rolesAr, serviceLine, sortOptions } from './expert-rows.js';
import { expertLoads } from '../../supabase/functions/leaders-api/expert-load.js';
import { sortRows } from './filters.js';

const E = (o) => ({ status: 'active', roles: ['coach'], dimensions: [], committees: [], weekly_hours: 4, load: { requests: 0, upcoming: 0, people: 0 }, ...o });

describe('حِمل الخبير', () => {
  it('ما زاد عن طاقته، وما بلغها، وما لم تُحدد', () => {
    expect(loadLine(loadOf(E({ load: { requests: 3, upcoming: 2, people: 4 } })))).toEqual({ text: '5 من 4 ساعات', bad: 'فوق طاقته بساعة' });
    expect(loadLine(loadOf(E({ load: { requests: 4, upcoming: 3, people: 4 } }))).bad).toBe('فوق طاقته بـ3 ساعات');
    expect(loadLine(loadOf(E({ load: { requests: 4, upcoming: 0, people: 1 } }))).bad).toBe('بلغ طاقته');
    expect(loadLine(loadOf(E({ load: { requests: 1, upcoming: 0, people: 1 } }))).bad).toBe('');
    expect(loadLine(loadOf(E({ weekly_hours: null, load: { requests: 2, upcoming: 0, people: 1 } })))).toEqual({ text: 'حِمله ساعتان', gap: true });
  });
  it('ما لم يُقرأ لا يصير صفرًا', () => {
    expect(loadOf(E({ load: null }))).toBeNull();
    expect(loadLine(null).text).toBe('تعذّرت قراءة حِمله');
    expect(loadRatio(E({ load: null }))).toBeNull();
  });
  it('الأكثر حِملًا أولًا نسبةً إلى طاقته، ومن لم يُقرأ آخرًا', () => {
    const rows = [E({ id: 'none', load: null }), E({ id: 'half', load: { requests: 2, upcoming: 0 } }), E({ id: 'over', weekly_hours: 2, load: { requests: 3, upcoming: 0 } })];
    expect(sortRows(rows, expertSorts(), '-load').map((e) => e.id)).toEqual(['over', 'half', 'none']);
  });
});

describe('نص السطر والرأس', () => {
  it('ما ينتظر قراره بعدده وأقدمه والمتجاوز', () => {
    expect(backlogLine(null)).toBeNull();
    expect(backlogLine({ open: 1, oldest_days: 9, overdue: 1 })).toEqual({ text: 'عمل واحد ينتظر قراره، منذ 9 أيام', late: 'تجاوز المهلة' });
    expect(backlogLine({ open: 4, oldest_days: 0, overdue: 0 })).toEqual({ text: '4 أعمال تنتظر قراره', late: '' });
    expect(backlogLine({ open: 2, oldest_days: 12, overdue: 2 }).late).toBe('كلها تجاوزت المهلة');
  });
  it('الأعداد بصيغها', () => {
    expect(expertsSay(0, 0)).toBe('لا خبير يعمل الآن');
    expect(expertsSay(11, 68)).toBe('11 خبيرًا يخدمون 68 مشاركًا');
    expect(expertsSay(2, 0)).toBe('خبيران يعملان الآن');
    expect([0, 1, 2, 5, 11].map(peopleAr)).toEqual(['مشاركين', 'مشارك', 'مشاركان', 'مشاركين', 'مشاركًا']);
  });
  it('عضوية اللجنة تُذكر مع الدور أو وحدها، وطلبها يُترك لسطر حاله', () => {
    expect(serviceLine(E({ committees: ['content'] }))).toBe('موجّه، وعضو لجنة المحتوى');
    expect(serviceLine(E({ roles: [], committees: ['content'] }))).toBe('عضو لجنة المحتوى');
    expect(serviceLine(E({ roles: [], committees: ['content'], status: 'applied', source: 'application' }))).toBe('');
  });
  it('الأدوار والأطر جملة بلا نقاط فاصلة', () => {
    expect(rolesAr(E({ roles: [], dimensions: ['impact'] }))).toBe('');
    expect(rolesAr(E({ roles: ['coach', 'advisor'], dimensions: ['milestone'] }))).toBe('موجّه ومستشار في إدارة المشروعات');
    expect(rolesAr(E({ dimensions: ['milestone', 'impact', 'leadership'] }))).toBe('موجّه في الأطر كلها');
  });
});

describe('القوائم', () => {
  it('عضو اللجنة بلا دور ليس ممن يعملون في الرحلة', () => {
    const active = EXPERT_VIEWS.find((v) => v.key === 'active');
    expect(active.test(E({}))).toBe(true);
    expect(active.test(E({ roles: [], committees: ['content'] }))).toBe(false);
  });
  it('المدعوون والمتوقفون يظهرون حين يكون فيهما أحد أو يُفتحان من رابط، والمجهول لا يُعرض صفرًا', () => {
    const keys = (o) => expertTabs(o).map((t) => t.key);
    expect(keys({ counts: { active: 2 } })).toEqual(['active', 'applied', 'requests', 'committees', 'all']);
    expect(keys({ counts: { active: 2, off: 1 }, on: 'invited' })).toEqual(['active', 'applied', 'requests', 'committees', 'invited', 'off', 'all']);
    expect(expertTabs({ known: false }).every((t) => t.n == null)).toBe(true);
  });
  it('لا خيار ترتيب مكرر في أي قائمة', () => {
    for (const v of ['active', 'applied', 'invited', 'off', 'all']) { const k = sortOptions(v).map(([, l]) => l); expect(new Set(k).size, v).toBe(k.length); }
  });
});

describe('expertLoads: من الخادم', () => {
  const NOW = Date.parse('2026-12-24T12:00:00Z');
  const at = (h) => new Date(NOW + h * 36e5).toISOString();
  it('المعروض يشغل ولا يُعد صاحبه مخدومًا، والقادمة وحدها تُحسب، والمشارك مرة ولو خدمه اثنان', () => {
    const r = expertLoads({
      requests: [{ expert_id: 'a', participant_id: 'p1', status: 'accepted' }, { expert_id: 'a', participant_id: 'p2', status: 'offered' }, { expert_id: 'b', participant_id: 'p1', status: 'accepted' }, { expert_id: null, participant_id: 'p9', status: 'accepted' }],
      sessions: [{ id: 's1', expert_id: 'a', participant_id: 'p1', status: 'booked', starts_at: at(5) }, { id: 's2', expert_id: 'a', participant_id: 'p3', status: 'booked', starts_at: at(-5) }, { id: 's3', expert_id: 'b', participant_id: 'p4', status: 'attended', starts_at: at(5) }],
    }, NOW);
    expect(r.by.a).toEqual({ requests: 2, upcoming: 1, people: 1 });
    expect(r.by.b).toEqual({ requests: 1, upcoming: 0, people: 1 });
    expect(r.serving).toBe(1);
  });
});
