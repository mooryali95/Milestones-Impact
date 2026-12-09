// مظهر بوابة الخبير قبل أول رسم (src/xp-theme.js هو المرجع، وxp-theme.test.js يطابقهما): يُحمَّل متزامنًا في رأس index.html
// فلا يومض الفاتح قبل الداكن. ملف من الأصل نفسه لأن سياسة المحتوى لا تسمح بسكربت مضمّن. أي تعذّر يترك الفاتح كما هو.
(function () {
  try {
    if (!/^\/x(\/|$)/.test(location.pathname)) return;
    var pref = null;
    try { pref = localStorage.getItem('mi_leaders_xp_theme'); } catch (e) { pref = null; }
    var dark = pref === 'dark' || (pref === 'system' && !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var m = document.querySelector('meta[name="color-scheme"]');
    if (m) m.setAttribute('content', dark ? 'dark' : 'only light');
  } catch (e) { /* يبقى الفاتح */ }
})();
