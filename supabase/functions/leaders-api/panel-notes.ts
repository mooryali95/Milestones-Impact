// ════════════════════════════════════════════════════════════════
// لجنة التحكيم، المرحلة الثالثة: إشعارات المحكّم في مركز رسائله (participant_notifications، الفئة panel، العمود expert_id)
// ════════════════════════════════════════════════════════════════
// منع التكرار: عنصر واحد لكل مرجع (panelRef: إسناد، أو ملخص نسخة، أو عضوية دفعة) يُحدَّث في مكانه بالحدث الأحدث،
// لا صف لكل حدث. holdForQueue لا يجمّع صفوف التطبيق، فيُكتب هذا صراحة هنا. الحدث نفسه مكررًا (النبضة كل ساعة) لا يغيّر شيئًا.
// في المنصة وحدها بلا بريد (الدعوة تصل بالبريد من admin.panel-call). أي تعذّر يُسجَّل ولا يُفشل الفعل الذي استدعاه.
import { db } from './core.ts';
import { noteOf } from './panel-judge.js';

const nowIso = () => new Date().toISOString();

/** يكتب أو يحدّث عنصر المرجع. due: مهلة «ينتظرك» للأحداث المطلوبة. الحدث غير المطلوب يغلق العنصر (resolved_at) */
// hold: عنصر «ينتظرك» يدخل البريد المجمّع (mail_held_at، يرسله decisionSweep مرة في اليوم لعناصر اللجنة) بدل بريد لكل إسناد.
// قبل ترحيل العمود يُكتب بلاه، فيبقى في المنصة وحدها كما كان
export async function panelNote(expertId: string | null | undefined, ref: string, kind: string, x: { name?: string; due?: string | null; hold?: boolean } = {}) {
  if (!expertId) return false;
  const t = noteOf(kind, x);
  if (!t) return false;
  try {
    const { data: cur, error } = await db.from('participant_notifications').select('id, title, resolved_at').eq('expert_id', expertId).eq('ref', ref).eq('category', 'panel')
      .order('created_at', { ascending: false }).limit(1);
    if (error) { console.error('panel note read:', error.message || error); return false; }
    const row: Record<string, unknown> = {
      title: t.title.slice(0, 300), excerpt: t.excerpt,
      action_until: t.action ? (x.due || new Date(Date.now() + 7 * 864e5).toISOString()) : null,
      resolved_at: t.resolve ? nowIso() : null,
    };
    const hit = ((cur || []) as any[])[0];
    if (hit) {
      // الحدث نفسه مرة أخرى: لا تغيير، فلا يعود غير مقروء كل ساعة
      if (hit.title === row.title && !!hit.resolved_at === !!row.resolved_at) return false;
      // والحدث نفسه بعنوان حمل الاسم قبل حجبه: يُصحَّح العنوان في مكانه بلا إعادته غير مقروء
      const head = noteOf(kind, {})?.title || '';
      if (head && x.name && String(hit.title || '').startsWith(head) && !!hit.resolved_at === !!row.resolved_at) {
        const { error: e1 } = await db.from('participant_notifications').update({ title: row.title }).eq('id', hit.id);
        if (e1) console.error('panel note title:', e1.message || e1);
        return false;
      }
      const { error: e2 } = await db.from('participant_notifications').update({ ...row, read_at: null, created_at: nowIso() }).eq('id', hit.id);
      if (e2) console.error('panel note update:', e2.message || e2);
      return !e2;
    }
    const base: Record<string, unknown> = { expert_id: expertId, category: 'panel', ref, emailed: false, ...row };
    let { error: e3 } = await db.from('participant_notifications').insert(x.hold && t.action ? { ...base, mail_held_at: nowIso() } : base);
    if (e3 && x.hold && t.action) ({ error: e3 } = await db.from('participant_notifications').insert(base));
    if (e3) console.error('panel note insert:', e3.message || e3);
    return !e3;
  } catch (e) {
    console.error('panel note:', (e as Error)?.message || e);
    return false;
  }
}
