// ════════════════════════════════════════════════════════════════
// الشهادات: مشهد الصفحة، وسطر كل شهادة، ومن لم تصدر شهادته (التصميم الذي اعتمده المالك 2026-12-24)
// ════════════════════════════════════════════════════════════════
import React from 'react';
import { Stage } from '../Stage.jsx';
import { date } from '../leaders.js';
import { navigate } from '../route.js';
import { SITES } from '../../../supabase/functions/_shared/sites.js';
import { ADMIN_NAV_AR, countAr } from '../../../supabase/functions/leaders-api/labels.js';
import '../certs.css';

export const ST = { valid: ['سارية', 'ok'], suspended: ['معلّقة', 'warn'], revoked: ['ملغاة', 'bad'], replaced: ['مستبدلة', ''] };
export const verifyLink = (c) => `${SITES.leaders}/v/${c.serial}`;
const joinAr = (parts) => parts.filter(Boolean).map((p, i) => <React.Fragment key={i}>{i > 0 && '، '}{p}</React.Fragment>);

// المفتوح من الرابط: التبويب الصريح (?tab=)، ثم حالة شهادة (?view=) في سجلها، وإلا السارية
const SIDE = ['held', 'pages', 'model'];
export const certTab = ({ tab = '', view = '' } = {}) => (SIDE.includes(tab) ? tab : ['suspended', 'revoked', 'replaced', 'off'].includes(view) ? 'off' : 'valid');
export const inTab = (c, on) => (on === 'off' ? c.status !== 'valid' : c.status === 'valid');

const TABS = [['valid', 'سارية'], ['held', 'لم تصدر'], ['off', 'ملغاة ومستبدلة'], ['pages', 'صفحات القادة'], ['model', 'نموذج الشهادة']];

// بابها في رأس «الأثر والتحليل». وجملة الرأس عنصر لا نص، فلا يقرؤها العنوان اسم سجل (useRecordName)
const BACK = { label: ADMIN_NAV_AR.analytics, onClick: () => navigate({ ctx: 'leaders', tab: 'impact' }) };
/** الفعل الذهبي من حال الصفحة: ما لم يصدر أولًا، ثم صفحة لم تُراجع. ولا فعل حين لا شيء ينتظر */
export function CertHead({ st, checks, failed, held, enabled, pages, last, on, onTab, onOpen, links }) {
  // تعذّر السجل لا يحجب بقية الأقسام: لكل منها قراءته
  if (failed) return <Stage low title="الشهادات" back={BACK} className="crx" aria="ce" say={<>تعذّرت قراءة الشهادات</>} tabs={TABS.map(([key, label]) => ({ key, label }))} on={on} onTab={onTab} tabsLabel="أقسام الشهادات" />;
  if (!st) return <Stage title="الشهادات" back={BACK} busy say="نقرأ الشهادات" />;
  const naming = held.filter((h) => h.awaiting_name).length, ready = held.length - naming;
  const link = (key, text, to, bad = true) => <button key={key} type="button" className={`stg-in-link${bad ? ' is-late' : ''}`} onClick={() => onTab(to)}>{text}</button>;
  const lines = [
    enabled === false && link('off', 'الإصدار التلقائي متوقف', 'model'),
    ready > 0 && link('r', countAr(ready, 'شهادة لم تصدر واسم صاحبها مؤكد', 'شهادتان لم تصدرا واسما صاحبيهما مؤكدان', 'شهادات لم تصدر وأسماء أصحابها مؤكدة', 'شهادة لم تصدر وأسماء أصحابها مؤكدة'), 'held'),
    naming > 0 && link('n', countAr(naming, 'واحدة تنتظر تأكيد الاسم', 'اثنتان تنتظران تأكيد الاسم', 'تنتظر تأكيد الاسم', 'تنتظر تأكيد الاسم'), 'held', false),
    checks > 0 && countAr(checks, 'عملية تحقق واحدة من الشهادات', 'عمليتا تحقق من الشهادات', 'عمليات تحقق من الشهادات', 'عملية تحقق من الشهادات'),
  ].filter(Boolean);
  const act = held.length > 0 && on !== 'held' ? ['اعرض من لم تصدر شهادته', 'held'] : pages > 0 && on !== 'pages' && !held.length ? ['راجع صفحات القادة', 'pages'] : null;
  const n = { valid: st.valid, held: held.length || undefined, off: (st.revoked + st.replaced + (st.suspended || 0)) || undefined, pages: pages || undefined };
  return (
    <Stage title="الشهادات" back={BACK} className="crx" aria="ce" links={links}
      say={<>{st.valid ? countAr(st.valid, 'شهادة واحدة سارية', 'شهادتان ساريتان', 'شهادات سارية', 'شهادة سارية') : 'لا شهادة سارية بعد'}</>}
      sub={lines.length ? joinAr(lines) : 'تصدر الشهادة حين يُعتمد التقييم الختامي ويؤكد المشارك اسمه'}
      act={act && <button type="button" className="stg-go" onClick={() => onTab(act[1])}>{act[0]}</button>}
      fig={last && (
        <button type="button" className="crx-paper" onClick={() => onOpen(last)} aria-label={`اعرض أحدث شهادة: ${last.name_ar}`}>
          <span><small lang="en" dir="ltr">Milestone Impact</small><span>شهادة إتمام بنجاح</span><b>{last.name_ar}</b>{last.program_ar && <small>{last.program_ar}</small>}</span>
        </button>
      )}
      tabs={TABS.map(([key, label]) => ({ key, label, n: n[key], hint: key === 'pages' && pages ? `${pages} لم تُراجع` : undefined }))}
      on={on} onTab={onTab} tabsLabel="أقسام الشهادات" />
  );
}

// رقم الشهادة: سنتها صغيرة، ورمزها كبير، والنص المنسوخ رقمها كاملًا
function Serial({ v }) {
  const cut = String(v || '').lastIndexOf('-') + 1;
  return <p className="crx-no" dir="ltr"><small>{v.slice(0, cut)}</small><b>{v.slice(cut)}</b></p>;
}

export function CertRows({ rows, canWrite, onPerson, onOpen, onCopy, onReissue, onRevoke }) {
  return (
    <ul className="crx-rows" role="list" aria-label="الشهادات">
      {rows.map((c) => (
        <li key={c.id} data-cert={c.id}>
          <Serial v={c.serial} />
          <div className="stg-n">
            <button type="button" className="stg-open" onClick={() => onPerson(c.participant_id)}>{c.name_ar}</button>
            {c.name_en && <small dir="ltr" lang="en" className="crx-en">{c.name_en}</small>}
            <small>{joinAr([c.program_ar, c.org_name, <span key="d" className="crx-day">{date(c.issued_at)}</span>, c.is_test && <span key="t" title="حساب اختبار داخلي: خارج الإحصاءات">حساب اختبار</span>])}</small>
            {c.status !== 'valid' && <small className={c.status === 'revoked' ? 'stg-late' : ''}>{ST[c.status]?.[0] || c.status}{c.revoke_reason && `: ${c.revoke_reason}`}</small>}
          </div>
          <div className="crx-acts">
            <button type="button" className="stg-act" onClick={() => onOpen(c)}>اعرضها</button>
            <button type="button" className="stg-act quiet" onClick={() => onCopy(c)}>انسخ رابط التحقق</button>
            {canWrite && c.status === 'valid' && <>
              <button type="button" className="stg-act quiet" onClick={() => onReissue(c)}>أعد إصدارها</button>
              <button type="button" className="stg-act quiet" onClick={() => onRevoke(c)}>ألغِها</button>
            </>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** من اعتُمد تقييمه بنجاح ولا شهادة له: سببه، وطريق إصدارها لمن اسمه مؤكد */
export function HeldRows({ held, canWrite, enabled, busy, onPerson, onIssue }) {
  return (
    <section role="note" aria-label="لم تصدر شهاداتهم">
      <h2>اعتُمد تقييمهم الختامي بنجاح ولم تصدر شهاداتهم</h2>
      <ul className="stg-rows crx-held">{held.map((h) => (
        <li key={`${h.participant_id}|${h.program || ''}`}>
          <div className="stg-n"><button type="button" className="stg-open" onClick={() => onPerson?.(h.participant_id)}>{h.full_name}</button>{h.program && <small>{h.program}</small>}</div>
          <p className={h.awaiting_name ? 'stg-m' : 'stg-late'}>{h.awaiting_name ? 'ينتظر تأكيد اسمه' : 'لم تصدر شهادته'}</p>
          {canWrite && !h.awaiting_name ? <button type="button" className="stg-act" disabled={busy || !enabled} aria-label={`أصدر شهادة ${h.full_name}`} onClick={() => onIssue(h)}>أصدرها</button> : <span />}
        </li>
      ))}</ul>
      <p className="stg-note">{!enabled && 'الإصدار التلقائي متوقف، ففعّله من «نموذج الشهادة» أولًا. '}تصدر لمن ينتظر تأكيد اسمه حين يؤكده والإصدار مفعّل، ولغيره من زر «أصدرها» بقرار تقييمه المعتمد نفسه والإصدار مفعّل.</p>
    </section>
  );
}
