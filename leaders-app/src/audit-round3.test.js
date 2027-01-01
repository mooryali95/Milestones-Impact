// تدقيق الإنتاج، الجولة 3 (2026-11-10): الواجهة وإمكانية الوصول.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { coordParticipant, coordPermissions } from '../../supabase/functions/leaders-api/logic.js';
import { gateOf } from '../../scripts/ops/pending-migrations.mjs';
import { PARTICIPANT_STATUS } from '../../supabase/functions/leaders-api/labels.js';
import { stageOf } from './coord.js';

const root = join(__dirname, '../..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('لوحة الجهة', () => {
  it('8.2 المرحلة الجارية من رحلة المشارك نفسها', () => {
    const c = read('supabase/functions/leaders-api/coordinator.ts');
    // ومن يسير في مرحلتين معًا تُسميان معًا من currentStages نفسها (stageNow، التوازي 2)
    // وفي برنامج السبرنتات بمحطات الجهة (orgView)، فاسم السبرنت الخاص وموضعه يكشفان المستوى (org-journey.test.js)
    expect(c).toContain('const now = v ? v.now : stageNow(j.journey || []);');
    expect(c).toContain('stageBy[r.id] = now.stage;');
    expect(coordParticipant({ id: 'p', full_name: 'س', status: 'approved', stage: 'التدريب' }, coordPermissions({})).stage).toBe('التدريب');
    // stageOf مصدر واحد للعمود وملف Excel والتقرير المطبوع ومرشّح «المرحلة» (org-2، participant-stage.js)
    expect(read('leaders-app/src/coord.js')).toContain("import { stageOf } from '../../supabase/functions/leaders-api/participant-stage.js';");
    expect(stageOf({ stage: 'التدريب', status: 'enrolled' })).toBe('التدريب');
    expect(stageOf({ stage: null, status: 'withdrawn' })).toBe(PARTICIPANT_STATUS.withdrawn);
    const o = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(o).toContain('<td data-label="المرحلة" data-k="stage"><StageMarks p={p} order={order} bad={stuck.has(p.id)} /><span className="chip">{stageOf(p)}</span>');
    // وملف Excel من التنزيل الموحد: مرحلته من stageNow نفسها في الخادم (participants-export.ts)
    expect(read('supabase/functions/leaders-api/participants-export.ts')).toContain('stageNow');
    expect(o).not.toContain('p.stage ||');
  });
  it('org-1 المنسحب والموقوف بلا مرحلة جارية، فتظهر حالتهما في اللوحة وExcel كما في التقرير المطبوع', () => {
    // رحلتهما تبقى محسوبة بمرحلتها النشطة (الإدارة تغيّر الحالة وحدها)، فكانت اللوحة تعرض «التدريب» لمن انسحب
    for (const status of ['withdrawn', 'suspended']) {
      const row = coordParticipant({ id: 'p', full_name: 'س', status, stage: 'التدريب', progress: 45 }, coordPermissions({}));
      expect(row.stage, status).toBeNull();
      expect(row.status).toBe(status);
    }
    expect(coordParticipant({ id: 'p', full_name: 'س', status: 'enrolled', stage: 'التدريب' }, coordPermissions({})).stage).toBe('التدريب');
    // الخريطة تأخذ الحالة لتُخرجهما من الرحلة (journey-map.test.js)
    expect(read('supabase/functions/leaders-api/coordinator.ts')).toContain('id: r.id, name: r.full_name, status: r.status, created_at: r.created_at,');
  });
  it('8.5 العدد والمعدود، و8.6 الجداول والبحث لقارئ الشاشة', () => {
    const o = read('leaders-app/src/screens/OrgPortal.jsx');
    expect(o).toContain("countAr(org.seats, 'مقعد واحد', 'مقعدين', 'مقاعد', 'مقعدًا')");
    expect(o).not.toContain('أجروا القياس المبدئي');
    // لكل جدول في صفحة الجهة عنوان لقارئ الشاشة، ولكل رأس نطاقه (نتائج الدفعات ولوحة المراحل في ملفيهما)
    for (const f of ['OrgPortal', 'OrgBoard', 'CoordCohorts']) {
      const x = read(`leaders-app/src/screens/${f}.jsx`);
      const tables = x.match(/<table[\s>]/g) || [];
      expect(tables.length, f).toBeGreaterThan(0);
      expect((x.match(/<caption/g) || []).length, f).toBe(tables.length);
      expect(x, f).not.toMatch(/<th>/);
    }
    expect(o).toContain('<label className="op-search"><span className="small">ابحث</span>');
  });
  it('8.4 لوحتا الجهة والخبير: الشعار إلى رئيسيتهما، ولا «الرئيسية» إلى دخول المشارك لمن فتحها مباشرة', () => {
    const app = read('leaders-app/src/App.jsx');
    expect(app).toContain('<Shell tag="لوحة الخبير" home="/x">');
    expect(app).toContain('<Shell tag="لوحة الجهة" home="/org">');
    expect(app).toContain('if (ownHome && !inside) return null;');
  });
});

describe('8.3 الخروج من الأدوار', () => {
  it('خروج واحد للبوابات الثلاث يسأل حين توجد جلسة دور آخر، ويلغي الجلسات على الخادم', () => {
    const api = read('leaders-app/src/api.js');
    expect(api).toContain("export async function signOut(here, all = false) {");
    expect(api).toContain("if (r.store.get()) await r.send(r.action).catch(() => {});");
    for (const a of ["'logout'", "'xp.logout'", "'coord.logout'"]) expect(api, a).toContain(`action: ${a}`);
    // السؤال نافذة من التطبيق بثلاثة أزرار (فحص الجاهزية p-entry-9)، والتراجع لا يُخرج
    expect(api).not.toContain('window.confirm');
    expect(read('leaders-app/src/App.jsx')).toContain("if (!(await askSignOut('participant'))) return;");
    expect(read('leaders-app/src/screens/OrgPortal.jsx')).toContain("if (await askSignOut('org')) { setMe(null); setBootError(''); }");
    // أربعة: صفحة تعذّر اللوحة، والملف قبل الاعتماد، ولوحة الرحلة، ولوحة عضو اللجنة بلا دور (ReviewerHome)
    // وفي لوحة الرحلة يُسأل أولًا عن قراءة بدأت ولم تُحفظ (mayLeave)
    const portal = read('leaders-app/src/screens/ExpertPortal.jsx');
    expect(portal.match(/if \(await askSignOut\('expert'\)\) onOut\(\);/g)).toHaveLength(4);
    expect(portal).toMatch(/if \(!\(await mayLeave\(\)\)\) return;\n\s+if \(await askSignOut\('expert'\)\) onOut\(\); else reading\.current = held;/);
  });
});

describe('المشارك', () => {
  it('7.13 صيغة واحدة لأسماء الأبواب، و7.15 أهداف اللمس على الأجهزة اللمسية', () => {
    const a = read('leaders-app/src/screens/Activities.jsx');
    expect(a).toContain('const mixed = new Set(a.chapters.map((c) => c.dimension)).size > 1;');
    expect(read('leaders-app/src/styles.css')).toMatch(/@media \(pointer: coarse\) \{\n\s+button\.link, \.btn\.sm, a\.btn \{ min-height: 44px; \}/);
  });
  it('7.7 ترحيل نص بند 360 (مطبّق): رواية واحدة، مشروط بالنص الأصلي', () => {
    const name = '20261110220000_leaders_t360_help';
    const sql = read(`supabase/migrations/${name}.sql`);
    expect(gateOf(sql, name).gate).toBe('blocking');   // في بيان البصمات منذ تطبيقه 2026-11-11
    expect(sql).toContain("and help_ar = $q$يرسل لك الموجّه رابطًا قبل التدريب");
    expect(sql).toContain('ادعُ مديرك أو اثنين من زملائك من «ملفي»');
  });
});

describe('لوحة الإدارة', () => {
  it('9.15 عنوان كل صفحة h1، و9.14 بلا Access-Control-Allow-Origin', () => {
    // h1 من الترويسة الموحدة PageHeader (المرحلة 4، 2026-11-26)
    expect(read('admin-app/src/PageHeader.jsx')).toMatch(/<h1 className="page-title"/);
    for (const f of ['Leaders', 'Contacts', 'Matrix', 'Visits']) expect(read(`admin-app/src/screens/${f}.jsx`), f).toMatch(/<PageHeader [^>]*title=["{]/);
    const h = read('admin-app/public/_headers');
    expect(h).toMatch(/^\/\*\n(?: {2}.*\n)*? {2}! Access-Control-Allow-Origin$/m);
    expect(h).not.toMatch(/^ {2}#/m);
  });
});

// «خارج البرنامج» مصدر واحد (OUT_OF_PROGRAM/inProgram في logic.js، مراجعة الجولة أ): كانت القائمة مكررة في activities.ts
// وadmin.ts، وكانت دعوات الجلسات تستبعد المنسحب وحده فيُدعى الموقوف.
describe('خارج البرنامج: مصدر واحد', () => {
  const src = (f) => readFileSync(join(__dirname, '../../supabase/functions/leaders-api', f), 'utf8');
  it('لا قائمة منسوخة للمنسحب والموقوف، والدعوات والحضور والقمع على inProgram', () => {
    for (const f of ['activities.ts', 'admin.ts', 'coordinator.ts', 'journey-map.js']) {
      expect(src(f), f).not.toMatch(/\[\s*'withdrawn',\s*'suspended'\s*\]/);
      expect(src(f), f).not.toMatch(/status === 'withdrawn' \|\| r\.status === 'suspended'/);
    }
    expect(src('activities.ts')).toContain("(m) => m.email && inProgram(m.status)");
    expect(src('activities.ts')).toContain('e.opened === 3 && inProgram(e.status)');
    expect(src('admin.ts')).toContain('withdrawn: rows.filter((r) => !inProgram(r.status)).length');
  });
});
