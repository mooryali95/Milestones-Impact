// ════════════════════════════════════════════════════════════════
// التحقق الإضافي: بالبصمة (مفتاح المرور) أو برمز تطبيق المصادقة، بما يملكه الحساب وحده
// ════════════════════════════════════════════════════════════════
// نافذة واحدة لغرضين (step_up.ts): agent_key تأكيد لمرة واحدة قبل تغيير مفتاح المساعد (Agent.jsx)،
// وwrite يفتح التعديل والتنزيل في الجلسة نفسها (App.jsx وidentity.js). ومعه: fresh تحقق حديث لعملية حساسة، وremember
// يبقي الجلسة للاطلاع 30 يومًا، وpasskeyOnly لما لا يقبل الخادم فيه غير مفتاح المرور.
import React, { useCallback, useEffect, useState } from 'react';
import { call, session } from './api.js';
import { passkeyCancelled, passkeyGet, passkeySupported } from './passkey.js';
import { addPasskey } from './passkey-add.js';
import { Spinner, useEscape } from './ui.jsx';

// رسائل الرموز التي ترد من التحقق نفسه، وما سواها رسالة الخادم كما هي
const CODE_AR = {
  replay: 'استُعمل هذا الرمز للتو. انتظر الرمز التالي في التطبيق.',
  bad_code: 'الرمز غير صحيح. أدخل الرمز الحالي من تطبيق المصادقة.',
};
export const stepUpMessage = (r) => CODE_AR[r?.code] || r?.message || 'تعذّر التحقق';

const NOTE = {
  agent_key: 'تأكيد لمرة واحدة صالح 5 دقائق لهذه الجلسة وحدها.',
  write: 'تأكيد واحد يفتح التعديل والتنزيل، ولا تحتاج إلى الخروج.',
};

// لا طريقة على الحساب ومضى على دخوله وقت: لا شيء يؤكد به هنا إلا دخول جديد
const NEED_LOGIN = 'مضى على دخولك أكثر من عشر دقائق. اخرج وادخل من جديد، ثم أنشئ المفتاح.';

export default function StepUp({ onDone, onCancel, title, note, cancel = 'إلغاء', purpose = 'agent_key', fresh = false, remember = false, passkeyOnly = false }) {
  const ask = { purpose, ...(fresh && { fresh }), ...(remember && { remember }) };
  // طلبات النافذة نفسها لا تفتح نافذة فوقها (identity.js)
  const send = (action, body) => call(action, body, { direct: true });
  const [sec, setSec] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const me = session.load()?.user || {};
  useEscape(onCancel);
  // تعذر القراءة لا يترك النافذة على مؤشر التحميل: يُعرض الخطأ مع إعادة المحاولة
  const readSec = useCallback(() => { setSec(null); call('security-status', {}, { direct: true }).then((r) => setSec(r?.success ? r : { failed: true })).catch(() => setSec({ failed: true })); }, []);
  useEffect(() => { readSec(); }, [readSec]);
  const hasKey = !!sec?.passkeys?.length && passkeySupported();
  // حال تطبيق المصادقة الآن من security-status، وجلسة الدخول احتياط لخادم أقدم
  const canTotp = !passkeyOnly && !!(sec?.totp_enabled ?? me.totp_enabled) && !(sec?.passkey_only ?? me.passkey_only);
  const viaKey = async () => {
    setBusy(true); setErr('');
    try {
      const o = await send('step-up-options', ask);
      if (!o.success) throw new Error(stepUpMessage(o));
      // الجلسة بعامل ثانٍ أصلًا (أُكّدت الهوية من نافذة أخرى): لا خيارات ولا WebAuthn، والطريقة طريقة الجلسة
      if (o.already) { setBusy(false); onDone(o.method || 'passkey'); return; }
      const response = await passkeyGet(o.options);
      const v = await send('step-up-verify', { ...ask, response });
      if (!v.success) throw new Error(stepUpMessage(v));
      onDone('passkey');
    } catch (e) { if (!passkeyCancelled(e)) setErr(e.message || 'تعذّر التحقق'); }
    setBusy(false);
  };
  // لا طريقة على الحساب: ينشئ مفتاحه هنا ثم يؤكد به، بلا ذهاب إلى الإعدادات
  const create = async () => {
    setBusy(true); setErr('');
    const r = await addPasskey(undefined, { direct: true });
    setBusy(false);
    if (r.ok) readSec(); else if (!r.cancelled) setErr(r.code === 'reauth' ? NEED_LOGIN : r.message || 'تعذّر حفظ المفتاح');
  };
  const viaCode = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    const v = await send('step-up-totp', { ...ask, code: code.trim() });
    setBusy(false);
    if (!v.success) return setErr(stepUpMessage(v));
    setCode('');
    // «already» يحمل طريقة الجلسة الفعلية (قد تكون مفتاح المرور)، لا طريقة هذا الزر
    onDone(v.already ? v.method || 'totp' : 'totp');
  };
  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="mid-box ag-stepup" role="dialog" aria-modal="true" aria-labelledby="ag-su-h">
        <h3 id="ag-su-h">{title}</h3>
        <p className="la-muted">{note || NOTE[purpose] || NOTE.agent_key}</p>
        {!sec ? <Spinner /> : sec.failed ? <div className="la-err" role="alert">تعذّرت قراءة طرق التحقق على حسابك. <button type="button" className="btn-sm ghost" onClick={readSec}>أعد المحاولة</button></div> : (
          <div className="ag-su-opts">
            {hasKey && <button type="button" className="btn-sm primary" disabled={busy} onClick={viaKey} autoFocus>أكّد بالبصمة (مفتاح المرور)</button>}
            {canTotp && (
              <form onSubmit={viaCode} className="ag-su-code">
                <label>أكّد برمز تطبيق المصادقة
                  <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="رمز تطبيق المصادقة" />
                </label>
                <button type="submit" className="btn-sm" disabled={busy || code.length !== 6}>أكّد بالرمز</button>
              </form>
            )}
            {!hasKey && !canTotp && (sec.passkeys?.length || !passkeySupported()
              ? <p className="la-err" role="alert">{passkeyOnly || passkeySupported() ? 'هذا يحتاج مفتاح المرور، ولا يعمل على هذا المتصفح. افتح اللوحة من الجهاز الذي عليه مفتاحك.' : 'لا طريقة تأكيد تعمل على هذا المتصفح. افتح اللوحة من جهاز بقفل شاشة، أو أضف تطبيق المصادقة من «الإعدادات» (⚙).'}</p>
              : <><p className="la-muted">لا مفتاح مرور على حسابك بعد. أنشئه الآن ببصمتك أو قفل جهازك، ثم أكّد به.</p>
                <button type="button" className="btn-sm primary" disabled={busy} onClick={create}>أنشئ مفتاح المرور</button></>)}
          </div>
        )}
        {err && <p className="la-err" role="alert">{err}</p>}
        <div className="mid-act"><button type="button" className="mid-btn" onClick={onCancel}>{cancel}</button></div>
      </div>
    </div>
  );
}
