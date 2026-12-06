-- ════════════════════════════════════════════════════════════════
-- بريد المشارك مطبَّع في القاعدة: email = lower(btrim(email))
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant لا شفرة تعتمد عليه: كل كاتب للبريد يطبّعه قبله (normalizeEmail)، والقراءة بالقيمة المطبَّعة كما كانت
-- كل بحث عن مشارك ببريده يطبّعه ثم يطابقه حرفيًا (participantByEmail)، فصف قديم بأحرف كبيرة أو فراغ لا يُوجد به.
--   1. يطبّع البريد القائم حيث لا يصطدم: لا حساب آخر ولا بريد بديل (participant_emails) بالقيمة المطبَّعة نفسها،
--      ولا صفّان قائمان يؤولان إليها معًا. المصطدم يُترك كما هو لقرار الإدارة (الربط من «البريد والحسابات المرتبطة»).
--   2. القيد participants_email_normalized يُضاف NOT VALID ثم يُتحقق منه، وذلك فقط إن لم يبق صف مخالف: القيد يُفحص
--      عند كل تحديث للصف كله، فلو أُضيف وبقي صف مصطدم لفشل كل تحديث له (دخوله مثلًا). إن بقي مخالف يؤجَّل القيد.
--      التأجيل لا يُصلحه خط النشر وحده: الترحيل يسجّل نفسه في schema_migrations في الحالتين فلا يُعاد تلقائيًا،
--      وفحص الانجراف الليلي (snapshot.mjs --check) يبقى أحمر لغياب القيد عن الإنتاج. بعد حل التصادم يُنفَّذ نص هذا
--      الملف يدويًا (آمن الإعادة) أو ترحيل لاحق بالكتلة نفسها. قبل النشر: scripts/db/verify-participant-email-collisions.sql
--      (قراءة فقط) يعطي عدد التصادم؛ صفر يعني أن القيد سيُضاف ويُتحقق منه.
-- الإشعار يذكر الأعداد وحدها، بلا بريد (حد أدنى للبيانات).
-- جدول النسخة يحفظ المعرّف والبريد قبل التطبيع للصفوف التي تغيّرت وحدها، ويُحذف بقرار المالك بعد التحقق.
-- إعادة التشغيل آمنة: لا يُطبَّع إلا المخالف، والقيد يُضاف مرة واحدة. ذري: التطبيق يلف الترحيل في معاملة واحدة.
-- restore: alter table leaders.participants drop constraint if exists participants_email_normalized;
--          update leaders.participants p set email = b.email from leaders.backup_20261206_participant_email b where b.id = p.id;

-- البنية وحدها هنا (where false)، والصفوف تُحفظ داخل الكتلة قبل تحديثها مباشرة، فتلحق بها إعادة التشغيل بعد حل تصادم
create table if not exists leaders.backup_20261206_participant_email as
  select id, email, now() as backed_up_at from leaders.participants where false;
alter table leaders.backup_20261206_participant_email enable row level security;
revoke all on leaders.backup_20261206_participant_email from anon, authenticated;

do $$
declare
  v_fixed int := 0;
  v_skipped int := 0;
  v_left int := 0;
begin
  drop table if exists _email_norm, _email_norm_safe;
  create temp table _email_norm on commit drop as
    select p.id, p.email as old_email, lower(btrim(p.email)) as new_email
    from leaders.participants p
    where p.email is not null and p.email <> lower(btrim(p.email));

  -- المصطدم: قيمته المطبَّعة لحساب آخر (بأي حالة أحرف)، أو لصفّين قائمين معًا، أو بريد بديل لأي حساب
  create temp table _email_norm_safe on commit drop as
    select n.* from _email_norm n
    where not exists (select 1 from leaders.participants o where o.id <> n.id and lower(btrim(o.email)) = n.new_email)
      and not exists (select 1 from leaders.participant_emails a where lower(a.email) = n.new_email);

  select count(*) into v_skipped from _email_norm n where not exists (select 1 from _email_norm_safe s where s.id = n.id);

  insert into leaders.backup_20261206_participant_email (id, email, backed_up_at)
    select s.id, s.old_email, now() from _email_norm_safe s
    where not exists (select 1 from leaders.backup_20261206_participant_email b where b.id = s.id);

  update leaders.participants p set email = s.new_email
    from _email_norm_safe s
    where p.id = s.id and p.email = s.old_email;
  get diagnostics v_fixed = row_count;

  select count(*) into v_left from leaders.participants where email is not null and email <> lower(btrim(email));

  if v_left = 0 then
    if not exists (select 1 from pg_constraint where conname = 'participants_email_normalized' and conrelid = 'leaders.participants'::regclass) then
      alter table leaders.participants add constraint participants_email_normalized check (email = lower(btrim(email))) not valid;
    end if;
    if exists (select 1 from pg_constraint where conname = 'participants_email_normalized' and conrelid = 'leaders.participants'::regclass and not convalidated) then
      alter table leaders.participants validate constraint participants_email_normalized;
    end if;
  end if;

  raise notice 'participant email normalize: fixed=%, skipped_collisions=%, remaining_unnormalized=%, constraint=%',
    v_fixed, v_skipped, v_left, case when v_left = 0 then 'validated' else 'deferred' end;
end $$;

insert into leaders.schema_migrations (name) values ('20261206110000_leaders_participant_email_normalized') on conflict do nothing;
