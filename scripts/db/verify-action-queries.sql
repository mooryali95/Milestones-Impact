-- قراءة فقط: عدد استعلامات القاعدة لكل فعل، وزمن الفعل دافئًا وباردًا (المرحلة أ من تصور السرعة، ترحيل 20261222120000). أعداد وأزمنة وأسماء أفعال وحدها. لا يكتب شيئًا.
-- 0) المجمل منذ بدء العدّ: الطلبات المعدودة، متوسط الاستعلامات للطلب، ومتوسط زمن الاستعلام الواحد
select true as ok, 'منذ ' || coalesce(to_char(min(hour), 'MM-DD HH24:MI'), '-') || ' · طلبات=' || coalesce(sum(n), 0)
  || ' · استعلامات=' || coalesce(sum(db_n), 0)
  || ' · للطلب=' || coalesce(round(sum(db_n)::numeric / nullif(sum(n), 0), 1), 0)
  || ' · زمن الاستعلام=' || coalesce(round(sum(db_ms)::numeric / nullif(sum(db_n), 0)), 0) || 'ms' as detail
from leaders.action_timings where db_n > 0;
-- 1) أكثر 30 فعلًا استعلامًا للطلب الواحد مما له 3 طلبات معدودة على الأقل: الفعل=متوسط الاستعلامات/الأقصى/متوسط زمن الاستعلام/الطلبات
select true as ok, coalesce(string_agg(action || '=' || per || 'q/' || mx || 'q/' || q_ms || 'ms×' || calls, ' | ' order by per desc), 'لا عينات بعد') as detail
from (select action, sum(n) calls, round(sum(db_n)::numeric / nullif(sum(n), 0), 1) per, max(db_max) mx, round(sum(db_ms)::numeric / nullif(sum(db_n), 0)) q_ms
      from leaders.action_timings where db_n > 0 group by action having sum(n) >= 3 order by 3 desc limit 30) s;
-- 2) أثقل 30 فعلًا دافئًا بمجموع الزمن: الفعل=متوسط الدافئ×عدده/متوسط البارد×عدده
select true as ok, coalesce(string_agg(action || '=' || coalesce(warm_ms::text, '-') || 'ms×' || warm || '/' || coalesce(cold_avg::text, '-') || 'ms×' || cold_n, ' | ' order by warm_total desc), 'لا عينات بعد') as detail
from (select action, sum(n) - sum(cold) warm, sum(cold) cold_n, sum(sum_ms) - sum(cold_ms) warm_total,
             round((sum(sum_ms) - sum(cold_ms))::numeric / nullif(sum(n) - sum(cold), 0)) warm_ms,
             round(sum(cold_ms)::numeric / nullif(sum(cold), 0)) cold_avg
      from leaders.action_timings group by action order by 4 desc limit 30) s;
-- 3) حصة القاعدة من زمن الفعل في أثقل 20 فعلًا معدودًا: الفعل=نسبة مجموع زمن الاستعلامات إلى زمن الطلبات (فوق 100% يعني استعلامات تجري معًا)
select true as ok, coalesce(string_agg(action || '=' || share || '%', ' | ' order by total desc), 'لا عينات بعد') as detail
from (select action, sum(sum_ms) total, round(100.0 * sum(db_ms) / nullif(sum(sum_ms), 0)) share
      from leaders.action_timings where db_n > 0 group by action order by 2 desc limit 20) s;
-- 4) الأفعال المسرَّعة يومًا بيوم (UTC) لآخر 7 أيام، فيُقرأ ما قبل النشر وما بعده بلا طرح: اليوم=الدافئ×عدده/البارد×عدده/متوسط الاستعلامات
select true as ok, coalesce(string_agg(action || ' ' || line, ' | ' order by action), 'لا عينات بعد') as detail
from (select action, string_agg(d || '=' || coalesce(warm_ms::text, '-') || 'ms×' || warm || '/' || coalesce(cold_avg::text, '-') || 'ms×' || cold_n || '/' || coalesce(per::text, '-') || 'q', ' ' order by d) as line
      from (select action, to_char(hour, 'MM-DD') d, sum(n) - sum(cold) warm, sum(cold) cold_n,
                   round((sum(sum_ms) - sum(cold_ms))::numeric / nullif(sum(n) - sum(cold), 0)) warm_ms,
                   round(sum(cold_ms)::numeric / nullif(sum(cold), 0)) cold_avg,
                   round(sum(db_n)::numeric / nullif(sum(n) filter (where db_n > 0), 0), 1) per
            from leaders.action_timings
            where hour >= now() - interval '7 days' and action in ('me', 'auth.verify', 'capstone.get', 'models.get', 'models.save', 'xp.dashboard', 'xp.participants', 'coord.participants-export')
            group by 1, 2) x group by action) s;
-- 5) أبطأ 15 ساعة (UTC) في آخر 14 يومًا مما فيها 10 طلبات على الأقل، بترتيب وقوعها: الساعة=الطلبات/المتوسط/ما فوق 3 ثوان/أثقل فعل ومجموع ثوانيه
select true as ok, coalesce(string_agg(to_char(h.hour, 'MM-DD HH24') || 'h=' || calls || '/' || avg_ms || 'ms/' || slow || '/' || top.action || ' ' || top.s || 's', ' | ' order by h.hour), 'لا عينات بعد') as detail
from (select hour, sum(n) calls, round(sum(sum_ms)::numeric / nullif(sum(n), 0)) avg_ms, sum(over_3000) slow
      from leaders.action_timings where hour >= now() - interval '14 days' group by hour having sum(n) >= 10 order by 3 desc limit 15) h
cross join lateral (select t.action, round(t.sum_ms / 1000.0) s from leaders.action_timings t where t.hour = h.hour order by t.sum_ms desc limit 1) top;
-- 6) أبطأ يوم (UTC) في آخر 14 يومًا ساعة بساعة: الساعة=الطلبات/المتوسط/الاستعلامات/متوسط زمن الاستعلام، ثم فتحات شاشة الخبير فيها
with d as (select date_trunc('day', hour) as day from leaders.action_timings where hour >= now() - interval '14 days' group by 1 having sum(n) >= 50 order by sum(sum_ms)::numeric / sum(n) desc limit 1),
     x as (select hour, sum(n) calls, round(sum(sum_ms)::numeric / nullif(sum(n), 0)) avg_ms, sum(db_n) q, round(sum(db_ms)::numeric / nullif(sum(db_n), 0)) q_ms,
                  coalesce(sum(n) filter (where action in ('xp.dashboard', 'xp.participants')), 0) xp
           from leaders.action_timings, d where date_trunc('day', hour) = d.day group by hour)
select true as ok, coalesce(string_agg(to_char(hour, 'MM-DD HH24') || 'h=' || calls || '/' || avg_ms || 'ms/' || coalesce(q, 0) || 'q/' || coalesce(q_ms, 0) || 'ms/خبير ' || xp, ' | ' order by hour), 'لا عينات بعد') as detail from x;
