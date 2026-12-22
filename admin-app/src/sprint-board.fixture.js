// رد admin.sprint-board كما يبنيه الخادم، من البرنامج الافتراضي ومحتواه (sprint.fixture.json) بدوال المحرك نفسها.
// للاختبارات وحدها (vitest وPlaywright): لا نسخة ثانية من بيانات برنامج مكتوبة باليد
import { cleanSprintRule, sprintSettings } from '../../supabase/functions/leaders-api/sprint.js';
import { SPRINT_TEMPLATES, sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';

export function boardFixture(fx, { template = 'leader', count, name = 'برنامج القادة', id = 'pa', unit, cap, min } = {}) {
  const library = { modules: fx.modules, models: fx.models, labs: fx.labs };
  const p = sprintProgram({ template, count, source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library, loads: fx.loads, stamp: 't', ...(unit && { unit }), ...(cap && { cap }), ...(min && { min }) });
  return {
    success: true, ready: true, program: { id, name, is_default: false, archived_at: null }, stamp: 'v1',
    stages: p.stages, requirements: p.requirements.map((r, i) => ({ ...r, id: `r${i}` })), library, loads: fx.loads,
    settings: sprintSettings(p.stages), templates: SPRINT_TEMPLATES, cohorts: [],
  };
}
/** الصفوف بعد حفظ جسم admin.sprint-save، كما يعيدها الخادم: المحذوف يبقى غير فعّال، والجديد يأخذ معرّفًا */
export function savedBoard(board, body) {
  let n = 0;
  const kept = new Set(body.sprints.map((s) => s.key).filter(Boolean));
  const ids = new Set(body.sprints.flatMap((s) => s.items.map((x) => x.id)).filter(Boolean));
  const isSp = (s) => !!s.rules?.sprint;
  const sprintKeys = new Set(board.stages.filter(isSp).map((s) => s.key));
  const before = board.stages.filter((s) => !isSp(s) && s.phase === 'admission');
  const after = board.stages.filter((s) => !isSp(s) && s.phase !== 'admission');
  const { unit, cap, min, auto } = body.settings;
  const old = (s) => board.stages.find((x) => x.key === s.key);
  const read = (key) => board.requirements.find((r) => r.stage_key === key && r.kind === 'reading' && !r.dimension);
  const sprints = body.sprints.map((s) => ({ ...(old(s) || { key: `new-${board.stamp}-${(n += 1)}`, phase: 'qualification', active: true }), active: true,
    title_ar: s.title_ar, duration_days: s.duration_days, rules: { ...old(s)?.rules, sprint: cleanSprintRule({ ask: s.ask, unit, cap, min, auto, for: s.for }) } }));
  const gone = board.stages.filter((s) => isSp(s) && !kept.has(s.key)).map((s) => ({ ...s, active: false }));
  const rows = body.sprints.flatMap((s, i) => [
    ...(s.reads.length ? [{ id: `read-${sprints[i].key}`, code: `READ-${i}`, kind: 'reading', title_ar: 'أبواب الكتاب', required: true, stage_key: sprints[i].key, ...read(sprints[i].key), active: true, config: { ...read(sprints[i].key)?.config, scope: 'list', quiz: true, module_ids: s.reads }, sort: 1 }] : []),
    ...s.items.map((x, j) => ({ ...(board.requirements.find((r) => r.id === x.id) || { id: `new-req-${board.stamp}-${i}-${j}`, code: `N-${i}-${j}` }), ...x, id: x.id || `new-req-${board.stamp}-${i}-${j}`, active: true, stage_key: sprints[i].key, sort: 10 + j })),
  ]);
  const off = board.requirements.filter((r) => sprintKeys.has(r.stage_key) && r.kind !== 'reading' && !ids.has(r.id)).map((r) => ({ ...r, active: false }));
  return { ...board, stamp: `${board.stamp}+`, settings: body.settings, stages: [...before, ...sprints, ...after, ...gone].map((s, i) => ({ ...s, sort: i + 1 })),
    requirements: [...board.requirements.filter((r) => !sprintKeys.has(r.stage_key)), ...rows, ...off, ...board.requirements.filter((r) => sprintKeys.has(r.stage_key) && r.kind === 'reading' && !rows.some((x) => x.id === r.id)).map((r) => ({ ...r, active: false }))] };
}
