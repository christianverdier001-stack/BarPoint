-- SIMULATION de ce que Supabase fournit déjà (rôles, schéma auth, droits par défaut). Sert UNIQUEMENT aux tests locaux.
-- Ce n'est pas Supabase : les vraies garanties d'authentification (jetons, connexion) ne sont pas testées par ce fichier.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase donne par défaut tous les droits sur tout nouvel objet de « public » : on le reproduit, pour vérifier que la migration les retire.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
