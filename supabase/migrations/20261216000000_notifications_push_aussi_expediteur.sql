-- NOTIFICATIONS PUSH : le téléphone qui fait le geste reçoit AUSSI la notification (écran verrouillé, centre de notification).
-- Avant, on l'écartait (« il voit déjà ce qu'il vient de faire »). Mauvais choix : un bar avec un seul téléphone ne recevait jamais rien
-- en dehors de l'app, et le promoteur voulait garder une trace de ce qu'il vient d'encaisser.
-- Maintenant : tous les téléphones inscrits qui ont le droit de voir cette nouvelle la reçoivent, celui qui l'a signalée compris.
-- Le paramètre p_exclure est gardé (même signature, pour que l'ancienne et la nouvelle version du serveur marchent pendant la mise en ligne) mais il est ignoré.
-- Le dédoublonnage ne change pas : une même nouvelle n'est envoyée qu'une fois en 12 h, même si deux téléphones la signalent.
-- Remplace seulement le corps de la fonction. Aucune table ni donnée touchée.
create or replace function public.destinataires_push(p_etablissement uuid, p_type text, p_cle text, p_exclure text default null)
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
    when 'remise_serveur' then droit_requis := 'caisse';
    when 'paiement_serveur' then droit_requis := 'caisse';
    when 'retour_boisson' then droit_requis := 'caisse';
    when 'paiement_momo' then droit_requis := 'momo';
    when 'invitation_acceptee' then promoteur_seul := true;
    else raise exception 'type_inconnu' using errcode = 'P0001';
  end case;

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
       and (a.role = 'gerant'
            or (not promoteur_seul and a.role = 'utilisateur' and droit_requis = any (a.droits)));
end $$;

revoke all on function public.destinataires_push(uuid, text, text, text) from public, anon;
grant execute on function public.destinataires_push(uuid, text, text, text) to authenticated;
