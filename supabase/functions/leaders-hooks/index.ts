// ════════════════════════════════════════════════════════════════
// leaders-hooks: استقبال webhook منصات الحجز ومزوّد البريد لتطبيق القادة
// ════════════════════════════════════════════════════════════════
// تُنشر بلا تحقق JWT (verify_jwt = false) لأن Cal.com وCalendly لا يرسلان
// توكن Supabase؛ الحماية توقيع HMAC بسرّ مشترك يُتحقق منه قبل أي كتابة.
//   Cal.com:  https://<project>.supabase.co/functions/v1/leaders-hooks?p=calcom    (LEADERS_CALCOM_SECRET)
//   Calendly: https://<project>.supabase.co/functions/v1/leaders-hooks?p=calendly  (LEADERS_CALENDLY_KEY)
//   Resend:   https://<project>.supabase.co/functions/v1/leaders-hooks?p=resend    (LEADERS_RESEND_WEBHOOK_SECRET) حالة تسليم البريد
// وتخدم رابط تقويم الإدارة (GET ‎/calendar/<token>.ics‎، calendar-feed.ts): التقويم الخارجي لا يرسل توكن Supabase كذلك.
// والإلغاء بنقرة من ترويسة List-Unsubscribe (‎?unsubscribe=<token>‎، RFC 8058): برنامج البريد مثلهما، والرمز الموقَّع هو المفتاح.
// GET على العنوان (بمزود أو بلا مزود) فحص صحة بلا أثر: {"success":true,"fn":"leaders-hooks"}.
import { alertOps, Fail, unsubscribeRequest } from '../leaders-api/core.ts';
import { bookingWebhook } from '../leaders-api/activities.ts';
import { deliveryWebhook } from '../leaders-api/mail-delivery.ts';
import { calendarFeed } from '../leaders-api/calendar-feed.ts';
import { healthCheck } from '../_shared/health.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const feed = await calendarFeed(req);
  if (feed) return feed;
  // قبل فحص الصحة، فـGET على رابط الإلغاء يحوّل إلى التفضيلات. الرمز لا يُكتب في السجل
  const unsub = new URL(req.url).searchParams.get('unsubscribe');
  if (unsub !== null) {
    try { return await unsubscribeRequest(req, unsub); } catch (e) {
      console.error('leaders-hooks unsubscribe:', (e as Error)?.message || e);
      return new Response('unavailable', { status: 503 });
    }
  }
  // GET فحص صحة بلا أثر لدخان ما بعد النشر والمراقب (_shared/health.ts)، والخطاف POST وحده
  const health = healthCheck(req, 'leaders-hooks');
  if (health) return health;
  if (req.method !== 'POST') return json({ success: false }, 405);
  const provider = new URL(req.url).searchParams.get('p') || '';
  if (!['calcom', 'calendly', 'resend'].includes(provider)) return json({ success: false, message: 'unknown provider' }, 404);
  try {
    const raw = await req.text();
    return json(provider === 'resend' ? await deliveryWebhook(raw, req.headers) : await bookingWebhook(provider, raw, req.headers));
  } catch (e) {
    if (e instanceof Fail) {
      // سر غائب أو دُوّر ولم يُحدَّث: حالة التسليم تقف بصمت، فيُنبَّه المالك (والمهلة عند alertOps). طلب بلا توقيع يُرفض بلا تنبيه
      if (provider === 'resend' && ['config', 'signature'].includes(String(e.code)) && req.headers.get('svix-signature')) {
        await alertOps('leaders-hooks', { provider, message: e.code === 'config' ? 'سر إشعارات Resend غير مضبوط، فلا تصل حالة تسليم البريد' : 'إشعار Resend بتوقيع لا يطابق: راجع LEADERS_RESEND_WEBHOOK_SECRET' }).catch((x) => console.error('alert:', x));
      }
      return json({ success: false, code: e.code }, e.status);
    }
    console.error('leaders-hooks:', e);
    await alertOps('leaders-hooks', { provider, message: String((e as Error)?.message || e).slice(0, 300) });
    return json({ success: false }, 500);
  }
});
