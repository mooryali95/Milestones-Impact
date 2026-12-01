// يعيد تشغيل حركة دخول القسم على <main> (shared/css/app-motion.css).
// الحركة باسمين متطابقين (a وb): تبديل السمة يغيّر اسم الحركة فيعيدها المتصفح من أولها،
// بلا إعادة تركيب للعنصر وبلا عنصر مغلِّف يغيّر بنية الصفحة.
export function nextEnter(current) {
  return current === 'a' ? 'b' : 'a';
}

export function replayViewEnter(el = typeof document !== 'undefined' ? document.getElementById('main') : null) {
  if (!el) return;
  el.dataset.enter = nextEnter(el.dataset.enter);
}
