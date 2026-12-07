-- NOTIFICATIONS PUSH : un vrai test de bout en bout.
-- Avant, « Envoyer un test » affichait une notification depuis le téléphone lui-même : ça prouvait que le téléphone sait afficher une
-- notification, pas que le chemin serveur marche (abonnement enregistré dans la base, clé VAPID, service de push, téléphone).
-- Cette fonction rend les téléphones DE LA PERSONNE QUI DEMANDE, inscrits à ce bar (y compris celui qui demande) : le serveur
-- leur envoie alors un message de test par le même chemin que les vraies alertes.
-- Nouvelle fonction seulement : aucune table ni donnée touchée, aucune fonction existante modifiée.
create function public.destinataires_test(p_etablissement uuid)
returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public, pg_temp
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if public.role_dans(p_etablissement) is null then raise exception 'pas_membre' using errcode = '42501'; end if;
  return query
    select d.endpoint, d.p256dh, d.auth
      from public.appareil_push d
     where d.etablissement_id = p_etablissement and d.utilisateur = uid;
end $$;

revoke all on function public.destinataires_test(uuid) from public, anon;
grant execute on function public.destinataires_test(uuid) to authenticated;
