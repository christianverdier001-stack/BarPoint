-- Nettoyage des bars et comptes de TEST par le fondateur (appelé à la fin de chaque test réel, pour ne rien laisser derrière).
-- Un bar part seulement si son créateur ET tous ses membres ont une adresse « test-barpoint-…@gmail.com » ou « test-barpoint-…@example.com ».
-- Les vrais bars et les vrais comptes ne sont jamais touchés. Une seule transaction : si une erreur survient, rien n'est supprimé.
-- Le journal de la plateforme ne s'efface pas : ses lignes de test restent. Réservé au fondateur.
-- (La fonction nettoyer_donnees_de_test, plus ancienne, ne connaît ni les invitations, ni les appareils de notification, ni les adresses @example.com.)

create function public.admin_nettoyer_tests() returns table (bars_supprimes integer, comptes_supprimes integer)
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  est_test constant text := '^test-barpoint-.*@(gmail\.com|example\.com)$';
  ids uuid[];
  nb_bars integer;
  nb_comptes integer;
begin
  perform public.exiger_fondateur();

  select coalesce(array_agg(e.id), '{}') into ids
    from public.etablissement e
    join auth.users c on c.id = e.cree_par and lower(c.email) ~ est_test
   where not exists (
     select 1 from public.adhesion a join auth.users u on u.id = a.utilisateur
      where a.etablissement_id = e.id and lower(coalesce(u.email, '')) !~ est_test);
  nb_bars := coalesce(array_length(ids, 1), 0);

  -- on lève les verrous du journal le temps du nettoyage ; tout est annulé si quelque chose échoue (verrous compris)
  alter table public.operation     disable trigger operation_immuable;
  alter table public.etablissement disable trigger etablissement_sans_suppression;
  alter table public.adhesion      disable trigger adhesion_sans_suppression;

  delete from public.notification_envoyee where etablissement_id = any(ids);
  delete from public.appareil_push        where etablissement_id = any(ids);
  delete from public.invitation           where etablissement_id = any(ids);
  delete from public.operation            where etablissement_id = any(ids);
  delete from public.etat_soiree          where etablissement_id = any(ids);
  delete from public.adhesion             where etablissement_id = any(ids);
  delete from public.etablissement        where id = any(ids);
  delete from public.bar_empreinte        where etablissement_id = any(ids);

  alter table public.operation     enable trigger operation_immuable;
  alter table public.etablissement enable trigger etablissement_sans_suppression;
  alter table public.adhesion      enable trigger adhesion_sans_suppression;

  with supprimes as (
    delete from auth.users u
     where lower(u.email) ~ est_test
       and not exists (select 1 from public.etablissement where cree_par = u.id)
       and not exists (select 1 from public.adhesion where utilisateur = u.id)
       and not exists (select 1 from public.operation where cree_par = u.id)
       and not exists (select 1 from public.invitation where cree_par = u.id or utilisee_par = u.id)
       and not exists (select 1 from public.plateforme_admin where utilisateur = u.id)
    returning 1)
  select count(*)::integer into nb_comptes from supprimes;

  return query select nb_bars, nb_comptes;
end $$;
revoke all on function public.admin_nettoyer_tests() from public, anon;
grant execute on function public.admin_nettoyer_tests() to authenticated;
