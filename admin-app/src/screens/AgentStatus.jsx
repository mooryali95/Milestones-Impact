// لسان «الحالة» في مساعد الموقع: أرقام الشهر وآخر المحادثات، والعمود الرملي بمفتاح التشغيل وما يعمل به المساعد
import React, { useId, useState } from 'react';
import { enableBlock, gateText, orgsSummary } from '../agent-admin.js';
import { keyWord, modelName, money, monthNums } from '../agent-view.js';
import { navigate } from '../route.js';
import SquareSwitch from '../SquareSwitch.jsx';
import { Spinner } from '../ui.jsx';
import { BigNums, ReadError, when } from './AgentParts.jsx';
import { ConvRows } from './AgentConversations.jsx';

function Details({ s }) {
  const gate = s.gateKnown ? gateText(s, when) : { ok: false, text: 'لم تصل نتيجة التقييم' };
  return (
    <dl className="stg-dl ags-more">
      <div><dt>جدول الأسعار</dt><dd className={s.known_model ? 'ags-ok' : 'ags-warn'}>{s.known_model ? 'فيه سعر النموذج' : 'ليس فيه سعر النموذج'}</dd></div>
      <div><dt>السقف اليومي</dt><dd>{s.cap_micros == null ? 'لم يصل' : `${money(s.cap_micros)} دولار`}</dd></div>
      <div><dt>نسخة المعرفة</dt><dd><bdi>{s.versions.knowledge_version || 'لم تصل'}</bdi></dd></div>
      <div className="is-wide"><dt>شرط التقييم</dt><dd className={gate.ok ? 'ags-ok' : 'ags-warn'}>{gate.text}</dd></div>
      {s.enabled_at && <div className="is-wide"><dt>{s.enabled ? 'آخر تشغيل' : 'آخر إيقاف'}</dt><dd>{s.enabled_by && <><bdi>{s.enabled_by}</bdi>، </>}{when(s.enabled_at)}</dd></div>}
    </dl>
  );
}

export function StatusSide({ s, writable, busy, onToggle, onKey }) {
  const [more, setMore] = useState(false);
  const id = useId();
  const block = s.lost.length ? 'لم تصل حاله كاملة' : enableBlock(s);
  const why = !s.enabled && block;
  const key = keyWord(s.keyKnown ? s.key : null), orgs = orgsSummary(s.companion_off);
  return (
    <>
      <h2>التشغيل</h2>
      <div className={`ags-run${why?.length > 40 ? ' is-long' : ''}`}>
        <p>{s.enabled ? 'مشغّل' : 'مطفأ'}<small id="ag-block">{why || (s.effective ? 'يظهر للزوار في الموقع' : s.enabled ? 'في اللوحة، ولا يرد الآن' : 'جاهز للتشغيل')}</small></p>
        <SquareSwitch id="ag-enable" label="مساعد الموقع للزوار" checked={s.enabled} describedBy="ag-block" disabled={busy || !writable || !!why} onChange={onToggle} />
      </div>
      <section className="stg-sec">
        <h2>ما يعمل به</h2>
        <dl className="stg-dl">
          <div><dt>المفتاح</dt><dd><button type="button" className={`ags-link is-${key.tone || 'none'}`} onClick={onKey}>{key.word}</button></dd></div>
          <div><dt>النموذج</dt><dd title={s.model || undefined}>{modelName(s.model)}</dd></div>
          <div><dt>مفتاح الطوارئ</dt><dd className={s.env_mode === 'off' ? 'ags-bad' : ''} title={s.env_mode === 'off' ? 'يطفئ المساعد مهما كان في هذه اللوحة' : 'التشغيل والإطفاء من هذه اللوحة'}>{s.env_mode === 'off' ? 'مفعّل' : 'غير مفعّل'}</dd></div>
        </dl>
        <div id={id}>{more && <Details s={s} />}</div>
        <button type="button" className="stg-act" aria-expanded={more} aria-controls={id} onClick={() => setMore(!more)}>{more ? 'أخفِ التفاصيل' : 'تفاصيل الإعداد'}</button>
      </section>
      <section className="stg-sec">
        <h2>مرافق الجهات</h2>
        <p>{s.companion_off == null ? 'لم يصل عدد الجهات الموقفة' : orgs.text}</p>
        <p className="stg-m">يُضبط من نموذج الجهة، ولا يمس مساعد الموقع.</p>
        <button type="button" className="stg-act" onClick={() => navigate({ ctx: 'leaders', tab: 'orgs' })}>افتح الجهات</button>
      </section>
    </>
  );
}

export default function StatusTab({ u, recent, reload, reloadRecent, onOpen, onAll }) {
  const m = u?.success ? monthNums(u) : null;
  return (
    <>
      <section>
        <div className="stg-h"><h2>آخر 30 يومًا</h2></div>
        {!u.success ? <ReadError message={u.message} onRetry={reload} /> : m.none ? <p className="ags-nil">لا محادثات بعد. تظهر هنا أعدادها حين يحادث الزوار المساعد.</p> : (
          <>
            {m.nums.length > 0 && <BigNums items={m.nums} />}
            {m.lost.length > 0 && <p className="ags-nil">لم يصل {m.lost.join('، و')}.</p>}
          </>
        )}
      </section>
      {!(m?.none && recent?.success && !recent.rows.length) && <section className="stg-sec">
        <div className="stg-h"><h2>آخر المحادثات</h2>{recent?.success && recent.rows.length > 0 && <button type="button" className="stg-act" onClick={onAll}>كل المحادثات</button>}</div>
        {!recent ? <Spinner /> : !recent.success ? <ReadError message={recent.message} onRetry={reloadRecent} /> : !recent.rows.length ? <p className="ags-nil">لا محادثات في هذه المدة.</p>
          : <ConvRows brief rows={recent.rows.slice(0, 5)} onOpen={onOpen} label="آخر المحادثات" />}
      </section>}
    </>
  );
}
