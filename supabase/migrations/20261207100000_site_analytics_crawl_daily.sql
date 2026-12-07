-- deploy-gate: tolerant جدول ودالتان جديدتان لا يقرؤهما الكود القائم؛ admin.visits يتجاهل غياب analytics_crawl_report (crawl: null)، وسير crawl-daily يفشل وحده بلا أثر حتى يُطبق
-- ════════════════════════════════════════════════════════════════
-- البوتات المرحلة 3: قناة الزحف اليومية من سجل حافة Cloudflare (اعتماد المالك 2026-12-07)
-- ════════════════════════════════════════════════════════════════
-- أغلب الزواحف (GPTBot وClaudeBot وGooglebot ومعاينات الروابط) لا تنفذ JavaScript فلا تصل جامع الزيارات. سير يومي
-- (.github/workflows/crawl-daily.yml بـ scripts/ops/crawl-daily.mjs) يقرأ مجاميع الأمس من GraphQL Analytics في Cloudflare،
-- ويصنف UA بالمصدر الواحد نفسه للجامع (workers/collect/classify.js وshared/ai-crawlers.json)، ويرمي البشري، ويكتب هنا عدّادات مجمعة.
-- لا عنوان IP ولا UA كامل ولا معرّف زيارة: اليوم والموقع وبادئة مسار محدودة والفئة واسم البوت ونوعه وسياسة robots والعدد.
-- العدد تقدير Cloudflare (عينة تكيفية)، وهو طلبات من الخادم لا زيارات JavaScript، فلا يُجمع مع page_views أبدًا.
-- الاحتفاظ 13 شهرًا كخام page_views (مجمّع أصلًا، فلا تجميع بعده)، بمهمة pg_cron مستقلة.
-- restore: drop function public.analytics_crawl_report(timestamptz, timestamptz, text); drop function public.analytics_crawl_put(date, jsonb); drop table public.analytics_crawl_daily; select cron.unschedule('site-analytics-crawl-retention')
create table if not exists public.analytics_crawl_daily (
  day           date not null,                         -- يوم الرياض
  site          text not null check (site in ('mi-home', 'mi-matrix', 'mi-leaders')),
  path          text not null check (path = '*' or (path ~ '^/' and char_length(path) <= 120)),  -- * = ما سواها مجمعًا
  traffic_class text not null check (traffic_class in ('ai_agent', 'verified_bot', 'declared_bot', 'suspected_bot')),
  bot_name      text not null default '' check (char_length(bot_name) <= 40),
  ai_kind       text not null default '' check (ai_kind in ('', 'search', 'user', 'training')),
  robots        text not null default '' check (robots in ('', 'allow', 'disallow')),
  cf_category   text not null default '' check (char_length(cf_category) <= 40),  -- فئة البوت المتحقق منه عند Cloudflare
  requests      integer not null check (requests > 0),
  rule_version  text not null check (char_length(rule_version) <= 20),
  primary key (day, site, path, traffic_class, bot_name, cf_category)
);
alter table public.analytics_crawl_daily enable row level security;
revoke all on public.analytics_crawl_daily from public, anon, authenticated;
grant select on public.analytics_crawl_daily to service_role;

-- كتابة يوم كامل دفعة واحدة: يحذف صفوف اليوم ثم يدرج الجديدة في المعاملة نفسها، فإعادة التشغيل لا تضاعف العدّ.
-- اليوم في آخر 32 يومًا (احتفاظ Cloudflare) وليس اليوم الجاري، وحد 3000 صف لليوم. ما يخالف القيود يُفشل الدفعة كلها.
create or replace function public.analytics_crawl_put(p_day date, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if p_day is null or p_day >= (now() at time zone 'Asia/Riyadh')::date or p_day < (now() at time zone 'Asia/Riyadh')::date - 32 then
    raise exception 'analytics_crawl_put: day out of range' using errcode = '22023';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 3000 then
    raise exception 'analytics_crawl_put: rows must be an array of at most 3000' using errcode = '22023';
  end if;
  delete from public.analytics_crawl_daily where day = p_day;
  insert into public.analytics_crawl_daily (day, site, path, traffic_class, bot_name, ai_kind, robots, cf_category, requests, rule_version)
  select p_day, r->>'site', r->>'path', r->>'traffic_class', coalesce(r->>'bot_name', ''), coalesce(r->>'ai_kind', ''),
         coalesce(r->>'robots', ''), coalesce(r->>'cf_category', ''), (r->>'requests')::int, r->>'rule_version'
  from jsonb_array_elements(p_rows) r;
  get diagnostics n = row_count;
  return n;
end $$;

-- قسم التقرير: ما زحفته البوتات للموقع والمدة وحدهما (لا تقيده مرشحات الجمهور، كقسم البوتات في analytics_report_site)
create or replace function public.analytics_crawl_report(p_from timestamptz, p_to timestamptz, p_site text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (
    select * from public.analytics_crawl_daily
    where day >= (p_from at time zone 'Asia/Riyadh')::date and day < (p_to at time zone 'Asia/Riyadh')::date
      and (p_site is null or site = p_site)
  )
  select jsonb_build_object(
    'bots', (select coalesce(jsonb_agg(x), '[]') from (
        select traffic_class as class, bot_name as label, cf_category, max(ai_kind) as ai_kind, max(robots) as robots,
               sum(requests)::bigint as requests, count(distinct path) filter (where path <> '*') as paths, count(distinct day) as days,
               -- طلبات غير ملفات السياسة: بوت محجوب في robots.txt يجلب robots.txt نفسه مشروعًا، وما سواه زحف رغم الحجب
               coalesce(sum(requests) filter (where path not in ('/robots.txt', '/llms.txt', '/sitemap.xml')), 0)::bigint as page_requests
        from s group by 1, 2, 3 order by 6 desc limit 60) x),
    'pages', (select coalesce(jsonb_agg(x), '[]') from (
        select path as label, sum(requests)::bigint as requests from s
        where traffic_class in ('ai_agent', 'verified_bot', 'declared_bot') and path <> '*'
        group by 1 order by 2 desc limit 30) x),
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select day, sum(requests)::bigint as requests, sum(requests) filter (where traffic_class = 'ai_agent')::bigint as ai
        from s group by 1) x),
    'since', (select min(day) from public.analytics_crawl_daily where p_site is null or site = p_site),
    'last', (select max(day) from public.analytics_crawl_daily where p_site is null or site = p_site)
  );
$$;

revoke all on function public.analytics_crawl_put(date, jsonb) from public, anon, authenticated;
revoke all on function public.analytics_crawl_report(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.analytics_crawl_put(date, jsonb) to service_role;
grant execute on function public.analytics_crawl_report(timestamptz, timestamptz, text) to service_role;

-- الاحتفاظ 13 شهرًا كخام page_views، يوميًا 02:46 بالتوقيت العالمي بعد مهمة site-analytics-retention
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('site-analytics-crawl-retention', '46 2 * * *',
      $q$delete from public.analytics_crawl_daily where day < (now() at time zone 'Asia/Riyadh')::date - interval '13 months'$q$);
  else
    raise notice 'pg_cron غير مفعل: site-analytics-crawl-retention لم تُجدول';
  end if;
end;
$$;

insert into leaders.schema_migrations (name) values ('20261207100000_site_analytics_crawl_daily') on conflict do nothing;
