-- Durar · reports on a card (the owner, 23 Dec 2026: "a little report button for the card or a flag so they
-- report something is not correct so we can fix it. also if this is automated is much better!")
--   * card_reports:          what someone reported about a card: which card, what kind of problem, an
--                            optional note. No account, name or address. The IP only as a keyed hash, for
--                            the hourly limit, and only for that hour (always gone within a day).
--   * card_report:           POST /api/report (service role): records one, or says 'rate_limited'.
--   * card_reports_unsent,
--     card_reports_mark_sent: the owner's daily email of new reports (the 07:00 daily job).
--   * card_reports_after:    the owner's Google Sheet of reports (GET /api/report, docs/reports-sheet.gs).
--   * Retention: reports are kept a year. card_reports_unsent, called every morning, also lets go of the
--     address hashes older than an hour and of the reports older than a year.

create table public.card_reports (
  id         bigint      generated always as identity primary key,
  created_at timestamptz not null default now(),
  word_slug  text        not null check (word_slug ~ '^[a-z0-9-]{1,80}$'),
  kind       text        not null check (kind in ('meaning', 'sentence', 'voice', 'spelling', 'other')),
  note       text        check (note is null or char_length(note) between 1 and 500),
  ui_lang    text        not null default 'en' check (ui_lang in ('en', 'ar')),
  source     text        not null default 'app' check (source in ('app', 'web')),
  ip_hash    text        check (ip_hash is null or char_length(ip_hash) <= 64),
  emailed_at timestamptz
);

comment on table public.card_reports is 'Problems people reported on a card, for the owner to fix. Anonymous; kept a year.';

create index card_reports_unsent_idx on public.card_reports (created_at) where emailed_at is null;
create index card_reports_ip_idx on public.card_reports (ip_hash, created_at desc) where ip_hash is not null;

alter table public.card_reports enable row level security;
-- No policies: nobody reaches the table directly through the API. The service role bypasses RLS.
revoke all on table public.card_reports from anon, authenticated;
grant select, insert, update, delete on table public.card_reports to service_role;

-- One report. At most 10 an hour from one address, and 500 a day from everyone, so a script can't flood
-- the owner's inbox.
create function public.card_report(
  p_slug text,
  p_kind text,
  p_note text,
  p_lang text,
  p_source text,
  p_ip_hash text
) returns text
language plpgsql
set search_path = ''
as $$
begin
  if p_ip_hash is not null
    and (select count(*) from public.card_reports r where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 hour') >= 10 then
    return 'rate_limited';
  end if;
  if (select count(*) from public.card_reports r where r.created_at > now() - interval '1 day') >= 500 then
    return 'rate_limited';
  end if;
  insert into public.card_reports (word_slug, kind, note, ui_lang, source, ip_hash)
  values (p_slug, p_kind, nullif(btrim(p_note), ''), coalesce(p_lang, 'en'), coalesce(p_source, 'app'), p_ip_hash);
  -- The address's hash is only for the hourly limit: forgotten once that hour is over.
  update public.card_reports r set ip_hash = null where r.ip_hash is not null and r.created_at < now() - interval '1 hour';
  return 'ok';
end;
$$;

-- The reports not emailed yet, oldest first. Called every morning, so it also does the tidying: address
-- hashes older than an hour, and reports older than a year, go.
create function public.card_reports_unsent(p_limit integer)
returns table (id bigint, created_at timestamptz, word_slug text, kind text, note text, ui_lang text, source text)
language plpgsql
set search_path = ''
as $$
begin
  update public.card_reports r set ip_hash = null where r.ip_hash is not null and r.created_at < now() - interval '1 hour';
  delete from public.card_reports r where r.created_at < now() - interval '1 year';
  return query
    select r.id, r.created_at, r.word_slug, r.kind, r.note, r.ui_lang, r.source
      from public.card_reports r
     where r.emailed_at is null
     order by r.created_at, r.id
     limit greatest(1, least(coalesce(p_limit, 200), 500));
end;
$$;

-- The email went out: mark them.
create function public.card_reports_mark_sent(p_ids bigint[])
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_marked integer;
begin
  update public.card_reports r set emailed_at = now() where r.id = any(p_ids) and r.emailed_at is null;
  get diagnostics v_marked = row_count;
  return v_marked;
end;
$$;

-- The reports after a given one, oldest first: the sheet asks for what it doesn't have yet.
create function public.card_reports_after(p_after bigint, p_limit integer)
returns table (id bigint, created_at timestamptz, word_slug text, kind text, note text, ui_lang text, source text)
language sql
stable
set search_path = ''
as $$
  select r.id, r.created_at, r.word_slug, r.kind, r.note, r.ui_lang, r.source
    from public.card_reports r
   where r.id > coalesce(p_after, 0)
   order by r.id
   limit greatest(1, least(coalesce(p_limit, 500), 500));
$$;

revoke all on function
  public.card_report(text, text, text, text, text, text),
  public.card_reports_unsent(integer),
  public.card_reports_mark_sent(bigint[]),
  public.card_reports_after(bigint, integer)
from public, anon, authenticated;

grant execute on function
  public.card_report(text, text, text, text, text, text),
  public.card_reports_unsent(integer),
  public.card_reports_mark_sent(bigint[]),
  public.card_reports_after(bigint, integer)
to service_role;
