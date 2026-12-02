create table if not exists public.shopping_checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null,
  name text not null,
  purchase_quantity numeric(12, 3) not null check (purchase_quantity >= 0),
  purchase_unit text not null,
  period_days smallint not null check (period_days in (7, 30)),
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, item_key)
);

create index if not exists shopping_checklist_items_user_idx
  on public.shopping_checklist_items(user_id, name);

alter table public.shopping_checklist_items enable row level security;
revoke all on public.shopping_checklist_items from anon, authenticated;
grant select, insert, update, delete on public.shopping_checklist_items to authenticated;

drop policy if exists shopping_checklist_select_own on public.shopping_checklist_items;
create policy shopping_checklist_select_own on public.shopping_checklist_items
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists shopping_checklist_insert_own on public.shopping_checklist_items;
create policy shopping_checklist_insert_own on public.shopping_checklist_items
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists shopping_checklist_update_own on public.shopping_checklist_items;
create policy shopping_checklist_update_own on public.shopping_checklist_items
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists shopping_checklist_delete_own on public.shopping_checklist_items;
create policy shopping_checklist_delete_own on public.shopping_checklist_items
  for delete to authenticated using (auth.uid() = user_id);

-- Snapshot the currently generated shopping list atomically, retaining the
-- checked state for items that remain in the plan. This is a SECURITY INVOKER
-- function: the caller's auth.uid() and the table's RLS policies stay active.
create or replace function public.replace_shopping_checklist(
  p_period_days integer,
  p_items jsonb
)
returns void
language plpgsql
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_period_days not in (7, 30) then
    raise exception 'Invalid shopping period' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Shopping items must be an array' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_items) as item(value)
    where nullif(btrim(item.value->>'item_key'), '') is null
       or nullif(btrim(item.value->>'name'), '') is null
       or nullif(btrim(item.value->>'purchase_unit'), '') is null
       or coalesce((item.value->>'purchase_quantity')::numeric, -1) < 0
  ) then
    raise exception 'Invalid shopping item' using errcode = '22023';
  end if;
  if exists (
    select item.value->>'item_key'
    from jsonb_array_elements(p_items) as item(value)
    group by item.value->>'item_key'
    having count(*) > 1
  ) then
    raise exception 'Duplicate shopping item key' using errcode = '22023';
  end if;

  insert into public.shopping_checklist_items as current_item
    (user_id, item_key, name, purchase_quantity, purchase_unit, period_days)
  select auth.uid(),
    btrim(item.value->>'item_key'),
    btrim(item.value->>'name'),
    (item.value->>'purchase_quantity')::numeric,
    btrim(item.value->>'purchase_unit'),
    p_period_days
  from jsonb_array_elements(p_items) as item(value)
  on conflict (user_id, item_key) do update set
    name = excluded.name,
    purchase_quantity = excluded.purchase_quantity,
    purchase_unit = excluded.purchase_unit,
    period_days = excluded.period_days,
    updated_at = now();

  delete from public.shopping_checklist_items as current_item
  where current_item.user_id = auth.uid()
    and not exists (
      select 1 from jsonb_array_elements(p_items) as item(value)
      where item.value->>'item_key' = current_item.item_key
    );
end;
$$;
revoke all on function public.replace_shopping_checklist(integer, jsonb) from public, anon;
grant execute on function public.replace_shopping_checklist(integer, jsonb) to authenticated;
