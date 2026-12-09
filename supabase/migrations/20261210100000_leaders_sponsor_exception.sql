-- ════════════════════════════════════════════════════════════════
-- قبول رعاية استثنائي من طلبات الرعاية: لهذا المشارك وحده، بلا تعديل عقد الجهة (اعتماد المالك)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الشفرة لا تقرأ الأعمدة الجديدة، والقبول الاستثنائي وحده يستدعي الدالة الجديدة ويرد «طبّق ترحيل الاستثناء أولًا» إن غابت، وما سواه كما هو
-- كان طلب الرعاية المعلق لانتهاء مدة العقد أو قبل بدئه لا يُقبل إلا بتعديل تاريخي العقد، فيفتح المدة للجميع.
-- الإصلاح: الإدارة تقبله استثناءً صريحًا مسجلًا لهذا المشارك وحده: بندا الإعفاء يُدرجان موسومين بنوع الاستثناء
-- (after: بعد نهاية العقد، before: قبل بدئه، over_seats: فوق مقاعده) وسببه ومن قرره، وتواريخ العقد كما هي.
-- الحراسة كما في pin_sponsor_seat: الجهة غير النشطة، والمشارك خارج البرنامج، والإعفاء الحي (exists). ولا فحص للمدة ولا للمقاعد:
-- المقعد المضاف لـ over_seats يضيفه الخادم كما اليوم (sponsor.ts adminDecide).
-- restore: alter table leaders.entitlements drop column if exists exception_kind, drop column if exists exception_reason, drop column if exists exception_by; drop function if exists leaders.pin_sponsor_exception(uuid, uuid, integer, text, text, text, text, text)

alter table leaders.entitlements add column if not exists exception_kind text;
alter table leaders.entitlements add column if not exists exception_reason text;
alter table leaders.entitlements add column if not exists exception_by text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'entitlements_exception_kind_check' and conrelid = 'leaders.entitlements'::regclass) then
    alter table leaders.entitlements add constraint entitlements_exception_kind_check check (exception_kind is null or exception_kind in ('after', 'before', 'over_seats'));
  end if;
end $$;
comment on column leaders.entitlements.exception_kind is 'إعفاء راعٍ قُبل استثناءً لهذا المشارك وحده: after بعد نهاية العقد، before قبل بدئه، over_seats فوق مقاعده';

create or replace function leaders.pin_sponsor_exception(p_participant uuid, p_org uuid, p_program_value integer, p_currency text, p_note text, p_kind text, p_reason text, p_by text)
returns text language plpgsql set search_path to 'leaders' as $$
declare
  o record;
begin
  if p_kind is null or p_kind not in ('after', 'before', 'over_seats') then raise exception 'exception_kind: نوع الاستثناء غير معروف'; end if;
  select id, status into o from leaders.organizations where id = p_org for update;
  if not found or o.status <> 'active' then return 'inactive'; end if;
  if exists (select 1 from leaders.participants where id = p_participant and status in ('withdrawn', 'suspended')) then return 'out'; end if;
  -- إعفاء حي نصفه (بند واحد): يُكمَل البند الغائب كما في pin_sponsor_seat، فلا يبقى المشارك مغطى نصف تغطية
  if exists (select 1 from leaders.entitlements where participant_id = p_participant and organization_id = p_org and source = 'sponsor' and revoked_at is null) then
    insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
      select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
        from unnest(array['assessment', 'program']) as i
    on conflict do nothing;
    return 'exists';
  end if;
  insert into leaders.entitlements (participant_id, item, source, organization_id, granted_by, note, value_cents, currency, exception_kind, exception_reason, exception_by)
    select p_participant, i, 'sponsor', p_org, 'sponsor', p_note, case when i = 'program' then p_program_value else 0 end, p_currency, p_kind, left(p_reason, 300), p_by
      from unnest(array['assessment', 'program']) as i
  on conflict do nothing;
  return 'granted';
end $$;

revoke all on function leaders.pin_sponsor_exception(uuid, uuid, integer, text, text, text, text, text) from public, anon, authenticated;
grant execute on function leaders.pin_sponsor_exception(uuid, uuid, integer, text, text, text, text, text) to service_role;

insert into leaders.schema_migrations (name) values ('20261210100000_leaders_sponsor_exception') on conflict do nothing;
