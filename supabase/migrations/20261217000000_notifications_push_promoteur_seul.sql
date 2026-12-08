-- NOTIFICATIONS PUSH : seul le PROMOTEUR (celui qui a créé le bar) les reçoit, sur tous ses téléphones, même quand c'est lui qui fait le geste.
-- Jamais sur le téléphone d'un caissier ou d'un gérant invité (ils n'ont pas à recevoir les alertes du bar : stock, dépenses, tiroir, encaissements).
-- Avant : tous les comptes dont les droits permettaient de voir la nouvelle. Maintenant : rôle « gerant » de la base (= le promoteur) seulement.
-- Un invité garde la possibilité d'enregistrer son téléphone (sans effet) : la règle est appliquée ICI, côté base, donc même une ancienne version de l'app ne peut rien y changer.
-- Les gestes d'un invité (un caissier encaisse) sont toujours signalés : c'est le promoteur qui est prévenu.
-- Même signature qu'avant (p_exclure ignoré). Aucune table ni donnée touchée.
create or replace function public.destinataires_push(p_etablissement uuid, p_type text, p_cle text, p_exclure text default null)
returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid(); reserve int;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if public.role_dans(p_etablissement) is null then raise exception 'pas_membre' using errcode = '42501'; end if;
  if length(coalesce(p_cle, '')) not between 1 and 120 then raise exception 'cle_invalide' using errcode = 'P0001'; end if;
  -- types connus (tout autre type est refusé)
  if p_type not in ('stock_bas', 'ecart_stock', 'depense_elevee', 'ecart_caisse', 'invitation_acceptee', 'remise_serveur', 'paiement_serveur', 'retour_boisson', 'paiement_momo') then
    raise exception 'type_inconnu' using errcode = 'P0001';
  end if;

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
       and a.role = 'gerant';
end $$;

revoke all on function public.destinataires_push(uuid, text, text, text) from public, anon;
grant execute on function public.destinataires_push(uuid, text, text, text) to authenticated;
