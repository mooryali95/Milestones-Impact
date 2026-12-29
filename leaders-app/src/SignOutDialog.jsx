// ════════════════════════════════════════════════════════════════
// سؤال الخروج حين توجد على الجهاز جلسة دور آخر (مشارك، خبير، منسق جهة)
// ════════════════════════════════════════════════════════════════
// نافذة من التطبيق بثلاثة أزرار صريحة بدل نافذة المتصفح: كان «إلغاء» فيه يُخرج من البوابة وحدها، وأزراره بلغة
// المتصفح لا بالنص المكتوب، ولا طريق للتراجع (فحص الجاهزية p-entry-9). المكوّن نفسه في البوابات الثلاث.
// askSignOut يعيد true إن خرج المستخدم، وfalse إن تراجع فتبقى الشاشة كما هي.
// اللوح من ConfirmSheet (ConfirmDialog.jsx) المشترك مع كل تأكيد في التطبيق: حبس التركيز وEsc والعودة إلى زر «خروج».
import React, { useState } from 'react';
import { askConfirm, ConfirmSheet, openSheet } from './ConfirmDialog.jsx';
import { otherRoleSessions, roleLabel, signOut } from './api.js';
import { flushPending } from '../../shared/ui/undo-send.js';
import { blindKept } from './blind-kept.js';
import { BLIND_KEPT_AR as K, DECISION_SAVE_AR as D } from '../../supabase/functions/leaders-api/labels.js';

export function SignOutDialog({ here, others, onChoose }) {
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmSheet className="signout-sheet" alert={false} focusFirst busy={busy} title="الخروج من المنصة"
      msg={`أنت داخل على هذا الجهاز أيضًا بصفة ${others.join(' و')}. على جهاز مشترك اخرج من كل الأدوار.`}
      actions={[{ label: 'اخرج من كل الأدوار', value: 'all' }, { label: `اخرج من حساب ${roleLabel(here)} وحده`, value: 'here' }]}
      onChoose={(v) => { if (v) setBusy(true); onChoose(v); }} />
  );
}

// قرار ما زال في نافذة التراجع يُرسل بالجلسة النافذة قبل إنهائها. رُفض: لا خروج، ورسالته ظاهرة في الشاشة؛ والضغطة التالية تُخرج.
// لم يصل رده: لا خروج إلا بتأكيد صريح، فالجلسة لازمة لإعادة إرساله
async function leave(here, all = false) {
  const sent = await flushPending();
  if (sent === false) return false;
  if (sent !== true && !(await askConfirm(D.leaveMsg, { title: D.leaveTitle, ok: D.leaveGo, cancel: D.leaveStay, danger: true }))) return false;
  if ((here === 'expert' || all) && blindKept.any() && !(await askConfirm(K.outMsg, { title: K.closeTitle, ok: K.outGo, cancel: K.closeStay, danger: true }))) return false;
  await signOut(here, all);
  return true;
}

export async function askSignOut(here) {
  const others = otherRoleSessions(here);
  if (!others.length) return leave(here);
  const { choice, close } = await openSheet((resolve) => <SignOutDialog here={here} others={others} onChoose={resolve} />);
  const left = !!choice && await leave(here, choice === 'all');
  // التراجع يعيد التركيز إلى زر «خروج» (close)؛ وإن كان داخل قائمة الحساب التي أُغلقت فإلى زرها (.pm-btn)، لا إلى body
  close();
  if (!choice && (!document.activeElement || document.activeElement === document.body)) document.querySelector('.pm-btn')?.focus?.();
  return left;
}
