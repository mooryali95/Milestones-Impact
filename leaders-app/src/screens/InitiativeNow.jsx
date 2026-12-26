// «مبادرتك الآن» في رحلتي («الوثيقة الحية»، اعتمده المالك 2026-11-25): سطر الخط نفسه (spine.js)، ورابط إليه،
// وتنبيه هادئ حين تتأخر الوثيقة عن تقدم الرحلة. يقرأ capstone.get كما هو، وخطؤه لا يظهر (السطر اختياري)
import React, { useEffect, useState } from 'react';
import { call } from '../api.js';
import { homeDocAr } from '../home-step.js';
import { spineSummary } from '../../../supabase/content/initiative-guide/v1/spine.js';

// فرق التأخر المحتمل بين تقدم الرحلة وإنجاز الوثيقة بالنقاط المئوية
export const LAG_POINTS = 25;

/** هل تتأخر المبادرة عن التعلم؟ progress نسبة الرحلة (0 إلى 100)، وdone وtotal فصول الوثيقة */
export const initiativeLags = (progress, done, total) => total > 0 && Number(progress) - Math.round((done / total) * 100) >= LAG_POINTS;

// focus: دفعة «ركّز على المبادرة» (focus.js): البطاقة في الصدارة بنسبتين منفصلتين «الوثيقة» و«الرحلة» ولا تنبيه تأخر
// row (step.jsx Row): سطر «مبادرتك» بقيمته لمن لم يُرسل الخادم ملخص وثيقته، والقسم نفسه داخله
export function InitiativeNow({ progress, onOpen, focus = null, row: R = null }) {
  const [d, setD] = useState(null);
  useEffect(() => { call('capstone.get').then((r) => r?.success && setD(r)).catch(() => {}); }, []);
  if (!d || !onOpen) return null;
  const sum = spineSummary(d.sections);
  // بعد التقديم أو القبول لا يُطلب من المشارك وقت للوثيقة: التنبيه للمسودة والمعادة وحدهما
  const writing = ['draft', 'returned'].includes(d.capstone?.status || 'draft');
  const lag = !focus && writing && initiativeLags(progress, sum.done, sum.total);
  const box = (
    <section className={`card journey-initiative${lag ? ' warn' : ''}${focus ? ' focus' : ''}`} aria-labelledby="ji-h" data-initiative-now {...(focus ? { 'data-focus': focus.focus } : {})}>
      <span className="ji-text"><b id="ji-h">مبادرتك الآن</b>
      <span className="small">{sum.line}</span></span>
      {focus?.progress && <span className="small" data-testid="focus-progress">الوثيقة {focus.progress.document}٪ · الرحلة {focus.progress.journey}٪</span>}
      {lag && <span className="small" role="note">رحلتك تتقدم أسرع من وثيقتك، فخصص لها وقتًا هذا الأسبوع.</span>}
      <button type="button" className="btn ghost sm" onClick={onOpen}>{focus ? 'أكمل وثيقتك' : 'افتح خط الوثيقة'}</button>
    </section>
  );
  return R ? <R id="doc" title="مبادرتك" value={homeDocAr({ chapters: { done: sum.done, total: sum.total } })}>{box}</R> : box;
}
