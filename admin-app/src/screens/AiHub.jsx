// ════════════════════════════════════════════════════════════════
// «المساعد الذكي»: قسم واحد في الشريط بثلاثة تبويبات داخلية (قرار المالك 2026-11-17)
// ════════════════════════════════════════════════════════════════
// مساعد الموقع العام، والتوجيه والإرشاد داخل الرحلة، وإتاحته للجهات والدفعات. محتوى كل شاشة كما هو،
// والتبويب الداخلي في العنوان (#/leaders/ai/<site|guidance|access>) فيعمل التحديث وزر الرجوع والروابط.
// الرأس: العنوان والوصف وسطر حال المساعدَين من ردود الشاشات نفسها (ai-hub-data.js)، بلا نقطة خادم جديدة.
import React, { Suspense } from 'react';
import { lazyRetry } from '../lazy-retry.js';
import { AI_TABS } from '../leaders-tabs.js';
import { ScreenBoundary } from '../ui.jsx';
import AiNav from '../ai-nav.jsx';
import { AiSkeleton, dollarsOf, guideWord } from '../ai-ui.jsx';
import { normState, normUsage } from '../agent-data.js';
import { stateSummary, usd2 } from '../agent-admin.js';
import '../agent-admin.css';

// كل شاشة تُحمَّل عند أول فتح لتبويبها، وملفاتها كما كانت (Agent وGuidanceAdmin)
const Agent = lazyRetry(() => import('./Agent.jsx'));
const GuidanceAdmin = lazyRetry(() => import('./GuidanceAdmin.jsx'));
const GuidanceAccess = lazyRetry(() => import('./GuidanceAccess.jsx'));

const KEYS = AI_TABS.map(([k]) => k);
// تبويب داخلي غير معروف أو غائب: «مساعد الموقع»
export const aiSub = (id) => (KEYS.includes(id) ? id : 'site');

// سطر حال مساعد الموقع: ما لم يُقرأ لا يُكتب، فلا عنصر نائب ولا «غير مقروء»
export function siteFacts(stRaw, usRaw) {
  const s = normState(stRaw);
  if (!s.success || !s.ready) return null;
  const sum = stateSummary(s);
  const u = normUsage(usRaw);
  const facts = [];
  if (u.success && u.today.cap_micros) facts.push(`اليوم ${usd2(u.today.spent_micros)} من ${usd2(u.today.cap_micros)} دولار`);
  if (u.success && u.conversations != null) facts.push(`${u.conversations} محادثة في 30 يومًا`);
  return { level: sum.level, word: sum.text, facts };
}
// سطر حال التوجيه والإرشاد من لوحته (admin.guide-dashboard). الكلمة نتيجة البوابة كما في صف المؤشرات (guideWord)،
// وحال المفتاح في اللوحة سبب يتبعها، فلا تتعدد أسماء الحال الواحدة
export function guideFacts(d) {
  if (!d?.success || !d.settings || !Array.isArray(d.blockers)) return null;
  const open = d.blockers.length === 0;
  const facts = [];
  if (!open) facts.push(d.settings.enabled ? 'مشغّل وينتظر الشروط' : 'متوقف من اللوحة');
  if (d.today && d.settings.cap_usd != null) facts.push(`اليوم ${dollarsOf(d.today.usd, d.settings.cap_usd)}`);
  const m = (d.report?.windows || []).find((w) => w.days === 30);
  if (m) facts.push(`${m.asked} سؤالًا في 30 يومًا`);
  return { level: open ? 'green' : 'amber', word: guideWord(open), facts };
}

// canSet: من يحفظ إعدادات التوجيه في الخادم (المدير الأعلى أو المالك، والكتابة مفعّلة)
// كل شاشة ترسم مشهدها، وتنقل القسم سطره الأول (nav)
export default function AiHub({ sub, isSuper = false, canSet = false }) {
  const cur = aiSub(sub);
  const nav = <AiNav cur={cur} />;
  return (
    <div role="tabpanel" id={`ai-panel-${cur}`} aria-labelledby={`ai-tab-${cur}`} className="ai-panel">
      <ScreenBoundary key={cur}><Suspense fallback={<AiSkeleton />}>
        {cur === 'guidance' ? <GuidanceAdmin canSet={canSet} nav={nav} /> : cur === 'access' ? <GuidanceAccess nav={nav} /> : <Agent isSuper={isSuper} nav={nav} />}
      </Suspense></ScreenBoundary>
    </div>
  );
}
