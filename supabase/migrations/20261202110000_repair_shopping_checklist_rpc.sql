-- Repair/re-publish the checklist RPC and ensure the current package fields
-- exist. Safe to apply after the original checklist migration; existing rows
-- keep their values and package columns remain nullable for legacy items.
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

alter table public.shopping_checklist_items
  add column if not exists package_count integer,
  add column if not exists units_per_package integer,
  add column if not exists unit_label text;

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

alter table public.shopping_checklist_items
  drop constraint if exists shopping_checklist_package_contents_check;
alter table public.shopping_checklist_items
  add constraint shopping_checklist_package_contents_check check (
    (package_count is null and units_per_package is null and unit_label is null)
    or (
      package_count is not null and units_per_package is not null
      and package_count > 0 and units_per_package > 0
      and nullif(btrim(unit_label), '') is not null
    )
  );

-- Default SECURITY INVOKER is intentional: auth.uid() and RLS apply to the
-- authenticated caller. The replacement is atomic and scoped to that caller.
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
       or (
         (
           item.value ? 'package_count'
           or item.value ? 'units_per_package'
           or item.value ? 'unit_label'
         ) and (
         coalesce((item.value->>'package_count')::integer, 0) < 1
         or coalesce((item.value->>'units_per_package')::integer, 0) < 1
         or nullif(btrim(item.value->>'unit_label'), '') is null
         or (item.value->>'purchase_quantity')::numeric <> (item.value->>'package_count')::integer
         )
       )
  ) then
    raise exception 'Invalid shopping item or package contents' using errcode = '22023';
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
    (user_id, item_key, name, purchase_quantity, purchase_unit,
     package_count, units_per_package, unit_label, period_days)
  select auth.uid(),
    btrim(item.value->>'item_key'),
    btrim(item.value->>'name'),
    (item.value->>'purchase_quantity')::numeric,
    btrim(item.value->>'purchase_unit'),
    nullif(item.value->>'package_count', '')::integer,
    nullif(item.value->>'units_per_package', '')::integer,
    nullif(btrim(item.value->>'unit_label'), ''),
    p_period_days
  from jsonb_array_elements(p_items) as item(value)
  on conflict (user_id, item_key) do update set
    name = excluded.name,
    purchase_quantity = excluded.purchase_quantity,
    purchase_unit = excluded.purchase_unit,
    package_count = excluded.package_count,
    units_per_package = excluded.units_per_package,
    unit_label = excluded.unit_label,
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

notify pgrst, 'reload schema';
