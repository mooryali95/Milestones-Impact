-- ════════════════════════════════════════════════════════════════
-- تسوية الدفع في معاملة واحدة: الحالة «مدفوعة» والحق معًا أو لا شيء (مراجعة جاهزية الإطلاق 2026-12-04)
-- ════════════════════════════════════════════════════════════════
-- deploy-gate: tolerant قبله تسوّي payments.ts settleAtomic بمسار مشروط في الشفرة (PGRST202)، فلا يتوقف الدفع
-- المسار المشروط: تحديث بشرط الحالة مع فحص خطئه، ثم الحق، وإرجاع الحالة إن تعذّر. وبعده تسوّي هذه الدالة في معاملة واحدة.
-- كان التحديث إلى paid غير مشروط ولا يُفحص خطؤه، فإن تعذّر إدراج الحق بعده وجد Creem عند إعادة المحاولة دفعة مسوّاة
-- فأغلق الحدث، وبقي المشارك محجوبًا رغم دفعه. الآن: إن تعذّر الحق رجعت الحالة كما كانت، فتنجح إعادة المحاولة.
-- leaders.settle_payment(id, patch): تحدّث الدفعة إلى paid بشرط أن تكون pending أو expired أو failed، ثم تمنح الحق،
-- وترجع true. دفعة سُوّيت أو استُردّت قبلها ترجع false بلا أثر. لا جدول ولا عمود جديد، ولا يتغير صف قائم.
-- الرجوع: حذف الدالة يعيد المسار المشروط في الشفرة بلا أثر على البيانات.

create or replace function leaders.settle_payment(p_id uuid, p_patch jsonb)
returns boolean language plpgsql as $$
declare
  pay leaders.payments%rowtype;
  p jsonb := coalesce(p_patch, '{}'::jsonb);
begin
  update leaders.payments set
    status = 'paid',
    paid_at = now(),
    order_id = coalesce(nullif(p->>'order_id', ''), order_id),
    customer_id = coalesce(nullif(p->>'customer_id', ''), customer_id),
    amount_cents = coalesce(round((p->>'amount_cents')::numeric)::integer, amount_cents),
    currency = coalesce(nullif(p->>'currency', ''), currency),
    note = case when p ? 'note' then p->>'note' else note end
   where id = p_id and status in ('pending', 'expired', 'failed')
  returning * into pay;
  if not found then
    return false;
  end if;
  if pay.participant_id is not null then
    -- حق قائم من قبل (منحة أو جهة) يكفي، كما كان الإدراج يتجاهل 23505
    insert into leaders.entitlements (participant_id, item, source, payment_id, granted_by)
    values (pay.participant_id, pay.item, 'paid', pay.id, 'creem')
    on conflict do nothing;
  end if;
  return true;
end;
$$;

alter function leaders.settle_payment(uuid, jsonb) set search_path = leaders, public;
revoke all on function leaders.settle_payment(uuid, jsonb) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function leaders.settle_payment(uuid, jsonb) to service_role;
  end if;
end $$;

insert into leaders.schema_migrations (name) values ('20261204150000_leaders_settle_payment') on conflict do nothing;
