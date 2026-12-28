// حارس صدق السرية (اعتماد المالك 2026-12-23): كل ما يُقال للمشارك ولمقيّمه وللجهة عمّن يرى ماذا يطابق ما يُعرض فعلًا.
// يفشل إن عادت عبارة وعدٍ لا يصح في التطبيقات أو الدوال أو معرفة المساعد أو مقدمات القياس أو وثيقتي الجهة.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { MANAGER_SEES_AR, ORG_SEES_AR, ORG_SEES_COORD_AR, RATER_SEES_AR } from '../../supabase/functions/leaders-api/confidentiality-copy.js';
import { draftHidden } from '../../supabase/functions/leaders-api/chapter-phase.js';
import { managerView } from '../../supabase/functions/leaders-api/manager-rating.js';
import { ORG_SHARE_CONSENT_REQUIRED } from '../../supabase/functions/leaders-api/org-share.js';
import { gateOf } from '../../scripts/ops/pending-migrations.mjs';
import { TOUR_STEPS } from './tour-steps.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const DOCS = ['docs/ops/دليل-منسق-الجهة-v1.md', 'docs/ops/صفحة-حقائق-الجهات-v1.md'];

// الوعد الذي لا يصح ← سببه. التشكيل يُسقط قبل المقارنة فلا يعود الوعد بضبط آخر
const FALSE_PROMISES = [
  [/نتيجتك لا تشارك|لا تشارك (نتيجتك|نتائجك|مستواك)|نتائجك لا تشارك/, 'الجهة تطّلع على المستوى والنتيجة بصلاحية المستويات'],
  [/لا يظهر تقديرك (له|للمشارك) منفردا/, 'المشارك يرى متوسط مديره لكل إطار'],
  [/تقديرك، ويدخل مجمعا/, 'تقدير المدير يظهر بدوره في 360، ومتوسطه في قياس الأثر'],
  [/يقرر بنفسه هل ترى جهته/, 'لا موافقة منفصلة منذ 2026-12-02'],
  [/لا ترى (الجهة|جهتك|جهته)[^.\n]{0,140}مسودة (ال)?مبادر/, 'الفصول المرسلة تظهر قبل الاعتماد'],
  [/لا تصل(ها)? (الجهة |جهتك )?إلا بموافق|من لم يوافق على اطلاع|سحب موافقته على اطلاع|إن وافقت على مشاركة جهتك|الثلاثة إن وافقت/, 'لا موافقة تُسحب على اطلاع الجهة'],
  [/لا ترى جهتك مستو|جهتك الراعية لا ترى مستو/, 'الجهة تطّلع على المستوى بصلاحيتها'],
];
const bare = (t) => t.replace(/[ً-ْٰ]/g, '');
const hits = (text) => FALSE_PROMISES.filter(([re]) => re.test(bare(text))).map(([re]) => String(re));

// نص يُعرض: بلا سطور التعليق ولا said (سجل تسجيل قديم لا يُعرض ولا يُشغَّل، LiveTour.jsx)، ولا سجل تغييرات السياسة (تاريخ مبصوم
// لا يُعدَّل)، ولا خانة الموافقة المشروطة بعودة بوابتها في Profile.jsx (consent_required)
const shown = (path) => {
  let t = read(path);
  if (path.endsWith('leaders-api/labels.js')) {
    const at = t.indexOf('export const POLICY_CHANGES'), end = t.indexOf('\n]);', at);
    expect(at).toBeGreaterThan(-1); expect(end).toBeGreaterThan(at);
    t = t.slice(0, at) + t.slice(end);
  }
  return t.split('\n').filter((l) => !/^\s*(\/\/|\/?\*|\{\/\*|said:)/.test(l) && !/d\.consent_required && v\.scores/.test(l))
    .map((l) => l.replace(/\s\/\/ .*$/, '')).join('\n');
};
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`)
  : /\.(jsx?|ts|json|md)$/.test(e.name) && !/(\.test\.|_test\.|\.spec\.)/.test(e.name) ? [`${dir}/${e.name}`] : []));
const SURFACES = [...['leaders-app/src', 'admin-app/src', 'shared', 'supabase/functions', 'supabase/content/assistant'].flatMap(walk), ...DOCS,
  'home/leaders/index.html', 'docs/journey/2026-11-09-نص-الجولة-الحية-v2.md'];

describe('لا وعد سرية يخالف ما يُعرض', () => {
  it('الحارس يمسك الصياغات القديمة كلها', () => {
    for (const old of ['ونتيجتك لا تُشارك مع جهتك.', 'ولا يظهر تقديرك له منفردًا.', 'ولا يظهر تقديرك للمشارك منفردًا.', 'وصل تقديرك، ويدخل مجمّعًا في تقرير أثر البرنامج.',
      'ويقرر بنفسه هل ترى جهته مساره', 'لا ترى الجهة أبدًا: إجابات القياس، ونماذج المشارك وتأملاته، وملاحظات المستشار، ومسودة مبادرته قبل اعتمادها.',
      'المسار والمستويات لا تصل الجهة إلا بموافقة المشارك', 'وسحب موافقته على اطلاع جهته', 'ومستويات من لم يوافق على اطلاع جهته', 'اسم جهتك (إن وافقت على مشاركة جهتك)']) {
      expect(hits(old), old).not.toEqual([]);
    }
  });
  it('التطبيقات والدوال ومعرفة المساعد ووثيقتا الجهة', () => {
    expect(SURFACES.length).toBeGreaterThan(400);
    // الحارس قائم على القرار النافذ: إن أُعيدت بوابة الموافقة تُراجع هذه النصوص كلها
    expect(ORG_SHARE_CONSENT_REQUIRED).toBe(false);
    expect(SURFACES.map((f) => [f, hits(shown(f))]).filter(([, h]) => h.length)).toEqual([]);
  });
});

describe('ما يُقال بدلها يطابق الكود', () => {
  it('المقيّم: يُعلَم أن متوسطه يظهر لكل إطار، والمشارك لا يصله إلا المتوسط', () => {
    expect(managerView([{ dimension: 'impact', rater: { now: 71, before: 52, n: 1, answers: { q1: 3 } } }])).toEqual({ impact: { now: 71, before: 52 } });
    expect(RATER_SEES_AR).toBe('يرى المشارك متوسط تقديرك لكل إطار، ولا يرى إجاباتك.');
    const rater = read('leaders-app/src/screens/Rater.jsx');
    expect(rater).toContain('const sees = data.promise || RATER_SEES_AR;');   // وعد 360 وخانة المدير من الخادم يسبق
    expect(rater).toContain("{f360 ? '' : `${sees} `}");                      // ولا يُقال لمقيّم 360 ما ليس له
    // الوعد في البداية قبل زر البدء، ويعود عند أول سؤال مكتوب قبل أن يكتب، وإشعار الخصوصية كاملًا في الختام فوق زر الإرسال
    const at = (t) => { const i = rater.indexOf(t); expect(i, t).toBeGreaterThan(-1); return i; };
    expect(at("if (at === 'intro')")).toBeLessThan(at('<p>{sees}</p>'));
    expect(at('<p>{sees}</p>')).toBeLessThan(at('onClick={begin}'));
    expect(at("if (at.startsWith('o:'))")).toBeLessThan(at('{n === 0 && data.promise && <p className="q-help">{data.promise}</p>}'));
    expect(at('data-run="review"')).toBeLessThan(at('<p className="rater-privacy">نحفظ اسمك وبريدك وصلتك بالمشارك وتقديرك'));
    expect(at('بإرسالك التقدير توافق على ذلك وفق')).toBeLessThan(at('onClick={submit}'));
  });
  it('خانة المدير: يُقال له إن المستشار يقرأ إجاباته وما كتبه، قبل أن يكتب وفي الدعوة، والقديم لا يُعرض', () => {
    expect(MANAGER_SEES_AR).toBe('يرى المشارك متوسط تقديرك لكل إطار، ولا يرى إجاباتك ولا ما تكتبه. ويقرؤهما مستشاره، وقد يناقش الفكرة معه دون أن ينسبها إليك.');
    expect(MANAGER_SEES_AR).not.toMatch(/[-‐-―−ـ]/);
    const imp = read('supabase/functions/leaders-api/impact.ts');
    const items = imp.slice(imp.indexOf('export async function managerItemsFor'));
    expect(items).toContain('r.open_answers?.[COACH_OPEN_AR.k]');
    expect(items).not.toMatch(/OPEN_KEYS|FEEDBACK_OPEN_AR|r\.comment\b/);
    // المشارك: لا يصله ما كُتب من أي قراءة لمقيّميه
    expect(imp.slice(imp.indexOf('const raterView'), imp.indexOf('// D19: حكم التحقق'))).not.toMatch(/open_answers|contact_freq/);
  });
  it('الجهة: لا إجابات ولا تأملات، وما أُرسل من الوثيقة وحده، بلا شرطة', () => {
    for (const t of [ORG_SEES_AR, ORG_SEES_COORD_AR]) {
      expect(t).toMatch(/القياس.*تأملات.*ملاحظات المستشار/);
      expect(t).toMatch(/الفصول التي أرسل.*بآخر تعديل عليها/);
    }
    // ما يقوله النص هو القاعدة: يُحجب ما لم يُرسل قط، وفصل أُرسل أو وثيقة قُدّمت يصلان بآخر حفظ ولو أُعيدا
    expect(draftHidden({ status: 'draft' }, null)).toBe(true);
    for (const [sub, cap] of [[{ status: 'submitted' }, null], [{ status: 'returned' }, null], [{ status: 'draft' }, { status: 'returned', submitted_at: '2026-12-01T00:00:00Z' }]]) expect(draftHidden(sub, cap)).toBe(false);
    for (const t of [ORG_SEES_AR, ORG_SEES_COORD_AR, RATER_SEES_AR]) expect(t).not.toMatch(/[-‐-―−ـ]/);
    expect(read('leaders-app/src/screens/Profile.jsx')).toContain('{ORG_SEES_AR}');
    const d = TOUR_STEPS.find((s) => s.key === 'security').d;
    expect(d).toContain('وقد تطّلع على مساره ومستوياته ونتائجه بصلاحية يمنحها البرنامج، ولا تطّلع على إجاباته في القياس');
  });
  it('وثيقتا الجهة: المرسل يظهر وغيره لا، والمراجعة معلّقة والحدود مؤقتة، ولا إصدار محتوى يُدّعى', () => {
    const [guide, facts] = DOCS.map(read);
    expect(guide).toContain('ترى الفصول التي أرسلها المشارك بآخر ما كتبه فيها، ولا ترى فصلًا لم يرسله قط');
    expect(facts).toContain('ولا فصلًا من المبادرة لم يرسله المشارك قط');
    expect(facts).toContain('بالفصول التي أرسلها وبآخر ما كتبه فيها');
    expect(read('supabase/content/assistant/v1/knowledge.md')).toContain('والفصول التي أرسلها المشارك من وثيقة مبادرته بآخر تعديل عليها');
    expect(facts).toContain('مراجعة لجنة المحتوى لها لم تكتمل بعد، وحدود المستويات مؤقتة');
    expect(facts).not.toMatch(/مراجَع من لجنة|كل دفعة على إصدار محتوى مؤرخ|يعيد طلب الموافقة/);
    expect(facts).toContain('ولم يُسجَّل بعد إصدار محتوى مؤرخ لأي دفعة');
  });
});

describe('مقدمات أدوات القياس بعد الترحيلات', () => {
  const MIG = '20261223110000_leaders_truthful_intro_texts';
  const files = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
  // الإدراج والتفعيل كما كتبتهما الترحيلات نفسها: كل أمر على leaders.instruments بترتيبه
  const commands = (f) => [...read(`supabase/migrations/${f}`).matchAll(/^(?:insert into|update) leaders\.instruments\b[\s\S]*?;$/gm)].map((m) => m[0]);
  const replay = async (before) => {
    const db = new PGlite();
    await db.exec(`create schema leaders; create role anon; create role authenticated; create table leaders.schema_migrations (name text primary key);
      create table leaders.instruments (id uuid primary key default gen_random_uuid(), key text unique, title_ar text, kind text, active boolean, version int, intro_ar text, est_minutes int, pairs_with text);`);
    for (const f of files.filter((x) => x < `${MIG}.sql`)) for (const c of commands(f)) await db.exec(c);
    await before?.(db);
    return db;
  };
  const intros = async (db) => Object.fromEntries((await db.query('select key, active, intro_ar from leaders.instruments order by key')).rows.map((r) => [r.key, r]));

  it('المفعّلة تقول ما تراه الجهة، وما حول العبارة كما كان، والتشغيل الثاني لا يغيّر شيئًا', async () => {
    const db = await replay();
    const was = await intros(db);
    const active = Object.values(was).filter((r) => r.active).map((r) => r.key);
    expect(active).toEqual(['baseline-v5', 'post-v2', 'post-v3']);
    for (const k of active) expect(hits(was[k].intro_ar), k).not.toEqual([]);     // النص الذي يستهدفه الترحيل هو الحي فعلًا
    const sql = read(`supabase/migrations/${MIG}.sql`);
    expect(gateOf(sql).gate).toBe('tolerant');
    await db.exec(sql);
    const now = await intros(db);
    for (const r of Object.values(now)) expect(hits(r.intro_ar || ''), r.key).toEqual([]);
    expect(now['baseline-v5'].intro_ar).toBe(was['baseline-v5'].intro_ar.replace('، ونتيجتك لا تُشارك مع جهتك.', '. وقد تطّلع جهتك على مستواك وتقدّمك، ولا تطّلع على إجاباتك.'));
    for (const k of ['post-v2', 'post-v3']) {
      expect(now[k].intro_ar).toBe(was[k].intro_ar.replace('ونتيجتك لا تُشارك مع جهتك إلا مجمّعة مع غيرك.', 'وقد تطّلع جهتك على نتيجتك وتقدّمك، ولا تطّلع على إجاباتك.'));
    }
    await db.exec(sql);
    expect(await intros(db)).toEqual(now);
    // سطر الإرجاع يعيد النص كما كان
    await db.exec(sql.match(/^-- restore: (.*)$/m)[1]);
    expect(await intros(db)).toEqual(was);
    expect((await db.query('select name from leaders.schema_migrations')).rows).toEqual([{ name: MIG }]);
    // وما بعده من ترحيلات لا يعيد الوعد
    await db.exec(sql);
    for (const f of files.filter((x) => x > `${MIG}.sql`)) for (const c of commands(f)) await db.exec(c);
    for (const r of Object.values(await intros(db))) expect(hits(r.intro_ar || ''), r.key).toEqual([]);
  });
  it('مقدمة حرّرتها الإدارة لا يُكتب فوقها، وتُسمّى للمراجعة إن ذكرت الجهة', async () => {
    const mine = 'مقدمة كتبتها الإدارة، ولن تصل نتيجتك إلى جهتك.';
    const db = await replay((d) => d.query("update leaders.instruments set intro_ar = $1 where key = 'baseline-v5'", [mine]));
    const notices = [];
    await db.exec(read(`supabase/migrations/${MIG}.sql`), { onNotice: (n) => notices.push(`${n.severity} ${n.message}`) });
    expect((await intros(db))['baseline-v5'].intro_ar).toBe(mine);
    expect(notices.filter((n) => n.startsWith('WARNING'))).toEqual(['WARNING مقدمة baseline-v5 تذكر الجهة بصياغة حرّرتها الإدارة: راجعها من اللوحة']);
  });
});
