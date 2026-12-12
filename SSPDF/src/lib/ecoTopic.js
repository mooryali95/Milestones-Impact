// «اقترحها موضوعًا لمبادرتي» (المنظومة، B4، اعتماد المالك 2026-12-12): تسليم يحمله العضو لا ربط خوادم.
// التوصية الأولى (أعلى تركيبة في فئة «أطلق») تُحمل اسمًا واحدًا في جزء رابط القادة بعد # «eco-topic=<النص>»، فلا تصل خادمًا.
// لا درجات ولا معايير ولا مخاطر ولا اسم المشروع. القادة يعرضها اقتراحًا فوق عنوان الميثاق ولا يكتب شيئًا قبل ضغطة العضو
// (leaders-app/src/eco-topic.js، والثابتان هنا وهناك واحد ويحرس تطابقهما اختبار).
import { ECO_PROOF_FRESH_MS, homeHref, hubVisible } from "./ecoHub";

export const ECO_TOPIC_PARAM = "eco-topic=";
export const ECO_TOPIC_MAX = 200;
export const ECO_TOPIC_CTA = "اقترحها موضوعًا لمبادرتي";

// نص مجرد في سطر واحد بحد الطول، بالتنظيف نفسه الذي يعيده القادة عند الاستقبال
export function cleanTopic(raw) {
  if (typeof raw !== "string") return "";
  // eslint-disable-next-line no-control-regex
  const s = raw.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁩﻿]/g, " ").replace(/\s+/g, " ").trim();
  return [...s].slice(0, ECO_TOPIC_MAX).join("").trim();
}

// التوصية الأولى: أول تركيبة في فئة «أطلق» بترتيب النتيجة. بلا تركيبة في الفئة: لا اقتراح
export const topicOf = (ranked) => cleanTopic((Array.isArray(ranked) ? ranked : []).find((r) => r && r.bucket === "launch" && !r.isUnscored)?.name);

// القادة من حال المنظومة (سجل الخادم): للعضو وحده، وبعنوان https
export function homeApp(state) {
  if (!hubVisible(state) || state.member !== true) return null;
  const a = (Array.isArray(state.apps) ? state.apps : []).find((x) => x && x.gate === "home" && /^https:\/\/[^/#?\s]+/.test(String(x.url || "")));
  return a || null;
}

// رابط القادة حاملًا الاقتراح. إثبات الهوية (eco-from) يُلحق إن كان حديثًا، وإلا الرابط بالاقتراح وحده
export function topicHref(app, text, { proof = null, at = 0, now = Date.now() } = {}) {
  const t = cleanTopic(text);
  if (!app || !t || !/^https:\/\/[^/#?\s]+/.test(String(app.url || ""))) return null;
  const fresh = typeof proof === "string" && now - at >= 0 && now - at < ECO_PROOF_FRESH_MS ? proof : null;
  const base = String(homeHref(app, fresh)).replace(/#$/, "");
  return base + (base.includes("#") ? "&" : "#") + ECO_TOPIC_PARAM + encodeURIComponent(t);
}
