-- قراءة فقط: هل تُقرأ حالة تسليم البريد من المزوّد (المرحلة ج من التنبيهات، ترحيل 20261224130000). أعداد وحدها، بلا عناوين ولا أسماء
-- 0) الأعمدة الثلاثة قائمة
select count(*) = 3 as ok, coalesce(string_agg(column_name, ', ' order by column_name), '-') as detail
from information_schema.columns where table_schema = 'leaders' and table_name = 'mail_events' and column_name in ('delivery', 'delivery_at', 'delivery_cleared_at');
-- 1) ما خرج في آخر ثلاثة أيام وله رقم عند المزوّد، وكم قُرئت حالته. الخارج موجود والمقروء صفر بعد مرور المهمة الساعية = المفتاح للإرسال وحده أو تعذّر الاتصال
select true as ok, 'خرج=' || count(*) || ' · قُرئ=' || count(delivery_at) || ' · آخر قراءة=' || coalesce(to_char(max(delivery_at), 'MM-DD HH24:MI'), 'لا قراءة بعد') as detail
from leaders.mail_events where status = 'sent' and resend_id is not null and created_at > now() - interval '3 days';
-- 2) الحالات المقروءة أعدادًا
select true as ok, 'وصل=' || count(*) filter (where delivery = 'delivered') || ' · ارتدّ أو أُوقف=' || count(*) filter (where delivery in ('bounced', 'complained', 'suppressed'))
  || ' · غير ذلك=' || count(*) filter (where delivery not in ('delivered', 'bounced', 'complained', 'suppressed')) as detail
from leaders.mail_events;
-- 3) آخر ثلاث مرات للمهام المجدولة وما فشل فيها
select true as ok, coalesce(string_agg(job || ' ' || to_char(started_at, 'MM-DD HH24:MI') || ' فشل=' || cardinality(failed), ' | ' order by started_at desc), 'لا تشغيل') as detail
from (select job, started_at, failed from leaders.cron_runs order by started_at desc limit 3) s;
