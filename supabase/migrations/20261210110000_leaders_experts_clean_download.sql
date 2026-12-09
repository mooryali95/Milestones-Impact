-- وثيقة المبادرة (المرحلة 4، قرار المالك 2026-12-09): إذن «تحميل بلا وسم» للخبير المشرف، يمنحه المدير لكل خبير
-- كإذن منسق الجهة (clean_download). الافتراض بلا إذن: الخبير يحمّل النسخة الموسومة بحالتها وحدها
alter table leaders.experts add column if not exists clean_download boolean not null default false;

insert into leaders.schema_migrations (name) values ('20261210110000_leaders_experts_clean_download') on conflict do nothing;
