// ════════════════════════════════════════════════════════════════
// «ابنِ الرحلة آليًا» في تبويب «الرحلة» (مولد الرحلة، المرحلتان 1 و2)
// ════════════════════════════════════════════════════════════════
// أربعة أسئلة (البدء، المدة، النوع، عدد المشاركين) و«متقدم» بقيم مشتقة من المدة، وبجانبها خط زمني يتحدث مع كل نقرة وسطر
// ملخص. الحساب من generateJourney نفسها التي يحفظ بها الخادم (journey-gen.js)، فلا تختلف المعاينة عن المحفوظ. لا يُكتب شيء
// قبل «أنشئ الرحلة»، والحفظ بكاتب الخطة القائم (admin.cohort-plan op=generate) بفحص updated_at والتراجع. بعده كل شيء يُعدَّل
// من أدوات التبويب كما هي.
import React, { useEffect, useMemo, useState } from 'react';
import { L } from '../leaders.js';
import { Spinner, useEscape } from '../ui.jsx';
import { dateOnly } from '../dates.js';
import { impactAr } from '../cohort-journey.js';
import {
  generateJourney, GROUP_CAPACITY_DEFAULT, JOURNEY_PRESETS, JOURNEY_TYPE_AR, journeyRules, PARTICIPANTS_DEFAULT,
} from '../../../supabase/functions/leaders-api/journey-gen.js';
import { addDays } from '../../../supabase/functions/leaders-api/milestones.js';

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const KIND_AR = { prep: 'تهيئة', training: 'تدريب', workshop: 'ورشة', coaching: 'كوتش', milestone: 'وثيقة', submit: 'تسليم', close: 'إغلاق', impact: 'أثر' };
const LEVEL_AR = { beginner: 'مبتدئ', intermediate: 'متوسط', advanced: 'متقدم' };

const todayIso = () => new Date().toISOString().slice(0, 10);
/** الأحد القادم: الافتراضي لتاريخ البدء */
export const nextSunday = (from = todayIso()) => {
  const wd = new Date(`${from}T00:00:00Z`).getUTCDay();
  return addDays(from, wd === 0 ? 7 : 7 - wd);
};

export default function JourneyWizard({ def, cohort, onClose, onSaved }) {
  useEscape(onClose);
  const today = todayIso();
  const started = !!(cohort?.starts_on && String(cohort.starts_on).slice(0, 10) <= today);
  const tpl = cohort?.identity?.template?.inputs || null;
  const [start, setStart] = useState(() => (started ? String(cohort.starts_on).slice(0, 10) : tpl?.start || (cohort?.starts_on && String(cohort.starts_on).slice(0, 10) > today ? String(cohort.starts_on).slice(0, 10) : nextSunday(today))));
  const [days, setDays] = useState(() => tpl?.days || 90);
  const [endMode, setEndMode] = useState(false);
  const [end, setEnd] = useState('');
  const [type, setType] = useState(() => tpl?.type || 'org');
  const [participants, setParticipants] = useState(PARTICIPANTS_DEFAULT);
  const [adv, setAdv] = useState(() => tpl?.advanced || {});
  const [showAdv, setShowAdv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [impact, setImpact] = useState(null);

  const inputs = useMemo(() => ({ start, type, participants: Number(participants) || PARTICIPANTS_DEFAULT, advanced: adv, ...(endMode && end ? { end } : { days: Number(days) || 90 }) }),
    [start, type, participants, adv, endMode, end, days]);
  const stages = useMemo(() => [...(def?.stages || [])].filter((s) => s.active !== false).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), [def]);
  const g = useMemo(() => generateJourney(inputs, { stages, requirements: def?.requirements || [], cohort, today }), [inputs, stages, def, cohort, today]);
  const base = useMemo(() => journeyRules(g.ok ? g.days : Number(days) || 90), [g, days]);
  // الخيارات التي لا تخص النوع الجديد تسقط، فلا يُرسل ما لا يراه المدير
  const pickType = (k) => {
    setType(k);
    setAdv((a) => { const n = { ...a }; if (k !== 'org') delete n.capacity; if (k === 'self') delete n.trainingDays; return n; });
  };
  const badDays = (adv.holidays || []).filter((d) => !/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T00:00:00Z`)));
  const setA = (k, v) => setAdv((a) => { const n = { ...a }; if (v === undefined || v === '' || v === null) delete n[k]; else n[k] = v; return n; });

  // أثر التوليد على الأعضاء من الخادم (planImpact على رحلة كل عضو)، بعد سكون المدخلات
  useEffect(() => {
    if (!g.ok) { setImpact(null); return undefined; }
    let live = true;
    setImpact({ loading: true });
    const t = setTimeout(() => {
      L('admin.cohort-plan', { cohort_id: cohort.id, op: 'generate', inputs }).then((r) => { if (live) setImpact(r); });
    }, 600);
    return () => { live = false; clearTimeout(t); };
  }, [g.ok, inputs, cohort.id]);

  const create = async () => {
    setBusy(true); setErr('');
    const r = await L('admin.cohort-plan', { cohort_id: cohort.id, op: 'generate', save: true, inputs, ...(cohort.updated_at ? { base_updated_at: cohort.updated_at } : {}) });
    setBusy(false);
    if (!r.success) { setErr(r.message || 'تعذّر إنشاء الرحلة'); return; }
    onSaved(r);
  };
  const lines = impact?.success && impact.impact ? impactAr(impact.impact).filter((x) => x.kind !== 'change') : [];
  const wd = adv.weekdays || [];

  return (
    <div className="mid-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="la-form mi-form cj-gen" role="dialog" aria-modal="true" aria-labelledby="cj-gen-h" data-testid="cj-gen">
        <h3 id="cj-gen-h">ابنِ الرحلة آليًا</h3>
        <p className="la-muted">مقترح يُبنى من المدة والنوع، وكل ما فيه يُعدَّل بعد الإنشاء من هذا التبويب. لا يُحفظ شيء قبل «أنشئ الرحلة».</p>
        <div className="cj-gen-grid">
          <div className="cj-gen-q">
            <label>تاريخ البدء
              <input type="date" value={start} disabled={started} onChange={(e) => setStart(e.target.value)} data-testid="gen-start" />
              {started && <small>الدفعة بدأت، فيُعاد توزيع ما لم يبدأ وحده.</small>}
            </label>
            <fieldset><legend>المدة</legend>
              <div className="la-row">
                {JOURNEY_PRESETS.map((p) => (
                  <button key={p.days} type="button" className={`btn-sm ${!endMode && Number(days) === p.days ? 'primary' : 'ghost'}`} aria-pressed={!endMode && Number(days) === p.days}
                    onClick={() => { setEndMode(false); setDays(p.days); }}>{p.label}</button>
                ))}
                <button type="button" className={`btn-sm ${endMode ? 'primary' : 'ghost'}`} aria-pressed={endMode} onClick={() => setEndMode(true)}>تاريخ نهاية</button>
              </div>
              {endMode ? <input type="date" aria-label="تاريخ النهاية" value={end} min={start} onChange={(e) => setEnd(e.target.value)} data-testid="gen-end" />
                : <label className="cj-gen-inline">أو عدد الأيام <input type="number" min="7" max="365" value={days} onChange={(e) => setDays(e.target.value)} data-testid="gen-days" /></label>}
            </fieldset>
            <fieldset><legend>النوع</legend>
              <div className="la-row">
                {Object.entries(JOURNEY_TYPE_AR).map(([k, v]) => (
                  <button key={k} type="button" className={`btn-sm ${type === k ? 'primary' : 'ghost'}`} aria-pressed={type === k} onClick={() => pickType(k)} data-testid={`gen-type-${k}`}>{v}</button>
                ))}
              </div>
            </fieldset>
            <label>عدد المشاركين
              <input type="number" min="1" value={participants} onChange={(e) => setParticipants(e.target.value)} data-testid="gen-participants" />
              <small>للحساب وحده، ولا يُحفظ.</small>
            </label>
            <button type="button" className="la-link" aria-expanded={showAdv} onClick={() => setShowAdv((x) => !x)}>متقدم</button>
            {showAdv && (
              <div className="cj-gen-adv" data-testid="gen-adv">
                {type !== 'self' && <label>أيام التدريب <input type="number" min="1" max="12" placeholder={String(base.training)} value={adv.trainingDays ?? ''} onChange={(e) => setA('trainingDays', e.target.value ? Number(e.target.value) : undefined)} /></label>}
                <fieldset><legend>أيام الأسبوع</legend>
                  <div className="la-row">{WEEKDAYS_AR.map((n, i) => (
                    <label key={n} className="cj-gen-chk"><input type="checkbox" checked={wd.includes(i)} onChange={(e) => setA('weekdays', e.target.checked ? [...wd, i].sort() : wd.filter((x) => x !== i))} />{n}</label>
                  ))}</div>
                </fieldset>
                <label>الوقت <input type="time" value={adv.time || ''} onChange={(e) => setA('time', e.target.value || undefined)} /></label>
                <label>النمط
                  <select value={adv.mode || ''} onChange={(e) => setA('mode', e.target.value || undefined)}>
                    <option value="">حسب النوع</option><option value="in_person">حضوري</option><option value="online">أونلاين</option>
                  </select>
                </label>
                <label>العطل (بصيغة 2027-01-31، تفصلها فاصلة)
                  <input type="text" dir="ltr" aria-invalid={badDays.length > 0} aria-describedby={badDays.length ? 'gen-bad-days' : undefined} value={(adv.holidays || []).join(', ')} onChange={(e) => setA('holidays', e.target.value.split(/[,،\s]+/).filter(Boolean))} />
                  {badDays.length > 0 && <small id="gen-bad-days" className="la-err" role="alert">تاريخ غير صالح: {badDays.join('، ')}</small>}
                </label>
                {type === 'org' && <label>سعة المجموعة <input type="number" min="2" placeholder={String(GROUP_CAPACITY_DEFAULT)} value={adv.capacity ?? ''} onChange={(e) => setA('capacity', e.target.value ? Number(e.target.value) : undefined)} /></label>}
                <fieldset><legend>الوثيقة</legend>
                <label className="cj-gen-chk"><input type="checkbox" checked={adv.document?.on ?? !g.intensive} onChange={(e) => setA('document', { ...(adv.document || {}), on: e.target.checked })} />تفعيل مرحلة الوثيقة</label>
                <label>نوع الوثيقة
                  <select value={adv.document?.mode || ''} onChange={(e) => setA('document', { ...(adv.document || {}), mode: e.target.value || undefined })}>
                    <option value="">حسب النوع</option><option value="individual">فردية</option><option value="group">جماعية</option>
                  </select>
                </label>
                </fieldset>
                <label>المستوى
                  <select value={adv.level || ''} onChange={(e) => setA('level', e.target.value || undefined)}>
                    <option value="">مختلط</option>{Object.entries(LEVEL_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label>عتبة المتابعة بالأيام <input type="number" min="1" max="60" placeholder={String(base.silence)} value={adv.silenceDays ?? ''} onChange={(e) => setA('silenceDays', e.target.value ? Number(e.target.value) : undefined)} /></label>
                <label>الكوتش لكل مجموعة <input type="number" min="0" max="24" placeholder={String(base.coaching)} value={adv.coachingMin ?? ''} onChange={(e) => setA('coachingMin', e.target.value === '' ? undefined : Number(e.target.value))} /></label>
              </div>
            )}
          </div>
          <div className="cj-gen-preview" aria-live="polite">
            {!g.ok ? <p className="la-err" role="alert" data-testid="gen-error">{g.error.msg}</p> : (
              <>
                <p className="cj-gen-summary" data-testid="gen-summary"><b>{g.summary}</b></p>
                <p className="la-muted">من {dateOnly(g.start)} إلى {dateOnly(g.end)}</p>
                <p className="la-muted" role="note" data-testid="gen-preview-note">التواريخ التفصيلية معاينة، ويُحفظ الآن مدد المراحل وإعدادات الدفعة.</p>
                {g.warnings.map((w) => <p key={`${w.code}${w.stage || ''}`} className="cj-alert" role="note"><span aria-hidden="true">!</span>{w.msg}</p>)}
                <ol className="cj-gen-tl" data-testid="gen-timeline">
                  {g.timeline.map((x) => (
                    <li key={`${x.kind}${x.date}${x.label}`} className={`k-${x.kind}`}>
                      <small>{dateOnly(x.date)}</small> <span className="cj-gen-kind">{KIND_AR[x.kind]}</span> {x.label}{x.mode ? ` · ${x.mode === 'online' ? 'أونلاين' : 'حضوري'}` : ''}
                    </li>
                  ))}
                </ol>
                <details><summary>مدد المراحل</summary>
                  <ul>{(g.plan.stages || []).map((s) => <li key={s.key}>{stages.find((x) => x.key === s.key)?.title_ar || s.key}: {s.off ? 'مطفأة' : `${s.days} يومًا`}</li>)}</ul>
                </details>
                {impact?.loading ? <Spinner /> : lines.length > 0 && <ul className="cj-gen-impact">{lines.map((x) => <li key={x.key}>{x.text}</li>)}</ul>}
              </>
            )}
          </div>
        </div>
        {err && <p className="la-err" role="alert">{err}</p>}
        <div className="la-row">
          <button type="button" className="btn-sm primary" disabled={!g.ok || busy} onClick={create} data-testid="gen-create">{busy ? 'ينشئ…' : 'أنشئ الرحلة'}</button>
          <button type="button" className="btn-sm ghost" onClick={onClose}>إلغاء</button>
        </div>
      </div>
    </div>
  );
}
