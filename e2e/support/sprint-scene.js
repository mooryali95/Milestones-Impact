// رحلة سبرنتات كما يبنيها المحرك الحقيقي، لاختبارات الوحدة والمتصفح معًا: البرنامج من sprint-template.js على المحتوى المحفوظ
// (leaders-app/src/sprint.fixture.json)، وما يتلقاه المشارك من personalSprints، وأدلته من activityFor، وتواريخه من خطة الدفعة.
// لا حالة مكتوبة باليد هنا: المشهد يقول ما أنجزه المشارك ومتى هو، والمحرك يقول ما يراه.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { personalSprints } from '../../supabase/functions/leaders-api/sprint.js';
import { sprintProgram } from '../../supabase/functions/leaders-api/sprint-template.js';
import { activityFor, buildJourney, journeyProgress } from '../../supabase/functions/leaders-api/logic.js';
import { sprintOpens, stageWindows } from '../../supabase/functions/leaders-api/stage-windows.js';

// من جذر المستودع: يقرؤه vitest وPlaywright معًا، ولا import.meta في محوّل Playwright
const fx = JSON.parse(readFileSync(join(process.cwd(), 'leaders-app/src/sprint.fixture.json'), 'utf8'));
export const COHORT = { id: 'c1', name: 'دفعة يناير', starts_on: '2027-01-01', is_default: false };
export const TRACKS = { three: 'M1I1L1', four: 'M2I2L2', five: 'M3I3L3' };

/** البرنامج: القالب كما ينتجه المعالج، بمعرّف لكل بند */
export function program(o = {}) {
  const p = sprintProgram({ source: { stages: fx.stages, requirements: fx.requirements, milestones: [] }, library: { modules: fx.modules, models: fx.models, labs: fx.labs }, loads: fx.loads, stamp: 't', ...o });
  return { ...p, requirements: p.requirements.map((r, i) => ({ ...r, id: `r${i}` })) };
}

/** @param {{ track: string, today: string, done?: (r: any, n: number) => boolean, approved?: boolean, preRated?: boolean, def?: any, cohort?: any, evidence?: any, progress?: any, pending?: (r: any) => boolean }} o
 *  done(بند، رقم سبرنته بين سبرنتات البرنامج): هل أنجزه المشارك؟ وpending: سلّمه وما زال عند مستشاره */
export function scene({ track, today, done = () => false, approved = true, preRated = true, def = program(), cohort = COHORT, evidence = {}, progress = {}, pending = () => false }) {
  const now = new Date(today.length > 10 ? today : `${today}T07:00:00Z`);
  const all = def.stages.filter((s) => s.rules?.sprint).map((s) => s.key);
  const nOf = (r) => all.indexOf(r.folded_from || r.stage_key) + 1;
  const windows = stageWindows(def.stages, cohort);
  const opens = sprintOpens(def.stages, cohort);
  const mine = personalSprints(def, approved ? track : null);
  const load = fx.loads[track];
  const did = (r) => done(r, nOf(r));
  const by = (kind) => mine.requirements.filter((r) => r.kind === kind);
  const readIds = by('reading').filter(did).flatMap((r) => r.config.module_ids || []);
  // جلسة لكل يوم حي في منتصف نافذة سبرنته، ولجلسات التوجيه مواعيدها
  const dayOf = (r) => { const w = windows[r.stage_key]; return w ? new Date(new Date(`${w.from}T06:00:00Z`).getTime() + (w.from === w.to ? 0 : 3) * 864e5) : null; };
  const workshops = by('workshop').map((r) => { const at = dayOf(r); return { id: `ws-${r.id}`, requirement_id: r.id, title_ar: r.title_ar, mode: 'in_person', location_ar: 'الرياض', starts_at: at?.toISOString(), ends_at: at && new Date(at.getTime() + 6 * 36e5).toISOString() }; });
  const ev = {
    chapters: approved ? fx.modules.filter((m) => m.id in load.read) : [],
    reading: Object.fromEntries(readIds.map((id) => [id, { words: 600, active_seconds: 4000, slices: Array(20).fill(200) }])),
    quizzes: Object.fromEntries(readIds.map((id) => [id, { score: 1 }])),
    workshops, attended: new Set(by('workshop').filter(did).map((r) => `ws-${r.id}`)),
    coaching: by('coaching').filter(did).flatMap((r) => Array.from({ length: r.config.sessions_required || 1 }, (_, i) => ({ id: `co-${r.id}-${i}`, requirement_id: r.id, kind: 'scheduled', status: 'attended', starts_at: now.toISOString(), ends_at: now.toISOString() }))),
    modelsLocked: !approved,
    models: Object.fromEntries(fx.models.filter((m) => m.capstone_sort == null || m.key in load.write).map((m) => {
      const r = by('model').find((x) => x.config.model_key === m.key);
      return [m.key, { model_id: m.id, title: m.title_ar, status: r && did(r) ? (pending(r) ? 'submitted' : 'reviewed') : null }];
    })),
    labs: Object.fromEntries(fx.labs.map((l) => { const r = by('lab').find((x) => x.config.lab_key === l.key); return [l.key, { item_id: l.id, title: l.title_ar, active: true, ...(r && did(r) ? { attempts: 2, best: 90, first_at: now.toISOString() } : { attempts: 0 }) }]; })),
    ...evidence,
  };
  const activity = Object.fromEntries(mine.requirements.map((r) => [r.id, activityFor(r, ev, now.getTime())]).filter(([, a]) => a));
  const prog = { ...Object.fromEntries(mine.requirements.filter((r) => !activity[r.id] && did(r)).map((r) => [r.id, { status: 'done', completed_at: now.toISOString() }])), ...progress };
  const levels = approved ? Object.fromEntries(track.match(/[MIL]\d/g).map((x) => [{ M: 'milestone', I: 'impact', L: 'leadership' }[x[0]], ['beginner', 'intermediate', 'advanced'][x[1] - 1]])) : {};
  const journey = buildJourney({
    stages: mine.stages.map((s) => ({ ...s, ...(opens[s.key] ? { opens_on: opens[s.key] } : {}) })), requirements: mine.requirements, progress: prog, levels,
    state: { profileCompleted: true, hasCv: true, baselineSubmitted: true, placementApproved: approved, initiativeNamed: approved, preRated }, activity, cohortStart: cohort.starts_on, detail: true, today: now,
  }).map((s) => (windows[s.key] && s.lane !== 'service' ? { ...s, window: windows[s.key] } : s));
  return { journey, progress: journeyProgress(journey), windows, opens, now, keys: all };
}

/** اللحظات الخمس التي تُراجع في كل عدد: قبل الاعتماد، وأول أسبوع، وسبرنتان مفتوحان معًا، وسبرنت اكتمل، ويوم الختام */
export function moments(track, def = program()) {
  const w = scene({ track, today: '2027-01-02', def }).windows;
  const all = def.stages.filter((s) => s.rules?.sprint).map((s) => s.key);
  const plus = (d, n) => new Date(new Date(`${d}T07:00:00Z`).getTime() + n * 864e5).toISOString();
  const gate = (r) => ['profile', 'assessment', 'approval'].includes(r.stage_key);
  // الورشة والاستبانة مع اليوم الأول، وبقية الأول ناقصة
  const partial = (r, n) => gate(r) || (n === 1 && ['reading', 'workshop'].includes(r.kind));
  const end = def.stages.find((s) => s.key.endsWith('-end'));
  return {
    before: scene({ track, today: plus(COHORT.starts_on, 0), approved: false, def }),
    first: scene({ track, today: plus(w[all[0]].from, 1), done: (r) => gate(r), def }),
    two: scene({ track, today: plus(w[all[1]].from, 1), done: partial, def }),
    done: scene({ track, today: plus(w[all[0]].to, -3), done: (r, n) => gate(r) || n === 1, def }),
    closing: scene({ track, today: plus(w[end.key].from, 0), done: (r, n) => gate(r) || n > 0, def }),
    // بعد مسح الرمز في القاعة: يكتمل بند الحضور فتكتمل مرحلته ويُفتح ما بعدها، كما يفعل الخادم
    inside: scene({ track, today: plus(w[end.key].from, 0), done: (r, n) => gate(r) || n > 0 || (r.stage_key === end.key && r.kind === 'workshop'), def }),
    // مساء اليوم نفسه بعد انتهاء جلسته: هنا يُطلب رأيه في الأيام التي حضرها
    ended: scene({ track, today: plus(w[end.key].from, 0.3), done: (r, n) => gate(r) || n > 0 || (r.stage_key === end.key && r.kind === 'workshop'), def }),
  };
}
