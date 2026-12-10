-- CONSOLE DU FONDATEUR : voir tous les bars, suspendre ou réactiver un bar, choisir son plan, suivre l'essai.
-- Additif : aucun bar existant ne change de comportement. Les bars déjà en service passent « actif » (plan « essentiel » par défaut, sans limite pour l'instant).
--
-- Ce que le fondateur voit : des COMPTEURS (comptes, invitations, dernière activité). Jamais les ventes, la caisse, les prix d'achat ni le journal d'un bar.
-- Ce que le fondateur peut faire : changer le statut, changer le plan, prolonger un essai. Chaque action est écrite dans un journal qui ne se modifie pas.
-- Un bar suspendu ou résilié reste lisible mais n'accepte plus de nouveau geste (la base refuse, pas seulement l'écran).
-- Qui est fondateur : la table plateforme_admin, qu'aucun compte ne peut remplir depuis l'app (voir la migration suivante).

-- ---------- Statut et plan d'un bar ----------
alter table public.etablissement add column statut    text not null default 'actif' check (statut in ('essai', 'actif', 'suspendu', 'resilie'));
alter table public.etablissement add column plan      text not null default 'essentiel' check (plan in ('essentiel', 'premium'));
alter table public.etablissement add column essai_fin timestamptz;
alter table public.etablissement add column statut_le timestamptz not null default now();
-- les bars créés à partir de maintenant commencent par un essai de 30 jours (les bars existants restent « actif », sans fin d'essai)
alter table public.etablissement alter column statut set default 'essai';
alter table public.etablissement alter column essai_fin set default now() + interval '30 days';

-- ---------- Les fondateurs ----------
create table public.plateforme_admin (
  utilisateur uuid primary key references auth.users (id) on delete restrict,
  cree_le     timestamptz not null default now()
);
alter table public.plateforme_admin enable row level security;
revoke all on public.plateforme_admin from public, anon, authenticated;

-- Le journal de la plateforme : ce que le fondateur a décidé. Rien ne s'y modifie, rien ne s'y efface.
create table public.journal_plateforme (
  id               bigint generated always as identity primary key,
  le               timestamptz not null default now(),
  acteur           uuid,
  etablissement_id uuid,                                    -- pas de lien strict : le journal survit au nettoyage des bars de test
  nom_bar          text not null default '' check (length(nom_bar) <= 80),
  action           text not null check (length(action) between 1 and 40),
  detail           text not null default '' check (length(detail) <= 300)
);
alter table public.journal_plateforme enable row level security;
revoke all on public.journal_plateforme from public, anon, authenticated;
revoke all on sequence public.journal_plateforme_id_seq from public, anon, authenticated;
create trigger journal_plateforme_immuable before update or delete on public.journal_plateforme
  for each row execute function public.refuser_modification();
create trigger journal_plateforme_sans_vidage before truncate on public.journal_plateforme
  for each statement execute function public.refuser_modification();

-- ---------- Qui est fondateur ----------
create function public.est_fondateur() returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.plateforme_admin where utilisateur = auth.uid()) $$;
revoke all on function public.est_fondateur() from public, anon;
grant execute on function public.est_fondateur() to authenticated;

-- Garde interne : appelée en première ligne de chaque fonction « admin_ ». Personne ne l'appelle de l'extérieur.
create function public.exiger_fondateur() returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if not exists (select 1 from public.plateforme_admin where utilisateur = auth.uid()) then
    raise exception 'pas_fondateur' using errcode = '42501';
  end if;
end $$;
revoke all on function public.exiger_fondateur() from public, anon, authenticated;

-- ---------- Un bar suspendu ou résilié n'accepte plus de nouveau geste ----------
-- Un trigger à part (il passe avant « operation_gardien », par ordre alphabétique) : le gardien existant n'est pas réécrit.
-- Le code 55000 est de la famille « réessayer plus tard » pour l'app : les gestes déjà faits restent dans la file du téléphone
-- et partent tout seuls quand le bar est réactivé, au lieu d'être jetés.
-- Seuls les membres du bar apprennent la raison (un étranger reçoit le refus habituel du gardien).
create function public.operation_0_statut() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if public.role_dans(new.etablissement_id) is not null
     and exists (select 1 from public.etablissement e where e.id = new.etablissement_id and e.statut in ('suspendu', 'resilie')) then
    raise exception 'bar_suspendu' using errcode = '55000';
  end if;
  return new;
end $$;
revoke all on function public.operation_0_statut() from public, anon, authenticated;
create trigger operation_0_statut before insert on public.operation
  for each row execute function public.operation_0_statut();

-- ---------- Ce que le fondateur lit : des compteurs, jamais l'argent ----------
create function public.admin_bars() returns table (
  id uuid, nom text, type text, cree_le timestamptz, statut text, plan text, essai_fin timestamptz, statut_le timestamptz,
  promoteur_email text, nb_comptes integer, nb_invitations integer, derniere_activite timestamptz, gestes_7j integer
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
           (select count(*)::int from public.operation o where o.etablissement_id = e.id and o.cree_le > now() - interval '7 days')
      from public.etablissement e
     order by e.cree_le desc;
end $$;
revoke all on function public.admin_bars() from public, anon;
grant execute on function public.admin_bars() to authenticated;

-- Les invitations de tous les bars. Le CODE n'est jamais renvoyé : c'est lui qui donne l'accès à un bar.
create function public.admin_invitations() returns table (
  id uuid, bar_id uuid, bar text, nom text, libelle text, cree_le timestamptz, expire_le timestamptz, etat text
)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
    select i.id, i.etablissement_id, e.nom, i.nom, i.libelle, i.cree_le, i.expire_le,
           case when i.annulee then 'annulee' when i.utilisee_le is not null then 'utilisee' when i.expire_le <= now() then 'expiree' else 'en_attente' end
      from public.invitation i join public.etablissement e on e.id = i.etablissement_id
     order by i.cree_le desc limit 500;
end $$;
revoke all on function public.admin_invitations() from public, anon;
grant execute on function public.admin_invitations() to authenticated;

-- Le journal d'activité : les décisions du fondateur, plus les bars créés et les comptes qui ont rejoint un bar.
create function public.admin_journal(p_limite integer default 100) returns table (le timestamptz, action text, nom_bar text, detail text)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
    select x.le, x.action, x.nom_bar, x.detail from (
      select j.le, j.action, j.nom_bar, j.detail from public.journal_plateforme j
      union all
      select e.cree_le, 'bar_cree', e.nom, '' from public.etablissement e
      union all
      select i.utilisee_le, 'compte_rejoint', e.nom, i.libelle from public.invitation i join public.etablissement e on e.id = i.etablissement_id where i.utilisee_le is not null
    ) x
    order by x.le desc limit greatest(1, least(coalesce(p_limite, 100), 500));
end $$;
revoke all on function public.admin_journal(integer) from public, anon;
grant execute on function public.admin_journal(integer) to authenticated;

-- ---------- Ce que le fondateur décide ----------
create function public.admin_changer_statut(p_bar uuid, p_statut text, p_motif text default '') returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare b public.etablissement%rowtype;
begin
  perform public.exiger_fondateur();
  if p_statut is null or p_statut not in ('essai', 'actif', 'suspendu', 'resilie') then raise exception 'statut_invalide' using errcode = 'P0001'; end if;
  select * into b from public.etablissement where id = p_bar for update;
  if not found then raise exception 'bar_inconnu' using errcode = 'P0001'; end if;
  if b.statut = p_statut then return; end if;
  update public.etablissement
     set statut = p_statut, statut_le = now(),
         essai_fin = case when p_statut = 'essai' and (essai_fin is null or essai_fin < now()) then now() + interval '30 days' else essai_fin end
   where id = p_bar;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'statut', left(b.statut || ' → ' || p_statut || case when btrim(coalesce(p_motif, '')) <> '' then ' : ' || btrim(p_motif) else '' end, 300));
end $$;
revoke all on function public.admin_changer_statut(uuid, text, text) from public, anon;
grant execute on function public.admin_changer_statut(uuid, text, text) to authenticated;

create function public.admin_changer_plan(p_bar uuid, p_plan text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare b public.etablissement%rowtype;
begin
  perform public.exiger_fondateur();
  if p_plan is null or p_plan not in ('essentiel', 'premium') then raise exception 'plan_invalide' using errcode = 'P0001'; end if;
  select * into b from public.etablissement where id = p_bar for update;
  if not found then raise exception 'bar_inconnu' using errcode = 'P0001'; end if;
  if b.plan = p_plan then return; end if;
  update public.etablissement set plan = p_plan where id = p_bar;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'plan', b.plan || ' → ' || p_plan);
end $$;
revoke all on function public.admin_changer_plan(uuid, text) from public, anon;
grant execute on function public.admin_changer_plan(uuid, text) to authenticated;

create function public.admin_prolonger_essai(p_bar uuid, p_jours integer) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare b public.etablissement%rowtype;
begin
  perform public.exiger_fondateur();
  if p_jours is null or p_jours not between 1 and 365 then raise exception 'jours_invalide' using errcode = 'P0001'; end if;
  select * into b from public.etablissement where id = p_bar for update;
  if not found then raise exception 'bar_inconnu' using errcode = 'P0001'; end if;
  update public.etablissement set essai_fin = greatest(coalesce(essai_fin, now()), now()) + make_interval(days => p_jours) where id = p_bar;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'essai', '+' || p_jours || ' jours');
end $$;
revoke all on function public.admin_prolonger_essai(uuid, integer) from public, anon;
grant execute on function public.admin_prolonger_essai(uuid, integer) to authenticated;
