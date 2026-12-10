-- Console du fondateur : supprimer un bar.
-- Règle : seul le fondateur, et seulement un bar SUSPENDU (un bar actif, en essai ou résilié ne se supprime jamais directement).
-- C'est irréversible : le bar, son journal de gestes, ses comptes (liens), ses invitations et ses appareils de notification disparaissent.
-- Les comptes des personnes (e-mail, mot de passe) restent : elles pourront créer un autre bar.
-- La décision est écrite dans le journal de la plateforme (qui, lui, ne s'efface jamais) avec le nom du bar et ce qui a été supprimé.
-- Le journal d'un bar est verrouillé contre toute suppression : on ne lève ces verrous que le temps de cette fonction, dans UNE transaction
-- (même méthode que nettoyer_donnees_de_test) : si quelque chose échoue, tout est annulé, verrous compris.
-- Pendant ces quelques instants, les autres bars attendent leur tour pour enregistrer (le verrou de table est court).

create function public.admin_supprimer_bar(p_bar uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  b public.etablissement%rowtype;
  nb_gestes int;
  nb_comptes int;
begin
  perform public.exiger_fondateur();
  select * into b from public.etablissement where id = p_bar for update;
  if not found then raise exception 'bar_inconnu' using errcode = 'P0001'; end if;
  if b.statut <> 'suspendu' then raise exception 'bar_non_suspendu' using errcode = 'P0001'; end if;

  select count(*)::int into nb_gestes from public.operation where etablissement_id = p_bar;
  select count(*)::int into nb_comptes from public.adhesion where etablissement_id = p_bar;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'supprime', nb_gestes || ' gestes, ' || nb_comptes || ' comptes');

  alter table public.operation     disable trigger operation_immuable;
  alter table public.etablissement disable trigger etablissement_sans_suppression;
  alter table public.adhesion      disable trigger adhesion_sans_suppression;

  delete from public.notification_envoyee where etablissement_id = p_bar;
  delete from public.appareil_push        where etablissement_id = p_bar;
  delete from public.invitation           where etablissement_id = p_bar;
  delete from public.operation            where etablissement_id = p_bar;
  delete from public.etat_soiree          where etablissement_id = p_bar;
  delete from public.adhesion             where etablissement_id = p_bar;
  delete from public.etablissement        where id = p_bar;

  alter table public.operation     enable trigger operation_immuable;
  alter table public.etablissement enable trigger etablissement_sans_suppression;
  alter table public.adhesion      enable trigger adhesion_sans_suppression;
end $$;
revoke all on function public.admin_supprimer_bar(uuid) from public, anon;
grant execute on function public.admin_supprimer_bar(uuid) to authenticated;
