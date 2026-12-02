-- migrate: no-transaction
-- deploy-gate: tolerant فهرس قراءة وحده على سجل التدقيق، والقائمة تعمل قبله كما بعده بلا فرق إلا في الزمن
-- قائمة المبادرات (تصور صفحة المبادرات، المرحلة 1أ): «من قرر» وتعذّر الإشعار تقرأ entity_id = any(...) and action = any(...).
-- الفهرس القائم audit_log_entity_idx يبدأ بعمود entity الذي لا تصفّي به هذه القراءات. الجدول كبير، فالفهرس متزامن خارج معاملة
create index concurrently if not exists audit_log_entity_action_idx on leaders.audit_log (entity_id, action, created_at desc);

insert into leaders.schema_migrations (name) values ('20261202100100_initiatives_audit_idx') on conflict do nothing;
