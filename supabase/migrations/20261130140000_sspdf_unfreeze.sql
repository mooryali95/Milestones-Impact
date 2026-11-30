-- ════════════════════════════════════════════════════════════════
-- إلغاء تجميد SSPDF: قرار المالك 2026-11-29 «فصل لا تجميد» (يلغي D13). SSPDF تطبيق قائم يجب أن يعمل، لا حذف ولا إيقاف
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant دوال leaders-api وadmin-api لا تقرأ مخطط sspdf، فهو يعيد صلاحيات تطبيق SSPDF وحده
-- يعيد ما سحبه 20261107110000_sspdf_freeze لدور authenticated وحده (التطبيق لا يعمل إلا بعد الدخول):
-- usage على المخطط، وقراءة الجداول وكتابتها، واستعمال التسلسلات، والصلاحيات الافتراضية لها، وتنفيذ الدوال الثلاث التي يناديها التطبيق وحدها.
-- لا يعيد شيئًا لـ anon ولا لـ public: الترحيل الوحيد في المستودع الذي منح صلاحية في sspdf قبل التجميد
-- (20261021130000_definer_functions) منح authenticated تنفيذ bootstrap_admin وسحبه صراحة من public وanon.
-- RLS لا تُمس، ويفشل الترحيل قبل أي منح إن وُجد جدول بلا RLS أو عرض يتخطاها. لا يمس مخططًا غير sspdf.
-- بعد التطبيق: أعيدوا sspdf إلى Exposed schemas (Settings ← API) إن كان أُخرج، وسياسات using (true) يرفضها الترحيل نفسه.
-- الخطة: docs/ops/2026-11-29-فصل-sspdf-v1.md (المرحلة م0). آمن لإعادة التشغيل، ولا يفعل شيئًا إن لم يوجد المخطط أو الدور.

do $$
declare t text; f regprocedure;
begin
  if to_regnamespace('sspdf') is null then
    raise notice 'sspdf: المخطط غير موجود، لا شيء يُعاد';
    return;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    raise notice 'sspdf: الدور authenticated غير موجود، لا شيء يُعاد';
    return;
  end if;
  -- الحماية قبل أي منح: جدول بلا RLS أو عرض بلا security_invoker يوقف الترحيل كله
  for t in select c.relname from pg_class c where c.relnamespace = 'sspdf'::regnamespace
             and c.relkind in ('r', 'p') and not c.relrowsecurity loop
    raise exception 'sspdf.%: جدول بلا RLS، فعّل RLS عليه قبل إلغاء التجميد', t;
  end loop;
  for t in select c.relname from pg_class c where c.relnamespace = 'sspdf'::regnamespace
             and (c.relkind = 'm' or (c.relkind = 'v'
               and not coalesce('security_invoker=true' = any(c.reloptions)
                             or 'security_invoker=on' = any(c.reloptions), false))) loop
    raise exception 'sspdf.%: عرض يتخطى RLS (مادي أو بلا security_invoker)، عالجه قبل إلغاء التجميد', t;
  end loop;
  -- سياسة مفتوحة (using أو with check = true) تكشف بيانات SSPDF لكل مستخدم مسجّل في المشروع، ومنهم مشاركو تطبيق القادة: يوقف الترحيل
  for t in select format('%s.%s', tablename, policyname) from pg_policies where schemaname = 'sspdf'
             and (lower(coalesce(qual, '')) in ('true', '(true)') or lower(coalesce(with_check, '')) in ('true', '(true)')) loop
    raise exception 'sspdf.%: سياسة مفتوحة للجميع، ضيّقها قبل إلغاء التجميد', t;
  end loop;
  grant usage on schema sspdf to authenticated;
  grant select, insert, update, delete on all tables in schema sspdf to authenticated;
  grant usage, select on all sequences in schema sspdf to authenticated;
  alter default privileges in schema sspdf grant select, insert, update, delete on tables to authenticated;
  alter default privileges in schema sspdf grant usage, select on sequences to authenticated;
  -- الدوال: ما يناديه التطبيق بـ rpc وحده (SSPDF/src/lib/repository.js)، لا كل الدوال ولا صلاحية افتراضية لها
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'sspdf'::regnamespace
             and p.proname in ('bootstrap_admin', 'create_project_with_admin', 'project_has_admin') loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

insert into leaders.schema_migrations (name) values ('20261130140000_sspdf_unfreeze') on conflict do nothing;
