// ════════════════════════════════════════════════════════════════
// شاشة المراجعة: ما يُقرأ لكل نوع من بنود «ينتظرني»، وما يُعرض منه، وأي قرار يُتخذ فيه
// ════════════════════════════════════════════════════════════════
// كل نوع يستدعي الفعل القائم نفسه بجسمه نفسه (leaders-api)، فلا قاعدة ثانية هنا. لكل نوع:
//   load(i)            قراءة البند، ويعيد { success, gone? } (gone: خرج من قائمته قبل أن يُفتح)
//   view(d, i)         { title, who[], facts[[قيمة، وصف]], notes[], blocks[{h, text|list}] }
//   Body               جسم خاص حين لا تكفي الكتل (LevelCard، ModelForm، الفرق بين نسختين)
//   gate(d)            ما يُفتح قبل القرار: { label, run }
//   decisions(d, i, f) القرارات، أولها الأبرز: { key, label, fields?, effect, block?, request(v), done, fixed?(r), after? }
// recheck: الخادم لا يرفض قرارًا فات وقته في هذا النوع، فيُقرأ الصندوق من جديد قبل الإرسال.
// ما ليس هنا (OPEN_ONLY) قراره أكبر من شريط واحد: يُعرض ملخصه ويُفتح في صفحته.
import React, { useState } from 'react';
import { DIM, DIMS, date, L, LVL } from './leaders.js';
import { dateTime } from './dates.js';
import { approveBlocker } from './placement-card.js';
import ModelForm from './ModelForm.jsx';
import FieldDiff from '../../shared/ui/FieldDiff.jsx';
import LevelCard from './screens/LevelCard.jsx';
import AssessmentAnswers from './screens/AssessmentAnswers.jsx';
import { heldWhy } from './screens/Payments.jsx';
import { CARD_REVIEW_CRITERIA, cardTeamActionOpen } from '../../supabase/functions/leaders-api/capstone.js';
import { CHANGE_STATE_AR, valueText } from '../../supabase/functions/leaders-api/capstone-versions.js';
import { approvalBlock, COMMITTEE_AR, cleanCommittees } from '../../supabase/functions/leaders-api/committees.js';
import { DIM_AR, expertRoleAr, RETURN_COUNT_AR, RUBRIC_SCALE } from '../../supabase/functions/leaders-api/labels.js';
import { chapterNoteOnly } from '../../supabase/functions/leaders-api/model-review.js';
import { evidencePreview } from '../../supabase/functions/leaders-api/review-class.js';
import { FIELD_DIFF_AR } from '../../supabase/functions/leaders-api/word-diff.js';

const reqIds = (i) => { const [participant_id, requirement_id] = String(i.id).split(':'); return { participant_id, requirement_id }; };
const orgOf = (p) => p?.organization_name || '';
// صف من قائمة بمعرّفه: خروجه منها يعني أن غيرك قرّره
const pick = async (call, find) => {
  const r = await call;
  if (!r?.success) return r;
  const row = find(r);
  return row ? { ...r, row } : { success: true, gone: true };
};
const TO_PERSON = 'يصل المشارك';
const TO_LOG = 'يُحفظ في السجل وحده';

// ── اعتماد المسار ──
function ApprovalBody({ d, form, set, canWrite }) {
  const [answers, setAnswers] = useState(null);
  const latest = (d.assessments || []).find((a) => a.status === 'submitted');
  return <>
    <LevelCard prof={d.profile} latest={latest} model={d.placement_model} effort={d.effort} canWrite={canWrite}
      levels={form.levels || d.start.levels} setLevels={(levels) => set({ levels })} notes={form.notes || d.start.notes} setNotes={(notes) => set({ notes })}
      currentLevel={currentLevel(d)} blocker={null} onApprove={null} onApproveNext={null} onAnswers={canWrite ? (dim) => setAnswers(dim || 'all') : null} />
    {answers && latest && <AssessmentAnswers participant={d.participant} dim={answers} onClose={() => setAnswers(null)} />}
  </>;
}
// المستوى القائم في البُعد: المسجل، وإلا المحسوب من آخر قياس (كملف المشارك)
const currentLevel = (d) => (dim) => d.profile?.dimensions?.find((y) => y.dimension === dim)?.level
  || (d.assessments || []).find((a) => a.status === 'submitted')?.assessment_results?.find((x) => x.dimension === dim)?.evaluation?.level || null;
export function startLevels(d) {
  const latest = (d.assessments || []).find((a) => a.status === 'submitted');
  const levels = {}, notes = {};
  for (const dm of DIMS) {
    const x = d.profile?.dimensions?.find((y) => y.dimension === dm);
    const ev = latest?.assessment_results?.find((y) => y.dimension === dm)?.evaluation;
    levels[dm] = (!x?.approved && ev ? ev.level : x?.level) || '';
    notes[dm] = x?.note || '';
  }
  return { levels, notes };
}

const Work = ({ d }) => <div className="mp rvw-work"><ModelForm m={d.submission.learning_models} answers={d.submission.answers || {}} /></div>;
const CardBody = ({ d }) => <>
  <section><h2>ما يُنظر فيه</h2><ul className="rvw-list">{CARD_REVIEW_CRITERIA.map((c) => <li key={c}>{c}</li>)}</ul></section>
  <Work d={d} />
</>;

function UpdateBody({ d }) {
  const u = d.core_update;
  if (!u.chapters.length) return <p>لم يتغيّر شيء في الإجابات بعد.</p>;
  return u.chapters.map((ch) => (
    <section key={ch.key}><h2>{ch.title} <small>{CHANGE_STATE_AR[ch.state]}</small></h2>
      <dl className="rvw-dl">{ch.fields.map((f) => <div key={f.key}><dt>{f.label}</dt><dd><FieldDiff before={valueText(f.before)} after={valueText(f.after)} labels={{ before: FIELD_DIFF_AR.approved, after: FIELD_DIFF_AR.proposed }} link="la-link" muted="la-muted" /></dd></div>)}</dl>
    </section>
  ));
}

const submissionWho = (d) => [d.submission.participants?.job_title, orgOf(d.submission.participants)];
const loadSubmission = (i) => L('admin.submission', { id: i.id }).then((r) => (r?.success && r.submission.status !== 'submitted' ? { success: true, gone: true } : r));

const expertChoice = (o) => `${o.full_name}${o.match != null ? `، ${o.match}` : ''}${o.why ? `، ${o.why}` : ''}${o.declined ? '، اعتذر سابقًا' : ''}${o.current ? '، الحالي' : ''}`;
const loadExpertRequest = async (i) => {
  const [r, o] = await Promise.all([pick(L('admin.expert-requests', { participant_id: i.participant_id }), (x) => x.requests.find((q) => q.id === i.id && ['open', 'unmatched'].includes(q.status))),
    L('admin.expert-reassign-options', { id: i.id })]);
  return r?.success && !r.gone ? { ...r, options: o?.success ? o.options : [], optionsErr: o?.success ? '' : o?.message || 'تعذّر تحميل الخبراء' } : r;
};
// العرض قد ينتهي فورًا بلا خبير: نجاح الطلب وحده لا يعني أن البند انتهى
const offered = (r) => (r.status === 'unmatched' ? 'لا خبير متاح: كل من يطابق اعتذر. اختر خبيرًا بنفسك' : null);
const assign = (d) => ({
  key: 'assign', label: 'اختر خبيرًا', send: 'اعرض عليه', undo: 'reassign', done: 'عُرض الطلب على الخبير',
  effect: 'يصل الخبير بريد بالعرض ومهلة للرد',
  block: () => (d.options.length ? null : d.optionsErr || 'لا خبير معتمدًا لهذه الخدمة'),
  fields: [
    { name: 'expert_id', label: 'الخبير', options: d.options.map((o) => ({ value: o.id, label: expertChoice(o), off: o.current && d.row.status === 'offered', group: o.outside ? 'خارج الترشيح' : 'المطابقون' })) },
    { name: 'reason', label: 'سبب الاختيار', hint: TO_LOG, min: 3, max: 300, line: true },
  ],
  request: (v) => ['admin.expert-reassign', { id: d.row.id, expert_id: v.expert_id, reason: v.reason.trim() }], fixed: offered,
});
const expertView = (d) => ({
  title: expertRoleAr(d.row.role), who: [],
  facts: [...(d.row.dimension ? [[DIM_AR[d.row.dimension], 'البُعد']] : []), [d.options.filter((o) => !o.outside).length, 'خبير مطابق'], [(d.row.tried || []).length, 'عُرض عليهم']],
  blocks: d.row.note ? [{ h: 'ملاحظة الطلب', text: d.row.note }] : [],
});

const heldSponsor = (x) => x.kind === 'seats' || x.kind === 'contract';

export const REVIEW_KINDS = {
  approval: {
    recheck: true,
    async load(i) {
      const [r, h] = await Promise.all([L('admin.participant', { id: i.id }), L('admin.approve-bulk', { participant_ids: [i.id], dry_run: true }).catch(() => null)]);
      if (!r?.success) return r;
      if (r.participant.status !== 'pending_approval') return { success: true, gone: true };
      return { ...r, start: startLevels(r), holds: h?.success ? h.held.flatMap((x) => x.holds.map((y) => y.text)) : [] };
    },
    view: (d) => ({ title: d.participant.full_name, who: [d.participant.job_title, orgOf(d.participant)], notes: d.holds }),
    Body: ApprovalBody,
    decisions: (d, i, f) => {
      const levels = f.levels || d.start.levels, notes = f.notes || d.start.notes;
      return [{
        key: 'approve', label: 'اعتمد المسار', done: 'اعتُمد المسار', effect: 'يُفتح البرنامج للمشارك ويصله بريد',
        block: () => { const b = approveBlocker(DIMS, { levels, notes, currentLevel: currentLevel(d), dimName: (x) => DIM[x] }); return b && { text: b.text, focus: b.field === 'note' ? `#lc-note-${b.dim}` : `#lc-det-${b.dim} select`, open: `[aria-controls="lc-det-${b.dim}"][aria-expanded="false"]` }; },
        request: () => ['admin.approve', { participant_id: i.id, levels, notes }],
      }];
    },
  },
  requirement: {
    recheck: true,
    load: (i) => pick(L('admin.reviews', {}), (r) => (r.submitted || []).find((x) => `${x.participant_id}:${x.requirement_id}` === i.id)),
    view: (d, i) => {
      const p = evidencePreview(d.row, 6000);
      return { title: i.sub || 'متطلب', who: [], blocks: [
        ...(p?.text ? [{ h: 'ما كتبه المشارك', text: p.text }] : []),
        ...(p?.file ? [{ h: 'الدليل', text: d.row.answers?.file?.name || p.file, ltr: true }] : []),
        ...(d.row.note ? [{ h: 'ملاحظة المشارك', text: d.row.note }] : []),
        ...(!p && !d.row.note ? [{ h: 'الدليل', text: 'إقرار ذاتي بلا ملف' }] : []),
      ] };
    },
    // كل فتح يُسجَّل في التدقيق، فلا يُطلب الرابط إلا بنقرة
    gate: (d) => (d.row.evidence_path ? { label: 'افتح الدليل', again: 'افتح الدليل مرة أخرى', run: () => L('admin.evidence-url', { participant_id: d.row.participant_id, path: d.row.evidence_path }) } : null),
    decisions: (d, i) => [
      { key: 'approve', label: 'اعتمد', done: 'اعتُمد المتطلب', effect: 'يظهر الاعتماد في رحلة المشارك', request: () => ['admin.review', { ...reqIds(i), status: 'done' }] },
      { key: 'return', label: 'أعد بملاحظة', send: 'أرسل الإعادة', undo: 'return', done: 'أُعيد المتطلب', effect: 'يصل المشارك بريد بملاحظتك', free: true,
        fields: [{ name: 'note', label: 'ما الذي يصححه المشارك؟', hint: TO_PERSON, max: 1000 }], request: (v) => ['admin.review', { ...reqIds(i), status: 'returned', note: v.note.trim() }] },
    ],
  },
  model_gate: {
    load: loadSubmission,
    view: (d) => ({ title: 'بطاقة المبادرة', who: submissionWho(d) }),
    Body: CardBody,
    decisions: (d) => [
      { key: 'approve', label: 'اعتمد البطاقة', done: 'اعتُمدت البطاقة', effect: 'يصل المشارك بريد ويبدأ وثيقته، ولا يُسحب الاعتماد بعد إرساله',
        fields: [{ name: 'reason', label: 'سبب القرار', hint: TO_LOG, min: 10, max: 500 }, { name: 'feedback', label: 'ملاحظة للمشارك', hint: `اختيارية، ${TO_PERSON}`, optional: true, max: 4000 }],
        request: (v) => ['admin.card-action', { id: d.submission.id, card_action: 'approve', reason: v.reason.trim(), ...(v.feedback.trim() && { feedback: v.feedback.trim() }) }] },
      { key: 'return', label: 'أعد بملاحظة', send: 'أرسل الإعادة', undo: 'return', done: 'أُعيدت البطاقة', effect: 'يصل المشارك بريد بملاحظتك',
        fields: [{ name: 'feedback', label: 'ما الذي ينقص البطاقة؟', hint: TO_PERSON, min: 10, max: 4000 }], request: (v) => ['admin.review-submission', { id: d.submission.id, status: 'returned', feedback: v.feedback.trim() }] },
      ...(cardTeamActionOpen(d.submission) ? [{ key: 'reassign', label: 'أسندها إلى الفريق', send: 'أسندها', undo: 'reassign', done: 'أُسندت البطاقة إلى الفريق', effect: 'يقرر فيها أي عضو من فريق البرنامج',
        fields: [{ name: 'reason', label: 'سبب الإسناد', hint: TO_LOG, min: 10, max: 500 }], request: (v) => ['admin.card-action', { id: d.submission.id, card_action: 'reassign', reason: v.reason.trim() }] }] : []),
    ],
  },
  model: {
    recheck: true,
    load: loadSubmission,
    view: (d) => ({ title: d.submission.learning_models?.title_ar, who: submissionWho(d) }),
    Body: ({ d }) => <Work d={d} />,
    decisions: (d) => {
      const s = d.submission, id = s.id, chapter = chapterNoteOnly(s.learning_models);
      // الحفظ يكتب التقدير والنقاط والملاحظة معًا، فيُعاد القائم منها كما هو
      const kept = { rating: s.rating || undefined, feedback: s.feedback_ar || '', bonus: s.bonus || 0 };
      const note = { name: 'feedback', label: 'ملاحظتك', hint: TO_PERSON, value: s.feedback_ar || '', max: 4000 };
      return [
        { key: 'read', label: 'علّمه مقروءًا', undo: 'read', done: 'عُلّم مقروءًا', effect: 'النموذج محتسب منذ تسليمه، والقراءة لا ترسل شيئًا', request: () => ['admin.review-submission', chapter ? { id, status: 'reviewed', mark_read: true } : { id, status: 'reviewed', ...kept }] },
        { key: 'note', label: 'اكتب ملاحظة', send: 'أرسل الملاحظة', undo: 'read', done: 'أُرسلت الملاحظة', effect: 'تصل المشارك بالبريد، ولا توقف رحلته',
          fields: [note, ...(chapter ? [] : [{ name: 'rating', label: 'التقدير', hint: 'اختياري', optional: true, value: s.rating || '', options: RUBRIC_SCALE.levels.map((l) => ({ value: String(l.n), label: l.ar })) }])],
          request: (v) => ['admin.review-submission', chapter ? { id, status: 'reviewed', feedback: v.feedback.trim(), note_only: true } : { id, status: 'reviewed', rating: Number(v.rating) || undefined, feedback: v.feedback.trim(), bonus: s.bonus || 0 }] },
        ...(chapter ? [] : [{ key: 'return', label: 'اطلب تعديلًا', send: 'أرسل الطلب', undo: 'request', done: 'طُلب التعديل', effect: 'يُفتح النموذج للمشارك ليعدّله، ويصله بريد',
          fields: [note, { name: 'keep', label: 'الاحتساب حتى يعيده', value: 'no', options: [{ value: 'no', label: RETURN_COUNT_AR.suspend }, { value: 'yes', label: RETURN_COUNT_AR.keep }] }],
          request: (v) => ['admin.review-submission', { id, status: 'returned', rating: kept.rating, feedback: v.feedback.trim(), bonus: kept.bonus, keep_counted: v.keep === 'yes' }] }]),
      ];
    },
  },
  core_update: {
    load: (i) => L('admin.capstone', { participant_id: i.id }).then((r) => (r?.success && !r.core_update ? { success: true, gone: true } : r)),
    view: (d) => ({ title: d.doc?.meta?.initiative || 'تحديث وثيقة معتمدة', who: [d.doc?.meta?.org?.name], notes: d.core_update.sent ? [] : ['لم يرسله المشارك للمراجعة بعد، وما زال يعدّل'], blocks: [{ h: 'سبب التحديث', text: d.core_update.reason }] }),
    Body: UpdateBody,
    decisions: (d, i) => {
      const fields = [{ name: 'reason', label: 'سبب القرار', hint: TO_LOG, min: 10, max: 500 }, { name: 'note', label: 'ملاحظة للمشارك', hint: `اختيارية، ${TO_PERSON}`, optional: true, max: 1500 }];
      const req = (decision) => (v) => ['admin.capstone-update', { participant_id: i.id, decision, reason: v.reason.trim(), note: v.note.trim() }];
      return [
        { key: 'accept', label: 'اعتمد التحديث', done: 'اعتُمد التحديث', effect: 'تصدر نسخة جديدة ببصمة جديدة، ولا تتغير الدرجة ولا الشهادة', fields, request: req('accept') },
        { key: 'keep', label: 'أبقِ المعتمدة', send: 'أبقِها', undo: 'return', done: 'بقيت النسخة المعتمدة', effect: 'تعود فصول المشارك إلى نصها المعتمد، ويصله بريد', fields, request: req('keep') },
      ];
    },
  },
  card_reopen: {
    load: (i) => L('admin.card-request', { participant_id: i.id }).then((r) => (r?.success && r.request?.status !== 'pending' ? { success: true, gone: true } : r)),
    view: (d) => ({ title: 'طلب تعديل البطاقة المعتمدة', who: [], blocks: [{ h: 'سبب الطلب', text: d.request.reason }] }),
    decisions: (d, i) => {
      const reason = { name: 'reason', label: 'سبب القرار', hint: TO_LOG, min: 10, max: 500 };
      const req = (decision) => (v) => ['admin.card-reopen', { participant_id: i.id, decision, reason: v.reason.trim(), note: v.note.trim() }];
      return [
        { key: 'approve', label: 'افتح البطاقة للتعديل', send: 'افتحها', done: 'فُتحت البطاقة للتعديل', effect: 'تعود البطاقة إلى المشارك ليعدّلها، ونسختها المعتمدة محفوظة',
          block: () => (['submitted', 'accepted', 'approved'].includes(d.doc_status) ? 'سُلّمت الوثيقة، فلا تُفتح البطاقة' : null),
          fields: [reason, { name: 'note', label: 'ملاحظة للمشارك', hint: `اختيارية، ${TO_PERSON}`, optional: true, max: 2000 }], request: req('approve') },
        { key: 'reject', label: 'أبقِها معتمدة', send: 'أبقِها', undo: 'return', done: 'بقيت البطاقة معتمدة', effect: 'يصل المشارك بريد بملاحظتك',
          fields: [reason, { name: 'note', label: 'ملاحظة للمشارك', hint: TO_PERSON, max: 2000 }], request: req('reject') },
      ];
    },
  },
  expert_application: {
    load: (i) => L('admin.expert', { id: i.id }).then((r) => (r?.success && r.expert.status !== 'applied' ? { success: true, gone: true } : r)),
    view: (d) => {
      const e = d.expert, list = (xs) => (xs || []).filter(Boolean);
      return { title: e.full_name, who: [e.title],
        facts: [...(e.years_experience != null ? [[e.years_experience, 'سنوات الخبرة']] : []), ...(e.weekly_hours ? [[e.weekly_hours, 'ساعة في الأسبوع']] : [])],
        blocks: [
          { h: 'نبذة', text: e.bio },
          { h: 'الأدوار', list: list(e.roles).map(expertRoleAr) },
          { h: 'اللجان', list: cleanCommittees(e.committees).map((c) => COMMITTEE_AR[c]) },
          { h: 'الأبعاد والمستويات', list: [...list(e.dimensions).map((x) => DIM_AR[x] || x), ...list(e.levels).map((x) => LVL[x] || x)] },
          { h: 'التواصل', list: list([e.email, e.phone]), ltr: true, href: e.linkedin_url },
        ].filter((b) => b.text || b.list?.length) };
    },
    decisions: (d) => [
      { key: 'approve', label: 'اعتمد الخبير', done: 'اعتُمد الخبير', effect: 'يصله بريد القبول وتُفتح له بوابته', block: () => approvalBlock(d.expert), request: () => ['admin.expert-set-status', { id: d.expert.id, status: 'active' }] },
      { key: 'reject', label: 'عدم القبول', send: 'أرسل الاعتذار', undo: 'return', done: 'لم يُقبل الطلب', effect: 'يصله بريد اعتذار بلا ذكر السبب',
        fields: [{ name: 'reason', label: 'سبب عدم القبول', hint: `اختياري، ${TO_LOG}`, optional: true, max: 500 }], request: (v) => ['admin.expert-set-status', { id: d.expert.id, status: 'rejected', ...(v.reason.trim() && { reason: v.reason.trim() }) }] },
    ],
  },
  expert_unmatched: {
    load: loadExpertRequest, view: expertView,
    decisions: (d) => [assign(d), { key: 'retry', label: 'أعد البحث', undo: 'reassign', done: 'أُعيد البحث عن خبير', effect: '', request: () => ['admin.expert-request-retry', { id: d.row.id }], fixed: offered }],
  },
  expert_unoffered: {
    load: loadExpertRequest, view: expertView,
    decisions: (d) => [assign(d), { key: 'cancel', label: 'ألغِ الطلب', send: 'ألغِه', undo: 'return', done: 'أُلغي الطلب', effect: 'يُغلق الطلب بلا بريد',
      fields: [{ name: 'reason', label: 'سبب الإلغاء', hint: TO_LOG, max: 300, line: true }], request: (v) => ['admin.expert-request-cancel', { id: d.row.id, reason: v.reason.trim() }] }],
  },
  sponsor: {
    load: (i) => pick(L('admin.sponsor-requests'), (r) => r.requests.find((x) => x.id === i.id && x.status === 'pending')),
    view: (d) => {
      const x = d.row, c = x.contract, org = d.orgs.find((o) => o.id === x.organization_id)?.name || x.organization_name;
      return { title: org || x.typed_name || 'طلب رعاية', who: heldSponsor(x) ? [] : ['الجهة كما كتبها المشارك'], notes: [heldWhy(x)?.chip].filter(Boolean),
        facts: c ? [[`${c.used ?? 0} من ${c.seats ?? 'بلا حد'}`, 'مقاعد مستعملة'], ...(c.ends ? [[date(c.ends), 'نهاية العقد']] : [])] : [],
        blocks: [...(heldSponsor(x) ? [] : [{ h: 'أقرب الجهات المسجلة', list: x.suggestions.map((g) => g.name) }]),
          ...(x.contact_email ? [{ h: 'بريد مسؤول الجهة', text: x.contact_email, ltr: true }] : [])].filter((b) => b.text || b.list?.length) };
    },
    decisions: (d) => {
      const x = d.row, held = heldSponsor(x), why = heldWhy(x)?.label;
      const after = () => window.dispatchEvent(new Event('leaders:sponsor-decided'));
      return [
        { key: 'approve', label: held ? (x.exception ? 'اقبل استثناءً' : 'اقبل') : 'اربطه بالجهة', send: held ? undefined : 'اربط وأعفِ', done: 'قُبلت الرعاية', effect: 'يُعفى المشارك من الرسوم ويصله بريد', after,
          fields: held ? (why ? [{ name: 'reason', label: 'سبب القبول', hint: why, min: 5, max: 300 }] : null)
            : [{ name: 'org', label: 'الجهة', value: x.suggestions[0]?.id || '', options: [...x.suggestions.map((g) => ({ value: g.id, label: g.name, group: 'الأقرب' })), ...d.orgs.filter((o) => !x.suggestions.some((g) => g.id === o.id)).map((o) => ({ value: o.id, label: o.name, group: 'كل الجهات' }))] }],
          request: (v) => ['admin.sponsor-decide', { id: x.id, approve: true, organization_id: held ? x.organization_id : v.org, reason: (v.reason || '').trim() }] },
        { key: 'reject', label: held ? 'دفع فردي' : 'ارفض', send: 'أرسل القرار', undo: 'return', done: 'رُفض طلب الرعاية', effect: 'يدفع المشارك بنفسه، ويصله بريد', after,
          fields: [{ name: 'reason', label: 'السبب', hint: `اختياري، ${TO_PERSON}`, optional: true, max: 300 }],
          request: (v) => ['admin.sponsor-decide', { id: x.id, approve: false, organization_id: held ? x.organization_id : x.suggestions[0]?.id, reason: v.reason.trim() }] },
      ];
    },
  },
  coaching_confirm: {
    recheck: true,
    load: (i) => pick(L('admin.activities'), (r) => r.coaching.find((s) => s.id === i.id && s.status === 'booked')),
    view: (d, i) => ({ title: i.sub || 'جلسة إرشاد', who: [], facts: [[dateTime(d.row.starts_at), 'موعد الجلسة']],
      blocks: [{ h: 'مع', text: d.row.experts?.full_name || d.row.coach }, { h: 'ملاحظة الجلسة', text: d.row.note }].filter((b) => b.text) }),
    decisions: (d) => {
      const mark = (status) => (v) => ['admin.coaching-mark', { id: d.row.id, status, note: v?.note?.trim() || d.row.note || null }];
      return [
        { key: 'attended', label: 'حضر', done: 'سُجّل الحضور', effect: 'تُحسب الجلسة في رحلة المشارك', request: mark('attended') },
        { key: 'no_show', label: 'لم يحضر', send: 'سجّل الغياب', undo: 'return', done: 'سُجّل الغياب', effect: 'يُكتب الغياب في ملف المشارك ويصله إشعار',
          fields: [{ name: 'note', label: 'ملاحظة', hint: 'اختيارية، للإدارة وحدها', optional: true, max: 2000, value: d.row.note || '' }], request: mark('no_show') },
        { key: 'cancelled', label: 'أُلغيت', undo: 'return', done: 'سُجّل الإلغاء', effect: '', request: mark('cancelled') },
      ];
    },
  },
  rater_confirm: {
    load: (i) => pick(L('admin.raters-awaiting'), (r) => r.raters.find((x) => x.id === i.id)),
    view: (d) => ({ title: d.row.full_name || d.row.email, who: [d.row.relation_ar, d.row.participant && `دعاه ${d.row.participant}`],
      notes: d.row.flags_ar || [], blocks: [{ h: 'البريد', text: d.row.email, ltr: true }, { h: 'لماذا وصلك', text: d.row.no_confirmer ? 'لا مستشار ولا منسق يؤكده' : 'تجاوز مهلة من يؤكده' }] }),
    decisions: (d) => [
      { key: 'confirm', label: 'أكّد المقيّم', done: 'أُكّد المقيّم', effect: 'تصله دعوة التقييم برابط خاص به', request: () => ['admin.rater-confirm', { id: d.row.id, decision: 'confirm' }] },
      { key: 'reject', label: 'لا يُعتمد', send: 'أرسل القرار', undo: 'return', done: 'لم يُعتمد المقيّم', effect: 'يصل المشارك بريد بالسبب ليختار غيره',
        fields: [{ name: 'reason', label: 'سبب عدم الاعتماد', hint: TO_PERSON, min: 5, max: 500 }], request: (v) => ['admin.rater-confirm', { id: d.row.id, decision: 'reject', reason: v.reason.trim() }] },
    ],
  },
  panel_volunteers_pending: {
    recheck: true,
    async load(i) {
      const [cohort_id, expert_id] = String(i.id).split(':');
      const [r, e] = await Promise.all([pick(L('admin.panel-get', { cohort_id }), (x) => x.members.find((m) => m.expert_id === expert_id && m.status === 'volunteered')), L('admin.expert', { id: expert_id }).catch(() => null)]);
      return r?.success && !r.gone ? { ...r, expert: e?.success ? e.expert : null, ids: { cohort_id, expert_id } } : r;
    },
    view: (d) => ({ title: d.expert?.full_name || d.row.expert?.full_name || 'متطوع للتحكيم', who: [d.expert?.title, d.cohort?.name],
      facts: [[d.seats_left ?? 0, 'مقاعد متاحة'], [d.accepted ?? 0, 'أعضاء اللجنة']], blocks: d.expert?.bio ? [{ h: 'نبذة', text: d.expert.bio }] : [] }),
    decisions: (d) => {
      const act = (member_action) => () => ['admin.panel-member', { ...d.ids, member_action }];
      return [
        { key: 'accept', label: 'اقبل العضو', done: 'قُبل عضو اللجنة', effect: 'يصله إشعار في بوابته', block: () => (d.seats_left < 1 ? 'المقاعد ممتلئة: ارفع عددها من صفحة الدفعة' : null), request: act('accept') },
        { key: 'decline', label: 'اعتذر له', undo: 'return', done: 'رُفض التطوع', effect: 'يصله إشعار في بوابته', request: act('decline') },
      ];
    },
  },
};
