-- deploy-gate: tolerant قبله لا تُقرأ حالة التسليم ولا يُوقف بريد عنوان مرتد، وسقف الشخص اليومي يعمل، وكل ما عداه كما كان
-- المرحلة ج من تصور التنبيهات: حالة تسليم كل رسالة كما يعلنها المزوّد، في سجل البريد القائم نفسه. لا جدول جديد ولا عنوان:
-- العنوان المرتد يُعرف ببصمته من آخر حالة له، ويزول مع سجل البريد (system.ts purge). ولا يُحفظ فتح رسالة ولا ضغط رابط.

alter table leaders.mail_events add column if not exists delivery text;
alter table leaders.mail_events add column if not exists delivery_at timestamptz;
alter table leaders.mail_events add column if not exists delivery_cleared_at timestamptz;
do $$ begin
  alter table leaders.mail_events add constraint mail_events_delivery_len check (char_length(delivery) <= 30);
exception when duplicate_object then null; end $$;
comment on column leaders.mail_events.delivery is 'آخر حالة تسليم عند المزوّد (mail-delivery.js). فارغ: لم تُقرأ بعد';
comment on column leaders.mail_events.delivery_at is 'متى قُرئت الحالة';
comment on column leaders.mail_events.delivery_cleared_at is 'أعادت الإدارة المحاولة بعد هذا الارتداد، فلا يوقف البريد بعده';

-- نتيجتان جديدتان لمستلم التنبيه: عنوانه مرتد، أو بلغ سقف يومه. كلاهما وصله في المنصة وحدها
alter table leaders.admin_broadcast_recipients drop constraint if exists admin_broadcast_recipients_result_check;
alter table leaders.admin_broadcast_recipients add constraint admin_broadcast_recipients_result_check
  check (result in ('sent', 'queued', 'platform', 'muted', 'failed', 'bounced', 'capped'));

insert into leaders.schema_migrations (name) values ('20261224130000_leaders_mail_delivery') on conflict do nothing;
