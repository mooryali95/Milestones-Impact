// لسان «الاستعمال»: ما آلت إليه الأسئلة، ومن طلب خبيرًا، والإنفاق، وأين يُستعمل. وبجواره التشغيل والاتصال والحدود
import React, { useState } from 'react';
import { dayMonth, dateTime, riyadhDate, riyadhTime } from '../dates.js';
import { countAr, daysCountAr, lastDaysAr } from '../../../supabase/functions/leaders-api/labels.js';
import { navigate } from '../route.js';
import { StagePage } from '../Stage.jsx';
import SquareSwitch from '../SquareSwitch.jsx';
import TableWrap from '../TableWrap.jsx';
import { askedLine, capState, fitsUnder, known, modelName, plainBlocker, spendDays } from '../guidance-view.js';

const money = (n) => Number(n || 0).toFixed(2);
const REVIEW_PCT = 10;   // فوقها يُراجع السبب قبل التوسيع

export function Pick({ label, value, options, onPick, wide = false }) {
  return (
    <div className={`gx-pick${wide ? ' is-wide' : ''}`} role="group" aria-label={label}>
      {options.map(([k, t, n]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>{t}{n != null && <> <b>{n}</b></>}</button>)}
    </div>
  );
}

function Outcomes({ w }) {
  const parts = [['a', 'أجاب', w.answered], ['b', 'لم يتأكد', w.unsure], ['c', 'اعتذر', w.refused, 'السؤال خارج نطاق المساعد']].map(([k, t, n, tip]) => ({ k, t, tip, n: known(n) ? Number(n) : null }));
  const sum = parts.reduce((s, x) => s + (x.n || 0), 0);
  if (!sum) return Number(w.asked) > 0 ? <p className="stg-m">لم يصل حكم المساعد على أسئلتها.</p> : null;
  const apart = !fitsUnder(parts.map((x) => x.n));
  return (
    <>
      <div className="gx-bar" aria-hidden="true">{parts.map((x) => <i key={x.k} data-p={x.k} style={{ '--v': x.n || 0 }} />)}</div>
      <dl className={`gx-key${apart ? ' is-apart' : ''}`} style={{ '--k': parts.map((x) => `minmax(0, ${x.n || 0}fr)`).join(' ') }}>
        {parts.map((x) => <div key={x.k} data-p={x.k}><dt title={x.tip}>{x.t}</dt><dd>{x.n ?? 'لم يصل'}</dd></div>)}
      </dl>
      {Number(w.errors) > 0 && <p className="gx-err">تعذّر الرد {countAr(Number(w.errors), 'مرة واحدة', 'مرتين', 'مرات', 'مرة')} في هذه المدة.</p>}
    </>
  );
}

function Confirmed({ w }) {
  const has = known(w.confirm_rate), over = has && Number(w.confirm_rate) > REVIEW_PCT;
  return (
    <div>
      <h2>طلبوا التأكد من خبير</h2>
      {has ? <>
        <p className="gx-big"><bdi>{Number(w.confirm_rate)}</bdi><bdi>%</bdi></p>
        {/* المقياس حتى 20٪، فحد المراجعة في منتصفه */}
        <div className="gx-meter" aria-hidden="true" style={{ '--v': `${Math.min(100, (Number(w.confirm_rate) / (REVIEW_PCT * 2)) * 100)}%` }}><i /><u /></div>
        <p className={over ? 'gx-err' : 'stg-m'}>{countAr(Number(w.confirmed) || 0, 'رد واحد', 'ردّان', 'ردود', 'ردًا')}، {over ? 'والنسبة فوق 10٪، فيُراجع السبب قبل التوسيع' : 'ويُراجع السبب إن تجاوزت 10٪'}</p>
      </> : <p className="stg-m">لا ردود تُحسب منها النسبة.</p>}
    </div>
  );
}

function Spend({ d, w }) {
  const cap = d.settings.cap_usd, today = d.today?.usd, c = capState(today, cap);
  const days = spendDays(d.report?.spend, w.days, d.today?.day), top = days.reduce((m, x) => (x.usd > (m?.usd || 0) ? x : m), null);
  const spent = days.filter((x) => x.usd > 0 || x.calls).reverse();
  return (
    <div>
      <h2>الإنفاق</h2>
      {known(w.usd) ? <p className="gx-big">{money(w.usd)} <span>دولار</span></p> : <p className="stg-m">{known(today) ? 'لم يصل إنفاق هذه المدة.' : 'لم يصل إنفاق هذه المدة ولا إنفاق اليوم.'}</p>}
      {top && <div className="gx-days" role="img" style={{ '--n': days.length }} aria-label={`الإنفاق كل يوم في ${lastDaysAr(w.days)}، وأعلاه ${money(top.usd)} دولار في ${dayMonth(top.day)}`}>
        {days.map((x, i) => <i key={x.day} className={i === days.length - 1 ? 'is-now' : undefined} title={`${dayMonth(x.day)}: ${money(x.usd)} دولار`} style={{ '--v': `${x.v}%` }} />)}
      </div>}
      {(known(today) || known(w.usd)) && <p className="stg-m">
        {known(today) ? `اليوم ${money(today)}${known(cap) ? ` من سقف ${money(cap)} (${c.pct}٪)` : '، والسقف غير محدد'}` : 'لم يصل إنفاق اليوم'}
        {known(w.usd) && Number(w.asked) > 0 ? `، والسؤال بنحو ${money(w.usd / w.asked)}` : ''}
      </p>}
      {c.warn && <p className="gx-err" role="status">إنفاق اليوم {c.warn}{c.full ? '، فلا يجيب المساعد بالنموذج حتى الغد' : ''}.</p>}
      {spent.length > 0 && <details className="gx-fold"><summary>كل يوم بإنفاقه</summary>
        <ol aria-label={`الإنفاق اليومي ${lastDaysAr(w.days)}`}>{spent.map((x) => <li key={x.day}><span>{dayMonth(x.day)}</span><b>{money(x.usd)} دولار</b>{x.calls != null && <small>{countAr(Number(x.calls), 'استدعاء واحد', 'استدعاءان', 'استدعاءات', 'استدعاءً')}</small>}</li>)}</ol></details>}
    </div>
  );
}

const nameOf = (r, by) => (r.name && r.name !== '؟' ? r.name : by === 'org' ? 'جهة لم يصل اسمها' : 'دفعة لم يصل اسمها');
function Where({ b }) {
  const [by, setBy] = useState('org');
  if (!b) return null;
  const rows = (by === 'org' ? b.orgs : b.cohorts) || [], errs = rows.some((r) => Number(r.errors) > 0);
  const head = by === 'org' ? 'الجهة' : 'الدفعة';
  const cols = [['asked', 'أسئلة'], ['participants', 'مشاركون'], ['unsure', 'لم يتأكد'], ['confirmed', 'طلب التأكد'], ...(errs ? [['errors', 'تعذّر']] : []), ['usd', 'دولار']];
  return (
    <section className="stg-sec" aria-labelledby="gd-where-h">
      <div className="stg-h"><h2 id="gd-where-h">أين يُستعمل <small>{lastDaysAr(b.days || 30)}</small></h2><Pick label="توزيع الاستعمال" value={by} onPick={setBy} options={[['org', 'بالجهة'], ['cohort', 'بالدفعة']]} /></div>
      {!rows.length ? <p className="stg-m">لا استعمال في هذه المدة.</p> : (
        <TableWrap><table className="gx-tbl" aria-label={head}>
          <thead><tr><th scope="col">{head}</th>{cols.map(([k, t]) => <th key={k} scope="col">{t}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id || r.name}><th scope="row">{nameOf(r, by)}</th>{cols.map(([k, t]) => <td key={k} data-l={t}>{!known(r[k]) ? 'لم يصل' : k === 'usd' ? money(r[k]) : r[k]}</td>)}</tr>)}</tbody>
        </table></TableWrap>
      )}
    </section>
  );
}

/** التشغيل والاتصال والحدود */
/** want: ما طُلب من المفتاح ولم يؤكده الخادم بعد. يتحرك المفتاح وحده، وما حوله يبقى على المؤكد */
export function RunSide({ d, path, canSet, busy, want, onFlip, health, onProbe }) {
  const s = d.settings, on = want ?? (s.enabled === true), many = path.n > 1;
  const at = health?.at && (riyadhDate(health.at) === riyadhDate(new Date()) ? `اليوم ${riyadhTime(health.at)}` : dateTime(health.at));
  const lim = (v, say) => (known(v) ? say(v) : v === undefined ? 'لم يصل' : 'غير محدد');
  const limits = [['الإنفاق اليومي', lim(s.cap_usd, (v) => `${money(v)} دولار`)], ['أسئلة المشارك في اليوم', lim(s.daily, String)], ['أسئلته في الشهر', lim(s.monthly, String)], ['حفظ المحادثات', lim(s.retention_days, daysCountAr)],
    ...(['on', 'off'].includes(s.model_mode) ? [['إجابة النموذج', s.model_mode === 'on' ? 'مشغّلة' : 'مطفأة']] : [])];
  return (
    <>
      <section aria-labelledby="gd-run-h">
        <h2 id="gd-run-h">التشغيل</h2>
        <div className="gx-run">
          <p>{s.enabled == null ? 'لم تصل حاله' : on ? 'مشغّل' : 'متوقف'}<small id="gd-run-d">{s.enabled == null ? '' : want != null ? 'لحظة…' : path.open ? 'يعمل لأعضاء الدفعات التجريبية' : on ? (many ? 'يعمل حين يكتمل ما يلي' : 'يعمل حين تكتمل بقية الشروط') : 'لا يعمل لأي مشارك'}</small></p>
          <SquareSwitch id="gd-enable" label="التوجيه والإرشاد للمشاركين" describedBy="gd-run-d" checked={on} disabled={busy || !canSet || s.enabled == null} onChange={onFlip} />
        </div>
        {!canSet && <p className="stg-m">عرض فقط</p>}
        {many && <ul className="gx-why" aria-label="ما يمنع الفتح">{path.texts.map((t) => <li key={t} title={t}>{plainBlocker(t)}</li>)}</ul>}
      </section>
      <section className="stg-sec" aria-labelledby="gd-health-h">
        <h2 id="gd-health-h">الاتصال بالنموذج</h2>
        <p role="status">{health === undefined ? 'لم تصل حاله' : !health ? 'لا فحص ولا تعذّر مسجَّل في آخر يوم' : health.ok ? <><span className="gx-ok">سليم</span>{at && `، فُحص ${at}`}</> : <><span className="gx-bad">تعذّر</span>{at && ` ${at}`}{health.line && <bdi className="gx-line">{health.line}</bdi>}</>}</p>
        {d.model && <p className="stg-m" title={d.model}><bdi dir="ltr">{modelName(d.model)}</bdi></p>}
        {d.can_write && <button type="button" className="stg-act" disabled={busy} onClick={onProbe} aria-label="افحصه الآن، الاتصال بالنموذج">افحصه الآن</button>}
      </section>
      <section className="stg-sec" aria-labelledby="gd-limits-h">
        <h2 id="gd-limits-h">الحدود</h2>
        <dl className="stg-dl">{limits.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <button type="button" className="stg-act" onClick={() => navigate({ ctx: 'leaders', tab: 'settings', id: 'guidance' })} aria-label="عدّلها، حدود الاستعمال">عدّلها</button>
      </section>
    </>
  );
}

export default function GuidanceUsage({ d, side }) {
  const wins = (d.report?.windows || []).filter((w) => w && known(w.days));
  const [days, setDays] = useState(30);
  const w = wins.find((x) => x.days === days) || wins.at(-1);
  return (
    <StagePage className="gx-pg" side={side} sideLabel="التشغيل والحدود">
      {!w ? <>
        <p className="gx-lead-p">{d.report?.ready === false || !d.report ? 'لم يصل تقرير الاستعمال' : 'لا استعمال بعد'}</p>
        <section className="stg-sec"><Spend d={d} w={{ days: 30 }} /></section>
      </> : <>
        <section aria-labelledby="gd-usage-h">
          <div className="gx-lead"><h2 id="gd-usage-h">{known(w.asked) ? askedLine(w) : 'لم يصل عدد الأسئلة'}</h2>
            {wins.length > 1 && <Pick label="مدة الاستعمال" value={w.days} onPick={setDays} options={wins.map((x) => [x.days, daysCountAr(x.days)])} />}</div>
          <Outcomes w={w} />
        </section>
        <section className="stg-sec gx-two" aria-label="التأكد والإنفاق"><Confirmed w={w} /><Spend d={d} w={w} /></section>
      </>}
      <Where b={d.breakdown} />
    </StagePage>
  );
}
