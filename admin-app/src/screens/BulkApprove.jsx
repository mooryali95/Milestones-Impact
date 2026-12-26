// ════════════════════════════════════════════════════════════════
// الاعتماد الجماعي: معاينة، ثم تنفيذ، ثم نتيجة لكل شخص
// ════════════════════════════════════════════════════════════════
// الإدارة بالاستثناء (تصور 2026-11-15). وضعان، والحكم في الاثنين على الخادم (approval.js) في المعاينة والتنفيذ معًا:
// · «كما حُسب» (المرحلة 1): المتسق يُعتمد بمستواه المحسوب، ومن عليه إشارة يُستبقى بسببه للمراجعة من ملفه.
// · «بمستوى محدد» (المرحلة 2، للمدير العام): مستوى يُفرض لبُعد أو أكثر، بتعليل إلزامي يُحفظ في ملف كل من خالفه.
// العنوان يقول ما سيحدث (التصميم المعتمد 2026-12-26)، والتذييل ثابت فيبقى زر التنفيذ ظاهرًا مهما طالت القائمة.
// · بعد «كما حُسب» عيّنة عشوائية للتحقق (المرحلة 3): ضبط جودة القاعدة نفسها، تُحفظ في السجل الجامع.
import React, { useEffect, useRef, useState } from 'react';
import { L, LVL, isSuperAdminUser } from '../leaders.js';
import { session } from '../api.js';
import { ActionError, LoadError, Spinner } from '../ui.jsx';
import { Dlg } from '../Daily.jsx';
import { Names } from '../BulkPeople.jsx';
import { countAr, DIM_AR, DIMENSION_SHORT_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { OVERRIDE_REASON_MIN } from '../../../supabase/functions/leaders-api/logic.js';
import { etaAr } from '../../../supabase/functions/leaders-api/mail-center.js';

// أثر البريد قبل التأكيد دائمًا: كم يخرج الآن، وكم ينتظر في صندوق «لم يُرسل» فيخرج الليلة أو بعدها، ومتى يُتوقع أن يخرج آخره (mailForecast في الخادم)
const mailsAr = (n) => countAr(n, 'بريد واحد', 'بريدان', 'رسائل بريد', 'بريدًا');
export function mailLine(mail, read = true) {
  const app = 'ويرى كل واحد اعتماده في رحلته فورًا، وصله البريد أم لم يصل.';
  if (!mail) return `يصل كل واحد بريد الاعتماد بخطوته التالية. ${app}`;
  if (!read) return `تعذّرت قراءة حصة البريد الآن: ما لا يتسع له اليوم ينتظر في صندوق «لم يُرسل» ويخرج آليًّا. ${app}`;
  const total = mail.now + mail.queued;
  if (!mail.queued) return `سيصل ${mailsAr(total)} الآن، بريد الاعتماد بخطوته التالية. ${app}`;
  const ahead = mail.ahead ? ` بعد ${mail.ahead} إشعارًا ينتظر قبله` : '';
  // الليلة: تفريغ المساء من 22:17 بما بقي من حصة اليوم، والباقي بعد تصفيرها 03:00 (mailForecast)
  const when = mail.tonight == null ? '' : mail.later ? ` (${mail.tonight} الليلة من 22:17، و${mail.later} بعدها)` : ' الليلة من 22:17';
  return `سيصل ${mailsAr(total)}: ${mail.now} الآن، والباقي ${mail.queued} ينتظر في صندوق «لم يُرسل» لامتلاء حصة الإشعارات، ويخرج آليًّا${ahead}${when}، آخره ${etaAr(mail.clear_at)}. ${app}`;
}

// سطر البريد في النافذة: جملة قصيرة، والتفصيل حين ينتظر بعضه أو تعذّرت قراءة الحصة
const mailSay = (mail, read) => (mail && (mail.queued || read === false) ? mailLine(mail, read) : 'يصل بريد لكل من يُعتمد، وتُفتح له خطوته التالية.');

const one = (n) => (n === 1 ? 'واحد' : n);
/** العنوان قبل التنفيذ: من يُعتمد ومن يبقى */
export const willAr = (ready, held) => (ready ? `سيُعتمد ${one(ready)}${held ? `، ويبقى ${one(held)} لمراجعتك` : ''}` : held ? `لا أحد جاهز للاعتماد، ويبقى ${one(held)} لمراجعتك` : 'لا أحد ينتظر الاعتماد');
/** والعنوان بعده: من اعتُمد، ومن تعذّر، ومن بقي */
export const resultAr = (ok, bad, held) => [ok ? `اعتُمد ${one(ok)}` : 'لم يُعتمد أحد', bad && `وتعذّر ${one(bad)}`, held && `وبقي ${one(held)} لمراجعتك`].filter(Boolean).join('، ');

const DIMS = ['milestone', 'impact', 'leadership'];
const levelsLine = (lv) => DIMS.filter((d) => LVL[lv?.[d]]).map((d) => `${LVL[lv[d]]} في ${DIMENSION_SHORT_AR[d]}`).join('، ');
const changesLine = (ch) => ch.map((c) => `${DIMENSION_SHORT_AR[c.dim]} من ${LVL[c.from] || 'غير محسوب'} إلى ${LVL[c.to]}`).join('، ');

/** @param {{ ids: string[], onClose: (changed?: boolean) => void, onPerson: (id: string) => void }} props */
export default function BulkApprove({ ids, onClose, onPerson }) {
  const isSuper = isSuperAdminUser(session.load()?.user);
  const [mode, setMode] = useState('computed');
  const [levels, setLevels] = useState({});
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // لم يصل التنفيذ: المعاينة والتحديد باقيان، والزر نفسه يعيد المحاولة
  const [fail, setFail] = useState('');
  const [tries, setTries] = useState(0);

  const chosen = Object.fromEntries(Object.entries(levels).filter(([, l]) => l));
  const body = mode === 'set' ? { participant_ids: ids, mode: 'set', levels: chosen, reason } : { participant_ids: ids };
  // المعاينة تُعاد كلما تغيّر الوضع أو المستوى المفروض (لا التعليل: لا يغيّر من يُعتمد)
  const key = JSON.stringify([mode, chosen]);
  useEffect(() => {
    setPreview(null); setFail('');
    const [m, lv] = JSON.parse(key);
    if (m === 'set' && !Object.keys(lv).length) return undefined;
    // معاينة وضع تُرك لا تحل محل معاينة الوضع الحالي
    let live = true;
    const put = (r) => { if (live) setPreview(r); };
    L('admin.approve-bulk', { participant_ids: ids, dry_run: true, ...(m === 'set' ? { mode: 'set', levels: lv } : {}) }).then(put, () => put({ success: false }));
    return () => { live = false; };
  }, [ids, key, tries]);

  const reasonShort = preview?.needs_reason && reason.trim().length < OVERRIDE_REASON_MIN;
  const left = done ? done.results.filter((x) => !x.ok) : [];
  // المحاولة التالية لمن لم يُعتمد وحده، ونتيجتها تُضم إلى ما قبلها
  const [unsure, setUnsure] = useState(false);
  const tried = useRef(false);
  const run = async () => {
    tried.current = true;
    setBusy(true);
    const r = await L('admin.approve-bulk', left.length ? { ...body, participant_ids: left.map((x) => x.id) } : body).catch(() => null);
    setBusy(false);
    // بلا رد لا يُعرف أوقع الاعتماد أم لا: لا يُقال «لم يُعتمد أحد»، والقائمة تُقرأ من جديد عند الإغلاق
    if (!r) { setUnsure(true); setFail('انقطع الاتصال قبل وصول الرد. أغلق النافذة لترى من اعتُمد، أو حاول مرة أخرى.'); return; }
    setUnsure(false);
    if (!r.success) { setFail(r.message || 'تعذّر الاتصال بالخادم'); return; }
    setFail('');
    setDone(done ? { ...r, results: [...done.results.filter((x) => x.ok), ...r.results], held: [...done.held, ...(r.held || [])], sample: [...(done.sample || []), ...(r.sample || [])] } : { ...r, held: r.held || [] });
  };
  const open = (id) => { onClose(tried.current); onPerson(id); };
  const held = done?.held || preview?.held || [];
  const set = mode === 'set';
  const picking = set && !done && !Object.keys(chosen).length;   // «بمستوى محدد» قبل اختيار أي مستوى: لا معاينة بعد
  const ready = !done && preview?.success ? preview.ready : [];
  const nobody = !done && !picking && !!preview?.success && !ready.length;   // لا فعل هنا إلا الإغلاق
  const off = ready.filter((r) => r.changes?.length).length;
  const title = done ? <span className="ba-sum" role="status">{resultAr(done.results.length - left.length, left.length, held.length)}</span>
    : picking ? 'اعتماد بمستوى محدد' : preview?.success ? willAr(ready.length, held.length) : 'اعتماد جماعي';
  const close = () => onClose(tried.current);

  return (
    // الاسم المسموع ثابت، والعنوان الظاهر يتغير مع المعاينة ثم النتيجة
    <Dlg title={title} sub={ready.length > 0 && !picking ? <span data-mail-forecast>{mailSay(preview.mail, preview.mail_read)}</span> : null} busy={busy} onClose={close}
      className="bulk-dlg" aria-label="اعتماد جماعي" aria-labelledby={undefined}
      foot={<>
        <ActionError lead={unsure ? 'تعذّر التأكد من الاعتماد' : left.length ? 'لم يُعتمد من بقي' : 'لم يُعتمد أحد'} message={fail} />
        {picking && <button type="button" className="dy-gold" disabled title="اختر مستوى واحدًا على الأقل">اعتمد</button>}
        {ready.length > 0 && !picking && (
          <button type="button" className="dy-gold" onClick={run} disabled={busy || reasonShort} title={reasonShort ? 'اكتب التعليل أولًا' : undefined}>
            {busy ? 'يُعتمد…' : fail ? 'حاول مرة أخرى' : `اعتمد ${ready.length}`}
          </button>
        )}
        {left.length > 0 && <button type="button" className="dy-gold" onClick={run} disabled={busy}>{busy ? 'يُعتمد…' : 'حاول مرة أخرى'}</button>}
        <button type="button" className={(done && !left.length) || nobody ? 'dy-gold' : 'dy-txt'} onClick={close} disabled={busy}>{done || unsure || nobody ? 'إغلاق' : 'إلغاء'}</button>
        {isSuper && !done && <button type="button" className="dy-txt is-do dy-end" onClick={() => setMode(set ? 'computed' : 'set')} disabled={busy}>{set ? 'كما حُسب' : 'بمستوى محدد'}</button>}
      </>}>
      {set && !done && (
        <>
          <div className="ba-levels">
            {DIMS.map((d) => (
              <label key={d} className="dy-field">{DIMENSION_SHORT_AR[d]}
                <select aria-label={`مستوى ${DIM_AR[d]}`} value={levels[d] || ''} onChange={(e) => setLevels({ ...levels, [d]: e.target.value })}>
                  <option value="">كما حُسب</option>
                  {Object.entries(LVL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </label>
            ))}
          </div>
          <p className="dy-s dy-note">{picking ? 'اختر مستوى واحدًا على الأقل، والمتروك يبقى كما حُسب.' : 'القرار لك هنا، فلا يُستبقى من عليه ملاحظة.'}</p>
          {preview?.needs_reason && (
            <label className="dy-field">التعليل، يُحفظ في ملف كل من تغيّر مستواه ({OVERRIDE_REASON_MIN} أحرف على الأقل)
              <textarea rows={2} aria-label="التعليل" aria-required="true" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: قرار لجنة البرنامج بمستوى بداية موحّد لهذه الدفعة" />
            </label>
          )}
        </>
      )}

      {!done && !picking && (!preview ? <Spinner /> : !preview.success && <LoadError message={preview.message} onRetry={() => setTries((n) => n + 1)} />)}
      {off > 0 && <p className="dy-note dy-warn">{off === ready.length ? 'كلهم بمستوى غير المحسوب' : `${one(off)} منهم بمستوى غير المحسوب`}</p>}
      {ready.length > 0 && !picking && <Names rows={ready} line={(r) => (r.changes?.length ? changesLine(r.changes) : levelsLine(r.levels))} />}
      {left.length > 0 && <><h3>تعذّر الاعتماد</h3><Names className="ba-left" rows={left} line={(x) => x.error} warn onOpen={open} /></>}
      {preview?.success && !picking && held.length > 0 && <><h3>{done ? 'بقي لمراجعتك' : 'يبقى لمراجعتك'}</h3><Names className="ba-held" rows={held} line={(h) => h.holds.map((x) => x.text).join('، ')} warn onOpen={open} /></>}
      {done?.sample?.length > 0 && (
        <div className="ba-sample">
          <h3>عيّنة للتحقق ({done.sample.length})</h3>
          <p className="dy-s">اختيرت عشوائيًا مما اعتُمد الآن. خطأ في أحد ملفاتها يعني أن قاعدة الاعتماد نفسها تحتاج ضبطًا.</p>
          <Names rows={done.sample} onOpen={open} />
        </div>
      )}
      {/* يُقال حيث يُقصد توحيد المستوى: في وضعه، ولمن لا يملكه دائمًا */}
      {!done && (set || !isSuper) && <p className="dy-s dy-note ba-hint">ليدرس الجميع محتوى مستوى واحد، اضبط «مستويات المشاركين: متجانس» من «تحرير الدفعة».</p>}
    </Dlg>
  );
}
