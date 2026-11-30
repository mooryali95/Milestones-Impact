-- ════════════════════════════════════════════════════════════════
-- نسخ وثيقة المبادرة (تصور تعديل الوثيقة بعد التقديم، المرحلة 2، قرار المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- لقطة عند كل إرسال (submit) وعند الاعتماد (approve)، ولتحديث الجوهر لاحقًا (update، المرحلة 4).
-- النسخة تحفظ ما في الإجابات أصلًا وحده (الخلاصة والفصول والحقول وقيمها، capstone-versions.js) مع التاريخ وصاحب الفعل.
-- لا يراها إلا المستشار المسند والإدارة عبر الخادم: RLS مفعّل بلا سياسات للعملاء، وتُحذف مع حذف المشارك بمفتاحها الأجنبي.
-- capstones.snapshot يبقى مصدر المعتمد الحالي، ومنه وحده تقرأ الطباعة والتحقق. الفرق بين نسختين يُحسب عند العرض ولا يُخزَّن.
-- النقل: اللقطات المعتمدة القائمة تصير النسخة 1 (approve) ببصمتها المجمدة، وقائمة ما نُقل في backup_20261130_capstone_versions.

create table if not exists leaders.capstone_versions (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references leaders.participants(id) on delete cascade,
  version        integer not null check (version > 0),
  kind           text not null check (kind in ('submit', 'approve', 'update')),
  snapshot       jsonb not null,
  fingerprint    text,
  created_by     text,
  reason         text check (reason is null or char_length(reason) <= 2000),
  created_at     timestamptz not null default now(),
  unique (participant_id, version)
);
alter table leaders.capstone_versions enable row level security;
revoke all on leaders.capstone_versions from anon, authenticated;
grant all on leaders.capstone_versions to service_role;

-- restore: delete from leaders.capstone_versions v using leaders.backup_20261130_capstone_versions b where v.participant_id = b.participant_id and v.version = 1 and v.kind = 'approve' and v.reason = 'backfill'
create table if not exists leaders.backup_20261130_capstone_versions as
  select c.participant_id, c.snapshot->'issued'->>'fingerprint' as fingerprint, c.approved_at, now() as backed_up_at
    from leaders.capstones c
   where c.status = 'approved' and c.snapshot is not null
     and not exists (select 1 from leaders.capstone_versions v where v.participant_id = c.participant_id);
alter table leaders.backup_20261130_capstone_versions enable row level security;
revoke all on leaders.backup_20261130_capstone_versions from anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'backup_20261130_capstone_versions_participant_fk') then
    alter table leaders.backup_20261130_capstone_versions add constraint backup_20261130_capstone_versions_participant_fk
      foreign key (participant_id) references leaders.participants(id) on delete cascade;
  end if;
end $$;

-- النسخة 1 من اللقطة المعتمدة بالشكل المختصر نفسه (versionSnapshot): الخلاصة، والفصل بمفتاحه وعنوانه، والحقل بمفتاحه وعنوانه وقيمته
insert into leaders.capstone_versions (participant_id, version, kind, snapshot, fingerprint, created_by, reason, created_at)
  select c.participant_id, 1, 'approve',
         jsonb_build_object(
           'summary', coalesce(c.snapshot->>'summary', ''),
           'sections', coalesce((
             select jsonb_agg(jsonb_build_object(
                      'key', s->'key', 'title', s->'title',
                      'fields', coalesce((select jsonb_agg(jsonb_build_object('key', f->'key', 'label', f->'label', 'value', coalesce(f->'value', 'null'::jsonb)) order by fo)
                                            from jsonb_array_elements(coalesce(s->'fields', '[]'::jsonb)) with ordinality as x(f, fo)), '[]'::jsonb)
                    ) order by so)
               from jsonb_array_elements(coalesce(c.snapshot->'sections', '[]'::jsonb)) with ordinality as y(s, so)), '[]'::jsonb)),
         c.snapshot->'issued'->>'fingerprint', c.approved_by, 'backfill', coalesce(c.approved_at, now())
    from leaders.capstones c
    join leaders.backup_20261130_capstone_versions b on b.participant_id = c.participant_id
   where c.status = 'approved' and c.snapshot is not null
on conflict (participant_id, version) do nothing;

insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, after)
  select 'system', 'migration:20261130600000', 'capstone.versions-backfill', 'capstone_versions', null,
         jsonb_build_object('backfilled', count(*))
    from leaders.backup_20261130_capstone_versions
  having count(*) > 0;

insert into leaders.schema_migrations (name) values ('20261130600000_leaders_capstone_versions') on conflict do nothing;
