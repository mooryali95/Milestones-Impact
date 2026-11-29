-- ════════════════════════════════════════════════════════════════
-- تجميد خصم التأخير للدفعات الجارية (C1 في مقترح إصلاح لوحة الخبير، قرار المالك 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant إعداد في programs.final_eval فقط. الدوال الأقدم لا تقرأ late_penalty فتخصم نصف معلم كما كانت حتى تُنشر
-- كل برنامج له دفعة جارية أو لم تبدأ بعد (البرنامج غير مؤرشف، والدفعة غير افتراضية ولم تنته) يُضبط فيه late_penalty = 0، ويرتفع إصدار المعادلة
-- (final.js finalConfig) فتحمل التقييمات المرفوعة بعده إصدارها الجديد. ما رُفع قبله يبقى بلقطته.
-- البرامج الجديدة بعد الترحيل تأخذ الافتراضي (FINAL_DEFAULTS.late_penalty = 50) ما لم يضبطه الأدمن.
-- restore: update leaders.programs p set final_eval = b.b::jsonb from leaders.backup_20261130_freeze_late_penalty b where p.id = b.ref
create table if not exists leaders.backup_20261130_freeze_late_penalty as
  select id ref, final_eval::text b from leaders.programs;
alter table leaders.backup_20261130_freeze_late_penalty enable row level security;

update leaders.programs p
   set final_eval = coalesce(p.final_eval, '{}'::jsonb)
         || jsonb_build_object(
              'late_penalty', 0,
              'version', coalesce(case when p.final_eval->>'version' ~ '^\d+$' then (p.final_eval->>'version')::int end, 1) + 1,
              'effective_from', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')),
       updated_at = now()
 where p.archived_at is null
   and exists (
         select 1 from leaders.cohorts c
          where c.program_id = p.id and not coalesce(c.is_default, false)
            and (c.ends_on is null or c.ends_on >= current_date))
   and coalesce(case when p.final_eval->>'late_penalty' ~ '^-?\d+(\.\d+)?$' then (p.final_eval->>'late_penalty')::numeric end, 50) <> 0;

insert into leaders.schema_migrations (name) values ('20261130090000_leaders_freeze_late_penalty') on conflict do nothing;
