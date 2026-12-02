-- ════════════════════════════════════════════════════════════════
-- قائمة المبادرات على الخادم (تصور صفحة المبادرات، المرحلة 1أ): فهارس القراءة وحدها
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant فهارس قراءة وحدها، والقائمة تعمل قبلها كما بعدها بلا فرق إلا في الزمن
-- capstones_reviewed_idx      طابور ما بعد القرار (المقيَّمة والمعادة) بتاريخ القرار، ومنذ متى ينتظر
-- فهرس سجل التدقيق (جدول كبير) في ترحيل وحده بلا معاملة: 20261202100100_initiatives_audit_idx
-- فهرس (participant_id, model_id) على model_submissions لا يُضاف: القيد الفريد model_submissions_participant_id_model_id_key يغطيه
create index if not exists capstones_reviewed_idx on leaders.capstones (status, reviewed_at);

insert into leaders.schema_migrations (name) values ('20261202100000_initiatives_list') on conflict do nothing;
