-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free','plus','founder')),
  stripe_customer text,
  updated_at timestamptz default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);

create or replace function public.ilm_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists ilm_on_signup on auth.users;
create trigger ilm_on_signup after insert on auth.users for each row execute function public.ilm_new_user();
