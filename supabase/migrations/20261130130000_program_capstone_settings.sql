-- deploy-gate: tolerant قبله تقرأ capstone.ts إعداد البرنامج بـ select('*') فيغيب العمود ويأخذ كل برنامج الافتراض (capstoneConfig)، ويرد حفظ الشاشة بخطأ صريح لا يغير شيئًا
-- ════════════════════════════════════════════════════════════════
-- إعداد وثيقة المبادرة لكل برنامج (تصور الوثيقة الموحد 4.6، م5)
-- ════════════════════════════════════════════════════════════════
-- programs.capstone_settings: ما يختلف عن الافتراض وحده (capstoneSettingsDiff في capstone.js): ready_min وmax_revisions
-- وsponsor_required وblocking. فارغ = الافتراض نفسه، فلا يتغير شيء لأي برنامج قائم. يُجمَّد في program_versions.data
-- عند حفظ النسخة (programs.ts snapshotVersion)، والدفعة تقرأ نسختها. لا بيانات مشاركين فيه.
-- آمن لإعادة التشغيل.

alter table leaders.programs add column if not exists capstone_settings jsonb not null default '{}'::jsonb;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'programs_capstone_settings_object') then
    alter table leaders.programs add constraint programs_capstone_settings_object check (jsonb_typeof(capstone_settings) = 'object');
  end if;
end $$;

comment on column leaders.programs.capstone_settings is 'إعداد وثيقة المبادرة للبرنامج: ما يختلف عن الافتراض وحده (capstone.js capstoneConfig)';

insert into leaders.schema_migrations (name) values ('20261130130000_program_capstone_settings') on conflict do nothing;
