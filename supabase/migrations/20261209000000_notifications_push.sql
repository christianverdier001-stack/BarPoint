-- NOTIFICATIONS PUSH : prévenir les téléphones même quand BarPoint est fermé (stock critique, dépense élevée, écart de caisse, invitation acceptée).
-- Ne fait qu'AJOUTER : deux tables et quatre fonctions. Rien de ce qui existe ne change.
--
-- Comment ça marche :
--   1. un téléphone qui accepte les notifications enregistre son « abonnement » (adresse du service de push du navigateur + deux clés) ;
--   2. quand un téléphone voit un événement (stock sous le seuil...), il demande à l'adresse /api/notifier de prévenir les autres ;
--   3. /api/notifier appelle destinataires_push() AVEC LE JETON DE LA PERSONNE : la base vérifie qu'elle fait bien partie du bar,
--      décide qui a le droit de recevoir ce type de notification, et ne rend rien si la même nouvelle a déjà été envoyée (pas de doublon) ;
--   4. /api/notifier envoie, avec une clé privée (VAPID) qui reste sur le serveur d'hébergement et jamais dans la base ni dans l'app.
-- Les abonnements ne sont lisibles par personne directement : tout passe par ces fonctions.

create table public.appareil_push (
  id               uuid primary key default gen_random_uuid(),
  utilisateur      uuid not null references auth.users (id) on delete cascade,
  etablissement_id uuid not null references public.etablissement (id) on delete cascade,
  endpoint         text not null check (length(endpoint) between 20 and 1200 and endpoint like 'https://%'),
  p256dh           text not null check (length(p256dh) between 20 and 200),
  auth             text not null check (length(auth) between 8 and 100),
  cree_le          timestamptz not null default now(),
  unique (endpoint, etablissement_id)
);
create index appareil_push_bar on public.appareil_push (etablissement_id);
alter table public.appareil_push enable row level security;
revoke all on public.appareil_push from public, anon, authenticated;

-- Ce qui a déjà été envoyé : une même nouvelle (même clé) n'est envoyée qu'une fois toutes les 12 heures, même si plusieurs téléphones la voient.
create table public.notification_envoyee (
  etablissement_id uuid not null references public.etablissement (id) on delete cascade,
  cle              text not null check (length(cle) between 1 and 120),
  envoye_le        timestamptz not null default now(),
  primary key (etablissement_id, cle)
);
alter table public.notification_envoyee enable row level security;
revoke all on public.notification_envoyee from public, anon, authenticated;

-- Ce téléphone accepte les notifications de ce bar (un membre actif du bar, rien d'autre).
create function public.enregistrer_appareil_push(p_etablissement uuid, p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if public.role_dans(p_etablissement) is null then raise exception 'pas_membre' using errcode = '42501'; end if;
  -- au plus 10 appareils par personne et par bar
  select count(*) into n from public.appareil_push where utilisateur = uid and etablissement_id = p_etablissement and endpoint <> p_endpoint;
  if n >= 10 then raise exception 'trop_d_appareils' using errcode = 'P0001'; end if;
  insert into public.appareil_push (utilisateur, etablissement_id, endpoint, p256dh, auth)
  values (uid, p_etablissement, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint, etablissement_id) do update set utilisateur = uid, p256dh = excluded.p256dh, auth = excluded.auth, cree_le = now();
end $$;

-- Ce téléphone n'accepte plus les notifications (de ce bar, ou de tous si p_etablissement est vide).
create function public.retirer_appareil_push(p_endpoint text, p_etablissement uuid default null) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  delete from public.appareil_push where endpoint = p_endpoint and utilisateur = auth.uid() and (p_etablissement is null or etablissement_id = p_etablissement);
end $$;

-- Qui doit recevoir cette notification ? Réponse : les abonnements des AUTRES membres actifs du bar qui y ont droit.
--   type                  droit nécessaire
--   stock_bas, ecart_stock   « stock »
--   depense_elevee           « benefice »
--   ecart_caisse             « tiroir »
--   invitation_acceptee      le promoteur seulement
-- Le promoteur reçoit tout. Ne rend rien si cette même nouvelle (même clé) a déjà été envoyée il y a moins de 12 h.
create function public.destinataires_push(p_etablissement uuid, p_type text, p_cle text)
returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); droit_requis text; promoteur_seul boolean := false; reserve int;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if public.role_dans(p_etablissement) is null then raise exception 'pas_membre' using errcode = '42501'; end if;
  if length(coalesce(p_cle, '')) not between 1 and 120 then raise exception 'cle_invalide' using errcode = 'P0001'; end if;
  case p_type
    when 'stock_bas' then droit_requis := 'stock';
    when 'ecart_stock' then droit_requis := 'stock';
    when 'depense_elevee' then droit_requis := 'benefice';
    when 'ecart_caisse' then droit_requis := 'tiroir';
    when 'invitation_acceptee' then promoteur_seul := true;
    else raise exception 'type_inconnu' using errcode = 'P0001';
  end case;

  -- une même nouvelle ne part qu'une fois : le premier téléphone qui la signale la réserve
  delete from public.notification_envoyee where etablissement_id = p_etablissement and cle = p_cle and envoye_le < now() - interval '12 hours';
  insert into public.notification_envoyee (etablissement_id, cle) values (p_etablissement, p_cle) on conflict do nothing;
  get diagnostics reserve = row_count;
  if reserve = 0 then return; end if;

  return query
    select d.endpoint, d.p256dh, d.auth
      from public.appareil_push d
      join public.adhesion a on a.utilisateur = d.utilisateur and a.etablissement_id = d.etablissement_id
     where d.etablissement_id = p_etablissement
       and a.actif
       and d.utilisateur <> uid
       and (a.role = 'gerant'
            or (not promoteur_seul and a.role = 'utilisateur' and droit_requis = any (a.droits)));
end $$;

-- /api/notifier a constaté qu'un abonnement est mort (le téléphone l'a retiré) : on l'oublie.
-- Seulement pour les bars dont la personne qui appelle est membre.
create function public.oublier_appareils_push(p_endpoints text[]) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  delete from public.appareil_push d
   where d.endpoint = any (coalesce(p_endpoints, '{}'))
     and exists (select 1 from public.adhesion a where a.utilisateur = auth.uid() and a.etablissement_id = d.etablissement_id and a.actif);
end $$;

revoke all on function public.enregistrer_appareil_push(uuid, text, text, text) from public, anon;
revoke all on function public.retirer_appareil_push(text, uuid) from public, anon;
revoke all on function public.destinataires_push(uuid, text, text) from public, anon;
revoke all on function public.oublier_appareils_push(text[]) from public, anon;
grant execute on function public.enregistrer_appareil_push(uuid, text, text, text) to authenticated;
grant execute on function public.retirer_appareil_push(text, uuid) to authenticated;
grant execute on function public.destinataires_push(uuid, text, text) to authenticated;
grant execute on function public.oublier_appareils_push(text[]) to authenticated;
