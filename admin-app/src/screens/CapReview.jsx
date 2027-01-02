// ════════════════════════════════════════════════════════════════
// قرار الإدارة على وثيقة المبادرة: في صفحتها (Capstones.jsx) وفي طابور القرار (review-panels.jsx) من هنا وحده
// ════════════════════════════════════════════════════════════════
import React, { useState } from 'react';
import { DIM, L as rawL } from '../leaders.js';
import { useUI } from '../ui.jsx';
import { useInQueue } from '../DecisionBar.jsx';
import DecisionStage from '../DecisionStage.jsx';
import { capAwareL } from '../query-cache.js';
import DecisionForm, { DECISION_UI_ADMIN } from '../../../shared/ui/DecisionForm.jsx';
import { acceptAskAr, PRIORITY_WEIGHT } from '../../../supabase/functions/leaders-api/capstone.js';
import { CHANGE_REQUEST_AR } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { DECISION_FORM_AR } from '../../../supabase/functions/leaders-api/decision-form.js';
import { session } from '../api.js';

const L = capAwareL(rawL);

// قرار الوثيقة بمكوّن واحد مع بوابة المستشار (تقرير خبراء الوثيقة، المرحلة 3): shared/ui/DecisionForm.jsx. ما يخص الإدارة هنا:
// الاعتماد دون تأييد الراعي بسبب مكتوب حين يُفعَّل التأييد، وتنبيهات بريد الراعي، و«قرر ثم التالي» في طابور القائمة
// onReady: هل اكتمل التقييم وهل القرار جاهز، فينتقل الذهبي من «اقرأ الوثيقة» إلى القرار (Detail)
export default function CapReview({ d, canWrite, onSaved, onFailed, hasNext = false, onReady = null }) {
  const { toast, confirm } = useUI();
  const queued = useInQueue();
  const c = d.capstone;
  const [waive, setWaive] = useState('');
  const [unsent, setUnsent] = useState(''); // سبب آخر إرسال لم يصل: سطر ثابت فوق الزر حتى تنجح المحاولة
  // نوع الإعادة من الخادم (returnKind): جولة ما بعد إعادة الراعي لا تُحسب، وبعد الاستنفاد إعادة استثنائية بسبب مكتوب
  // تعذّر التحقق من جولة الراعي (return_kind_unknown): لا يُفترض الاستنفاد، والخادم يحسم النوع عند الإعادة
  const kind = d.return_kind || (d.return_kind_unknown ? 'unknown' : ((c.revisions || 0) < d.max_revisions ? 'counted' : 'exhausted'));
  const round = { kind, revisions: c.revisions || 0, max: d.max_revisions };
  // تأييد الراعي مطفأ (قرار المالك 2026-12-02، الافتراض): القبول اعتماد بقرار المراجع وحده، بلا بريد راعٍ ولا سبب.
  // وبلا بريد صحيح للراعي لا يُطلب تأييد (قرار المالك 2026-11-14)، فالقبول اعتماد مباشر يسجّل الخادم سببه الثابت
  const endorse = d.sponsor_endorsement === true;
  const noSponsor = !endorse || !d.sponsor_email;
  // سبب الاعتماد دون تأييد راعٍ له بريد، بحد الخادم نفسه (عشرة أحرف، capstone.ts)
  const why = noSponsor ? '' : waive.trim();
  const waiveShort = !!why && why.length < 10;
  // أي خطأ يعيد تحميل الوثيقة، فلا تبقى الشاشة على حالة تغيّرت على الخادم. ومنه 409 stale: قرر غيرك للتو، فتظهر رسالة الخادم ثم القرار القائم.
  // المسودة في الجلسة تبقى، فإعادة التحميل لا تمحو ما كتبته
  // الخلاصة تبدأ فارغة: ما كان فيها سبب إعادة سابقة، ويُعرض وحده (PastReturns)، فلا يُرسل مرة أخرى مع هذه النسخة
  return (
      <DecisionForm role="admin" view={(x) => <DecisionStage {...x} unsent={unsent} onReady={onReady} />} pid={d.participant_id} rubric={d.rubric} priority={d.priority || null} ai={d.ai} round={round}
        changeRequest={d.change_request?.enabled === true ? d.change_request : null} endorse={endorse} ui={DECISION_UI_ADMIN} confirm={confirm} inlineErrors={false}
        initial={{ scores: c.scores || {}, notes: c.notes || {}, note: '' }} version={c.submitted_at || null} disabled={!canWrite} hasNext={hasNext}
        weightNote={d.priority ? `أبعاد ${DIM[d.priority]} وزنها ×${PRIORITY_WEIGHT}.` : 'المستويات الثلاثة متساوية، فكل الأبعاد بوزن واحد.'}
        acceptAsk={acceptAskAr({ endorse, noSponsor, waive: why })}
        acceptLabel={!endorse ? DECISION_FORM_AR.acceptAdmin : noSponsor ? DECISION_FORM_AR.acceptAdminNoSponsor : why ? DECISION_FORM_AR.acceptAdmin : DECISION_FORM_AR.acceptAdminEndorse}
        acceptBody={{ waive_sponsor: why }} acceptBlocked={waiveShort ? 'اكتب سبب الاعتماد دون تأييد (عشرة أحرف على الأقل)' : null}
        submit={(body) => { setUnsent(''); return L('admin.capstone-review', { participant_id: d.participant_id, ...body, ...(c.submitted_at && { seen: c.submitted_at }) }); }}
        onStale={(m) => { toast(m); onFailed(); }}
        onLost={(r) => toast(`لم يُحفظ قرار الوثيقة: ${r?.message || 'انقطع الاتصال'}`, 'error')} draftOwner={session.load()?.user?.email || ''}
        onFailed={(r) => { setUnsent(r?.message || 'انقطع الاتصال'); onFailed(r); }}
        onDone={(r, o) => {
          const done = r.warning || (o.decision === 'request' ? CHANGE_REQUEST_AR.sent : o.decision === 'return' ? 'أُعيدت للمشارك' : r.capstone?.status === 'accepted' && !endorse ? 'قُيّمت الوثيقة، وتُعتمد بعد مهلة إعادة التقديم' : why || noSponsor ? 'اعتُمدت الوثيقة' : 'قُبلت وأُرسل طلب التأييد');
          if (!queued || r.warning) toast(done);
          onSaved(r, o.andNext, done);   // تحديث العدّادات من L نفسه (CHANGES_PENDING)، وandNext: فتح التالية في الطابور (المرحلة 2)
        }}
        top={<>
          {/* البطاقة مسلَّمة لم تُراجَع والوثيقة عندك (دفعة لا تشترط اعتماد البطاقة): النص من الخادم (CARD_PENDING_REVIEWER_AR) */}
          {d.card_note && <p className="la-warn" role="note" data-card-pending>{d.card_note}</p>}
          {endorse && d.sponsor_self && <p className="la-warn" role="note">بريد الراعي في بطاقة المبادرة هو بريد المشارك نفسه، فلا يُرسل له طلب تأييد. القبول يعتمدها دون تأييد، أو أعدها له ليكتب بريد راعيها.</p>}
          {endorse && !!d.sponsor_warnings?.length && <p className="la-muted small" role="note">تنبيه عن بريد الراعي (لا يمنع القبول): {d.sponsor_warnings.join('، ')}. تأكد أنه صاحب قرار يعرف المبادرة قبل أن يُدعى.</p>}
        </>}
        acceptExtra={<>
          {!endorse && <p className="stg-note" role="note">قبولك يعتمد الوثيقة بدرجتها، فالاعتماد للمراجع وحده.</p>}
          {endorse && noSponsor && <p className="stg-note" role="note">لا راعٍ فعلي في بطاقة المبادرة (الراعي توضيح لدوره، والمبادرة قد تكون افتراضية)، فقبولك يعتمد الوثيقة مباشرة.</p>}
          {!noSponsor && <label className="cps-note">اعتماد دون تأييد الراعي (اختياري، بسبب مكتوب)<input value={waive} placeholder="مثال: الراعي في إجازة طويلة، والجهة أكدت الرعاية بخطاب" onChange={(e) => setWaive(e.target.value)} /></label>}
        </>} />
  );
}
