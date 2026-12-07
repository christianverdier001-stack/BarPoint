-- Un compte = un bar = un abonnement.
-- Avant : un compte pouvait créer jusqu'à 5 bars. Chaque bar est un abonnement : un même compte ne doit donc pas pouvoir en ouvrir
-- plusieurs sans passer par nous. Un promoteur qui a un deuxième établissement ouvre un deuxième compte (et prend un deuxième abonnement).
--
-- Ne touche à aucune donnée : un compte qui aurait déjà plusieurs bars les garde tous, il ne peut simplement plus en créer d'autre.
-- Être INVITÉ dans un bar (caissier, gérant adjoint) ne compte pas : seul le rôle « gerant » (celui qui a créé le bar) compte.
-- Même verrou qu'avant : deux créations en même temps par le même compte ne passent pas toutes les deux.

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
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select count(*) into n from public.adhesion where utilisateur = uid and role = 'gerant';
  if n >= 1 then raise exception 'un_seul_bar' using errcode = 'P0001'; end if;
  insert into public.etablissement (nom, type, cree_par) values (nom, coalesce(p_type, ''), uid) returning id into eid;
  insert into public.adhesion (utilisateur, etablissement_id, role) values (uid, eid, 'gerant');
  insert into public.etat_soiree (etablissement_id) values (eid);
  return eid;
end $$;

revoke all on function public.creer_etablissement(text, text) from public, anon;
grant execute on function public.creer_etablissement(text, text) to authenticated;
