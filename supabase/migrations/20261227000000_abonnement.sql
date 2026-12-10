-- ABONNEMENT PAYÉ : 1, 3, 6 ou 12 mois, renouvelable.
-- Avant : « actif » voulait dire « accès sans fin ». Un client qui paie 3 mois n'aurait jamais été relancé.
-- Maintenant : un bar « actif » peut avoir une date de fin d'abonnement (abonnement_fin). Sans date, l'accès n'a pas de fin (offert, ou décidé à la main) :
-- c'est le cas de tous les bars « actif » qui existent déjà, rien ne change pour eux.
-- Additif : une colonne, une fonction, la règle de refus complétée. Même mécanique que l'essai (55000 = « réessayer plus tard » : les gestes
-- restent dans le téléphone et partent dès que l'abonnement est renouvelé).

alter table public.etablissement add column abonnement_fin timestamptz;

create or replace function public.operation_0_statut() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if public.role_dans(new.etablissement_id) is not null then
    if exists (select 1 from public.etablissement e where e.id = new.etablissement_id and e.statut in ('suspendu', 'resilie')) then
      raise exception 'bar_suspendu' using errcode = '55000';
    end if;
    if exists (select 1 from public.etablissement e where e.id = new.etablissement_id and e.statut = 'essai' and e.essai_fin is not null and e.essai_fin < now()) then
      raise exception 'essai_termine' using errcode = '55000';
    end if;
    if exists (select 1 from public.etablissement e where e.id = new.etablissement_id and e.statut = 'actif' and e.abonnement_fin is not null and e.abonnement_fin < now()) then
      raise exception 'abonnement_termine' using errcode = '55000';
    end if;
  end if;
  return new;
end $$;

-- La console voit la fin d'abonnement (une colonne de plus à la fin : l'ancien écran continue de marcher)
drop function public.admin_bars();
create function public.admin_bars() returns table (
  id uuid, nom text, type text, cree_le timestamptz, statut text, plan text, essai_fin timestamptz, statut_le timestamptz,
  promoteur_email text, nb_comptes integer, nb_invitations integer, derniere_activite timestamptz, gestes_7j integer,
  abonnement_fin timestamptz
)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
    select e.id, e.nom, e.type, e.cree_le, e.statut, e.plan, e.essai_fin, e.statut_le,
           coalesce((select u.email::text from auth.users u where u.id = e.cree_par), ''),
           (select count(*)::int from public.adhesion a where a.etablissement_id = e.id and a.actif),
           (select count(*)::int from public.invitation i where i.etablissement_id = e.id and i.utilisee_le is null and not i.annulee and i.expire_le > now()),
           (select o.cree_le from public.operation o where o.etablissement_id = e.id order by o.seq desc limit 1),
           (select count(*)::int from public.operation o where o.etablissement_id = e.id and o.cree_le > now() - interval '7 days'),
           e.abonnement_fin
      from public.etablissement e
     order by e.cree_le desc;
end $$;
revoke all on function public.admin_bars() from public, anon;
grant execute on function public.admin_bars() to authenticated;

-- Activer ou renouveler un abonnement : p_mois = 1, 3, 6 ou 12 (ou 0 : accès offert, sans fin).
-- Les mois commencent à la FIN de l'accès en cours (fin d'essai ou fin d'abonnement), s'il n'est pas déjà fini : personne ne perd les jours
-- qu'il lui reste en payant en avance. Si l'accès est déjà fini (ou suspendu), les mois commencent maintenant.
-- Le bar passe « actif ». La note (montant, mode de paiement…) est écrite dans le journal de la plateforme, qui ne se modifie pas.
create function public.admin_activer_abonnement(p_bar uuid, p_mois integer, p_note text default '') returns timestamptz
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  b public.etablissement%rowtype;
  depart timestamptz;
  fin timestamptz;
begin
  perform public.exiger_fondateur();
  if p_mois is null or p_mois not in (0, 1, 3, 6, 12) then raise exception 'duree_invalide' using errcode = 'P0001'; end if;
  select * into b from public.etablissement where id = p_bar for update;
  if not found then raise exception 'bar_inconnu' using errcode = 'P0001'; end if;
  if p_mois = 0 then
    fin := null;
  else
    depart := now();
    if b.statut = 'essai' and b.essai_fin is not null and b.essai_fin > depart then depart := b.essai_fin; end if;
    if b.statut = 'actif' and b.abonnement_fin is not null and b.abonnement_fin > depart then depart := b.abonnement_fin; end if;
    fin := depart + make_interval(months => p_mois);
  end if;
  update public.etablissement
     set statut = 'actif', abonnement_fin = fin, statut_le = case when statut = 'actif' then statut_le else now() end
   where id = p_bar;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'abonnement',
          left(case when p_mois = 0 then 'accès offert, sans fin' else '+' || p_mois || ' mois, jusqu''au ' || to_char(fin at time zone 'Africa/Porto-Novo', 'DD/MM/YYYY') end
               || case when btrim(coalesce(p_note, '')) <> '' then ' : ' || btrim(p_note) else '' end, 300));
  return fin;
end $$;
revoke all on function public.admin_activer_abonnement(uuid, integer, text) from public, anon;
grant execute on function public.admin_activer_abonnement(uuid, integer, text) to authenticated;
