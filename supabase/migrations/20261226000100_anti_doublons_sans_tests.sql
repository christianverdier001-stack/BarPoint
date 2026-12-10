-- Les comptes de TEST (« test-barpoint-…@gmail.com », ceux que nettoie public.nettoyer_donnees_de_test) sont hors de la règle anti-doublons.
-- Sinon les tests réels se plafonneraient entre eux (même navigateur, e-mails voisins) et tomberaient sur l'écran « période gratuite terminée »
-- 30 jours après le premier, et un nettoyage laisserait leur trace derrière lui.
-- Un vrai client n'a pas une adresse de cette forme ; et la fonction de nettoyage emporterait de toute façon son bar.

create or replace function public.etablissement_empreinte() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  courriel text;
begin
  begin
    select u.email into courriel from auth.users u where u.id = new.cree_par;
    if lower(coalesce(courriel, '')) like 'test-barpoint-%@gmail.com' then return new; end if;
    insert into public.bar_empreinte (etablissement_id, email_h, ip_h, nom_norm, fin_essai, cree_le)
    values (new.id,
            public.empreinte_hachee(public.email_normalise(courriel)),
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

-- La mémoire déjà enregistrée pour des bars de test (la migration précédente les a retenus avec les autres) : retirée.
delete from public.bar_empreinte
where etablissement_id in (
  select e.id from public.etablissement e join auth.users u on u.id = e.cree_par
  where lower(u.email) like 'test-barpoint-%@gmail.com'
);
