-- SportMaps Baku — database for "Suggest a place", moderation and online publishing.
--
-- How to use: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
-- It is safe to run again (everything is "if not exists" / replaced).
-- At the very end, put YOUR e-mail into the moderators table (see the last lines).
--
-- Who can do what:
--   * anyone (the site's public key): send a suggestion with 2–8 photos; read published venues
--     and published photos. Visitors can NOT read other people's suggestions or contacts.
--   * moderators (logged in, e-mail listed in public.moderators): read suggestions and their
--     photos, approve / reject them, publish and edit venues.

create extension if not exists pgcrypto;

-- ── Moderators ────────────────────────────────────────────────────────────────────────────────
create table if not exists public.moderators (
  email text primary key
);
alter table public.moderators enable row level security;
-- No policies: nobody can read or change this list through the site, only in the dashboard.

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.moderators m
    where lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ── Suggestions from visitors ─────────────────────────────────────────────────────────────────
create table if not exists public.submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  -- The suggested venue, same shape as a venue in venues.json (without photos).
  data jsonb not null,
  -- Paths in the private "submissions" bucket: pending/<id>/<n>.jpg
  photos text[] not null,
  -- Optional, seen only by moderators, never published.
  contact text,
  consent boolean not null,
  reject_reason text,
  reviewed_at timestamptz,
  venue_id text
);
alter table public.submissions enable row level security;

drop policy if exists "anyone can suggest" on public.submissions;
create policy "anyone can suggest" on public.submissions for insert to anon, authenticated
with check (
  status = 'pending'
  and consent = true
  and cardinality(photos) between 2 and 8
  and length(data::text) < 20000
  and coalesce(length(contact), 0) < 200
  and length(trim(coalesce(data ->> 'name', ''))) between 2 and 120
  and reject_reason is null and reviewed_at is null and venue_id is null
);

drop policy if exists "moderators read suggestions" on public.submissions;
create policy "moderators read suggestions" on public.submissions for select to authenticated
using (public.is_moderator());

drop policy if exists "moderators review suggestions" on public.submissions;
create policy "moderators review suggestions" on public.submissions for update to authenticated
using (public.is_moderator()) with check (public.is_moderator());

drop policy if exists "moderators delete suggestions" on public.submissions;
create policy "moderators delete suggestions" on public.submissions for delete to authenticated
using (public.is_moderator());

-- Flood guard: at most 10 suggestions a minute and 300 waiting for review.
create or replace function public.limit_suggestions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.submissions where status = 'pending') >= 300 then
    raise exception 'too many suggestions are waiting for review, please try later';
  end if;
  if (select count(*) from public.submissions where created_at > now() - interval '1 minute') >= 10 then
    raise exception 'too many suggestions right now, please try again in a minute';
  end if;
  return new;
end $$;

drop trigger if exists submissions_limit on public.submissions;
create trigger submissions_limit before insert on public.submissions
for each row execute function public.limit_suggestions();

-- ── Published venues (approved suggestions + places published from the owner's phone) ────────
create table if not exists public.venues (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.venues enable row level security;

drop policy if exists "everyone reads venues" on public.venues;
create policy "everyone reads venues" on public.venues for select to anon, authenticated using (true);

drop policy if exists "moderators write venues" on public.venues;
create policy "moderators write venues" on public.venues for all to authenticated
using (public.is_moderator()) with check (public.is_moderator());

-- ── Photo storage ─────────────────────────────────────────────────────────────────────────────
-- "submissions": private, photos waiting for review. "photos": public, published photos.
-- JPEG only (the app re-encodes every photo, which also removes location and camera data).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('submissions', 'submissions', false, 3145728, array['image/jpeg']),
  ('photos', 'photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anyone uploads suggestion photos" on storage.objects;
create policy "anyone uploads suggestion photos" on storage.objects for insert to anon, authenticated
with check (bucket_id = 'submissions' and (storage.foldername(name))[1] = 'pending');

drop policy if exists "moderators read suggestion photos" on storage.objects;
create policy "moderators read suggestion photos" on storage.objects for select to authenticated
using (bucket_id = 'submissions' and public.is_moderator());

drop policy if exists "moderators delete suggestion photos" on storage.objects;
create policy "moderators delete suggestion photos" on storage.objects for delete to authenticated
using (bucket_id = 'submissions' and public.is_moderator());

-- Upserting a published photo (approve twice, edit) needs read access to its row as well.
drop policy if exists "moderators read photos" on storage.objects;
create policy "moderators read photos" on storage.objects for select to authenticated
using (bucket_id = 'photos' and public.is_moderator());

drop policy if exists "moderators add photos" on storage.objects;
create policy "moderators add photos" on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and public.is_moderator());

drop policy if exists "moderators change photos" on storage.objects;
create policy "moderators change photos" on storage.objects for update to authenticated
using (bucket_id = 'photos' and public.is_moderator());

drop policy if exists "moderators remove photos" on storage.objects;
create policy "moderators remove photos" on storage.objects for delete to authenticated
using (bucket_id = 'photos' and public.is_moderator());

-- ── API access ────────────────────────────────────────────────────────────────────────────────
-- Explicit grants, so this works whether or not "Grant API access to new tables automatically"
-- was ticked when the project was created. Row level security above still decides which rows.
grant usage on schema public to anon, authenticated;
revoke all on public.moderators from anon, authenticated;
revoke all on public.submissions from anon, authenticated;
grant insert on public.submissions to anon, authenticated;
grant select, update, delete on public.submissions to authenticated;
revoke all on public.venues from anon, authenticated;
grant select on public.venues to anon, authenticated;
grant insert, update, delete on public.venues to authenticated;
revoke all on function public.is_moderator() from public;
grant execute on function public.is_moderator() to anon, authenticated;

-- ── Anti-spam, per sender (added 2026-12-21; safe to run again) ────────────────────────────────
-- Limits count per sender, so one person can't block the form for everyone. The sender is a
-- salted SHA-256 of the visitor's IP address (from Cloudflare's cf-connecting-ip header, which
-- the visitor can't forge); the IP itself is never stored, and the hash is wiped once the
-- suggestion is reviewed.
alter table public.submissions add column if not exists sender text;
create index if not exists submissions_sender_idx on public.submissions (sender, created_at);

do $
begin
  if not exists (select 1 from vault.secrets where name = 'sender_salt') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'sender_salt');
  end if;
end $;

create or replace function public.limit_suggestions() returns trigger
language plpgsql security definer set search_path = public as $
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(nullif(headers ->> 'cf-connecting-ip', ''), nullif(split_part(coalesce(headers ->> 'sb-forwarded-for', ''), ',', 1), ''), '');
  salt text;
begin
  new.sender := null;
  if ip <> '' then
    select decrypted_secret into salt from vault.decrypted_secrets where name = 'sender_salt';
    new.sender := encode(extensions.digest(ip || coalesce(salt, ''), 'sha256'), 'hex');
    if (select count(*) from public.submissions where sender = new.sender and created_at > now() - interval '10 minutes') >= 3 then
      raise exception 'too many suggestions from you right now, please try again in a few minutes';
    end if;
    if (select count(*) from public.submissions where sender = new.sender and status = 'pending') >= 15 then
      raise exception 'many of your suggestions are still waiting for review, please wait until they are checked';
    end if;
  end if;
  -- Safety nets for everyone together (generous, so one sender can't reach them alone).
  if (select count(*) from public.submissions where status = 'pending') >= 300 then
    raise exception 'too many suggestions are waiting for review, please try later';
  end if;
  if (select count(*) from public.submissions where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many suggestions right now, please try again in a minute';
  end if;
  return new;
end $;

create or replace function public.forget_sender() returns trigger
language plpgsql as $
begin
  if new.status <> 'pending' then
    new.sender := null;
  end if;
  return new;
end $;

drop trigger if exists submissions_forget_sender on public.submissions;
create trigger submissions_forget_sender before update on public.submissions
for each row execute function public.forget_sender();

-- Photo uploads: only pending/<uuid>/<1..8>.jpg, at most 8 files per suggestion and 3000 files
-- waiting in total, so nobody can fill the storage.
create or replace function public.pending_upload_ok(object_name text) returns boolean
language sql stable security definer set search_path = public as $
  select object_name ~ '^pending/[0-9a-f-]{36}/[1-8]\.jpg (replace it, then run) ───────────────────────────────────────
-- Use the same e-mail as the user you create in Authentication → Users.
insert into public.moderators (email) values ('REPLACE-WITH-YOUR-EMAIL@example.com')
on conflict do nothing;

    and (select count(*) from storage.objects o
         where o.bucket_id = 'submissions'
           and o.name like 'pending/' || split_part(object_name, '/', 2) || '/%') < 8
    and (select count(*) from storage.objects o where o.bucket_id = 'submissions') < 3000;
$;
revoke all on function public.pending_upload_ok(text) from public;
grant execute on function public.pending_upload_ok(text) to anon, authenticated;

drop policy if exists "anyone uploads suggestion photos" on storage.objects;
create policy "anyone uploads suggestion photos" on storage.objects for insert to anon, authenticated
with check (bucket_id = 'submissions' and public.pending_upload_ok(name));

-- ── YOUR e-mail as the moderator (replace it, then run) ───────────────────────────────────────
-- Use the same e-mail as the user you create in Authentication → Users.
insert into public.moderators (email) values ('REPLACE-WITH-YOUR-EMAIL@example.com')
on conflict do nothing;
