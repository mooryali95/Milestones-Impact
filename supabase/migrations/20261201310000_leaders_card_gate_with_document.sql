-- ════════════════════════════════════════════════════════════════
-- بوابة بطاقة المبادرة: قيمة ثالثة «تُراجَع مع الوثيقة» (قرار المالك 2026-11-30: اعتماد البطاقة ليس شرطًا في دفعة تختار ذلك)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant الدالة تقرأ القيمة الجديدة إن وُجدت وحدها (cardGateOf في logic.js)، وقبل الترحيل يفشل حفظها برسالة القاعدة وتبقى القيمتان القائمتان كما هما
-- with_document: الرحلة كما في provisional (تمضي بعد تسليم البطاقة)، وتُقدَّم الوثيقة كاملة والبطاقة مسلَّمة ولو لم تُعتمد بعد،
-- فيراجعها المستشار مع الوثيقة (cardGate في capstone.js). البطاقة المعادة بملاحظات تمنع التقديم في كل دفعة كما كانت.
-- القيد وحده يتسع: القيمة الافتراضية provisional باقية، ولا صف قائم يتغير، فلا نسخة احتياطية.
alter table leaders.cohorts drop constraint if exists cohorts_card_gate_chk;
alter table leaders.cohorts add constraint cohorts_card_gate_chk check (card_gate in ('provisional', 'approval', 'with_document'));
comment on column leaders.cohorts.card_gate is 'بوابة بطاقة المبادرة (cardGateOf في logic.js): provisional تنطلق الرحلة بعد التسليم، approval تنتظر الاعتماد، وفي الحالين اعتماد البطاقة شرط تسليم الوثيقة. with_document: الرحلة كما في provisional وتُقدَّم الوثيقة والبطاقة مسلَّمة ولو لم تُعتمد (cardGate في capstone.js)';

insert into leaders.schema_migrations (name) values ('20261201310000_leaders_card_gate_with_document') on conflict do nothing;
