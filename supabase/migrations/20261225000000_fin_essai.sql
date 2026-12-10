-- Fin de la période gratuite : un bar en « essai » dont la date de fin est passée n'enregistre plus rien.
-- Même mécanique que la suspension (code 55000 = « réessayer plus tard » pour l'app) : les gestes déjà tapés restent dans la file
-- du téléphone et partent tout seuls dès que le fondateur prolonge l'essai ou passe le bar en « actif » (abonné).
-- Aucune tâche planifiée : la date est vérifiée au moment où un geste arrive. Un bar « actif » n'expire jamais, même s'il garde une vieille
-- date d'essai ; un bar « essai » sans date de fin n'expire pas non plus.
-- Seuls les membres du bar apprennent la raison (un étranger reçoit le refus habituel du gardien).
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
  end if;
  return new;
end $$;
