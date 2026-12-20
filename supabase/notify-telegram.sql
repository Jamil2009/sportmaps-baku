-- SportMaps Baku — a Telegram message to the owner for every new suggestion.
--
-- Part 1 (this file) is safe to run again. It does nothing until the two secrets below exist.
-- The bot token lives only in Supabase Vault (encrypted); it is never in the repo or on the site.
--
-- Part 2, run once by the owner in the SQL editor with the real values:
--   select vault.create_secret('<bot token from @BotFather>', 'telegram_bot_token');
--   select vault.create_secret('<your numeric chat id>', 'telegram_chat_id');
-- To change one later: select vault.update_secret(id, '<new value>') with the id from
--   select id, name from vault.secrets;

create extension if not exists pg_net;

create or replace function public.notify_new_submission() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  bot text;
  chat text;
  place text;
  sports text := '';
begin
  -- Worked out here, not in "declare", so odd data is caught by the handler below.
  place := left(coalesce(nullif(trim(new.data ->> 'name'), ''), '?'), 120);
  if jsonb_typeof(new.data -> 'sports') = 'array' then
    select coalesce(string_agg(s, ', '), '') into sports from jsonb_array_elements_text(new.data -> 'sports') s;
  end if;
  select decrypted_secret into bot from vault.decrypted_secrets where name = 'telegram_bot_token';
  select decrypted_secret into chat from vault.decrypted_secrets where name = 'telegram_chat_id';
  if bot is null or chat is null then
    return new;
  end if;
  -- Plain text (no parse_mode), so whatever a visitor typed cannot format or inject anything.
  perform net.http_post(
    url := 'https://api.telegram.org/bot' || bot || '/sendMessage',
    body := jsonb_build_object(
      'chat_id', chat,
      'text', '🆕 SportMaps: новая заявка' || chr(10) || place
        || case when sports <> '' then ' · ' || sports else '' end
        || chr(10) || cardinality(new.photos) || ' фото'
        || chr(10) || 'https://jamil2009.github.io/sportmaps-baku/#/moderate',
      'disable_web_page_preview', true
    ),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
exception when others then
  -- A notification problem must never stop a visitor's suggestion.
  return new;
end $$;

revoke all on function public.notify_new_submission() from public, anon, authenticated;

drop trigger if exists submissions_notify on public.submissions;
create trigger submissions_notify after insert on public.submissions
for each row execute function public.notify_new_submission();
