-- migrate: no-transaction
-- deploy-gate: tolerant فهرس قراءة وحده على العمود الجديد، والقراءات تعمل قبله كما بعده بلا فرق إلا في الزمن
-- الحسابات المدموجة قليلة، فالفهرس جزئي عليها وحدها (20261209100000). الجدول كبير، فالفهرس متزامن خارج معاملة
create index concurrently if not exists participants_merged_into_idx on leaders.participants (merged_into) where merged_into is not null;

insert into leaders.schema_migrations (name) values ('20261209100100_leaders_participants_merged_into_idx') on conflict do nothing;
