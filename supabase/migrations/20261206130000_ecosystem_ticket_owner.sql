-- ════════════════════════════════════════════════════════════════
-- المنظومة: لمن هذه التذكرة؟ (علاج التباس الهوية عند العبور، قرار المالك 2026-12-06)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant leaders-api (eco.ts · whose) يتحمل غياب الدالة: الجواب «غير معروف» فتبقى الجلسة القائمة كما كانت
-- من يصل إلى أداة بتذكرة وفيها جلسة قائمة تسأل الأداة الخادم: هل التذكرة للحساب الداخل نفسه؟
-- الدالة تقرأ ولا تحرق: تعيد بريد صاحب تذكرة لم تُستعمل ولم تنتهِ ولأداتها نفسها، أو null. لا يُخزَّن شيء جديد.
-- لدور الخدمة وحده، والمقارنة بجلسة السائل في leaders-api.

create or replace function public.eco_ticket_owner(p_hash text, p_app text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select m.email from public.eco_tickets t
  join public.eco_members m on m.id = t.member_id and m.left_at is null
  where t.ticket_hash = p_hash and t.app = p_app and t.used_at is null and t.expires_at > now()
    and exists (select 1 from public.eco_apps a where a.key = t.app and a.connected and a.sso);
$function$;
comment on function public.eco_ticket_owner(text, text) is 'بريد صاحب تذكرة عبور صالحة لم تُستعمل، بلا حرقها (leaders-api: eco.ts · whose)';
revoke all on function public.eco_ticket_owner(text, text) from public, anon, authenticated;
grant execute on function public.eco_ticket_owner(text, text) to service_role;

insert into leaders.schema_migrations (name) values ('20261206130000_ecosystem_ticket_owner') on conflict do nothing;
