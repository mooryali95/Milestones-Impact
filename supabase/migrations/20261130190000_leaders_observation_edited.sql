-- ════════════════════════════════════════════════════════════════
-- تعديل ملاحظة الملف وحذفها لكاتبها من المستشارين (المرحلة 3، ملف المشارك M8؛ مراجعة الخبير 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تقرأ الملاحظات بـ'*' فغياب العمود يعني «لم تُعدّل»، والتعديل قبل الترحيل يُحفظ بلا وقته (observations.ts)
-- edited_at: آخر تعديل للنص أو النوع أو العنوان، يظهر «عُدّلت» بجانب الملاحظة. ما قبل التعديل في سجل التدقيق (observation.edit).
-- عمود جديد فارغ: لا تغيير بيانات قائمة فلا نسخة احتياطية.
alter table leaders.participant_observations add column if not exists edited_at timestamptz;
comment on column leaders.participant_observations.edited_at is 'آخر تعديل من كاتب الملاحظة (advisorEdit في observations.ts). النص السابق في audit_log بفعل observation.edit';

insert into leaders.schema_migrations (name) values ('20261130190000_leaders_observation_edited') on conflict do nothing;
