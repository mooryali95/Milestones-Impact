// ════════════════════════════════════════════════════════════════
// تصنيف الزيارة عند الحافة: دوال خالصة بلا شبكة ولا تخزين (يحرسها leaders-app/src/site-collect.test.js)
// ════════════════════════════════════════════════════════════════
// قرار المالك «العمود الأوسط» (تصور الزيارات 2026-11-29): User-Agent وعنوان IP وASN تُقرأ لحظة الطلب ولا يُخزن منها إلا
// ما يُشتق هنا: عائلة المتصفح وإصداره الرئيسي، والنظام، ونوع الجهاز، والمتصفح المدمج، ونوع الشبكة، والفئة بثقة وأسباب.
// القوائم مصدر واحد هنا بتاريخ مراجعة؛ تغييرها يرفع RULE_VERSION فيُعرف ما صُنّف بأي قواعد. المراجعة شهرية.
// الحد المعلن: وكيل يشغّل متصفحًا حقيقيًا أو بوت متقن يقلّد الإنسان لا يُكشف بيقين، فالفئة تقدير معلن الثقة.

export const RULE_VERSION = '2026-12-06.1';

// وكلاء الذكاء الاصطناعي المعلنون وسياسة robots لكل منهم: مولّدان من shared/ai-crawlers.json (المصدر الواحد مع robots.txt)
// في ai-agents.js بـ python3 shared/build-css.py. Amazonbot تدريب (لا بحث)، وDiffbot تدريب (2026-12-06.1).
import { AI_AGENTS, ROBOTS_POLICY } from './ai-agents.js';
export { AI_AGENTS, ROBOTS_POLICY };
/** سياسة robots.txt للاسم: allow أو disallow أو null لاسم خارج القائمة */
export const robotsPolicy = (name) => ROBOTS_POLICY[name] || null;

// البوتات المعلنة (محركات البحث ومعاينات الروابط وأدوات المراقبة): [نمط، الاسم]. معاينة واتساب UA يبدأ بـ WhatsApp/ بلا Mozilla،
// أما متصفح واتساب المدمج فـ UA متصفح حقيقي فيه WhatsApp داخله، فلا يلتقطه هذا النمط
export const KNOWN_BOTS = Object.freeze([
  [/Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google|Mediapartners-Google|APIs-Google/i, 'Googlebot'],
  [/bingbot|BingPreview|msnbot/i, 'Bingbot'],
  [/Applebot/i, 'Applebot'],
  [/YandexBot|YandexImages/i, 'YandexBot'],
  [/DuckDuckBot/i, 'DuckDuckBot'],
  [/Baiduspider/i, 'Baiduspider'],
  [/facebookexternalhit|facebookcatalog/i, 'facebookexternalhit'],
  [/^WhatsApp\//i, 'WhatsApp'],
  [/Twitterbot/i, 'Twitterbot'],
  [/LinkedInBot/i, 'LinkedInBot'],
  [/Slackbot|Slack-ImgProxy/i, 'Slackbot'],
  [/TelegramBot/i, 'TelegramBot'],
  [/Discordbot/i, 'Discordbot'],
  [/SemrushBot/i, 'SemrushBot'],
  [/AhrefsBot/i, 'AhrefsBot'],
  [/MJ12bot/i, 'MJ12bot'],
  [/DotBot/i, 'DotBot'],
  [/PetalBot/i, 'PetalBot'],
  [/UptimeRobot|Pingdom|StatusCake|Better ?Uptime|Site24x7|Checkly/i, 'monitor'],
  [/Lighthouse|Chrome-Lighthouse|PageSpeed/i, 'Lighthouse'],
]);

// أدوات آلية عامة وبوتات معلنة خارج القائمة: suspected_bot (لا تعلن نفسها باسم معروف، أو اسمها غير متحقق)
// «bot» ملتصقًا بما قبله (SeznamBot وMauiBot) يُلتقط، ويُستثنى هاتف CUBOT لأنه متصفح حقيقي
const AUTOMATION = /HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|python-requests|python-urllib|aiohttp|httpx|curl\/|Wget|Go-http-client|okhttp|axios|node-fetch|undici|libwww-perl|Java\/|Scrapy|HeadlessShell|bot\b|bot\/|crawl|spider|scrap|fetcher\b|Barkrowler|preview/i;
const AUTOMATION_FP = /CUBOT/gi;

// المتصفحات المدمجة في التطبيقات: تفسر جزءًا من «المباشر» لأنها لا ترسل مُحيلًا غالبًا
const INAPP = [[/WhatsApp/i, 'WhatsApp'], [/Instagram/i, 'Instagram'], [/FBAN|FBAV|FB_IAB/i, 'Facebook'], [/LinkedInApp/i, 'LinkedIn'],
  [/Telegram/i, 'Telegram'], [/Snapchat/i, 'Snapchat'], [/musical_ly|TikTok|BytedanceWebview/i, 'TikTok'], [/\bLine\//i, 'Line'], [/Twitter for/i, 'X']];

const clip = (s, n) => String(s ?? '').slice(0, n);

/** عائلة المتصفح وإصداره الرئيسي من UA (الترتيب مهم: Edge وOpera وSamsung تحمل Chrome في نصها) */
export function parseBrowser(ua) {
  const s = String(ua || '');
  const m = (re) => { const x = s.match(re); return x ? Number(x[1]) || null : null; };
  if (/Edg(e|A|iOS)?\//.test(s)) return { browser: 'Edge', browser_major: m(/Edg(?:e|A|iOS)?\/(\d+)/) };
  if (/OPR\/|Opera/.test(s)) return { browser: 'Opera', browser_major: m(/(?:OPR|Opera)\/(\d+)/) };
  if (/SamsungBrowser\//.test(s)) return { browser: 'Samsung Internet', browser_major: m(/SamsungBrowser\/(\d+)/) };
  if (/YaBrowser\//.test(s)) return { browser: 'Yandex', browser_major: m(/YaBrowser\/(\d+)/) };
  if (/Firefox\/|FxiOS\//.test(s)) return { browser: 'Firefox', browser_major: m(/(?:Firefox|FxiOS)\/(\d+)/) };
  if (/CriOS\//.test(s)) return { browser: 'Chrome', browser_major: m(/CriOS\/(\d+)/) };
  if (/HeadlessChrome\//.test(s)) return { browser: 'Headless Chrome', browser_major: m(/HeadlessChrome\/(\d+)/) };
  if (/Chrome\//.test(s)) return { browser: 'Chrome', browser_major: m(/Chrome\/(\d+)/) };
  if (/Safari\//.test(s) && /Version\//.test(s)) return { browser: 'Safari', browser_major: m(/Version\/(\d+)/) };
  if (/AppleWebKit/.test(s) && /iPhone|iPad|iPod/.test(s)) return { browser: 'Safari', browser_major: null };
  return { browser: s ? 'other' : null, browser_major: null };
}

/** النظام: من Client Hints منخفضة الإنتروبيا إن وصلت، وإلا من UA */
export function parseOs(ua, chPlatform = '') {
  const p = String(chPlatform || '').replace(/"/g, '').trim();
  const known = { Android: 'Android', iOS: 'iOS', Windows: 'Windows', macOS: 'macOS', Linux: 'Linux', 'Chrome OS': 'ChromeOS', ChromeOS: 'ChromeOS' };
  if (known[p]) return known[p];
  const s = String(ua || '');
  if (/iPhone|iPad|iPod/.test(s)) return 'iOS';
  if (/Android/.test(s)) return 'Android';
  if (/Windows/.test(s)) return 'Windows';
  if (/CrOS/.test(s)) return 'ChromeOS';
  if (/Mac OS X|Macintosh/.test(s)) return 'macOS';
  if (/Linux/.test(s)) return 'Linux';
  return s ? 'other' : null;
}

/** نوع الجهاز: UA أولًا، ثم عرض النافذة عند الغموض (iPad الحديث يعلن نفسه Macintosh) */
export function deviceClass(ua, chMobile = '', vw = 0) {
  const s = String(ua || '');
  if (/SmartTV|SMART-TV|HbbTV|AppleTV|GoogleTV|Tizen.*TV|Web0S|BRAVIA/i.test(s)) return 'tv';
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(s) || (/Android/.test(s) && !/Mobile/.test(s))) return 'tablet';
  if (String(chMobile) === '?1' || /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(s)) return 'mobile';
  if (/Macintosh/.test(s) && Number(vw) > 0 && Number(vw) < 1100 && /Safari/.test(s) && !/Chrome/.test(s)) return 'tablet';
  return s ? 'desktop' : null;
}

export function inAppOf(ua) {
  const s = String(ua || '');
  if (/^WhatsApp\//i.test(s)) return null; // معاينة الرابط بوت لا متصفح مدمج
  for (const [re, name] of INAPP) if (re.test(s)) return name;
  return null;
}

// شبكات مراكز البيانات: ASN معروفة لمزودي السحابة والاستضافة. يُقرأ الرقم لحظة الطلب ويُرمى، ويبقى النوع وحده
// لا تُدرج شبكات يخرج منها بشر: Cloudflare 13335 (WARP وجزء من iCloud Private Relay) وAkamai وFastly (Private Relay)،
// وMicrosoft المؤسسية (مخارج الشركات)، وChina Telecom 4134 (مزود سكني). والإشارة منفردة لا تقلب الفئة (classify)
const DC_ASN = new Set([16509, 14618, 396982, 15169, 19527, 14061, 16276, 24940, 63949, 20473, 45102, 37963, 132203, 31898, 9009, 51167, 60781, 12876, 36352, 55286, 46606, 26496, 62240, 202425, 211252, 135377, 136907]);
const DC_ORG = /amazon|aws|google cloud|azure|digitalocean|ovh|hetzner|linode|vultr|choopa|alibaba|tencent cloud|oracle cloud|scaleway|contabo|leaseweb|m247|datacamp|hosting|data ?cent/i;
/** residential · datacenter · unknown من request.cf (asn وasOrganization)، ولا يخرج الرقم ولا الاسم من هنا */
export function netType(cf = {}) {
  const asn = Number(cf?.asn) || 0;
  if (!asn) return 'unknown';
  if (DC_ASN.has(asn) || DC_ORG.test(String(cf?.asOrganization || ''))) return 'datacenter';
  return 'residential';
}

/**
 * الفئة بثقة وأسباب. طبقات متتالية:
 * 1 وكيل AI معلن (ai_agent) · 2 بوت باسم معروف: verified_bot حين تتحقق منه Cloudflare (cf.verifiedBotCategory أو
 *   cf.botManagement.verifiedBot)، وإلا declared_bot (اسم معلن غير متحقق). الاسم المعلن من شبكة سكنية انتحال: suspected_bot (ua_bot_spoof)
 * 3 أداة آلية أو webdriver أو UA فارغ أو غير متسق (60-80) · 4 سلوك (معدل الزيارة أو المصدر) (45-55)
 * 5 مركز بيانات: 35 منفردًا (لا يقلب البشري: VPN وPrivate Relay)، و55 مع إشارة أخرى
 * 6 لا إشارة سلبية: human (80 مع تفاعل، 60 بدونه). زائر قادم من مساعد ذكاء اصطناعي بشري، وقناته «مساعدات الذكاء الاصطناعي».
 */
export function classify({ ua = '', webdriver = false, noLanguages = false, net = 'unknown', chUa = '', engaged = false, burst = false, burstSource = false, noOrigin = false, cfVerified = false } = {}) {
  const s = String(ua || '');
  const reasons = [];
  const spoof = (name, kind) => ({ traffic_class: 'suspected_bot', bot_name: name, ai_kind: kind, confidence: 70, reasons: ['ua_bot_spoof'] });
  for (const [re, name, kind] of AI_AGENTS) {
    if (!re.test(s)) continue;
    if (net === 'residential' && !cfVerified) return spoof(name, kind);
    return { traffic_class: 'ai_agent', bot_name: name, ai_kind: kind, confidence: cfVerified ? 95 : 85, reasons: [cfVerified ? 'cf_verified' : 'ua_ai_list'] };
  }
  for (const [re, name] of KNOWN_BOTS) {
    if (!re.test(s)) continue;
    if (cfVerified) return { traffic_class: 'verified_bot', bot_name: name, ai_kind: null, confidence: 95, reasons: ['cf_verified'] };
    if (net === 'residential' && name !== 'WhatsApp' && name !== 'monitor' && name !== 'Lighthouse') return spoof(name, null);
    return { traffic_class: 'declared_bot', bot_name: name, ai_kind: null, confidence: 75, reasons: ['ua_bot_list'] };
  }
  let conf = 0;
  if (!s.trim()) { reasons.push('ua_empty'); conf = Math.max(conf, 80); }
  if (/HeadlessChrome|HeadlessShell|PhantomJS|Puppeteer|Playwright|Selenium/i.test(s)) { reasons.push('ua_headless'); conf = Math.max(conf, 80); }
  else if (s && AUTOMATION.test(s.replace(AUTOMATION_FP, ''))) { reasons.push('ua_automation'); conf = Math.max(conf, 75); }
  if (webdriver) { reasons.push('webdriver'); conf = Math.max(conf, 80); }
  if (noLanguages) { reasons.push('no_languages'); conf = Math.max(conf, 60); }
  // Client Hints تقول Chromium وUA لا يقوله (أو العكس على متصفح يرسلها دائمًا): تزوير UA على الأغلب
  if (chUa && /Chromium|Google Chrome/.test(chUa) && s && !/Chrome|CriOS|Edg|OPR|SamsungBrowser/.test(s)) { reasons.push('ua_hints_mismatch'); conf = Math.max(conf, 65); }
  // المتصفح يرسل Origin مع كل POST؛ غيابه طلب من خارج المتصفح (curl ونحوه)
  if (noOrigin) { reasons.push('no_origin'); conf = Math.max(conf, 70); }
  if (burst) { reasons.push('burst'); conf = Math.max(conf, 45); }
  if (burstSource) { reasons.push('burst_source'); conf = Math.max(conf, 50); }
  if (net === 'datacenter') { reasons.push('datacenter'); conf = conf > 0 ? Math.max(conf, 55) : 35; }
  if (conf >= 45) return { traffic_class: 'suspected_bot', bot_name: null, ai_kind: null, confidence: conf, reasons };
  return { traffic_class: 'human', bot_name: null, ai_kind: null, confidence: (engaged ? 80 : 60) - (reasons.length ? 15 : 0), reasons: reasons.length ? reasons : ['no_signal'] };
}

// ── UTM ومعرّفات النقر: أحرف صغيرة بحد 100، ومعرّف النقر علم وجود بلا قيمته ──
export const CLICK_IDS = Object.freeze(['gclid', 'fbclid', 'ttclid', 'li_fat_id', 'msclkid', 'twclid']);
const UTM_KEYS = ['source', 'medium', 'campaign', 'content', 'term'];
export function cleanUtm(u = {}) {
  const out = {};
  for (const k of UTM_KEYS) {
    const v = String(u?.[k] ?? '').trim().toLowerCase().replace(/[\u0000-\u001f<>"'`]/g, '').slice(0, 100);
    out[`utm_${k}`] = v || null;
  }
  const kind = CLICK_IDS.find((k) => u?.click === k);
  out.click_id_kind = kind || null;
  return out;
}

/** شريحة مدة البقاء من الملي ثانية */
export function dwellBucket(ms) {
  const s = Number(ms) / 1000;
  if (!(s >= 0)) return null;
  if (s < 2) return 'lt2s';
  if (s < 10) return '2-10s';
  if (s < 30) return '10-30s';
  if (s < 120) return '30s-2m';
  if (s < 600) return '2-10m';
  return 'gt10m';
}

// ── التحقق من الحمولة: قائمة مغلقة للمواقع والأحداث، وأطوال محدودة. ما لا يطابق يُرفض بسبب مسمى ──
export const SITES = Object.freeze(['mi-home', 'mi-matrix', 'mi-leaders']);
export const EVENTS = Object.freeze(['view', 'engage', 'cta_click', 'pricing_view', 'signup_start', 'signup_done', 'contact']);
// المسار بلا استعلام. والوسم يُحذف إلا مسار شاشة تطبيق الصفحة الواحدة ('#/tools' في مصفوفة التأثير، كما يرسله miTrackView
// وكما في صفوف المسار القديم)، فيبقى مقيدًا بطوله ومنقّى من غير حروف المسار؛ وأي وسم آخر ('#frag') يُقطع
const FRAG_BAD = /[^\p{L}\p{N}\-._~/%:@!$&()*+,;=]/gu;
export function cleanPath(path) {
  const s = String(path || '');
  const i = s.indexOf('#');
  const main = (i < 0 ? s : s.slice(0, i)).split('?')[0] || '/';
  const frag = i < 0 ? '' : s.slice(i + 1).split('?')[0];
  if (!frag.startsWith('/')) return main;
  const f = frag.replace(FRAG_BAD, '').slice(0, 200);
  return `${main}#${f}`;
}

export function validate(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { reason: 'bad_json' };
  const site = String(p.site || '');
  if (!SITES.includes(site)) return { reason: 'bad_site' };
  const event = String(p.event || 'view');
  if (!EVENTS.includes(event)) return { reason: 'bad_event' };
  const path = String(p.path || '');
  if (!path.startsWith('/') || path.length > 512) return { reason: 'bad_path' };
  const visit = String(p.visit_id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(visit)) return { reason: 'bad_visit' };
  // المُحيل أصلًا ومسارًا وحدهما، فلا يُخزن رمز أو بريد في استعلامه ولو أرسله طلب مزوّر أو نسخة قديمة من السكربت
  let referrer = null;
  if (p.referrer != null && String(p.referrer).length <= 2048) {
    try { const u = new URL(String(p.referrer)); if (/^https?:$/.test(u.protocol)) referrer = `${u.origin}${u.pathname}`.slice(0, 512); } catch { referrer = null; }
  }
  const lang = p.lang == null ? null : clip(p.lang, 35).replace(/[^A-Za-z0-9-]/g, '') || null;
  return {
    ok: {
      site, event, path: cleanPath(path), visit_id: visit,
      title: p.title == null ? null : clip(p.title, 200), referrer, lang,
      vw: Math.max(0, Math.min(10000, Number(p.vw) || 0)),
      webdriver: p.wd === true, noLanguages: p.nl === true, interacted: p.ia === true,
      dwell_ms: Math.max(0, Math.min(864e5, Number(p.dwell) || 0)),
      utm: p.utm && typeof p.utm === 'object' ? p.utm : {},
    },
  };
}

/**
 * الصف المكتوب في page_views: المشتقات وحدها. لا ua ولا ip ولا asn ولا asOrganization، ولا مدينة ولا منطقة.
 * visitor_day تجزئة يومية مملحة مقتطعة تُحسب خارجها (dailyVisitor) وتُمرَّر هنا.
 */
/** هل تحققت Cloudflare من البوت (حقل الخطة المجانية verifiedBotCategory، أو Bot Management إن توفر) */
export const cfVerifiedBot = (cf = {}) => !!(cf?.botManagement?.verifiedBot || String(cf?.verifiedBotCategory || '').trim());

export function buildRow(v, { ua = '', cf = {}, headers = {}, visitorDay = null, burst = false, burstSource = false, noOrigin = false } = {}) {
  const net = netType(cf);
  const engaged = v.event === 'engage' && v.interacted && v.dwell_ms >= 10_000;
  const c = classify({ ua, webdriver: v.webdriver, noLanguages: v.noLanguages, net, chUa: headers['sec-ch-ua'] || '', engaged, burst, burstSource, noOrigin, cfVerified: cfVerifiedBot(cf) });
  const dc = deviceClass(ua, headers['sec-ch-ua-mobile'], v.vw);
  const b = parseBrowser(ua);
  const country = /^[A-Z]{2}$/.test(String(cf?.country || '')) && cf.country !== 'T1' ? cf.country : null;
  return {
    site: v.site, path: v.path, title: v.title, referrer: v.referrer, visit_id: v.visit_id, lang: v.lang,
    event: v.event, source: 'edge', visitor_day: visitorDay,
    device: dc === 'tv' ? 'desktop' : dc, device_class: ['verified_bot', 'declared_bot', 'ai_agent'].includes(c.traffic_class) ? 'bot' : dc,
    browser: b.browser, browser_major: b.browser_major, os: parseOs(ua, headers['sec-ch-ua-platform']), inapp: inAppOf(ua),
    country, net_type: net,
    traffic_class: c.traffic_class, ai_kind: c.ai_kind, bot_name: c.bot_name, confidence: c.confidence, reasons: c.reasons, rule_version: RULE_VERSION,
    ...cleanUtm(v.utm),
    engaged: v.event === 'engage' ? engaged : null,
    dwell_bucket: v.event === 'engage' ? dwellBucket(v.dwell_ms) : null,
  };
}

const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** hash(salt|ip|ua|site) مقتطعًا إلى 16 حرفًا ست عشريًا (64 بت). الملح يومي عشوائي يُتلف بعد يومه، فلا ربط عبر الأيام */
export async function dailyVisitor(salt, ip, ua, site) {
  if (!salt) return null;
  const data = new TextEncoder().encode(`${salt}|${ip || ''}|${ua || ''}|${site || ''}`);
  return hex(await crypto.subtle.digest('SHA-256', data)).slice(0, 16);
}

/** يوم الرياض (UTC+3 بلا توقيت صيفي) لحظة t */
export const riyadhDay = (t = Date.now()) => new Date(t + 3 * 3600e3).toISOString().slice(0, 10);

/**
 * مفتاح حد المعدل لكل مصدر: بصمة لحظية مملحة من العنوان بلا تخزين (Workers Rate Limiting يعدّ في الذاكرة على الحافة).
 * الملح ملح اليوم أو سر العامل، فلا يُعكس المفتاح بتجربة كل عناوين IPv4 كما تُعكس تجزئة بلا ملح.
 */
// مفتاح الحد للشبكة لا للعنوان: IPv6 ببادئته /64 (الجهاز الواحد يبدّل عنوانه داخلها بحرية)، وIPv4 بعنوانه
export function netKey(ip = '') {
  ip = String(ip || '').trim().toLowerCase();
  if (!ip.includes(':')) return ip;
  ip = ip.split('%')[0];
  if (/\d+\.\d+\.\d+\.\d+$/.test(ip)) return ip.replace(/^.*:/, ''); // ::ffff:a.b.c.d
  const [head, tail = null] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail == null ? [] : tail ? tail.split(':') : [];
  const full = tail == null ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map((x) => (x || '0').replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

export async function rateKey(ip, salt = '') {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`rl|${salt}|${netKey(ip)}`))).slice(0, 24);
}
