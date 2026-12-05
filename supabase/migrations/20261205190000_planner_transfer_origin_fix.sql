-- ════════════════════════════════════════════════════════════════
-- المخطِّط: نقل الملكية يعمل، ووسم «manzuma» لا يضعه إلا من له حقه (عيبا قاعدة البيانات 2 و3، 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- أ) planner_transfer_ownership كانت تُدرج في planner_project_shares عمودًا اسمه shared_email، وليس في الجدول عمود بهذا الاسم
--    (أعمدته: id, project_id, shared_with, permission, shared_by, created_at)، فيفشل كل نقل ملكية بـ«column does not exist».
--    الإصلاح: الإدراج بالأعمدة الموجودة وحدها، وحذف قراءة البريد التي لا تُستعمل إلا له (الحد الأدنى في البيانات:
--    المشاركة تعرّف صاحبها بمعرّفه، والبريد في planner_profiles مصدره الواحد). عدا ذلك السلوك كما هو حرفًا.
-- ب) origin = 'manzuma' خارج حد المشاريع (eco_planner_project_limit لا يعد إلا native) وتقرؤه أدوار المنظومة (manzuma وowner)
--    كلها. وكان أي عضو معتمد يضعه بنفسه: يُدرج خطته بـ'manzuma' فيتجاوز الحد، أو يقلب خطة قائمة فيحرر من حده ويكشفها
--    لأدوار المنظومة. الإصلاح: زناد BEFORE INSERT OR UPDATE OF origin يُبقي الوسم على من له حقه: دور manzuma أو owner
--    المعتمد (planner_is_manzuma)، أو الخادم بمفتاح الخدمة (لا جلسة مستخدم، ولا دور anon أو authenticated).
--    لغيرهم لا يُرفض الحفظ بل يُصحَّح الوسم: الإدراج الجديد يصير native (فيمر على زناد الحد بعده، فاسمه يسبقه أبجديًا)،
--    والتحديث يُبقي الوسم القديم. فحفظ عضو مشارك في خطة منظومة (upsert يعيد الصف كما قرأه) يبقى يعمل كما كان.
--    سياسة القراءة لا تتغير: هي تقصر خطط المنظومة على أدوار المنظومة أصلًا، والكشف كان من وضع الوسم لا منها.
--    لا يمس صفًا قائمًا: ما وُسم قبل الترحيل يبقى، ومراجعته بقرار المالك.
-- مشروط: إن غاب الجدول أو الدالة في القاعدة الهدف (تطبيق المخطِّط مشارك) فلا شيء يتغير. آمن لإعادة التشغيل، ولا بيانات تتغير.
-- الإرجاع: drop trigger eco_planner_origin_guard on public.planner_projects; drop function public.eco_planner_origin_guard();
--   ونص planner_transfer_ownership السابق في supabase/schema/baseline.sql (يعيد العيب، فلا يُرجع إلا لسبب).

do $mig$
begin
  if to_regprocedure('public.planner_transfer_ownership(text, uuid)') is null then
    raise notice 'skipped (missing): public.planner_transfer_ownership(text, uuid)';
  else
    execute $ddl$
CREATE OR REPLACE FUNCTION public.planner_transfer_ownership(pid text, new_owner uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  cur uuid;
  me  uuid := auth.uid();
begin
  if me is null then
    raise exception 'لا جلسة' using errcode = '42501';
  end if;

  select owner into cur from public.planner_projects where id = pid;
  if cur is null then
    raise exception 'لا توجد خطة بهذا المعرّف' using errcode = 'P0002';
  end if;

  -- مالك الخطة وحده، أو مشرف المنظومة
  if not (cur = me or public.planner_is_owner (me)) then
    raise exception 'نقل الملكية لمالك الخطة وحده' using errcode = '42501';
  end if;

  if new_owner = cur then
    raise exception 'هو مالكها أصلاً' using errcode = '22023';
  end if;

  -- لا تُنقَل خطةٌ إلى من لا يستطيع فتحها: غيرُ المعتمَد لا تراه
  -- سياسةُ القراءة، فالنقل إليه إخفاءٌ للخطة لا تسليمٌ لها
  if not public.planner_is_approved (new_owner) then
    raise exception 'المنقول إليه غير معتمَد في المنظومة' using errcode = '42501';
  end if;

  -- المالك السابق يصير محرِّراً: النقل تسليمُ قرارٍ لا مصادرةُ عمل،
  -- وسحبُ وصولِ صاحبها فجأةً أثرٌ لا يطلبه من ينقل
  insert into public.planner_project_shares (project_id, shared_with, shared_by, permission)
       values (pid, cur, me, 'edit')
  on conflict (project_id, shared_with)
    do update set permission = 'edit';

  -- ومشاركةُ المالك الجديد تُحذَف: دورُه الآن فوقها، وبقاؤها يُظهره
  -- في قائمة «المُشارَك معهم» بدورٍ أدنى ممّا يملك
  delete from public.planner_project_shares
   where project_id = pid and shared_with = new_owner;

  -- الرايةُ تُرفَع للمعاملة وحدها، فيعرف الحارسُ أن هذا نقلٌ مسمّى
  perform set_config('planner.transfer_ok', '1', true);
  update public.planner_projects set owner = new_owner where id = pid;
  perform set_config('planner.transfer_ok', '', true);
  return new_owner;
end $function$
$ddl$;
  end if;

  if to_regclass('public.planner_projects') is null or to_regprocedure('public.planner_is_manzuma(uuid)') is null then
    raise notice 'skipped (missing): public.planner_projects or public.planner_is_manzuma(uuid)';
  else
    execute $ddl$
CREATE OR REPLACE FUNCTION public.eco_planner_origin_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_ok boolean;
begin
  -- بصلاحية المستدعي عمدًا: current_user هنا دور الطلب (anon أو authenticated أو service_role)
  if tg_op = 'UPDATE' and new.origin is not distinct from old.origin then return new; end if;
  if tg_op = 'INSERT' and new.origin is distinct from 'manzuma' then return new; end if;
  v_ok := (v_uid is null and current_user not in ('anon', 'authenticated')) or public.planner_is_manzuma(v_uid);
  if v_ok then return new; end if;
  if tg_op = 'INSERT' then
    new.origin := 'native';
  else
    new.origin := old.origin;
  end if;
  return new;
end $function$
$ddl$;
    execute 'revoke all on function public.eco_planner_origin_guard() from public, anon, authenticated';
    execute 'drop trigger if exists eco_planner_origin_guard on public.planner_projects';
    -- الاسم يسبق eco_planner_project_limit أبجديًا، فيُصحَّح الوسم قبل أن يقرر زناد الحد
    execute 'create trigger eco_planner_origin_guard before insert or update of origin on public.planner_projects
               for each row execute function public.eco_planner_origin_guard()';
    execute $c$comment on function public.eco_planner_origin_guard() is 'وسم manzuma في خطط المخطِّط لأدوار المنظومة والخادم وحدهم (20261205190000)'$c$;
  end if;
end $mig$;

insert into leaders.schema_migrations (name) values ('20261205190000_planner_transfer_origin_fix') on conflict do nothing;
