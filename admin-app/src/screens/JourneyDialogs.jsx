// ════════════════════════════════════════════════════════════════
// نافذتا الرحلة: مرحلة بلا نشاط حضور، وأثر التعديل قبل الحفظ
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { Dlg } from '../Daily.jsx';
import { Spinner } from '../ui.jsx';
import { impactAr } from '../cohort-journey.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { GUIDED_HINT_AR, NO_ATTEND_AR } from './JourneyStage.jsx';

// «أضفها هنا» (يُنشأ نشاط «ورش إضافية» بالحفظ)، أو في مرحلة أخرى فيها نشاط حضور. لا يُنشأ شيء قبل حفظ النموذج
export function NoAttendDialog({ stage, others, picked, onHere, onStage, onClose }) {
  const when = picked?.label ? `، ${picked.label}` : '';
  return (
    <Dlg title={`لا ورشة في «${stage.title}» الآن`} sub={`${NO_ATTEND_AR} كل ورشة تتبع نشاط حضور في مرحلتها، فمنه تظهر للمشارك في رحلته ويُحسب حضورها.`} testid="cj-noattend-dialog" onClose={onClose} className="jx-dlg"
      foot={<><button type="button" className="dy-gold" data-testid="cj-na-here" onClick={onHere}>أضف ورشة في «{stage.title}»{when}</button><button type="button" className="dy-txt" onClick={onClose}>أغلق</button></>}>
      <p className="jx-dlg-p">{GUIDED_HINT_AR} تختار في النموذج هل هي إلزامية أم اختيارية، وترى أثرها بالأرقام قبل الحفظ.</p>
      <h3>أو أضفها في مرحلة أخرى</h3>
      {others.length ? <ul>{others.map((o) => <li key={o.key}><button type="button" className="dy-txt is-do" onClick={() => onStage(o)}>{o.title}{when}</button></li>)}</ul>
        : <p className="dy-s">لا مرحلة في برنامج هذه الدفعة فيها نشاط حضور بعد.</p>}
    </Dlg>
  );
}

const toPeopleAr = (n) => `ل${n > 2 ? 'ـ' : ''}${countAr(n, 'مشارك واحد', 'مشاركين اثنين', 'مشاركين', 'مشاركًا')}`;
const Lines = ({ list }) => <ul className="jx-lines">{list.map((x) => <li key={x.key} className={x.kind}>{x.text}</li>)}</ul>;

// ما تغيّر سطرًا سطرًا، ومن يتأثر، والمعالم، والبريد، من الخادم وحده. «أبلغ المشاركين» (القرار 13) مطفأ افتراضيًا، ومن تجاوز
// مرحلة تعود (القرار 12) «اعفِ من تجاوزها» افتراضيًا
export function ImpactDialog({ r, busy, canSave, lock, onSave, onClose, opts, setOpts }) {
  const lines = r?.impact ? impactAr(r.impact, { notify: opts.notify }) : [];
  const changes = lines.filter((x) => x.kind === 'change');
  const reen = lines.filter((x) => x.kind === 'reenable');
  const rest = lines.filter((x) => x.kind !== 'change' && x.kind !== 'reenable');
  const members = r?.impact?.notify?.members || 0;
  const saving = canSave && r?.success;
  return (
    <Dlg title="راجع أثر التعديل قبل الحفظ" wide busy={busy} onClose={onClose} className="jx-dlg" testid="cj-impact"
      foot={<>{saving && <button type="button" className="dy-gold" disabled={busy || !r.changed} onClick={onSave}>{busy ? 'جارٍ الحفظ…' : 'احفظ الخطة'}</button>}
        <button type="button" className="dy-txt" disabled={busy} onClick={onClose}>عُد للتعديل</button></>}>
      {!r ? <Spinner /> : !r.success ? <p className="act-err" role="alert">{r.message}</p> : (
        <>
          <h3>ما يتغير</h3>
          {changes.length ? <Lines list={changes} /> : <p className="dy-s">لا تغيير في المدد أو التواريخ.</p>}
          {rest.length > 0 && <><h3>الأثر</h3><Lines list={rest} /></>}
          {reen.length > 0 && (
            <fieldset className="jx-choice">
              <legend>من تجاوز مرحلة تعود</legend>
              <Lines list={reen} />
              <label><input type="radio" name="cj-reenable" checked={opts.reenable !== 'apply'} disabled={!canSave} onChange={() => setOpts((o) => ({ ...o, reenable: 'exempt' }))} />
                <span><b>اعفِ من تجاوزها</b><small>تُعد لهم مكتملة بإعفاء يظهر في ملفهم، فلا يُقفل عليهم ما بعدها. الموصى به</small></span></label>
              <label><input type="radio" name="cj-reenable" checked={opts.reenable === 'apply'} disabled={!canSave} onChange={() => setOpts((o) => ({ ...o, reenable: 'apply' }))} />
                <span><b>أعدها عليهم</b><small>تصير نشطة عليهم، وقد تقفل ما بعدها حتى يكملوها</small></span></label>
            </fieldset>
          )}
          {r.impact.issues?.length > 0 && <><h3>تنبيهات الخطة</h3><Lines list={r.impact.issues.map((x) => ({ key: `${x.code}-${x.stage}`, kind: 'warn', text: x.msg }))} /></>}
          {members > 0 && canSave && (
            <div className="jx-choice"><label>
              <input type="checkbox" checked={!!opts.notify} onChange={(e) => setOpts((o) => ({ ...o, notify: e.target.checked }))} />
              <span><b>أبلغ المشاركين المتأثرين بالمواعيد الجديدة</b><small>ملاحظة «تغيّرت مواعيد رحلتك» {toPeopleAr(members)} في الرحلة، وتصلهم ببريد الملاحظات المعتاد. لا تُرسل ما لم تختره</small></span>
            </label></div>
          )}
          {lock && <p className="is-warn" role="note">{lock.msg}</p>}
          {!canSave && !lock && <p className="dy-s">صلاحيتك للعرض فقط: ترى الأثر ولا تحفظه.</p>}
        </>
      )}
    </Dlg>
  );
}
