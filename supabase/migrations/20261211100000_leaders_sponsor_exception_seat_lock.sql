-- ════════════════════════════════════════════════════════════════
-- القبول الاستثنائي لطلب الرعاية في معاملة واحدة: قفل الجهة، وفحص المقاعد، وحجز الطلب، وتثبيت الإعفاء
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الشفرة تستدعي الدالة الجديدة وحدها، وإن غابت عادت إلى المسار السابق (حجز الطلب ثم pin_sponsor_exception) كما هو
-- كانت pin_sponsor_exception تقفل صف الجهة ولا تقارن المقاعد المستهلكة بمقاعد العقد: الفحص في sponsor.ts قبل الاستدعاء خارج القفل،
-- فقبولان متزامنان يتجاوزان المقاعد. وكان الطلب يُحجز (pending -> approved) قبل التثبيت في استدعاء آخر، فانقطاع بينهما يترك طلبًا معتمدًا بلا إعفاء.
-- الإصلاح: دالة واحدة تقفل الجهة ثم الطلب، وتعدّ المقاعد الحية بقاعدة seatsUsed (entitlements.ts: مشاركون مميزون بإعفاء راعٍ غير مسحوب)،
-- وتقارنها بمقاعد العقد كما هي الآن (وفي over_seats بعد المقعد الذي يضيفه الخادم)، ثم تحجز الطلب وتثبت البندين موسومين، أو لا شيء.
-- النتائج: already_decided (لم يعد الطلب قيد المراجعة)، inactive، out، full (لا مقعد له والمقاعد ممتلئة)، exists، granted.
-- restore: drop function if exists leaders.approve_sponsor_exception(uuid, uuid, uuid, integer, text, text, text, text, text, timestamptz)

create or replace function leaders.approve_sponsor_exception(p_request uuid, p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text, p_decided_at timestamptz)
returns text language plpgsql set search_path to 'leaders' as $$
declare
  o record;
  req record;
  used int;
  has_seat boolean;
begin
  if p_kind is null or p_kind not in ('after', 'before', 'over_seats') then raise exception 'exception_kind: نوع الاستثناء غير معروف'; end if;
  -- ترتيب الأقفال كما في pin_sponsor_seat: الجهة أولًا، فلا يتقاطع قبولان على جهة واحدة
  select id, status, seats into o from leaders.organizations where id = p_org for update;
  select id, status, participant_id into req from leaders.sponsor_requests where id = p_request for update;
  if not found or req.status <> 'pending' or req.participant_id <> p_participant then return 'already_decided'; end if;
  if o.id is null or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  has_seat := exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null);
  if not has_seat and o.seats is not null then
    select count(distinct participant_id) into used from leaders.entitlements
     where organization_id = p_org and source = 'sponsor' and revoked_at is null;
    if used >= o.seats then return 'full'; end if;
  end if;
  update leaders.sponsor_requests set status = 'approved', organization_id = p_org, decided_by = p_by, decided_at = coalesce(p_decided_at, now())
   where id = p_request and status = 'pending';
  -- إعفاء حي نصفه يُكمَل البند الغائب كما في pin_sponsor_exception
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return case when has_seat then 'exists' else 'granted' end;
end $$;

revoke all on function leaders.approve_sponsor_exception(uuid, uuid, uuid, integer, text, text, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function leaders.approve_sponsor_exception(uuid, uuid, uuid, integer, text, text, text, text, text, timestamptz) to service_role;

insert into leaders.schema_migrations (name) values ('20261211100000_leaders_sponsor_exception_seat_lock') on conflict do nothing;
