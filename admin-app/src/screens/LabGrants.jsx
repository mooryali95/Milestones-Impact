// من فُتح لهم المختبر: نموذج الفتح، والمنح القائمة والمنتهية في العمود الجانبي
import React, { useEffect, useRef, useState } from 'react';
import { date as day, L } from '../leaders.js';
import Form from '../Form.jsx';
import { useUI } from '../ui.jsx';
import { grantRows } from '../lab-view.js';

const SHOWN = 8;

export function GrantForm({ data, reload, onClose }) {
  const { toast } = useUI();
  const itemName = Object.fromEntries((data.items || []).map((it) => [it.id, it.title_ar]));
  return (
    <Form title="افتح المختبر" className="dy-form"
      fields={[
        { name: 'target', label: 'لمن', type: 'select', options: { org: 'جهة كاملة (كل مشاركيها، الحاليين والقادمين)', person: 'مشارك بعينه' } },
        { name: 'organization_id', label: 'الجهة', type: 'select', options: Object.fromEntries(data.orgs.map((o) => [o.id, o.name])), show: (v) => v.target !== 'person' },
        { name: 'email', label: 'بريد المشارك', type: 'email', dir: 'ltr', show: (v) => v.target === 'person' },
        { name: 'item_id', label: 'ماذا', type: 'select', empty: 'المختبر كله (وما يُضاف إليه لاحقًا)', options: itemName },
        { name: 'expires_at', label: 'حتى (اختياري)', type: 'date', help: 'اتركه فارغًا ليبقى مفتوحًا. فتح الشيء نفسه مرة أخرى يجدد مدته.' },
      ]}
      values={{ target: 'org', organization_id: data.orgs[0]?.id }}
      onSave={(v) => L('admin.lab-grant', v.target === 'person' ? { email: v.email, item_id: v.item_id, expires_at: v.expires_at } : { organization_id: v.organization_id, item_id: v.item_id, expires_at: v.expires_at })}
      onClose={(saved) => { onClose(); if (saved) { toast('فُتح المختبر'); reload(); } }} />
  );
}

function Rows({ title, more, rows, detail, canWrite, onRevoke }) {
  const [all, setAll] = useState(false);
  const first = useRef(null);
  useEffect(() => { if (all) first.current?.focus(); }, [all]);
  if (!rows.length) return null;
  const shown = all ? rows : rows.slice(0, SHOWN);
  return (
    <>
      <h3>{title}</h3>
      <ul className="stg-rows">
        {shown.map((r, i) => (
          <li key={r.id} ref={i === SHOWN ? first : undefined} tabIndex={i === SHOWN ? -1 : undefined}>
            <p className="stg-n">{r.who}<small className={r.live ? undefined : 'stg-late'}>{r.line}</small>
              {detail && <small>{!r.org && r.g.participants?.email && <bdi dir="ltr">{r.g.participants.email}</bdi>}
                <span>فتحه <bdi dir="ltr">{r.g.created_by}</bdi> في {day(r.g.created_at)}</span></small>}
            </p>
            {canWrite && <button type="button" className="stg-act" aria-label={`أغلق ${r.what} عن ${r.who}`} onClick={() => onRevoke(r)}>أغلق</button>}
          </li>
        ))}
      </ul>
      {rows.length > SHOWN && !all && <button type="button" className="stg-act" onClick={() => setAll(true)}>{more} {rows.length}</button>}
    </>
  );
}

export function GrantList({ data, reload, canWrite }) {
  const { toast, confirm } = useUI();
  const [detail, setDetail] = useState(false);
  const head = useRef(null);
  const revoke = async ({ g, asked, what }) => {
    if (!(await confirm(`إغلاق ${g.item_id ? `«${what}»` : 'المختبر'} عن ${asked}؟ تبقى محاولاته ونقاطه السابقة.`, { ok: 'أغلقه' }))) return;
    const r = await L('admin.lab-revoke', { id: g.id });
    if (!r.success) { toast(r.message, 'error'); return; }
    toast('أُغلق');
    await reload();
    head.current?.focus({ preventScroll: true });   // زره ذهب مع صفه
  };
  const known = Array.isArray(data.grants);
  const { orgs, people } = grantRows(data);
  const props = { detail, canWrite, onRevoke: revoke };
  return (
    <div className="lx-gr">
      <h2 ref={head} tabIndex={-1}>لمن هو مفتوح</h2>
      {!known && <p className="stg-late" role="alert">لم تصل القائمة. <button type="button" className="stg-act" onClick={reload}>حاول مرة أخرى</button></p>}
      {known && !data.grants.length && <p className="stg-m">لم يُفتح بعد لجهة ولا لمشارك. افتحه لجهة فيظهر لكل مشاركيها قسمًا مستقلًا في التطبيق، أو لمشارك بعينه.</p>}
      <Rows title="الجهات" more="كل الجهات، وعددها" rows={orgs} {...props} />
      <Rows title="المشاركون" more="كل المشاركين، وعددهم" rows={people} {...props} />
      {known && data.grants.length > 0 && <button type="button" className="stg-act quiet lx-by" aria-pressed={detail} onClick={() => setDetail(!detail)}>{detail ? 'أخفِ من فتحه ومتى' : 'من فتحه ومتى'}</button>}
    </div>
  );
}
