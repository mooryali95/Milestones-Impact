// نوع المبادرة (تصور م6، الخيار أ): الحقل في البطاقة للتأسيسي أولًا، والأمثلة بحسب النوع على حقول الكتيب.
// كل ترحيلات المستودع تُعاد على البنية المرجعية (PGlite) كما في lighten-migration.test.js، ثم يُعاد ترحيلا م6 مرة ثانية.
// الحارس الأول: النوع لا يغيّر الإلزام ولا الفحوص ولا الجاهزية ولا التقديم (مقارنة بنوع وبدونه)، ولا يظهر للمتوسط والاحترافي.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';
import { cleanModelFieldsOf, fieldsFor, reqColumns } from '../../supabase/functions/leaders-api/logic.js';
import { bindAnswers, canSubmit, capstoneChecks, capstoneModels, CHARTER_KEY, modelFields, readiness, sectionState } from '../../supabase/functions/leaders-api/capstone.js';
import { cleanExamplesByType, cleanInitiativeTypes, exampleForType, hintForType, initiativeTypeAllowed, initiativeTypeField, initiativeTypeKey, INITIATIVE_TYPE_KEYS } from '../../supabase/functions/leaders-api/initiative-type.js';

const ROOT = join(__dirname, '../..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
export const M6 = ['20261130800000_leaders_initiative_type_field', '20261130810000_leaders_initiative_type_examples'];
const PRELUDE = `create role anon; create role authenticated; create role service_role; create schema auth; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
  create function auth.role() returns text language sql as 'select null::text';
  create function auth.jwt() returns jsonb language sql as 'select null::jsonb';`;
const snap = async (db) => (await db.query('select id, key, dimension, min_level, sort, capstone_sort, scopes, active, title_ar, fields from leaders.learning_models order by key')).rows;
const BEGINNER = { milestone: 'beginner', impact: 'beginner', leadership: 'beginner' };
const MID = { milestone: 'intermediate', impact: 'intermediate', leadership: 'intermediate' };
const NEW = '2099-01-01T00:00:00.000Z';
let after, again;

beforeAll(async () => {
  const db = new PGlite();
  await db.exec(PRELUDE);
  await db.exec(read('supabase/schema/baseline.sql'));
  for (const x of read('server/leaders-011-book-and-models.sql').match(/insert into leaders\.learning_models[\s\S]*?on conflict \(key\) do nothing;/g)) await db.exec(x);
  const files = readdirSync(join(ROOT, 'supabase/migrations')).filter((x) => x.endsWith('.sql')).sort();
  for (const f of files) {
    try { await db.exec(read(`supabase/migrations/${f}`)); } catch { await db.exec('rollback').catch(() => {}); }
    await db.exec('discard temp').catch(() => {});
  }
  after = await snap(db);
  for (const m of M6) { await db.exec(read(`supabase/migrations/${m}.sql`)); await db.exec('discard temp'); }
  again = await snap(db);
}, 240000);

const charter = () => after.find((m) => m.key === CHARTER_KEY);
const TEXT = 'إجابة كاملة لها معنى واضح في سياق المبادرة';
function cellFor(f, i, r) {
  const c = String(f.columns[i]);
  if (f.key === 'options' && i === 0) return r === 0 ? 'عدم التدخل' : `بديل ${r}`;
  if (/الموعد|التاريخ|البداية|النهاية/.test(c)) return `الأسبوع ${r + 1}`;
  if (/الإجمالي|التكلفة|سعر|الكمية/.test(c)) return '100';
  if (/خط الأساس|المستهدف|القيمة/.test(c)) return String(10 + r);
  return `${TEXT} ${r + 1}`;
}
const valueFor = (f) => (f.type === 'table'
  ? Array.from({ length: f.min_rows || 1 }, (_, r) => f.columns.map((_, i) => (reqColumns(f).includes(i) ? cellFor(f, i, r) : '')))
  : f.type === 'select' ? (f.options || ['نعم'])[0] : f.key === 'envelope' ? '100000' : f.key === 'end' ? 'الأسبوع 12' : TEXT);
const fill = (m, levels) => Object.fromEntries(modelFields(m, levels, 'project', null, null, NEW).filter((f) => f.required !== false).map((f) => [f.key, valueFor(f)]));

function build(levels, type) {
  const models = capstoneModels(after, levels, 'project');
  const sections = models.map((m) => {
    const raw = { ...fill(m, levels), ...(m.key === CHARTER_KEY && type !== undefined ? { initiative_type: type } : {}) };
    const fields = modelFields(m, levels, 'project', null, raw, NEW);
    const answers = bindAnswers(fields, raw, m.key === CHARTER_KEY ? null : 'نادي القراءة');
    const state = sectionState(m, fields, { answers, status: m.key === CHARTER_KEY ? 'reviewed' : 'draft' });
    return { model: m, fields, answers, state };
  });
  const checks = capstoneChecks({ scope: 'project', models: Object.fromEntries(sections.map((s) => [s.model.key, { ...s.model, fields: s.fields }])), answers: Object.fromEntries(sections.map((s) => [s.model.key, s.answers])) });
  const ready = readiness(sections.map((s) => s.state), checks);
  const gate = canSubmit({ status: 'draft', scope: 'project', initiative: 'نادي القراءة', card: { status: 'reviewed' }, sections: sections.map((s) => ({ ...s.state, title: s.model.title_ar })), readiness: ready, checks });
  return { states: sections.map((s) => s.state), required: sections.map((s) => s.fields.filter((f) => f.required !== false).map((f) => f.key)), checks, ready, gate };
}

describe('6.1 حقل نوع المبادرة', () => {
  it('الترحيل آمن لإعادة التشغيل', () => expect(again).toEqual(after));
  it('الحقل في البطاقة بعد «أين تُنفَّذ»، اختياري للتأسيسي وحده، بالأنواع الثلاثة و«أخرى»', () => {
    const fs = charter().fields;
    const i = fs.findIndex((f) => f.key === 'initiative_type');
    expect(fs[i - 1].key).toBe('context');
    expect(fs[i]).toMatchObject({ type: 'select', required: false, only_beginner: true, options: ['مجتمعية أو تطوعية', 'تحسين داخلي', 'تحول رقمي', 'أخرى'] });
    expect(fieldsFor(fs, 'beginner').some((f) => f.key === 'initiative_type')).toBe(true);
    expect(fieldsFor(fs, 'intermediate').some((f) => f.key === 'initiative_type')).toBe(false);
    expect(fieldsFor(fs, 'advanced').some((f) => f.key === 'initiative_type')).toBe(false);
    // «لا فقد»: من اختار نوعًا ثم صار متوسطًا يبقى اختياره ظاهرًا غير مطلوب
    expect(fieldsFor(fs, 'intermediate', null, false, { initiative_type: 'تحول رقمي' }).find((f) => f.key === 'initiative_type')).toMatchObject({ required: false, kept: true });
  });
  it('حفظ اللوحة لا يُسقط only_beginner', () => {
    const f = charter().fields.find((x) => x.key === 'initiative_type');
    expect(cleanModelFieldsOf([f])[0]).toMatchObject({ only_beginner: true, required: false });
  });
  for (const [name, levels] of [['التأسيسي', BEGINNER], ['المتوسط', MID]]) {
    it(`${name}: النوع لا يغيّر المطلوب ولا الفحوص ولا الجاهزية ولا التقديم`, () => {
      const base = build(levels, undefined);
      for (const t of ['مجتمعية أو تطوعية', 'تحسين داخلي', 'تحول رقمي', 'أخرى', '']) {
        const r = build(levels, t);
        expect(r.required).toEqual(base.required);
        expect(r.states.map((s) => [s.complete, s.missing])).toEqual(base.states.map((s) => [s.complete, s.missing]));
        expect(r.checks).toEqual(base.checks);
        expect(r.ready).toBe(base.ready);
        expect(r.gate).toEqual(base.gate);
      }
    });
  }
});

describe('أدوات النوع', () => {
  it('المفتاح من النص، و«أخرى» والفراغ بلا مفتاح', () => {
    expect(initiativeTypeKey('تحسين داخلي')).toBe('internal');
    expect(initiativeTypeKey('أخرى')).toBe(null);
    expect(initiativeTypeKey('')).toBe(null);
  });
  it('الأنواع المتاحة: الافتراض الثلاثة، والمنظف بترتيبه الثابت بلا مجهول', () => {
    expect(cleanInitiativeTypes(undefined)).toEqual([...INITIATIVE_TYPE_KEYS]);
    expect(cleanInitiativeTypes(['digital', 'x', 'community', 'digital'])).toEqual(['community', 'digital']);
    expect(cleanInitiativeTypes([])).toEqual([]);
  });
  it('الإتاحة: الفراغ و«أخرى» دائمًا، والنوع المغلق لا', () => {
    expect(initiativeTypeAllowed('', [])).toBe(true);
    expect(initiativeTypeAllowed('أخرى', [])).toBe(true);
    expect(initiativeTypeAllowed('تحول رقمي', ['community'])).toBe(false);
    expect(initiativeTypeAllowed('مجتمعية أو تطوعية', ['community'])).toBe(true);
  });
  it('الخيارات بما يتيحه البرنامج، والإجابة الحالية تبقى', () => {
    const f = { key: 'initiative_type', type: 'select', options: ['مجتمعية أو تطوعية', 'تحسين داخلي', 'تحول رقمي', 'أخرى'] };
    expect(initiativeTypeField(f, ['internal']).options).toEqual(['تحسين داخلي', 'أخرى']);
    expect(initiativeTypeField(f, ['internal'], 'تحول رقمي').options).toEqual(['تحسين داخلي', 'تحول رقمي', 'أخرى']);
    const other = { key: 'title', type: 'text' };
    expect(initiativeTypeField(other, [])).toBe(other);
  });
  it('مثال النوع يرجع إلى العام حين يغيب أو مع «أخرى»', () => {
    const f = { examples_by_type: { community: 'مثال مجتمعي', digital: ' ' } };
    expect(exampleForType(f, 'مجتمعية أو تطوعية')).toBe('مثال مجتمعي');
    expect(exampleForType(f, 'community')).toBe('مثال مجتمعي');
    expect(exampleForType(f, 'تحول رقمي')).toBe(null);
    expect(exampleForType(f, 'أخرى')).toBe(null);
    expect(exampleForType({}, 'تحسين داخلي')).toBe(null);
  });
  it('أمثلة الأنواع تُنظف: مفاتيح معروفة ونص مقصوص', () => {
    expect(cleanExamplesByType({ community: ' أ ', bad: 'x', internal: '' })).toEqual({ community: 'أ' });
    expect(cleanExamplesByType(null)).toEqual({});
    expect(cleanExamplesByType({ digital: 'ب'.repeat(400) }).digital.length).toBe(300);
  });
});

describe('6.2 أمثلة الأنواع', () => {
  const CORE = ['title', 'objective', 'problem', 'in_scope', 'out_scope', 'deliverables'];
  it('ستة حقول في النواة بمثال لكل نوع، بلا شَرطات', () => {
    for (const k of CORE) {
      const f = charter().fields.find((x) => x.key === k);
      expect(Object.keys(f.examples_by_type || {}).sort(), k).toEqual([...INITIATIVE_TYPE_KEYS].sort());
      for (const t of Object.values(f.examples_by_type)) expect(t).not.toMatch(/[—–]/);
    }
  });
  it('التأسيسي يرى مثال نوعه في التلميح، و«أخرى» والفراغ يريان العام', () => {
    const f = fieldsFor(charter().fields, 'beginner').find((x) => x.key === 'title');
    expect(f.hint).toMatch(/مثال: ساعة رقمية/);
    expect(hintForType(f.hint, f, 'تحسين داخلي')).toBe('اسم قصير يُفهم منه ما تفعله، يظهر في كل فصول وثيقتك. مثال: تقليص زمن صرف العهد في الإدارة');
    expect(hintForType(f.hint, f, 'أخرى')).toBe(f.hint);
    expect(hintForType(f.hint, f, '')).toBe(f.hint);
    expect(hintForType(null, f, 'digital')).toBe('مثال: طلب الإجازة إلكترونيًا بدل النموذج الورقي');
  });
  it('حفظ اللوحة يبقي أمثلة الأنواع', () => {
    const f = charter().fields.find((x) => x.key === 'problem');
    expect(cleanModelFieldsOf([f])[0].examples_by_type).toEqual(f.examples_by_type);
  });
  it('تبديل النوع لا يمس الإجابات: الحقول نفسها والإجابات تُقرأ كما هي', () => {
    const a = { title: 'س', initiative_type: 'تحول رقمي' };
    const keys = (t) => fieldsFor(charter().fields, 'beginner', null, false, { ...a, initiative_type: t }).map((f) => [f.key, f.required]);
    expect(keys('مجتمعية أو تطوعية')).toEqual(keys('تحول رقمي'));
  });
});

describe('6.3 الإتاحة والتصدير والوسم', async () => {
  const { capstoneConfig, capstoneSettingsDiff } = await import('../../supabase/functions/leaders-api/capstone.js');
  const { charterData, initiativeTypeOf } = await import('../../supabase/functions/leaders-api/business-case.js');
  const doc = (type) => ({ sections: [{ key: 'initiative-charter', fields: [{ key: 'title', value: 'نادي القراءة' }, { key: 'initiative_type', value: type }] }] });
  it('الافتراض الأنواع الثلاثة ولا يُحفظ، والفرق يُحفظ وحده فيُجمَّد مع النسخة', () => {
    expect(capstoneConfig(null).initiative_types).toEqual(['community', 'internal', 'digital']);
    expect(capstoneSettingsDiff({ initiative_types: ['digital', 'community', 'internal'] })).toEqual({});
    expect(capstoneSettingsDiff({ initiative_types: ['digital', 'internal'] })).toEqual({ initiative_types: ['internal', 'digital'] });
    expect(capstoneSettingsDiff({ initiative_types: [] })).toEqual({ initiative_types: [] });
    expect(capstoneConfig({ initiative_types: 'x' }).initiative_types).toEqual(['community', 'internal', 'digital']);
  });
  it('سطر واحد في رأس البطاقة المصدَّرة، ويُترك فارغًا أو مع «أخرى»', () => {
    expect(charterData(doc('تحول رقمي')).rows.filter(([k]) => k === 'نوع المبادرة')).toEqual([['نوع المبادرة', 'تحول رقمي']]);
    expect(charterData(doc('أخرى')).rows.some(([k]) => k === 'نوع المبادرة')).toBe(false);
    expect(charterData(doc('')).rows.some(([k]) => k === 'نوع المبادرة')).toBe(false);
    // لا يُكرر في فصل البطاقة المطبوع
    expect(readFileSync(join(ROOT, 'src/lib/brand/capstone.js'), 'utf8')).toMatch(/CHARTER_FIELDS = new Set\(\[[^\]]*'initiative_type'/);
  });
  it('وسم المستشار من الوثيقة، و«أخرى» بلا وسم', () => {
    expect(initiativeTypeOf(doc('تحسين داخلي'))).toBe('تحسين داخلي');
    expect(initiativeTypeOf(doc('أخرى'))).toBe(null);
    expect(initiativeTypeOf({ sections: [] })).toBe(null);
  });
  it('الحفظ يرفض نوعًا غير متاح، والقراءة تقصر الخيارات على المتاح', () => {
    const src = readFileSync(join(ROOT, 'supabase/functions/leaders-api/participant.ts'), 'utf8');
    expect(src).toMatch(/initiativeTypeField\(f, allowed/);
    expect(src.match(/const m = await typedModel\(p, await myModel\(p, b\.id\)\);/g)).toHaveLength(2);
    expect(src).toMatch(/'type_unavailable'/);
  });
});

describe('6.4 مرساة الأسابيع من بداية الدفعة', async () => {
  const { weekAnchorAr } = await import('../../supabase/functions/leaders-api/capstone.js');
  it('دفعة بتاريخ: الأسبوع يوافق أول يومه، والمدى ببدايته', () => {
    expect(weekAnchorAr('الأسبوع 1', '2026-12-06')).toBe(weekAnchorAr('الأسبوع 1', '2026-12-06T00:00:00Z'));
    expect(weekAnchorAr('الأسبوع 1', '2026-12-06')).toMatch(/6 ديسمبر 2026/);
    expect(weekAnchorAr('الأسبوع 3', '2026-12-06')).toMatch(/20 ديسمبر 2026/);
    expect(weekAnchorAr('الأسبوع 3–5', '2026-12-06')).toMatch(/20 ديسمبر 2026/);
  });
  it('دفعة بلا تاريخ أو قيمة ليست أسبوعًا: يبقى الرقم وحده', () => {
    expect(weekAnchorAr('الأسبوع 3', null)).toBe(null);
    expect(weekAnchorAr('الأسبوع 3', '')).toBe(null);
    expect(weekAnchorAr('2027-01-01', '2026-12-06')).toBe(null);
    expect(weekAnchorAr('', '2026-12-06')).toBe(null);
  });
  it('الخادم يرسل بداية الدفعة إلا المفتوحة العامة، والواجهة تقرؤها', () => {
    const src = readFileSync(join(ROOT, 'supabase/functions/leaders-api/participant.ts'), 'utf8');
    expect(src).toMatch(/!c\.is_default && c\.starts_on/);
    expect(src).toMatch(/cohort_start: cohortStart/);
    expect(readFileSync(join(ROOT, 'leaders-app/src/screens/Models.jsx'), 'utf8')).toMatch(/WeekAnchor\.Provider value=\{d\.cohort_start/);
  });
});
