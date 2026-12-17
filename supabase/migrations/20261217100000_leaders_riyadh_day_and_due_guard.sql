-- إصلاحان من المراجعة الشاملة (لا يُغيَّر توقيع ولا صلاحية):
-- 1) فحص مدة عقد الجهة في pin_sponsor_seat باليوم بتوقيت الرياض، كما يحسبه sponsor.ts (localDay)، لا current_date (UTC)
--    فلا يختلف قرار الواجهة وقرار القاعدة بين 00:00 و03:00 بالرياض في أول يوم العقد واليوم التالي لنهايته.
-- 2) قيد طلب تعديل الوثيقة: شرط تأخير الموعد آمن مع NULL (المقارنة بـ NULL تُعدّ رفضًا لا سماحًا).

create or replace function leaders.pin_sponsor_seat(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text)
returns text language plpgsql set search_path to 'leaders' as $$
declare
  o record;
begin
  select id, seats, contract_starts, contract_ends, status into o from leaders.organizations where id = p_org for update;
  if not found or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  if exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null) then
    insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency)
      select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency
        from unnest(array['assessment', 'program']) as i
    on conflict do nothing;
    return 'exists';
  end if;
  if o.contract_starts is not null and (now() at time zone 'Asia/Riyadh')::date < o.contract_starts then return 'before'; end if;
  if o.contract_ends is not null and (now() at time zone 'Asia/Riyadh')::date > o.contract_ends then return 'after'; end if;
  if not leaders.org_seat_room(p_org, p_participant) then return 'full'; end if;
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return 'granted';
end $$;
revoke all on function leaders.pin_sponsor_seat(uuid, uuid, integer, text, text) from public, anon, authenticated;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then
  grant execute on function leaders.pin_sponsor_seat(uuid, uuid, integer, text, text) to service_role; end if; end $$;

-- كل قاعدة في القيد كما في 20261215100000، والمقارنة وحدها آمنة مع NULL
create or replace function leaders.capstone_change_requests_guard() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if new.scope is distinct from old.scope
     or new.chapters is distinct from old.chapters or new.reason is distinct from old.reason
     or new.notes is distinct from old.notes
     or (new.due_date is distinct from old.due_date
         and not (old.status = 'open' and new.status = 'open' and coalesce(new.due_date > old.due_date, false)))
     or new.source is distinct from old.source or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or (new.version_id is distinct from old.version_id and new.version_id is not null) then
    raise exception 'capstone_change_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'open' and (new.status is distinct from old.status or new.closed_at is distinct from old.closed_at
     or new.closed_by is distinct from old.closed_by
     or (new.close_version_id is distinct from old.close_version_id and new.close_version_id is not null)) then
    raise exception 'capstone_change_requests: الطلب المغلق لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $$;

insert into leaders.schema_migrations (name) values ('20261217100000_leaders_riyadh_day_and_due_guard') on conflict do nothing;
