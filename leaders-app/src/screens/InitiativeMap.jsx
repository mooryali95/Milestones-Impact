// ════════════════════════════════════════════════════════════════
// خريطة المبادرة: معناها، وفهرس فصولها بمراحل بنائها، والتنقل بين الفصول، والإحالة إلى الكتاب
// ════════════════════════════════════════════════════════════════
// المحتوى كله من anatomy.json (مصدر واحد يراجعه الخبير عند الطلب)، وحالة الفصول من الخادم كما هي.
// التصور: docs/content/2026-11-15-تصور-فهم-المبادرة-وإخراج-وثيقتها-v1.md
import React, { useState } from 'react';
import '../spine.css';
import { MEANING, chapterBook, meaningBook } from '../../../supabase/content/initiative-guide/v1/anatomy.js';
import { CHAPTER_STATUS_AR, SUBMISSION_STATUS } from '../../../supabase/functions/leaders-api/labels.js';
import { CHECK_CHAPTERS } from '../../../supabase/functions/leaders-api/stuck.js';
import { CHANGE_REQUEST_AR, SUMMARY_CHAPTER } from '../../../supabase/functions/leaders-api/capstone-change-request.js';
import { CHARTER_KEY, cardPasses, dateAr } from '../../../supabase/functions/leaders-api/capstone.js';
import { isClosingSection, isRequiredChapter } from '../../../supabase/functions/leaders-api/chapter-state.js';
import { chapterPosition, chapterStateAr, continueAr, docProgress, positionAr, progressAr } from '../../../supabase/functions/leaders-api/doc-summary.js';
import { DOC_TERMS_AR } from '../../../supabase/functions/leaders-api/labels.js';
import { STAGE_STEPS } from '../../../supabase/functions/leaders-api/capstone-stage.js';
import { changedSinceRead, chapterChecks, chapterState, readByExpert, spineSummary, closingLine, closingTitle, STATE_AR, STATE_ORDER, unitsFor, unitState } from '../../../supabase/content/initiative-guide/v1/spine.js';

// حالة الفصل بلون واحد في الشريط والقائمة: مكتمل، أو قيد العمل، أو معاد، أو لم يبدأ
// optional: فصل لا حقل مطلوبًا فيه للمشارك (لا يُحسب في الجاهزية)، فلا يقال عنه «مكتمل»
export const chapterTone = (s) => (s.outside ? 'locked' : s.status === 'returned' ? 'bad' : s.optional || s.later ? 'opt' : s.complete ? 'ok' : s.status === 'draft' || s.status === 'submitted' ? 'warn' : 'idle');
// الحالات من المصدر الواحد (labels.js)، و«مكتمل» و«اختياري» وصف للجاهزية لا حالة تقديم
const TONE_AR = { ok: 'مكتمل', warn: CHAPTER_STATUS_AR.draft, bad: SUBMISSION_STATUS.returned, idle: CHAPTER_STATUS_AR.empty, opt: 'اختياري', locked: CHANGE_REQUEST_AR.locked };
/** الفصول التي تُحسب في الاكتمال والجاهزية */
// الختامي المفتوح خارج التقديم الأول (later) لا يُعد في الفصول المحسوبة، كالاختياري
export const countedChapters = (sections) => (sections || []).filter(isRequiredChapter);

/** الفصل التالي المقترح: أول فصل معاد، وإلا أول فصل لم يكتمل بترتيب الوثيقة. الفصل خارج طلب التعديل (outside) لا يُقترح */
export const nextChapter = (all) => { const sections = (all || []).filter((s) => !s.outside); return sections.find((s) => s.status === 'returned') || sections.find((s) => isRequiredChapter(s) && !s.complete) || null; };

/** الفصل التالي في الخط والإجراء الرئيس على الهاتف (المصدر الواحد spineSummary). في طلب تعديل بفصول محددة من المفتوحة وحدها */
export const continueOf = (all) => { const sections = all || []; return spineSummary(sections.some((x) => x.outside) ? sections.filter((x) => !x.outside) : sections).next; };

/**
 * إحالة الفصل في الكتاب بصيغة يفهمها الكتاب، أو null. بمستوى المشارك في إطار الفصل (section.level) ومستوياته في كل إطار ونطاقه:
 * لا تُعرض إحالة إلى قسم غائب عن نسخته من الكتاب، ولا إلى قسم لا يكفي الفصل (تصور تنضيج الكتاب v3، المرحلة 1أ)
 * @param {any} section @param {Record<string, string> | null} [levels] @param {string | null} [scope]
 */
export function bookRef(section, levels = null, scope = null) {
  const h = chapterBook(section?.key, section?.level || levels?.[section?.dimension] || null, levels, scope);
  return h ? { ...h, from: section.title, chapter_id: section.id } : null;
}

// ── ما المبادرة؟ مفتوحة لمن لم يسمّ مبادرته بعد، ومطوية بعد ذلك ──
export function Meaning({ scope, open, onHandbook, levels = null }) {
  const book = meaningBook(levels, scope);
  return (
    <details className="card im-meaning" open={open} data-meaning>
      <summary><span className="mg-cap">قبل أن تبدأ</span><b>{MEANING.title}</b><small className="muted">المبادرة والمشروع والبرنامج والمحفظة، ومكونات وثيقتك</small></summary>
      <p className="im-def">{MEANING.definition}</p>
      <p className="muted small">{MEANING.in_program}</p>
      <div className="im-levels" role="list">
        {MEANING.levels.map((l) => (
          <div key={l.key} role="listitem" className={`im-level${l.key === scope ? ' mine' : ''}${l.key === 'initiative' ? ' lead' : ''}`}>
            <span className="im-q">{l.question}</span>
            <b>{l.title}{l.key === scope && <span className="chip gold">نطاقك</span>}</b>
            <p>{l.is}</p>
            <small>مثال: {l.example}</small>
          </div>
        ))}
      </div>
      <div className="im-not">
        {MEANING.not.map((n) => <p key={n.title}><b>{n.title}.</b> {n.is}</p>)}
      </div>
      <p className="im-test"><b>اختبار سريع:</b> {MEANING.test}</p>
      <p className="small">{MEANING.components}</p>
      {onHandbook && book && <button type="button" className="btn ghost sm" onClick={() => onHandbook({ ...book, from: MEANING.title })}>اقرأ الطبقات الثلاث في الكتاب</button>}
    </details>
  );
}

// ── خط الوثيقة («الوثيقة الحية»، اعتمده المالك 2026-11-25): مراحل محطات، ووحدات وفصول بلون حالتها، وبوابات على الخط ──
// جانبي ثابت على الحاسب (يمين الصفحة)، وشريط علوي على الجوال يفتح لوحة منزلقة. الخط نفسه في الصفحة وداخل الفصل
// وفي شاشة مراجعة الخبير (expert: «جديد» على ما تغيّر بعد قراءته). الوحدات بمستوى إطار كل فصل (spine.js unitsFor)
// محطة الاعتماد باسم مرحلتها في الجدول الواحد (STAGE_STEPS)، ومحطة الراعي لا تُرسم إلا ببرنامج أبقى تأييده (sponsorStepOn)
const GATE_AR = { card: 'اعتماد البطاقة', submit: 'تقديم الوثيقة', sponsor: 'تأييد الراعي', final: STAGE_STEPS[2][1] };
// محطة البطاقة تقرأ قاعدة الخادم نفسها (cardPasses): البطاقة المسلَّمة التي لا ينتظر تقديم الوثيقة اعتمادها (دفعة with_document)
// تُعرض «تُراجَع مع الوثيقة» بلون الانتظار، لا «بانتظار القرار» الذي يوحي بأن التقديم موقوف عليها
function gatesOf(card, status) {
  const after = (k) => ['submitted', 'accepted', 'approved'].indexOf(status) >= ['submitted', 'accepted', 'approved'].indexOf(k);
  return {
    card: card ? (card.state === 'approved' ? 'ok' : card.state === 'waiting' ? (cardPasses(card) ? 'with' : 'wait') : card.state === 'returned' ? 'bad' : 'idle') : null,
    submit: status === 'returned' ? 'bad' : after('submitted') ? 'ok' : 'idle',
    sponsor: after('approved') || status === 'accepted' ? (status === 'accepted' ? 'wait' : 'ok') : 'idle',
    final: status === 'approved' ? 'ok' : 'idle',
  };
}
function Gate({ k, st }) {
  return <li className={`sp-gate ${st === 'with' ? 'wait' : st}`} data-gate={k}><i aria-hidden="true">◆</i><span>{GATE_AR[k]}</span><small>{st === 'ok' ? 'تم' : st === 'wait' ? 'بانتظار القرار' : st === 'with' ? 'تُراجَع مع الوثيقة' : st === 'bad' ? 'أُعيد بملاحظة' : ''}</small></li>;
}

// الفصلان الختاميان بعد التنفيذ (اعتمده المالك 2026-11-30): مجموعة بعد بوابة التقديم بلا ترقيم ولا وسم «مقفل»،
// بسطر واحد بتاريخ الفتح، والزر معطل حتى يُفتح الفصل. يعرضها خط المشارك وخط المستشار
function ClosingGroup({ items, current, busy, onOpen }) {
  return (
    <li className="sp-unit sp-closing" data-closing-group>
      <b className="sp-unit-t">{closingTitle(items)}</b>
      <small className="muted" data-closing-line>{closingLine(items)}</small>
      <ol>
        {items.map((x) => {
          const cs = chapterState(x);
          return (
            <li key={x.id}>
              <button type="button" className={`sp-node ${x.deferred ? 'empty' : cs}${x.id === current ? ' cur' : ''}`} disabled={busy || !!x.deferred} onClick={() => onOpen(x.id)} data-chapter={x.key} data-state={x.deferred ? 'later' : cs}>
                <i className="sp-dot" aria-hidden="true" />
                <span className="sp-t">{x.title}</span>
                {!x.deferred && <small className="sp-st">{STATE_AR[cs]}</small>}
              </button>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

// summary: الملخص التنفيذي فصلًا على خط المشارك ({ state: 'done' | 'empty' | 'locked' })، يفتحه onOpen('summary'). خط الخبير بلا هذا
// inline: القائمة وحدها داخل صفحة الوثيقة. action: إجراء بجوار شريط الفصول في رأس الشاشة على الهاتف
export function Spine({ sections, checks = [], card = null, status = 'draft', sponsor = false, current = null, busy = false, onOpen, onHandbook = null, expert = false, fresh = [], lensLine = null, checkMap = CHECK_CHAPTERS, summary = null, action = null, inline = false }) {
  const [sheet, setSheet] = useState(false);
  const sum = spineSummary(sections);
  const pct = sum.total ? Math.round((sum.done / sum.total) * 100) : 0;
  // طلب تعديل بفصول محددة: «التالي» من الفصول المفتوحة وحدها، وما خارجها يُقرأ ويُوسم مقفلًا
  const next = continueOf(sections);
  const units = unitsFor(sections).filter((u) => !u.items.every(isClosingSection));
  const closing = unitsFor(sections).flatMap((u) => u.items).filter(isClosingSection);
  const gates = gatesOf(card, status);
  const open = (id) => { setSheet(false); if (!busy) onOpen(id); };
  let phase = null;
  const rows = [];
  units.forEach((u) => {
    if (u.phase !== phase) { phase = u.phase; rows.push(<li key={`ph-${u.key}`} className="sp-phase">{u.phase || 'فصول أخرى'}</li>); }
    const st = unitState(u);
    const multi = u.items.length > 1;
    rows.push(
      <li key={u.key} className={`sp-unit ${st}${u.items.some((x) => x.id === current) ? ' cur' : ''}`} data-unit={u.key} data-level={u.level}>
        {multi && <b className="sp-unit-t">{u.title}</b>}
        <ol>
          {u.items.map((x) => {
            const cs = chapterState(x);
            const warn = chapterChecks(checks, x, sections, checkMap);
            const isNew = expert ? changedSinceRead(x) : fresh.includes(x.key);
            return (
              <li key={x.id}>
                <button type="button" className={`sp-node ${cs}${x.id === current ? ' cur' : ''}`} aria-current={x.id === current ? 'step' : undefined} disabled={busy} onClick={() => open(x.id)}
                  data-chapter={x.key} data-state={cs}>
                  <i className="sp-dot" aria-hidden="true" />
                  <span className="sp-t">{x.n}. {x.title}</span>
                  {/* فصل البطاقة يُعتمد ولا «يُقرأ»: اعتماده في محطة «اعتماد البطاقة» تحته، فلا «قرأه مستشارك» عليه */}
                  <small className="sp-st">{x.outside ? CHANGE_REQUEST_AR.locked : x.deferred ? `مقفل: ${x.deferred_ar}${x.opens_at ? ` (${dateAr(x.opens_at)})` : ''}` : x.optional && cs !== 'done' ? 'اختياري' : chapterStateAr(x, STATE_AR)}{!expert && x.key !== CHARTER_KEY && readByExpert(x) ? ` · ${DOC_TERMS_AR.readByAdvisor}` : ''}</small>
                  {isNew && <span className="chip gold sp-new">{expert ? 'جديد' : 'جديد في مستواك'}</span>}
                  {/* ملاحظة للتحسين لا خطأ: نص ظاهر بلون التنبيه، وعناوينها في اسم الزر نفسه لا في title وحده */}
                  {warn.length > 0 && <span className="chip warn sp-check">{warn.length === 1 ? 'ملاحظة للتحسين' : `${warn.length} ملاحظات`}<span className="sr-only">: {warn.map((w) => w.title).join('، ')}</span></span>}
                </button>
              </li>
            );
          })}
        </ol>
      </li>,
    );
    if (u.items.some((x) => x.key === CHARTER_KEY) && gates.card) rows.push(<Gate key="g-card" k="card" st={gates.card} />);
  });
  // الملخص التنفيذي فصلًا أخيرًا قبل بوابة التقديم (المرحلة 2): بالحفظ التلقائي نفسه، ولا يدخل عدّ الفصول الأساسية
  if (summary) {
    rows.push(
      <li key="summary" className="sp-unit" data-unit="summary">
        <ol><li>
          <button type="button" className={`sp-node ${summary.state === 'done' ? 'done' : 'empty'}${current === 'summary' ? ' cur' : ''}`} aria-current={current === 'summary' ? 'step' : undefined} disabled={busy} onClick={() => open('summary')} data-chapter="summary" data-state={summary.state}>
            <i className="sp-dot" aria-hidden="true" />
            <span className="sp-t">{SUMMARY_CHAPTER.title}</span>
            <small className="sp-st">{summary.state === 'locked' ? CHANGE_REQUEST_AR.locked : summary.state === 'done' ? DOC_TERMS_AR.written : STATE_AR.empty}</small>
          </button>
        </li></ol>
      </li>,
    );
  }
  rows.push(<Gate key="g-submit" k="submit" st={gates.submit} />);
  if (closing.length) rows.push(<ClosingGroup key="closing" items={closing} current={current} busy={busy} onOpen={open} />);
  (sponsor ? ['sponsor', 'final'] : ['final']).forEach((k) => rows.push(<Gate key={`g-${k}`} k={k} st={gates[k]} />));
  const body = (
    <>
      <div className="sp-head">
        <h2 id="sp-h">خط الوثيقة</h2>
        <p className="sp-line" data-spine-line>{sum.line}</p>
        <span className="bar"><i style={{ width: `${pct}%` }} /></span>
        {lensLine && <p className="small muted sp-lens">{lensLine}</p>}
        {next && next.id !== current && <button type="button" className="btn gold sm" disabled={busy} onClick={() => open(next.id)}>{continueAr(next)}: {next.title}</button>}
      </div>
      <ol className="sp-list">{rows}</ol>
      <div className="im-legend small muted">{STATE_ORDER.map((k) => <span key={k}><i className={`sp-dot ${k}`} />{STATE_AR[k]}</span>)}</div>
      {/* إحالة الفصل إلى الكتاب انتقلت إلى رأس الفصل نفسه (Capstone.jsx chapterBookNode، المرحلة 1ب)، فتُرى على الهاتف دون فتح لوحة الفصول */}
    </>
  );
  // داخل سطر «كل الفصول» في صفحة الوثيقة: القائمة وحدها، والعدّ والزر قالهما رأس الصفحة وشريطها
  if (inline) {
    return (
      <aside id="sp-panel" className="sp sp-inline" data-tour="capstone-sections" aria-label="خط الوثيقة">
        {lensLine && <p className="small muted sp-lens" data-lens-line>{lensLine}</p>}
        <ol className="sp-list">{rows}</ol>
        <div className="im-legend small muted">{STATE_ORDER.map((k) => <span key={k}><i className={`sp-dot ${k}`} />{STATE_AR[k]}</span>)}</div>
      </aside>
    );
  }
  // سطر واحد على الهاتف: موضع الفصل وزر الفصول، والسطر الطويل في اللوحة نفسها. الموضع والعدّ من نموذج التقدم الواحد (doc-summary.js)
  const pos = current ? chapterPosition(sections, current) : null;
  return (
    <>
      {/* رأس الشاشة على الهاتف: شريط الفصول، ومعه في صفحة الوثيقة الإجراء الرئيس الواحد (تابع، ثم قدّم الوثيقة) */}
      <div className={`sp-top${action ? ' with-act' : ''}`}>
        <button type="button" className="sp-bar" aria-label={`الفصول: ${sum.line}`} aria-expanded={sheet} aria-controls="sp-panel" onClick={() => setSheet(true)}>
          <span className="sp-bar-t">{pos ? positionAr(pos) : current === 'summary' && summary ? SUMMARY_CHAPTER.title : progressAr({ ...docProgress(sections), unfinished: [] })}</span><span className="sp-bar-btn" aria-hidden="true">الفصول ⌄</span><span className="bar"><i style={{ width: `${pct}%` }} /></span>
        </button>
        {action}
      </div>
      {sheet && <div className="sp-scrim" onClick={() => setSheet(false)} aria-hidden="true" />}
      <aside id="sp-panel" className={`card sp${sheet ? ' open' : ''}`} data-tour="capstone-sections" aria-labelledby="sp-h">
        {sheet && <button type="button" className="sp-close link small" onClick={() => setSheet(false)}>إغلاق</button>}
        {body}
      </aside>
    </>
  );
}
// الاسم القديم لصفحة الوثيقة: الخط نفسه
export const Navigator = Spine;
