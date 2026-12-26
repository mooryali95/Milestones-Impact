// ════════════════════════════════════════════════════════════════
// الخبراء: مشهد الصفحة، وسطر كل خبير، واللجان والتغطية (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
// كل خبير سطر يجيب أربعة أسئلة: من هو، وكم يحمل من طاقته، ومن يخدم الآن، وما تقييمه. والقواعد في expert-rows.js.
import React from 'react';
import { Stage } from '../Stage.jsx';
import { LoadError } from '../ui.jsx';
import { BACKLOG_AR, COMMITTEE_STATE, countAr, EXPERT_ROLE_AR, EXPERT_STATUS } from '../../../supabase/functions/leaders-api/labels.js';
import { committeeApplication, committeeApplicationAr, CONTENT_TRACK_AR, contentOnly } from '../../../supabase/functions/leaders-api/committees.js';
import { agoAr, backlogLine, expertsSay, hoursAr, isOver, lateWork, loadLine, loadOf, peopleAr, serviceLine } from '../expert-rows.js';
import '../experts.css';

const joinAr = (parts) => parts.filter(Boolean).map((p, i) => <React.Fragment key={i}>{i > 0 && '، '}{p}</React.Fragment>);

/** الفعل الذهبي واحد: من بقي بلا خبير أولًا، ثم طلبات الانضمام، ثم الدعوة. والباقي سطر تحت الجملة يفتح مكانه */
export function ExpertHead({ d, attention, reqsReady, reqsFailed, backlog, tabs, on, onTab, onOver, onLate, onAdd, links }) {
  if (!d) return <Stage title="الخبراء" busy say="نقرأ الخبراء" />;
  // تعذّر قائمة الخبراء لا يغلق بقية الصفحة: التبويبات وطلبات الإسناد ودعوة خبير تبقى
  const experts = d.success ? d.experts : [];
  const working = experts.filter((e) => e.status === 'active' && !contentOnly(e));
  const applied = experts.filter((e) => e.status === 'applied').length;
  const over = working.filter(isOver).length, late = lateWork(backlog?.experts);
  const link = (text, onClick, bad = true) => <button type="button" className={`stg-in-link${bad ? ' is-late' : ''}`} onClick={onClick}>{text}</button>;
  const lines = [
    attention > 0 && link(countAr(attention, 'طلب إسناد يحتاج تدخلك', 'طلبا إسناد يحتاجان تدخلك', 'طلبات إسناد تحتاج تدخلك', 'طلب إسناد يحتاج تدخلك'), () => onTab('requests')),
    !attention && applied > 0 && link(countAr(applied, 'طلب انضمام ينتظرك', 'طلبا انضمام ينتظرانك', 'طلبات انضمام تنتظرك', 'طلب انضمام ينتظرك'), () => onTab('applied'), false),
    reqsFailed && link('تعذّرت قراءة طلبات الإسناد', () => onTab('requests')),
    working.some((e) => !e.load) && 'تعذّرت قراءة حِمل الخبراء',
    d.success && backlog && !backlog.success && link('تعذّرت قراءة ما ينتظر الخبراء', onLate),
    over > 0 && link(countAr(over, 'خبير واحد فوق طاقته', 'خبيران فوق طاقتهما', 'خبراء فوق طاقتهم', 'خبيرًا فوق طاقتهم'), onOver),
    late > 0 && link(countAr(late, 'عمل متأخر عند خبير', 'عملان متأخران عند الخبراء', 'أعمال متأخرة عند الخبراء', 'عملًا متأخرًا عند الخبراء'), onLate),
  ].filter(Boolean);
  // «لا شيء يحتاج تدخلك» بعد أن تُقرأ المصادر كلها، لا قبلها
  const calm = !d.success ? null : reqsReady && backlog ? 'لا شيء يحتاج تدخلك' : 'نقرأ ما يحتاج تدخلك';
  const act = attention > 0 && on !== 'requests' ? ['راجع طلبات الإسناد', () => onTab('requests')]
    : applied > 0 && on !== 'applied' ? ['راجع طلبات الانضمام', () => onTab('applied')]
      : onAdd && !applied && !attention ? ['ادعُ خبيرًا', onAdd] : null;
  return (
    <Stage low title="الخبراء" className="xpt" aria="ex" links={links} say={d.success ? expertsSay(working.length, d.serving) : 'تعذّرت قراءة الخبراء'}
      sub={lines.length > 0 ? joinAr(lines) : calm}
      act={act && <button type="button" className="stg-go" onClick={act[1]}>{act[0]}</button>}
      tabs={tabs} on={on} onTab={onTab} tabsLabel="أقسام الخبراء" />
  );
}

// شريط الحِمل: الداكن ما يحمله، والعلامة الذهبية طاقته، والأحمر ما زاد عليها. scale: أعلى قيمة في القائمة، فتُقارن الأسطر بالعين
function LoadBar({ l, scale }) {
  const pc = (n) => `${Math.min(100, (n / scale) * 100)}%`;
  return (
    <span className="xn-bar" aria-hidden="true">
      <i style={{ width: pc(l.used - l.over) }} />
      {l.over > 0 && <i className="is-over" style={{ width: pc(l.over) }} />}
      {l.known && <b style={{ insetInlineStart: pc(l.hours) }} />}
    </span>
  );
}

function Work({ e, b, scale }) {
  const l = loadOf(e), line = loadLine(l), wait = backlogLine(b);
  return (
    <div className="xn-load">
      {l && <LoadBar l={l} scale={scale} />}
      <p>{joinAr([line.text, line.gap && <span key="g" className="xn-gap">لم تُحدد طاقته</span>, line.bad && <span key="b" className="stg-late">{line.bad}</span>])}</p>
      {wait && <p>{joinAr([wait.text, wait.late && <span key="l" className="stg-late">{wait.late}</span>])}</p>}
    </div>
  );
}

// من لا يعمل الآن: حاله بجملة بدل شريط الحِمل، وما بقي عنده من عمل يبقى ظاهرًا
function Standing({ e, b }) {
  const wait = backlogLine(b);
  const say = e.status === 'applied' ? `قدّم طلبه ${agoAr(e.created_at)}` : e.status === 'invited' ? `دُعي ${agoAr(e.created_at)}، ولم يُعتمد بعد`
    : e.status === 'active' ? 'لا يخدم في الرحلة' : EXPERT_STATUS[e.status];
  return (
    <div className="xn-load">
      <p className="xn-say" data-status={e.status}>{say}</p>
      {e.status === 'applied' && committeeApplication(e) && <p>{CONTENT_TRACK_AR}: {committeeApplicationAr(e).replace(' · ', '، ')}</p>}
      {wait && <p>{joinAr([wait.text, wait.late && <span key="l" className="stg-late">{wait.late}</span>])}</p>}
    </div>
  );
}

const Num = ({ n, label, hint }) => <p className="xn-n" title={hint}><b><bdi dir="ltr">{n}</bdi></b>{label}</p>;

export function ExpertRows({ rows, backlog, onOpen, sort, ratingsFailed }) {
  const scale = Math.max(1, ...rows.map((e) => { const l = loadOf(e); return l ? Math.max(l.used, l.hours) : 0; }));
  return (
    <ul className="stg-rows xn-rows" role="list" aria-label="الخبراء" data-testid="expert-rows">
      {rows.map((e) => {
        const working = e.status === 'active' && !contentOnly(e), l = loadOf(e), given = e.stats?.hours || 0;
        return (
          <li key={e.id} data-expert={e.id}>
            <div className="stg-n">
              <button type="button" className="stg-open" onClick={() => onOpen(e.id)}>{e.full_name}</button>
              {e.title && <small>{e.title}</small>}
              {(serviceLine(e) || !e.title) && <small>{serviceLine(e) || e.email}</small>}
            </div>
            {working ? <Work e={e} b={backlog[e.id]} scale={scale} /> : <Standing e={e} b={backlog[e.id]} />}
            {/* الترتيب بالساعات المقدّمة يُظهر رقمها، فلا يُرتَّب بما لا يُرى */}
            {working && sort === '-given' ? <Num n={given} label="ساعة قدّمها" />
              : working && l ? <Num n={l.people} label={peopleAr(l.people)} hint="من يخدمهم الآن" /> : <span className="xn-n" />}
            {e.rating ? <Num n={e.rating.avg} label="التقييم" hint={`من 5، ${countAr(e.rating.count, 'تقييم واحد', 'تقييمان', 'تقييمات', 'تقييمًا')}`} /> : <span className="xn-n">{working && <small>{ratingsFailed ? 'تعذّرت قراءة تقييمه' : 'لم يُقيَّم'}</small>}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** تعذّر قراءة ما ينتظر الخبراء: يُقال، فلا يُظن أن لا شيء ينتظر */
export const BacklogFailed = ({ d, onRetry }) => (d && !d.success ? <LoadError message={d.message || BACKLOG_AR.failed} onRetry={onRetry} /> : null);

/** اللجان بأعضائها وما ينقصها، ثم كم خبيرًا يعمل في كل دور، ثم الساعات. من السجل نفسه (committees.js) */
export function Coverage({ d, canWrite, onAdd, onOpen, onRole, onNoCapacity }) {
  const working = d.experts.filter((e) => e.status === 'active');
  const titleOf = Object.fromEntries(d.experts.map((e) => [e.id, e.title]));
  const given = Math.round(d.experts.reduce((a, e) => a + (e.stats?.hours || 0), 0) * 10) / 10;
  const open = working.reduce((a, e) => a + (Number(e.weekly_hours) || 0), 0);
  const blank = working.filter((e) => !contentOnly(e) && (e.weekly_hours == null || e.weekly_hours === '')).length;
  return (
    <div className="xn-cover">
      {(d.committees || []).map((c) => (
        <section key={c.key} className="xn-com" aria-labelledby={`xn-com-${c.key}`}>
          <div className="stg-h"><h2 id={`xn-com-${c.key}`}>{c.title}</h2>
            <p className={c.ready ? 'stg-m' : 'stg-late'}>{c.ready ? COMMITTEE_STATE.ready : c.gaps.join('، ')}</p></div>
          {c.members.length > 0 && (
            <ul className="stg-rows xn-mem">{c.members.map((m) => (
              <li key={m.id}><div className="stg-n"><button type="button" className="stg-open" onClick={() => onOpen(m.id)}>{m.name}</button>{titleOf[m.id] && <small>{titleOf[m.id]}</small>}</div></li>
            ))}</ul>
          )}
          {canWrite && <button type="button" className="stg-act" onClick={() => onAdd(c.key)}>أضف عضوًا</button>}
        </section>
      ))}
      <section className="xn-roles" aria-labelledby="xn-roles-h">
        <h2 id="xn-roles-h">من يعمل في كل دور</h2>
        <ul className="stg-rows">{Object.entries(EXPERT_ROLE_AR).map(([k, [l, what]]) => {
          const n = working.filter((e) => (e.roles || []).includes(k)).length;
          return <li key={k}><p className="stg-v">{n}</p><div className="stg-n">{n > 0 ? <button type="button" className="stg-open" onClick={() => onRole(k)}>{l}</button> : l}<small>{what}</small></div>{n === 0 && <p className="stg-late">لا أحد</p>}</li>;
        })}</ul>
        <p className="xn-hours">{given > 0 ? `قدّم الخبراء ${hoursAr(given)} حتى الآن` : 'لم تُقدَّم ساعات بعد'}{open > 0 && `، والمتاح منهم ${hoursAr(open)} في الأسبوع`}.
          {blank > 0 && <> <button type="button" className="stg-act" onClick={onNoCapacity}>{countAr(blank, 'خبير واحد لم تُحدد طاقته', 'خبيران لم تُحدد طاقتهما', 'خبراء لم تُحدد طاقتهم', 'خبيرًا لم تُحدد طاقتهم')}</button></>}</p>
      </section>
    </div>
  );
}
