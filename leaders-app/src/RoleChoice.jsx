// ════════════════════════════════════════════════════════════════
// اختيار الوجهة لبريد له دور آخر: خبير أو منسق جهة، قبل إنشاء حساب مشارك
// ════════════════════════════════════════════════════════════════
// يظهر بعد إثبات ملكية البريد فقط (رمز أو رابط أو Google)، فلا يكشف لغير صاحبه شيئًا.
// proof: الإثبات نفسه ({ email, code } أو { email, link } أو { credential }). اختيار لوحة يرسله مع الوجهة
// (auth.role-handoff)، فتعود جلسة اللوحة وتُحفظ في مفتاحها ويُنتقل إليها داخلًا، دون دخول ثانٍ.
// إن تعذّر التسليم تبقى اللوحة رابطًا عاديًا إلى صفحة دخولها مع رسالة قصيرة.
import React, { useState } from 'react';
import { call, coordSession, xpSession } from './api.js';
import { ROLE_HANDOFF } from './labels.js';

const DOORS = {
  expert: { href: '/x', title: 'لوحة الخبير', hint: 'طلباتك وجلساتك وساعات خبرتك', store: xpSession },
  org: { href: '/org', title: 'لوحة الجهة', hint: 'مشاركو جهتك وتقدّمهم', store: coordSession },
};

export default function RoleChoice({ roles, onParticipant, busy, proof }) {
  const [going, setGoing] = useState('');
  const [failed, setFailed] = useState(false);
  const open = async (r, ev) => {
    if (!proof || failed) return;   // بلا إثبات أو بعد تعذّر التسليم: الرابط العادي إلى صفحة دخول اللوحة
    ev.preventDefault();
    if (going) return;
    setGoing(r);
    const res = await call('auth.role-handoff', { ...proof, role: r }).catch(() => null);
    if (res?.success && res.token) { DOORS[r].store.set(res.token); window.location.assign(DOORS[r].href); return; }
    setGoing(''); setFailed(true);
  };
  return (
    <div className="stack">
      <div>
        <p className="eyebrow">أين تريد الدخول؟</p>
        <h1>بريدك مسجل في دور آخر</h1>
        <p className="muted">هذا البريد مسجل {roles.includes('expert') ? 'خبيرًا في شبكة البرنامج' : 'مسؤولًا لجهة'}. لوحتك هناك، ولا تحتاج حساب مشارك إلا إن كنت ستشارك في البرنامج نفسه.</p>
      </div>
      {roles.map((r) => DOORS[r] && (
        <a key={r} className="btn block" href={DOORS[r].href} data-door={r} aria-busy={going === r || undefined} onClick={(ev) => open(r, ev)}>{going === r ? ROLE_HANDOFF.opening : DOORS[r].title}<small style={{ display: 'block', fontWeight: 400, opacity: 0.8 }}>{DOORS[r].hint}</small></a>
      ))}
      {failed && <p className="small" role="alert">{ROLE_HANDOFF.failed}</p>}
      <button type="button" className="btn ghost block" disabled={busy} onClick={onParticipant}>سأشارك في البرنامج: أنشئ حساب مشارك</button>
    </div>
  );
}
