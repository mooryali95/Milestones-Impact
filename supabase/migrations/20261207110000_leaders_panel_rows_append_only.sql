-- deploy-gate: tolerant الدالة لا تحذف صف لجنة أبدًا (حذفها الوحيد صف رأي ثانٍ في capstone-second.ts:286)، فتعمل قبل الترحيل وبعده
-- restore: drop trigger if exists capstone_assessments_panel_append_only on leaders.capstone_assessments
-- ════════════════════════════════════════════════════════════════
-- صفوف لجنة التحكيم إلحاقية (T-04، 2026-12-07)
-- ════════════════════════════════════════════════════════════════
-- نتيجة اللجنة استشارية والقرار بيد المقرِّر (ت2 وت7). سجل اللجنة (panel_close وoverride وpanel_summary) لا يُحذف
-- صفًّا صفًّا: يرفض المحفّز الحذف المباشر لصف kind = 'panel'. ويمر الحذف المتسلسل من participants أو capstone_versions
-- (ON DELETE CASCADE في baseline.sql:3485 و3489)، فيبقى حذف المشارك ومسح البيانات والعرض التجريبي كما كانت:
-- المتسلسل ينفّذه محفّز المرجعية (RI)، فيصل هذا المحفّز بعمق أكبر من 1. آمن لإعادة التشغيل.
-- للعلم: كل حذف من داخل محفّز آخر يمر كذلك (العمق أكبر من 1)، وحذف نسخة يحذف صفوف لجنتها بالتسلسل؛ لا شفرة قائمة تفعل أيًّا منهما.

create or replace function leaders.capstone_assessments_panel_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.kind = 'panel' and pg_trigger_depth() <= 1 then
    raise exception 'صفوف لجنة التحكيم لا تُحذف' using errcode = '42501';
  end if;
  return old;
end $$;

drop trigger if exists capstone_assessments_panel_append_only on leaders.capstone_assessments;
create trigger capstone_assessments_panel_append_only
  before delete on leaders.capstone_assessments
  for each row execute function leaders.capstone_assessments_panel_guard();

insert into leaders.schema_migrations (name) values ('20261207110000_leaders_panel_rows_append_only') on conflict do nothing;
