// ════════════════════════════════════════════════════════════════
// ما يصل كل مسار: عارض بطاقة المسار الواحد (trackManifest)، يقرؤه تبويب المسارات الـ27 وتبويب «الرحلة» في صفحة المسار
// ════════════════════════════════════════════════════════════════
// عرض فقط: البطاقة من ملفات المحتوى التي تقرؤها الرحلة والكتاب والوثيقة، ولا يُحسب هنا شيء من المستويات.
import React, { useMemo, useState } from 'react';
import { DIM, LVL } from '../leaders.js';
import { cardFrameworks } from '../track-page.js';
import { byDocument, hoursSpan, nameOf, pagesAr, tracksAr } from '../tracks-view.js';
import { trackManifest } from '../../../supabase/functions/leaders-api/track-manifest.js';
import { countAr } from '../../../supabase/functions/leaders-api/labels.js';
import { handbookModulesFor } from '../../../supabase/functions/leaders-api/logic.js';

const HB_AR = { guided: 'موجّه', applied: 'تطبيقي', specialist: 'متخصص' };
const SUP_AR = { readiness: 'أسئلة الجاهزية', examples: 'أمثلة محلولة', on_demand: 'عند الطلب' };
const CASE_AR = { readiness: '3 أسئلة جاهزية', case3: '3 مسوّغات', case5: '5 مسوّغات' };
const CARD_FILES = 'supabase/content/tracks/v2/cards.json وslices.json';

export function cardRow(k, catalog = null, handbook = []) {
  const m = trackManifest(k);
  const c = m.card;
  return {
    key: k, profile: c.identity.title, name: c.identity.name, priority: m.priority,
    handbook: `${HB_AR[c.handbook.type]}، يبدأ من ${c.handbook.order.map((d) => DIM[d]).join(' ثم ')}`,
    form: { key: c.initiative.form, name: c.initiative.name, pages: c.initiative.pages },
    doc: `${c.initiative.name}، ${pagesAr(c.initiative.pages)}`, cap: c.initiative.required_cap,
    journey: c.journey.requirements.join(' '), labs: c.journey.labs.length,
    support: c.support.mode === 'readiness' && c.support.case.form === 'readiness' ? CASE_AR.readiness : `${SUP_AR[c.support.mode]} مع ${CASE_AR[c.support.case.form]}`,
    bridges: c.bridges.length,
    hours: c.support.estimate_hours, frameworks: cardFrameworks(m, catalog, handbook),
  };
}

// ما لا اسم له في بيانات البرنامج المفتوح يُعدّ، ورموزه في التلميح وحده
function Named({ head, rows, codeOf, empty, one, two, few, many, tail, inline, children }) {
  const named = rows.filter((x) => x.title && x.title !== codeOf(x));
  const bare = rows.filter((x) => !named.includes(x));
  return (
    <>
      <h4>{head}</h4>
      {rows.length ? <ul className={inline ? 'trk-flow' : undefined}>{named.map((x, i) => children(x, i, bare.length ? [...named, null] : named))}{bare.length > 0 && <li className="stg-m" title={bare.map(codeOf).join(' ')}>{countAr(bare.length, one, two, few, many)} {tail}</li>}</ul> : <p className="stg-m">{empty}</p>}
    </>
  );
}
// أسماء قصيرة متتابعة في فقرة، وتبقى قائمة لقارئ الشاشة
const flow = (rows, i, title) => (i < rows.length - 1 ? `${title}${/[؟!]$/.test(title) ? ' ' : '، '}` : title);
// ما لم يصل من البرنامج يقال إنه لم يصل، ولا يُعدّ خارجه
export function CardFrameworks({ rows, catalog }) {
  const got = (f) => Array.isArray(catalog?.[f]);
  const late = 'لم تصل أسماؤها';
  return (
    <div className="trk-fw" data-testid="track-frameworks">{rows.map((row) => (
      <section key={row.dimension} className="trk-fw-row">
        <h3>{DIM[row.dimension]}{' '}<small className={row.deep ? 'deep' : ''}>{LVL[row.level]}{row.deep && '، وهو الإطار المعمّق'}</small></h3>
        <Named head="البنود" rows={row.items} codeOf={(x) => x.code} empty="لا بنود خاصة بهذا المستوى." one="بند واحد" two="بندان" few="بنود" many="بندًا" tail={got('stage_requirements') ? 'خارج رحلة البرنامج' : late}>{(it) => (
          <li key={it.code}>{it.href
            ? <a href={it.href} aria-label={`${it.title}، في مرحلة ${it.stage}، افتح الرحلة على هذه المرحلة`}>{it.title}</a>
            : <span>{it.title}</span>}
            {' '}<small>{it.stage ? `في مرحلة «${it.stage}»` : 'خارج رحلة البرنامج'}</small></li>
        )}</Named>
        <Named head="المختبرات" rows={row.labs} codeOf={(x) => x.key} empty="لا مختبرات." one="مختبر واحد" two="مختبران" few="مختبرات" many="مختبرًا" tail={got('lab_links') ? 'بلا اسم في البرنامج' : late} inline>{(l, i, all) => <li key={l.key}>{flow(all, i, l.title)}</li>}</Named>
        <h4>أبوابه في الكتاب</h4>
        {row.chapters.length ? <ul className="trk-flow">{row.chapters.map((c, i) => <li key={c.id}>{flow(row.chapters, i, c.title)}</li>)}</ul> : <p className="stg-m">{got('handbook_modules') ? 'لا أبواب بمحتوى لهذا الإطار بعد.' : 'لم تصل أبواب الكتاب.'}</p>}
        {row.bridges.length > 0 && <><h4>{row.bridges.length === 1 ? 'الجسر' : 'الجسور'}</h4><ul>{row.bridges.map((t, i) => <li key={i}>{t}</li>)}</ul></>}
      </section>
    ))}</div>
  );
}

export const chaptersOf = (catalog, levels) => handbookModulesFor(catalog?.handbook_modules || [], levels).map((m) => ({ id: m.id, dimension: m.dimension, title: m.title_ar }));
/** بطاقات المسارات بأسماء البرنامج المفتوح وأبواب الكتاب المحفوظة */
export function useCards(keys, catalog) {
  return useMemo(() => keys.map((k) => ({ ...cardRow(k, catalog, chaptersOf(catalog, trackManifest(k).levels)), title: nameOf(k, (catalog?.tracks || []).find((t) => t.key === k)?.title_ar || trackManifest(k).card.identity.name) })), [keys, catalog]);
}

/** ساعات كل مسار: عمود من أقلها إلى أكثرها، والمفتوح في القائمة مميز */
export function HoursChart({ rows, open }) {
  const { top } = hoursSpan(rows);
  const levels = Object.keys(LVL);
  const third = rows.length / levels.length;
  const text = levels.map((l, i) => { const s = hoursSpan(rows.slice(i * third, (i + 1) * third)); return `${LVL[l]} من ${s.lo} إلى ${s.hi}`; }).join('، ');
  return (
    <>
      <div className="trk-hr" role="img" aria-label={`ساعات المسارات بمستوى إدارة المشروعات: ${text}`} style={{ '--top': top }}>
        {rows.map((r) => <i key={r.key} className={open.has(r.key) ? 'on' : ''} style={{ '--a': r.hours[0], '--b': r.hours[1] }} title={`${r.title}: من ${r.hours[0]} إلى ${r.hours[1]}`} />)}
      </div>
      <div className="trk-hr-l" aria-hidden="true">{levels.map((l) => <span key={l}>{LVL[l]}</span>)}</div>
      <p className="trk-cap">كل عمود مسار من أقل ساعاته إلى أكثرها، بمستوى إدارة المشروعات</p>
    </>
  );
}

const FIRST = 5;   // ما يظهر من كل مجموعة على الهاتف قبل طلب بقيتها
function Row({ r, catalog, on, late, onToggle, onOpen }) {
  const id = `trk-c-${r.key}`;
  return (
    <>
      <button type="button" className={`trk-row${on ? ' on' : ''}${late ? ' more' : ''}`} aria-expanded={on} aria-controls={on ? id : undefined} title={r.key} onClick={onToggle}>
        <span>{r.title}</span><span>{r.profile}</span>
        <span><i className="sr-only">الساعات </i>{r.hours[0]} إلى {r.hours[1]}</span><span><i className="sr-only">حد المطلوب </i>{r.cap}</span><span><i className="sr-only">المختبرات </i>{r.labs}</span>
        <span className="trk-car" aria-hidden="true" />
      </button>
      {on && (
        <div id={id} className="trk-open">
          <CardFrameworks rows={r.frameworks} catalog={catalog} />
          <div className="stg-line-acts">
            <span className="stg-m">الكتاب {r.handbook}، والدعم {r.support}<span className="trk-ph">، وحد المطلوب {r.cap}، والمختبرات {r.labs}</span></span>
            <button type="button" className="stg-act" onClick={() => onOpen(r.key)}>افتح صفحة المسار</button>
          </div>
        </div>
      )}
    </>
  );
}
export function TrackCards({ rows, catalog, open, onToggle, onOpen }) {
  const [all, setAll] = useState(() => new Set());
  return (
    <div data-testid="track-cards">
      {byDocument(rows).map((g, gi) => {
        const rest = g.rows.length - FIRST;
        const full = all.has(g.key) || rest < 1;
        return (
          <section key={g.key} className="trk-cd" aria-labelledby={`trk-g-${g.key}`}>
            <div className="stg-h"><h2 id={`trk-g-${g.key}`}>{g.name}</h2><span className="stg-m">{tracksAr(g.rows.length)}، {pagesAr(g.pages)}</span></div>
            {gi === 0 && <p className="trk-row is-h" aria-hidden="true"><span>المسار</span><span>اسمه عند المشارك</span><span>الساعات</span><span>حد المطلوب</span><span>المختبرات</span><span /></p>}
            {g.rows.map((r, i) => <Row key={r.key} r={r} catalog={catalog} on={open.has(r.key)} late={!full && i >= FIRST} onToggle={() => onToggle(r.key)} onOpen={onOpen} />)}
            {!full && <button type="button" className="stg-act trk-rest" onClick={() => setAll((s) => new Set(s).add(g.key))}>اعرض {countAr(rest, 'المسار الباقي', 'مسارين آخرين', 'مسارات أخرى', 'مسارًا آخر')}</button>}
          </section>
        );
      })}
      <p className="stg-note" title={CARD_FILES}>للعرض وحده. توزيع كل مسار يكتبه فريق المحتوى.</p>
    </div>
  );
}
