// ════════════════════════════════════════════════════════════════
// تبويب «الإعداد» في ملف الدفعة: ما ينقصها كبيرًا بفعله، ثم ما اكتمل بقيمته، ثم إعداداتها قائمتين (التصميم المعتمد 2026-12-27)
// ════════════════════════════════════════════════════════════════
// البنود نفسها من cohort-hub.js (setupView)، ونصوصها وأفعالها هناك. الذهبي واحد: أول ما ينقص الجاهزية وله فعل، ولمن يكتب وحده.
// والعمود الجانبي: رابط التسجيل، واتفاق التعلم، وتجربة الدفعة كمشارك (CohortDemo.jsx).
import React from 'react';
import { cohortStateAr } from '../methodology.js';
import { StagePage } from '../Stage.jsx';
import { doneLead, IDENT_AR, KIND_AR, OPEN_TO_ALL, setupLead, setupView, VIS_AR } from '../cohort-hub.js';
import { VERSION_LOCK_AR } from '../../../supabase/functions/leaders-api/labels.js';
import CohortDemo from './CohortDemo.jsx';
import '../cohort-setup.css';

// الكبير حتى ثلاثة، وما زاد صفوف
const BIG = 3;
const Dm = ({ full }) => <i className={`pg-dm ${full ? 'is-full' : 'is-empty'}`} aria-hidden="true" />;

function Missing({ list, gold, on }) {
  const act = (x) => x.fix && on[x.fix.run] && (
    <button type="button" className={x === gold ? 'stg-go' : 'stg-act'} aria-describedby={`su-t-${x.key}`} onClick={() => on[x.fix.run](x.item)}>{x.fix.label}</button>
  );
  const big = list.slice(0, BIG), rest = list.slice(BIG);
  return (
    <>
      <ul className="su-left" style={{ '--n': big.length }} data-testid="setup-missing">
        {big.map((x) => <li key={x.key} data-item={x.key}><Dm /><h3 id={`su-t-${x.key}`}>{x.title}</h3><p>{x.text}</p>{act(x)}</li>)}
      </ul>
      {rest.length > 0 && (
        <ul className="su-rest" aria-label="وبقي أيضًا" data-testid="setup-rest">
          {rest.map((x) => <li key={x.key} data-item={x.key}><Dm /><div><h3 id={`su-t-${x.key}`}>{x.title}</h3><p>{x.text}</p></div>{act(x)}</li>)}
        </ul>
      )}
    </>
  );
}

function Done({ list, on, can }) {
  return (
    <section className="stg-sec" aria-labelledby="su-done-h">
      <h2 id="su-done-h">{doneLead(list.length)}</h2>
      <ul className="su-done" data-testid="setup-done">
        {list.map((x) => {
          // «مثبّتة» تصف نسخة الدفعة، فتلي رقمها لا رقم الأحدث
          const body = <><span>{x.title}</span><b>{x.value}{x.locked && <span data-testid="version-locked">، {x.locked}</span>}</b>{x.note && <small>{x.note}</small>}</>;
          return (
            <li key={x.key} data-item={x.key}><Dm full />
              <div>
                {x.open && on[x.open] && can(x.open) ? <button type="button" className="su-open" onClick={() => on[x.open]()}>{body}</button> : <div className="su-open">{body}</div>}
                {x.upgrade && can('upgrade') && <button type="button" className="stg-act" onClick={() => on.upgrade()}>رقِّ النسخة</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// [الاسم، شرحه، ما يفتحه، للكاتب وحده]. الشرح مكتوب تحت الاسم لا تلميحًا، فيُقرأ باللمس، والاسم وحده اسم الزر لقارئ الشاشة
function Settings({ groups, canWrite }) {
  const shown = groups.map(([name, rows]) => [name, rows.filter(([, , fn, write]) => fn && (canWrite || !write))]).filter(([, rows]) => rows.length);
  if (!shown.length) return null;
  return (
    <section className="stg-sec" aria-labelledby="su-all-h">
      <h2 id="su-all-h">إعداداتها</h2>
      <div className="su-cols">
        {shown.map(([name, rows], g) => (
          <div key={name}><h3>{name}</h3>
            <ul>{rows.map(([t, hint, fn], i) => { const id = `su-set-${g}-${i}`; return (
              <li key={t}><button type="button" aria-labelledby={id} aria-describedby={`${id}-d`} onClick={() => fn()}><span><b id={id}>{t}</b><small id={`${id}-d`}>{hint}</small></span></button></li>
            ); })}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}

const gaveAr = (n, one, two, many) => (n === 1 ? one : n === 2 ? two : many);
function Side({ c, hub, canWrite, copy }) {
  const a = c.agreements && Number(c.agreements.of) > 0 ? c.agreements : null;
  return (
    <>
      <section aria-labelledby="su-link-h">
        <h2 id="su-link-h">{hub.link ? 'رابط التسجيل' : 'كيف يدخلونها'}</h2>
        {hub.link ? (
          <><p className="su-url" dir="ltr">{hub.link.replace(/^https:\/\//, '')}</p>
            <button type="button" className="stg-act" onClick={() => copy(hub.link, 'نُسخ رابط التسجيل')}>انسخه</button></>
        ) : <p className="stg-m">{KIND_AR[hub.kind]}</p>}
      </section>
      {/* أعداد الدفعة من admin.programs بلا نص من الاتفاق. تعذّر العد يخفي القسم فلا يظهر رقم خاطئ */}
      {a && (
        <section className="stg-sec" aria-labelledby="su-agr-h" data-testid="cohort-agreements">
          <h2 id="su-agr-h">اتفاق التعلم مع المدير</h2>
          <dl className="su-two">
            <div><dt>{gaveAr(a.submitted, 'سلّمه', 'سلّماه', 'سلّموه')} من {a.of}</dt><dd>{a.submitted}</dd></div>
            <div><dt>أكّده المدير</dt><dd>{a.confirmed}</dd></div>
          </dl>
        </section>
      )}
      {canWrite && <CohortDemo c={c} canWrite={canWrite} />}
    </>
  );
}

export default function CohortSetup({ c, hub, canWrite, on, orgName, progName, program, version, copy }) {
  const name = progName(c.program_id);
  const { missing, unchecked, done } = setupView(hub, c, { canWrite, name, program, version, state: cohortStateAr(c) });
  const can = (k) => canWrite || OPEN_TO_ALL.has(k);
  const gold = canWrite ? missing.find((x) => x.fix && !x.fix.soft && on[x.fix.run]) : null;
  const org = hub.kind === 'org';
  const groups = [
    ['لهذه الدفعة وحدها', [
      ['الأساسيات', 'الاسم والجهة والبرنامج والمدة والحالة، وبنود الرحلة وما يخفى منها وصيغها، والنسخة والمستويات', on.edit, true],
      [VIS_AR, 'ما يراه مستشار الدفعة والخبير المسند من مشاركيها', on.vis, true],
      [IDENT_AR, 'ما يظهر على وثيقة مبادرات هذه الدفعة', on.ident, true],
      // الأصل: التحديث الآمن يصل تلقائيًا (قرار المالك 2026-11-23)، وهذا خيار الدفعة أن تبقى على نسختها
      ...(c.program_version_id && c.status !== 'closed' && 'version_locked' in c ? [[c.version_locked ? VERSION_LOCK_AR.unlock : VERSION_LOCK_AR.lock, (c.version_locked ? VERSION_LOCK_AR.on : VERSION_LOCK_AR.off).replace(/\.$/, ''), on.lock, true]] : []),
    ]],
    [org ? 'من البرنامج والجهة' : 'من البرنامج', [
      ['رحلة البرنامج', `مراحل «${name}» ومتطلباته. ${c.program_version_id ? 'تعديلها مسودة لا تصل هذه الدفعة حتى تُنشر نسخة' : 'تعديلها يصل إلى هذه الدفعة فورًا لأنها غير مثبتة على نسخة'}`, on.journey, false],
      ['الشهادة', 'شهادة البرنامج، وتضيف الجهة شعارها فوقها', on.cert, true],
      ['التقييم الختامي', 'معايير الحكم على المشروع والاجتياز في البرنامج', on.final, true],
      ['وثيقة المبادرة', 'حد الجاهزية والتحسينات والراعي والفحوص المانعة والمهلة، ووقت كل مستوى', on.capstone, true],
      ...(org ? [['الجهة', `بيانات «${orgName(c.organization_id)}» ورابطها ومسؤولها وعقدها`, on.org, false]] : []),
    ]],
  ];
  return (
    <StagePage className="su" sideLabel="التسجيل والتجربة" side={<Side c={c} hub={hub} canWrite={canWrite} copy={copy} />}>
      <section aria-labelledby="su-lead">
        <h2 id="su-lead" className="su-lead">{setupLead(hub)}</h2>
        {missing.length > 0 && <Missing list={missing} gold={gold} on={on} />}
        {unchecked.map((x) => <p key={x.key} className="su-un" role="note">{hub.missing > 0 && <><b>{x.title}</b>: </>}{x.text}</p>)}
      </section>
      {done.length > 0 && <Done list={done} on={on} can={can} />}
      <Settings groups={groups} canWrite={canWrite} />
    </StagePage>
  );
}
