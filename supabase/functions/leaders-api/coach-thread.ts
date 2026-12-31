// خيط الجلسات الفردية مع الخبير (coach-thread.js): موجز ما قبل الجلسة، وتأكيد الخبير حضور جلسته هو، والخطوة المتفق عليها.
// الخبير يكتب في جلسته وحدها، والمدير يصحح من «الأنشطة» كما كان (admin.coaching-mark). لا يغيّر الخبير ما أكده غيره.
import { audit, db, Fail, must } from './core.ts';
import { cleanStep, briefOf, lastStep, markState, STEP_DAYS, THREAD_AR } from './coach-thread.js';
import { groupCols } from './coaching-groups.ts';
import { expertScope } from './file.ts';
import { hideSprintCount, NEXT_WAIT_AR } from './sprint-veil.js';
import { isLevelHidden } from './level-view.ts';
import { journeyFor } from './participant.ts';
import { RULES } from './notice-rules.js';
import * as OB from './observations.ts';

type Body = Record<string, any>;
const isUuid = (v: unknown) => /^[0-9a-f-]{36}$/.test(String(v || ''));
const COLS = 'id, participant_id, expert_id, status, starts_at, ends_at, commitment, confirmed_by, updated_at';

// غير الموجودة وجلسة غيره برد واحد: لا يُعرف وجود جلسة بتجربة المعرّفات
async function mySession(expertId: string, id: unknown) {
  // group-once-exempt: جلسة واحدة بمعرّفها، لا جمع لساعاته
  const s = isUuid(id) ? must(await db.from('coaching_sessions').select(await groupCols(COLS)).eq('id', String(id)).maybeSingle()) as any : null;
  if (!s || s.expert_id !== expertId) throw new Fail('هذه الجلسة ليست من جلساتك', 403, 'not_yours');
  if (s.group_id) throw new Fail('هذه من جلسة جماعية. سجّل حضورها من ورقة حضور الجلسة', 409, 'group_session');
  return s;
}

/** قبل الجلسة (xp.session-brief): سؤال سبرنته وما بقي بيده بالاسم وآخر خطوة اتفق عليها. ما يخص رحلته لمن يفتح ملفه وحده،
 *  وخطوة جلسة خبير آخر لمستشاره وحده */
export async function brief(e: any, b: Body) {
  const scope = await expertScope(e);
  const s = await mySession(e.id, b.id);
  const advisor = scope.advisor.has(s.participant_id);
  // group-once-exempt: جلسات مشارك واحد لآخر خطوة، لا جمع لساعاته
  const rows = ((must(await db.from('coaching_sessions').select(await groupCols(COLS)).eq('participant_id', s.participant_id).eq('status', 'attended')) ?? []) as any[])
    .filter((x) => x.id !== s.id && (advisor || x.expert_id === e.id));
  // خيطه هو أولًا، ثم للمستشار خطوة خبير آخر منسوبة إلى غيره (mine)
  const step = lastStep(rows.filter((x) => x.expert_id === e.id)) || lastStep(rows);
  const last = step && { text: step.text, at: step.at, mine: step.expert_id === e.id };
  if (!advisor && !scope.assigned.has(s.participant_id)) return { success: true, file: false, last, now: null };
  const p = must(await db.from('participants').select('*').eq('id', s.participant_id).maybeSingle()) as any;
  // عدد سبرنتاته يتبع مستواه: قبل قراءة دليله لا يُقال «من كم» ولا يُسمّى ما لم يُفتح. وتعذّر معرفة ذلك يُسقط سطر رحلته وحده
  const [j, hidden] = p ? await Promise.all([journeyFor(p, { lite: true }), isLevelHidden(p.id).catch((err) => { console.error('brief level:', p.id, err?.message || err); return null; })]) : [null, false];
  const veil = j && hidden ? hideSprintCount(j.journey) : null;
  return { success: true, file: true, last, now: j?.opened && hidden !== null ? (veil?.wait ? { title: NEXT_WAIT_AR, no: '', ask: '', left: [], review: [] } : briefOf(veil ? veil.journey : j.journey)) : null };
}

/** تأكيد الخبير (xp.coaching-mark): حضر أو لم يحضر، والخطوة مع الحضور */
export async function expertMark(e: any, b: Body) {
  await expertScope(e);
  const s = await mySession(e.id, b.id);
  const was = s.status, had = s.commitment ?? null;
  const can = markState(s, e.email);
  if (!can) throw new Fail(THREAD_AR.closed, 403, 'closed');
  const status = String(b.status || '');
  if (!['attended', 'no_show'].includes(status)) throw new Fail('حالة غير صالحة');
  if (can === 'step' && status !== was) throw new Fail('أكّد حضورها فريق الإدارة، فتصحيحها منه', 409, 'not_yours');
  const now = new Date().toISOString();
  const step = status === 'attended' ? ('step' in b ? cleanStep(b.step) || null : had) : null;
  const row = { commitment: step, updated_at: now, ...(can === 'step' ? {} : { status, confirmed_by: e.email, confirmed_at: now }) };
  // مشروط بالحالة كما قُرئت: إن سبقه المدير فلا يُكتب فوقه
  const hit = (must(await db.from('coaching_sessions').update(row).eq('id', s.id).eq('status', was).select('id'), 'تعذّر حفظ الحضور') ?? []) as any[];
  if (!hit.length) throw new Fail('تغيّرت حالة الجلسة قبل حفظك. حدّث الصفحة', 409, 'stale');
  // نص الخطوة لا يُنسخ في السجل: يكفي أنه كُتب
  await audit('system', e.email, `coaching.${status}`, 'coaching_sessions', s.id, { status: was }, { status, by: 'expert', ...(step !== had ? { step: !!step } : {}) });
  // التنبيه في رحلته بلا بريد: نقرة خبير تُصحَّح في أسبوعها، والبريد لا يُسترد
  if (status === 'no_show' && was !== 'no_show') await OB.record(s.participant_id, { code: 'coaching_no_show', ref: s.id, ...RULES.coaching_no_show(s), mail: false });
  if (was === 'no_show' && status !== 'no_show') await OB.withdraw(s.participant_id, 'coaching_no_show', s.id);
  return { success: true, status, step };
}

/** للمشارك في رئيسيته: آخر خطوة ومع من ومتى. تعذّرها يخفي السطر وحده */
export async function stepFor(participantId: string) {
  // group-once-exempt: جلسات مشارك واحد، لا جمع لساعات خبير
  const { data, error } = await db.from('coaching_sessions').select(`${await groupCols(COLS)}, experts(full_name)`).eq('participant_id', participantId).eq('status', 'attended');
  if (error) return null;
  const last = lastStep(data as any[]);
  return last && Date.parse(last.at) > Date.now() - STEP_DAYS * 864e5 ? { text: last.text, at: last.at, with: (data as any[]).find((x) => x.id === last.session_id)?.experts?.full_name || null } : null;
}
