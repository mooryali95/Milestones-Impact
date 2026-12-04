// الوصول من المنظومة بتذكرة عبور أو بطلب عبور (#eco= · #eco-go= · #eco-ask=): الخلفية البترولية من أول رسم، قبل أن تُحمَّل الحزمة،
// فلا يومض أبيض بين التبويب المغادر وإطار العبور. ملف من الموقع نفسه لأن سياسة المحتوى تمنع السكربت المضمَّن (_headers).
// الحزمة تزيل الفئة حين ترسم إطارها أو تعرض التطبيق (src/lib/ecoFrame.js · endEcoEarly)، وإن لم تصل تزول وحدها عند أقصى بقاء الإطار.
// وطور تنفس المعيّن يؤخذ هنا من الساعة لا من لحظة التحميل (--eco-t، دورة 8 ثوانٍ)، فيتنفس مع مثيله في تبويب آخر. لكل زائر، بلا تخزين.
// ولون شريط المتصفح يصير لون الإطار ما دام ظاهرًا، وقيمته الأصلية تُحفظ على وسمه (data-eco-was) لتعيدها الحزمة عند زوال الإطار، أو هذه المهلة إن لم تصل.
(function () {
  try {
    var root = document.documentElement;
    root.style.setProperty("--eco-t", -(Date.now() % 8000) + "ms");
    if (!/^#eco(-go|-ask)?=/.test(location.hash)) return;
    root.classList.add("eco-arriving");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && !meta.hasAttribute("data-eco-was")) {
      meta.setAttribute("data-eco-was", meta.getAttribute("content") || "");
      meta.setAttribute("content", "#061318");
    }
    setTimeout(function () {
      if (!root.classList.contains("eco-arriving")) return;
      root.classList.remove("eco-arriving");
      if (meta && meta.hasAttribute("data-eco-was")) { meta.setAttribute("content", meta.getAttribute("data-eco-was")); meta.removeAttribute("data-eco-was"); }
    }, 8000);
  } catch (e) { /* لا شيء: الصفحة تُرسم كما كانت */ }
})();
