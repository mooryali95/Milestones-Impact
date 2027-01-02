-- deploy-gate: tolerant قبله من أنهى برنامجًا لا يدعو المدير نفسه في برنامجه الجديد (يُرد بسببه)، وتقديره السابق باقٍ كما كتبه، وكل دعوة أخرى كما كانت
-- ════════════════════════════════════════════════════════════════
-- تقدير المدير لكل برنامج وحده (المرحلة 1 من «الرحلة وما بعدها»، اعتماد المالك 2027-01-02)
-- ════════════════════════════════════════════════════════════════
-- كان القيد الفريد (المشارك، البريد، الوقت) يمنع المدير نفسه من تقدير موظفه في برنامج ثانٍ، فإما يُرد وإما يُكتب فوق تقديره الأول.
-- superseded_at: وقت دُعي فيه المقيّم نفسه من جديد لبرنامج لاحق. الصف السابق يبقى كما هو، ويخرج من القيد وحده.
-- لا يُكتب على صف قائم شيء، ولا يُحذف صف.
-- التراجع: drop index leaders.raters_impact_current_key;
--   create unique index raters_impact_email_phase_key on leaders.raters (participant_id, email, phase) where cycle_id is null;
--   alter table leaders.raters drop column superseded_at;  (بعد التأكد أن لا صف له قيمة فيه)

alter table leaders.raters add column if not exists superseded_at timestamptz;
comment on column leaders.raters.superseded_at is 'دُعي المقيّم نفسه من جديد لبرنامج لاحق: تقديره هذا لبرنامجه السابق. فارغ: الجاري';

-- الجديد يُبنى قبل أن يُزال القديم، في معاملة واحدة، فلا لحظة بلا قيد
create unique index if not exists raters_impact_current_key on leaders.raters (participant_id, email, phase) where cycle_id is null and superseded_at is null;
drop index if exists leaders.raters_impact_email_phase_key;

insert into leaders.schema_migrations (name) values ('20270103100000_leaders_raters_per_program') on conflict do nothing;
