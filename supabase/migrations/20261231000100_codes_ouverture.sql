-- Un bar ne s'ouvre qu'avec un CODE D'OUVERTURE donné par le fondateur (par WhatsApp, un code pour chaque personne).
-- Pourquoi : sans ça, n'importe qui pouvait ouvrir un compte et un bar, donc un mois gratuit, quand il le voulait.
--
-- Comment ça marche :
--  1. le fondateur crée un code dans la console (admin_creer_code_ouverture) et l'envoie à la personne ;
--  2. la personne ouvre son compte (e-mail ou numéro, mot de passe) puis donne le code (utiliser_code_ouverture) : il lui est réservé ;
--  3. creer_etablissement refuse tant que la personne n'a pas de code réservé (code_requis) ; en créant le bar elle « consomme » son code.
-- Un code sert une seule fois, vaut 30 jours, et le fondateur peut l'annuler tant qu'il n'est pas utilisé.
-- Ne touche à aucun bar existant. Être invité dans un bar (code du promoteur) n'a pas besoin de code d'ouverture.

create table public.code_ouverture (
  code             text primary key,                     -- 12 caractères (0-9 A-F), sans tirets
  note             text not null default '',             -- pour qui il est (écrit par le fondateur)
  cree_le          timestamptz not null default now(),
  cree_par         uuid references auth.users(id) on delete set null,
  expire_le        timestamptz not null default now() + interval '30 days',
  annule           boolean not null default false,
  utilise_par      uuid references auth.users(id) on delete set null,
  utilise_le       timestamptz,
  etablissement_id uuid references public.etablissement(id) on delete set null   -- le bar ouvert avec ce code
);
alter table public.code_ouverture enable row level security;
revoke all on public.code_ouverture from public, anon, authenticated;
create index code_ouverture_utilise_par on public.code_ouverture (utilise_par) where utilise_par is not null;

create function public.code_normalise(p_code text) returns text
language sql immutable as $$ select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) $$;

-- « Ce code est-il bon ? » : appelé avant même d'ouvrir le compte, donc ouvert à tous ; ne répond que oui ou non
create function public.code_ouverture_valide(p_code text) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (select 1 from public.code_ouverture c
                  where c.code = public.code_normalise(p_code) and not c.annule and c.utilise_par is null and c.expire_le > now())
$$;
revoke all on function public.code_ouverture_valide(text) from public;
grant execute on function public.code_ouverture_valide(text) to anon, authenticated;

-- La personne (déjà connectée) réserve le code : il ne sert plus à personne d'autre
create function public.utiliser_code_ouverture(p_code text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  c public.code_ouverture%rowtype;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  -- déjà un code réservé et pas encore utilisé pour un bar : on n'en brûle pas un deuxième
  if exists (select 1 from public.code_ouverture where utilise_par = uid and etablissement_id is null) then return; end if;
  select * into c from public.code_ouverture where code = public.code_normalise(p_code) for update;
  if not found then raise exception 'code_inconnu' using errcode = 'P0001'; end if;
  if c.annule then raise exception 'code_annule' using errcode = 'P0001'; end if;
  if c.utilise_par is not null then raise exception 'code_utilise' using errcode = 'P0001'; end if;
  if c.expire_le <= now() then raise exception 'code_expire' using errcode = 'P0001'; end if;
  update public.code_ouverture set utilise_par = uid, utilise_le = now() where code = c.code;
end $$;
revoke all on function public.utiliser_code_ouverture(text) from public, anon;
grant execute on function public.utiliser_code_ouverture(text) to authenticated;

-- Créer un bar : comme avant, plus un code d'ouverture réservé par la personne
create or replace function public.creer_etablissement(p_nom text, p_type text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  eid uuid;
  nom text := btrim(coalesce(p_nom, ''));
  n   int;
  cle text;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if char_length(nom) < 2 or char_length(nom) > 80 then raise exception 'nom_invalide' using errcode = 'P0001'; end if;
  if char_length(coalesce(p_type, '')) > 60 then raise exception 'type_invalide' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select count(*) into n from public.adhesion where utilisateur = uid and role = 'gerant';
  if n >= 1 then raise exception 'un_seul_bar' using errcode = 'P0001'; end if;
  select code into cle from public.code_ouverture where utilise_par = uid and etablissement_id is null order by utilise_le limit 1 for update;
  if cle is null then raise exception 'code_requis' using errcode = 'P0001'; end if;
  insert into public.etablissement (nom, type, cree_par) values (nom, coalesce(p_type, ''), uid) returning id into eid;
  insert into public.adhesion (utilisateur, etablissement_id, role) values (uid, eid, 'gerant');
  insert into public.etat_soiree (etablissement_id) values (eid);
  update public.code_ouverture set etablissement_id = eid where code = cle;
  return eid;
end $$;
revoke all on function public.creer_etablissement(text, text) from public, anon;
grant execute on function public.creer_etablissement(text, text) to authenticated;

-- ---------- La console du fondateur ----------
create function public.admin_creer_code_ouverture(p_note text default '') returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare c text;
begin
  perform public.exiger_fondateur();
  loop
    c := upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 12));
    exit when not exists (select 1 from public.code_ouverture where code = c);
  end loop;
  insert into public.code_ouverture (code, note, cree_par) values (c, left(btrim(coalesce(p_note, '')), 80), auth.uid());
  return c;
end $$;
revoke all on function public.admin_creer_code_ouverture(text) from public, anon;
grant execute on function public.admin_creer_code_ouverture(text) to authenticated;

create function public.admin_codes_ouverture() returns table (code text, note text, cree_le timestamptz, expire_le timestamptz, etat text, utilise_par text, utilise_le timestamptz, bar text)
language plpgsql stable security definer set search_path = public, auth, pg_temp
as $$
begin
  perform public.exiger_fondateur();
  return query
    select c.code, c.note, c.cree_le, c.expire_le,
           case when c.annule then 'annule'
                when c.etablissement_id is not null then 'bar_cree'
                when c.utilise_par is not null then 'utilise'
                when c.expire_le <= now() then 'expire'
                else 'libre' end,
           coalesce(u.email, ''), c.utilise_le, coalesce(e.nom, '')
      from public.code_ouverture c
      left join auth.users u on u.id = c.utilise_par
      left join public.etablissement e on e.id = c.etablissement_id
     order by c.cree_le desc
     limit 300;
end $$;
revoke all on function public.admin_codes_ouverture() from public, anon;
grant execute on function public.admin_codes_ouverture() to authenticated;

create function public.admin_annuler_code_ouverture(p_code text) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare c public.code_ouverture%rowtype;
begin
  perform public.exiger_fondateur();
  select * into c from public.code_ouverture where code = public.code_normalise(p_code) for update;
  if not found then raise exception 'code_inconnu' using errcode = 'P0001'; end if;
  if c.utilise_par is not null then raise exception 'code_utilise' using errcode = 'P0001'; end if;
  update public.code_ouverture set annule = true where code = c.code;
end $$;
revoke all on function public.admin_annuler_code_ouverture(text) from public, anon;
grant execute on function public.admin_annuler_code_ouverture(text) to authenticated;

-- ---------- Le nettoyage des tests supprime aussi les codes de test (note « test-barpoint… ») ----------
create or replace function public.admin_nettoyer_tests() returns table (bars_supprimes integer, comptes_supprimes integer)
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  est_test constant text := '^(test-barpoint-.*@(gmail\.com|example\.com)|2290100[0-9]{6}@tel\.barpoint\.invalid)$';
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

  delete from public.code_ouverture       where note like 'test-barpoint%';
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
