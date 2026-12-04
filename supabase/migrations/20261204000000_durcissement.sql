-- Durcissement avant mise en service.
--  1. Créer un bar : nom valide (2 à 80 caractères), au plus 5 bars par compte (un compte qui s'inscrit n'a pas le droit de remplir la base).
--  2. Une fonction de nettoyage des données de TEST (comptes « test-barpoint-…@gmail.com » et leurs bars), appelable uniquement
--     depuis l'éditeur SQL de Supabase : `select public.nettoyer_donnees_de_test();`. Elle est lancée par la migration suivante (20261204000100).
--     Elle ne touche JAMAIS un bar qui a au moins un membre qui n'est pas un compte de test.

create or replace function public.creer_etablissement(p_nom text, p_type text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  eid uuid;
  nom text := btrim(coalesce(p_nom, ''));
  n   int;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if char_length(nom) < 2 or char_length(nom) > 80 then raise exception 'nom_invalide' using errcode = 'P0001'; end if;
  if char_length(coalesce(p_type, '')) > 60 then raise exception 'type_invalide' using errcode = 'P0001'; end if;
  -- deux créations en même temps par le même compte : l'une attend l'autre, la limite tient
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select count(*) into n from public.adhesion where utilisateur = uid and role = 'gerant';
  if n >= 5 then raise exception 'trop_de_bars' using errcode = 'P0001'; end if;
  insert into public.etablissement (nom, type, cree_par) values (nom, coalesce(p_type, ''), uid) returning id into eid;
  insert into public.adhesion (utilisateur, etablissement_id, role) values (uid, eid, 'gerant');
  insert into public.etat_soiree (etablissement_id) values (eid);
  return eid;
end $$;

create or replace function public.nettoyer_donnees_de_test() returns table (bars_supprimes int, comptes_supprimes int)
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  motif constant text := 'test-barpoint-%@gmail.com';
  a_supprimer uuid[];
  nb_bars int := 0;
  nb_comptes int := 0;
begin
  -- les bars créés par un compte de test et dont TOUS les membres sont des comptes de test
  select coalesce(array_agg(e.id), '{}') into a_supprimer
    from public.etablissement e
    join auth.users c on c.id = e.cree_par and c.email like motif
   where not exists (
     select 1 from public.adhesion a join auth.users u on u.id = a.utilisateur
      where a.etablissement_id = e.id and u.email not like motif);
  nb_bars := coalesce(array_length(a_supprimer, 1), 0);

  -- Le journal ne s'efface pas, sauf ici : on lève les verrous le temps du nettoyage. Tout est dans UNE transaction :
  -- si quelque chose échoue, les verrous restent en place et rien n'est supprimé.
  alter table public.operation     disable trigger operation_immuable;
  alter table public.etablissement disable trigger etablissement_sans_suppression;
  alter table public.adhesion      disable trigger adhesion_sans_suppression;

  delete from public.operation   where etablissement_id = any(a_supprimer);
  delete from public.etat_soiree where etablissement_id = any(a_supprimer);
  delete from public.adhesion    where etablissement_id = any(a_supprimer);
  delete from public.etablissement where id = any(a_supprimer);

  alter table public.operation     enable trigger operation_immuable;
  alter table public.etablissement enable trigger etablissement_sans_suppression;
  alter table public.adhesion      enable trigger adhesion_sans_suppression;

  -- les comptes de test qui ne tiennent plus à rien
  with supprimes as (
    delete from auth.users u
     where u.email like motif
       and not exists (select 1 from public.etablissement where cree_par = u.id)
       and not exists (select 1 from public.adhesion where utilisateur = u.id)
       and not exists (select 1 from public.operation where cree_par = u.id)
    returning 1)
  select count(*) into nb_comptes from supprimes;

  return query select nb_bars, nb_comptes;
end $$;

revoke all on function public.nettoyer_donnees_de_test() from public, anon, authenticated;
revoke all on function public.creer_etablissement(text, text) from public, anon;
grant execute on function public.creer_etablissement(text, text) to authenticated;
