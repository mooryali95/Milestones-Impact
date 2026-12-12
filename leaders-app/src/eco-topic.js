// ════════════════════════════════════════════════════════════════
// المنظومة في القادة: موضوع مبادرة مقترح يحمله العضو من منصة أخرى (B4، اعتماد المالك 2026-12-12)
// ════════════════════════════════════════════════════════════════
// تسليم يحمله العضو لا ربط خوادم: المنصة (SSPDF أولًا) تفتح القادة بسطر واحد في جزء الرابط بعد # «eco-topic=<النص>»، فلا يصل
// خادمًا. هنا يُلتقط ويُمسح من العنوان قبل أول رسم، ويُحفظ في sessionStorage هذا التبويب وحده مدة قصيرة، ويُعرض في ميثاق
// المبادرة اقتراحًا فوق حقل العنوان. لا يُكتب في الحقل ولا يُحفظ شيء قبل ضغطة العضو.
// النص يأتي من خارج، وأي صفحة تستطيع أن تصوغ رابطًا مثله: يُعامل نصًّا مجردًا، يُنظَّف ويُحد طوله، ويُعرض كما هو ليحكم العضو.
export const ECO_TOPIC_PARAM = 'eco-topic=';
export const ECO_TOPIC_KEY = 'eco.topic'; // مفتاح واحد في sessionStorage: { text, t }
export const ECO_TOPIC_TTL = 30 * 60 * 1000; // الاقتراح الأقدم من نصف ساعة يُهمل
export const ECO_TOPIC_MAX = 200;
export const ECO_TOPIC_AR = {
  title: 'موضوع مقترح وصل مع رابط دخولك',
  take: 'اجعله عنوان مبادرتي',
  replace: 'استبدل عنواني به',
  drop: 'تجاهل',
  note: 'يُكتب في الحقل نصًّا تعدّله كما تشاء.',
};

// نص مجرد في سطر واحد: بلا محارف تحكم ولا محارف اتجاه خفية، والفراغات المتتالية فراغ واحد. الفارغ أو الأطول من الحد بعد القص: يُقص
export function cleanTopic(raw) {
  if (typeof raw !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, ' ').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, ECO_TOPIC_MAX).join('').trim();
}

// يفصل الاقتراح عن بقية جزء #. المكرر أو الفاسد الترميز أو الفارغ يُمسح ولا يُستعمل
export function takeEcoTopic(hash) {
  const parts = String(hash || '').replace(/^#/, '').split('&').filter(Boolean);
  const mine = parts.filter((p) => p.startsWith(ECO_TOPIC_PARAM));
  const rest = parts.filter((p) => !p.startsWith(ECO_TOPIC_PARAM)).join('&');
  if (!mine.length) return { found: false, text: '', rest };
  let text = '';
  if (mine.length === 1) { try { text = cleanTopic(decodeURIComponent(mine[0].slice(ECO_TOPIC_PARAM.length))); } catch { text = ''; } }
  return { found: true, text, rest };
}

// عند الإقلاع وقبل أول رسم: يُمسح من العنوان ويُحفظ. التخزين المحجوب: لا اقتراح
export function stashEcoTopic(win = window, now = Date.now()) {
  let got;
  try { got = takeEcoTopic(win.location.hash); } catch { return false; }
  if (!got.found) return false;
  try {
    const l = win.location;
    win.history.replaceState(win.history.state, '', l.pathname + l.search + (got.rest ? `#${got.rest}` : ''));
  } catch { /* بيئة بلا history */ }
  if (!got.text) return false;
  try { win.sessionStorage.setItem(ECO_TOPIC_KEY, JSON.stringify({ text: got.text, t: now })); return true; } catch { return false; }
}

// الاقتراح القائم إن كان حديثًا، منظَّفًا مرة ثانية عند القراءة. القديم أو الفاسد يُحذف
export function peekEcoTopic(win = window, now = Date.now()) {
  try {
    const raw = win.sessionStorage.getItem(ECO_TOPIC_KEY);
    if (raw == null) return '';
    const o = JSON.parse(raw);
    const age = now - Number(o?.t);
    const text = age >= 0 && age < ECO_TOPIC_TTL ? cleanTopic(o?.text) : '';
    if (!text) win.sessionStorage.removeItem(ECO_TOPIC_KEY);
    return text;
  } catch { return ''; }
}

export function dropEcoTopic(win = window) {
  try { win.sessionStorage.removeItem(ECO_TOPIC_KEY); } catch { /* تخزين محجوب */ }
}
