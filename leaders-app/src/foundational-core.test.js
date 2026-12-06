// نواة وثيقة المبادرة للتأسيسي (تصور الوثيقة الموحد 4.2، المرحلة م3)
// كل ترحيلات المستودع تُعاد على البنية المرجعية (PGlite) كما في lighten-migration.test.js، ثم يُطبَّق ترحيل النواة مرتين.
// الحراس: لا تنخفض جاهزية ولا حالة إرسال أي مشارك قائم (اعتُمد قبل الترحيل) في أي تركيبة مستويات، ووقت التأسيسي الجديد
// (docMinutes) 120 دقيقة أو أقل، والمتوسط والاحترافي لا يتغير لهما حقل ولا فحص ولا جاهزية.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { cleanModelFieldsOf, fieldsFor, reqColumns } from '../../supabase/functions/leaders-api/logic.js';
import {
  bindAnswers, blockingFor, canSubmit, capstoneChecks, capstoneModels, charterBinds, CHARTER_KEY, closingExcluded, closingLock, closingOpened, closingState, docMinutes, CLOSING_AFTER, modelFields, READY_MIN, readiness, sectionState,
} from '../../supabase/functions/leaders-api/capstone.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const CORE = '20261130070000_leaders_foundational_core';
const PRELUDE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const snap = async (db) => (await db.query('select id, key, dimension, min_level, sort, capstone_sort, scopes, active, title_ar, fields from leaders.learning_models order by key')).rows;
const LV = ['beginner', 'intermediate', 'advanced'];
const COMBOS = LV.flatMap((m) => LV.flatMap((i) => LV.map((l) => ({ milestone: m, impact: i, leadership: l }))));
const BEGINNER = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
const SCOPES = ['project', 'program', 'portfolio'];
const NEW = '2099-01-01T00:00:00.000Z';
const OLD = '2026-11-01T00:00:00.000Z';
// نهاية برنامج بعيدة: الفصلان الختاميان مؤجلان في التقديم الأول (closingState)
const NOW = Date.parse('2027-01-01'), END = Date.parse('2027-06-01');
let before, after, again;

beforeAll(async () => {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  for (const x of read('server/leaders-011-book-and-models.sql').match(/insert into leaders\.learning_models[\s\S]*?on conflict \(key\) do nothing;/g)) await db.exec(x);
  const files = readdirSync(join(ROOT, 'supabase/migrations')).filter((x) => x.endsWith('.sql')).sort();
  for (const f of files.filter((x) => x < `${CORE}.sql`)) {
    try { await db.exec(read(`supabase/migrations/${f}`)); } catch { await db.exec('rollback').catch(() => {}); }
    await db.exec('discard temp').catch(() => {});
  }
  before = await snap(db);
  const sql = read(`supabase/migrations/${CORE}.sql`);
  await db.exec(sql); await db.exec('discard temp');
  after = await snap(db);
  await db.exec(sql); await db.exec('discard temp');
  again = await snap(db);
}, 180000);

// ── بناء الوثيقة كما يبنيها الخادم (capstone.ts build) ──
const TEXT = 'إجابة كاملة لها معنى واضح في سياق المبادرة';
function cellFor(f, i, r) {
  const c = String(f.columns[i]);
  if (f.key === 'options' && i === 0) return r === 0 ? 'عدم التدخل' : `بديل ${r}`;
  if (/الموعد|التاريخ|البداية|النهاية/.test(c)) return `الأسبوع ${r + 1}`;
  if (/الإجمالي|التكلفة|سعر|الكمية/.test(c)) return '100';
  if (/خط الأساس|المستهدف|القيمة/.test(c)) return String(10 + r);
  return `${TEXT} ${r + 1}`;
}
const valueFor = (f, all = false) => (f.type === 'table'
  ? Array.from({ length: all ? Math.max(f.min_rows || 1, 3) : f.min_rows || 1 }, (_, r) => f.columns.map((_, i) => (all || reqColumns(f).includes(i) ? cellFor(f, i, r) : '')))
  : f.type === 'select' ? (f.options || ['نعم'])[0] : f.key === 'envelope' ? '100000' : f.key === 'end' ? 'الأسبوع 12' : TEXT);

/** @param {any[]} rows @param {any} levels @param {string} scope @param {string} since @param {(m: any) => any} answersOf @param {boolean} legacy فحوص بلا content: الفحص المانع كما كان قبل م3 */
function build(rows, levels, scope, since, answersOf, legacy = false) {
  const models = capstoneModels(rows, levels, scope);
  const initiative = 'نادي القراءة';
  const charter = answersOf(rows.find((m) => m.key === CHARTER_KEY)) || {};
  const sections = models.map((m) => {
    const raw = answersOf(m);
    const fields = modelFields(m, levels, scope, null, raw, since);
    const answers = bindAnswers(fields, raw, m.key === CHARTER_KEY ? null : { ...charterBinds(charter), initiative });
    const base = sectionState(m, fields, { answers, status: m.key === CHARTER_KEY ? 'reviewed' : 'draft' });
    // القاعدة نفسها في build (capstone.ts): الختامي خارج التقديم الأول دائمًا، ومقفل حتى يُفتح
    const closing = closingState(m.key, levels[m.dimension], END, NOW);
    const state = closing.deferred ? { ...base, counted: false, deferred: true } : closingExcluded(m.key, levels[m.dimension]) ? { ...base, counted: false, later: true } : base;
    return { model: m, fields, answers, state };
  });
  const checks = capstoneChecks({ scope, ...(legacy ? {} : { content: levels }), models: Object.fromEntries(sections.map((s) => [s.model.key, { ...s.model, fields: s.fields }])), answers: Object.fromEntries(sections.map((s) => [s.model.key, s.answers])) });
  const ready = readiness(sections.map((s) => s.state), checks);
  const gate = canSubmit({ status: 'draft', scope, initiative, card: { status: 'reviewed' }, sections: sections.map((s) => ({ ...s.state, title: s.model.title_ar })), readiness: ready, checks });
  return { sections, checks, ready, gate };
}
// ما يملؤه المشارك القائم: بحقوله كما كانت قبل الترحيل (src)، كلها أو المطلوب منها، أو نصفها في جزء من الفصول
// مولّد بذرته لكل مشارك، فتأخذ الوثيقتان قبل الترحيل وبعده الإجابات نفسها
const profile = (src, levels, scope, kind, seed) => {
  let x = seed;
  const rand = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = new Map();
  return (m) => {
    if (!m) return {};
    const o = src.find((x) => x.key === m.key);
    if (!o) return {};
    if (!pick.has(m.key)) pick.set(m.key, kind === 'partial' ? rand() < 0.6 : true);
    if (!pick.get(m.key)) return {};
    const fs = fieldsFor(o.fields, levels[o.dimension], scope, false, null, false, OLD);
    return Object.fromEntries(fs.filter((f) => kind === 'all' || f.required !== false || rand() < 0.3)
      .filter(() => kind !== 'partial' || rand() < 0.75).map((f) => [f.key, valueFor(f, kind === 'all')]));
  };
};

describe('ترحيل نواة التأسيسي', () => {
  it('آمن لإعادة التشغيل', () => expect(again).toEqual(after));
  it('لا يحذف حقلًا ولا فصلًا', () => {
    const keys = (rows) => rows.map((m) => `${m.key}:${m.fields.map((f) => f.key).sort().join(',')}`);
    expect(keys(after)).toEqual(keys(before));
  });
  it('حفظ اللوحة (cleanModelFieldsOf) يبقي الخاصيات كما كتبها الترحيل', () => {
    for (const m of after) for (const f of cleanModelFieldsOf(m.fields)) {
      const o = m.fields.find((x) => x.key === f.key);
      for (const k of ['deepen_after', 'bind_after', 'bind_beginner', 'required_after', 'min_level', ...(o.min_rows_beginner < o.min_rows ? ['min_rows_beginner'] : [])]) expect(f[k], `${m.key}.${f.key}.${k}`).toEqual(o[k] ?? undefined);
    }
  });
});

describe('سقف الوقت: التأسيسي الجديد 120 دقيقة أو أقل', () => {
  it('docMinutes في التقديم الأول ≤ 120 لكل نطاق وكل محور أولوية، وكان فوقها قبل الترحيل', () => {
    for (const scope of SCOPES) for (const priority of [null, 'milestone', 'impact', 'leadership']) {
      expect(docMinutes(after, BEGINNER, scope, priority, NEW, END, NOW), `${scope} ${priority}`).toBeLessThanOrEqual(120);
    }
    expect(docMinutes(before, BEGINNER, 'project', null, NEW, END, NOW)).toBeGreaterThan(120);
  });
  // قرار المالك 2026-11-29: الفصلان الختاميان مؤجلان دائمًا عن التقديم الأول، عُرفت النهاية أم لا
  it('التقديم الأول ≤ 120 في كل الحالات: نهاية مجهولة، وبعيدة، وداخل آخر أسبوعين', () => {
    const lastWeeks = END - 5 * 864e5;
    for (const scope of SCOPES) for (const priority of [null, 'milestone', 'impact', 'leadership']) {
      for (const [end, now] of [[null, NOW], [END, NOW], [END, lastWeeks]]) {
        expect(docMinutes(after, BEGINNER, scope, priority, NEW, end, now), `${scope} ${priority} ${end}`).toBeLessThanOrEqual(120);
      }
    }
  });
  it('بلا نهاية معروفة: الختامي مقفل حتى اعتماد الوثيقة بسطر سببه، ويُفتح بعده وينبَّه مرة', () => {
    const models = [{ key: 'impact-report', dimension: 'impact' }, { key: 'transformation-story', dimension: 'leadership' }];
    for (const status of [null, 'draft', 'submitted', 'returned']) {
      expect(closingState('impact-report', 'beginner', null, NOW, status)).toEqual({ deferred: true, opens_at: null, after: 'approval' });
      expect(closingLock('impact-report', 'beginner', null, NOW, status)).toMatch(/بعد اعتماد وثيقتك/);
      expect(closingOpened(models, BEGINNER, null, NOW, status)).toEqual([]);
    }
    for (const status of CLOSING_AFTER) {
      expect(closingState('impact-report', 'beginner', null, NOW, status).deferred).toBe(false);
      expect(closingOpened(models, BEGINNER, null, NOW, status).map((m) => m.key)).toEqual(['impact-report', 'transformation-story']);
    }
    // النهاية المعروفة: التاريخ وحده يفتحه، وسببه آخر أسبوعين
    expect(closingLock('impact-report', 'beginner', END, NOW, 'approved')).toMatch(/آخر أسبوعين/);
  });
  it('النواة ستة فصول مطلوبة، والبقية تعمّق أو مؤجلة', () => {
    const counted = capstoneModels(after, BEGINNER, 'project').filter((m) => !closingState(m.key, 'beginner', END, NOW).deferred)
      .filter((m) => modelFields(m, BEGINNER, 'project', null, null, NEW).some((f) => f.required !== false)).map((m) => m.key);
    // بترتيب الوثيقة بوحدات العدسة (doc-order.js، قرار المالك 2026-12-06): البطاقة، لماذا هذا الحل، كيف تعرف أنك نجحت، الخطة، من معك
    expect(counted).toEqual(['initiative-charter', 'options-analysis', 'theory-of-change', 'benefits-register', 'milestone-register', 'cost-plan', 'raid']);
    // الفصل السادس «القياس والمنافع وسلسلة التغيير» فصلان في الشفرة (نظرية التغيير وسجل المنافع)، يجمعهما العرض
  });
  it('التأسيسي الجديد يملأ النواة وحدها فيبلغ الجاهزية ويُسمح له بالإرسال', () => {
    for (const scope of SCOPES) {
      const r = build(after, BEGINNER, scope, NEW, (m) => (m ? Object.fromEntries(modelFields(m, BEGINNER, scope, null, null, NEW).filter((f) => f.required !== false && !f.bind).map((f) => [f.key, valueFor(f)])) : {}));
      expect(r.sections.filter((s) => !s.state.complete && !s.state.deferred).map((s) => `${s.model.key}: ${s.state.missing}`), scope).toEqual([]);
      expect(r.ready, scope).toBeGreaterThanOrEqual(READY_MIN);
      expect(r.gate, scope).toEqual({ ok: true });
    }
  });
});

describe('مطابقة: لا تنخفض جاهزية ولا حالة إرسال أي مشارك قائم', () => {
  it('كل تركيبة مستويات ونطاق، بإجابات كاملة ومطلوبة وجزئية: الجاهزية لا تنقص، والمسموح له يبقى مسموحًا', () => {
    let n = 0;
    for (const levels of COMBOS) for (const scope of SCOPES) for (const kind of ['all', 'required', 'partial', 'partial', 'partial']) {
      const a1 = profile(before, levels, scope, kind, n + 11), a2 = profile(before, levels, scope, kind, n + 11);
      const b = build(before, levels, scope, OLD, a1, true), a = build(after, levels, scope, OLD, a2);
      const tag = `${JSON.stringify(levels)} ${scope} ${kind}`;
      expect(a.ready, tag).toBeGreaterThanOrEqual(b.ready);
      if (b.gate.ok) expect(a.gate, tag).toEqual({ ok: true });
      // الفصول التي تُحسب في الجاهزية كما كانت: لا يصير فصل اختياريًا لمن بدأ قبل الترحيل
      expect(a.sections.map((s) => [s.model.key, s.state.counted !== false]), tag).toEqual(b.sections.map((s) => [s.model.key, s.state.counted !== false]));
      n++;
    }
    expect(n).toBe(27 * 3 * 5);
  });
  it('القائم يرى حقوله كما كانت: لا ربط للهدف، ولا تعمّق، والمستفيدون اختياريون', () => {
    const ms = modelFields(after.find((m) => m.key === 'milestone-register'), BEGINNER, 'project', null, null, OLD).find((f) => f.key === 'goal');
    expect(ms.bind).toBeUndefined();
    expect(capstoneModels(after, BEGINNER, 'project').flatMap((m) => modelFields(m, BEGINNER, 'project', null, null, OLD)).filter((f) => f.deepen)).toEqual([]);
    expect(modelFields(after.find((m) => m.key === CHARTER_KEY), BEGINNER, 'project', null, null, OLD).find((f) => f.key === 'beneficiaries').required).toBe(false);
  });
});

describe('المتوسط والاحترافي لم يتغيرا', () => {
  // ما يكتبه الترحيل ولا يقرؤه غير التأسيسي، والمستفيدون للجدد (قرار المالك)، وترتيب حقول البطاقة
  const strip = (fs, since) => Object.fromEntries(fs.map(({ deepen_after, bind_after, bind_beginner, hide_beginner_after, min_rows_beginner, ...f }) => {
    if (f.key === 'beneficiaries') { delete f.required_after; if (since === NEW) f.required = false; }
    return [f.key, f];
  }));
  it('حقول كل فصل لكل مستوى غير تأسيسي ونطاق ومحور، للقائم والجديد', () => {
    const by = Object.fromEntries(before.map((m) => [m.key, m]));
    for (const m of after) for (const lv of ['intermediate', 'advanced']) for (const scope of SCOPES) for (const primary of [false, true]) for (const since of [OLD, NEW]) {
      expect(strip(fieldsFor(m.fields, lv, scope, primary, null, false, since), since), `${m.key} ${lv} ${scope} ${since}`)
        .toEqual(strip(fieldsFor(by[m.key].fields, lv, scope, primary, null, false, since), since));
    }
  });
  it('المستفيدون وعددهم مطلوبون للجديد بأي مستوى', () => {
    for (const lv of LV) expect(fieldsFor(after.find((m) => m.key === CHARTER_KEY).fields, lv, 'project', false, null, false, NEW).find((f) => f.key === 'beneficiaries').required).toBe(true);
  });
  it('الفحوص والجاهزية وحالة الإرسال كما قبل الترحيل لكل تركيبة لا تأسيسي فيها', () => {
    const fillAll = (m) => (m ? Object.fromEntries(fieldsFor(before.find((x) => x.key === m.key).fields, 'advanced', 'program', true, null, false, NEW).map((f) => [f.key, valueFor(f, true)])) : {});
    for (const levels of COMBOS.filter((l) => !Object.values(l).includes('beginner'))) for (const scope of SCOPES) for (const since of [OLD, NEW]) {
      const b = build(before, levels, scope, since, fillAll, true), a = build(after, levels, scope, since, fillAll);
      expect(a.checks, JSON.stringify(levels)).toEqual(b.checks);
      expect(a.ready).toBe(b.ready);
      expect(a.gate).toEqual(b.gate);
    }
  });
});

describe('إزالة التكرار', () => {
  it('الهدف في المعالم يُقرأ من «الهدف الأكبر» للتأسيسي الجديد، ولا يدخل وقته', () => {
    const m = after.find((x) => x.key === 'milestone-register');
    const goal = modelFields(m, BEGINNER, 'project', null, null, NEW).find((f) => f.key === 'goal');
    expect(goal.bind).toBe('objective');
    const fields = modelFields(m, BEGINNER, 'project', null, null, NEW);
    expect(bindAnswers(fields, { goal: 'قديم' }, charterBinds({ title: 'نادي', objective: 'رفع القراءة' })).goal).toBe('رفع القراءة');
    // للمتوسط يبقى حقلًا يكتبه
    expect(modelFields(m, { ...BEGINNER, milestone: 'intermediate' }, 'project', null, null, NEW).find((f) => f.key === 'goal').bind).toBeUndefined();
    // الصيغة الأولى (اسم المبادرة نصًا) كما هي
    expect(bindAnswers([{ key: 'project', bind: 'initiative' }], {}, 'تحول').project).toBe('تحول');
  });
  it('مشغّل الحل يُخفى من بطاقة التأسيسي، ويبقى لمن كتب فيه (لا فقد)، وفي الاستدامة', () => {
    const c = after.find((x) => x.key === CHARTER_KEY);
    expect(fieldsFor(c.fields, 'beginner', 'project', false, null, false, NEW).find((f) => f.key === 'operator')).toBeUndefined();
    expect(fieldsFor(c.fields, 'beginner', 'project', false, { operator: 'إدارة النشاط' }, false, NEW).find((f) => f.key === 'operator')).toMatchObject({ kept: true, required: false });
    // التأسيسي القائم (قبل الترحيل) يرى بطاقته كما كانت: الإخفاء محكوم بالوقت
    const old = before.find((x) => x.key === CHARTER_KEY);
    const { hide_beginner_after, ...was } = fieldsFor(c.fields, 'beginner', 'project', false, null, false, OLD).find((f) => f.key === 'operator');
    expect(hide_beginner_after).toBeTruthy();
    expect(was).toEqual(fieldsFor(old.fields, 'beginner', 'project', false, null, false, OLD).find((f) => f.key === 'operator'));
    expect(fieldsFor(c.fields, 'intermediate', 'project', false, null, false, NEW).find((f) => f.key === 'operator')).toBeTruthy();
    expect(fieldsFor(after.find((x) => x.key === 'change-sustain').fields, 'beginner', 'project', false, null, false, NEW).find((f) => f.key === 'handover')).toBeTruthy();
  });
  it('المستفيدون بعد المشكلة في البطاقة، خارج «تعمّق إن شئت»', () => {
    const keys = after.find((x) => x.key === CHARTER_KEY).fields.map((f) => f.key);
    expect(keys.indexOf('beneficiaries')).toBe(keys.indexOf('problem') + 1);
    const g = after.find((x) => x.key === CHARTER_KEY).fields.findIndex((f) => f.group);
    expect(keys.indexOf('beneficiaries')).toBeLessThan(g);
  });
});

describe('الفحوص المانعة الأربعة', () => {
  const M = (dim) => ({ 'cost-plan': { dimension: dim }, raid: { dimension: dim }, 'benefits-register': { dimension: 'impact' }, governance: { dimension: 'leadership' } });
  it('تنبيه للتأسيسي في إطار فصلها، ومانعة للمتوسط والاحترافي، وبلا مستويات كما كانت', () => {
    expect(blockingFor('cost-envelope', M('milestone'), BEGINNER)).toBe(false);
    expect(blockingFor('risk-owner', M('milestone'), BEGINNER)).toBe(false);
    expect(blockingFor('benefit-owner', M('milestone'), BEGINNER)).toBe(false);
    for (const lv of ['intermediate', 'advanced']) {
      const l = { milestone: lv, impact: lv, leadership: lv };
      for (const k of ['raci-a', 'cost-envelope', 'benefit-owner', 'risk-owner']) expect(blockingFor(k, M('milestone'), l), `${k} ${lv}`).toBe(true);
    }
    expect(blockingFor('cost-envelope', M('milestone'), null)).toBe(true);
    expect(blockingFor('do-nothing', M('milestone'), null)).toBe(false);
  });
  it('فحص التكلفة الفاشل لا يمنع التأسيسي، ويمنع المتوسط', () => {
    const cost = { dimension: 'milestone', fields: [{ key: 'items', type: 'table', columns: ['رمز الحزمة', 'البند', 'الكمية', 'سعر الوحدة', 'الإجمالي'] }, { key: 'envelope', type: 'text' }] };
    const ans = { 'cost-plan': { items: [['', 'كتب', '', '', '900']], envelope: '100' } };
    const of = (lv) => capstoneChecks({ scope: 'project', content: { milestone: lv }, models: { 'cost-plan': cost }, answers: ans }).find((c) => c.key === 'cost-envelope');
    expect(of('beginner')).toMatchObject({ ok: false });
    expect(of('beginner').blocking).toBeUndefined();
    expect(of('intermediate')).toMatchObject({ ok: false, blocking: true });
  });
});
