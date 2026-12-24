// خادم مُحاكى للوحة السبرنتات: يحفظ في الذاكرة ما تحفظه اللوحة ويعيده كما يعيده الخادم، والبرامج من القوالب الحقيقية
// (sprint-template.js) على المحتوى المصدّر (sprint.fixture.json)، فما يُرى في المتصفح توزيع حقيقي لا بيانات مكتوبة باليد
import { readFileSync } from 'node:fs';
import { boardFixture, savedBoard } from '../../admin-app/src/sprint-board.fixture.js';
import { sprintIssues, sprintLayout } from '../../supabase/functions/leaders-api/sprint.js';
import { programDiff } from '../../supabase/functions/leaders-api/logic.js';

// من جذر المستودع: Playwright يحوّل الوحدات إلى CommonJS فلا import.meta هنا
export const fx = JSON.parse(readFileSync('leaders-app/src/sprint.fixture.json', 'utf8'));
export const BASE = process.env.BOARD_BASE || 'http://localhost:4303/';

/** @param {any} page @param {{ width?: number, height?: number, dark?: boolean, board?: any, conflict?: boolean, ready?: boolean, hash?: string, tour?: boolean, extra?: Record<string, any> }} [o] */
export async function boardScene(page, { width = 1440, height = 900, dark = false, board = {}, conflict = false, ready = true, hash = '#/leaders/programs/board/pa', tour = false, extra = {} } = {}) {
  await page.setViewportSize({ width, height: width < 500 ? 844 : height });
  await page.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
  const st = { calls: [], boards: { pa: { ...boardFixture(fx, board), ready } }, versions: { pa: [] }, programs: [], conflict };
  // برنامج قائم بلا سبرنتات: محرره كما كان
  st.boards.pb = { ...st.boards.pa, stages: fx.stages, requirements: fx.requirements.map((r, i) => ({ ...r, id: `q${i}` })), program: { id: 'pb', name: 'البرنامج الحالي', is_default: true, archived_at: null } };
  const snap = (b) => structuredClone({ stages: b.stages, requirements: b.requirements });
  const publish = (id) => { const v = st.versions[id] ||= []; v.unshift({ id: `v-${id}-${v.length + 1}`, number: v.length + 1, label: `النسخة ${v.length + 1}`, created_at: '2026-12-22', data: snap(st.boards[id]) }); return v[0]; };
  publish('pa'); publish('pb');
  // حال النشر كما يحسبها الخادم (publishedState): بمقارنة المحفوظ بآخر نسخة
  const pubOf = (id, x = st.boards[id]) => { const v = st.versions[id]?.[0]; if (!v) return { number: 0, same: false }; const d = programDiff(v.data, snap(x)); return { number: v.number, same: !['added', 'removed', 'changed'].some((k) => d[k]?.length || d.stages?.[k]?.length) }; };
  await page.route(/functions\/v1\/admin-api/, (r) => r.fulfill({ json: { success: true, contacts: [] } }));
  await page.route(/functions\/v1\/leaders-api/, async (route) => {
    const b = JSON.parse(route.request().postData() || '{}');
    st.calls.push(b);
    const cur = st.boards[b.program_id];
    let r = { success: true };
    if (extra[b.action]) r = extra[b.action];
    else if (b.action === 'admin.orgs') r = { success: true, orgs: [], unassigned: {} };
    else if (b.action === 'admin.settings') r = { success: true, values: {} };
    else if (b.action === 'admin.programs') {
      r = { success: true, organizations: [], cohorts: [], programs: Object.values(st.boards).map((x) => ({ ...x.program, requirements: x.requirements.length, versions: (st.versions[x.program.id] || []).map(({ data: _d, ...v }) => v), unpinned_cohorts: 0 })) };
    } else if (b.action === 'admin.program') {
      const x = st.boards[b.id]; const v = st.versions[b.id]?.[0];
      r = { success: true, program: x.program, ...snap(x), latest: v ? { id: v.id, number: v.number, label: v.label } : null, unsaved: v ? programDiff(v.data, snap(x)) : null, capstone_unsaved: false };
    } else if (b.action === 'admin.catalog') {
      const x = st.boards[b.program_id || 'pb'];
      r = { success: true, program_id: x.program.id, journey_stages: x.stages, stage_requirements: x.requirements, instruments: [], locked_instruments: [], questions: [], grid_cells: [], level_rules: [], placement_model: [], tracks: [], learning_models: fx.models, lab_items: fx.labs };
    } else if (b.action === 'admin.program-milestones') r = { success: true, milestones: [] };
    else if (b.action === 'admin.sprint-board') r = cur ? { ...cur, milestones: board.milestones, pulse: board.pulse || [], published: pubOf(b.program_id) } : { success: false, message: 'البرنامج غير موجود' };
    else if (b.action === 'admin.sprint-create') {
      const id = `p${st.calls.length}`;
      st.boards[id] = { ...boardFixture(fx, { template: b.template, count: b.count, name: b.name, id }), ready: true };
      if (b.template !== 'blank') publish(id);
      r = { success: true, program: st.boards[id].program };
    } else if (b.action === 'admin.program-save') {
      const id = `p${st.calls.length}`;
      st.boards[id] = { ...structuredClone(st.boards[b.from || 'pb']), program: { id, name: b.name, is_default: false, archived_at: null } };
      publish(id);
      r = { success: true, program: st.boards[id].program };
    } else if (b.action === 'admin.sprint-save') {
      if (st.conflict || b.stamp !== cur.stamp) { await route.fulfill({ status: 409, json: { success: false, code: 'conflict', message: 'عدّل غيرك هذا البرنامج' } }); return; }
      const next = savedBoard(cur, b);
      const issues = sprintIssues(sprintLayout(next.stages, next.requirements), { library: cur.library, loads: cur.loads, cap: b.settings.cap, unit: b.settings.unit });
      if (issues.some((x) => x.level === 'error')) { await route.fulfill({ status: 400, json: { success: false, code: 'sprints', message: issues[0].msg, issues } }); return; }
      st.boards[b.program_id] = next;
      r = { success: true, stamp: next.stamp, stages: next.stages, requirements: next.requirements, published: pubOf(b.program_id), issues };
    } else if (b.action === 'admin.program-version') r = { success: true, version: publish(b.id), upgraded: [], held: [], behind: 0 };
    await route.fulfill({ json: r });
  });
  await page.goto(BASE);
  // الوضع الداكن في الإدارة لطبقة الهاتف وحدها، وعلمها لمالك شغّله
  // الجولة تظهر وحدها أول مرة: كل اختبار غير اختبارها يفتح اللوحة كمن رآها
  if (!tour) await page.evaluate(() => localStorage.setItem('la.sprint.tour', '1'));
  await page.evaluate((on) => {
    sessionStorage.setItem('mi_admin_v3', JSON.stringify({ token: 't', user: { name: 'مدير', email: 'a@x', role_id: 'admin', is_owner: on }, ts: Date.now() }));
    if (on) localStorage.setItem('mi_admin_mobile_ui:a@x', 'on');
  }, dark);
  await page.goto(`${BASE}${hash}`);
  await page.reload();
  return st;
}
