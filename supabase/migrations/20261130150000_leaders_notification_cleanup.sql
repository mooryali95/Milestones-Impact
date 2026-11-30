-- ════════════════════════════════════════════════════════════════
-- تنظيف مقتطفات الإشعارات وإغلاق «ينتظرك» القديم (H17 في مقترح إصلاح لوحة الخبير، المرحلة 2)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant بيانات فقط في participant_notifications. الدوال الأقدم تكتب المقتطف بالطريقة القديمة حتى تُنشر، ولا تقرأ ما يغيّره
-- 1) المقتطف كان يبدأ بسطر المعاينة المخفي وذيله (&#8203; و&zwnj; مكررة) وتبقى فيه رموز HTML خامًا، ويُقص عند 600 حرف في وسط كلمة.
--    يُحذف سطر المعاينة، وتُفك الرموز الشائعة وتُحذف المحارف التي لا تُرى، ويُقص المقطوع عند حد كلمة بعلامة حذف (excerptOf في mail.ts).
-- 2) «ينتظرك» القديم الذي أُنجز عمله يُغلق (resolved_at):
--    مرجع model:<المشارك>:<النموذج> وتسليمه لم يعد بانتظار المراجعة، وبطاقة المبادرة القديمة بلا مرجع (قبل إلزام noteRef)
--    ولا بطاقة بانتظار الاعتماد لمشاركها، ووثيقة المبادرة بلا مرجع ولم تعد بانتظار المراجعة.
-- restore: update leaders.participant_notifications n set excerpt = b.excerpt, resolved_at = b.resolved_at, ref = b.ref from leaders.backup_20261130_notification_cleanup b where n.id = b.id
create table if not exists leaders.backup_20261130_notification_cleanup as
  select id, excerpt, resolved_at, ref from leaders.participant_notifications
   where excerpt ~ '&[A-Za-z#0-9]+;' or excerpt ~ '[​-‏ ]' or length(excerpt) >= 600
      or (action_until is not null and resolved_at is null);
alter table leaders.backup_20261130_notification_cleanup enable row level security;

-- 1) المقتطف: سطر المعاينة (ينتهي بذيل &zwnj; المكرر) ثم الرموز
update leaders.participant_notifications n
   set excerpt = btrim(regexp_replace(regexp_replace(regexp_replace(
         replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
           regexp_replace(n.excerpt, '^[^\n]*(&#8203;|&zwnj;)[^\n]*\n', ''),
           '&nbsp;', ' '), '&zwnj;', ''), '&zwj;', ''), '&#8203;', ''), '&#9670;', ''), '&quot;', '"'), '&#39;', ''''), '&lt;', '<'), '&gt;', '>'), '&amp;', '&'),
         '[​-‏⁠﻿]', '', 'g'), ' ', ' ', 'g'), '[ \t]+', ' ', 'g'))
  from leaders.backup_20261130_notification_cleanup b
 where b.id = n.id and n.excerpt is not null;

-- المقطوع عند 600 حرف بلا حد كلمة: يُقص عند آخر مسافة وبعلامة حذف
update leaders.participant_notifications n
   set excerpt = regexp_replace(n.excerpt, '\s+\S*$', '') || '…'
  from leaders.backup_20261130_notification_cleanup b
 where b.id = n.id and length(n.excerpt) >= 599 and n.excerpt !~ '…$' and n.excerpt ~ '\s';

-- 2) «ينتظرك» أُنجز عمله
update leaders.participant_notifications n
   set resolved_at = now()
 where n.action_until is not null and n.resolved_at is null and n.ref like 'model:%'
   and not exists (
     select 1 from leaders.model_submissions s
      where s.status = 'submitted' and n.ref = 'model:' || s.participant_id || ':' || s.model_id);

update leaders.participant_notifications n
   set resolved_at = now()
 where n.action_until is not null and n.resolved_at is null and n.ref is null
   and n.title like 'بطاقة مبادرة بانتظار اعتمادك:%'
   and not exists (
     select 1 from leaders.model_submissions s join leaders.learning_models m on m.id = s.model_id
      where s.participant_id = n.about_participant_id and s.status = 'submitted' and m.key = 'initiative-charter');

update leaders.participant_notifications n
   set resolved_at = now()
 where n.action_until is not null and n.resolved_at is null and (n.ref is null or n.ref like 'capstone:%')
   and (n.title like 'وثيقة مبادرة بانتظار مراجعتك%' or n.title like 'وثيقة مبادرة معلّقة بعد انتهاء الدفعة%' or n.ref like 'capstone:%')
   and not exists (
     select 1 from leaders.capstones c where c.participant_id = n.about_participant_id and c.status = 'submitted');

-- ما بقي مفتوحًا من وثيقة المبادرة بلا مرجع يأخذ مرجعه، فيغلقه قرار المراجعة القادم ويجد رابطه في الصندوق
update leaders.participant_notifications n
   set ref = 'capstone:' || n.about_participant_id
 where n.ref is null and n.about_participant_id is not null and n.action_until is not null and n.resolved_at is null
   and (n.title like 'وثيقة مبادرة بانتظار مراجعتك%' or n.title like 'وثيقة مبادرة معلّقة بعد انتهاء الدفعة%');

insert into leaders.schema_migrations (name) values ('20261130150000_leaders_notification_cleanup') on conflict do nothing;
