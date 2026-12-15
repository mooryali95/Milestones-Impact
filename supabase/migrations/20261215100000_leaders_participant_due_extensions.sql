-- deploy-gate: tolerant غياب الجدول يُقرأ «لا تمديد» فالحساب كما كان، وكتابة تمديد المرحلة ترد برسالة بلا أثر (due-extensions.js)
-- ════════════════════════════════════════════════════════════════
-- تمديد موعد مرحلة لمشارك واحد، وتمديد موعد طلب التعديل (ملف الرحلة الموحد، المرحلة 6، بموافقة المالك 2026-12-15)
-- ════════════════════════════════════════════════════════════════
-- لا موعد مخزّنًا لكل مشارك في مرحلة: نافذتها من خطة الدفعة (stageWindows). التمديد صف واحد لكل مشارك وبرنامج ومرحلة
-- (ومتطلب اختياريًا، requirement_code، فارغ للمرحلة، ولا يقرؤه الحساب بعد) بموعد لاحق وسبب مكتوب، يقرؤه حساب التأخر في خريطة الرحلة
-- (effectiveDue). وطلب التعديل: كان قيده يمنع تغيير due_date بعد الإنشاء، فصار يسمح بتأخيره وحده ما دام الطلب مفتوحًا.
-- لا نقل ولا حذف لأي بيانات قائمة، ولا تعبئة لما مضى.
-- التراجع: drop table leaders.participant_due_extensions; وإعادة تعريف الدالة كما في 20261204100200 (بلا شرط due_date الجديد)

create table if not exists leaders.participant_due_extensions (
  participant_id   uuid not null references leaders.participants(id) on delete cascade,
  program_id       uuid not null references leaders.programs(id) on delete cascade,
  stage_key        text not null,
  -- فارغ: المرحلة نفسها. مفتاح أساسي بأعمدة لا بتعبير (coalesce) ليحسم دمج الحسابين (merge_participants) التعارض فيه كغيره
  requirement_code text not null default '',
  due_until        date not null,
  note             text not null check (char_length(btrim(note)) between 10 and 1000),
  by_email         text,
  created_at       timestamptz not null default now(),
  primary key (participant_id, program_id, stage_key, requirement_code)
);

alter table leaders.participant_due_extensions enable row level security;
revoke all on leaders.participant_due_extensions from public, anon, authenticated;
grant all on leaders.participant_due_extensions to service_role;

comment on table leaders.participant_due_extensions is 'تمديد موعد مرحلة (أو متطلب) لمشارك واحد بسبب مكتوب: يقرؤه حساب التأخر بدل نهاية نافذة الدفعة إن كان أبعد';

-- كل قاعدة في القيد الأصلي كما هي، إلا due_date: يُؤخَّر وحده ما دام الطلب مفتوحًا (لا يُقدَّم ولا يُفرَّغ ولا يُمدّ بعد الإغلاق)
create or replace function leaders.capstone_change_requests_guard() returns trigger
  language plpgsql set search_path = leaders, pg_temp as $$
begin
  if new.scope is distinct from old.scope
     or new.chapters is distinct from old.chapters or new.reason is distinct from old.reason
     or new.notes is distinct from old.notes
     or (new.due_date is distinct from old.due_date
         and not (old.status = 'open' and new.status = 'open' and new.due_date > old.due_date))
     or new.source is distinct from old.source or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or (new.version_id is distinct from old.version_id and new.version_id is not null) then
    raise exception 'capstone_change_requests: الطلب لا يُعدَّل بعد إنشائه' using errcode = '55000';
  end if;
  if old.status <> 'open' and (new.status is distinct from old.status or new.closed_at is distinct from old.closed_at
     or new.closed_by is distinct from old.closed_by
     or (new.close_version_id is distinct from old.close_version_id and new.close_version_id is not null)) then
    raise exception 'capstone_change_requests: الطلب المغلق لا يُعاد فتحه' using errcode = '55000';
  end if;
  return new;
end $$;

insert into leaders.schema_migrations (name) values ('20261215100000_leaders_participant_due_extensions') on conflict do nothing;
