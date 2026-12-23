// نموذج المشارك كما كتبه، للقراءة: في محرر الكتيب، وتقييم العمل، وشاشة المراجعة (Review.jsx)
import React from 'react';

export default function ModelForm({ m, answers = {} }) {
  return (
    <div className="mp-form">{(m.fields || []).map((f, k) => {
      const v = answers[f.key];
      let input;
      if (f.type === 'select') input = <div className="mp-seg">{(f.options || []).map((o) => <span key={o} className={v === o ? 'on' : ''}>{o}</span>)}</div>;
      else if (f.type === 'table') {
        const rows = Array.isArray(v) && v.length ? v : Array.from({ length: f.min_rows || 1 }, () => []);
        // عمل مشارك: العمود المخفي للتأسيسي (columns_beginner) لا يُعرض إن بقي فارغًا في كل الصفوف، والمكتوب فيه يبقى ظاهرًا (قاعدة «لا فقد»)
        const cb = Array.isArray(f.columns_beginner) && Array.isArray(v) && v.length ? f.columns_beginner : null;
        const shown = (f.columns || []).map((c, j) => j).filter((j) => !cb || cb.includes(j) || rows.some((r) => String((r || [])[j] ?? '').trim()));
        input = (
          <div className="mp-table-wrap"><table className="mp-table">
            <thead><tr><th>#</th>{shown.map((j) => <th key={f.columns[j]}>{f.columns[j]}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}><td>{i + 1}</td>{shown.map((j) => <td key={f.columns[j]}>{(r || [])[j] || ''}</td>)}</tr>)}</tbody>
          </table></div>
        );
      } else input = <div className={`mp-in${f.type === 'textarea' ? ' big' : ''}`}>{v || ''}</div>;
      return <React.Fragment key={f.key || k}>{f.group && f.group !== m.fields[k - 1]?.group && <h5 className="mp-group">{f.group}</h5>}
        <div className="mp-f"><b>{f.label}{f.required === false ? ' (اختياري)' : ''}</b>{f.hint && <small>{f.hint}</small>}{input}</div></React.Fragment>;
    })}</div>
  );
}
