-- A lista filtra workouts.is_archived. Algumas instalações não tinham esta
-- coluna porque o esquema inicial dos treinos não está versionado neste repo.
alter table public.workouts
  add column if not exists is_archived boolean not null default false;

create index if not exists workouts_user_archived_created_idx
  on public.workouts (user_id, is_archived, created_at desc);
