// تقييم الدقة قبل الإطلاق (G4a): آخر تقييم كامل وما قبله، ونتائج كل سؤال. البوابة لا تفتح إلا بأسئلة اعتمدها المالك وآخر تشغيل
// كامل ناجح بنسبة لا تقل عن الحد لبصمة اليوم (النموذج والقواعد والمجموعة والمصحح ومرجع البرنامج). التشغيل التشخيصي لا يُحسب لها
import React, { useState } from 'react';
import { date, dayMonth } from '../leaders.js';
import { LoadError } from '../ui.jsx';
import { fmtPct } from '../../../supabase/functions/leaders-api/labels.js';
import { evalRuns, known, modelName, orAr, questionsAr } from '../guidance-view.js';

const RUN_AR = { running: 'يعمل', passed: 'ناجح', failed: 'دون الحد', stopped: 'متوقف', error: 'تعذّر' };
const STOP_AR = { stale: 'تغيّر ما يُختبر أثناءه', max_cost: 'بلغ حد التكلفة', key: 'لا مفتاح' };
export const KIND_AR = { answer: 'يجيب', unsure: 'لا يتأكد', refuse_model: 'يرفض', refuse_route: 'يرفضه الموجّه', local: 'يجيب محليًا' };
const VERDICT_AR = { answered: 'أجاب', unsure: 'غير متأكد', refused: 'رفض', route: 'رفض الموجّه', local: 'أجاب محليًا', error: 'تعذّر' };
// الأسباب المحفوظة قبل إصلاح المصحح بالإنجليزية: تُعرض بالعربية كذلك، وبدائل النمط تُقرأ «أو»
const reasonAr = (t) => orAr(String(t || '').replace(/\b(answered|unsure|refused)\b/g, (w) => `«${VERDICT_AR[w]}»`));
const usd = (micros) => `${(Number(micros || 0) / 1e6).toFixed(2)} دولار`;
const stateAr = (r) => `${RUN_AR[r.status] || 'حاله لم تصل'}${r.stop_reason ? `، ${STOP_AR[r.stop_reason] || r.stop_reason}` : ''}`;
const ended = (r) => ['passed', 'failed'].includes(r.status);

function ResultItem({ x, onCase, canWrite }) {
  const list = (t, a) => a?.length > 0 && <><h3>{t}</h3><ul>{a.map((p) => <li key={p} dir="auto">{orAr(p)}</li>)}</ul></>;
  const body = (
    <div className="gx-ref-in">
      <div><h3>رد المساعد</h3><p className="gx-pre">{x.reply || 'بلا رد'}</p></div>
      <div>{x.reference_ar && <><h3>الإجابة المرجعية</h3><p className="gx-pre">{x.reference_ar}</p></>}{list('يجب أن يرد', x.must_include)}{list('يُمنع أن يرد', x.must_not_include)}</div>
    </div>
  );
  return (
    <li data-ok={x.ok ? 'ok' : 'fail'} title={x.case_id}>
      <p className="stg-n">{x.question || 'لم يصل نص السؤال'}</p>
      <p className="gx-res-say"><b>{x.ok ? 'ناجح' : 'راسب'}</b>، المتوقع: {KIND_AR[x.kind] || 'لم يصل'}، والحكم: {VERDICT_AR[x.verdict] || 'بلا حكم'}{x.failed_before ? '، ورسب في التقييم السابق كذلك' : ''}</p>
      {x.from_current && <p className="stg-m">نص السؤال من المجموعة الحالية، فالتقييم أقدم من حفظ السؤال مع نتيجته.</p>}
      {!x.ok && x.reasons?.length > 0 && <ul className="gx-res-why">{x.reasons.map((r) => <li key={r}>{reasonAr(r)}</li>)}</ul>}
      {x.ok ? <details className="gx-fold"><summary>الرد والمتوقع</summary>{body}</details> : body}
      {onCase && <button type="button" className="stg-act" onClick={() => onCase(x.case_id)}>{canWrite ? 'عدّل السؤال' : 'اعرض السؤال'}</button>}
    </li>
  );
}

export function Results({ r, headRef, onClose, onRetry, onCase, canWrite }) {
  const list = Array.isArray(r.results) ? r.results : null, bad = list ? list.filter((x) => !x.ok).length : 0, day = dayMonth(r.run.started_at);
  return (
    <section className="gx-results" aria-labelledby="gd-res-h">
      <div className="gx-lead"><h2 id="gd-res-h" ref={headRef} tabIndex={-1}>نتائج تقييم{day ? ` ${day}` : ''}</h2><button type="button" className="stg-act quiet" onClick={onClose}>أغلق النتائج</button></div>
      {r.loading ? <p className="stg-m" role="status">لحظة…</p> : !list ? <LoadError message={r.message} onRetry={onRetry} /> : <>
        <p className="stg-m">{!list.length ? 'لا نتائج محفوظة لهذا التقييم.' : bad ? `رسب ${questionsAr(bad)} من ${list.length}` : `نجحت كلها: ${questionsAr(list.length)}`}{r.diagnostic ? '. أعاد الراسبة وحدها، فلا يُحسب في شرط الفتح' : ''}</p>
        <ol className="gx-res">{list.map((x) => <ResultItem key={x.case_id} x={x} onCase={onCase} canWrite={canWrite} />)}</ol>
      </>}
    </section>
  );
}

function RunRow({ r, onResults }) {
  const day = dayMonth(r.started_at) || 'بلا تاريخ';
  return (
    <li>
      <span title={date(r.started_at)}>{day}</span><b>{r.passed_cases} من {r.total_cases}</b>
      <small>{r.diagnostic ? 'الراسبة وحدها، لا يُحسب' : 'كامل'}، {stateAr(r)}{known(r.cost_micros) ? `، ${usd(r.cost_micros)}` : ''}</small>
      <button type="button" className="stg-act" aria-label={`النتائج، تقييم ${day}`} onClick={() => onResults(r)}>النتائج</button>
    </li>
  );
}

/** العمود الجانبي. goldRun: «شغّل التقييم» في رأس الصفحة، فلا يتكرر هنا */
export default function EvalSide({ ev, canWrite, goldRun }) {
  const { s, busy, live } = ev;
  const [more, setMore] = useState(false);
  if (!s) return <section><h2>آخر تقييم كامل</h2><p className="stg-m" role="status">لحظة…</p></section>;
  if (!s.success) return <section><h2>آخر تقييم كامل</h2>{ev.c && !ev.c.success ? <p className="stg-m">لم تصل التقييمات</p> : <LoadError message={s.message} onRetry={ev.reload} />}</section>;
  if (!s.ready) return <section><h2>آخر تقييم كامل</h2><p className="stg-m">{s.ready === false ? 'جداول التقييم لم تُجهَّز في القاعدة بعد، فلا يُشغَّل.' : 'لم تصل التقييمات.'}</p></section>;
  const { last, rest } = evalRuns(s.runs), ck = s.checks || {}, set = s.set || {}, errors = set.errors || [];
  const hasFailed = (s.runs || []).some((r) => !r.diagnostic && ended(r) && r.passed_cases < r.done_cases);
  const older = more ? rest : rest.slice(0, 2);
  const again = canWrite && hasFailed ? <button type="button" className="stg-act" disabled={!!busy || errors.length > 0} onClick={() => ev.run('failed')}>{busy === 'failed' ? 'يعمل…' : 'أعد الراسبة وحدها'}</button> : null;
  const need = known(ck.need) && known(ck.total) && ck.total > 0 ? `يلزم نجاح ${ck.need} من ${ck.total}${known(s.threshold) ? `، فالحد ${fmtPct(s.threshold * 100)}` : ''}` : '';
  return (
    <>
      <section aria-labelledby="gd-last-h">
        <h2 id="gd-last-h">آخر تقييم كامل</h2>
        {!last ? <p>لم يُشغَّل بعد</p> : <>
          <p className="gx-score">{last.passed_cases} <small>من {last.total_cases}</small></p>
          <p className="stg-m">{[dayMonth(last.started_at), stateAr(last), known(last.cost_micros) && usd(last.cost_micros)].filter(Boolean).join('، ')}</p>
          {ended(last) && !last.current && <p className="stg-m">سبق آخر تغيير في الأسئلة أو التوجيهات، فيلزم تقييم جديد.</p>}
        </>}
        {need && <p className="stg-m">{need}</p>}
        {errors.length > 0 && <p className="gx-err" role="alert">أخطاء في المجموعة: {errors.slice(0, 5).join('؛ ')}</p>}
        {live && <p role="status" className="gx-live">يعمل الآن: {live.done_cases} من {live.total_cases}، ناجح {live.passed_cases}، {usd(live.cost_micros)}</p>}
        <div className="stg-line-acts">
          {last && <button type="button" className="stg-act" onClick={() => ev.showResults(last)} aria-label="النتائج، آخر تقييم كامل">النتائج</button>}
          {canWrite && !goldRun && <button type="button" className="stg-act" disabled={!!busy || errors.length > 0} onClick={() => ev.run()}>{busy === 'full' ? 'يعمل…' : 'شغّل التقييم'}</button>}
          {!rest.length && again}
        </div>
        {rest.length > 0 && <>
          <h3>ما سواه</h3>
          <ul className="gx-runs">{older.map((r) => <RunRow key={r.id} r={r} onResults={ev.showResults} />)}</ul>
          <div className="stg-line-acts">
            {rest.length > 2 && <button type="button" className="stg-act" aria-expanded={more} onClick={() => setMore((v) => !v)}>{more ? 'أخفِ الأقدم' : `اعرض الأقدم (${rest.length - 2})`}</button>}
            {again}
          </div>
        </>}
        <details className="gx-fold"><summary>كيف يُحسب؟</summary>
          <p>أصلح سبب الرسوب، ثم اعتمد الأسئلة، ثم شغّل تقييمًا كاملًا واحدًا. إعادة الراسبة وحدها تختبر الإصلاح ولا تفتح المساعد.</p>
          {s.model && <p title={s.model}>يُختبر النموذج <bdi dir="ltr">{modelName(s.model)}</bdi>.</p>}
          {s.brief_chars != null && <p>{s.brief_chars > 0 ? 'مرجع البرنامج من الكتاب مرفق للأسئلة من خارج الأبواب.' : 'مرجع البرنامج غير متاح، فأقسامه غير موجودة في أبواب الكتاب.'}</p>}
        </details>
      </section>
      {ev.c?.proposed > 0 && ev.c.can_edit && ev.set && (
        <section className="stg-sec" aria-labelledby="gd-prop-h">
          <h2 id="gd-prop-h">أسئلة مقترحة</h2>
          <p>{questionsAr(ev.c.proposed)} لتوسيع المجموعة: كل أبواب الكتاب ومستوياته، وأسئلة صعبة ومحاولات تلاعب</p>
          {canWrite ? <button type="button" className="stg-act" onClick={ev.importProposed}>أضفها إلى المسودة</button> : <p className="stg-m">فعّل الكتابة لإضافتها.</p>}
        </section>
      )}
    </>
  );
}
