-- deploy-gate: tolerant حارس قاعدة وجدول عدّاد جديد؛ العامل لا يتغير عقده (الصف المرفوض يُسقط بصمت كما في الحارس القديم)
-- ════════════════════════════════════════════════════════════════
-- T-18: سقف عام لصفوف جامع الحافة في page_views (2026-12-06)
-- ════════════════════════════════════════════════════════════════
-- كان page_views_guard يستثني صفوف edge كلها، والحد في العامل لكل مصدر وحده، فمصدر يبدّل عنوانه
-- يكتب بلا سقف في قاعدة مشتركة مع المنصة. الآن: عدّاد بالدقيقة وباليوم (توقيت الرياض)، وما فوق السقف
-- يُسقط ويُعدّ في analytics_rejections بسبب over_cap فيظهر في تبويب الأمان في الزيارات.
-- السقفان فوق الحركة الحقيقية بهامش واسع، ويُعدَّلان بترحيل.
-- restore: إعادة page_views_guard كما في 20261130100000، وdrop table public.page_views_edge_budget
create table if not exists public.page_views_edge_budget (
  bucket text primary key check (char_length(bucket) <= 20),
  n integer not null default 0 check (n >= 0)
);
alter table public.page_views_edge_budget enable row level security;
revoke all on public.page_views_edge_budget from anon, authenticated;

alter table public.analytics_rejections drop constraint if exists analytics_rejections_reason_check;
alter table public.analytics_rejections add constraint analytics_rejections_reason_check
  check (reason in ('bad_origin', 'rate_limited', 'too_large', 'bad_json', 'bad_site', 'bad_event', 'bad_path', 'bad_visit', 'db_error', 'over_cap'));

create or replace function public.page_views_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m text; d text; nm int; nd int;
begin
  if new.source = 'edge' then
    m := 'm' || to_char(date_trunc('minute', now()) at time zone 'UTC', 'YYYYMMDDHH24MI');
    d := 'd' || to_char((now() at time zone 'Asia/Riyadh')::date, 'YYYYMMDD');
    insert into public.page_views_edge_budget as b (bucket, n) values (m, 1)
      on conflict (bucket) do update set n = b.n + 1 returning b.n into nm;
    if nm = 1 then
      delete from public.page_views_edge_budget where bucket like 'm%' and bucket < 'm' || to_char(date_trunc('minute', now() - interval '1 hour') at time zone 'UTC', 'YYYYMMDDHH24MI');
      delete from public.page_views_edge_budget where bucket like 'd%' and bucket < 'd' || to_char((now() at time zone 'Asia/Riyadh')::date - 2, 'YYYYMMDD');
    end if;
    -- سقف الدقيقة أولًا (يعدّ المحاولات)، وعدّاد اليوم لا يزيد إلا للصف المقبول: إغراق دقيقة لا يغلق اليوم
    if nm > 1000 then
      perform public.analytics_reject('over_cap', new.site, 1);
      return null;
    end if;
    insert into public.page_views_edge_budget as b (bucket, n) values (d, 1)
      on conflict (bucket) do update set n = b.n + 1 where b.n < 60000 returning b.n into nd;
    if nd is null then
      perform public.analytics_reject('over_cap', new.site, 1);
      return null;
    end if;
    return new;
  end if;
  if (select count(*) from public.page_views where created_at > now() - interval '1 minute' and source = 'legacy') >= 600 then
    return null;
  end if;
  return new;
end $$;
revoke execute on function public.page_views_guard() from public, anon, authenticated;

insert into leaders.schema_migrations (name) values ('20261206150000_site_analytics_edge_cap') on conflict do nothing;
