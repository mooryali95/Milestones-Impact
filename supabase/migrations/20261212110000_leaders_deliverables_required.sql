-- deploy-gate: tolerant محتوى نماذج فقط: تُرفع خاصية deepen_after عن حقل قائم وتُعدَّل أعمدته وتلميحه للتأسيسي، والدوال تقرأ الحقول كما هي قبله وبعده
-- ════════════════════════════════════════════════════════════════
-- جدول المخرجات في بطاقة المبادرة إلزامي للتأسيسي بصيغة مخففة (اعتمده المالك 2026-12-12، الخيار ب)
-- ════════════════════════════════════════════════════════════════
-- التصور: docs/content/2026-12-12-تصور-إلزام-جدول-المخرجات-للتأسيسي-v1.md
-- كان الجدول «تعمّق إن شئت» للتأسيسي المعتمد بعد 20261130070000_leaders_foundational_core، فقُبلت بطاقة بلا مخرجات.
-- الآن: إلزامي له بعمودين («ما الذي ستسلّمه» و«متى») وصف واحد على الأقل (كان min_rows_beginner = 2)، ويُحذف من تلميحه
-- ذكر «كيف تعرف أنه اكتمل». صف واحد يُبقي وقت التأسيسي في حد الـ120 دقيقة (docMinutes: صفان = 123، صف = 120؛ قرار المالك).
-- المتوسط والمتقدم لا يتغير لهما شيء (الأعمدة الثلاثة والصفوف الثلاثة كما هي).
-- يسري على كل تسليم جديد، ومنه من بدأ بطاقته ولم يسلّمها، وما أُعيد للتعديل. البطاقة المعتمدة مقفلة فلا تتأثر.
-- ما كتبه المشارك في عمود معيار القبول يبقى في صفه المخزن ولا يُحذف (لا فقد).
-- restore: update leaders.learning_models t set fields = b.fields from leaders.backup_20261212_deliverables b where t.id = b.id

create table if not exists leaders.backup_20261212_deliverables as
  select id, fields from leaders.learning_models where key = 'initiative-charter';
alter table leaders.backup_20261212_deliverables enable row level security;

update leaders.learning_models m
   set fields = (select jsonb_agg(case when f->>'key' = 'deliverables' and f->>'type' = 'table'
                                       then (f - 'deepen_after') || jsonb_build_object(
                                              'columns_beginner', jsonb_build_array(0, 2),
                                              'min_rows_beginner', 1,
                                              'labels_beginner', jsonb_build_array('ما الذي ستسلّمه', 'متى'),
                                              'hint_beginner', 'المخرج: شيء تسلّمه ويُرى، والموعد بالأسبوع من البداية: «الأسبوع 6»')
                                       else f end order by ord)
                   from jsonb_array_elements(m.fields) with ordinality as e(f, ord))
 where m.key = 'initiative-charter'
   and exists (select 1 from jsonb_array_elements(m.fields) f
                where f->>'key' = 'deliverables' and f->>'type' = 'table'
                  and (f ? 'deepen_after' or f->'columns_beginner' is distinct from '[0, 2]'::jsonb or f->'min_rows_beginner' is distinct from '1'::jsonb));

insert into leaders.schema_migrations (name) values ('20261212110000_leaders_deliverables_required') on conflict do nothing;
