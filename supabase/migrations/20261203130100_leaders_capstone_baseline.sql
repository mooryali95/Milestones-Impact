-- ════════════════════════════════════════════════════════════════
-- خط أساس وثيقة المبادرة ومسيرتها (الوثيقة الحية، المرحلة الأولى، قرار المالك 2026-12-03)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الخط يُجمَّد ويُقرأ بكتابة متسامحة (capstone.ts freezeBaseline وjourneyFor)، فالاعتماد والتقديم والقرار تمضي قبله كما كانت
-- نسخة جديدة باسم baseline في capstone_versions، ولا يتغير شيء في النسخ القائمة:
--   auto: تُجمَّد مرة واحدة عند اعتماد بطاقة المبادرة (بداية التأهيل) من الوثيقة يومها.
--   reset: تعيد الإدارة تحديده بسبب مكتوب، فتنشأ نسخة جديدة ويبقى القديم مؤرشفًا لا يُحذف (الخط الحالي آخرها رقمًا).
--   rebuilt: «معاد بناؤه» لمن سبق هذا الترحيل: من أقدم نسخة محفوظة له، بتاريخها.
-- auto وrebuilt مرة واحدة لكل مشارك (فهرس فريد جزئي يمنع تجميدين متزامنين)، وreset بلا حد لأنه قرار مكتوب.
-- تقييم خط الأساس بالمعيار نفسه صف في capstone_assessments بقرار baseline، فيُقاس النمو في كل بُعد.
-- النقل: لكل مشارك له نسخ ولا خط أساس له، نسخة rebuilt من أقدم نسخه، وقائمة من نُقل في backup_20261203_capstone_baseline.
-- لا تعديل ولا حذف لأي صف قائم: القيدان يُوسَّعان بقيمة جديدة ويبقى كل ما كان مقبولًا.

alter table leaders.capstone_versions drop constraint if exists capstone_versions_kind_check;
alter table leaders.capstone_versions add constraint capstone_versions_kind_check
  check (kind in ('submit', 'approve', 'update', 'baseline'));
alter table leaders.capstone_versions add column if not exists origin text
  check (origin is null or origin in ('auto', 'reset', 'rebuilt'));
create unique index if not exists capstone_versions_one_baseline
  on leaders.capstone_versions (participant_id) where kind = 'baseline' and origin in ('auto', 'rebuilt');

alter table leaders.capstone_assessments drop constraint if exists capstone_assessments_decision_check;
alter table leaders.capstone_assessments add constraint capstone_assessments_decision_check
  check (decision in ('accept', 'return', 'rescore', 'uphold', 'update_accept', 'update_keep', 'baseline'));

-- restore: delete from leaders.capstone_versions v using leaders.backup_20261203_capstone_baseline b where v.participant_id = b.participant_id and v.kind = 'baseline' and v.origin = 'rebuilt'
create table if not exists leaders.backup_20261203_capstone_baseline as
  select v.participant_id, v.id as source_version_id, v.created_at as source_at, now() as backed_up_at
    from (select distinct on (participant_id) participant_id, id, created_at
            from leaders.capstone_versions
           where kind <> 'baseline'
           order by participant_id, version) v
   where not exists (select 1 from leaders.capstone_versions b where b.participant_id = v.participant_id and b.kind = 'baseline');
alter table leaders.backup_20261203_capstone_baseline enable row level security;
revoke all on leaders.backup_20261203_capstone_baseline from anon, authenticated;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'backup_20261203_capstone_baseline_participant_fk') then
    alter table leaders.backup_20261203_capstone_baseline add constraint backup_20261203_capstone_baseline_participant_fk
      foreign key (participant_id) references leaders.participants(id) on delete cascade;
  end if;
end $$;

-- الرقم بعد آخر نسخة (الرقم داخلي لا يراه المشارك)، والتاريخ تاريخ أقدم نسخة فيأتي الخط أولًا في المسيرة
insert into leaders.capstone_versions (participant_id, version, kind, origin, snapshot, fingerprint, created_by, reason, created_at)
  select b.participant_id,
         (select max(x.version) from leaders.capstone_versions x where x.participant_id = b.participant_id) + 1,
         'baseline', 'rebuilt', s.snapshot, s.fingerprint, 'system', 'من أقدم نسخة محفوظة', b.source_at
    from leaders.backup_20261203_capstone_baseline b
    join leaders.capstone_versions s on s.id = b.source_version_id
   where not exists (select 1 from leaders.capstone_versions v where v.participant_id = b.participant_id and v.kind = 'baseline');

insert into leaders.audit_log (actor_type, actor, action, entity, entity_id, after)
  select 'system', 'migration:20261203130100', 'capstone.baseline-rebuilt', 'capstone_versions', null,
         jsonb_build_object('rebuilt', count(*))
    from leaders.backup_20261203_capstone_baseline
  having count(*) > 0;

insert into leaders.schema_migrations (name) values ('20261203130100_leaders_capstone_baseline') on conflict do nothing;
