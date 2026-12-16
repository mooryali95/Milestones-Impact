import { db } from './core.ts';

// صف الوثيقة (capstones.submitted_at) لقاعدة حجب المسودات (draftHidden) في مسارات الخبير خارج الوثيقة (reviewItem، modelRead):
// فصل في وثيقة قُدّمت مرة لا يُحجب، كما في withoutDrafts. تعذّر القراءة يحجب (null: كأنها لم تُقدَّم)، كتعذّر قراءة المفتاح
export async function capstoneRowOf(participantId: string): Promise<{ submitted_at: string | null } | null> {
  const { data, error } = await db.from('capstones').select('submitted_at').eq('participant_id', participantId).maybeSingle();
  return error ? null : ((data as any) || { submitted_at: null });
}
