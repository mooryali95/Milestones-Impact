// جولة الإنتاج (scripts/ops/prod-tour.mjs): منطق الوسم والحذف وترتيبه على قاعدة وهمية في الذاكرة. لا يمس الإنتاج.
import { describe, expect, it } from 'vitest';
import { assertTag, batchAdapter, deleteOrder, deleteStatements, discover, transactionOf, unsupportedHits, emailFor, emailLike, MAIL_DOMAIN, nameFor, nameLike, purge, ROOTS, summary, tagFor, TRACES } from './prod-tour.mjs';

// قاعدة وهمية: جداول صفوفها كائنات، وdel يرفض حذف صف ما زال يشير إليه ابن بفعل تقييد (كما تفعل Postgres)
function fakeDb(tables, edges, keys) {
  const deleted = [];
  const match = (row, where) => {
    const m = where.match(/^(\w+) in \((.*)\)$/);
    const vals = m[2].split(',').map((v) => v.replace(/^'|'$/g, ''));
    return vals.includes(String(row[m[1]]));
  };
  return {
    deleted,
    ids: async (t, k, where) => tables[t].filter((r) => match(r, where)).map((r) => String(r[k])),
    values: async (t, k, ids, col) => [...new Set(tables[t].filter((r) => ids.includes(String(r[k]))).map((r) => String(r[col])))],
    del: async (t, col, values) => {
      const gone = tables[t].filter((r) => values.includes(String(r[col])));
      for (const e of edges.filter((x) => x.parent === t && x.child !== t && (x.action === 'r' || x.action === 'a'))) {
        const refs = new Set(gone.map((r) => String(r[e.ref])));
        if (tables[e.child].some((c) => refs.has(String(c[e.column])))) throw new Error(`FK ${e.child}.${e.column} يمنع حذف ${t}`);
      }
      tables[t] = tables[t].filter((r) => !gone.includes(r));
      deleted.push(t);
    },
  };
}

const EDGES = [
  { child: 'leaders.enrollments', column: 'participant_id', parent: 'leaders.participants', ref: 'id', action: 'c' },
  { child: 'leaders.enrollments', column: 'cohort_id', parent: 'leaders.cohorts', ref: 'id', action: 'r' },
  { child: 'leaders.certificates', column: 'participant_id', parent: 'leaders.participants', ref: 'id', action: 'r' },
  { child: 'leaders.cert_events', column: 'serial', parent: 'leaders.certificates', ref: 'serial', action: 'a' },
  { child: 'leaders.participants', column: 'organization_id', parent: 'leaders.organizations', ref: 'id', action: 'n' },
  { child: 'leaders.cohorts', column: 'organization_id', parent: 'leaders.organizations', ref: 'id', action: 'a' },
  { child: 'leaders.participants', column: 'referred_by', parent: 'leaders.participants', ref: 'id', action: 'a' },
  { child: 'leaders.tags', column: 'participant_id', parent: 'leaders.participants', ref: 'id', action: 'c' },
];
const KEYS = { 'leaders.participants': 'id', 'leaders.enrollments': 'id', 'leaders.cohorts': 'id', 'leaders.certificates': 'id', 'leaders.cert_events': 'id', 'leaders.organizations': 'id', 'leaders.tags': null };
const world = () => ({
  'leaders.organizations': [{ id: 'o1' }, { id: 'real-org' }],
  'leaders.cohorts': [{ id: 'c1', organization_id: 'o1' }, { id: 'real-c', organization_id: 'real-org' }],
  'leaders.participants': [{ id: 'a', organization_id: 'o1', referred_by: null }, { id: 'b', organization_id: 'o1', referred_by: 'a' }, { id: 'real', organization_id: 'real-org', referred_by: null }],
  'leaders.enrollments': [{ id: 'e1', participant_id: 'a', cohort_id: 'c1' }, { id: 'e2', participant_id: 'b', cohort_id: 'c1' }, { id: 'e3', participant_id: 'real', cohort_id: 'real-c' }],
  'leaders.certificates': [{ id: 'cert1', participant_id: 'a', serial: 'S1' }, { id: 'cert2', participant_id: 'real', serial: 'S2' }],
  'leaders.cert_events': [{ id: 'ev1', serial: 'S1' }, { id: 'ev2', serial: 'S2' }],
  'leaders.tags': [{ participant_id: 'a', tag: 'x' }, { participant_id: 'real', tag: 'y' }],
});
const ROOT_SET = [{ table: 'leaders.participants', ids: ['a', 'b'] }, { table: 'leaders.cohorts', ids: ['c1'] }, { table: 'leaders.organizations', ids: ['o1'] }];

describe('الوسم', () => {
  it('وسم من معرّف التشغيل بأحرف صغيرة وأرقام وحدها', () => {
    expect(tagFor('12345-Ab_c')).toBe('tour-12345abc');
    expect(() => tagFor('')).toThrow();
    expect(() => tagFor('a')).toThrow();
    expect(() => assertTag("tour-x'; drop table")).toThrow();
    expect(() => assertTag('tour-%')).toThrow();
  });
  it('البريد على النطاق الذي لا يرسل إليه leaders-api، والاسم بالوسم', () => {
    expect(MAIL_DOMAIN).toBe('demo.milestone-impact.org');
    expect(emailFor('tour-abc1', 'a')).toBe('tour-abc1-a@demo.milestone-impact.org');
    expect(nameFor('tour-abc1', 'جهة')).toBe('[tour-abc1] جهة');
    expect(emailLike('tour-abc1')).toBe("'tour-abc1-%@demo.milestone-impact.org'");
    expect(nameLike('tour-abc1')).toBe("'[tour-abc1] %'");
  });
  it('كل جذر وكل أثر مشروط بالوسم، فلا يلتقط وسم جولة صفوف جولة أخرى ولا صفوفًا حقيقية', () => {
    for (const r of ROOTS) { const w = r.where('tour-abc1'); expect(w).toMatch(/tour-abc1/); expect(w).not.toMatch(/tour-abc2/); }
    for (const t of TRACES) { const w = t.where('tour-abc1', []); expect(w === 'false' || /tour-abc1/.test(w)).toBe(true); }
    expect(ROOTS.map((r) => r.table)).toEqual(expect.arrayContaining(['leaders.participants', 'leaders.organizations', 'leaders.cohorts', 'public.admin_users']));
  });
  it('سجل الموافقات المجمّد لا يُحذف منه ولا يُكتب فيه: أي صف لمعرّفات الجولة يُعد أثرًا باقيًا', () => {
    const c = TRACES.find((t) => t.table === 'leaders.consent_events');
    expect(c.ledger).toBe(true);
    expect(c.where('tour-abc1', ['p1'])).toBe("subject_id in ('p1')");
  });
  it('طابور البريد أثر يُحذف بعنوان الوسم وبمرجع المعرّفات', () => {
    const w = TRACES.find((t) => t.table === 'leaders.mail_queue').where('tour-abc1', ['p1']);
    expect(w).toMatch("'tour-abc1-%@demo.milestone-impact.org'");
    expect(w).toMatch("'participant:p1'");
    expect(w).toMatch("'rater:p1'");
  });
  it('نمط الوسم لا يلتقط بريدًا حقيقيًا يشبهه', () => {
    const like = (pat, v) => new RegExp(`^${pat.slice(1, -1).replace(/[.[\]]/g, '\\$&').replace(/%/g, '.*')}$`).test(v);
    const pat = emailLike('tour-abc1');
    expect(like(pat, 'tour-abc1-a@demo.milestone-impact.org')).toBe(true);
    expect(like(pat, 'tour-abc1-a@gmail.com')).toBe(false);
    expect(like(pat, 'tour-abc12-a@demo.milestone-impact.org')).toBe(false);
    expect(like(pat, 'x.tour-abc1-a@demo.milestone-impact.org')).toBe(false);
  });
});

describe('الاكتشاف وترتيب الحذف', () => {
  it('يتبع التقييد والتتالي ولا يتبع التصفير، ولا يمس الصفوف الحقيقية', async () => {
    const t = world();
    const { found, leaves } = await discover(fakeDb(t, EDGES, KEYS), EDGES, KEYS, ROOT_SET);
    expect([...found.get('leaders.participants')].sort()).toEqual(['a', 'b']);
    expect([...found.get('leaders.enrollments')].sort()).toEqual(['e1', 'e2']);
    expect([...found.get('leaders.certificates')]).toEqual(['cert1']);
    expect([...found.get('leaders.cert_events')]).toEqual(['ev1']);   // عبر عمود غير المفتاح (serial)
    expect(leaves).toEqual([{ table: 'leaders.tags', column: 'participant_id', values: ['a', 'b'], parent: 'leaders.participants' }]);
    for (const s of found.values()) for (const id of s) expect(id).not.toMatch(/real|S2|ev2|e3|cert2/);
  });
  it('الأبناء قبل الآباء، والإشارة إلى الجدول نفسه لا تعد حلقة', () => {
    const found = new Map([['p', new Set(['1'])], ['c', new Set(['2'])], ['g', new Set(['3'])], ['o', new Set(['4'])]]);
    const deps = new Map([['o', new Set(['p'])], ['p', new Set(['c', 'p'])], ['c', new Set(['g'])]]);
    const order = deleteOrder(found, deps);
    expect(order.indexOf('g')).toBeLessThan(order.indexOf('c'));
    expect(order.indexOf('c')).toBeLessThan(order.indexOf('p'));
    expect(order.indexOf('p')).toBeLessThan(order.indexOf('o'));
  });
  it('حلقة بين جدولين مختلفين تُسقط الحذف بدل حذف ناقص', () => {
    const found = new Map([['x', new Set(['1'])], ['y', new Set(['2'])]]);
    expect(() => deleteOrder(found, new Map([['x', new Set(['y'])], ['y', new Set(['x'])]]))).toThrow(/حلقة/);
  });
  it('purge يحذف كل صفوف الوسم بترتيب لا تعترضه المفاتيح، ويبقي الحقيقي كما هو', async () => {
    const t = world();
    const db = fakeDb(t, EDGES, KEYS);
    const { done } = await purge(db, EDGES, KEYS, ROOT_SET);
    expect(t['leaders.participants'].map((r) => r.id)).toEqual(['real']);
    expect(t['leaders.organizations'].map((r) => r.id)).toEqual(['real-org']);
    expect(t['leaders.cohorts'].map((r) => r.id)).toEqual(['real-c']);
    expect(t['leaders.enrollments'].map((r) => r.id)).toEqual(['e3']);
    expect(t['leaders.certificates'].map((r) => r.id)).toEqual(['cert2']);
    expect(t['leaders.cert_events'].map((r) => r.id)).toEqual(['ev2']);
    expect(t['leaders.tags']).toEqual([{ participant_id: 'real', tag: 'y' }]);
    const at = (x) => db.deleted.indexOf(x);
    expect(at('leaders.cert_events')).toBeLessThan(at('leaders.certificates'));
    expect(at('leaders.certificates')).toBeLessThan(at('leaders.participants'));
    expect(at('leaders.enrollments')).toBeLessThan(at('leaders.cohorts'));
    expect(at('leaders.cohorts')).toBeLessThan(at('leaders.organizations'));
    expect(done.reduce((n, d) => n + d.n, 0)).toBe(2 + 2 + 1 + 1 + 1 + 1 + 2);
  });
  it('الترتيب المعكوس يرفضه الخادم الوهمي: الاختبار يقيس شيئًا حقيقيًا', async () => {
    const t = world();
    await expect(fakeDb(t, EDGES, KEYS).del('leaders.participants', 'id', ['a'])).rejects.toThrow(/FK/);
  });
  it('جولة بلا صفوف لا تحذف شيئًا', async () => {
    const t = world();
    const db = fakeDb(t, EDGES, KEYS);
    const { done } = await purge(db, EDGES, KEYS, [{ table: 'leaders.participants', ids: [] }]);
    expect(done).toEqual([]);
    expect(db.deleted).toEqual([]);
  });
});

describe('الحذف في معاملة واحدة', () => {
  it('المحوّل يجمع العبارات بترتيب purge ولا ينفذ شيئًا، والمعاملة تبدأ بمفتاح الصيانة وتنتهي بالالتزام', async () => {
    const calls = [];
    const t = world();
    const fake = fakeDb(t, EDGES, KEYS);
    const db = { ...batchAdapter((s) => { calls.push(s); return ''; }), ids: fake.ids, values: fake.values };
    await purge(db, EDGES, KEYS, ROOT_SET);
    expect(calls).toEqual([]);
    const sqlText = transactionOf(db.statements);
    const lines = sqlText.split('\n');
    expect(lines[0]).toBe('begin;');
    expect(lines[1]).toMatch(/set local leaders.audit_maintenance/);
    expect(lines.at(-1)).toBe('commit;');
    const at = (x) => lines.findIndex((l) => l.startsWith(`delete from ${x} `));
    expect(at('leaders.cert_events')).toBeLessThan(at('leaders.certificates'));
    expect(at('leaders.certificates')).toBeLessThan(at('leaders.participants'));
    expect(at('leaders.cohorts')).toBeLessThan(at('leaders.organizations'));
  });
  it('العبارات تُقسم كل 500 قيمة وتقتبس القيم', () => {
    const vals = Array.from({ length: 1001 }, (_, i) => `v${i}`);
    expect(deleteStatements('x', 'id', vals)).toHaveLength(3);
    expect(deleteStatements('x', 'id', ["o'k"])[0]).toBe("delete from x where id::text in ('o''k');");
  });
  it('مفتاح مركّب أو ابن من مخطط آخر يشير إلى صفوف الجولة يُسقط الحذف قبل أي كتابة، والتصفير لا يمنع', () => {
    const found = new Map([['leaders.participants', new Set(['a'])]]);
    const u = [
      { child: 'storage.objects', name: 'obj_owner', parent: 'leaders.participants', action: 'a' },
      { child: 'leaders.pairs', name: 'pair_fk', parent: 'leaders.cohorts', action: 'r' },
      { child: 'leaders.notes', name: 'note_fk', parent: 'leaders.participants', action: 'n' },
    ];
    expect(unsupportedHits(u, found).map((h) => h.name)).toEqual(['obj_owner']);
  });
});

describe('التقرير', () => {
  it('يذكر الفحوص والحذف وما بقي', () => {
    const s = summary('tour-abc1', [{ ok: true, msg: 'م1' }, { ok: false, msg: 'م2' }], { done: [{ table: 'x', n: 2 }], left: ['y: 1', 'leaders.consent_events: 3'] });
    expect(s).toMatch('1 من 2');
    expect(s).toMatch('✗ | م2');
    expect(s).toMatch('بقي أثر');
    expect(s).toMatch('consent_events: 3');
    expect(s).toMatch('دورة 360');
    expect(summary('tour-abc1', [], { done: [], left: [] })).toMatch('لم يبق أثر');
    expect(summary('tour-abc1', [], { done: [], left: [], error: 'x' })).toMatch('تعذّر الحذف');
  });
});
