-- « App installée » : savoir qu'un compte a installé BarPoint sur son téléphone (ou son ordinateur), pour lui dire,
-- quand il ouvre BarPoint dans un navigateur, de l'ouvrir plutôt depuis l'icône (c'est là que les notifications arrivent).
-- Additif : une table et trois fonctions. Rien de ce qui existe ne change.
-- Ce qu'on garde : le compte, le genre d'appareil (ios, android ou pc) et la dernière fois que l'app installée a été ouverte. Rien d'autre.
-- Le genre d'appareil évite de dire « ouvre l'app » sur un ordinateur à quelqu'un qui n'a installé l'app que sur son iPhone.
create table public.app_installee (
  utilisateur uuid not null references auth.users (id) on delete cascade,
  plateforme  text not null check (plateforme in ('ios', 'android', 'pc')),
  vu_le       timestamptz not null default now(),
  primary key (utilisateur, plateforme)
);
alter table public.app_installee enable row level security;
revoke all on public.app_installee from public, anon, authenticated;

-- L'app installée vient d'être ouverte par ce compte.
create function public.signaler_app_installee(p_plateforme text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if p_plateforme not in ('ios', 'android', 'pc') then raise exception 'plateforme_inconnue' using errcode = 'P0001'; end if;
  insert into public.app_installee (utilisateur, plateforme, vu_le) values (auth.uid(), p_plateforme, now())
  on conflict (utilisateur, plateforme) do update set vu_le = now();
end $$;

-- Ce compte a-t-il ouvert l'app installée sur ce genre d'appareil dans les 90 derniers jours ?
create function public.app_installee_connue(p_plateforme text) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  return exists (select 1 from public.app_installee where utilisateur = auth.uid() and plateforme = p_plateforme and vu_le > now() - interval '90 days');
end $$;

-- « Je ne l'ai plus » : la personne a désinstallé l'app, on arrête de lui dire de l'ouvrir.
create function public.oublier_app_installee(p_plateforme text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  delete from public.app_installee where utilisateur = auth.uid() and plateforme = p_plateforme;
end $$;

revoke all on function public.signaler_app_installee(text), public.app_installee_connue(text), public.oublier_app_installee(text) from public, anon;
grant execute on function public.signaler_app_installee(text), public.app_installee_connue(text), public.oublier_app_installee(text) to authenticated;
