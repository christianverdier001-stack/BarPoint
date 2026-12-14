-- SIMULATION de ce que Supabase fournit déjà (rôles, schéma auth, droits par défaut). Sert UNIQUEMENT aux tests locaux.
-- Ce n'est pas Supabase : les vraies garanties d'authentification (jetons, connexion) ne sont pas testées par ce fichier.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, encrypted_password text, raw_user_meta_data jsonb default '{}'::jsonb, email_confirmed_at timestamptz, updated_at timestamptz default now());
create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users (id) on delete cascade, provider text not null, provider_id text not null, identity_data jsonb default '{}'::jsonb);
-- Supabase met pgcrypto dans le schéma « extensions »
create schema extensions;
create extension pgcrypto schema extensions;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase donne par défaut tous les droits sur tout nouvel objet de « public » : on le reproduit, pour vérifier que la migration les retire.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
