-- deploy-gate: tolerant قبله يرد admin.visits بالمسار السابق (analytics_daily وanalytics_pages وanalytics_sources) حين تغيب analytics_report، والجامع لا يُنشر قبله
-- ════════════════════════════════════════════════════════════════
-- زيارات الموقع: الجمع عند الحافة والتصنيف والمرشحات والاحتفاظ (قرار المالك «العمود الأوسط» 2026-11-29)
-- ════════════════════════════════════════════════════════════════
-- يبقى page_views المصدر الواحد للزيارة، وتضاف إليه أعمدة مشتقة يكتبها جامع الحافة (workers/collect) بمفتاح الخادم:
-- المتصفح والنظام ونوع الجهاز والمتصفح المدمج والدولة ونوع الشبكة، والفئة بثقة وأسباب ونسخة القواعد، وUTM وعلم معرّف النقر،
-- والحدث (مشاهدة أو تفاعل أو تحويل مسمى)، وvisitor_day تجزئة يومية مملحة مقتطعة.
-- لا عمود لعنوان IP ولا User-Agent ولا ASN ولا مدينة: تُقرأ عند الحافة لحظة الطلب وتُرمى (يحرسه site-collect.test.js).
-- الملح اليومي في analytics_salts صف واحد ليوم الرياض الجاري، يولّده analytics_salt() ويتلف ما سبقه، والمهمة اليومية تتلفه أيضًا.
-- القناة عمود مولَّد من دالة SQL واحدة (analytics_channel)، فتُحسب للصفوف القديمة والجديدة بالقاعدة نفسها.
-- التجميع بتوقيت الرياض. الدوال security definer تُنادى بـ service_role وحده (leaders-api ‏admin.visits وجامع الحافة).
-- الاحتفاظ: الخام 13 شهرًا ثم يُجمع يوميًا بلا visit_id ولا visitor_day في analytics_rollup (بلا حد، وهو مجمّع وحده لا شخصي)،
-- والمرفوض 90 يومًا، بمهمة pg_cron. ومهمة ثانية عند 00:01 الرياض تتلف ملح الأمس فلا يبقى بعد يومه.
-- إدراج anon المباشر (المسار القديم) يبقى في نافذة انتقالية؛ سحبه ترحيل لاحق منفصل بعد أسبوع من تفعيل الجامع، لا هنا.
-- آمن لإعادة التشغيل.

-- ── القناة: تجميع GA4 مع «مساعدات الذكاء الاصطناعي» و«داخلي» لمواقعنا ──
create or replace function public.analytics_channel(p_referrer text, p_source text, p_medium text, p_click text)
returns text language sql immutable parallel safe set search_path = '' as $$
  with x as (
    select lower(coalesce(nullif(split_part(regexp_replace(coalesce(p_referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), ''), '')) as host,
           lower(coalesce(p_source, '')) as src, lower(coalesce(p_medium, '')) as med
  )
  select case
    when med ~ '^(cpc|ppc|paid|paidsearch|paid_search|paid_social|paidsocial|cpm|cpv|display|banner|retargeting)' or p_click is not null then 'paid'
    when host ~ '(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|you\.com|poe\.com|chat\.deepseek\.com|meta\.ai)$'
      or src ~ '^(chatgpt|chatgpt\.com|openai|perplexity|claude|gemini|copilot|deepseek)' then 'ai'
    when med ~ '^(e-?mail|newsletter)' or src ~ '^(e-?mail|newsletter|mailchimp|resend)' then 'email'
    when med ~ '^(social|social-network|social-media|sm)' or src ~ '^(whatsapp|wa|linkedin|twitter|x|facebook|fb|instagram|ig|telegram|tiktok|snapchat|youtube|reddit)$'
      or host ~ '(^|\.)(facebook\.com|fb\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|whatsapp\.com|wa\.me|t\.me|telegram\.org|youtube\.com|youtu\.be|tiktok\.com|snapchat\.com|reddit\.com)$' then 'social'
    when host ~ '(^|\.)sunkvalue\.com$' then 'internal'
    when host ~ '(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|yahoo\.com|yandex\.[a-z.]+|baidu\.com|ecosia\.org|search\.brave\.com)$' then 'search'
    when host <> '' then 'referral'
    when src <> '' then 'other'
    else 'direct'
  end from x;
$$;
-- خالصة بلا قراءة: يناديها محفّز الإدراج (security definer أدناه)، فلا يلزم anon حق ندائها
revoke all on function public.analytics_channel(text, text, text, text) from public;
grant execute on function public.analytics_channel(text, text, text, text) to service_role;

-- ── الأعمدة المشتقة ──
alter table public.page_views
  add column if not exists event         text not null default 'view',
  add column if not exists source        text not null default 'legacy',   -- legacy إدراج anon المباشر · edge جامع الحافة
  add column if not exists visitor_day   text,                             -- تجزئة يومية مملحة مقتطعة، بلا ربط عبر الأيام
  add column if not exists device_class  text,                             -- mobile · tablet · desktop · tv · bot
  add column if not exists browser       text,
  add column if not exists browser_major smallint,
  add column if not exists os            text,
  add column if not exists inapp         text,
  add column if not exists country       text,
  add column if not exists net_type      text,                             -- residential · datacenter · unknown
  add column if not exists traffic_class text not null default 'unknown',
  add column if not exists ai_kind       text,
  add column if not exists bot_name      text,
  add column if not exists confidence    smallint,
  add column if not exists reasons       text[],
  add column if not exists rule_version  text,
  add column if not exists utm_source    text,
  add column if not exists utm_medium    text,
  add column if not exists utm_campaign  text,
  add column if not exists utm_content   text,
  add column if not exists utm_term      text,
  add column if not exists click_id_kind text,
  add column if not exists engaged       boolean,
  add column if not exists dwell_bucket  text;

-- القناة عمود عادي يملؤه محفّز قبل الإدراج والتحديث، لا عمود مولَّد: لقطة البنية تُفرغ الجداول قبل الدوال،
-- فعمود مولَّد من دالة مخصصة يجعل اللقطة غير قابلة لإعادة البناء
alter table public.page_views add column if not exists channel text;
create or replace function public.page_views_channel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.channel := public.analytics_channel(new.referrer, new.utm_source, new.utm_medium, new.click_id_kind);
  return new;
end $$;
revoke all on function public.page_views_channel() from public;
drop trigger if exists page_views_channel on public.page_views;
create trigger page_views_channel before insert or update of referrer, utm_source, utm_medium, click_id_kind
  on public.page_views for each row execute function public.page_views_channel();
-- يملأ العمود الجديد وحده للصفوف القديمة، ولا يمس بيانات قائمة
-- restore: update public.page_views set channel = null;
update public.page_views set channel = public.analytics_channel(referrer, utm_source, utm_medium, click_id_kind) where channel is null;

do $$ begin
  alter table public.page_views add constraint page_views_edge_chk check (
    event in ('view', 'engage', 'cta_click', 'pricing_view', 'signup_start', 'signup_done', 'contact')
    and source in ('legacy', 'edge')
    and traffic_class in ('human', 'verified_bot', 'declared_bot', 'ai_agent', 'suspected_bot', 'unknown')
    and (ai_kind is null or ai_kind in ('training', 'search', 'user'))
    and (net_type is null or net_type in ('residential', 'datacenter', 'unknown'))
    and (device_class is null or device_class in ('mobile', 'tablet', 'desktop', 'tv', 'bot'))
    and (country is null or country ~ '^[A-Z]{2}$')
    and (visitor_day is null or visitor_day ~ '^[0-9a-f]{16}$')
    and (confidence is null or confidence between 0 and 100)
    and (click_id_kind is null or click_id_kind in ('gclid', 'fbclid', 'ttclid', 'li_fat_id', 'msclkid', 'twclid'))
    and (dwell_bucket is null or dwell_bucket in ('lt2s', '2-10s', '10-30s', '30s-2m', '2-10m', 'gt10m'))
    and coalesce(char_length(browser), 0) <= 40 and coalesce(char_length(os), 0) <= 20 and coalesce(char_length(inapp), 0) <= 20
    and coalesce(char_length(bot_name), 0) <= 60 and coalesce(char_length(rule_version), 0) <= 20
    and coalesce(array_length(reasons, 1), 0) <= 12
    and coalesce(char_length(utm_source), 0) <= 100 and coalesce(char_length(utm_medium), 0) <= 100
    and coalesce(char_length(utm_campaign), 0) <= 100 and coalesce(char_length(utm_content), 0) <= 100 and coalesce(char_length(utm_term), 0) <= 100
  );
exception when duplicate_object then null; end $$;

-- لا فهرس جديد هنا: page_views_created_idx القائم يخدم مدى التقرير، وأي فهرس إضافي على الجدول الكبير ترحيل وحده بـ CONCURRENTLY

-- منح anon كما هي (الأعمدة السبعة وحدها): لا يكتب الزائر source ولا الفئة ولا أي مشتق، فلا يدّعي أنه «edge» ولا «human»
revoke all on public.page_views from anon, authenticated;
grant insert (site, path, title, referrer, visit_id, device, lang) on public.page_views to anon;
grant select, insert on public.page_views to service_role;

-- الحارس العام (600 في الدقيقة) للمسار القديم وحده: جامع الحافة يحد كل مصدر بنفسه، فإغراق المسار القديم لا يُسقط قياس الحافة
create or replace function public.page_views_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'edge' then return new; end if;
  if (select count(*) from public.page_views where created_at > now() - interval '1 minute' and source = 'legacy') >= 600 then
    return null;
  end if;
  return new;
end $$;
revoke execute on function public.page_views_guard() from public, anon, authenticated;

-- ── المرفوض عند الحافة: صف مجمّع لكل (دقيقة، سبب، موقع)، بلا هوية ──
create table if not exists public.analytics_rejections (
  minute timestamptz not null,
  reason text not null check (reason in ('bad_origin', 'rate_limited', 'too_large', 'bad_json', 'bad_site', 'bad_event', 'bad_path', 'bad_visit', 'db_error')),
  site   text not null default '' check (char_length(site) <= 40),
  n      integer not null default 0 check (n >= 0),
  primary key (minute, reason, site)
);
alter table public.analytics_rejections enable row level security;
revoke all on public.analytics_rejections from anon, authenticated;
grant select, insert, update, delete on public.analytics_rejections to service_role;

create or replace function public.analytics_reject(p_reason text, p_site text default null, p_n int default 1)
returns void language sql security definer set search_path = '' as $$
  insert into public.analytics_rejections (minute, reason, site, n)
  values (date_trunc('minute', now()), p_reason, left(coalesce(p_site, ''), 40), greatest(1, least(coalesce(p_n, 1), 1000000)))
  on conflict (minute, reason, site) do update set n = public.analytics_rejections.n + excluded.n;
$$;

-- ── الملح اليومي: صف ليوم الرياض الجاري وحده. النداء يولّده إن غاب ويتلف كل ما سواه ──
create table if not exists public.analytics_salts (
  day  date primary key,
  salt text not null check (salt ~ '^[0-9a-f]{64}$')
);
alter table public.analytics_salts enable row level security;
revoke all on public.analytics_salts from anon, authenticated;

create or replace function public.analytics_salt()
returns table (day date, salt text) language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Riyadh')::date;
begin
  delete from public.analytics_salts s where s.day <> d;
  insert into public.analytics_salts (day, salt) values (d, encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text || clock_timestamp()::text, 'UTF8')), 'hex'))
  on conflict on constraint analytics_salts_pkey do nothing;
  return query select s.day, s.salt from public.analytics_salts s where s.day = d;
end $$;

-- ── التجميع اليومي الدائم بعد انقضاء الخام (13 شهرًا): بلا visit_id ولا تجزئة ──
create table if not exists public.analytics_rollup (
  day           date not null,
  site          text not null,
  path          text not null,
  traffic_class text not null,
  channel       text not null,
  device_class  text not null,
  country       text not null,
  views         integer not null default 0,
  visits        integer not null default 0,   -- زيارات هذا الصف؛ لا تُجمع عبر المسارات (الزيارة تمر بأكثر من صفحة)
  primary key (day, site, path, traffic_class, channel, device_class, country)
);
alter table public.analytics_rollup enable row level security;
revoke all on public.analytics_rollup from anon, authenticated;
grant select on public.analytics_rollup to service_role;

create or replace function public.analytics_retention()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare cutoff timestamptz := date_trunc('day', now() at time zone 'Asia/Riyadh') at time zone 'Asia/Riyadh' - interval '13 months';
  rolled int; purged int; rej int;
begin
  insert into public.analytics_rollup (day, site, path, traffic_class, channel, device_class, country, views, visits)
  select (created_at at time zone 'Asia/Riyadh')::date, site, left(path, 512), traffic_class, coalesce(channel, 'direct'),
         coalesce(device_class, device, 'unknown'), coalesce(country, '--'),
         count(*) filter (where event = 'view'), count(distinct visit_id)
  from public.page_views where created_at < cutoff
  group by 1, 2, 3, 4, 5, 6, 7
  on conflict (day, site, path, traffic_class, channel, device_class, country)
  do update set views = public.analytics_rollup.views + excluded.views, visits = public.analytics_rollup.visits + excluded.visits;
  get diagnostics rolled = row_count;
  delete from public.page_views where created_at < cutoff;
  get diagnostics purged = row_count;
  delete from public.analytics_rejections where minute < now() - interval '90 days';
  get diagnostics rej = row_count;
  delete from public.analytics_salts where day <> (now() at time zone 'Asia/Riyadh')::date;
  return jsonb_build_object('rolled', rolled, 'purged', purged, 'rejections', rej);
end $$;

-- ── التقرير بالمرشحات (volatile لأنه يملأ جدولًا مؤقتًا بعمر المعاملة): كائن واحد بكل أقسام الصفحة، يُنادى مرتين (الفترة والسابقة بـ p_totals_only) ──
-- p_f: site, class (null = الكل، likely_human = human أو unknown)، min_conf، channel، source، medium، campaign، path (بادئة)، landing، device، browser، os، inapp،
-- country، lang، event. التحقق من كل قيمة في system.ts (visitFilters) قبل النداء. عتبة k = 5 تُطبق في system.ts على الجداول.
create or replace function public.analytics_report(p_from timestamptz, p_to timestamptz, p_f jsonb default '{}'::jsonb, p_totals_only boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  f jsonb := coalesce(p_f, '{}'::jsonb);
  out jsonb;
begin
  create temp table if not exists _av_rows on commit drop as select * from public.page_views limit 0;
  truncate _av_rows;
  -- الفئة والثقة والقناة وصفحة الهبوط للزيارة كلها من أول مشاهدة فيها، فلا تُعد زيارة في فئتين ولا تتبدل صفحة هبوطها بمرشح.
  -- class: likely_human (الافتراضي من visitFilters) = human أو unknown، فصفوف المسار القديم (unknown) تبقى معدودة في النافذة الانتقالية.
  -- كل ما على مستوى الزيارة يُحسب مرة بتجميع (vagg) لا بـ exists لكل صف، فالكلفة خطية في الصفوف.
  insert into _av_rows
  with base as (
    select p.* from public.page_views p
    where p.created_at >= p_from and p.created_at < p_to
      and (f->>'site' is null or p.site = f->>'site')
      and (f->>'device' is null or coalesce(p.device_class, p.device) = f->>'device')
      and (f->>'browser' is null or p.browser = f->>'browser')
      and (f->>'os' is null or p.os = f->>'os')
      and (f->>'inapp' is null or p.inapp = f->>'inapp')
      and (f->>'country' is null or p.country = f->>'country')
      and (f->>'lang' is null or lower(split_part(coalesce(p.lang, ''), '-', 1)) = f->>'lang')
  ), firsts as (
    select distinct on (visit_id) visit_id, channel, path as landing, traffic_class as vclass, coalesce(confidence, 0) as vconf,
           coalesce(utm_source, nullif(split_part(regexp_replace(coalesce(referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), '')) as src,
           utm_medium, utm_campaign
    from base where event = 'view' order by visit_id, created_at
  ), vagg as (
    select visit_id, array_agg(distinct event) as evs from base group by visit_id
  ), keep as (
    select fs.visit_id from firsts fs join vagg va using (visit_id)
    where (f->>'class' is null
           or (f->>'class' = 'likely_human' and fs.vclass in ('human', 'unknown'))
           or fs.vclass = f->>'class')
      and (f->>'min_conf' is null or fs.vconf >= (f->>'min_conf')::int)
      and (f->>'channel' is null or fs.channel = f->>'channel')
      and (f->>'source' is null or lower(coalesce(fs.src, '')) = f->>'source')
      and (f->>'medium' is null or fs.utm_medium = f->>'medium')
      and (f->>'campaign' is null or fs.utm_campaign = f->>'campaign')
      and (f->>'landing' is null or fs.landing = f->>'landing')
      and (f->>'event' is null or (f->>'event') = any (va.evs))
  )
  select b.* from base b join keep k using (visit_id)
  -- بادئة المسار حرفية: _ و\ تُهرَّبان فلا تصيران محرف بدل
  where f->>'path' is null or b.path like replace(replace(f->>'path', '\', '\\'), '_', '\_') || '%' escape '\';
  create index if not exists _av_rows_visit on _av_rows (visit_id, created_at);
  analyze _av_rows;

  select jsonb_build_object(
    'totals', (select jsonb_build_object(
        'views', count(*) filter (where event = 'view'),
        'visits', count(distinct visit_id) filter (where event = 'view'),
        'engaged', count(distinct visit_id) filter (where engaged),
        'engage_known', count(distinct visit_id) filter (where event = 'engage'),
        'conversions', count(*) filter (where event not in ('view', 'engage')),
        'visitors', (select coalesce(sum(n), 0) from (select count(distinct visitor_day) as n from _av_rows where visitor_day is not null group by (created_at at time zone 'Asia/Riyadh')::date) d))
      from _av_rows)
  ) into out;
  if p_totals_only then return out; end if;

  return out || jsonb_build_object(
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (created_at at time zone 'Asia/Riyadh')::date as day, count(*) filter (where event = 'view') as views,
               count(distinct visit_id) filter (where event = 'view') as visits, count(distinct visitor_day) as visitors
        from _av_rows group by 1) x),
    'pages', (select coalesce(jsonb_agg(x), '[]') from (
        select site, path, count(*) as views, count(distinct visit_id) as visits from _av_rows where event = 'view'
        group by 1, 2 order by 3 desc limit 100) x),
    'landing', (select coalesce(jsonb_agg(x), '[]') from (
        select r.landing as label, count(*) as visits, count(*) filter (where g.eng) as engaged from (
          select distinct on (visit_id) visit_id, path as landing
          from _av_rows where event = 'view' order by visit_id, created_at) r
        join (select visit_id, coalesce(bool_or(engaged), false) as eng from _av_rows group by visit_id) g using (visit_id)
        group by 1 order by 2 desc limit 100) x),
    'dims', (select coalesce(jsonb_agg(x), '[]') from (
        with fv as (
          select distinct on (visit_id) visit_id, channel,
                 lower(coalesce(utm_source, nullif(split_part(regexp_replace(coalesce(referrer, ''), '^https?://(www\.)?', '', 'i'), '/', 1), ''), '')) as src,
                 coalesce(utm_medium, '') as med, coalesce(utm_campaign, '') as camp,
                 coalesce(device_class, device, '') as dev, coalesce(browser, '') as br, coalesce(os, '') as os, coalesce(inapp, '') as ia,
                 coalesce(country, '') as co, lower(split_part(coalesce(lang, ''), '-', 1)) as lg, coalesce(net_type, 'unknown') as net
          from _av_rows where event = 'view' order by visit_id, created_at)
        select 'channel' as dim, channel as label, count(*) as visits from fv group by 2
        union all select 'source', src, count(*) from fv group by 2
        union all select 'medium', med, count(*) from fv where med <> '' group by 2
        union all select 'campaign', camp, count(*) from fv where camp <> '' group by 2
        union all select 'device', dev, count(*) from fv group by 2
        union all select 'browser', br, count(*) from fv group by 2
        union all select 'os', os, count(*) from fv group by 2
        union all select 'inapp', ia, count(*) from fv where ia <> '' group by 2
        union all select 'country', co, count(*) from fv group by 2
        union all select 'lang', lg, count(*) from fv group by 2
        union all select 'net', net, count(*) from fv group by 2) x),
    'dwell', (select coalesce(jsonb_agg(x), '[]') from (
        select dwell_bucket as label, count(*) as visits from _av_rows where event = 'engage' and dwell_bucket is not null group by 1) x),
    'events', (select coalesce(jsonb_agg(x), '[]') from (
        select event as label, count(*) as n, count(distinct visit_id) as visits from _av_rows where event not in ('view', 'engage') group by 1) x)
  ) || public.analytics_report_site(p_from, p_to, f->>'site');
end $$;

-- ما لا تقيده مرشحات الفئة والجمهور: توزيع الفئات والبوتات والمرفوض ومراكز البيانات والشذوذ، للموقع والمدة وحدهما
create or replace function public.analytics_report_site(p_from timestamptz, p_to timestamptz, p_site text default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with s as (
    select * from public.page_views
    where created_at >= p_from and created_at < p_to and (p_site is null or site = p_site)
  ), vfirst as (
    select distinct on (visit_id) visit_id, traffic_class, confidence from s where event = 'view' order by visit_id, created_at
  ), hcount as (
    select date_trunc('hour', created_at) as h, count(distinct visit_id) as v
    from public.page_views
    where created_at >= p_to - interval '28 days' and created_at < p_to and (p_site is null or site = p_site) and event = 'view'
    group by 1
  ), hours as (
    -- الساعات الصفرية صفوف بصفر، فلا ينحاز الوسيط والانحراف للأعلى على المواقع قليلة الزيارة
    select g.h, coalesce(c.v, 0) as v
    from generate_series(date_trunc('hour', p_to - interval '28 days'), date_trunc('hour', p_to - interval '1 second'), interval '1 hour') g(h)
    left join hcount c using (h)
  ), stats as (
    select percentile_cont(0.5) within group (order by v) as med from hours
  ), mad as (
    select (select med from stats) as med, percentile_cont(0.5) within group (order by abs(v - (select med from stats))) as mad from hours
  )
  select jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(x), '[]') from (
        select vf.traffic_class as label, count(*) as visits, sum(n.views)::bigint as views, round(avg(vf.confidence))::int as avg_conf
        from vfirst vf join (select visit_id, count(*) filter (where event = 'view') as views from s group by visit_id) n using (visit_id)
        group by 1) x),
    'bots', (select coalesce(jsonb_agg(x), '[]') from (
        select traffic_class as class, coalesce(bot_name, '') as label, coalesce(ai_kind, '') as ai_kind,
               count(*) filter (where event = 'view') as views, count(distinct visit_id) as visits, count(distinct path) as paths
        from s where traffic_class in ('verified_bot', 'declared_bot', 'ai_agent', 'suspected_bot') group by 1, 2, 3 order by 4 desc limit 60) x),
    'bot_pages', (select coalesce(jsonb_agg(x), '[]') from (
        select path as label, count(*) as views from s where traffic_class in ('verified_bot', 'declared_bot', 'ai_agent') and event = 'view'
        group by 1 order by 2 desc limit 30) x),
    'reasons', (select coalesce(jsonb_agg(x), '[]') from (
        select r as label, count(distinct visit_id) as visits from s, unnest(coalesce(reasons, '{}'::text[])) r
        where traffic_class = 'suspected_bot' group by 1 order by 2 desc) x),
    'rejections', (select coalesce(jsonb_agg(x), '[]') from (
        select reason as label, sum(n)::bigint as n, max(minute) as last from public.analytics_rejections
        where minute >= p_from and minute < p_to and (p_site is null or site = p_site or site = '') group by 1 order by 2 desc) x),
    'rejections_daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (minute at time zone 'Asia/Riyadh')::date as day, sum(n)::bigint as n, max(n) as peak_minute from public.analytics_rejections
        where minute >= p_from and minute < p_to and (p_site is null or site = p_site or site = '') group by 1) x),
    'datacenter', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
        select (created_at at time zone 'Asia/Riyadh')::date as day,
               count(distinct visit_id) filter (where net_type = 'datacenter') as dc, count(distinct visit_id) filter (where net_type is not null and net_type <> 'unknown') as known
        from s where event = 'view' group by 1) x),
    'anomalies', (select coalesce(jsonb_agg(x order by x.hour desc), '[]') from (
        select h as hour, v as visits, round((select med from mad)::numeric, 1) as median, round((select mad from mad)::numeric, 1) as mad
        from hours where h >= p_from and v >= 10 and v > (select med from mad) + 4 * greatest((select mad from mad), 1)
        order by h desc limit 20) x),
    'edge_since', (select min(created_at) from public.page_views where source = 'edge' and (p_site is null or site = p_site))
  );
$$;

revoke all on function public.analytics_reject(text, text, int) from public, anon, authenticated;
revoke all on function public.analytics_salt() from public, anon, authenticated;
revoke all on function public.analytics_retention() from public, anon, authenticated;
revoke all on function public.analytics_report(timestamptz, timestamptz, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.analytics_report_site(timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.analytics_reject(text, text, int) to service_role;
grant execute on function public.analytics_salt() to service_role;
grant execute on function public.analytics_retention() to service_role;
grant execute on function public.analytics_report(timestamptz, timestamptz, jsonb, boolean) to service_role;
grant execute on function public.analytics_report_site(timestamptz, timestamptz, text) to service_role;

-- كل يوم عند 02:41 بالتوقيت العالمي (05:41 الرياض): التجميع والحذف. وإتلاف الملح عند 00:01 الرياض بمهمة مستقلة. cron.schedule بالاسم نفسه يحدّث المهمة.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('site-analytics-retention', '41 2 * * *', $q$select public.analytics_retention()$q$);
    -- 21:01 بالتوقيت العالمي = 00:01 الرياض: إتلاف ملح الأمس فور انتهاء يومه، ولو لم تأتِ زيارة تنادي analytics_salt()
    perform cron.schedule('site-analytics-salt-purge', '1 21 * * *', $q$delete from public.analytics_salts where day <> (now() at time zone 'Asia/Riyadh')::date$q$);
  else
    raise notice 'pg_cron غير مفعل: site-analytics-retention لم تُجدول';
  end if;
end;
$$;

insert into leaders.schema_migrations (name) values ('20261130100000_site_analytics_edge') on conflict do nothing;
