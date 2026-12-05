-- ════════════════════════════════════════════════════════════════
-- عمود decided_as في سجل قرار الشهادة (OPS-08، كشفه critical.mjs)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant عمود بقيمة افتراضية على جدول للإضافة وحدها؛ قبله تفشل كتابة السطر وحدها وينبَّه الفريق ولا يُرد قرار (final.ts logDecision)
-- الجدول طُبّق قبل أن يحمل تعريفه هذا العمود (اللقطة supabase/schema/baseline.sql بلاه)، و«create table if not exists» في
-- 20261205150000 لا يضيفه، فكل سطر قرار يفشل بـ«Could not find the 'decided_as' column». يُضاف هنا بشرطه.
-- لا نقل ولا حذف لأي بيانات. التراجع: alter table leaders.certificate_decision_log drop column decided_as;
alter table leaders.certificate_decision_log add column if not exists decided_as text not null default 'admin';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'certificate_decision_log_decided_as_check') then
    alter table leaders.certificate_decision_log add constraint certificate_decision_log_decided_as_check
      check (decided_as in ('admin', 'advisor', 'lead', 'deputy', 'member'));
  end if;
end $$;
notify pgrst, 'reload schema';
