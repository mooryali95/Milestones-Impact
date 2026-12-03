// الوصول من المنظومة بتذكرة عبور أو بطلب عبور (#eco= · #eco-go= · #eco-ask=): الخلفية البترولية من أول رسم، قبل أن تُحمَّل الحزمة،
// فلا يومض أبيض بين التبويب المغادر وإطار العبور. ملف من الموقع نفسه لأن سياسة المحتوى تمنع السكربت المضمَّن (_headers).
// الحزمة تزيل الفئة حين ترسم إطارها أو تعرض التطبيق (src/lib/ecoFrame.js · endEcoEarly)، وإن لم تصل تزول وحدها عند أقصى بقاء الإطار.
(function () {
  try {
    if (!/^#eco(-go|-ask)?=/.test(location.hash)) return;
    var root = document.documentElement;
    root.classList.add("eco-arriving");
    setTimeout(function () { root.classList.remove("eco-arriving"); }, 8000);
  } catch (e) { /* لا شيء: الصفحة تُرسم كما كانت */ }
})();
