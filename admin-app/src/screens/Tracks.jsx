// ════════════════════════════════════════════════════════════════
// المسارات الـ27: خريطة بمستويات الأطر الثلاثة، وفهرس بالأسماء، وتبويب «ما يصل كل مسار»
// ════════════════════════════════════════════════════════════════
// الخريطة للعين والفأرة، والفهرس بعدها يفتح المسارات كلها بلوحة المفاتيح وقارئ الشاشة والهاتف. الأعداد من tracks-view.js.
import React, { useState } from 'react';
import { LVL } from '../leaders.js';
import { LVLS } from '../methodology.js';
import { Stage, StagePage } from '../Stage.jsx';
import { ALL_TRACKS, dotOf, hoursAr, hoursSpan, indexOf, mapText, noteOf, restAr, sayTracks, tipOf, totalsOf, tracksAr, unitPeople, waitAr } from '../tracks-view.js';
import { HoursChart, TrackCards, useCards } from './TrackCards.jsx';
import Track from './TrackPage.jsx';
import { formatRoute } from '../route.js';
import '../tracks.css';

export const CARDS_ROUTE = 'cards';
const WAITING = formatRoute({ ctx: 'leaders', tab: 'participants', query: 'view=approval' });

function TracksMap({ cols, stats, mine, onOpen }) {
  const max = Math.max(0, ...cols.flatMap((c) => c.groups.flatMap((g) => g.rows.map((r) => r.x?.total || 0))));
  return (
    <div className="trk-map-w">
      <p className="sr-only">{stats ? mapText(cols) : 'خريطة المسارات بلا أعداد. كل مسار في الفهرس بعدها.'}</p>
      <div className="trk-map" aria-hidden="true">
        <div className="trk-map-h"><span>إدارة المشروعات</span>{LVLS.map((l) => <b key={l}>{LVL[l]}</b>)}</div>
        {LVLS.map((i, gi) => (
          <div key={i} className="trk-map-r">
            <span className="trk-map-l"><em>الأثر</em> {LVL[i]}</span>
            {cols.map((c) => (
              <div key={c.level}>{c.groups[gi].rows.map((r) => {
                const n = r.x?.total || 0, d = n ? dotOf(n, max) : null;
                return (
                  <button key={r.k} type="button" tabIndex={-1} className={`trk-n${n ? ' on' : ''}${r.x?.pending > 0 ? ' wait' : ''}`} title={tipOf(r.k, r.name, r.x, mine)} onClick={() => onOpen(r.k)}>
                    {n > 0 && <b style={{ '--d': `${d.d}px`, '--ds': `${d.s}px` }}>{n}</b>}
                  </button>
                );
              })}</div>
            ))}
          </div>
        ))}
        <div className="trk-map-f"><span>تمكين القائد<small>: من تأسيسي إلى احترافي في كل ثلاث</small></span>{LVLS.map((m) => <div key={m}>{LVLS.map((l) => <i key={l}>{LVL[l]}</i>)}</div>)}</div>
      </div>
      <div className="trk-key">
        {stats && <p>من لا مسار له بعد ليس في هذا العدد</p>}
        {max > 0 && <span aria-hidden="true"><i className="k1" />عدد المشاركين</span>}
        {cols.some((c) => c.groups.some((g) => g.rows.some((r) => r.x?.pending > 0))) && <span aria-hidden="true"><i className="k2" />فيه من ينتظر {mine ? 'اعتمادك' : 'الاعتماد'}</span>}
      </div>
    </div>
  );
}

function Index({ cols, mine, onOpen }) {
  // على الهاتف تُطوى المسارات بلا مشاركين خلف زر، إلا إن خلت كلها أو لم تصل أعدادها فتظهر
  const fold = cols.some((c) => c.total > 0);
  const [all, setAll] = useState(() => new Set());
  return (
    <div className="trk-ix">{cols.map((c) => {
      const folded = fold && c.empty > 0 && !all.has(c.level);
      return (
        <section key={c.level} aria-labelledby={`trk-ix-${c.level}`} className={folded ? 'is-fold' : ''}>
          <header>
            <h2 id={`trk-ix-${c.level}`}>{LVL[c.level]}<small>في إدارة المشروعات</small></h2>
            {c.total != null && <p className="trk-big">{c.total}<small>{unitPeople(c.total)}</small></p>}
          </header>
          {c.groups.map((g) => (
            <React.Fragment key={g.impact}>
              <h3 className={g.rows.some((r) => r.x?.total) ? '' : 'is-none'}>الأثر {LVL[g.impact]}</h3>
              <ul>{g.rows.map((r) => {
                const note = noteOf(r.x, mine);
                return (
                  <li key={r.k} className={r.x?.total ? 'on' : 'no'}>
                    <button type="button" title={tipOf(r.k, r.name, r.x, mine)} onClick={() => onOpen(r.k)}>{r.name}{r.x?.total > 0 && <span className="sr-only">، {r.x.total} {unitPeople(r.x.total)}</span>}</button>
                    {note && <small className={note.wait ? 'wait' : ''}>{note.text}</small>}
                  </li>
                );
              })}</ul>
            </React.Fragment>
          ))}
          {folded && <button type="button" className="stg-act trk-rest" onClick={() => setAll((s) => new Set(s).add(c.level))}>اعرض {tracksAr(c.empty).replace('مساران', 'مسارين')} بلا مشاركين</button>}
        </section>
      );
    })}</div>
  );
}

function Home({ catalog, cards, canWrite: mine, onOpen }) {
  const tracks = catalog.tracks;
  const stats = catalog.track_stats && typeof catalog.track_stats === 'object' ? catalog.track_stats : null;
  const cols = indexOf(tracks, stats);
  const t = totalsOf(stats);
  const rows = useCards(ALL_TRACKS, catalog);
  const [open, setOpen] = useState(() => new Set());
  const toggle = (k) => setOpen((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; });
  const none = !tracks?.length;
  const span = hoursSpan(rows);
  const tabs = [{ key: 'names', label: 'الأسماء', n: ALL_TRACKS.length }, { key: 'cards', label: 'ما يصل كل مسار' }];
  const on = cards ? 'cards' : 'names';
  const rest = restAr(t);
  const sub = none && !cards ? (tracks ? 'تظهر الخريطة حين تُضاف المسارات إلى القاعدة.' : 'حدّث الصفحة لقراءتها من جديد.')
    : t && <>{t.pending > 0 && <em>{waitAr(t.pending, mine)}</em>}{!cards && rest && (t.pending > 0 ? `، و${rest}` : rest)}</>;
  // بطاقات المسارات من ملفات المحتوى، فتبقى جملتها ورسمها وإن خلت القاعدة أو لم تصل قائمتها
  const say = cards ? `من ${hoursAr(span.lo)} إلى ${span.hi}، بحسب المسار`
    : none ? (tracks ? 'لا مسارات في القاعدة بعد' : 'لم تصل قائمة المسارات') : sayTracks(t, ALL_TRACKS.length);
  const figure = cards ? <HoursChart rows={rows} open={open} /> : none ? null : <TracksMap cols={cols} stats={stats} mine={mine} onOpen={onOpen} />;
  return (
    <>
      <Stage title={`المسارات الـ${ALL_TRACKS.length}`} className={cards ? 'trk-hours' : 'trk-home'} low={!cards} aria="trk" tabs={tabs} on={on} onTab={(k) => onOpen(k === 'cards' ? CARDS_ROUTE : null)}
        say={say} sub={sub} fig={figure}
        act={!none && t?.pending > 0 ? <a className="stg-go" href={WAITING}>{mine ? 'راجع' : 'اعرض'} قائمة الاعتماد</a> : null} />
      <StagePage className="trk-pg">
        <div role="tabpanel" id={`trk-panel-${on}`} aria-labelledby={`trk-tab-${on}`}>
          {cards ? <TrackCards rows={rows} catalog={catalog} open={open} onToggle={toggle} onOpen={onOpen} /> : !none && <Index cols={cols} mine={mine} onOpen={onOpen} />}
        </div>
      </StagePage>
    </>
  );
}

export default function Tracks({ catalog, reload, canWrite, trackKey: open, onOpen, onPerson }) {
  if (open && open !== CARDS_ROUTE) return <Track key={open} k={open} catalog={catalog} canWrite={canWrite} onBack={() => onOpen(null)} onPerson={onPerson} onSaved={reload} />;
  return <Home catalog={catalog} cards={open === CARDS_ROUTE} canWrite={canWrite} onOpen={onOpen} />;
}
