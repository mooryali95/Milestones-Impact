-- ════════════════════════════════════════════════════════════════
-- قرينة الطول في 21 سؤالًا (تقييم سفراء R1 وT8، اعتماد المالك 2026-11-30)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant بيانات محتوى فقط: نصوص الخيارات الخاطئة تُطال لتصير بدائل مقنعة فلا تُعرف الصحيحة بطولها.
-- الصحيحة والدرجات والمعرّفات والشرح لا تتغير، فلا تتأثر إجابات سابقة ولا نقاط. كل تغيير مشروط بالنص الأصلي حرفيًا،
-- فما عدّلته الإدارة بعد الزرع يبقى كما هو. التحقق: قاعدة lengthCue (length-cue.js) على الصياغة الجديدة كلها متوازنة.
-- القفل (D02، 20261107180000): أداة مختبر لها محاولة منتهية، واختبار باب له نتيجة، لا يُعدَّلان هنا فيتخطاهما الترحيل
-- بشرطه نفسه. تصويبهما بمسار الترقيع بتوقيعين (scripts/content/patch.mjs) بقرار المالك. الأسئلة غير المقفلة تُصوَّب الآن.
-- restore: update leaders.questions t set options = b.options from leaders.backup_20261130_length_cue_questions b where t.id = b.id; update leaders.handbook_modules t set quiz_md = b.quiz_md from leaders.backup_20261130_length_cue_modules b where t.id = b.id; update leaders.lab_items t set spec = b.spec from leaders.backup_20261130_length_cue_lab b where t.id = b.id
create table if not exists leaders.backup_20261130_length_cue_questions as select id, options from leaders.questions where text_ar = 'قائد يوضح لكل عضو ما المتوقع منه ويكافئ الإنجاز بعدل، لكن فريقه لا يتجاوز الحد الأدنى. ما الذي ينقصه وفق نموذج المدى الكامل؟';
alter table leaders.backup_20261130_length_cue_questions enable row level security;
create table if not exists leaders.backup_20261130_length_cue_modules as select id, quiz_md from leaders.handbook_modules
 where position('- ثبات في الخطة لأن المعلم ما زال قائمًا
- أمر طبيعي يكفيه تحديث التاريخ في كل تقرير
* انزلاق متكرر يستدعي قرارًا عند المعلم، لا تاريخًا جديدًا
- خطأ في الرسم، لأن خط المعلم يجب أن يهبط' in coalesce(quiz_md, '')) > 0
      or position('- متأخر في الجدول وضمن التكلفة
* في موعده ومتجاوز للتكلفة، ويُتوقع أن ينتهي بنحو 15 مليونًا إن استمر الأداء
- متأخر ومتجاوز معًا، والتقدير عند الإكمال 12 مليونًا
- في موعده وضمن التكلفة، لأن المنجز يساوي المخطط' in coalesce(quiz_md, '')) > 0
      or position('- تقييم الأثر المستقل بعد الإغلاق
* خط الأساس المبكر، فلا قياس أثر بلا نقطة بداية تُبنى قبل التدخل
- معايير DAC الست، لأنها تُطبق في البداية فقط
- الإطار المنطقي، لأنه يغني عن أي قياس' in coalesce(quiz_md, '')) > 0
      or position('- كافٍ، لأنه يثبت حدوث التغيير
- كافٍ إن دعمته شهادات المستفيدين
* غير كافٍ لقرار بهذا الحجم، ويحتاج مقارنة بمجموعة لم تستفد فأعلى
- لا يُقبل إلا تجربة عشوائية محكمة في كل الأحوال' in coalesce(quiz_md, '')) > 0
      or position('- لا خلل، فالجمع هو طريقة قياس أثر البرنامج
* عد مزدوج يضخم الأثر، وأثر البرنامج يُقاس على مستواه بمنهجية تجميع معلنة
- الخلل أن الوظائف ليست مؤشر أثر أصلًا
- يكفي خصم نسبة ثابتة من المجموع لتصحيحه' in coalesce(quiz_md, '')) > 0
      or position('* التشخيص، وهو أول الأداة قبل التأثير والحل
- التتبع حتى الإغلاق
- التعاطف والتواصل
- التأثير' in coalesce(quiz_md, '')) > 0
      or position('- أن تستمر في الحل، لأن سرعتك تحمي المبادرة
* أن تعيد المشكلة إليه بسؤال يبني حكمه، وتتفق معه على حدود التصعيد
- أن تسحب منه الملف وتسنده لمن هو أقدر
- أن تتابع خطواته يوميًا حتى يتقن' in coalesce(quiz_md, '')) > 0
      or position('- لا خطأ، فالتفاصيل أساس النجاح في كل طبقة
* حمل نجاح الطبقة الأدنى معه، والمطلوب قراءة الأنماط عبر المشاريع وبناء قرار قادتها
- أنه لم يختر مكسبًا سريعًا يثبت به نفسه
- أنه لم يوسّع فريقه' in coalesce(quiz_md, '')) > 0;
alter table leaders.backup_20261130_length_cue_modules enable row level security;
create table if not exists leaders.backup_20261130_length_cue_lab as select id, spec from leaders.lab_items
 where position('أبلغك فريق المحتوى أن أدلة الخدمة ستتأخر' in spec::text) > 0
      or position('ثم أبلغك قائد التطوير أن التكامل سيتأخر ' in spec::text) > 0
      or position('أبلغك المورد أن واجهات الربط ستتأخر ثلاث' in spec::text) > 0
      or position('ارتفع توظيف الشباب في المنطقة كلها 8% خل' in spec::text) > 0
      or position('سيُغلق المشروع بعد ستة أشهر. من يملك منف' in spec::text) > 0
      or position('اقترح مدير الاتصال حذف ' in spec::text) > 0
      or position('مدير تقنية المعلومات بالوزارة لم يعترض ع' in spec::text) > 0
      or position('كل قرار صغير في المشروع ينتظر توقيعك، وا' in spec::text) > 0
      or position('ماذا تحمل إلى اللجنة غدًا؟' in spec::text) > 0
      or position('لاحظت أنك تؤجل كل خلاف مع مدير الإدارة ا' in spec::text) > 0
      or position('تأخر وصول خادم أساسي أسبوعين، وأعاد الفر' in spec::text) > 0
      or position('مقارنة قائمة الانتظار تُظهر فرقًا 7 نقاط' in spec::text) > 0;
alter table leaders.backup_20261130_length_cue_lab enable row level security;

-- 1) القياس المبدئي: الخيار الذي نصه الأصلي حرفيًا وحده
update leaders.questions t set options = (select jsonb_agg(case when o->>'label' = 'مكافآت أكبر مرتبطة بأهداف أعلى' then jsonb_set(o, '{label}', to_jsonb('مكافآت أكبر مرتبطة بأهداف أعلى، يعلنها لكل عضو في بداية كل ربع'::text)) when o->>'label' = 'متابعة أدق للانحرافات قبل وقوعها' then jsonb_set(o, '{label}', to_jsonb('متابعة أدق للانحرافات قبل وقوعها، مع تصحيح فوري لكل تراجع في الأداء'::text)) when o->>'label' = 'منح الفريق حرية كاملة دون توقعات محددة' then jsonb_set(o, '{label}', to_jsonb('منح الفريق حرية كاملة في طريقة العمل، دون توقعات محددة يُحاسب عليها'::text)) else o end order by ord) from jsonb_array_elements(t.options) with ordinality as e(o, ord))
 where t.text_ar = 'قائد يوضح لكل عضو ما المتوقع منه ويكافئ الإنجاز بعدل، لكن فريقه لا يتجاوز الحد الأدنى. ما الذي ينقصه وفق نموذج المدى الكامل؟' and jsonb_typeof(t.options) = 'array';

-- 2) اختبارات الكتاب: كتلة خيارات السؤال كاملة بترتيبها، فلا يمس خيارًا قصيرًا يتكرر في سؤال آخر
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- ثبات في الخطة لأن المعلم ما زال قائمًا
- أمر طبيعي يكفيه تحديث التاريخ في كل تقرير
* انزلاق متكرر يستدعي قرارًا عند المعلم، لا تاريخًا جديدًا
- خطأ في الرسم، لأن خط المعلم يجب أن يهبط', '- ثبات في الخطة، لأن المعلم ما زال قائمًا في كل تقرير
- أمر طبيعي في المشاريع، يكفيه تحديث التاريخ في كل تقرير
* انزلاق متكرر يستدعي قرارًا عند المعلم، لا تاريخًا جديدًا
- خطأ في الرسم، لأن خط المعلم المتأخر يجب أن يهبط لا أن يصعد') where position('- ثبات في الخطة لأن المعلم ما زال قائمًا
- أمر طبيعي يكفيه تحديث التاريخ في كل تقرير
* انزلاق متكرر يستدعي قرارًا عند المعلم، لا تاريخًا جديدًا
- خطأ في الرسم، لأن خط المعلم يجب أن يهبط' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- متأخر في الجدول وضمن التكلفة
* في موعده ومتجاوز للتكلفة، ويُتوقع أن ينتهي بنحو 15 مليونًا إن استمر الأداء
- متأخر ومتجاوز معًا، والتقدير عند الإكمال 12 مليونًا
- في موعده وضمن التكلفة، لأن المنجز يساوي المخطط', '- متأخر في الجدول وضمن التكلفة، لأن الفعلي ما زال دون الميزانية الكلية
* في موعده ومتجاوز للتكلفة، ويُتوقع أن ينتهي بنحو 15 مليونًا إن استمر الأداء
- متأخر ومتجاوز معًا، والتقدير عند الإكمال 12 مليونًا كما في الميزانية
- في موعده وضمن التكلفة، لأن المنجز يساوي المخطط والميزانية لم تُستنفد') where position('- متأخر في الجدول وضمن التكلفة
* في موعده ومتجاوز للتكلفة، ويُتوقع أن ينتهي بنحو 15 مليونًا إن استمر الأداء
- متأخر ومتجاوز معًا، والتقدير عند الإكمال 12 مليونًا
- في موعده وضمن التكلفة، لأن المنجز يساوي المخطط' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- تقييم الأثر المستقل بعد الإغلاق
* خط الأساس المبكر، فلا قياس أثر بلا نقطة بداية تُبنى قبل التدخل
- معايير DAC الست، لأنها تُطبق في البداية فقط
- الإطار المنطقي، لأنه يغني عن أي قياس', '- تقييم الأثر المستقل بعد الإغلاق، لأنه وحده يثبت الأثر للمانح
* خط الأساس المبكر، فلا قياس أثر بلا نقطة بداية تُبنى قبل التدخل
- معايير DAC الست، لأنها تُطبق في بداية البرنامج قبل أي تدخل
- الإطار المنطقي، لأنه يحدد المؤشرات ويغني عن قياسها قبل التدخل') where position('- تقييم الأثر المستقل بعد الإغلاق
* خط الأساس المبكر، فلا قياس أثر بلا نقطة بداية تُبنى قبل التدخل
- معايير DAC الست، لأنها تُطبق في البداية فقط
- الإطار المنطقي، لأنه يغني عن أي قياس' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- كافٍ، لأنه يثبت حدوث التغيير
- كافٍ إن دعمته شهادات المستفيدين
* غير كافٍ لقرار بهذا الحجم، ويحتاج مقارنة بمجموعة لم تستفد فأعلى
- لا يُقبل إلا تجربة عشوائية محكمة في كل الأحوال', '- كافٍ، لأنه يثبت حدوث التغيير عند المستفيدين أنفسهم
- كافٍ إن دعمته شهادات المستفيدين وتقارير الجهات المنفذة
* غير كافٍ لقرار بهذا الحجم، ويحتاج مقارنة بمجموعة لم تستفد فأعلى
- لا يُقبل لهذا القرار إلا تجربة عشوائية محكمة في كل الأحوال') where position('- كافٍ، لأنه يثبت حدوث التغيير
- كافٍ إن دعمته شهادات المستفيدين
* غير كافٍ لقرار بهذا الحجم، ويحتاج مقارنة بمجموعة لم تستفد فأعلى
- لا يُقبل إلا تجربة عشوائية محكمة في كل الأحوال' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- لا خلل، فالجمع هو طريقة قياس أثر البرنامج
* عد مزدوج يضخم الأثر، وأثر البرنامج يُقاس على مستواه بمنهجية تجميع معلنة
- الخلل أن الوظائف ليست مؤشر أثر أصلًا
- يكفي خصم نسبة ثابتة من المجموع لتصحيحه', '- لا خلل، فجمع نتائج المشاريع هو الطريقة المعتمدة لقياس أثر البرنامج
* عد مزدوج يضخم الأثر، وأثر البرنامج يُقاس على مستواه بمنهجية تجميع معلنة
- الخلل أن الوظائف مؤشر مخرجات لا أثر، فلا تصلح لإعلان أثر البرنامج
- يكفي خصم نسبة ثابتة من المجموع لتصحيح التكرار، دون إعادة القياس') where position('- لا خلل، فالجمع هو طريقة قياس أثر البرنامج
* عد مزدوج يضخم الأثر، وأثر البرنامج يُقاس على مستواه بمنهجية تجميع معلنة
- الخلل أن الوظائف ليست مؤشر أثر أصلًا
- يكفي خصم نسبة ثابتة من المجموع لتصحيحه' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '* التشخيص، وهو أول الأداة قبل التأثير والحل
- التتبع حتى الإغلاق
- التعاطف والتواصل
- التأثير', '* التشخيص، وهو أول الأداة قبل التأثير والحل
- التتبع حتى الإغلاق، وهو ما يضمن نجاح الحل
- التعاطف والتواصل، وهما أساس فهم من حوله
- التأثير، وهو ما يسبق عرض أي حل على الفريق') where position('* التشخيص، وهو أول الأداة قبل التأثير والحل
- التتبع حتى الإغلاق
- التعاطف والتواصل
- التأثير' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- أن تستمر في الحل، لأن سرعتك تحمي المبادرة
* أن تعيد المشكلة إليه بسؤال يبني حكمه، وتتفق معه على حدود التصعيد
- أن تسحب منه الملف وتسنده لمن هو أقدر
- أن تتابع خطواته يوميًا حتى يتقن', '- أن تستمر في الحل، لأن سرعتك تحمي المبادرة من التعثر
* أن تعيد المشكلة إليه بسؤال يبني حكمه، وتتفق معه على حدود التصعيد
- أن تسحب منه الملف وتسنده لمن هو أقدر على إدارته وحده
- أن تتابع خطواته يوميًا وتصحح كل قرار حتى يتقن العمل') where position('- أن تستمر في الحل، لأن سرعتك تحمي المبادرة
* أن تعيد المشكلة إليه بسؤال يبني حكمه، وتتفق معه على حدود التصعيد
- أن تسحب منه الملف وتسنده لمن هو أقدر
- أن تتابع خطواته يوميًا حتى يتقن' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);
update leaders.handbook_modules set quiz_md = replace(quiz_md, '- لا خطأ، فالتفاصيل أساس النجاح في كل طبقة
* حمل نجاح الطبقة الأدنى معه، والمطلوب قراءة الأنماط عبر المشاريع وبناء قرار قادتها
- أنه لم يختر مكسبًا سريعًا يثبت به نفسه
- أنه لم يوسّع فريقه', '- لا خطأ، فمراجعة التفاصيل بنفسه أساس النجاح في كل طبقة قيادية
* حمل نجاح الطبقة الأدنى معه، والمطلوب قراءة الأنماط عبر المشاريع وبناء قرار قادتها
- أنه لم يختر مكسبًا سريعًا يثبت به نفسه أمام قادة المشاريع والراعي
- أنه لم يوسّع فريقه بما يكفي ليتولى غيره مراجعة التفاصيل عنه') where position('- لا خطأ، فالتفاصيل أساس النجاح في كل طبقة
* حمل نجاح الطبقة الأدنى معه، والمطلوب قراءة الأنماط عبر المشاريع وبناء قرار قادتها
- أنه لم يختر مكسبًا سريعًا يثبت به نفسه
- أنه لم يوسّع فريقه' in coalesce(quiz_md, '')) > 0 and not exists (select 1 from leaders.handbook_progress hp where hp.module_id = handbook_modules.id and hp.quiz_total > 0);

-- 3) المختبر: في الأداة التي فيها نص الموقف وحدها، والخيار بمفتاحه "label" ونصه كاملًا بين علامتي تنصيص
update leaders.lab_items set spec = replace(spec::text, '"label": "يتأخر الإطلاق 15 يومًا"', '"label": "يتأخر الإطلاق 15 يومًا، لأن الأدلة شرط لبدء الخدمة فأحدّث التاريخ"')::jsonb where position('أبلغك فريق المحتوى أن أدلة الخدمة ستتأخر' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "نضغط التكامل 15 يومًا لتعويض التأخير"', '"label": "نضغط أنشطة التكامل 15 يومًا لتعويض التأخير ونحافظ على موعد الإطلاق"')::jsonb where position('أبلغك فريق المحتوى أن أدلة الخدمة ستتأخر' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أعوّضه من فائض التدريب"', '"label": "أعوّضه من فائض التدريب، فأنقل أيام التدريب الزائدة إلى التكامل وأحافظ على موعد الإطلاق كما هو"')::jsonb where position('ثم أبلغك قائد التطوير أن التكامل سيتأخر ' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أقلص التشغيل التجريبي 10 أيام دون الرجوع لأحد"', '"label": "أقلص التشغيل التجريبي 10 أيام، لأن قرار ترتيب الأنشطة داخل الجدول من صلاحياتي ولا يحتاج رجوعًا لأحد"')::jsonb where position('ثم أبلغك قائد التطوير أن التكامل سيتأخر ' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أعدّل تاريخ الإطلاق في الجدول وأخبرهم في التقرير الشهري"', '"label": "أعدّل تاريخ الإطلاق في الجدول، وأشرح للراعي سبب التأخير وأثره بالتفصيل في التقرير الشهري القادم"')::jsonb where position('ثم أبلغك قائد التطوير أن التكامل سيتأخر ' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أعقد اجتماعًا موسعًا لبناء خطة جديدة"', '"label": "أعقد اجتماعًا موسعًا مع الفريق والمورد لبناء خطة جديدة تناسب الوضع كما هو الآن"')::jsonb where position('أبلغك المورد أن واجهات الربط ستتأخر ثلاث' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أنتظر التقرير الشهري لعرضه"', '"label": "أوثّق التأخير في سجل المخاطر، وأنتظر التقرير الشهري لعرضه على الراعي مع بقية المستجدات"')::jsonb where position('أبلغك المورد أن واجهات الربط ستتأخر ثلاث' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أعدّل تاريخ التكامل في الجدول بهدوء"', '"label": "أعدّل تاريخ التكامل في الجدول، وأعيد ترتيب ما بعده بهدوء حتى لا يتأثر الفريق بالخبر"')::jsonb where position('أبلغك المورد أن واجهات الربط ستتأخر ثلاث' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "رفع البرنامج توظيف شباب المنطقة 8%"', '"label": "رفع البرنامج توظيف شباب المنطقة 8% خلال سنتين، ويؤكد ذلك أن 45% من خريجينا توظفوا مقابل 18% قبل البرنامج"')::jsonb where position('ارتفع توظيف الشباب في المنطقة كلها 8% خل' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "لا يمكن قول شيء عن الأثر دون تجربة عشوائية"', '"label": "لا يمكن قول شيء عن أثر البرنامج في توظيف الشباب دون تجربة عشوائية تقارن الخريجين بمجموعة لم تلتحق بالبرنامج"')::jsonb where position('ارتفع توظيف الشباب في المنطقة كلها 8% خل' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "مدير المشروع"', '"label": "مدير المشروع، لأنه الأعرف بالمنفعة وصاحب خطة تحقيقها منذ بداية المشروع"')::jsonb where position('سيُغلق المشروع بعد ستة أشهر. من يملك منف' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "المانح"', '"label": "المانح، لأنه موّل المشروع ويطلب تقارير المنافع حتى بعد انتهاء التمويل"')::jsonb where position('سيُغلق المشروع بعد ستة أشهر. من يملك منف' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "الشركات الشريكة"', '"label": "الشركات الشريكة، لأن المنفعة تتحقق داخلها حين توظف المستفيدين بعد التدريب"')::jsonb where position('سيُغلق المشروع بعد ستة أشهر. من يملك منف' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "نحذفها، فالتقرير للجنة وليس للعموم"', '"label": "نحذفها من التقرير، فهو موجه للجنة لا للعموم ونناقشها شفهيًا"')::jsonb where position('اقترح مدير الاتصال حذف ' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "ننقلها إلى سجل المخاطر"', '"label": "ننقلها إلى سجل المخاطر بمالك واضح، ونتابعها هناك لا في التقرير"')::jsonb where position('اقترح مدير الاتصال حذف ' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أصعّد الأمر للرئيس التنفيذي فورًا"', '"label": "أصعّد الأمر للرئيس التنفيذي فورًا، لأن المعلم القادم لا يحتمل شهرًا آخر من التعليق"')::jsonb where position('مدير تقنية المعلومات بالوزارة لم يعترض ع' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أرسل خطابًا رسميًا بمهلة أسبوعين"', '"label": "أرسل خطابًا رسميًا بمهلة أسبوعين، أوضح فيه اعتماد المعلم القادم على الربط وأثر تأخره"')::jsonb where position('مدير تقنية المعلومات بالوزارة لم يعترض ع' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أنتظر، فلعله مشغول"', '"label": "أنتظر أسبوعًا آخر، فلعله مشغول، ثم أذكّره برسالة لطيفة تذكر أهمية الربط للمعلم القادم"')::jsonb where position('مدير تقنية المعلومات بالوزارة لم يعترض ع' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أعمل ساعات أطول لأنجز التواقيع أسرع"', '"label": "أعمل ساعات أطول وأرتب التواقيع بحسب أولويتها حتى لا يتأخر الفريق"')::jsonb where position('كل قرار صغير في المشروع ينتظر توقيعك، وا' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أفوض كل القرارات دفعة واحدة"', '"label": "أفوض كل القرارات دفعة واحدة، وأثق بأن الفريق سيتعلم من أخطائه"')::jsonb where position('كل قرار صغير في المشروع ينتظر توقيعك، وا' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "أطلب مساعدًا إداريًا يرتب لي التواقيع"', '"label": "أطلب مساعدًا إداريًا يرتب لي التواقيع ويجهز ملخصًا لكل قرار قبل عرضه"')::jsonb where position('كل قرار صغير في المشروع ينتظر توقيعك، وا' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "تقرير أداء بالمؤشرين دون توصية، والقرار للجنة"', '"label": "تقرير أداء كامل بالمؤشرين وأسباب الانحراف، دون توصية، فالقرار للجنة وحدها"')::jsonb where position('ماذا تحمل إلى اللجنة غدًا؟' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "تأجيل العرض حتى يتحسن الأداء في الشهر القادم"', '"label": "طلب تأجيل العرض شهرًا، مع خطة تحسين داخلية تعيد الأداء إلى مساره قبل الاجتماع القادم"')::jsonb where position('ماذا تحمل إلى اللجنة غدًا؟' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "ترفع كل القضايا إلى الراعي دفعة واحدة"', '"label": "ترفع كل القضايا المعلقة إلى الراعي دفعة واحدة، ليحسمها بسلطته"')::jsonb where position('لاحظت أنك تؤجل كل خلاف مع مدير الإدارة ا' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "تنتظر حتى ينتهي المشروع"', '"label": "تتجنب المواجهة حتى ينتهي المشروع، وتعالج كل قضية بحل مؤقت من جهتك"')::jsonb where position('لاحظت أنك تؤجل كل خلاف مع مدير الإدارة ا' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "تسلسل الأنشطة"', '"label": "تحديد تسلسل الأنشطة"')::jsonb where position('تأخر وصول خادم أساسي أسبوعين، وأعاد الفر' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "إجراء المشتريات"', '"label": "إدارة مشتريات المشروع"')::jsonb where position('تأخر وصول خادم أساسي أسبوعين، وأعاد الفر' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "البرنامج رفع التوظيف 18 نقطة، فالتعميم مبرر"', '"label": "البرنامج رفع التوظيف 18 نقطة بين المستفيدين قبله وبعده، فالتعميم الوطني مبرر من الآن"')::jsonb where position('مقارنة قائمة الانتظار تُظهر فرقًا 7 نقاط' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "لا يمكن معرفة أي أثر، فلا توصية"', '"label": "لا يمكن معرفة أي أثر ما دام السوق تحسن في الفترة نفسها، فلا توصية بالتعميم حتى تتضح الصورة"')::jsonb where position('مقارنة قائمة الانتظار تُظهر فرقًا 7 نقاط' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);
update leaders.lab_items set spec = replace(spec::text, '"label": "البرنامج أسهم في التحسن بلا تحديد حجمه"', '"label": "البرنامج أسهم في تحسن التوظيف مع تحسن السوق، فنوصي بالتعميم دون تحديد حجم الأثر بدقة"')::jsonb where position('مقارنة قائمة الانتظار تُظهر فرقًا 7 نقاط' in spec::text) > 0 and not exists (select 1 from leaders.lab_attempts la where la.item_id = lab_items.id and la.finished_at is not null);


-- ما بقي مقفلًا بلا تصويب: يُقال في سجل التطبيق، فيُعرف ما ينتظر مسار الترقيع
do $$ declare n_lab int; n_quiz int; begin
  select count(*) into n_lab from leaders.backup_20261130_length_cue_lab b
   where exists (select 1 from leaders.lab_attempts la where la.item_id = b.id and la.finished_at is not null);
  select count(*) into n_quiz from leaders.backup_20261130_length_cue_modules b
   where exists (select 1 from leaders.handbook_progress hp where hp.module_id = b.id and hp.quiz_total > 0);
  raise notice 'قرينة الطول: أدوات مختبر مقفلة تُركت %، وأبواب كتاب مقفلة تُركت %، وتنتظر مسار الترقيع', n_lab, n_quiz;
end $$;
insert into leaders.schema_migrations (name) values ('20261130800000_leaders_length_cue_rewrite') on conflict do nothing;
