-- UN SEUL MOIS GRATUIT PAR PERSONNE : repérer ceux qui ouvrent un deuxième bar (autre e-mail, autre téléphone) pour avoir un deuxième mois.
-- Additif : aucune table existante ne change, aucune création de bar ne peut échouer à cause d'ici (tout est dans un bloc qui avale ses erreurs).
--
-- Ce qu'on sait reconnaître, et ce qu'on ne sait pas :
--   FORT   même e-mail « réel » (Gmail ignore les points et ce qui suit « + » : jean.dupont+2@gmail.com est la même boîte que jeandupont@gmail.com)
--   FORT   même appareil (un identifiant au hasard gardé dans le navigateur ; l'app l'envoie après la création du bar)
--   FAIBLE même réseau (l'adresse IP, gardée seulement sous forme hachée) : sur mobile au Bénin beaucoup de gens partagent la même adresse,
--          donc ce n'est jamais une preuve, seulement un indice montré au fondateur
--   FAIBLE même nom de bar, à l'accent et à la ponctuation près
-- Ce qu'on ne sait PAS reconnaître : un autre téléphone ET une autre boîte e-mail ET un navigateur vidé. Seule une vérification du numéro
-- de téléphone par SMS le ferait (service payant, à décider plus tard).
--
-- La règle automatique (douce, réversible) : un bar créé par une personne qui a déjà eu un bar qui n'est pas client (statut « actif »)
-- ne reçoit pas un nouveau mois : sa fin d'essai est celle du bar précédent. Si l'ancien essai est déjà fini, le nouveau bar est tout de
-- suite à l'écran « période gratuite terminée ». Le fondateur peut toujours prolonger ou passer le bar à « actif ».
-- Un signal FAIBLE ne change jamais rien tout seul.

-- ---------- Le sel (jamais écrit dans le dépôt) : les adresses IP et les e-mails sont gardés hachés ----------
create table public.plateforme_secret (
  cle    text primary key,
  valeur text not null
);
alter table public.plateforme_secret enable row level security;
revoke all on public.plateforme_secret from public, anon, authenticated;
insert into public.plateforme_secret (cle, valeur)
values ('sel', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict do nothing;

create function public.empreinte_hachee(p text) returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select case when nullif(btrim(coalesce(p, '')), '') is null then null
              else encode(sha256(convert_to((select valeur from public.plateforme_secret where cle = 'sel') || ':' || btrim(p), 'UTF8')), 'hex') end
$$;
revoke all on function public.empreinte_hachee(text) from public, anon, authenticated;

-- ---------- Normalisations ----------
create function public.email_normalise(p text) returns text
language plpgsql immutable set search_path = pg_catalog
as $$
declare
  e text := lower(btrim(coalesce(p, '')));
  loc text;
  dom text;
begin
  if position('@' in e) < 2 then return null; end if;
  loc := split_part(e, '@', 1);
  dom := split_part(e, '@', 2);
  if dom in ('gmail.com', 'googlemail.com') then
    dom := 'gmail.com';
    loc := replace(split_part(loc, '+', 1), '.', '');
  else
    loc := split_part(loc, '+', 1);
  end if;
  if loc = '' or dom = '' then return null; end if;
  return loc || '@' || dom;
end $$;
revoke all on function public.email_normalise(text) from public, anon, authenticated;

create function public.nom_normalise(p text) returns text
language sql immutable set search_path = pg_catalog
as $$
  select case when length(r) >= 5 then r else null end
  from (select regexp_replace(translate(lower(btrim(coalesce(p, ''))), 'àâäãéèêëîïíôöõóùûüúçñÀÂÄÃÉÈÊËÎÏÍÔÖÕÓÙÛÜÚÇÑ', 'aaaaeeeeiiioooouuuucnaaaaeeeeiiioooouuuucn'), '[^a-z0-9]', '', 'g') as r) x
$$;
revoke all on function public.nom_normalise(text) from public, anon, authenticated;

-- L'adresse du téléphone, telle que la voit le serveur (Cloudflare d'abord : c'est lui qui la pose, le client ne peut pas la truquer).
create function public.ip_client() returns text
language plpgsql stable set search_path = pg_catalog
as $$
declare
  h json;
  v text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  if h is null then return null; end if;
  v := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1), ''), nullif(h ->> 'x-real-ip', ''));
  return nullif(btrim(coalesce(v, '')), '');
end $$;
revoke all on function public.ip_client() from public, anon, authenticated;

-- ---------- La mémoire : une ligne par bar créé, sans lien strict (elle survit à la suppression d'un bar : un essai déjà consommé reste consommé) ----------
create table public.bar_empreinte (
  etablissement_id uuid primary key,
  email_h          text,                 -- e-mail normalisé, haché
  appareil         text,                 -- identifiant au hasard du navigateur (envoyé après la création)
  ip_h             text,                 -- adresse IP hachée
  nom_norm         text,                 -- nom du bar sans accents ni ponctuation
  fin_essai        timestamptz,          -- la fin d'essai du bar au moment où il a été créé (sert si le bar est supprimé plus tard)
  cree_le          timestamptz not null default now()
);
create index bar_empreinte_email on public.bar_empreinte (email_h) where email_h is not null;
create index bar_empreinte_appareil on public.bar_empreinte (appareil) where appareil is not null;
create index bar_empreinte_ip on public.bar_empreinte (ip_h) where ip_h is not null;
create index bar_empreinte_nom on public.bar_empreinte (nom_norm) where nom_norm is not null;
alter table public.bar_empreinte enable row level security;
revoke all on public.bar_empreinte from public, anon, authenticated;

-- Les anciens bars : on garde leur e-mail normalisé, leur nom et leur fin d'essai (pas d'appareil ni d'IP, on ne les a jamais vus)
insert into public.bar_empreinte (etablissement_id, email_h, nom_norm, fin_essai, cree_le)
select e.id, public.empreinte_hachee(public.email_normalise(u.email)), public.nom_normalise(e.nom), e.essai_fin, e.cree_le
from public.etablissement e join auth.users u on u.id = e.cree_par
on conflict do nothing;

-- ---------- La règle douce ----------
-- Cherche les autres bars de la même personne (même e-mail réel, ou même appareil). Si l'un d'eux est un client (« actif »), on ne fait rien.
-- Sinon la fin d'essai du nouveau bar ne dépasse pas la plus ancienne fin d'essai des précédents.
create function public.appliquer_limite_essai(p_bar uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  moi public.bar_empreinte%rowtype;
  limite timestamptz;
  nom_bar text;
begin
  select * into moi from public.bar_empreinte where etablissement_id = p_bar;
  if not found then return; end if;
  if moi.email_h is null and moi.appareil is null then return; end if;

  if exists (
    select 1 from public.bar_empreinte o join public.etablissement e on e.id = o.etablissement_id
    where o.etablissement_id <> p_bar and e.statut = 'actif'
      and ((moi.email_h is not null and o.email_h = moi.email_h) or (moi.appareil is not null and o.appareil = moi.appareil))
  ) then return; end if;

  select min(coalesce(e.essai_fin, o.fin_essai)) into limite
  from public.bar_empreinte o left join public.etablissement e on e.id = o.etablissement_id
  where o.etablissement_id <> p_bar
    and ((moi.email_h is not null and o.email_h = moi.email_h) or (moi.appareil is not null and o.appareil = moi.appareil));
  if limite is null then return; end if;

  update public.etablissement set essai_fin = limite
  where id = p_bar and statut = 'essai' and essai_fin is not null and essai_fin > limite
  returning nom into nom_bar;
  if found then
    insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
    values (null, p_bar, nom_bar, 'doublon', 'même personne qu''un bar précédent : fin d''essai reprise du bar précédent');
  end if;
end $$;
revoke all on function public.appliquer_limite_essai(uuid) from public, anon, authenticated;

-- À chaque bar créé : on note l'e-mail, le nom, le réseau, et on applique la règle. Ne fait JAMAIS échouer la création du bar.
create function public.etablissement_empreinte() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  begin
    insert into public.bar_empreinte (etablissement_id, email_h, ip_h, nom_norm, fin_essai, cree_le)
    values (new.id,
            (select public.empreinte_hachee(public.email_normalise(u.email)) from auth.users u where u.id = new.cree_par),
            public.empreinte_hachee(public.ip_client()),
            public.nom_normalise(new.nom), new.essai_fin, new.cree_le)
    on conflict do nothing;
    perform public.appliquer_limite_essai(new.id);
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.etablissement_empreinte() from public, anon, authenticated;
create trigger etablissement_empreinte after insert on public.etablissement
  for each row execute function public.etablissement_empreinte();

-- ---------- L'appareil : envoyé par l'app juste après la création du bar ----------
-- Une seule fois par bar, seulement par son gérant, seulement dans le jour qui suit sa création (on ne peut pas s'en servir plus tard).
create function public.enregistrer_appareil(p_bar uuid, p_appareil text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if p_appareil is null or p_appareil !~ '^[A-Za-z0-9-]{16,64}$' then return; end if;
  if not exists (
    select 1 from public.adhesion a join public.etablissement e on e.id = a.etablissement_id
    where a.etablissement_id = p_bar and a.utilisateur = uid and a.role = 'gerant' and e.cree_le > now() - interval '1 day'
  ) then return; end if;
  update public.bar_empreinte set appareil = p_appareil where etablissement_id = p_bar and appareil is null;
  if found then perform public.appliquer_limite_essai(p_bar); end if;
end $$;
revoke all on function public.enregistrer_appareil(uuid, text) from public, anon;
grant execute on function public.enregistrer_appareil(uuid, text) to authenticated;

-- ---------- Ce que voit le fondateur : pour chaque bar, avec qui il se ressemble (jamais un e-mail, une adresse ou un identifiant) ----------
create function public.admin_doublons() returns table (etablissement_id uuid, raisons text[], lies integer)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
  select m.etablissement_id,
         array_remove(array[
           case when bool_or(o.email_h is not null and o.email_h = m.email_h) then 'email' end,
           case when bool_or(o.appareil is not null and o.appareil = m.appareil) then 'appareil' end,
           case when bool_or(o.ip_h is not null and o.ip_h = m.ip_h) then 'reseau' end,
           case when bool_or(o.nom_norm is not null and o.nom_norm = m.nom_norm) then 'nom' end
         ], null),
         count(distinct o.etablissement_id)::integer
  from public.bar_empreinte m
  join public.etablissement e on e.id = m.etablissement_id
  join public.bar_empreinte o on o.etablissement_id <> m.etablissement_id
    and ((m.email_h is not null and o.email_h = m.email_h) or (m.appareil is not null and o.appareil = m.appareil)
      or (m.ip_h is not null and o.ip_h = m.ip_h) or (m.nom_norm is not null and o.nom_norm = m.nom_norm))
  group by m.etablissement_id;
end $$;
revoke all on function public.admin_doublons() from public, anon;
grant execute on function public.admin_doublons() to authenticated;
