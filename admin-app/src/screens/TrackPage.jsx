// ════════════════════════════════════════════════════════════════
// صفحة المسار: مستوياته في المشهد، ثم ما يراه المشارك، ورحلته، وكتابه، ومشاركوه (اعتماد المالك 2026-12-27)
// ════════════════════════════════════════════════════════════════
// نص الملف يظهر مرة واحدة، والحقول الداخلية في الجانب، ومعها أين يُحرَّر كل جزء (EDIT_WHERE). التبويب في الرابط،
// فالرجوع من ملف مشارك يعيد إلى تبويب المشاركين وصفّه.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DIM, DIMS, L, LVL } from '../leaders.js';
import { LVLS, TRACK_FIELDS, lines, shortTitle, trackLevels } from '../methodology.js';
import Form from '../Form.jsx';
import Md from '../Md.jsx';
import { LoadError, Spinner, useUI, useWide } from '../ui.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import { navigate, readQuery, writeQuery } from '../route.js';
import { openFromList } from '../review-queue.js';
import { EDIT_WHERE, sameJourney } from '../track-page.js';
import { ALL_TRACKS, bodyOf, guideRow, nameOf, tabFromUrl } from '../tracks-view.js';
import { peopleAr } from '../cohort-now.js';
import { countAr, participantStatusAr, PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { trackManifest } from '../../../supabase/functions/leaders-api/track-manifest.js';
import { CardFrameworks, cardRow, chaptersOf } from './TrackCards.jsx';
import { ChapterEditor } from './Handbook.jsx';

// ما يصل المشارك من هوية المسار (trackView في participant.ts): حين يكون للمسار ملف تعريف يرى عنوانه ووصفه وتوجيه رحلته
// مكان هذه الحقول، فتصير داخلية للإدارة؛ وأولويات التطوير تصله من المسار دائمًا (التدقيق 2026-11-11، admin-program-7)
const PROFILE_REPLACES = new Set(['title_ar', 'summary_ar', 'journey_ar']);
const trackFields = (profile) => (!profile ? TRACK_FIELDS
  : TRACK_FIELDS.map((f) => (PROFILE_REPLACES.has(f.name) ? { ...f, help: 'داخلي للإدارة: يرى المشارك نص ملف التعريف مكانه' } : f)));

const toTab = (tab) => navigate({ ctx: 'leaders', tab });
const chaptersAr = (n) => countAr(n, 'باب واحد', 'بابان', 'أبواب', 'بابًا');

// ثلاث درجات لكل إطار، والممتلئ مستوى المسار فيه، والمميز ما يبدأ منه التعمق
function Levels({ k }) {
  const lv = trackLevels(k);
  if (!lv) return null;
  const deep = trackManifest(k).priority;
  return (
    <div className="trk-st3">{DIMS.map((d) => (
      <div key={d} className={d === deep ? 'deep' : ''}>
        <p aria-hidden="true">{LVLS.map((l, i) => <i key={l} className={i <= LVLS.indexOf(lv[d]) ? 'f' : ''} />)}</p>
        <b>{LVL[lv[d]]}</b>{' '}<span>{DIM[d]}{d === deep && '، ومنه يبدأ تعمّقه'}</span>
      </div>
    ))}</div>
  );
}

function Where({ part, onIdentity, children }) {
  const w = EDIT_WHERE[part];
  return (
    <li><span>{children}</span>
      {w.action === 'identity' ? (onIdentity ? <button type="button" className="stg-act" onClick={onIdentity}>هوية المسار</button> : <span className="stg-m">هوية المسار</span>)
        : w.tab ? <button type="button" className="stg-act" onClick={() => toTab(w.tab)}>{w.label}</button>
          : <span className="stg-m" title={w.file}>عند فريق المحتوى</span>}
    </li>
  );
}

function Seen({ r, t, pf, onIdentity }) {
  const lead = pf?.summary_ar || t.summary_ar;
  const guide = lines(pf?.journey_ar || t.journey_ar).map(guideRow);
  const focus = lines(t.focus_ar);
  const custom = sameJourney(t, pf);
  const own = (label, v) => <div><dt>{label}</dt><dd>{v || <span className="stg-m">فارغ</span>}</dd></div>;
  const side = (
    <>
      {onIdentity && (
        <section aria-labelledby="trk-in-h">
          <h2 id="trk-in-h">للإدارة وحدها</h2>
          {pf && <p className="stg-m" role="note">هذه الحقول داخلية؛ المشارك يرى نص الملف «{pf.title_ar}».</p>}
          <dl className="trk-in">
            {own('اسم المسار', t.title_ar)}
            {own('لمن صُمّم', t.summary_ar)}
            {!custom && own('توجيه الرحلة', t.journey_ar)}
          </dl>
          {custom && <details className="trk-det"><summary>توجيه الرحلة المخصص</summary><p>{t.journey_ar}</p></details>}
        </section>
      )}
      <section className={onIdentity ? 'stg-sec' : ''} aria-labelledby="trk-wh-h">
        <h2 id="trk-wh-h">أين يُحرَّر</h2>
        <ul className="trk-wh">
          <Where part="identity" onIdentity={onIdentity}>الاسم والأولويات</Where>
          <Where part="stages">المراحل والبنود</Where>
          <Where part="handbook">الكتاب والنماذج</Where>
          {pf && <Where part="profile">ما يراه المشارك</Where>}
          <Where part="journey">توزيع المختبرات</Where>
        </ul>
      </section>
    </>
  );
  return (
    <StagePage className="trk-pg" side={side} sideLabel="إعدادات المسار">
      <div role="tabpanel" id="trk-panel-seen" aria-labelledby="trk-tab-seen">
        {lead ? <p className="trk-lead">{lead}</p> : <p className="stg-m">بلا وصف بعد.</p>}
        {r.strengths && <p className="stg-m trk-str">{r.strengths}</p>}
        <section className="stg-sec trk-guide" aria-labelledby="trk-gd-h"><h2 id="trk-gd-h">كيف تتوجه رحلته</h2>
          {!guide.length ? <p className="stg-m">بلا توجيه بعد.</p>
            : <ul className="trk-kv">{guide.map((g, i) => <li key={i} className={g.name ? '' : 'is-all'}>{g.name && <b>{g.name}<span className="sr-only">: </span></b>}<p>{g.text}</p></li>)}</ul>}
        </section>
        <section className="stg-sec" aria-labelledby="trk-fc-h"><h2 id="trk-fc-h">أولويات التطوير</h2>
          {focus.length ? <ol className="trk-num">{focus.map((x, i) => <li key={i}>{x}</li>)}</ol> : <p className="stg-m">بلا أولويات بعد.</p>}
        </section>
        <section className="stg-sec" aria-labelledby="trk-pj-h"><h2 id="trk-pj-h">المشروع التطبيقي</h2>
          <p>{r.project?.text || (r.project === undefined ? 'لم يصل المشروع التطبيقي.' : 'لا فصول وثيقة بعد')}</p>
        </section>
      </div>
    </StagePage>
  );
}

function JourneyTab({ row, catalog, deep }) {
  return (
    <StagePage className="trk-pg">
      <div role="tabpanel" id="trk-panel-journey" aria-labelledby="trk-tab-journey">
        <div className="stg-h"><h2>رحلة المسار</h2><button type="button" className="stg-act" onClick={() => toTab('journey')}>{EDIT_WHERE.stages.label}</button></div>
        <p className="trk-lead">الجهد التقديري {row.hours[0]} إلى {row.hours[1]} ساعة</p>
        {deep && <p className="stg-m trk-why">يبدأ تعمّقه من {deep}، الإطار الأولى بالتطوير في مستوياته.</p>}
        <CardFrameworks rows={row.frameworks} catalog={catalog} />
      </div>
    </StagePage>
  );
}

function BookTab({ list, levels, onEdit }) {
  const wide = useWide('(min-width: 821px)');
  const jump = (id) => {
    const el = document.getElementById(`hb-${id}`);
    el?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el?.focus({ preventScroll: true });
  };
  const toc = <nav aria-label="أبواب الكتاب">{DIMS.map((d) => {
    const items = list.filter((c) => c.dimension === d);
    return items.length > 0 && (
      <div key={d}><h3>{DIM[d]}{' '}<small>{LVL[levels?.[d]]}</small></h3>
        <ul>{items.map((c) => <li key={c.id}><button type="button" onClick={() => jump(c.id)}>{c.title}</button></li>)}</ul></div>
    );
  })}</nav>;
  const main = (
    <div role="tabpanel" id="trk-panel-book" aria-labelledby="trk-tab-book">
      <div className="stg-h"><h2>كتاب المسار كما يقرؤه المشارك</h2><button type="button" className="stg-act" onClick={() => toTab('handbook')}>{EDIT_WHERE.handbook.label}</button></div>
      <details className="trk-det"><summary>كيف يعمل؟</summary><p>الكتاب مركّب من أبواب الأطر الثلاثة بمستوى هذا المسار في كل إطار، والفقرات الخاصة بمستويات أخرى محذوفة. تعديل أي باب يسري على كل المسارات التي تشترك فيه.</p></details>
      {!wide && list.length > 0 && <details className="trk-det trk-toc"><summary>أبواب الكتاب</summary>{toc}</details>}
      {list.map((c) => (
        <article key={c.id} id={`hb-${c.id}`} tabIndex={-1} className="trk-ch" aria-labelledby={`hb-${c.id}-h`}>
          <div className="stg-h"><h3 id={`hb-${c.id}-h`}><small>{DIM[c.dimension]}</small>{' '}{c.title}</h3>
            {onEdit && <button type="button" className="stg-act" aria-label={`تعديل الباب «${c.title}»`} onClick={() => onEdit(c.id)}>تعديل الباب</button>}</div>
          <div className="trk-md">{bodyOf(c)?.trim() ? <Md text={bodyOf(c)} /> : <p className="stg-m">هذا الباب بلا محتوى بعد.</p>}</div>
        </article>
      ))}
      {!list.length && <p className="stg-m">لا أبواب بمحتوى لهذا المسار بعد.</p>}
    </div>
  );
  return <StagePage className="trk-pg trk-book" side={wide && list.length > 0 ? <div className="trk-toc is-stay"><h2>{chaptersAr(list.length)}</h2>{toc}</div> : null} sideLabel="أبواب الكتاب">{main}</StagePage>;
}

function PeopleTab({ ps, onOpen }) {
  const ok = ps.filter((p) => p.approved).length;
  return (
    <StagePage className="trk-pg">
      <div role="tabpanel" id="trk-panel-people" aria-labelledby="trk-tab-people">
        <div className="stg-h"><h2>المشاركون في هذا المسار</h2>{ps.length > 0 && <span className="stg-m">{peopleAr(ps.length)}، المعتمد منهم {ok}</span>}</div>
        {ps.length ? (
          <ul className="stg-rows trk-ps">{ps.map((p) => (
            <li key={p.id}>
              <p className="stg-n"><button type="button" className="stg-open" data-pid={p.id} onClick={() => onOpen(p.id)}>{p.full_name}</button><small dir="ltr">{p.email}</small></p>
              <span className="trk-org">{p.organization_name || 'بلا جهة'}</span>
              <span>{participantStatusAr({ status: p.status, level_provisional: !p.approved }) || 'حالته لم تصل'}</span>
              <span className={p.approved ? 'stg-m' : 'trk-not'}>{p.approved ? 'مساره معتمد' : 'لم يُعتمد بعد'}</span>
            </li>
          ))}</ul>
        ) : <p className="stg-m">لا مشاركين في هذا المسار بعد.</p>}
      </div>
    </StagePage>
  );
}

export default function Track({ k, catalog, canWrite, onBack, onPerson, onSaved }) {
  const { toast } = useUI();
  const [chapter, setChapter] = useState(null);
  const [r, setR] = useState(null);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(() => tabFromUrl(readQuery()));
  const live = useRef(true);
  const load = () => L('admin.track', { key: k }).then((x) => { if (live.current) setR(x); });
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, []); // eslint-disable-line
  const go = (key) => { setTab(key); const p = new URLSearchParams(readQuery()); if (key === 'seen') p.delete('tab'); else p.set('tab', key); writeQuery(p.toString()); };

  const book = Array.isArray(r?.handbook) ? r.handbook : null;
  // رمز ليس من المسارات (رابط قديم أو مكتوب باليد) يرده الخادم برسالته، ولا بطاقة له
  const row = useMemo(() => (ALL_TRACKS.includes(k) ? cardRow(k, catalog, book || chaptersOf(catalog, trackLevels(k))) : null), [k, catalog, book]);

  const back = { label: `المسارات الـ${ALL_TRACKS.length}`, onClick: onBack };
  const known = (catalog?.tracks || []).find((x) => x.key === k)?.title_ar;
  if (!r?.success || !row) {
    return (
      <>
        <Stage title="المسار" back={back} say={known ? nameOf(k, known) : 'المسار'} className="trk-one" fig={row ? <Levels k={k} /> : null} busy={!r} />
        <StagePage className="trk-pg">{r ? <LoadError message={r.message} onRetry={() => { setR(null); load(); }} /> : <Spinner />}</StagePage>
      </>
    );
  }
  const t = r.track || { key: k };
  const pf = r.profile;
  const ps = Array.isArray(r.participants) ? r.participants : null;
  // فتح العضو يحفظ ترتيب أعضاء المسار للسابق والتالي في ملفه والرجوع إلى المسار نفسه (openFromList)
  const openMember = (id) => { openFromList(id, { ids: ps.map((x) => x.id), label: PERSON_QUEUE_AR.track(shortTitle(t.title_ar)) }); onPerson(id); };
  // الخادم يرد { key } وحده لمسار بلا هوية؛ أما غياب الحقل كله فقراءة ناقصة، فلا يُفتح نموذج فارغ يُحفظ فوق هوية قائمة
  const came = !!r.track;
  const name = t.title_ar ? nameOf(k, t.title_ar) : came ? 'مسار بلا هوية بعد' : known ? nameOf(k, known) : 'المسار';
  const edit = canWrite && came ? () => setEditing(true) : null;
  const tabs = [
    { key: 'seen', label: 'ما يراه المشارك' }, { key: 'journey', label: 'الرحلة' },
    { key: 'book', label: 'الكتاب', n: book?.length }, { key: 'people', label: 'المشاركون', n: ps?.length },
  ];
  const late = (key, what) => <StagePage className="trk-pg"><div role="tabpanel" id={`trk-panel-${key}`} aria-labelledby={`trk-tab-${key}`}><LoadError message={what} onRetry={() => { setR(null); load(); }} /></div></StagePage>;
  return (
    <>
      <Stage title="المسار" back={back} say={name} sub={<span title={k}>{pf?.title_ar ? `يراه المشارك باسم «${pf.title_ar}»` : t.title_ar ? 'يراه المشارك بهذا الاسم' : came ? 'لا اسم له بعد' : 'لم يصل اسمه'}</span>}
        className="trk-one" brief={tab !== 'seen'} fig={<Levels k={k} />} aria="trk" tabs={tabs} on={tab} onTab={go} tabsLabel="صفحة المسار"
        act={edit ? <button type="button" className="stg-go" onClick={edit}>{t.title_ar ? 'حرّر هوية المسار' : 'أنشئ هوية المسار'}</button> : null} />
      {tab === 'seen' && (came ? <Seen r={r} t={t} pf={pf} onIdentity={edit} /> : late('seen', 'لم تصل هوية المسار'))}
      {tab === 'journey' && <JourneyTab row={row} catalog={catalog} deep={DIM[row.priority]} />}
      {tab === 'book' && (book ? <BookTab list={book} levels={r.levels || trackLevels(k)} onEdit={canWrite ? (id) => setChapter((catalog.handbook_modules || []).find((x) => x.id === id)) : null} /> : late('book', 'لم تصل أبواب الكتاب'))}
      {tab === 'people' && (ps ? <PeopleTab ps={ps} onOpen={openMember} /> : late('people', 'لم تصل قائمة المشاركين'))}
      {chapter && <ChapterEditor m={chapter} catalog={catalog} canWrite={canWrite} onClose={(saved) => { setChapter(null); if (saved) { load(); onSaved(); } }} />}
      {editing && (
        <Form title={t.title_ar ? `هوية ${t.title_ar}` : 'هوية المسار'} fields={trackFields(pf)} values={t}
          onSave={(v) => L('admin.save', { entity: 'tracks', row: { key: t.key, ...v } })}
          onClose={(saved) => { setEditing(false); if (saved) { toast('تم الحفظ'); load(); onSaved(); } }} />
      )}
    </>
  );
}
