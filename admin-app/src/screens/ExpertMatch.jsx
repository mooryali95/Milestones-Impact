// ════════════════════════════════════════════════════════════════
// الإسناد: ترشيح الخبير الأنسب لمشارك، وقائمة طلبات الإسناد
// ════════════════════════════════════════════════════════════════
// الترتيب يُحسب في الخادم بأوزان MATCH_WEIGHTS (logic.js) وتُعرض هنا كما هي،
// والحالة من expert_requests وحدها. لا منطق ترشيح في الواجهة.
import { openFromList } from '../review-queue.js';
import { PERSON_QUEUE_AR } from '../../../supabase/functions/leaders-api/labels.js';
import React, { useCallback, useEffect, useState } from 'react';
import '../expert-match.css';
import { PickList } from '../Daily.jsx';
import { date, L } from '../leaders.js';
import { Empty, LoadError, Missing, NoMatch, Spinner, StatusChip, useUI } from '../ui.jsx';
import ExportButton from '../ExportButton.jsx';
import FilterBar, { useFilters } from '../FilterBar.jsx';
import { applyFilters, decodeState, isFiltered, presetCounts, sortRows } from '../filters.js';
import { countAr, DIM_AR, EXPERT_REQUEST_STATUS, EXPERT_REQUEST_STATUS_TONE, EXPERT_ROLE_AR, LEVEL_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { MATCH_WEIGHTS, OFFER_HOURS, OPEN_UNOFFERED_HOURS } from '../../../supabase/functions/leaders-api/logic.js';

const PART_AR = { fit: 'التخصص والمستوى', capacity: 'السعة المتاحة', quality: 'التقييم', context: 'القطاع', continuity: 'خدمه من قبل' };
const LIVE = ['open', 'offered', 'accepted'];
const roleAr = (r) => EXPERT_ROLE_AR[r]?.[0] || r;
const ReqChip = ({ status }) => <StatusChip status={status} labels={EXPERT_REQUEST_STATUS} tones={EXPERT_REQUEST_STATUS_TONE} />;

// تفصيل النقاط بأسمائها وأعدادها، خلف «لماذا» في سطر المرشح
const Breakdown = ({ id, parts }) => (
  <dl className="xm-why" id={id} aria-label="تفصيل النقاط">{Object.entries(MATCH_WEIGHTS).map(([k, max]) => {
    const v = parts?.[k] || 0;
    return <div key={k}><dt>{PART_AR[k]}</dt><dd>{v} من {max}</dd><i aria-hidden="true"><u style={{ inlineSize: `${(v / max) * 100}%` }} /></i></div>;
  })}</dl>
);

// في ملف المشارك: طلبات الإسناد القائمة، ومعاينة الترشيح، والإسناد
export function ExpertAssign({ participantId, canWrite }) {
  const { toast, confirm, prompt } = useUI();
  const [reqs, setReqs] = useState(null);
  const [role, setRole] = useState('coach');
  const [dim, setDim] = useState('');
  const [m, setM] = useState(null);
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(null);   // المرشح المفتوح تفصيل نقاطه
  const loadReqs = useCallback(async () => {
    const r = await L('admin.expert-requests', { participant_id: participantId });
    // التصفية هنا تبقى حارسًا إن رد خادم أقدم بطلبات الجميع
    setReqs((r.requests || []).filter((x) => x.participant_id === participantId));
  }, [participantId]);
  useEffect(() => { loadReqs(); }, [loadReqs]);
  useEffect(() => { setM(null); }, [role, dim]);

  const preview = async () => { setM('loading'); setM(await L('admin.expert-match', { participant_id: participantId, role, dimension: dim || null })); };
  const assign = async (e, first) => {
    let reason = null;
    if (e && !first) {
      reason = await prompt(`لماذا ${e.full_name} وليس الأول في الترشيح؟ يُسجّل السبب.`, '', { ok: 'إسناد' });
      if (!reason?.trim()) return;
    } else if (!(await confirm(e ? `عرض الطلب على ${e.full_name}؟ لديه ${OFFER_HOURS} ساعة ليقبل، (أو ما ضُبط في الإعدادات)، ثم ينتقل للتالي.` : `إسناد ${roleAr(role)} للأنسب تلقائيًا؟`, { ok: e ? 'اعرض الطلب' : 'أسند' }))) return;
    setBusy(true);
    const r = await L('admin.expert-assign', { participant_id: participantId, role, dimension: dim || null, ...(e ? { expert_id: e.id, reason } : {}) });
    setBusy(false);
    toast(r.success ? (r.status === 'offered' ? 'عُرض الطلب على الخبير، وتصله رسالة' : 'لا خبير متاح الآن، وأُبلغت الإدارة') : r.message, !r.success && 'error');
    if (r.success) { setM(null); loadReqs(); }
  };
  const live = (reqs || []).filter((x) => LIVE.includes(x.status));
  const taken = new Set(live.map((x) => x.role));

  const listed = m !== 'loading' && !!m?.success && m.candidates.length > 0;

  return (
    <section className="la-card xm">
      <h3>الخبراء المسندون</h3>
      {!reqs ? <Spinner /> : reqs.length ? (
        <ul className="xm-list">{reqs.map((x) => (
          <li key={x.id} className="xm-req">
            <div className="xm-who"><b>{x.experts?.full_name || roleAr(x.role)}</b><small>{[x.experts?.full_name && roleAr(x.role), x.dimension && DIM_AR[x.dimension]].filter(Boolean).join('، ')}</small></div>
            <ReqChip status={x.status} />
            <small className="xm-when">{[x.status === 'offered' && x.expires_at && `حتى ${date(x.expires_at)}`, x.tried?.length > 0 && `اعتذر أو فات ${x.tried.length}`, date(x.created_at)].filter(Boolean).join('، ')}</small>
          </li>
        ))}</ul>
      ) : <p className="stg-m">لم يُسند إليه خبير بعد.</p>}

      {canWrite && (
        <div className="xm-new">
          <div className="xm-ask">
            <PickList label="الدور المطلوب" value={role} onChange={setRole}>
              {Object.entries(EXPERT_ROLE_AR).map(([k, [l]]) => <option key={k} value={k} disabled={taken.has(k)}>{l}{taken.has(k) ? ' (قائم)' : ''}</option>)}
            </PickList>
            <PickList label="البُعد" value={dim} onChange={setDim}>
              <option value="">أي بُعد</option>{Object.entries(DIM_AR).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </PickList>
            {!listed && <>
              <button type="button" className="stg-act" onClick={preview} disabled={m === 'loading' || taken.has(role)}>اعرض الترشيح</button>
              <button type="button" className="stg-act" onClick={() => assign(null, true)} disabled={busy || taken.has(role)}>أسند للأنسب</button>
            </>}
          </div>
          {m === 'loading' ? <Spinner /> : m && !m.success ? <div className="la-err" role="alert">{m.message}</div> : m && <>
            <p className="stg-m">{['المطلوب: ' + roleAr(m.need.role), m.need.dimension && DIM_AR[m.need.dimension], m.need.level && `مستوى ${LEVEL_AR[m.need.level]}`, m.need.sector && `قطاع ${m.need.sector}`].filter(Boolean).join('، ')}</p>
            {!m.candidates.length ? <p className="la-empty-note" role="status">لا خبير نشط بهذا الدور وبطاقة متاحة. أضف خبيرًا أو فعّل أحدهم.</p> : (
              <ol className="xm-list" aria-label="الخبراء المرشحون">{m.candidates.map((e, i) => (
                <li key={e.id} className="xm-cand">
                  <span className="xm-score" title={`المطابقة ${e.match.total} من 100`}><b>{e.match.total}</b><small>من 100</small></span>
                  <div className="xm-who"><b>{e.full_name}</b>{' '}{i === 0 && <em>الأنسب</em>}
                    <small>{[e.title, e.served && 'خدمه من قبل', `حِمله ${e.load.requests + e.load.upcoming} من ${e.weekly_hours ?? 0} ساعة`].filter(Boolean).join('، ')}</small></div>
                  <div className="xm-do">
                    <button type="button" className="stg-act quiet" aria-expanded={why === e.id} aria-controls={`xm-why-${e.id}`} aria-label={`لماذا ${e.full_name}`} onClick={() => setWhy(why === e.id ? null : e.id)}>لماذا</button>
                    <button type="button" className="stg-act" disabled={busy} aria-label={`أسند إلى ${e.full_name}`} onClick={() => assign(e, i === 0)}>أسند</button>
                  </div>
                  {why === e.id && <Breakdown id={`xm-why-${e.id}`} parts={e.match.parts} />}
                </li>
              ))}</ol>
            )}
          </>}
        </div>
      )}
    </section>
  );
}

// «يحتاج تدخلًا»: ما لا يتحرك وحده. الطلب بلا خبير دائمًا، والمعروض الذي تقترب مهلته أو فاتت قبل أن يمر عليه
// الخادم، والمقبول الذي طال بلا إغلاق، والمفتوح الذي لم يُعرض على أحد بعد مهلته. الترتيب بالأولوية نفسها (تحليل لوحة الإدارة 2026-11-15)
// openHours من OPEN_UNOFFERED_HOURS (كان يومًا): الطلب المفتوح يُعرض آليًا خلال دقائق ويكمله مرور الساعة، فما بقي بعدها
// تعذّر عرضه. والحد نفسه يُظهره في «ينتظرني» (expert_unoffered)، فلا يقود بند الصندوق إلى عرض لا يظهر فيه طلبه
const HOUR = 36e5;
export const ATTENTION = { offerHours: 6, openHours: OPEN_UNOFFERED_HOURS, acceptedDays: 30 };
const ageH = (iso, now) => (iso ? (now - Date.parse(iso)) / HOUR : 0);
export function attentionRank(x, now = Date.now()) {
  if (x.status === 'unmatched') return 0;
  if (x.status === 'offered' && x.expires_at && Date.parse(x.expires_at) - now <= ATTENTION.offerHours * HOUR) return 1;
  if (x.status === 'open' && ageH(x.created_at, now) >= ATTENTION.openHours) return 2;
  if (x.status === 'accepted' && ageH(x.accepted_at || x.created_at, now) >= ATTENTION.acceptedDays * 24) return 3;
  return null;
}
export const needsAttention = (x, now = Date.now()) => attentionRank(x, now) != null;
// سبب ظهور الطلب في «يحتاج تدخلًا» بكلام المالك، فلا يبدو كصف سليم. الرتبة من attentionRank نفسها
const hoursAr = (n) => countAr(n, 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
const daysAr = (n) => countAr(n, 'يوم', 'يومين', 'أيام', 'يومًا');
export function attentionReason(x, now = Date.now()) {
  const r = attentionRank(x, now);
  if (r === 0) return 'لم يُطابق خبير بعد';
  if (r === 1) {
    const left = (Date.parse(x.expires_at) - now) / HOUR;
    return left <= 0 ? 'فاتت مهلة العرض' : left < 1 ? 'تنتهي مهلة العرض خلال أقل من ساعة' : `تنتهي مهلة العرض خلال ${hoursAr(Math.floor(left))}`;
  }
  if (r === 2) {
    const h = ageH(x.created_at, now);
    return `مفتوح منذ ${h < 48 ? hoursAr(Math.floor(h)) : daysAr(Math.floor(h / 24))} بلا عرض`;
  }
  if (r === 3) return `مقبول منذ ${daysAr(Math.floor(ageH(x.accepted_at || x.created_at, now) / 24))} بلا إغلاق`;
  return '';
}
// الأولى بالتدخل أولًا، وفي الرتبة الواحدة الأقدم أولًا (والمعروض: الأقرب انتهاءً)
export function byAttention(list, now = Date.now()) {
  const key = (x) => (x.status === 'offered' ? x.expires_at : x.status === 'accepted' ? (x.accepted_at || x.created_at) : x.created_at) || '';
  return [...list].sort((a, b) => (attentionRank(a, now) ?? 9) - (attentionRank(b, now) ?? 9) || String(key(a)).localeCompare(String(key(b))));
}

// في تبويب الخبراء: كل طلبات الإسناد بحالاتها، والإلغاء وإعادة المحاولة
export const REQ_PRESETS = [
  { key: 'attention', label: 'يحتاج تدخلًا', test: needsAttention, main: true },
  { key: 'live', label: 'قائمة', test: (x) => LIVE.includes(x.status), main: true },
  { key: 'offered', label: 'بانتظار رد الخبير', test: (x) => x.status === 'offered', main: true },
  { key: 'unmatched', label: 'بلا خبير', test: (x) => x.status === 'unmatched', main: true },
];
const REQ_FIELDS = [{ key: 'role', label: 'الخدمات', get: (x) => x.role, options: Object.entries(EXPERT_ROLE_AR).map(([k, [l]]) => [k, l]) }];
const REQ_COLS = [
  { key: 'who', label: 'المشارك', width: 26, get: (x) => x.participants?.full_name }, { key: 'email', label: 'البريد', width: 30, get: (x) => x.participants?.email, sensitive: true, contact: true },
  { key: 'role', label: 'الخدمة', width: 18, get: (x) => roleAr(x.role) }, { key: 'dim', label: 'البُعد', width: 14, get: (x) => DIM_AR[x.dimension] },
  { key: 'expert', label: 'الخبير', width: 26, get: (x) => x.experts?.full_name }, { key: 'score', label: 'درجة المطابقة', width: 12, get: (x) => x.score },
  { key: 'status', label: 'الحالة', width: 18, get: (x) => EXPERT_REQUEST_STATUS[x.status] }, { key: 'manual', label: 'سبب الإسناد اليدوي', width: 30, get: (x) => x.manual_reason },
  { key: 'at', label: 'التاريخ', width: 16, get: (x) => date(x.created_at) },
];
const REQ_SORT_OPTIONS = [['', 'الأولى بالتدخل'], ['who', 'المشارك'], ['role', 'الخدمة'], ['expert', 'الخبير'], ['status', 'الحالة']];
const REQ_SORTS = { who: (x) => x.participants?.full_name, role: (x) => roleAr(x.role), expert: (x) => x.experts?.full_name, status: (x) => EXPERT_REQUEST_STATUS[x.status] };
// عرض اللوحة الذي جاء به الرابط (?view=attention من «ينتظرني»)، وإلا لا شيء. عرض شبكة الخبراء لا يُؤخذ هنا
export const requestView = (qs) => {
  const v = decodeState(qs, ['view']).view;
  return REQ_PRESETS.some((p) => p.key === v) ? v : '';
};
// عدد ما يحتاج تدخلًا (لعنوان تبويب الطلبات في شاشة الخبراء)
export const attentionCount = (list, now = Date.now()) => (list || []).filter((x) => needsAttention(x, now)).length;
// data/onReload: حين تحمّل شاشة الخبراء الطلبات نفسها (لعنوان التبويب وافتراضه)، فلا تُطلب مرتين. وبدونهما تحمّلها اللوحة
export function RequestsBoard({ canWrite, onPerson, view = '', data = undefined, onReload = null }) {
  const { toast, prompt } = useUI();
  const [own, setOwn] = useState(null);
  const lifted = data !== undefined;
  const d = lifted ? data : own;
  // داخل شاشة الخبراء ولها شريطها وعنوانها، فحالة هذا الشريط لا تُكتب في العنوان (url: false).
  // الافتراضي «يحتاج تدخلًا»، والعرض الوارد من رابط يغلب ما تُرك آخر مرة ويُحترم ولو كان فارغًا.
  // وإن لم يأت العرض من رابط ولا مما تُرك ولا من اختيار صريح وكان «يحتاج تدخلًا» فارغًا، تختار firstNonEmpty
  // أول عرض فيه طلبات (المرحلة 16)، ولا يُكتب ذلك في شيء
  const nowRef = Date.now();
  const autoCounts = d?.success ? presetCounts(d.requests, REQ_PRESETS, nowRef) : {};
  const [f, setF, clearF, replaceF, picked] = useFilters(['q', 'view', 'role', 'sort'], view ? { view } : {}, { scope: 'expert-requests', defaults: { view: 'attention' }, url: false, autoView: { presets: REQ_PRESETS, counts: autoCounts } });
  const load = useCallback(async () => { if (lifted) { if (onReload) await onReload(); } else setOwn(await L('admin.expert-requests')); }, [lifted, onReload]);
  useEffect(() => { if (!lifted) load(); }, [load, lifted]);
  if (!d) return <Spinner />;
  if (!d.success) return <LoadError message={d.message || 'تعذّرت قراءة طلبات الإسناد'} onRetry={load} />;
  const all = d.requests;
  const now = Date.now();
  const hit = applyFilters(all, { fields: REQ_FIELDS, presets: REQ_PRESETS, text: (x) => [x.participants?.full_name, x.participants?.email, x.experts?.full_name].join(' ') }, f, now);
  const rows = f.sort ? sortRows(hit, REQ_SORTS, f.sort) : f.view === 'attention' ? byAttention(hit, now) : hit;
  // لا شيء يحتاج تدخلًا وليس غير العرض مفعّلًا: خبر طيب لا «لا نتائج»
  const calm = f.view === 'attention' && !isFiltered({ ...f, view: '', sort: '' });
  const act = async (action, x, ok) => {
    const reason = action.endsWith('cancel') ? await prompt('سبب الإلغاء؟', '', { danger: true, ok: 'إلغاء الطلب' }) : '';
    if (action.endsWith('cancel') && !reason?.trim()) return;
    const r = await L(action, { id: x.id, reason });
    // النتيجة الحقيقية لا «أُعيدت» في كل حال: قد تنتهي المحاولة فورًا بلا خبير متاح
    toast(!r.success ? r.message : r.status === 'offered' ? `عُرض على ${r.expert_name || 'خبير'} حتى ${date(r.expires_at)}` : r.status === 'unmatched' ? 'لا خبير متاح: كل من يطابق اعتذر. استعمل «غيّر الخبير»' : ok, (!r.success || r.status === 'unmatched') && 'error');
    if (r.success) load();
  };
  return (
    <section className="xm-board" aria-label="طلبات الإسناد">
      <FilterBar scope="expert-requests" calm state={f} set={setF} clear={clearF} replace={replaceF} fields={REQ_FIELDS} presets={REQ_PRESETS} counts={presetCounts(all, REQ_PRESETS, now)} sorts={REQ_SORT_OPTIONS}
        shown={rows.length} total={all.length} noun="طلب" placeholder="ابحث بالمشارك أو الخبير" capped={d.capped ? { limit: d.limit } : null}
        auto={picked} autoNote={picked?.from === 'attention' ? 'لا شيء يحتاج تدخلك الآن' : ''} quiet={f.view === 'attention' || picked ? ['view'] : []}
        tools={all.length > 0 && <ExportButton scope="expert-requests" label="تصدير الطلبات" meta={{ kind: 'REQ', title: 'طلبات إسناد الخبراء', sheet: 'الطلبات', file: 'Expert-Requests' }} columns={REQ_COLS} all={all} filtered={rows} noun="طلب" />} />
      {!rows.length ? (all.length ? (calm ? <Empty compact title="لا طلب يحتاج تدخلًا الآن" hint="كل طلب قائم معروض على خبير بمهلة ممتدة أو جارٍ في وقته. اختر «قائمة» لترى الطلبات الجارية." /> : <NoMatch what="طلبات" />) : <Empty compact title="لا طلبات إسناد بعد" hint="أسند خبيرًا من ملف أي مشارك، ويظهر طلبه هنا بحالته." />) : (
        <ul className="stg-rows xm-rows" role="list" aria-label="طلبات الإسناد">{rows.map((x) => {
          const why = attentionReason(x, now);
          return (
            <li key={x.id} data-request={x.id}>
              <div className="stg-n"><button type="button" className="stg-open" onClick={() => { openFromList(x.participant_id, { ids: rows.map((y) => y.participant_id), label: PERSON_QUEUE_AR.requests }); onPerson(x.participant_id); }}>{x.participants?.full_name || 'مشارك'}</button>
                <small>يطلب {roleAr(x.role)}{x.dimension ? ` في ${DIM_AR[x.dimension]}` : ''}</small></div>
              <div className="xm-now">
                {/* بلا خبير مطابق: الحالة هي السبب، فتُقال مرة واحدة بلون التنبيه */}
                <p className={x.status === 'unmatched' ? 'stg-late' : undefined}>{x.experts?.full_name ? <>{EXPERT_REQUEST_STATUS[x.status]}: <b>{x.experts.full_name}</b></> : <>{EXPERT_REQUEST_STATUS[x.status]}{!['open', 'unmatched'].includes(x.status) && <>، <Missing reason="لم يُسنَد خبير" /></>}</>}</p>
                {why && x.status !== 'unmatched' ? <p className="stg-late">{why}</p> : x.status === 'offered' && <p className="stg-m">حتى {date(x.expires_at)}</p>}
                {(x.score != null || x.manual_reason) && <p className="stg-m">{[x.score != null && `مطابقة ${x.score} من 100`, x.manual_reason && `أُسند يدويًا: ${x.manual_reason}`].filter(Boolean).join('، ')}</p>}
              </div>
              {canWrite && <div className="xm-acts">
                {x.status === 'unmatched' && <button type="button" className="stg-act" onClick={() => act('admin.expert-request-retry', x, 'أُعيدت المحاولة')}>أعد المحاولة</button>}
                {x.status === 'accepted' && <button type="button" className="stg-act" onClick={() => act('admin.expert-request-complete', x, 'أُغلق الطلب')}>اكتملت الخدمة</button>}
                {['open', 'offered', 'unmatched'].includes(x.status) && <Reassign x={x} onDone={load} />}
                {LIVE.includes(x.status) && <button type="button" className="stg-act quiet" onClick={() => act('admin.expert-request-cancel', x, 'أُلغي الطلب')}>إلغاء</button>}
              </div>}
            </li>
          );
        })}</ul>
      )}
    </section>
  );
}

// «غيّر الخبير» (قرار المالك 2026-11-22): كل الخبراء المعتمدين، المطابقون بنسبتهم ثم من خارج الترشيح بسببه،
// وسبب مكتوب. يُلغى العرض الحالي ويُعرض على المختار فورًا بمهلته، والتغيير مسجّل في السجل
function Reassign({ x, onDone }) {
  const { toast } = useUI();
  const [open, setOpen] = useState(false);
  const [opts, setOpts] = useState(null);
  const [pick, setPick] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const show = async () => {
    setOpen(true);
    if (!opts) { const r = await L('admin.expert-reassign-options', { id: x.id }); setOpts(r.success ? r.options : []); if (!r.success) toast(r.message, 'error'); }
  };
  if (!open) return <button type="button" className="stg-act" onClick={show}>غيّر الخبير</button>;
  const save = async () => {
    setBusy(true);
    const r = await L('admin.expert-reassign', { id: x.id, expert_id: pick, reason });
    setBusy(false);
    if (!r.success) { toast(r.message, 'error'); return; }
    toast(r.status === 'offered' ? `عُرض على ${r.expert_name || 'الخبير'} حتى ${date(r.expires_at)}` : 'تعذّر العرض على الخبير المختار');
    setOpen(false); onDone();
  };
  const inside = (opts || []).filter((o) => !o.outside), outside = (opts || []).filter((o) => o.outside);
  const label = (o) => `${o.full_name}${o.match != null ? ` · ${o.match}` : ''}${o.why ? ` · ${o.why}` : ''}${o.declined ? ' · اعتذر سابقًا' : ''}${o.current ? ' · الحالي' : ''}`;
  return (
    <div className="xm-reassign" role="group" aria-label="تغيير الخبير">
      {!opts ? <Spinner /> : (
        <select className="filter-select" aria-label="الخبير" value={pick} onChange={(e) => setPick(e.target.value)}>
          <option value="">اختر خبيرًا</option>
          {inside.length > 0 && <optgroup label="المطابقون">{inside.map((o) => <option key={o.id} value={o.id} disabled={o.current && x.status === 'offered'}>{label(o)}</option>)}</optgroup>}
          {outside.length > 0 && <optgroup label="خارج الترشيح">{outside.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}</optgroup>}
        </select>
      )}
      <input className="filter-select" aria-label="سبب التغيير" placeholder="سبب التغيير" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      <button type="button" className="stg-act" disabled={busy || !pick || reason.trim().length < 3} onClick={save}>اعرض عليه</button>
      <button type="button" className="stg-act quiet" onClick={() => setOpen(false)}>إلغاء</button>
    </div>
  );
}
