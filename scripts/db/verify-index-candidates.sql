-- قراءة فقط: أين تُقرأ الجداول مسحًا كاملًا، وأي فهارس لا تُستعمل (المرحلة 2). أسماء جداول وفهارس وأعداد وحدها، بلا صف من البيانات.
-- الغرض: ألا يُضاف فهرس إلا لجدول تُثبت الأرقام أنه يُمسح كثيرًا وهو كبير، وأن يُعرف ما لا يُستعمل قبل اقتراح أي جديد.
-- 0) منذ متى تُجمع الإحصاءات
select true as ok, 'الإحصاءات منذ ' || coalesce(to_char(stats_reset, 'YYYY-MM-DD HH24:MI'), 'بدء القاعدة') as detail
from pg_stat_database where datname = current_database();
-- 1) أكثر 25 جدولًا صفوفًا مقروءة بالمسح الكامل: الجدول=مسحات/صفوف مقروءة بالمسح/قراءات بالفهرس/الصفوف الحية
select true as ok, coalesce(string_agg(t || '=' || seq_scan || '/' || seq_tup_read || '/' || idx_scan || '/' || n_live_tup, ' | ' order by seq_tup_read desc), 'لا شيء') as detail
from (select schemaname || '.' || relname t, seq_scan, seq_tup_read, coalesce(idx_scan, 0) idx_scan, n_live_tup
      from pg_stat_user_tables where schemaname in ('leaders', 'public') and relname not like 'backup\_%'
      order by seq_tup_read desc limit 25) s;
-- 2) جداول فوق 1000 صف يغلب عليها المسح الكامل (مسحات أكثر من قراءات الفهرس)
select true as ok, coalesce(string_agg(t || '=' || seq_scan || ' مسحًا/' || idx_scan || ' بالفهرس/' || n_live_tup || ' صفًا', ' | ' order by seq_tup_read desc), 'لا شيء') as detail
from (select schemaname || '.' || relname t, seq_scan, coalesce(idx_scan, 0) idx_scan, n_live_tup, seq_tup_read
      from pg_stat_user_tables where schemaname in ('leaders', 'public') and relname not like 'backup\_%'
        and n_live_tup > 1000 and seq_scan > coalesce(idx_scan, 0)) s;
-- 3) فهارس لم تُستعمل قط (عدا المفاتيح والقيود الفريدة): الفهرس=حجمه
select true as ok, count(*) || ' فهرسًا: ' || coalesce(string_agg(i || '=' || sz, ' | ' order by bytes desc), 'لا شيء') as detail
from (select s.schemaname || '.' || s.indexrelname i, pg_size_pretty(pg_relation_size(s.indexrelid)) sz, pg_relation_size(s.indexrelid) bytes
      from pg_stat_user_indexes s join pg_index x on x.indexrelid = s.indexrelid
      where s.schemaname in ('leaders', 'public') and s.idx_scan = 0 and not x.indisunique and not x.indisprimary
      order by pg_relation_size(s.indexrelid) desc limit 40) u;
-- 4) جداول النسخ المتراكمة: العدد والحجم الكلي (جرد للمرحلة 7، لا حذف)
select true as ok, count(*) || ' جدول نسخ · ' || pg_size_pretty(coalesce(sum(pg_total_relation_size(c.oid)), 0)) as detail
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and n.nspname in ('leaders', 'public') and c.relname like 'backup\_%';
