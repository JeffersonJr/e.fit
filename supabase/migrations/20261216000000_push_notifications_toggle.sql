-- Keep scheduled reminder preferences separate from remote device push tokens.
alter table public.push_preferences
  add column if not exists push_notifications_enabled boolean not null default false;
