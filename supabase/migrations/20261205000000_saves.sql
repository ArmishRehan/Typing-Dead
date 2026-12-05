-- One save per player. Each player can read and change only their own row.
-- Run this in the Supabase SQL editor, or with `supabase db push`. See supabase/README.md.

create table public.saves (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null,
  -- Goes up by one on every change. The game only writes over the version it read,
  -- so two devices saving at once cannot overwrite each other.
  rev integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint saves_data_is_object check (jsonb_typeof(data) = 'object'),
  constraint saves_data_size check (pg_column_size(data) <= 65536)
);

alter table public.saves enable row level security;

-- Supabase gives every new table to the public "anon" role. A save needs a signed-in player.
revoke all on public.saves from anon;
revoke all on public.saves from authenticated;
grant select, insert, update (data) on public.saves to authenticated;

create policy "Players read their own save" on public.saves
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players create their own save" on public.saves
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Players change their own save" on public.saves
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- No delete policy: a save is deleted with its account.

-- The server sets the version and time, whatever the game sends.
create function public.saves_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.rev := case when tg_op = 'UPDATE' then old.rev + 1 else 1 end;
  return new;
end $$;

create trigger saves_stamp before insert or update on public.saves
  for each row execute function public.saves_stamp();

-- "Delete account" in the game. Removes the login, and the save with it.
create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
