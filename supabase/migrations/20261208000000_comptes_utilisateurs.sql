-- COMPTES UTILISATEURS : le promoteur (celui qui a créé le bar) invite des personnes (gérant adjoint, caissier...) et règle ce qu'elles peuvent voir et faire.
-- Ne fait qu'AJOUTER : les bars et les comptes existants gardent exactement leurs droits (un « gerant » reste le promoteur, avec tous les droits).
--   role 'gerant'      = le promoteur (créateur du bar) : tout, toujours, y compris gérer les comptes
--   role 'utilisateur' = un compte invité : n'écrit que ce que ses droits permettent, ne reçoit du journal que ce que ses droits permettent
--   role 'serveur'     = ancien rôle, plus proposé (les serveurs n'ont pas de compte) : inchangé
-- Les clés de droits et le droit de chaque geste viennent de src/domaine/droits.js (fichier suivant, généré).

alter table public.adhesion add column nom     text    not null default '' check (length(nom) <= 80);
alter table public.adhesion add column libelle text    not null default '' check (length(libelle) <= 40);
alter table public.adhesion add column droits  text[] not null default '{}';
alter table public.adhesion add column actif   boolean not null default true;   -- false = accès suspendu (rien ne s'efface)

alter table public.adhesion drop constraint adhesion_role_check;
alter table public.adhesion add constraint adhesion_role_check check (role in ('gerant', 'serveur', 'utilisateur'));

alter table public.type_operation add column droit  text;                       -- droit nécessaire pour écrire ce geste
alter table public.type_operation add column secret boolean not null default false; -- ses lignes ne sont envoyées qu'aux comptes qui ont ce droit

-- les clés de droits connues (remplie par le fichier généré)
create table public.droit_connu (cle text primary key);
alter table public.droit_connu enable row level security;
create policy droit_connu_lecture on public.droit_connu for select to authenticated using (true);
revoke all on public.droit_connu from public, anon, authenticated;
grant select on public.droit_connu to authenticated;

-- Un accès suspendu n'est plus un accès : plus de rôle, donc plus rien de lisible ni d'écrivable.
create or replace function public.role_dans(eid uuid) returns text
language sql stable security definer set search_path = public, pg_temp
as $$ select role from public.adhesion where utilisateur = auth.uid() and etablissement_id = eid and actif $$;

-- Cette ligne du journal est-elle lisible par moi ? Promoteur : oui. Compte invité : si elle n'est pas « secrète », ou si j'ai son droit.
create function public.peut_lire(eid uuid, t text) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select case a.role
           when 'gerant' then true
           when 'utilisateur' then coalesce((select (not o.secret) or o.droit = any (a.droits) from public.type_operation o where o.type = t), false)
           else false
         end
    from public.adhesion a
   where a.utilisateur = auth.uid() and a.etablissement_id = eid and a.actif
$$;
revoke all on function public.peut_lire(uuid, text) from public, anon;
grant execute on function public.peut_lire(uuid, text) to authenticated;

-- ---------- Le gardien, avec les droits des comptes invités ----------
create or replace function public.operation_avant_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid  uuid := auth.uid();
  mon_role text;
  mes_droits text[];
  t    public.type_operation%rowtype;
  s    public.etat_soiree%rowtype;
  gele boolean;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;

  select role, droits into mon_role, mes_droits from public.adhesion
   where utilisateur = uid and etablissement_id = new.etablissement_id and actif;
  if mon_role is null then raise exception 'pas_membre' using errcode = '42501'; end if;

  select * into s from public.etat_soiree where etablissement_id = new.etablissement_id for update;
  if not found then raise exception 'bar_sans_soiree' using errcode = 'P0001'; end if;

  if exists (select 1 from public.operation where id = new.id) then
    raise exception 'deja_enregistree' using errcode = '23505';
  end if;

  select * into t from public.type_operation where type = new.type;
  if not found then raise exception 'type_inconnu' using errcode = 'P0001'; end if;

  if mon_role = 'serveur' and not t.serveur_autorise then
    raise exception 'reserve_au_gerant' using errcode = '42501';
  elsif mon_role = 'utilisateur' and (t.droit is null or not (t.droit = any (mes_droits))) then
    raise exception 'droit_manquant' using errcode = '42501';
  end if;

  if s.cloture and t.gel <> 'aucun' then
    gele := (t.gel_cle is null) or (new.charge ->> t.gel_cle) is not distinct from t.gel_valeur;
    if gele and t.gel = 'sauf_correction' and s.correction then gele := false; end if;
    if gele then raise exception 'soiree_cloturee' using errcode = 'P0001'; end if;
  end if;

  if new.type = 'CLOTURER' then
    if s.cloture then raise exception 'deja_cloturee' using errcode = 'P0001'; end if;
    s.cloture := true;
  elsif new.type = 'CORRECTION_OUVRIR' then
    if not s.cloture or s.correction then raise exception 'correction_impossible' using errcode = 'P0001'; end if;
    s.correction := true;
  elsif new.type = 'CORRECTION_FERMER' then
    if not s.correction then raise exception 'pas_de_correction' using errcode = 'P0001'; end if;
    s.correction := false;
  elsif new.type = 'NOUVELLE_JOURNEE' then
    s.cloture := false;
    s.correction := false;
  end if;
  update public.etat_soiree
     set cloture = s.cloture, correction = s.correction, maj_le = now()
   where etablissement_id = new.etablissement_id;

  new.cree_par := uid;
  new.cree_le  := now();
  new.seq      := nextval('public.operation_seq');
  return new;
end $$;

-- ---------- Lecture : le promoteur lit tout ; un compte invité lit le bar sauf les lignes secrètes qu'il n'a pas le droit de voir ----------
drop policy etat_soiree_lecture on public.etat_soiree;
create policy etat_soiree_lecture on public.etat_soiree for select to authenticated
  using ((select public.role_dans(etablissement_id)) in ('gerant', 'utilisateur'));

drop policy operation_lecture on public.operation;
create policy operation_lecture on public.operation for select to authenticated
  using ((select public.role_dans(etablissement_id)) = 'gerant'
         or ((select public.role_dans(etablissement_id)) = 'utilisateur' and public.peut_lire(etablissement_id, type)));

-- ---------- Invitations ----------
create table public.invitation (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  etablissement_id uuid not null references public.etablissement (id) on delete restrict,
  nom              text not null check (length(btrim(nom)) between 1 and 80),
  libelle          text not null check (length(btrim(libelle)) between 1 and 40),
  droits           text[] not null,
  email            text not null default '' check (length(email) <= 200),   -- si renseigné : seule cette adresse peut accepter
  telephone        text not null default '' check (length(telephone) <= 30),
  cree_par         uuid not null references auth.users (id) on delete restrict,
  cree_le          timestamptz not null default now(),
  expire_le        timestamptz not null default now() + interval '7 days',
  utilisee_par     uuid references auth.users (id) on delete restrict,
  utilisee_le      timestamptz,
  annulee          boolean not null default false
);
alter table public.invitation enable row level security;
create policy invitation_lecture on public.invitation for select to authenticated
  using ((select public.role_dans(etablissement_id)) = 'gerant');
revoke all on public.invitation from public, anon, authenticated;
grant select on public.invitation to authenticated;

create function public.inviter(p_etablissement uuid, p_nom text, p_libelle text, p_droits text[], p_email text default '', p_telephone text default '')
returns text
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  n int;
  c text;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  if public.role_dans(p_etablissement) is distinct from 'gerant' then raise exception 'reserve_au_promoteur' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_nom, ''))) not between 1 and 80 then raise exception 'nom_invalide' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_libelle, ''))) not between 1 and 40 then raise exception 'libelle_invalide' using errcode = 'P0001'; end if;
  p_droits := coalesce(p_droits, '{}');
  if exists (select 1 from unnest(p_droits) d where d not in (select cle from public.droit_connu)) then raise exception 'droit_inconnu' using errcode = 'P0001'; end if;
  select count(*) into n from public.invitation where etablissement_id = p_etablissement and utilisee_par is null and not annulee and expire_le > now();
  if n >= 20 then raise exception 'trop_d_invitations' using errcode = 'P0001'; end if;
  select count(*) into n from public.adhesion where etablissement_id = p_etablissement;
  if n >= 25 then raise exception 'trop_de_comptes' using errcode = 'P0001'; end if;
  loop
    c := upper(substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 12));
    exit when not exists (select 1 from public.invitation where code = c);
  end loop;
  insert into public.invitation (code, etablissement_id, nom, libelle, droits, email, telephone, cree_par)
  values (c, p_etablissement, btrim(p_nom), btrim(p_libelle), p_droits, lower(btrim(coalesce(p_email, ''))), btrim(coalesce(p_telephone, '')), uid);
  return c;
end $$;

-- La personne invitée a son propre compte (e-mail et mot de passe qu'elle choisit) ; ce code la fait entrer dans le bar avec les droits prévus.
create function public.accepter_invitation(p_code text) returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  inv public.invitation%rowtype;
  mon_mail text;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  select * into inv from public.invitation where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) for update;
  if not found then raise exception 'invitation_inconnue' using errcode = 'P0001'; end if;
  if inv.annulee then raise exception 'invitation_annulee' using errcode = 'P0001'; end if;
  if inv.utilisee_par is not null then raise exception 'invitation_utilisee' using errcode = 'P0001'; end if;
  if inv.expire_le <= now() then raise exception 'invitation_expiree' using errcode = 'P0001'; end if;
  select lower(email) into mon_mail from auth.users where id = uid;
  if inv.email <> '' and inv.email is distinct from mon_mail then raise exception 'invitation_autre_adresse' using errcode = '42501'; end if;
  if exists (select 1 from public.adhesion where utilisateur = uid and etablissement_id = inv.etablissement_id) then raise exception 'deja_membre' using errcode = 'P0001'; end if;
  insert into public.adhesion (utilisateur, etablissement_id, role, nom, libelle, droits)
  values (uid, inv.etablissement_id, 'utilisateur', inv.nom, inv.libelle, inv.droits);
  update public.invitation set utilisee_par = uid, utilisee_le = now() where id = inv.id;
  return inv.etablissement_id;
end $$;

create function public.annuler_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
declare inv public.invitation%rowtype;
begin
  select * into inv from public.invitation where id = p_id;
  if not found or public.role_dans(inv.etablissement_id) is distinct from 'gerant' then raise exception 'reserve_au_promoteur' using errcode = '42501'; end if;
  update public.invitation set annulee = true where id = p_id and utilisee_par is null;
end $$;

-- Changer le nom affiché, le rôle, les droits, ou suspendre / rétablir un compte invité. Le promoteur ne se touche pas lui-même.
create function public.definir_acces(p_etablissement uuid, p_utilisateur uuid, p_libelle text, p_droits text[], p_actif boolean) returns void
language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if public.role_dans(p_etablissement) is distinct from 'gerant' then raise exception 'reserve_au_promoteur' using errcode = '42501'; end if;
  p_droits := coalesce(p_droits, '{}');
  if exists (select 1 from unnest(p_droits) d where d not in (select cle from public.droit_connu)) then raise exception 'droit_inconnu' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_libelle, ''))) not between 1 and 40 then raise exception 'libelle_invalide' using errcode = 'P0001'; end if;
  update public.adhesion set libelle = btrim(p_libelle), droits = p_droits, actif = coalesce(p_actif, true)
   where etablissement_id = p_etablissement and utilisateur = p_utilisateur and role = 'utilisateur';
  if not found then raise exception 'compte_introuvable' using errcode = 'P0001'; end if;
end $$;

-- La liste des comptes du bar, avec leur adresse e-mail (que seul le promoteur peut lire).
create function public.liste_comptes(p_etablissement uuid)
returns table (utilisateur uuid, role text, nom text, libelle text, droits text[], actif boolean, email text, cree_le timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
  if public.role_dans(p_etablissement) is distinct from 'gerant' then raise exception 'reserve_au_promoteur' using errcode = '42501'; end if;
  return query
    select a.utilisateur, a.role, a.nom, a.libelle, a.droits, a.actif, u.email::text, a.cree_le
      from public.adhesion a join auth.users u on u.id = a.utilisateur
     where a.etablissement_id = p_etablissement
     order by (a.role = 'gerant') desc, a.cree_le;
end $$;

revoke all on function public.inviter(uuid, text, text, text[], text, text) from public, anon;
revoke all on function public.accepter_invitation(text) from public, anon;
revoke all on function public.annuler_invitation(uuid) from public, anon;
revoke all on function public.definir_acces(uuid, uuid, text, text[], boolean) from public, anon;
revoke all on function public.liste_comptes(uuid) from public, anon;
grant execute on function public.inviter(uuid, text, text, text[], text, text) to authenticated;
grant execute on function public.accepter_invitation(text) to authenticated;
grant execute on function public.annuler_invitation(uuid) to authenticated;
grant execute on function public.definir_acces(uuid, uuid, text, text[], boolean) to authenticated;
grant execute on function public.liste_comptes(uuid) to authenticated;
