-- SportMaps Baku — "Report a problem" on a place (added 2026-12-21). Safe to run again.
-- Run after schema.sql (it uses vault's sender_salt and the same moderators list) and, for the
-- Telegram alert, after notify-telegram.sql has stored the bot secrets.
--
-- A visitor tells that a place closed, has another phone, other hours or schedule, sits elsewhere
-- on the map, or sends new photos. Nothing changes on the site by itself: the moderator reads the
-- report, fixes the place (or adds the photos) and marks it done.

create table if not exists public.reports (
  id uuid primary key,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'done', 'dismissed')),
  venue_id text not null,
  venue_name text,
  kind text not null check (kind in ('closed', 'phone', 'hours', 'schedule', 'location', 'photos', 'other')),
  message text,
  -- Paths in the private "submissions" bucket: pending/<report id>/<n>.jpg
  photos text[] not null default '{}',
  -- Optional, seen only by moderators.
  contact text,
  -- Salted hash of the sender's IP (see limit_reports), wiped once the report is reviewed.
  sender text,
  reviewed_at timestamptz
);
create index if not exists reports_sender_idx on public.reports (sender, created_at);
alter table public.reports enable row level security;

drop policy if exists "anyone can report" on public.reports;
create policy "anyone can report" on public.reports for insert to anon, authenticated
with check (
  status = 'pending'
  and reviewed_at is null
  and length(venue_id) between 1 and 80
  and coalesce(length(venue_name), 0) <= 160
  and coalesce(length(message), 0) <= 1000
  and coalesce(length(contact), 0) < 200
  and cardinality(photos) <= 4
  and (select coalesce(bool_and(p like 'pending/' || id::text || '/%'), true) from unnest(photos) p)
  -- Something to act on: "closed", photos, or a few words.
  and (kind = 'closed' or cardinality(photos) > 0 or length(trim(coalesce(message, ''))) >= 3)
);

drop policy if exists "moderators read reports" on public.reports;
create policy "moderators read reports" on public.reports for select to authenticated
using (public.is_moderator());

drop policy if exists "moderators review reports" on public.reports;
create policy "moderators review reports" on public.reports for update to authenticated
using (public.is_moderator()) with check (public.is_moderator());

drop policy if exists "moderators delete reports" on public.reports;
create policy "moderators delete reports" on public.reports for delete to authenticated
using (public.is_moderator());

revoke all on public.reports from anon, authenticated;
grant insert on public.reports to anon, authenticated;
grant select, update, delete on public.reports to authenticated;

-- Limits: per sender 5 reports per 10 minutes and 20 waiting; for everyone 60 a minute and 500
-- waiting. The sender is a salted SHA-256 of the IP from Cloudflare's header; the IP itself is
-- never stored.
create or replace function public.limit_reports() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := coalesce(nullif(headers ->> 'cf-connecting-ip', ''), nullif(split_part(coalesce(headers ->> 'sb-forwarded-for', ''), ',', 1), ''), '');
  salt text;
begin
  new.sender := null;
  if ip <> '' then
    select decrypted_secret into salt from vault.decrypted_secrets where name = 'sender_salt';
    new.sender := encode(extensions.digest(ip || coalesce(salt, ''), 'sha256'), 'hex');
    if (select count(*) from public.reports where sender = new.sender and created_at > now() - interval '10 minutes') >= 5 then
      raise exception 'too many reports from you right now, please try again in a few minutes';
    end if;
    if (select count(*) from public.reports where sender = new.sender and status = 'pending') >= 20 then
      raise exception 'many of your reports are still waiting for review, please wait until they are checked';
    end if;
  end if;
  if (select count(*) from public.reports where status = 'pending') >= 500 then
    raise exception 'too many reports are waiting for review, please try later';
  end if;
  if (select count(*) from public.reports where created_at > now() - interval '1 minute') >= 60 then
    raise exception 'too many reports right now, please try again in a minute';
  end if;
  return new;
end $$;

drop trigger if exists reports_limit on public.reports;
create trigger reports_limit before insert on public.reports
for each row execute function public.limit_reports();

-- forget_sender() comes from schema.sql: wipes the hash once the status is no longer pending.
drop trigger if exists reports_forget_sender on public.reports;
create trigger reports_forget_sender before update on public.reports
for each row execute function public.forget_sender();

-- Telegram message to the owner (uses the bot secrets from notify-telegram.sql; silent without).
create extension if not exists pg_net;

create or replace function public.notify_new_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  bot text;
  chat text;
  kinds jsonb := '{"closed":"закрылось","phone":"телефон","hours":"часы работы","schedule":"расписание","location":"место на карте","photos":"фото","other":"другое"}';
begin
  select decrypted_secret into bot from vault.decrypted_secrets where name = 'telegram_bot_token';
  select decrypted_secret into chat from vault.decrypted_secrets where name = 'telegram_chat_id';
  if bot is null or chat is null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || bot || '/sendMessage',
    body := jsonb_build_object(
      'chat_id', chat,
      'text', '⚠️ SportMaps: ошибка в месте' || chr(10)
        || left(coalesce(nullif(trim(new.venue_name), ''), new.venue_id), 120) || chr(10)
        || coalesce(kinds ->> new.kind, new.kind)
        || case when coalesce(trim(new.message), '') <> '' then ': ' || left(trim(new.message), 300) else '' end
        || case when cardinality(new.photos) > 0 then chr(10) || cardinality(new.photos) || ' фото' else '' end
        || chr(10) || 'https://jamil2009.github.io/sportmaps-baku/#/moderate',
      'disable_web_page_preview', true
    ),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
exception when others then
  return new;
end $$;

revoke all on function public.notify_new_report() from public, anon, authenticated;

drop trigger if exists reports_notify on public.reports;
create trigger reports_notify after insert on public.reports
for each row execute function public.notify_new_report();
