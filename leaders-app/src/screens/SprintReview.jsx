// مراجعة عدد السبرنتات في ملف المشارك (التصور 5.2): لمستشار دفعته في نهاية الثاني. يبقى العدد، أو يزيد واحدًا، أو ينقص واحدًا بسبب مكتوب.
// الخادم يحسم متى تظهر وما يُرفض ولماذا (sprintReviewCard)، والشاشة تقول سبب ما لا يصح قبل الضغط
import React, { useState } from 'react';
import { xpCall } from '../api.js';
import { dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { unitCount } from '../../../supabase/functions/leaders-api/labels.js';

const NOTE_MIN = 10;
const DONE_AR = { keep: 'أبقيت العدد', more: 'زدت واحدًا', less: 'أنقصت واحدًا' };

export default function SprintReview({ pid, r, onDone }) {
  const [open, setOpen] = useState(!r.reviewed);
  const [pick, setPick] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async (choice) => {
    if (choice !== 'keep' && note.trim().length < NOTE_MIN) { setErr(`اكتب السبب في ${NOTE_MIN} أحرف على الأقل، ويُحفظ في السجل باسمك`); return; }
    setBusy(true); setErr('');
    const x = await xpCall('xp.sprint-review', { participant_id: pid, choice, count: r.count, ...(choice === 'keep' ? {} : { note: note.trim() }) });
    setBusy(false);
    if (!x?.success) { setErr(x?.message || 'تعذّر الحفظ، حاول بعد قليل'); return; }
    setPick(null); setNote(''); setOpen(false);
    onDone?.();
  };
  const choose = (k) => { setErr(''); setPick(pick === k ? null : k); };
  const stage = pick ? r[pick] : null;
  return (
    <section className="xf-sprints stack" data-need-at="sprints" aria-labelledby="xf-spr-h" data-testid="sprint-review">
      <div className="row between"><b id="xf-spr-h">{r.reviewed && !open ? `رحلته من ${unitCount(r.count, r.unit)}` : `هل تكفيه رحلة من ${unitCount(r.count, r.unit)}؟`}</b>
        {r.reviewed && <small className="muted">{DONE_AR[r.reviewed.choice]} في {dateAr(r.reviewed.at)}{!open && <> <button type="button" className="link small" onClick={() => setOpen(true)}>راجعه</button></>}</small>}</div>
      {open && (
        <>
          <p className="small muted">عدد مستواه {r.base}. ما كتبه لا يُمس في الخيارات كلها.</p>
          <div className="row wrap">
            <button type="button" className="btn sm" disabled={busy} onClick={() => send('keep')}>أبقِ العدد</button>
            {r.more && <button type="button" className="btn ghost sm" disabled={busy || !!r.more.no} aria-expanded={pick === 'more'} onClick={() => choose('more')}>زد «{r.more.title}»</button>}
            {r.less && <button type="button" className="btn ghost sm" disabled={busy || !!r.less.no} aria-expanded={pick === 'less'} onClick={() => choose('less')}>أنقص «{r.less.title}»</button>}
          </div>
          {[r.more, r.less].filter((x) => x?.no).map((x) => <p key={x.title} className="small muted">{x.no}.</p>)}
          {stage && (
            <div className="stack">
              <p className="small">{pick === 'more' ? `يُضاف إلى رحلته «${stage.title}»${stage.ask ? `: ${stage.ask}` : ''}` : `يخرج «${stage.title}» من رحلته، وما بقي من محتواه ينتقل إلى ما قبله.`}</p>
              <label className="field"><span>السبب</span><textarea className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
              <div className="row"><button type="button" className="btn sm" disabled={busy} onClick={() => send(pick)}>{busy ? 'يحفظ…' : pick === 'more' ? 'أضفه إلى رحلته' : 'أخرجه من رحلته'}</button>
                <button type="button" className="link small" onClick={() => choose(pick)}>إلغاء</button></div>
            </div>
          )}
        </>
      )}
      {err && <p className="alert err small" role="alert">{err}</p>}
    </section>
  );
}
