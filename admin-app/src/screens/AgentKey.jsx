// ════════════════════════════════════════════════════════════════
// لسان «المفتاح» في مساعد الموقع: مصدره وحاله، ومفتاح جديد بتأكيد الهوية، والرجوع إلى سر الخادم
// ════════════════════════════════════════════════════════════════
// المفتاح يُلصق في حقل كتابة فقط لا يُحفظ في أي مخزن، ويُمسح بعد الإرسال وعند مغادرة اللسان أو الشاشة.
import React, { useEffect, useRef, useState } from 'react';
import { KEY_ERROR_AR, keyLooksValid, keyMessage } from '../agent-admin.js';
import { normKeySet } from '../agent-data.js';
import { keyWord } from '../agent-view.js';
import { useUI } from '../ui.jsx';
import { A, when } from './AgentParts.jsx';

export function KeySide() {
  return (
    <section>
      <h2>كيف يُحفظ</h2>
      <p>المفتاح لا يُعرض بعد حفظه أبدًا، ويُحفظ مشفرًا في Vault. يسري خلال دقيقة.</p>
      <p>ويصلك وأصحاب الحساب تنبيه بكل تغيير.</p>
    </section>
  );
}

/** ask({ title, done }): نافذة التأكيد عند الشاشة (StepUp)، وdone بعد نجاحه وحده. focus: عدّاد ينقل المؤشر إلى الحقل */
export default function KeyTab({ s, reload, writable, ask, focus }) {
  const { toast, confirm } = useUI();
  const [key, setKey] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const field = useRef(null);
  useEffect(() => () => setKey(''), []);
  useEffect(() => { if (focus) field.current?.focus(); }, [focus]);
  const k = s.key, word = keyWord(s.keyKnown ? k : null);
  const save = async () => {
    setBusy(true);
    const r = await A('admin.agent-key-set', { key: key.trim() }, normKeySet);
    setKey('');
    setBusy(false);
    if (!r.success) return setMsg({ bad: true, text: keyMessage(r) });
    setMsg({ bad: false, text: `حُفظ المفتاح ••••${r.key.last4}. يسري خلال دقيقة.${r.model_ok === false ? ' تنبيه: النموذج المضبوط لم يظهر في قائمة نماذج الحساب.' : ''}` });
    toast('حُفظ المفتاح');
    return reload();
  };
  const clear = async () => {
    let force = false;
    if (s.enabled && !k.env_present) {
      if (!(await confirm('لا سر ANTHROPIC_API_KEY في الخادم، فالرجوع يطفئ المساعد. المتابعة؟', { danger: true, ok: 'ارجع وأطفئ' }))) return;
      force = true;
    } else if (!k.env_present) {
      if (!(await confirm('لا سر ANTHROPIC_API_KEY في الخادم، فيبقى المساعد بلا مفتاح حتى تحفظ مفتاحًا جديدًا، ولا يمكن تفعيله ولا تقييمه. المتابعة؟', { danger: true, ok: 'ارجع بلا مفتاح' }))) return;
    }
    setBusy(true);
    const r = await A('admin.agent-key-clear', { force });
    setBusy(false);
    setMsg(r.success ? { bad: false, text: 'عاد المفتاح إلى سر الخادم، وحُذف من Vault.' } : { bad: true, text: keyMessage(r) });
    reload();
  };
  const submit = (e) => {
    e.preventDefault();
    if (!keyLooksValid(key)) return setMsg({ bad: true, text: keyMessage({ code: 'invalid_key' }) });
    setMsg(null);
    return ask({ title: 'تأكيد حفظ مفتاح المساعد', done: save });
  };
  const last4 = k.source === 'db' ? k.last4 : k.source === 'env' ? k.env_last4 : null;
  return (
    <>
      <h2 className="ags-lead">{!s.keyKnown ? 'لم تصل حال المفتاح' : k.source ? 'المفتاح' : 'لا مفتاح'}{last4 && <> <bdi>••••{last4}</bdi></>}{k.source && <span className={`is-${word.tone || 'none'}`}> {word.word}</span>}</h2>
      {s.keyKnown && <dl className="stg-dl ags-facts">
        <div><dt>مصدره</dt><dd title={k.source === 'env' ? 'ANTHROPIC_API_KEY' : undefined}>{k.source === 'db' ? 'من اللوحة' : k.source === 'env' ? <>سر الخادم <bdi>ANTHROPIC_API_KEY</bdi></> : 'لا مفتاح'}</dd></div>
        {k.source === 'db' && k.set_by && <div><dt>ضبطه</dt><dd><bdi>{k.set_by}</bdi>{k.set_at && `، ${when(k.set_at)}`}</dd></div>}
        <div><dt>آخر نجاح</dt><dd>{when(k.ok_at) || 'لا شيء بعد'}</dd></div>
        <div><dt>آخر خطأ</dt><dd>{k.error ? `${KEY_ERROR_AR[k.error] || k.error}${k.error_at ? `، ${when(k.error_at)}` : ''}` : 'لا خطأ'}</dd></div>
      </dl>}
      {writable ? (
        <form className="stg-sec ags-keyform" onSubmit={submit}>
          <h2><label htmlFor="ag-key-in">مفتاح جديد</label></h2>
          <input ref={field} id="ag-key-in" type="password" autoComplete="off" spellCheck={false} dir="ltr" placeholder="sk-ant-..." value={key} onChange={(e) => setKey(e.target.value)} />
          <p className="stg-line-acts">
            <button type="submit" className="stg-do" disabled={busy || !key.trim()}>احفظ المفتاح</button>
            <button type="button" className="stg-act" disabled={busy || k.source !== 'db'} onClick={() => { setMsg(null); ask({ title: 'تأكيد الرجوع إلى سر الخادم', done: clear }); }}>ارجع إلى سر الخادم</button>
          </p>
        </form>
      ) : <p className="ags-nil">تغيير المفتاح للمدير الأعلى بجلسة مفتاح مرور أو تطبيق مصادقة.</p>}
      {msg && <p className={msg.bad ? 'ags-err' : 'ags-ok'} role={msg.bad ? 'alert' : 'status'}>{msg.text}</p>}
    </>
  );
}
