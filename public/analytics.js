// ══ Auto-generated from shared/js — edit the source there, not this copy. ══
/* ════════════════════════════════════════════════════════════════════
   ░░  قياس الزيارات  ░░
   ════════════════════════════════════════════════════════════════════
   المصدر هنا، والنسخ تُولَّد بـ python3 shared/build-css.py — لأن كل
   مشروع على Cloudflare Pages يخدم مجلده وحده جذراً، فلا يُنشر
   shared/ ولا يصلح مسارٌ يشير إليه.

   صفحةٌ ثابتة:
     <script src="assets/js/analytics.js" data-site="mi-home" defer></script>

   تطبيق صفحةٍ واحدة — يضيف data-spa فيمتنع الإرسال التلقائي عند
   التحميل، ويبلّغ التطبيق بنفسه عبر window.miTrackView('/#/tab'):
     <script src="/analytics.js" data-site="mi-matrix" data-spa defer></script>

   ولولا ذلك لسُجّلت زيارتان لفتحةٍ واحدة: واحدة للمستند وأخرى للشاشة
   الأولى — وهكذا يبدأ عدّادٌ يكذب.

   ══ ما يُرسَل وما لا يُرسَل ══
   لا كوكي، ولا بصمة متصفّح، ولا معرّف يعيش بعد إغلاق التبويب.
   المعرّف الوحيد visit_id عشوائيّ في sessionStorage.

   ══ الجامع عند الحافة (قرار المالك «العمود الأوسط» 2026-11-29) ══
   متى ضُبط CONFIG.collect (مسار من نفس الأصل: '/_mi/c') يُرسل الحدث إلى workers/collect، فيقرأ العامل عنوان IP وUser-Agent
   لحظة الطلب ليصنف الزيارة (بشري، بوت معلن، وكيل ذكاء اصطناعي، مشتبه) ولا يخزن منهما شيئًا. ويُرسل معه هنا:
   UTM وعلم وجود معرّف النقر (بلا قيمته)، وعرض النافذة، وعلمان منطقيان (navigator.webdriver وغياب navigator.languages)،
   وحدث تفاعل واحد عند مغادرة الصفحة بمدة البقاء وهل تفاعل الزائر. لا hardwareConcurrency ولا plugins ولا حركة فأرة.
   وإن لم يُضبط، أو رد الجامع بغير 2xx أو 429، يرجع إلى المسار القديم (إدراج مباشر بالأعمدة السبعة).
   ويُحترم Do Not Track وGlobal Privacy Control: لا يُرسل شيء.

   وأثره أن ما يُعدّ *زيارات* لا *أشخاص*: من يفتح الموقع من الجوال ثم
   الحاسوب زيارتان، ومن يعود غداً زيارةٌ أخرى. لا نظام تحليلات يعدّ
   الأشخاص حقاً، ومن يسمّي الرقم «أشخاصاً» يعِد بما لا يملك — فاللوحة
   تسمّيه «زيارات» وتكتب تحته ما يعنيه.

   ══ ما يُستثنى ══
   مضيف غير مقيس (HOSTS: لوحة الإدارة وlocalhost والمعاينات وCI)، وDNT وGPC، والمالك بعد ?mi_ignore=1 (علم في localStorage
   لهذا الموقع وحده، و?mi_ignore=0 يزيله).

   ══ لا يُبطئ الصفحة ولا يكسرها ══
   • defer ثم requestIdleCallback: لا يزاحم التصيير
   • fetch بـ keepalive: يكمل الإرسال ولو غادر المستخدم الصفحة.
     (sendBeacon للمسار القديم لا يصلح: لا يقبل ترويسات مخصّصة، وSupabase
     يطلب apikey. وللجامع يصلح لحدث الخروج لأنه نص بسيط من نفس الأصل.)
   • كل شيء داخل try: سقوطُ القياس لا يُسقط الصفحة
   ════════════════════════════════════════════════════════════════════ */

(function initAnalytics() {
  'use strict';

  var CONFIG = {
    url: 'https://eormhcupwgwpllhrfxxg.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvcm1oY3Vwd2d3cGxsaHJmeHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzA3OTY2OTksImV4cCI6MjA4NjM3MjY5OX0.xbZtLH9R9mE3ogfNToojrtzQUK799y5rZrj29ggB1f0',
    table: 'page_views',
    // مسار الجامع من نفس الأصل؛ فارغ = المسار القديم. يُضبط بعد نشر workers/collect (README العامل، الخطوة 4)
    collect: '/_mi/c',
  };

  // ── المضيفات المقيسة وحدها: المصدر الواحد للمواقع (يحرس تطابقه مع الجامع والتقرير tests/home/site-collect.test.js) ──
  // ما سواها (لوحة الإدارة، localhost، معاينات *.pages.dev، CI) لا يُرسل منه شيء. والاختبار وحده يتجاوزه صراحة
  // بـ window.__MI_ANALYTICS_TEST__ = true، ولا يضبطه شيء في الإنتاج.
  var HOSTS = {"mi.sunkvalue.com": "mi-home", "leaders.sunkvalue.com": "mi-leaders", "matrix.sunkvalue.com": "mi-matrix"};
  try {
    if (!HOSTS.hasOwnProperty(location.hostname) && window.__MI_ANALYTICS_TEST__ !== true) return;
  } catch (e) { return; }

  // ── استثناء المالك نفسه: ?mi_ignore=1 يضبط علمًا محليًا في هذا المتصفح لهذا الموقع، و?mi_ignore=0 يزيله. لا كوكي ──
  try {
    var ig = new URLSearchParams(location.search || '').get('mi_ignore');
    if (ig === '1') localStorage.setItem('mi_ignore', '1');
    else if (ig === '0') localStorage.removeItem('mi_ignore');
    if (localStorage.getItem('mi_ignore') === '1') return;
  } catch (e) { /* تخزين محجوب: يُقاس كالمعتاد */ }

  // ── احترام رغبة المستخدم في عدم التتبّع ──
  // ليس مطلوباً قانوناً في كل مكان، لكن من يعلن رفضه صراحةً يُحترَم.
  try {
    var dnt = navigator.doNotTrack || window.doNotTrack;
    if (dnt === '1' || dnt === 'yes') return;
    if (navigator.globalPrivacyControl === true) return;
  } catch (e) { /* لا شيء */ }

  // ── الموقع: من وسم السكربت، وإلا من اسم النطاق ──
  function siteName() {
    try {
      var el = document.currentScript || document.querySelector('script[data-site]');
      if (el && el.getAttribute('data-site')) return el.getAttribute('data-site');
    } catch (e) { /* لا شيء */ }
    return location.hostname || 'unknown';
  }

  // ── معرّف الزيارة: عشوائيّ، ويموت بإغلاق التبويب ──
  function visitId() {
    try {
      var k = 'mi_visit';
      var v = sessionStorage.getItem(k);
      if (!v) {
        v = (crypto && crypto.randomUUID)
          ? crypto.randomUUID()
          : String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10);
        sessionStorage.setItem(k, v);
      }
      return v;
    } catch (e) {
      // نافذة خاصة أو تخزينٌ محجوب: زيارةٌ عابرة لا تُربط بشيء
      return 'ephemeral-' + Math.random().toString(36).slice(2, 10);
    }
  }

  function deviceClass() {
    try {
      var w = window.innerWidth || screen.width || 0;
      if (w && w < 640) return 'mobile';
      if (w && w < 1024) return 'tablet';
      return 'desktop';
    } catch (e) { return null; }
  }

  // المُحيل بلا معاملات استعلام: قد تحمل رموزاً أو معرّفات شخصية.
  function cleanReferrer() {
    try {
      if (!document.referrer) return null;
      var u = new URL(document.referrer);
      if (u.hostname === location.hostname) return null;   // تنقّل داخليّ
      return u.origin + u.pathname;
    } catch (e) { return null; }
  }

  // UTM من رابط الصفحة، وعلم معرّف النقر بلا قيمته. يُرسل مع كل مشاهدة تحمله، والتقرير يأخذ أول مشاهدة في الزيارة
  var CLICK_IDS = ['gclid', 'fbclid', 'ttclid', 'li_fat_id', 'msclkid', 'twclid'];
  function utm() {
    try {
      var q = new URLSearchParams(location.search || '');
      var o = {}, any = false;
      ['source', 'medium', 'campaign', 'content', 'term'].forEach(function (k) {
        var v = q.get('utm_' + k);
        if (v) { o[k] = v.slice(0, 100); any = true; }
      });
      for (var i = 0; i < CLICK_IDS.length; i++) if (q.has(CLICK_IDS[i])) { o.click = CLICK_IDS[i]; any = true; break; }
      return any ? o : null;
    } catch (e) { return null; }
  }

  var legacyOnly = !CONFIG.collect;

  function legacy(payload) {
    if (payload.event && payload.event !== 'view') return;   // المسار القديم يعرف المشاهدة وحدها
    var body = {
      site: payload.site, path: payload.path, title: payload.title, referrer: payload.referrer,
      visit_id: payload.visit_id, device: deviceClass(), lang: payload.lang,
    };
    if (!window.fetch) return;
    fetch(CONFIG.url + '/rest/v1/' + CONFIG.table, {
      method: 'POST', keepalive: true, body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'apikey': CONFIG.key, 'Authorization': 'Bearer ' + CONFIG.key, 'Prefer': 'return=minimal' },
    }).catch(function () { /* القياس يسقط صامتاً ولا يُسقط الصفحة */ });
  }

  function post(payload) {
    try {
      if (legacyOnly) return legacy(payload);
      var body = JSON.stringify(payload);
      // text/plain طلب بسيط بلا ترويسات مخصّصة، فلا طلب تمهيدي. الخروج بـ sendBeacon لأنه يكمل بعد إغلاق الصفحة
      if (payload.event === 'engage' && navigator.sendBeacon) {
        navigator.sendBeacon(CONFIG.collect, new Blob([body], { type: 'text/plain' }));
        return;
      }
      if (!window.fetch) return;
      fetch(CONFIG.collect, { method: 'POST', keepalive: true, body: body, headers: { 'Content-Type': 'text/plain' }, credentials: 'omit' })
        .then(function (r) {
          // 429 حد المعدل: لا رجوع (وإلا صار الرجوع ثغرة تتجاوز الحد). غيره من الفشل: الجامع غير منشور هنا بعد
          if (!r.ok && r.status !== 429) { legacyOnly = true; legacy(payload); }
        })
        .catch(function () { legacyOnly = true; legacy(payload); });
    } catch (e) { /* لا شيء */ }
  }

  function base(path) {
    var langs = null;
    try { langs = navigator.languages; } catch (e) { /* لا شيء */ }
    return {
      site: siteName(),
      path: path,
      title: (document.title || '').slice(0, 200),
      referrer: cleanReferrer(),
      visit_id: visitId(),
      lang: navigator.language || null,
      vw: window.innerWidth || 0,
      wd: navigator.webdriver === true,
      nl: !langs || !langs.length,
    };
  }

  // ── التفاعل: مدة بقاء الصفحة الظاهرة مجموعةً عبر كل فترات ظهورها، وهل نقر الزائر أو كتب أو مرّر بعد عرضها.
  // حدث engage واحد لكل مشاهدة، عند أول إخفاء للصفحة (visibilitychange) أو pagehide أو تبدّل الشاشة في تطبيق الصفحة الواحدة،
  // أيها أسبق، لأن analytics_report يعدّ كل صف engage (count(*) في dwell) فلا يصح تحديث ثانٍ للمشاهدة نفسها.
  // الإرسال عند أول إخفاء لأن الجوال كثيرًا ما يُغلق تبويبًا في الخلفية بلا pagehide، فيبقى حدث خروجه ولا تميل النسبة إلى الحاسوب.
  // الحد المعلن: ما يُقضى في الصفحة بعد العودة إليها لا يُضاف، فمدة البقاء مدة أول ظهور متصل.
  var shownAt = 0, visibleMs = 0, interacted = false, engagedSent = false, curPath = null;
  function mark() { interacted = true; }
  // بلا once: كل مشاهدة في تطبيق الصفحة الواحدة تحتاج المستمع نفسه، والمستمع رخيص (يضبط علمًا)
  ['pointerdown', 'keydown', 'scroll'].forEach(function (ev) {
    try { window.addEventListener(ev, mark, { passive: true }); } catch (e) { /* لا شيء */ }
  });
  function pause() { if (shownAt) { visibleMs += Date.now() - shownAt; shownAt = 0; } }
  function engage() {
    try {
      if (engagedSent || legacyOnly || !curPath) return;
      engagedSent = true;
      pause();
      var p = base(curPath);
      p.event = 'engage'; p.dwell = visibleMs; p.ia = interacted;
      post(p);
    } catch (e) { /* لا شيء */ }
  }
  try {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') engage();
      else if (!shownAt && !engagedSent && curPath) shownAt = Date.now();
    });
    window.addEventListener('pagehide', engage);
  } catch (e) { /* لا شيء */ }

  function send(pathOverride) {
    try {
      var path = pathOverride || (location.pathname || '/');
      // تبدّل الشاشة في تطبيق الصفحة الواحدة: تفاعل الشاشة السابقة ثم عدّ جديد
      // التفاعل قبل أول مشاهدة (قبل أن يرسلها requestIdleCallback) يبقى لها، وبعدها يبدأ كل مشاهدة من جديد
      if (curPath && curPath !== path) { engage(); interacted = false; }
      curPath = path; engagedSent = false; visibleMs = 0;
      shownAt = document.visibilityState === 'hidden' ? 0 : Date.now();
      var p = base(path);
      p.event = 'view';
      var u = utm();
      if (u) p.utm = u;
      post(p);
    } catch (e) { /* لا شيء */ }
  }

  // تحويلات مسماة من قائمة مغلقة: window.miTrackEvent('cta_click')
  var EVENTS = ['cta_click', 'pricing_view', 'signup_start', 'signup_done', 'contact'];
  window.miTrackEvent = function (name) {
    try {
      if (EVENTS.indexOf(name) < 0 || legacyOnly) return;
      var p = base(curPath || location.pathname || '/');
      p.event = name;
      post(p);
    } catch (e) { /* لا شيء */ }
  };

  // بعد أن تستقرّ الصفحة، لا أثناء تصييرها.
  // requestIdleCallback يمرّر IdleDeadline للمُنادى، وهو ليس مساراً —
  // فنلفّه بدالّة لئلا يصير كائن المهلة قيمةً لـ path.
  function schedule() {
    if (window.requestIdleCallback) requestIdleCallback(function () { send(fixed || undefined); }, { timeout: 3000 });
    else setTimeout(function () { send(fixed || undefined); }, 800);
  }

  // ── تطبيقات الصفحة الواحدة ──
  // مصفوفة التأثير صفحةٌ واحدة تتبدّل شاشاتها وتبويباتها بلا تنقّل،
  // فحدث load يقع مرّة واحدة مهما طاف المستخدم فيها.
  //
  // فمن يحمل data-spa يبلّغ عن نفسه: لا إرسال تلقائيّ عند التحميل،
  // بل يُنادي التطبيقُ miTrackView بما يعرضه — أوّلَ مرّة وكلّما تبدّل.
  // ولولا ذلك لسُجّلت زيارتان لفتحةٍ واحدة: واحدة للمستند وأخرى
  // للشاشة الأولى — وهكذا يبدأ عدّادٌ يكذب.
  //
  // والحارس يمنع التكرار: تصيير React قد يُطلق التأثير مرّتين على
  // الحالة نفسها، فيُضاعَف العدّ بلا أن يتنقّل أحد.
  var lastPath = null;
  window.miTrackView = function (virtualPath) {
    try {
      var path = String(virtualPath || location.pathname || '/');
      if (path === lastPath) return;
      lastPath = path;
      send(path);
    } catch (e) { /* لا شيء */ }
  };

  function isSpa() {
    try {
      var el = document.currentScript || document.querySelector('script[data-site]');
      return !!(el && el.hasAttribute('data-spa'));
    } catch (e) { return false; }
  }

  // مسار ثابت معلن بـ data-path (صفحة 404 تُعدّ '/404' لا بالرابط المكسور الذي طُلب)
  function fixedPath() {
    try {
      var el = document.currentScript || document.querySelector('script[data-site]');
      var v = el && el.getAttribute('data-path');
      return v && v.charAt(0) === '/' ? v.slice(0, 200) : null;
    } catch (e) { return null; }
  }

  // يُقرأ الآن لا داخل المستمع: document.currentScript يفقد قيمته لاحقاً.
  var spa = isSpa();
  var fixed = fixedPath();

  function onReady() {
    if (spa) return;              // التطبيق يبلّغ عن نفسه
    lastPath = fixed || location.pathname;
    schedule();
  }

  if (document.readyState === 'complete') onReady();
  else window.addEventListener('load', onReady, { once: true });
})();
