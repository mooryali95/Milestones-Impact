// تنقل «المساعد الذكي» بين شاشاته الثلاث: سطر المشهد الأول (خانة nav في Stage.jsx)، بدور التبويبات وأسهمها
import React, { useLayoutEffect, useRef } from 'react';
import { AI_TABS } from './leaders-tabs.js';
import { navigate } from './route.js';
import './ai-nav.css';

const KEYS = AI_TABS.map(([k]) => k);
// الشاشة تتبدل (انتظار ثم محتوى، أو شاشة أخرى) فيُعاد رسم الصف: من كان تركيزه عليه يُسلَّم إلى الصف الجديد
let follow = null;

export default function AiNav({ cur }) {
  const tabs = useRef([]);
  useLayoutEffect(() => {
    if (follow === cur) tabs.current[KEYS.indexOf(cur)]?.focus();
    follow = null;
    return () => {
      if (follow || document.activeElement?.id !== `ai-tab-${cur}`) return;
      follow = cur;
      // الصف الجديد يُرسم في الدفعة نفسها أو لا يُرسم: من غادر القسم لا يُخطف تركيزه حين يعود
      queueMicrotask(() => { if (follow === cur) follow = null; });
    };
  }, [cur]);
  // النقر يضيف مدخلًا في سجل الرجوع، والأسهم تستبدله فلا يمتلئ السجل بكل ضغطة
  const open = (k, replace = false) => navigate({ ctx: 'leaders', tab: 'ai', id: k }, replace ? { replace: true } : undefined);
  // من اليمين إلى اليسار، وHome وEnd إلى الطرفين
  const keyNav = (e, i) => {
    const to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: KEYS.length - 1 }[e.key];
    if (to == null) return;
    e.preventDefault();
    const n = (to + KEYS.length) % KEYS.length;
    follow = KEYS[n]; open(KEYS[n], true);
  };
  return (
    <div className="ai-nav" role="tablist" aria-label="أقسام المساعد الذكي">
      {AI_TABS.map(([k, l], i) => (
        <button key={k} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`ai-tab-${k}`} aria-selected={cur === k} aria-controls={cur === k ? `ai-panel-${k}` : undefined}
          tabIndex={cur === k ? 0 : -1} onClick={() => open(k)} onKeyDown={(e) => keyNav(e, i)}>{l}</button>
      ))}
    </div>
  );
}
