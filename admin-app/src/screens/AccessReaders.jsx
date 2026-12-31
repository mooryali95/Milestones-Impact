// من يطّلع على محادثات التوجيه: المالك يمنح مديرًا عامًا أو يسحب منه، وآخر من فتح محادثة من. يظهر للمالك وحده
import React, { useCallback, useEffect, useState } from 'react';
import { L } from '../leaders.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { date } from '../dates.js';
import SquareSwitch from '../SquareSwitch.jsx';
import { Spinner, useUI } from '../ui.jsx';
import { Mail, ReadError } from './AgentParts.jsx';

export default function AccessReaders() {
  const { toast } = useUI();
  const [g, setG] = useState(null);
  const load = useCallback(() => L('admin.guide-transcript-grants').then((r) => setG(r || { success: false }), () => setG({ success: false })), []);
  useEffect(() => { load(); }, [load]);
  if (!g) return <Spinner />;
  if (!g.success) return <ReadError message={g.message} onRetry={load} />;
  if (g.ready === false) return <p className="stg-m">سجل المحادثات لم يُرحَّل بعد.</p>;
  if (!Array.isArray(g.admins)) return <ReadError message="وصل الرد بلا أسماء المديرين" onRetry={load} />;
  const reads = Array.isArray(g.reads) ? g.reads : null;
  const flip = async (x, on) => {
    setG((s) => ({ ...s, admins: s.admins.map((y) => (y.id === x.id ? { ...y, granted: on } : y)) }));
    const r = await L('admin.guide-transcript-grant', { admin_id: x.id, on });
    if (!r.success) { toast(r.message, 'error'); load(); return; }
    toast(on ? `يطّلع ${x.email} على المحادثات الآن` : `سُحب اطلاع ${x.email} على المحادثات`);
    load();
  };
  return (
    <>
      {!g.admins.length ? <p className="stg-m">لا مدير عام غيرك.</p> : (
        <ul className="ags-grants" aria-label="المديرون">
          {g.admins.map((x) => (
            <li key={x.id}>
              <p><label id={`gd-grant-${x.id}-l`} htmlFor={`gd-grant-${x.id}`}><Mail>{x.email}</Mail></label>{x.granted && x.granted_at ? <small id={`gd-grant-${x.id}-d`}>منذ {date(x.granted_at)}</small> : <small>{x.granted ? 'يطّلع' : 'لا يطّلع'}</small>}</p>
              <SquareSwitch id={`gd-grant-${x.id}`} labelledBy={`gd-grant-${x.id}-l`} describedBy={x.granted && x.granted_at ? `gd-grant-${x.id}-d` : undefined} checked={x.granted} onChange={(on) => flip(x, on)} />
            </li>
          ))}
        </ul>
      )}
      <h3>آخر من اطّلع</h3>
      {!reads ? <p className="stg-m">لم يصل سجل الاطلاع.</p> : !reads.length ? <p className="stg-m">لم يفتح أحد محادثة بعد.</p> : (
        <ul className="ags-reads">{reads.map((r, i) => <li key={i}><b><Mail>{r.by}</Mail></b> فتح محادثة {r.name || 'مشارك محذوف'}{r.messages != null ? ` (${countAr(r.messages, 'رسالة واحدة', 'رسالتان', 'رسائل', 'رسالة')})` : ''}<small>{date(r.at)}</small></li>)}</ul>
      )}
    </>
  );
}
