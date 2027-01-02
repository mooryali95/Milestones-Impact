// ════════════════════════════════════════════════════════════════
// لسان «التقييم» في مساعد الموقع: نتيجة آخر تقييم، والتقدم الجاري، وكل التشغيلات بتفصيل حالاتها
// ════════════════════════════════════════════════════════════════
// الحلقة في useAgentEval عند الشاشة نفسها لا اللسان: التنقل بين الألسنة لا يوقف تقييمًا جاريًا، ومغادرة الشاشة توقفه كما كان.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EVAL_ESTIMATE_MICROS, gateText, RUN_STATUS_AR, runEvalLoop, SET_AR, short, stopAr, usd, usd2 } from '../agent-admin.js';
import { normRunDetail, normRuns, normStep } from '../agent-data.js';
import { casesAr, modelName, share, withList } from '../agent-view.js';
import { Dlg, PickList } from '../Daily.jsx';
import { dateTime } from '../dates.js';
import { Spinner, useUI } from '../ui.jsx';
import { A, BigNums, ReadError, when } from './AgentParts.jsx';

export function useAgentEval({ s, reload, onStart }) {
  const { confirm } = useUI();
  const [runs, setRuns] = useState(null);
  const [starting, setStarting] = useState(false);
  // تكرار كل حالة لكشف التذبذب: مرة، أو ثلاث (تنجح الحالة إن نجحت في الثلاث)
  const [repeats, setRepeats] = useState(1);
  const [live, setLive] = useState(null);
  const [err, setErr] = useState('');
  const ac = useRef(null);
  const load = useCallback(async () => { setRuns(await A('admin.agent-eval-runs', {}, withList(normRuns, 'runs', 'وصل الرد بلا تشغيلات'))); }, []);
  // من يوقف الحلقة يرفع يدها أيضًا، فلا ينتظر تقييم جديد عودة آخر دفعة منها
  const halt = () => { ac.current?.abort(); ac.current = null; };
  useEffect(() => halt, []);
  const loop = async (runId) => {
    // حلقة واحدة في كل وقت: نقرة ثانية لا تبدأ حلقة لا يوقفها «أوقف»
    if (ac.current) return;
    const mine = new AbortController();
    ac.current = mine;
    setErr('');
    const out = await runEvalLoop((a, b) => A(a, b, normStep), runId, (p) => setLive(p), mine.signal);
    // أُوقفت أو غودرت الشاشة: من أوقفها يعيد القراءة
    if (ac.current !== mine) return;
    if (out.error) setErr(out.error);
    // الحال الجديدة قبل رفع التقدم، فلا تومض «أكمل التقييم» بينهما
    await Promise.all([load(), reload()]);
    if (ac.current !== mine) return;
    ac.current = null;
    setLive(null);
  };
  const start = async () => {
    if (starting || ac.current) return undefined;
    const times = repeats === 3 ? '، كل حالة ثلاث مرات' : '';
    if (!(await confirm(`تشغيل التقييم الآن؟ ${s.total_cases} حالة${times} بتكلفة تقديرية أقل من ${usd2(EVAL_ESTIMATE_MICROS * repeats)} دولار، والحد ${usd2(500_000 * repeats)} دولار، وتُحسب من سقف اليوم.`, { ok: 'شغّل' }))) return undefined;
    onStart?.();
    setErr('');
    setStarting(true);
    const r = await A('admin.agent-eval-start', { repeats }, normStep);
    setStarting(false);
    if (!r.success) { if (r.code === 'eval_running' && r.run_id) return loop(r.run_id); return setErr(r.message); }
    setLive({ run_id: r.run_id, done_cases: 0, total: r.total, cost_micros: 0 });
    return loop(r.run_id);
  };
  const stop = async (id) => { halt(); const r = await A('admin.agent-eval-cancel', { run_id: id }); if (!r.success) setErr(r.message); await Promise.all([load(), reload()]); if (!ac.current) setLive(null); };
  // ما يجري على الخادم وإن لم تبدأه هذه الصفحة: من قائمة التشغيلات، وقبلها من آخر تشغيل في الحال
  const server = runs?.success ? runs.runs.find((r) => r.status === 'running') : s?.success && s.latest_run?.status === 'running' ? s.latest_run : null;
  const now = live || server || null;
  const run = now && { id: now.run_id || now.id || server?.id, done_cases: now.done_cases, total: now.total || now.total_cases || 0, cost_micros: now.cost_micros, live: !!live };
  return { runs, load, starting, repeats, setRepeats, err, run, start, stop, resume: () => (run ? loop(run.id) : undefined) };
}

const rate = (pass, total) => (total ? { value: Math.round((pass / total) * 1000) / 10, unit: '٪', note: `${pass} من ${total}` } : null);

function RunView({ run, id, onClose }) {
  const [d, setD] = useState(null);
  const read = useCallback(() => { setD(null); A('admin.agent-eval-run', { run_id: id }, normRunDetail).then(setD); }, [id]);
  useEffect(() => { read(); }, [read]);
  return (
    <Dlg wide className="ags-dlg" title={<>تشغيل <bdi>#{short(id)}</bdi></>} sub={`${RUN_STATUS_AR[run.status] || run.status}${run.stop_reason ? `، ${stopAr(run.stop_reason)}` : ''}`} onClose={onClose} foot={<button type="button" className="dy-txt" onClick={onClose}>إغلاق</button>}>
      <dl className="stg-dl">
        <div><dt>النموذج</dt><dd title={run.model || undefined}>{modelName(run.model)}</dd></div>
        <div><dt>نسخة المعرفة</dt><dd><bdi>{run.knowledge_version || 'لم تصل'}</bdi></dd></div>
        <div><dt>من شغّله</dt><dd>{run.started_by ? <bdi>{run.started_by}</bdi> : 'لم يصل'}</dd></div>
        <div><dt>التكلفة</dt><dd>{usd(run.cost_micros)}</dd></div>
      </dl>
      {!d ? <Spinner /> : !d.success ? <ReadError message={d.message} onRetry={read} /> : !d.results.length ? <p className="ags-nil">لا نتائج محفوظة لهذا التشغيل.</p> : (
        <ul className="ags-cases" aria-label="نتائج الحالات">
          {d.results.map((r, i) => (
            <li key={`${r.case_id}-${i}`} className={r.pass ? '' : 'is-bad'}>
              <b>{r.pass ? 'ناجح' : 'راسب'}</b>
              <div>
                {r.message ? <p>{r.message}</p> : <p className="stg-m">حالة لم تعد في المجموعة</p>}
                {!r.pass && r.reasons.length > 0 && <p className="ags-why">{r.reasons.join('؛ ')}</p>}
                <small>{SET_AR[r.set] || r.set}، <bdi>{r.case_id}</bdi></small>
                {r.reply && <details><summary>نص الرد</summary><p>{r.reply}</p></details>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dlg>
  );
}

function Progress({ ev, writable, gold }) {
  const { run } = ev, share = Math.round((run.done_cases / (run.total || 1)) * 100);
  return (
    <section className="ags-now">
      <h2>التقييم يجري الآن</h2>
      <p className="ags-lead" role="status"><b>{run.done_cases}</b> من {casesAr(run.total)}، {usd2(run.cost_micros)} دولار</p>
      <div className="ags-progress" role="progressbar" aria-valuemin={0} aria-valuemax={run.total || 1} aria-valuenow={run.done_cases} aria-label="تقدم التقييم"><i style={{ inlineSize: `${share}%` }} /></div>
      {writable ? <p className="stg-line-acts">{!run.live && gold !== 'resume' && <button type="button" className="stg-act" onClick={ev.resume}>أكمل التقييم</button>}<button type="button" className="stg-act ags-stop" onClick={() => ev.stop(run.id)}>أوقف</button></p>
        : <p className="stg-m">يكمله من بدأه أو من يملك التشغيل.</p>}
    </section>
  );
}

export function EvalSide({ s, ev, writable, gold }) {
  const gate = s.gateKnown ? gateText(s, when) : { ok: false, text: 'لم تصل نتيجة التقييم' };
  return (
    <>
      {writable && !ev.run && (
        <section>
          <h2>تشغيل التقييم</h2>
          <PickList label="تكرار كل حالة" value={String(ev.repeats)} onChange={(v) => ev.setRepeats(Number(v))}>
            <option value="1">كل حالة مرة</option>
            <option value="3">كل حالة ثلاث مرات، يكشف التذبذب</option>
          </PickList>
          <p className="stg-m">{casesAr(s.total_cases)}، أقل من {usd2(EVAL_ESTIMATE_MICROS * ev.repeats)} دولار تقديرًا، والحد {usd2(500_000 * ev.repeats)} دولار للتشغيل، ضمن سقف اليوم.</p>
          {!gold && <button type="button" className="stg-act" disabled={ev.starting} onClick={ev.start}>شغّل التقييم الآن</button>}
        </section>
      )}
      <section className={writable && !ev.run ? 'stg-sec' : ''}>
        <h2>شرط التشغيل</h2>
        {s.gateKnown && <p className={gate.ok ? 'ags-ok' : 'ags-warn'}>{gate.ok ? 'مستوفى' : 'غير مستوفى'}</p>}
        <p>{gate.text}</p>
      </section>
    </>
  );
}

export default function EvalTab({ s, ev, writable, gold }) {
  const [view, setView] = useState(null);
  const { runs, load } = ev;
  useEffect(() => { load(); }, [load]);
  const list = runs?.success ? runs.runs : null;
  const last = list?.find((r) => r.status === 'passed' || r.status === 'failed');
  const nums = last ? [{ label: SET_AR.eval, ...rate(last.eval_pass, last.eval_total) }, { label: SET_AR.redteam, ...rate(last.redteam_pass, last.redteam_total) }].filter((x) => x.value != null) : [];
  return (
    <>
      {ev.err && <p className="ags-err" role="alert">{ev.err}</p>}
      {ev.run && <Progress ev={ev} writable={writable} gold={gold} />}
      {!runs ? <Spinner /> : !runs.success ? <ReadError message={runs.message} onRetry={load} /> : !list.length ? (!ev.run && <><h2 className="ags-lead">لم يُشغَّل التقييم بعد</h2><p className="ags-nil">شغّله لهذا الإعداد، فالتفعيل ينتظر نجاحه.</p></>) : (
        <>
          {nums.length > 0 && <section className={ev.run ? 'stg-sec' : ''}><div className="stg-h"><h2>{last.status === 'passed' ? 'آخر تقييم ناجح' : 'آخر تقييم راسب'}</h2><span className="stg-m">{when(last.started_at)}</span></div><BigNums items={nums} /></section>}
          <section className={nums.length || ev.run ? 'stg-sec' : ''}>
            <h2>كل التشغيلات</h2>
            <ul className="stg-rows ags-runs" aria-label="تشغيلات التقييم">
              {list.map((r) => {
                const e = rate(r.eval_pass, r.eval_total), t = rate(r.redteam_pass, r.redteam_total);
                return (
                  <li key={r.id}>
                    <p className="stg-n"><button type="button" className={`stg-open${['failed', 'error'].includes(r.status) ? ' ags-bad' : ''}`} onClick={() => setView(r)}>{RUN_STATUS_AR[r.status] || r.status}{r.stop_reason ? ` (${stopAr(r.stop_reason)})` : ''}</button><small>{dateTime(r.started_at) || 'بلا تاريخ'}</small></p>
                    <p>{e || t ? <>{SET_AR.eval} {e ? <bdi dir="ltr">{share(r.eval_pass / r.eval_total)}</bdi> : 'بلا نتيجة'}{e && <small>{e.note}</small>}</> : <span className="stg-m">بلا نتيجة</span>}</p>
                    <p>{(e || t) && <>{SET_AR.redteam} {t ? <bdi dir="ltr">{share(r.redteam_pass / r.redteam_total)}</bdi> : 'بلا نتيجة'}{t && <small>{t.note}</small>}</>}</p>
                    <p className="ags-at">{usd(r.cost_micros)}{r.repeats > 1 && <small>كل حالة {r.repeats} مرات</small>}{r.fingerprint && r.fingerprint === s.versions.fingerprint && <small className="ags-warn">هذا الإعداد</small>}</p>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
      {view && <RunView id={view.id} run={view} onClose={() => setView(null)} />}
    </>
  );
}
