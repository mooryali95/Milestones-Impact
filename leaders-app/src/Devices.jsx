// ════════════════════════════════════════════════════════════════
// أجهزتك: الجلسات السارية وإنهاء أي جهاز غير هذا، للمشارك (سطر في ملفه) والخبير والجهة (لوح من الترويسة)
// ════════════════════════════════════════════════════════════════
import React, { useEffect, useRef, useState } from 'react';
import { Said } from './step.jsx';
import { ConfirmSheet, openSheet } from './ConfirmDialog.jsx';
import { countAr } from '../../supabase/functions/leaders-api/labels.js';

const METHOD = { email_code: 'رمز البريد', email_link: 'رابط البريد', link: 'رابط البريد', google: 'حساب Google', passkey: 'مفتاح المرور', switch: 'تبديل الحساب' };
const deviceOf = (ua = '') => {
  const os = /iPhone|iPad/.test(ua) ? 'iPhone أو iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'جهاز';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? `${br} على ${os}` : os;
};
export const when = (t) => (t ? new Date(t).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '');
const DEVICES = (n) => countAr(n, 'جهاز واحد', 'جهازان', 'أجهزة', 'جهازًا');

// send: مرسل الباب (call أو xpCall أو coordCall). actions: فعلا القائمة والإنهاء فيه. onCount: العدد مكتوبًا لمن يعرضه
export function DeviceList({ send, actions, onCount }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const box = useRef(null);
  useEffect(() => { onCount?.(list?.length ? DEVICES(list.length) : null); }, [list]);
  const load = () => { setFailed(false); send(actions.list).then((r) => { if (r.success) setList(r.sessions || []); else setFailed(true); }); };
  useEffect(load, []);
  const revoke = async (id) => {
    if (busy) return;
    setBusy(true); setNote(null);
    const r = await send(actions.revoke, id ? { id } : {});
    setBusy(false);
    if (r.success) { setList(r.sessions || []); setNote({ text: id ? 'أُنهيت جلسة الجهاز.' : 'خرجت من الأجهزة الأخرى.' }); box.current?.focus(); } else setNote({ text: r.message, bad: true });
  };
  const others = (list || []).filter((x) => !x.current);
  return (
    <div className="devices" ref={box} tabIndex={-1} role="group" aria-label="أجهزتك">
      {failed ? <p className="small" role="alert">تعذّر تحميل أجهزتك. <button type="button" className="link" onClick={() => { box.current?.focus(); load(); }}>أعد المحاولة</button></p>
        : !list ? <p className="small muted">جارٍ التحميل…</p> : <>
          <p className="small muted">الأجهزة التي دخلت منها خلال آخر أسبوعين. إن رأيت جهازًا لا تعرفه فأنهِ جلسته.</p>
          <ul className="device-list">
            {list.map((x) => (
              <li key={x.id}>
                <div><b>{deviceOf(x.user_agent || '')}</b>{x.current && <span className="chip ok">هذا الجهاز</span>}
                  <br /><small className="muted">{[METHOD[x.method] || x.method, `آخر نشاط ${when(x.last_seen_at || x.created_at)}`].filter(Boolean).join('، ')}</small></div>
                {!x.current && <button type="button" className="link small" aria-disabled={busy || undefined} onClick={() => revoke(x.id)}>إنهاء</button>}
              </li>
            ))}
          </ul>
          {others.length > 0 && <div className="row"><button type="button" className="btn ghost sm" aria-disabled={busy || undefined} onClick={() => revoke()}>اخرج من الأجهزة الأخرى</button></div>}
        </>}
      <Said note={note} />
    </div>
  );
}

/** لوح «أجهزتك» للخبير والجهة، فوق أي شاشة. رابط بريد الدخول الجديد يفتحه (?devices=1) */
export async function openDevices(send, door) {
  const actions = { list: `${door}.sessions-list`, revoke: `${door}.sessions-revoke` };
  const { close } = await openSheet((resolve) => (
    <ConfirmSheet className="devices-sheet" alert={false} title="أجهزتك" actions={[]} cancel="إغلاق" onChoose={resolve}><DeviceList send={send} actions={actions} /></ConfirmSheet>
  ));
  close();
}

/** يُستدعى بعد الدخول: يفتح اللوح مرة إن جاء من البريد، ويزيل العلامة من العنوان */
export function useDevicesLink(ready, send, door) {
  useEffect(() => {
    if (!ready) return;
    const u = new URL(window.location.href);
    if (!u.searchParams.has('devices')) return;
    u.searchParams.delete('devices');
    window.history.replaceState(window.history.state, '', u);
    openDevices(send, door);
  }, [ready]);
}

export const DevicesButton = ({ send, door, className = 'btn sm xpp-head-btn' }) => <button type="button" className={className} onClick={() => openDevices(send, door)}>أجهزتك</button>;
