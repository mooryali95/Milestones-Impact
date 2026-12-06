// ════════════════════════════════════════════════════════════════
// ملاحظات التحسين داخل الفصل المفتوح (تقرير المالك 2026-12-06)
// ════════════════════════════════════════════════════════════════
// ما تعدّه شارة الفصل في الخط بعينه (chapter-checks.js chapterChecks)، بعنوانه وما يُفعل به، وزر لفصل آخر يُصلح فيه.
// وتحته ما ينتظر بدء فصل يقرؤه الفحص: بند «ما بقي على وثيقتك» قد يقفز إلى هنا، فيجد بنده مع ما ينتظره.
// وحدة بلا استيراد أنماط عمدًا: يقرؤها Models.jsx (وهو في حزمة كتاب القائد)، وأنماطها (.ch-checks) في spine.css الذي حمّلته شاشة الوثيقة
// قبل أن تفتح الفصل، فلا تُحمَّل أنماط الخط على كتاب القائد.
import React from 'react';
import { CHECK_CHAPTERS } from '../../../supabase/functions/leaders-api/stuck.js';
import { chapterCheckGroups, checkDetailAr, checkOtherChapters } from '../../../supabase/content/initiative-guide/v1/chapter-checks.js';

// سطر الانتظار: هذا الفصل أولًا إن لم يبدأ، ثم الفصول الأخرى بأسمائها
function waitsAr(waits, section) {
  const self = waits.some((s) => s.id === section.id);
  const others = waits.filter((s) => s.id !== section.id).map((s) => s.title);
  const named = others.length ? `${others.length === 1 ? 'فصل' : 'فصول'}: ${others.join('، ')}` : '';
  if (self) return others.length ? `يُحتسب حين تكتب في هذا الفصل وفي ${named}.` : 'يُحتسب حين تكتب في هذا الفصل.';
  return `يُحتسب حين تبدأ ${named}.`;
}

// items: قائمة جاهزة إن مرّرها الأب (chapter.checks: { active, waiting })، وإلا تُحسب من فحوص الخط وفصوله
export default function ChapterChecks({ sections = [], checks = [], current = null, checkMap = CHECK_CHAPTERS, items = null, onOpen = null }) {
  const section = (sections || []).find((x) => x.id === current);
  if (!section) return null;
  const { active, waiting } = items || chapterCheckGroups(checks, section, sections, checkMap);
  if (!active.length && !waiting.length) return null;
  const go = (s) => onOpen && s.id !== section.id && !s.outside && !s.deferred;
  return (
    <section className="card ch-checks" role="note" aria-labelledby="ch-checks-h" data-chapter-checks={active.length || undefined} data-chapter-waiting={waiting.length || undefined}>
      {active.length > 0 && (
        <>
          <b id="ch-checks-h">{active.length === 1 ? 'ملاحظة للتحسين في هذا الفصل' : `${active.length} ملاحظات للتحسين في هذا الفصل`}</b>
          <ul>
            {active.map((c) => {
              const detail = checkDetailAr(c.detail);
              const others = checkOtherChapters(c, section, sections, checkMap);
              return (
                <li key={c.key} data-check={c.key}>
                  <span className="ch-checks-t">{c.title}</span>
                  {c.blocking && <small className="ch-checks-req">يلزم قبل تقديم الوثيقة.</small>}
                  {detail && <small>{detail}</small>}
                  {onOpen && others.length > 0 && (
                    <span className="ch-checks-go">{others.map((o) => <button key={o.id} type="button" className="link small" onClick={() => onOpen(o.id)}>يُصلح أيضًا في فصل: {o.title}</button>)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {waiting.length > 0 && (
        <>
          <b id={active.length ? undefined : 'ch-checks-h'} className="ch-checks-wait">{waiting.length === 1 ? 'فحص يُحتسب بعد أن تبدأ الكتابة' : `${waiting.length} فحوص تُحتسب بعد أن تبدأ الكتابة`}</b>
          <ul data-checks-waiting>
            {waiting.map(({ check: c, waits }) => {
              const there = waits.filter(go);
              return (
                <li key={c.key} data-check={c.key}>
                  <span className="ch-checks-t">{c.title}</span>
                  {c.blocking && <small className="ch-checks-req">يلزم قبل تقديم الوثيقة.</small>}
                  <small>{waitsAr(waits, section)}</small>
                  {there.length > 0 && (
                    <span className="ch-checks-go">{there.map((o) => <button key={o.id} type="button" className="link small" onClick={() => onOpen(o.id)}>افتح فصل: {o.title}</button>)}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <small className="muted">فحص آلي لاتساق الوثيقة، لا ملاحظة من خبير، ويزول بعد إصلاح ما فيه.</small>
    </section>
  );
}
