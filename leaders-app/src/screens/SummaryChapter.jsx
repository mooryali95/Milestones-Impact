// ════════════════════════════════════════════════════════════════
// الملخص التنفيذي فصلًا (تقرير خبراء الوثيقة، المرحلة 2): «رسالتك إلى صاحب القرار» على خط الوثيقة بعد الفصول، بالحفظ التلقائي نفسه
// ════════════════════════════════════════════════════════════════
// لا بيانات جديدة: النص في capstones.summary_ar، ويُحفظ بإجراء capstone.summary القائم (الخادم يحكم بالقفل وطلب التعديل).
// الحفظ من وحدة الحفظ التلقائي الواحدة (autosave.js) كفصول الوثيقة: مهلة ثم إرسال، وإعادة الإخفاق العابر، والمغادرة ترسل فورًا.
// الاقتراح من البطاقة (initial بلا حفظ) لا يُعد تعديلًا ولا يُرسل حتى يغيّره المشارك؛ ويحفظه التقديم كما كان (Capstone.jsx).
import React, { useEffect, useRef, useState } from 'react';
import { call } from '../api.js';
import { CalmHead, CalmScreen, WriteTop } from '../calm.jsx';
import { onPhone } from '../on-phone.js';
import { createAutosave } from '../autosave.js';
import { useUnsavedGuard } from '../unsaved.js';
import { saveStateOf } from '../form-ux.js';
import { CHANGE_REQUEST_AR, SUMMARY_CHAPTER } from '../../../supabase/functions/leaders-api/capstone-change-request.js';

export const SUMMARY_MAX = 3000;

// initial: النص كما حمّله الخادم أو اقتراحه. editable: الوثيقة مسودة أو معادة. locked: خارج طلب تعديل بفصول محددة (summary_outside)
// leaveRef: حفظ صريح قبل مغادرة الفصل (خط الوثيقة والرجوع)، يعيد false إن فشل فيبقى الفصل مفتوحًا والخطأ ظاهرًا
export default function SummaryChapter({ initial = '', editable = true, locked = false, hint = '', onBack, leaveRef = null, nav = null }) {
  const can = editable && !locked;
  const [text, setText] = useState(initial);
  const [st, setSt] = useState({ dirty: false, saving: false, error: false, retrying: false, savedAt: null });
  const canRef = useRef(can);
  canRef.current = can;
  const [saver] = useState(() => createAutosave({
    save: (summary, { keepalive }) => call('capstone.summary', { summary }, keepalive ? { keepalive: true } : null),
    enabled: () => canRef.current,
    onChange: setSt,
  }));
  useEffect(() => {
    saver.reset(initial);
    saver.start();
    const away = () => { if (canRef.current && saver.state().dirty) saver.flush({ keepalive: true }); };
    const vis = () => { if (document.visibilityState === 'hidden') away(); };
    const back = () => saver.online();
    window.addEventListener('pagehide', away);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', back);
    return () => {
      window.removeEventListener('pagehide', away);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', back);
      saver.stop();
    };
  }, []);
  useUnsavedGuard(st.dirty && can, () => saver.flush({ keepalive: true }));
  if (leaveRef) leaveRef.current = async () => (can ? saver.flush() : true);
  const state = saveStateOf({ locked: !can, saveErr: st.error, saving: st.saving, dirty: st.dirty, savedAt: st.savedAt });
  const n = [...text].length;
  const field = (
    <textarea className="input" rows={10} maxLength={SUMMARY_MAX} disabled={!can} value={text}
      onChange={(e) => { setText(e.target.value); saver.edit(e.target.value); }}
      onBlur={() => { if (can && saver.state().dirty) saver.flush(); }}
      aria-labelledby="cp-summary-h" aria-describedby="cp-summary-hint" data-testid="summary-text" />
  );
  const said = {
    locked: locked ? CHANGE_REQUEST_AR.locked : 'الوثيقة مقدَّمة، فيُقرأ الملخص ولا يُعدَّل الآن',
    saving: 'جارٍ الحفظ…',
    error: <span className="ws-save-err" role="alert">{st.retrying ? 'لم يُحفظ بعد، ونعيد المحاولة تلقائيًا. ما كتبته باقٍ في هذه الصفحة.' : 'لم يُحفظ، وما كتبته باقٍ في هذه الصفحة.'} <button type="button" className="link small" onClick={() => saver.flush({ force: true })}>أعد المحاولة</button></span>,
    dirty: 'تعديلات غير محفوظة…',
    saved: `محفوظ ${st.savedAt?.toLocaleTimeString?.('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) || ''}`,
    idle: can ? 'يُحفظ تلقائيًا أثناء الكتابة' : '',
  }[state];
  const count = `${n} من ${SUMMARY_MAX} حرف`;
  // الهاتف: شاشة كتابة واحدة كشاشات الفصول. والحاسوب: خط الوثيقة بجانب الورقة كما كان
  if (onPhone()) {
    return (
      <div className="wr summary-ch" data-testid="summary-chapter">
        <CalmScreen at="summary" look="write" action={{ label: 'العودة إلى الوثيقة', onClick: onBack, attrs: { 'data-testid': 'summary-back' } }}
          head={<WriteTop back={{ label: 'وثيقة مبادرتك', go: onBack }} frac={n ? 1 : 0} note={<span data-testid="summary-save-state" data-state={state}>{said}</span>} />}>
          <CalmHead id="cp-summary-h">{SUMMARY_CHAPTER.title}</CalmHead>
          {locked && <p className="calm-soft" data-testid="summary-outside">{CHANGE_REQUEST_AR.locked}</p>}
          <p className="calm-soft" id="cp-summary-hint">{hint}</p>
          {field}
          <p className="calm-soft">{count}</p>
        </CalmScreen>
      </div>
    );
  }
  const view = (
    <div className="model summary-ch" data-testid="summary-chapter">
      <button type="button" className="link small" onClick={onBack}>→ وثيقة مبادرتك</button>
      <header className="model-hero">
        <span className="model-icon" aria-hidden="true">◆</span>
        <div>
          <h2 id="cp-summary-h">{SUMMARY_CHAPTER.title}</h2>
          <p id="cp-summary-hint">{hint}</p>
        </div>
      </header>
      {locked && <p className="alert info small" data-testid="summary-outside">{CHANGE_REQUEST_AR.locked}</p>}
      <div className="wsheet stack">
        {field}
        <div className="row summary-ch-bar">
          <small className="muted">{count}</small>
          <small data-testid="summary-save-state" data-state={state}>{said}</small>
          <button type="button" className="btn gold sm" onClick={onBack} data-testid="summary-back">العودة إلى الوثيقة</button>
        </div>
      </div>
    </div>
  );
  return nav ? <div className="ch-layout">{nav}{view}</div> : view;
}
