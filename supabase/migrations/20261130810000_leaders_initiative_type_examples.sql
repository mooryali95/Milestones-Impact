-- deploy-gate: tolerant محتوى نماذج فقط. خاصية examples_by_type لا تقرؤها الدوال ولا التطبيقات الأقدم فتعرض التلميح العام كما كان، ولا يتغير بها مطلوب ولا جاهزية
-- ════════════════════════════════════════════════════════════════
-- نوع المبادرة، المرحلة 6.2: مثال لكل نوع على حقول نواة البطاقة (تصور م6، الخيار أ، اعتمده المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- مسودة محتوى للأنواع الثلاثة على ستة حقول، يعتمدها المالك أو يعدّلها من محرر الكتيب (خانة لكل نوع). المثال يحل محل المثال العام
-- في تلميح التأسيسي، وما غاب أو «أخرى» يرجع إلى العام. لا يُكتب فوق حقل يحمل أمثلة أنواع (ما حرّرته الإدارة). آمن لإعادة التشغيل.

-- restore: update leaders.learning_models m set fields = b.b::jsonb from leaders.backup_20261130_initiative_type_examples b where m.key = b.ref
create table if not exists leaders.backup_20261130_initiative_type_examples as
  select key ref, fields::text b from leaders.learning_models where key = 'initiative-charter';
alter table leaders.backup_20261130_initiative_type_examples enable row level security;
revoke all on leaders.backup_20261130_initiative_type_examples from anon, authenticated;

create or replace function pg_temp.ex_patch(mkey text, fkey text, ex jsonb)
returns void language sql as $f$
  update leaders.learning_models m
     set fields = (select jsonb_agg(case when f->>'key' = fkey and not f ? 'examples_by_type' then f || jsonb_build_object('examples_by_type', ex) else f end order by ord)
                     from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
   where m.key = mkey and exists (select 1 from jsonb_array_elements(m.fields) f where f->>'key' = fkey and not f ? 'examples_by_type');
$f$;

select pg_temp.ex_patch('initiative-charter', 'title', $j${"community": "ساعة رقمية لكبار السن في الحي", "internal": "تقليص زمن صرف العهد في الإدارة", "digital": "طلب الإجازة إلكترونيًا بدل النموذج الورقي"}$j$::jsonb);
select pg_temp.ex_patch('initiative-charter', 'objective', $j${"community": "أن يصل كبار السن في الحي إلى الخدمات الرقمية بأنفسهم", "internal": "رفع رضا الموظفين عن خدمات الإدارة المالية", "digital": "أن تُنجز خدمات الموظفين كلها دون ورق بنهاية العام"}$j$::jsonb);
select pg_temp.ex_patch('initiative-charter', 'problem', $j${"community": "18 من 25 مسنًا في الحي يطلبون من غيرهم حجز مواعيدهم (حصر الجمعية 2026)", "internal": "صرف العهدة يستغرق 9 أيام عمل في المتوسط (سجل الإدارة، آخر 3 أشهر)", "digital": "يُقدَّم 120 طلب إجازة ورقيًا كل شهر، ويتأخر اعتماد ثلثها أكثر من أسبوع (سجل الموارد البشرية)"}$j$::jsonb);
select pg_temp.ex_patch('initiative-charter', 'in_scope', $j${"community": "لقاء أسبوعي لتعليم تطبيقين، ومتطوع يرد على الأسئلة", "internal": "توحيد نموذج الطلب، وتحديد مسؤول اعتماد واحد، ومتابعة أسبوعية للمتأخر", "digital": "نموذج إلكتروني للطلب، ومسار اعتماد من المدير المباشر، وإشعار للموظف بالنتيجة"}$j$::jsonb);
select pg_temp.ex_patch('initiative-charter', 'out_scope', $j${"community": "لن نصلح الأجهزة ولن نشتري هواتف", "internal": "لن نغيّر لائحة الصرف ولا سقوف العهد", "digital": "لن نشتري نظامًا جديدًا، ولن نربط الرواتب في هذه المرحلة"}$j$::jsonb);
select pg_temp.ex_patch('initiative-charter', 'deliverables', $j${"community": "دليل مصور من 10 صفحات، يكتمل حين يجربه 5 مسنين دون مساعدة، الأسبوع 6", "internal": "إجراء صرف موحد معتمد من المدير، يكتمل بتوقيعه وتعميمه، الأسبوع 4", "digital": "نموذج إجازة إلكتروني يعمل، يكتمل حين يُقدَّم عبره أول 20 طلبًا، الأسبوع 8"}$j$::jsonb);

insert into leaders.schema_migrations (name) values ('20261130810000_leaders_initiative_type_examples') on conflict do nothing;
