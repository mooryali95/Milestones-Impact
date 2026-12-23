// رأي المشارك بعد السبرنت: يحفظه صاحبه ويراه، ولا يقرؤه غيره إلا مجمَّعًا على لوحة البناء (sprint-pulse.js).
// لا يدخل التقييم ولا الرحلة ولا ملفه ولا ما تراه جهته ومستشاره.
import { all, db, Fail, must } from './core.ts';
import { counted } from './counting.ts';
import { handedIn } from './journey-map.js';
import { journeyFor } from './participant.ts';
import { PULSE_ASKS, pulseOk, pulseSummary } from './sprint-pulse.js';

type Body = Record<string, any>;
const TABLE = 'sprint_pulse';
const missing = (e: any) => ['42P01', 'PGRST205'].includes(String(e?.code || ''));

// ما سلّمه هو من سبرنتاته وحده: لا رأي في سبرنت لم يعمله، ولا مفتاح من خارج رحلته
async function stageOf(p: any, key: unknown) {
  const j = await journeyFor(p, { lite: true });
  const s = j.journey.find((x: any) => x.key === String(key || '') && x.sprint);
  if (!s || !j.def.program_id || !handedIn(s)) throw new Fail('يُسأل عن هذا بعد أن تسلّم ما عليك فيه', 409, 'not_done');
  return { key: s.key as string, program: j.def.program_id as string };
}
const rowOf = (p: any, at: { key: string; program: string }) => db.from(TABLE).select('useful, hours').eq('participant_id', p.id).eq('program_id', at.program).eq('stage_key', at.key).maybeSingle();

/** إجابته السابقة، أو ready=false قبل الترحيل فلا يُسأل */
export async function mine(p: any, b: Body) {
  const at = await stageOf(p, b.stage_key);
  const { data, error } = await rowOf(p, at);
  if (error && missing(error)) return { success: true, ready: false, answers: null };
  if (error) must({ data, error });
  return { success: true, ready: true, answers: { useful: (data as any)?.useful ?? null, hours: (data as any)?.hours ?? null } };
}

/** نقرة واحدة تحفظ سؤالها وحده، وتُصحَّح بنقرة أخرى */
export async function save(p: any, b: Body) {
  const given = PULSE_ASKS.map((a) => a.key).filter((k) => b[k] != null);
  if (given.length !== 1 || !pulseOk(given[0], b[given[0]])) throw new Fail('إجابة غير معروفة');
  const at = await stageOf(p, b.stage_key);
  const { error } = await db.from(TABLE).upsert({ participant_id: p.id, program_id: at.program, stage_key: at.key, [given[0]]: b[given[0]], updated_at: new Date().toISOString() }, { onConflict: 'participant_id,program_id,stage_key' });
  if (error) { if (missing(error)) throw new Fail('غير متاح الآن', 409, 'not_migrated'); must({ data: null, error }); }
  return { success: true };
}

/** للوحة البناء: مجمَّعة لكل سبرنت، بلا حسابات العرض والاختبار. تعذّرها يخفي السطر وحده */
export async function boardPulse(programId: string) {
  try {
    const rows = await all((f, t) => counted(db.from(TABLE).select('stage_key, useful, hours, participants!inner(is_demo, is_test)').eq('program_id', programId), 'participants').order('participant_id').order('stage_key').range(f, t));
    return pulseSummary(rows as any[]);
  } catch (e) { if (!missing(e)) console.error('sprint pulse', (e as any)?.message || e); return {}; }
}
