-- Keep the served (cooked) diet amount and the estimate used for raw purchase
-- weight on each user's checklist. Existing rows remain valid with NULL data.
alter table public.shopping_checklist_items
  add column if not exists diet_quantity numeric(12, 3),
  add column if not exists raw_conversion_factor numeric(8, 5),
  add column if not exists diet_unit text,
  add column if not exists conversion_note text;

alter table public.shopping_checklist_items
  drop constraint if exists shopping_checklist_cooking_conversion_check;
alter table public.shopping_checklist_items
  add constraint shopping_checklist_cooking_conversion_check check (
    (diet_quantity is null and raw_conversion_factor is null and diet_unit is null and conversion_note is null)
    or (
      diet_quantity is not null and diet_quantity >= 0
      and raw_conversion_factor is not null and raw_conversion_factor > 0
      and nullif(btrim(diet_unit), '') is not null
      and nullif(btrim(conversion_note), '') is not null
    )
  );

-- SECURITY INVOKER: caller authentication and owner-only RLS stay in force.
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
         (item.value ? 'package_count' or item.value ? 'units_per_package' or item.value ? 'unit_label')
         and (
           coalesce((item.value->>'package_count')::integer, 0) < 1
           or coalesce((item.value->>'units_per_package')::integer, 0) < 1
           or nullif(btrim(item.value->>'unit_label'), '') is null
           or (item.value->>'purchase_quantity')::numeric <> (item.value->>'package_count')::integer
         )
       )
       or (
         (item.value ? 'diet_quantity' or item.value ? 'raw_conversion_factor' or item.value ? 'diet_unit' or item.value ? 'conversion_note')
         and (
           coalesce((item.value->>'diet_quantity')::numeric, -1) < 0
           or coalesce((item.value->>'raw_conversion_factor')::numeric, 0) <= 0
           or nullif(btrim(item.value->>'diet_unit'), '') is null
           or nullif(btrim(item.value->>'conversion_note'), '') is null
         )
       )
  ) then
    raise exception 'Invalid shopping item, package contents, or cooking conversion' using errcode = '22023';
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
     package_count, units_per_package, unit_label,
     diet_quantity, raw_conversion_factor, diet_unit, conversion_note, period_days)
  select auth.uid(),
    btrim(item.value->>'item_key'),
    btrim(item.value->>'name'),
    (item.value->>'purchase_quantity')::numeric,
    btrim(item.value->>'purchase_unit'),
    nullif(item.value->>'package_count', '')::integer,
    nullif(item.value->>'units_per_package', '')::integer,
    nullif(btrim(item.value->>'unit_label'), ''),
    nullif(item.value->>'diet_quantity', '')::numeric,
    nullif(item.value->>'raw_conversion_factor', '')::numeric,
    nullif(btrim(item.value->>'diet_unit'), ''),
    nullif(btrim(item.value->>'conversion_note'), ''),
    p_period_days
  from jsonb_array_elements(p_items) as item(value)
  on conflict (user_id, item_key) do update set
    name = excluded.name,
    purchase_quantity = excluded.purchase_quantity,
    purchase_unit = excluded.purchase_unit,
    package_count = excluded.package_count,
    units_per_package = excluded.units_per_package,
    unit_label = excluded.unit_label,
    diet_quantity = excluded.diet_quantity,
    raw_conversion_factor = excluded.raw_conversion_factor,
    diet_unit = excluded.diet_unit,
    conversion_note = excluded.conversion_note,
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
