-- ════════════════════════════════════════════════════════════════
-- أيام التدريب بالمجموعات (باني الرحلة v4، المرحلة 1 «الندوة»): مجموعة الجلسة ومفتاح يومها وهدفه، وعلَم العد بالأيام للدفعة،
-- وربط الجلسة الجماعية مع المستشار بمجموعة الدفعة
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله لا تُقرأ الأعمدة الجديدة (nadwa-days.ts: daysReady يسأل عنها مرة)، فتقول شبكة الأيام «غير مفعّلة بعد» وتُرفض كتاباتها بـnot_migrated،
-- والعد والرحلة والحضور كما كانت حرفيًا لكل دفعة، والجلسة الجماعية تُحفظ بلا ربط المجموعة
-- 1. workshop_sessions.group_id: مجموعة الدفعة التي يخصها اليوم. فارغ = الجلسة لكل أعضاء دفعتها كما كانت كل جلسة قائمة.
--    حذف المجموعة يفرغه ولا يحذف الجلسة ولا حضورها.
-- 2. workshop_sessions.day_key: مفتاح اليوم («يوم 1»...). نسخ اليوم لمجموعة أخرى يحمل المفتاح نفسه، فيُعد حضور المشارك
--    بعدد المفاتيح المختلفة. فارغ = السلوك القديم حرفيًا. فريد مع الدفعة ونشاط الحضور والمجموعة.
-- 3. workshop_sessions.day_goal_ar: هدف تعلم واحد لليوم يراه المشارك والمدرب.
-- 4. cohorts.day_counting: علَم العد بالأيام، يكتبه مولّد شبكة الأيام وحده. فارغ أو false = العد القديم.
-- 5. coaching_groups.cohort_group_id: ربط اختياري للجلسة الجماعية بمجموعة الدفعة.
-- أعمدة فارغة بلا قيمة افتراضية على جداول قائمة: لا إعادة كتابة، ولا يتغير عدّ أحد بتطبيقه. آمن لإعادة التشغيل.
-- الرجوع: الأعمدة لا يقرؤها إلا ما يسأل عنها أولًا، فتركها فارغة يعيد السلوك القديم كاملًا بلا حذف.

alter table leaders.workshop_sessions add column if not exists group_id uuid references leaders.cohort_groups (id) on delete set null;
alter table leaders.workshop_sessions add column if not exists day_key text;
alter table leaders.workshop_sessions add column if not exists day_goal_ar text;
alter table leaders.workshop_sessions drop constraint if exists workshop_sessions_day_key_check;
alter table leaders.workshop_sessions add constraint workshop_sessions_day_key_check check (day_key is null or char_length(day_key) between 1 and 40);
alter table leaders.workshop_sessions drop constraint if exists workshop_sessions_day_goal_check;
alter table leaders.workshop_sessions add constraint workshop_sessions_day_goal_check check (day_goal_ar is null or char_length(day_goal_ar) <= 300);
drop index if exists leaders.workshop_sessions_day_uidx;
create unique index if not exists workshop_sessions_day_uidx on leaders.workshop_sessions (cohort_id, requirement_id, group_id, day_key)
  where day_key is not null and group_id is not null;
create index if not exists workshop_sessions_group_idx on leaders.workshop_sessions (group_id) where group_id is not null;

alter table leaders.cohorts add column if not exists day_counting boolean;

alter table leaders.coaching_groups add column if not exists cohort_group_id uuid references leaders.cohort_groups (id) on delete set null;
create index if not exists coaching_groups_cohort_group_idx on leaders.coaching_groups (cohort_group_id) where cohort_group_id is not null;

-- الجداول الثلاثة مقفلة أصلًا (RLS مفعّل، والوصول لـservice_role وحده): لا سياسة جديدة، والأعمدة ترث ذلك
alter table leaders.workshop_sessions enable row level security;
alter table leaders.coaching_groups enable row level security;

insert into leaders.schema_migrations (name) values ('20261201500000_leaders_nadwa_days') on conflict do nothing;
