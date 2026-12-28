// ════════════════════════════════════════════════════════════════
// «المساعد الذكي»: قسم واحد في الشريط بثلاثة تبويبات داخلية (قرار المالك 2026-11-17)
// ════════════════════════════════════════════════════════════════
// مساعد الموقع العام، والتوجيه والإرشاد داخل الرحلة، وإتاحته للجهات والدفعات. محتوى كل شاشة كما هو،
// والتبويب الداخلي في العنوان (#/leaders/ai/<site|guidance|access>) فيعمل التحديث وزر الرجوع والروابط.
// الرأس مشهد كل شاشة نفسها، وجملته من ردودها (ai-hub-data.js)، بلا نقطة خادم جديدة.
import React, { Suspense } from 'react';
import { lazyRetry } from '../lazy-retry.js';
import { AI_TABS } from '../leaders-tabs.js';
import { ScreenBoundary } from '../ui.jsx';
import AiNav from '../ai-nav.jsx';
import { Stage, StagePage } from '../Stage.jsx';
import '../agent-admin.css';

// كل شاشة تُحمَّل عند أول فتح لتبويبها، وملفاتها كما كانت (Agent وGuidanceAdmin وGuidanceAccess)
const Agent = lazyRetry(() => import('./Agent.jsx'));
const GuidanceAdmin = lazyRetry(() => import('./GuidanceAdmin.jsx'));
const GuidanceAccess = lazyRetry(() => import('./GuidanceAccess.jsx'));

const KEYS = AI_TABS.map(([k]) => k);
// تبويب داخلي غير معروف أو غائب: «مساعد الموقع»
export const aiSub = (id) => (KEYS.includes(id) ? id : 'site');

// canSet: من يحفظ إعدادات التوجيه في الخادم (المدير الأعلى أو المالك، والكتابة مفعّلة)
// كل شاشة ترسم مشهدها، وتنقل القسم سطره الأول (nav)
export default function AiHub({ sub, isSuper = false, canSet = false }) {
  const cur = aiSub(sub);
  const nav = <AiNav cur={cur} />;
  return (
    <div role="tabpanel" id={`ai-panel-${cur}`} aria-labelledby={`ai-tab-${cur}`} className="ai-panel">
      <ScreenBoundary key={cur}><Suspense fallback={<><Stage title="المساعد الذكي" nav={nav} busy say={<>لحظة…</>} /><StagePage /></>}>
        {cur === 'guidance' ? <GuidanceAdmin canSet={canSet} nav={nav} /> : cur === 'access' ? <GuidanceAccess nav={nav} /> : <Agent isSuper={isSuper} nav={nav} />}
      </Suspense></ScreenBoundary>
    </div>
  );
}
