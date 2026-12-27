// P9: «يسري على» من الأعضاء الفعليين، ومحرر الرحلة يسمي الدفعات التي يصلها التعديل، و«برنامج جديد من هذا»، والبرنامج في الرابط
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { audienceRowAr, journeyAudience, journeySceneAr, programReach } from './program-reach.js';

const read = (p) => readFileSync(join(__dirname, '../..', p), 'utf8');
const org = (id) => ({ o1: 'جمعية سفراء', o2: 'منظومة' }[id] || '');
const programs = [{ id: 'pa', versions: [{ id: 'v2', number: 2 }, { id: 'v1', number: 1 }] }, { id: 'pb', versions: [] }];
const cohorts = [
  { id: 'c0', name: 'الدفعة المفتوحة', is_default: true, program_id: 'pa', program_version_id: null, status: 'running', members: 30 },
  { id: 'c1', name: 'سفراء 2026', organization_id: 'o1', program_id: 'pa', program_version_id: 'v1', status: 'running', members: 12 },
  { id: 'c2', name: 'منظومة الربيع', organization_id: 'o2', program_id: 'pa', program_version_id: 'v2', status: 'planned', members: 0 },
  { id: 'c3', name: 'قديمة', organization_id: 'o2', program_id: 'pa', program_version_id: 'v1', status: 'closed', members: 40 },
];

describe('«يسري على» من الأعضاء الفعليين', () => {
  it('المجموع وتقسيمه بالدفعة، والمغلقة والفارغة خارجه', () => {
    const r = programReach({ id: 'pa' }, cohorts, org);
    expect(r).toMatchObject({ on: true, total: 42 });
    expect(r.text).toBe('يسري على 42 مشاركًا: الدفعة المفتوحة 30، جمعية سفراء 12');
    expect(r.text).not.toContain('منظومة');
  });
  it('المثنى بعد حرف الجر مجرور: «يسري على مشاركَين»', () => {
    const two = [{ id: 'c9', program_id: 'pa', status: 'open', name: 'دفعة', members: 2 }];
    expect(programReach({ id: 'pa' }, two, org).text).toBe('يسري على مشاركَين: «دفعة» 2');
  });
  it('دفعات بلا أعضاء لا تُعد سريانًا، وبرنامج بلا دفعة كما كان', () => {
    expect(programReach({ id: 'pa' }, [cohorts[2]], org)).toMatchObject({ on: false, total: 0, text: 'دفعته بلا أعضاء بعد، فلا يسري الآن على أي مشارك.' });
    expect(programReach({ id: 'pb' }, cohorts, org).on).toBe(false);
    expect(programReach({ id: 'pb' }, cohorts, org).text).toContain('لا توجد دفعة على هذا البرنامج بعد');
  });
});

describe('محرر الرحلة يسمي الدفعات التي يصلها التعديل', () => {
  it('غير المثبتة يصلها فورًا، والمثبتة بنسختها وأعضائها، والمغلقة لا تُذكر', () => {
    const a = journeyAudience('pa', programs, cohorts);
    expect(a.immediate.map((x) => x.name)).toEqual(['الدفعة المفتوحة']);
    expect(a.pinned.map((x) => [x.name, x.version])).toEqual([['سفراء 2026', 1], ['منظومة الربيع', 2]]);
    // «من يصله التعديل»: صف لكل دفعة بحالها
    expect(a.immediate.map((r) => audienceRowAr(r, a.latest))).toEqual(['غير مثبتة على نسخة، ويصلها التعديل فورًا']);
    expect(a.pinned.map((r) => audienceRowAr(r, a.latest))).toEqual(['على النسخة 1، والأحدث 2', 'على النسخة 2']);
    expect(journeySceneAr(a)).toMatchObject({ say: 'تعديلك يصل فورًا إلى 30 مشاركًا', sub: 'لأن «الدفعة المفتوحة» غير مثبتة على نسخة.' });
    expect(journeySceneAr(a).pin.map((r) => r.id)).toEqual(['c0']);
  });
  it('كلها مثبتة: لا «يظهر فورًا» لأحد', () => {
    const s = journeySceneAr(journeyAudience('pa', programs, cohorts.slice(1)));
    expect(s).toEqual({ say: 'تعديلك لا يصل أحدًا حتى تنشره', sub: '12 مشاركًا في دفعة واحدة على نسخة منشورة، ولا يتغير شيء قبل ذلك.', pin: [] });
    expect(JSON.stringify(s)).not.toContain('فورًا');
    expect(journeySceneAr(journeyAudience('pa', programs, cohorts.slice(1)), { mine: false }).say).toBe('لا يصل أي تعديل أحدًا حتى يُنشر');
  });
  it('بلا دفعة: الجملة تقول إن الدفعة الجديدة تأخذ آخر نسخة منشورة', () => {
    const s = journeySceneAr(journeyAudience('pb', programs, cohorts));
    expect(s.say).toBe('لا دفعة على هذا البرنامج بعد');
    expect(s.sub).toContain('تأخذ الدفعة الجديدة آخر نسخة منشورة');
  });
  it('مسودة: في التحرير تُقال أنها لم تُنشر ومن يصله منها الآن، وفي العرض تنتظر النشر', () => {
    const all = journeyAudience('pa', programs, cohorts), pinned = journeyAudience('pa', programs, cohorts.slice(1)), none = journeyAudience('pb', programs, cohorts);
    const draft = { state: 'draft', build: true };
    expect(journeySceneAr(all, draft)).toEqual({ say: 'تعديلاتك محفوظة ولم تُنشر بعد', sub: 'تصل فورًا إلى 30 مشاركًا في «الدفعة المفتوحة»، وإلى بقية الدفعات بعد النشر.', pin: [] });
    expect(journeySceneAr(pinned, draft).sub).toBe('لا تتغير رحلة أحد حتى تنشر نسخة.');
    expect(journeySceneAr(none, draft).sub).toContain('انشرها قبل أن تنشئ الدفعة');
    expect(journeySceneAr(pinned, { state: 'draft' }).say).toBe('تعديلات محفوظة تنتظر النشر');
  });
  it('غير مثبتة بلا أعضاء: لا يصل أحدًا الآن، ودفعتان غير مثبتتين بالمثنى', () => {
    const empty = journeyAudience('pa', programs, [{ ...cohorts[0], members: 0 }]);
    expect(journeySceneAr(empty)).toMatchObject({ say: 'تعديلك لا يصل أحدًا الآن', sub: 'من يلتحق بـ«الدفعة المفتوحة» يصله كل تعديل فورًا.' });
    const two = journeyAudience('pa', programs, [cohorts[0], { ...cohorts[0], id: 'c8', name: 'ثانية', members: 2 }]);
    expect(journeySceneAr(two)).toMatchObject({ say: 'تعديلك يصل فورًا إلى 32 مشاركًا', sub: 'لأن دفعتين فيه غير مثبتتين على نسخة.' });
    const seen = [empty, two].flatMap((a) => [journeySceneAr(a), journeySceneAr(a, { state: 'draft', build: true })]);
    expect(seen.map((x) => `${x.say} ${x.sub}`).join()).not.toMatch(/undefined|null|NaN|·/);
  });
  it('الجملة القديمة «التي تتبع آخر تعديل» لا تعود إلى الشاشة، والرأس من الدالة الواحدة', () => {
    const page = read('admin-app/src/screens/ProgramJourney.jsx');
    expect(page).not.toContain('تتبع آخر تعديل');
    expect(page).toContain('journeySceneAr(audience, { state: pub?.state, build, mine: canWrite })');
  });
});

describe('صفحة البرامج', () => {
  const src = read('admin-app/src/screens/Programs.jsx');
  it('«برنامج جديد من هذا» بدل «تكرار»، ويسبقه سؤال «لجهة بعينها؟»', () => {
    expect(src).not.toMatch(/>تكرار</);
    // في قائمة ⋯ لبطاقة البرنامج منذ تدقيق اللوحة 2026-11-23 (فعل أساسي واحد)
    expect(src).toContain("{ label: 'برنامج جديد من هذا', run: () => newProgram(p.id) }");
    expect(src).toMatch(/if \(from && !\(await confirm\(`لجهة بعينها؟ خصّص دفعتها بدل النسخ/);
  });
  it('«يسري على» من الدالة الواحدة', () => {
    expect(src).toContain('const reach = (p) => programReach(p, d.cohorts, orgName);');
  });
  it('البرنامج المختار في الرابط: ‎#/leaders/journey/<البرنامج>‎ مصدر الاختيار', () => {
    const l = read('admin-app/src/screens/Leaders.jsx');
    expect(l).toContain("const pickProgram = (id) => at('journey', id || null);");
    expect(l).toContain("const journeyPid = tab === 'journey' ? route.id || null : undefined;");
    expect(l).toContain('onEditJourney={pickProgram}');
  });
});
