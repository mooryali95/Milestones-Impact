-- deploy-gate: tolerant قبله لا تبدأ دورة 360 جديدة (و360 مطفأ أصلًا)، وما سبقه من الدورات يُحسب كما كان
-- ════════════════════════════════════════════════════════════════
-- تقييم 360: قواعد الإخفاء وأرقام التقرير تُثبَّت مع الدورة (تصور حد الإخفاء، اعتمده المالك 2026-12-28)
-- ════════════════════════════════════════════════════════════════
-- التقرير كان يُحسب في كل فتح من إعدادات اليوم وصفوف اليوم، فمن قارن نسختين منه استخرج تقدير فرد بالطرح.
-- rules: حدود الإخفاء والإصدار وسقوف المجموعات وفرق الفجوة ومراسي السلم كما كانت عند بدء الدورة. تُكتب مع إنشاء الصف وحده.
-- report: أرقام التقرير عند أول فتح بعد الإغلاق، بلا الملاحظات المكتوبة ولا اسم مقيّم. تُكتب مرة وهي خالية.
-- يكتبهما ويقرؤهما feedback360.ts وحده. لا تعبئة لما سبق: دورة بلا rules تبقى على سلوكها ولا يُحفظ لها report.
-- التراجع: alter table leaders.feedback_cycles drop column report, drop column rules;

alter table leaders.feedback_cycles add column if not exists rules jsonb;
alter table leaders.feedback_cycles add column if not exists report jsonb;
do $$ begin
  alter table leaders.feedback_cycles add constraint feedback_cycles_rules_object check (rules is null or jsonb_typeof(rules) = 'object');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table leaders.feedback_cycles add constraint feedback_cycles_report_object check (report is null or jsonb_typeof(report) = 'object');
exception when duplicate_object then null; end $$;
comment on column leaders.feedback_cycles.rules is 'قواعد الإخفاء والسلم كما كانت عند بدء الدورة (CYCLE_RULES). لا تُعدَّل بعده. فارغ: دورة سبقت العمود';
comment on column leaders.feedback_cycles.report is 'أرقام التقرير عند أول فتح بعد الإغلاق، بلا ملاحظات ولا أسماء. تُكتب مرة واحدة. فارغ: لم يُفتح بعد';

insert into leaders.schema_migrations (name) values ('20261226100000_leaders_f360_cycle_rules') on conflict do nothing;
