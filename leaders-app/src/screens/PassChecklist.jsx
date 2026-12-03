// «طريقك إلى الشهادة» (تصور توحيد التقدم، المرحلة 3): عرض لما يبنيه الخادم (pass.js passChecklist) دون حساب
// البند المنجز ✓، وما لم يكتمل ○، والمكوّن الموزون (done = null) بلا علامة لأنه قيمة لا شرط
export const checkMeta = (c) => (c?.total && c.formula !== 1 ? `${c.done} من ${c.total}` : '');

export default function PassChecklist({ c }) {
  if (!c?.items?.length) return null;
  return (
    <div className="pass-checklist" data-testid="pass-checklist">
      {c.note && <p className="small muted" data-testid="pass-checklist-note">{c.note}</p>}
      <ul className="clean">
        {c.items.map((it) => (
          <li key={it.key} data-key={it.key} data-done={it.done === null ? undefined : String(!!it.done)}>
            <span className="pc-mark" aria-hidden="true">{it.done === null ? '' : it.done ? '✓' : '○'}</span>
            <div>
              {it.done !== null && <span className="sr-only">{it.done ? 'مكتمل: ' : 'لم يكتمل: '}</span>}
              <span>{it.label}</span>
              {it.note && <div className="small muted pc-note">{it.note}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
