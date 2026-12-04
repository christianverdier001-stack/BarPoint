-- BarPoint : base de données (Supabase / PostgreSQL), phase 2.
--
-- PRINCIPE. Les règles du bar (prise, encaissement, clôture, ardoise...) vivent dans UN seul endroit, testé : le réducteur de
-- src/domaine/. La base ne les recopie pas (deux copies finissent toujours par se contredire). Elle garde un JOURNAL
-- D'OPÉRATIONS, jamais modifié, jamais effacé, et elle applique elle-même ce qui ne doit pas dépendre de l'écran :
--   1. qui est membre de quel bar, avec quel rôle (règles RLS par établissement) ;
--   2. qui a le droit d'écrire quel geste (table type_operation, générée depuis src/domaine/droits.js) ;
--   3. rien ne s'écrit dans une soirée clôturée, sauf correction ouverte par le gérant ;
--   4. une opération n'est enregistrée qu'une fois (son identifiant est unique) ;
--   5. aucune opération ne se modifie ni ne s'efface, même pour un administrateur de l'API.
-- L'état d'un bar = on rejoue son journal dans le même réducteur (même résultat que sur le téléphone, vérifié par test).
--
-- CE QUE CETTE BASE NE FAIT PAS (voir docs/phase2-rapport.md) : elle ne revérifie pas le contenu des opérations (montants,
-- quantités : c'est le réducteur), elle n'a pas les ~25 tables détaillées du plan (le journal en tient lieu), et le rôle
-- « serveur » ne peut rien lire (une lecture filtrée par rôle reste à concevoir).

-- ---------- Tables ----------

create table public.etablissement (
  id        uuid primary key default gen_random_uuid(),
  nom       text not null check (length(btrim(nom)) between 1 and 80),
  type      text not null default '' check (length(type) <= 40),
  fuseau    text not null default 'Africa/Porto-Novo',
  devise    text not null default 'XOF' check (devise = 'XOF'),
  cree_par  uuid not null references auth.users (id) on delete restrict,
  cree_le   timestamptz not null default now()
);

create table public.adhesion (
  utilisateur       uuid not null references auth.users (id) on delete restrict,
  etablissement_id  uuid not null references public.etablissement (id) on delete restrict,
  role              text not null check (role in ('gerant', 'serveur')),
  cree_le           timestamptz not null default now(),
  primary key (utilisateur, etablissement_id)
);

-- Les gestes connus, qui peut les écrire, et dans quels cas ils sont gelés après clôture. Remplie par 20261203000100_droits.sql.
create table public.type_operation (
  type              text primary key,
  serveur_autorise  boolean not null,
  gel               text not null check (gel in ('aucun', 'cloture', 'sauf_correction')),
  gel_cle           text,
  gel_valeur        text,
  check ((gel_cle is null) = (gel_valeur is null))
);

-- L'état de la soirée de chaque bar, tenu par la base (jamais par le client) : clôturée ? correction ouverte ?
create table public.etat_soiree (
  etablissement_id  uuid primary key references public.etablissement (id) on delete restrict,
  cloture           boolean not null default false,
  correction        boolean not null default false,
  maj_le            timestamptz not null default now()
);

create sequence public.operation_seq;

create table public.operation (
  id                uuid primary key,                         -- identifiant créé sur l'appareil : c'est aussi l'anti-doublon
  etablissement_id  uuid not null references public.etablissement (id) on delete restrict,
  seq               bigint not null unique,                   -- ordre de validation par la base (posé par le trigger, sous verrou)
  type              text not null references public.type_operation (type),
  charge            jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(charge) = 'object' and octet_length(charge::text) <= 200000),
  saisi_le          timestamptz not null,                     -- horloge de l'appareil (information)
  cree_le           timestamptz not null default now(),       -- horloge de la base (référence)
  cree_par          uuid not null default auth.uid()
);
create index operation_etablissement_seq on public.operation (etablissement_id, seq);

-- ---------- Rôle de l'utilisateur dans un bar ----------

create function public.role_dans(eid uuid) returns text
language sql stable security definer set search_path = public, pg_temp
as $$ select role from public.adhesion where utilisateur = auth.uid() and etablissement_id = eid $$;

-- ---------- Le gardien : tout ce qui entre dans le journal passe par là ----------

create function public.operation_avant_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid  uuid := auth.uid();
  mon_role text;
  t    public.type_operation%rowtype;
  s    public.etat_soiree%rowtype;
  gele boolean;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;

  select role into mon_role from public.adhesion
   where utilisateur = uid and etablissement_id = new.etablissement_id;
  if mon_role is null then raise exception 'pas_membre' using errcode = '42501'; end if;

  -- Verrou : une seule écriture à la fois par bar. L'ordre du journal est donc l'ordre de validation.
  select * into s from public.etat_soiree where etablissement_id = new.etablissement_id for update;
  if not found then raise exception 'bar_sans_soiree' using errcode = 'P0001'; end if;

  -- Même opération reçue deux fois (nouvel essai réseau, deux téléphones) : une seule est gardée.
  if exists (select 1 from public.operation where id = new.id) then
    raise exception 'deja_enregistree' using errcode = '23505';
  end if;

  select * into t from public.type_operation where type = new.type;
  if not found then raise exception 'type_inconnu' using errcode = 'P0001'; end if;

  if mon_role <> 'gerant' and not t.serveur_autorise then
    raise exception 'reserve_au_gerant' using errcode = '42501';
  end if;

  -- Soirée clôturée : plus rien n'entre, sauf correction ouverte par le gérant.
  if s.cloture and t.gel <> 'aucun' then
    gele := (t.gel_cle is null) or (new.charge ->> t.gel_cle) is not distinct from t.gel_valeur;
    if gele and t.gel = 'sauf_correction' and s.correction then gele := false; end if;
    if gele then raise exception 'soiree_cloturee' using errcode = 'P0001'; end if;
  end if;

  -- Ce qui change l'état de la soirée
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
  new.seq      := nextval('public.operation_seq');   -- posé APRÈS le verrou : ordre de numéro = ordre de validation
  return new;
end $$;

create trigger operation_gardien before insert on public.operation
  for each row execute function public.operation_avant_insert();

-- ---------- Rien ne se modifie, rien ne s'efface ----------

create function public.refuser_modification() returns trigger
language plpgsql as $$
begin
  raise exception 'immuable' using errcode = '42501', detail = 'Le journal des opérations ne se modifie pas et ne s''efface pas.';
end $$;

create trigger operation_immuable before update or delete on public.operation
  for each row execute function public.refuser_modification();
create trigger operation_sans_vidage before truncate on public.operation
  for each statement execute function public.refuser_modification();
create trigger etablissement_sans_suppression before delete on public.etablissement
  for each row execute function public.refuser_modification();
create trigger adhesion_sans_suppression before delete on public.adhesion
  for each row execute function public.refuser_modification();

-- ---------- Créer un bar : le seul moyen, et on en devient le gérant ----------

create function public.creer_etablissement(p_nom text, p_type text default '') returns uuid
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  uid uuid := auth.uid();
  eid uuid;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  insert into public.etablissement (nom, type, cree_par) values (btrim(p_nom), coalesce(p_type, ''), uid) returning id into eid;
  insert into public.adhesion (utilisateur, etablissement_id, role) values (uid, eid, 'gerant');
  insert into public.etat_soiree (etablissement_id) values (eid);
  return eid;
end $$;

-- ---------- Règles d'accès (RLS) : un bar ne voit jamais un autre bar ----------

alter table public.etablissement   enable row level security;
alter table public.adhesion        enable row level security;
alter table public.type_operation  enable row level security;
alter table public.etat_soiree     enable row level security;
alter table public.operation       enable row level security;

create policy etablissement_lecture on public.etablissement for select to authenticated
  using ((select public.role_dans(id)) is not null);

create policy adhesion_lecture on public.adhesion for select to authenticated
  using (utilisateur = (select auth.uid()) or (select public.role_dans(etablissement_id)) = 'gerant');

create policy type_operation_lecture on public.type_operation for select to authenticated using (true);

create policy etat_soiree_lecture on public.etat_soiree for select to authenticated
  using ((select public.role_dans(etablissement_id)) = 'gerant');

-- V1 : seul le gérant relit le journal (il contient les prix d'achat, les salaires, la caisse).
create policy operation_lecture on public.operation for select to authenticated
  using ((select public.role_dans(etablissement_id)) = 'gerant');

create policy operation_ecriture on public.operation for insert to authenticated
  with check ((select public.role_dans(etablissement_id)) is not null);

-- ---------- Droits sur les tables (Supabase en donne beaucoup par défaut : on retire tout, puis on rend le strict nécessaire) ----------

revoke all on public.etablissement, public.adhesion, public.type_operation, public.etat_soiree, public.operation from public, anon, authenticated;
revoke all on sequence public.operation_seq from public, anon, authenticated;

grant select on public.etablissement, public.adhesion, public.type_operation, public.etat_soiree, public.operation to authenticated;
-- le client ne choisit ni le numéro d'ordre, ni l'auteur, ni l'heure de la base
grant insert (id, etablissement_id, type, charge, saisi_le) on public.operation to authenticated;

revoke all on function public.role_dans(uuid) from public, anon;
grant execute on function public.role_dans(uuid) to authenticated;
revoke all on function public.creer_etablissement(text, text) from public, anon;
grant execute on function public.creer_etablissement(text, text) to authenticated;
revoke all on function public.operation_avant_insert() from public, anon, authenticated;
revoke all on function public.refuser_modification() from public, anon, authenticated;
