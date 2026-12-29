// تفضيل صغير على جهاز صاحبه، وضياعه لا يضر. وحده بلا اتصال ولا جلسة، فيقرؤه قارئ الكتاب في اللوحة أيضًا
export const localPref = (key) => ({
  get() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* وضع خاص */ } },
});
