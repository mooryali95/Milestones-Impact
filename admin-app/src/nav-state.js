// ════════════════════════════════════════════════════════════════
// ما تتشاركه القائمة الجانبية (Sidebar) وشاشات تطبيق القادة (Leaders): مفاتيح الميزات، وآخر برنامج فُتح في «الرحلة»
// ════════════════════════════════════════════════════════════════
// القائمة تُرسم في كل السياقات وتطبيق القادة قطعة كسولة، فقراءة كل منهما للإعدادات وحده طلبان ونسختان تختلفان بعد الحفظ.
// هنا قراءة واحدة للجلسة، يحدّثها حفظ «الإعدادات العامة»، ويمحوها تبديل الجلسة (resetNav مع resetInbox في App.jsx).
import { useEffect, useState } from 'react';
import { L } from './leaders.js';
import { featureFlags } from '../../supabase/functions/leaders-api/features.js';

const store = { flags: null, inflight: null, gen: 0, program: null, subs: new Set() };
const emit = () => store.subs.forEach((f) => f(store.flags));

export function setFlags(flags) { store.flags = flags; emit(); }
// تعذّر الإعدادات لا يحجب أقسام الميزات من القائمة إلى الأبد: تُعرض بالمفاتيح الافتراضية
export function ensureFlags() {
  if (store.flags || store.inflight) return store.inflight;
  const gen = store.gen;
  const p = L('admin.settings').then((r) => featureFlags(r?.success ? r.values : {}), () => featureFlags({}))
    .then((flags) => { if (gen === store.gen) { store.inflight = null; setFlags(flags); } });
  store.inflight = p;
  return p;
}
// key: يتغير مع كل دخول، فتُقرأ المفاتيح من جديد للجلسة الجديدة
export function useFlags(key) {
  const [flags, set] = useState(store.flags);
  useEffect(() => {
    store.subs.add(set);
    set(store.flags);
    ensureFlags();
    return () => { store.subs.delete(set); };
  }, [key]);
  return flags;
}

// العودة إلى «الرحلة والمتطلبات» من القائمة تبقي البرنامج الذي كان مفتوحًا
export const setNavProgram = (id) => { store.program = id || null; };
export const navProgram = () => store.program;

export function resetNav() {
  store.gen += 1;
  store.flags = null; store.inflight = null; store.program = null;
  emit();
}

// اختيار قسم من القائمة: تُصفّر الشاشة ما حملته من تصفية عابرة (حالة المشاركين المفتوحة من التحليل)
export const SECTION_EVENT = 'mi:section';
export const announceSection = () => window.dispatchEvent(new Event(SECTION_EVENT));
