// ════════════════════════════════════════════════════════════════
// هل ينتظر هذا التقييم الختامي هذا الخبير؟ القاعدة الواحدة للصندوق وقائمة المشاركين وملف المشارك ونظرة المشرف
// ════════════════════════════════════════════════════════════════
// ما يُعدّ قرارًا له هو ما يقبله الخادم منه لو صوّت الآن (vote في final.ts وrequireFinalEdit في file.ts): سياسة التقييم ولائحة فريق
// الاعتماد (voteBlock)، ومن يوقّع (canSign)، وإعداد الرؤية adv_final_edit لدفعته. ومن صوّت أو أعدّ أو عدّل يستبعده finalAwaitsViewer.
// تُقرأ الإعدادات لمن له تقييم معلّق وحده، فالغالب بلا قراءة زائدة. تعذّرها يرمي، فيحسمه المستدعي.
import { db } from './core.ts';
import { canSign, frozenPolicy, isTeamPolicy, voteBlock } from './final.js';
import { defaultProgramId } from './programs.ts';
import { finalAwaitsViewer } from './peer.js';
import { visibilityOfMany } from './visibility.ts';

type Row = Record<string, any>;
export type SignRole = 'lead' | 'deputy_approved' | null;
/** أعمدة final_evaluations التي تلزم القاعدة. اللقطة لسياستها المثبّتة، ولا يخرج منها شيء في رد */
export const FINAL_GATE_COLS = 'participant_id, program_id, status, submitted_at, submitted_by, adjust, votes, snapshot';
const NOT_SIGNER = 'not_signer';

/** ختم كل صف بما يمنع الخبير منه: vote_block (لا يُقبل صوته) وlocked (لا يقرّر الختامي أصلًا، فلا ينتظره معلّقًا ولا مُعادًا).
 *  roleOf: صفته مع صاحب الصف كما في finalDeciderOf، وnull لمن لا يقرّر */
export async function gateFinals<T extends Row>(e: { email?: string | null }, rows: T[], roleOf: (pid: string) => SignRole): Promise<(T & { vote_block: string | null; locked: boolean })[]> {
  const live = rows.filter((r) => ['pending', 'returned'].includes(r.status) && roleOf(r.participant_id));
  const people = [...new Set(live.map((r) => r.participant_id as string))].map((id) => ({ id }));
  const [vis, programs, def] = live.length
    ? await Promise.all([visibilityOfMany(people), db.from('programs').select('id, final_eval').then((r: any) => { if (r.error) throw r.error; return (r.data || []) as Row[]; }),
      live.some((r) => !r.program_id) ? defaultProgramId().catch(() => null) : Promise.resolve(null)])
    : [new Map<string, any>(), [] as Row[], null];
  const programOf = new Map(programs.map((p) => [p.id, p]));
  return rows.map((r) => {
    const role = roleOf(r.participant_id);
    const locked = !role || vis.get(r.participant_id)?.adv_final_edit === false;
    let block: string | null = null;
    if (!locked && r.status === 'pending') {
      const program = programOf.get(r.program_id || def) || null;
      const policy = frozenPolicy(r.snapshot, program);
      block = voteBlock(e.email, r, program?.final_eval ?? null, { team: isTeamPolicy(policy) }) || (canSign(policy, role).allowed ? null : NOT_SIGNER);
    }
    return { ...r, vote_block: block, locked };
  });
}

/** المعلّق الذي ينتظر قراره هو، من صفوف مقروءة بأعمدة FINAL_GATE_COLS */
export async function finalsAwaiting<T extends Row>(e: { email?: string | null }, rows: T[], roleOf: (pid: string) => SignRole): Promise<T[]> {
  return (await gateFinals(e, rows, roleOf)).filter((r) => r.status === 'pending' && finalAwaitsViewer(r, e.email));
}
