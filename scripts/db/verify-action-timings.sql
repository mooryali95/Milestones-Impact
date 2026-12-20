-- قراءة فقط: زمن أفعال leaders-api وسجل المهمة الساعية (المرحلة 0، ترحيل 20261220100000). أعداد وأزمنة وأسماء أفعال وحدها. لا يكتب شيئًا.
-- 0) المجمل منذ بدء القياس: الطلبات، المتوسط، نسبة ما فوق 800 و1500 و3000 مللي ثانية، الأخطاء، الإقلاع البارد ومتوسطه
select true as ok, 'منذ ' || coalesce(to_char(min(hour), 'MM-DD HH24:MI'), '-') || ' · طلبات=' || coalesce(sum(n), 0)
  || ' · متوسط=' || coalesce(round(sum(sum_ms)::numeric / nullif(sum(n), 0)), 0) || 'ms'
  || ' · فوق800=' || coalesce(round(100.0 * sum(over_800) / nullif(sum(n), 0), 1), 0) || '%'
  || ' · فوق1500=' || coalesce(round(100.0 * sum(over_1500) / nullif(sum(n), 0), 1), 0) || '%'
  || ' · فوق3000=' || coalesce(round(100.0 * sum(over_3000) / nullif(sum(n), 0), 1), 0) || '%'
  || ' · أخطاء=' || coalesce(sum(errors), 0)
  || ' · بارد=' || coalesce(sum(cold), 0) || ' بمتوسط ' || coalesce(round(sum(cold_ms)::numeric / nullif(sum(cold), 0)), 0) || 'ms' as detail
from leaders.action_timings;
-- 1) أثقل 30 فعلًا بمجموع الزمن: الفعل=العدد/المتوسط/الأقصى/ما فوق 1500
select true as ok, coalesce(string_agg(action || '=' || calls || '/' || avg_ms || 'ms/' || max_ms || 'ms/' || slow, ' | ' order by total desc), 'لا عينات بعد') as detail
from (select action, sum(n) calls, round(sum(sum_ms)::numeric / nullif(sum(n), 0)) avg_ms, max(max_ms) max_ms, sum(over_1500) slow, sum(sum_ms) total
      from leaders.action_timings group by action order by sum(sum_ms) desc limit 30) s;
-- 2) أبطأ 20 فعلًا بالمتوسط مما له 5 طلبات على الأقل
select true as ok, coalesce(string_agg(action || '=' || avg_ms || 'ms×' || calls, ' | ' order by avg_ms desc), 'لا شيء') as detail
from (select action, sum(n) calls, round(sum(sum_ms)::numeric / nullif(sum(n), 0)) avg_ms
      from leaders.action_timings group by action having sum(n) >= 5 order by 3 desc limit 20) s;
-- 3) المهمة الساعية: التشغيلات، المتوسط والأقصى، ما لم يكتمل، والخطوات الفاشلة بعدد مرات فشلها
select true as ok, 'تشغيلات=' || count(*) || ' · متوسط=' || coalesce(round(avg(ms)), 0) || 'ms · أقصى=' || coalesce(max(ms), 0) || 'ms · غير مكتمل='
  || count(*) filter (where finished_at is null)
  || ' · فاشل: ' || coalesce((select string_agg(s || '×' || c, ' · ' order by c desc) from (select s, count(*) c from leaders.cron_runs r, unnest(r.failed) s group by s) f), 'لا شيء') as detail
from leaders.cron_runs;
