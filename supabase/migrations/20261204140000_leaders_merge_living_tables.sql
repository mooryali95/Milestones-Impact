-- ════════════════════════════════════════════════════════════════
-- دمج الحسابين يمر على سجل تقييمات الوثيقة (إصلاح: الدمج كان يفشل لكل حساب بعد 20261204100000)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant صلاحية عمود وإعادة تعريف محفز بالقاعدة نفسها، لا جدول ولا عمود جديد، فالكود القائم يعمل قبله وبعده كما هو
-- السبب: merge_participants تعمل بصلاحية المستدعي (service_role) وتنقل participant_id في كل جدول يشير إلى المشارك بأمر update
-- واحد لكل جدول، وصلاحية الكتابة في capstone_assessments كانت إضافة وقراءة وحذف وحدها، فيُرد الأمر قبل أي صف ويفشل الدمج كله
-- (ومعه معاينته merge_preview وفكه unmerge_participants).
-- الإصلاح: صلاحية تعديل عمود participant_id وحده للخادم، والمحفز يمرر التعديل الذي لا يغيّر إلا participant_id ويرد ما سواه،
-- فالسجل يبقى يُضاف إليه ولا يُعدَّل محتواه. capstone_change_requests وagreement_confirmations لا يلزمهما شيء: للخادم فيهما
-- صلاحية التعديل، وحارس الطلب لا يمنع نقل participant_id، ولا محفز على التأكيد.
-- لا نقل ولا حذف لأي بيانات.
-- restore: revoke update (participant_id) on leaders.capstone_assessments from service_role

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant update (participant_id) on leaders.capstone_assessments to service_role;
  end if;
end $$;

-- سجل يُضاف إليه ولا يُستبدل منه شيء: أي تعديل لصف قائم يُرد، أيًّا كان صاحبه.
-- إلا نقل الصف كما هو إلى حساب آخر (participant_id وحده وكل عمود سواه كما كان)، وبه يدمج merge_participants الحسابين ويفكهما unmerge_participants
create or replace function leaders.capstone_assessments_append_only() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if (to_jsonb(new) - 'participant_id') = (to_jsonb(old) - 'participant_id') then return new; end if;
  raise exception 'capstone_assessments: السجل يُضاف إليه ولا يُعدَّل' using errcode = '55000';
end $$;
drop trigger if exists capstone_assessments_append_only on leaders.capstone_assessments;
create trigger capstone_assessments_append_only before update on leaders.capstone_assessments
  for each row execute function leaders.capstone_assessments_append_only();

insert into leaders.schema_migrations (name) values ('20261204140000_leaders_merge_living_tables') on conflict do nothing;
