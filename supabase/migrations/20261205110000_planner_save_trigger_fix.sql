-- ════════════════════════════════════════════════════════════════
-- زناد تنبيه منصة العمل في المخطِّط: نقل قراءة NEW من DECLARE إلى جسم الدالة (عيب قاعدة البيانات 1، اعتمده المالك 2026-12-05)
-- ════════════════════════════════════════════════════════════════
-- planner_notify_workbench زناد AFTER على planner_projects وplanner_plan_summaries، يرسل معرّف الخطة إلى planner-sync.
-- كان يحسب pid في DECLARE بتعبير واحد يذكر NEW.project_id وNEW.id معًا، وكل جدول ينقصه أحدهما، فيرمي التعبير
-- «record "new" has no field ...» عند كل إدراج أو تحديث. وقسم DECLARE خارج نطاق EXCEPTION، فلا يلتقطه
-- «التنبيه لا يُسقط حفظ الخطة أبداً»، فيسقط حفظ الخطة نفسه.
-- الإصلاح: المتغير يُعلن بلا قيمة، ويُقرأ الحقل في الجسم داخل نطاق EXCEPTION، وكل جدول يقرأ حقله وحده في فرع IF مستقل
-- (يُخطَّط تعبير الفرع حين يُنفَّذ وحده، فلا يُذكر حقل غائب). عدا ذلك السلوك كما هو حرفًا: الطلب ومهلته والسر من Vault
-- وإرجاع NULL، وأي خطأ في التنبيه يُبتلع. CREATE OR REPLACE يُبقي المالك والصلاحيات (20261130060000) والزنادين كما هما.
-- مشروط: إن غابت الدالة في القاعدة الهدف (تطبيق المخطِّط مشارك وقد لا يكون فيها) فلا شيء يتغير. آمن لإعادة التشغيل، ولا بيانات تتغير.
-- الإرجاع: إعادة تعريف الدالة بنصها السابق في supabase/schema/baseline.sql (يعيد العيب، فلا يُرجع إلا لسبب).

do $mig$
begin
  if to_regprocedure('public.planner_notify_workbench()') is null then
    raise notice 'skipped (missing): public.planner_notify_workbench()';
    return;
  end if;
  execute $ddl$
CREATE OR REPLACE FUNCTION public.planner_notify_workbench()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE pid text;
BEGIN
  -- الحقل يُقرأ هنا لا في DECLARE: خطأ في DECLARE لا يلتقطه EXCEPTION أدناه فيُسقط الحفظ
  IF TG_TABLE_NAME = 'planner_plan_summaries' THEN
    pid := NEW.project_id;
  ELSE
    pid := NEW.id;
  END IF;
  PERFORM net.http_post(
    url     := 'https://urdgaplsjirwqovpncbn.supabase.co/functions/v1/planner-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-planner-hook', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'planner_hook_secret')),
    body    := jsonb_build_object('mode', 'push', 'planId', pid),
    timeout_milliseconds := 20000);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;   -- التنبيه لا يُسقط حفظ الخطة أبداً
END $function$
$ddl$;
end $mig$;

insert into leaders.schema_migrations (name) values ('20261205110000_planner_save_trigger_fix') on conflict do nothing;
