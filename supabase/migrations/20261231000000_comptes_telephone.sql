-- COMPTES AVEC UN NUMÉRO DE TÉLÉPHONE (sans e-mail), version gratuite : pas de SMS.
-- L'app fabrique, à partir du numéro, une adresse que personne ne peut recevoir (« 2290197201909@tel.barpoint.invalid ») : pour la base, c'est un
-- compte comme les autres, mot de passe compris. ADDITIF : aucune table existante ne change, les comptes e-mail ne sont pas touchés.
--
-- Ce que ça ne fait PAS : vérifier que le numéro est bien celui de la personne (il faudrait un SMS, payant). Ce qui protège le compte, c'est le mot de passe.
-- Ce qu'on ajoute pour ne pas enfermer quelqu'un dehors :
--   1. lier_email : la personne ajoute une vraie adresse e-mail (Paramètres). Elle devient l'adresse du compte ; « mot de passe oublié » marche alors par e-mail.
--      (On passe par la base : la méthode d'origine de Supabase envoie un message de confirmation à l'ANCIENNE adresse, qui n'existe pas, donc elle échoue.)
--   2. telephone_a_email : à la connexion avec le numéro, l'app peut dire « ce numéro est lié à une adresse e-mail, connecte-toi avec elle ».
--   3. admin_remettre_mot_de_passe : le fondateur remet un mot de passe provisoire au promoteur qui a tout perdu (il vérifie d'abord par WhatsApp).
-- Et les comptes de TEST par numéro (« 2290100xxxxxx », un numéro qui ne peut pas exister : les anciens numéros béninois ne commençaient jamais par 0)
-- sont nettoyés comme les autres et laissés hors de la règle « un seul mois gratuit ».

-- ---------- Les numéros dont le compte a reçu une vraie adresse e-mail ----------
create table public.compte_telephone (
  telephone   text primary key,                                   -- indicatif + numéro, que des chiffres
  utilisateur uuid not null unique references auth.users (id) on delete cascade,
  lie_le      timestamptz not null default now()
);
alter table public.compte_telephone enable row level security;
revoke all on public.compte_telephone from public, anon, authenticated;

-- ---------- Ajouter une vraie adresse e-mail à un compte « numéro » ----------
create function public.lier_email(p_email text) returns void
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  actuel text;
  nouveau text := lower(btrim(coalesce(p_email, '')));
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  select email into actuel from auth.users where id = uid;
  if actuel is null or actuel !~* '^[0-9]{8,16}@tel\.barpoint\.invalid$' then
    raise exception 'compte_avec_email' using errcode = 'P0001';     -- ce compte a déjà une vraie adresse
  end if;
  if length(nouveau) > 254 or nouveau !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' or nouveau ~* '@tel\.barpoint\.invalid$' then
    raise exception 'email_invalide' using errcode = 'P0001';
  end if;
  if exists (select 1 from auth.users where lower(email) = nouveau and id <> uid) then
    raise exception 'email_deja_utilise' using errcode = 'P0001';
  end if;

  insert into public.compte_telephone (telephone, utilisateur) values (split_part(actuel, '@', 1), uid) on conflict do nothing;
  update auth.users
     set email = nouveau,
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('telephone', split_part(actuel, '@', 1)),
         updated_at = now()
   where id = uid;
  update auth.identities
     set provider_id = nouveau,
         identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', nouveau)
   where user_id = uid and provider = 'email';
end $$;
revoke all on function public.lier_email(text) from public, anon;
grant execute on function public.lier_email(text) to authenticated;

-- ---------- Se tromper d'adresse : on revient au numéro (le mot de passe ne change pas) ----------
-- Sert quand le code envoyé à l'adresse ajoutée n'arrive pas (faute de frappe) : sans ça, le compte ne s'ouvrirait plus ni avec le numéro ni avec la bonne adresse.
create function public.delier_email() returns void
language plpgsql security definer set search_path = public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  tel text;
  pseudo text;
begin
  if uid is null then raise exception 'non_authentifie' using errcode = '42501'; end if;
  select telephone into tel from public.compte_telephone where utilisateur = uid;
  if not found then raise exception 'non_lie' using errcode = 'P0001'; end if;
  pseudo := tel || '@tel.barpoint.invalid';
  if exists (select 1 from auth.users where lower(email) = pseudo and id <> uid) then raise exception 'numero_pris' using errcode = 'P0001'; end if;
  update auth.users
     set email = pseudo,
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'telephone' - 'email_verifie',
         updated_at = now()
   where id = uid;
  update auth.identities
     set provider_id = pseudo,
         identity_data = coalesce(identity_data, '{}'::jsonb) || jsonb_build_object('email', pseudo)
   where user_id = uid and provider = 'email';
  delete from public.compte_telephone where utilisateur = uid;
end $$;
revoke all on function public.delier_email() from public, anon;
grant execute on function public.delier_email() to authenticated;

-- ---------- « Ce numéro est lié à une adresse e-mail » (appelé avant la connexion, donc ouvert à tous ; ne renvoie qu'oui ou non, jamais l'adresse) ----------
create function public.telephone_a_email(p_telephone text) returns boolean
language sql stable security definer set search_path = public, pg_temp
as $$
  select exists (select 1 from public.compte_telephone where telephone = regexp_replace(coalesce(p_telephone, ''), '[^0-9]', '', 'g'))
$$;
revoke all on function public.telephone_a_email(text) from public;
grant execute on function public.telephone_a_email(text) to anon, authenticated;

-- ---------- Le fondateur remet un mot de passe provisoire au promoteur d'un bar ----------
create function public.admin_remettre_mot_de_passe(p_bar uuid, p_mdp text) returns void
language plpgsql security definer set search_path = public, auth, extensions, pg_temp
as $$
declare
  b public.etablissement%rowtype;
begin
  perform public.exiger_fondateur();
  if p_mdp is null or char_length(p_mdp) < 6 or char_length(p_mdp) > 72 then raise exception 'mot_de_passe_invalide' using errcode = 'P0001'; end if;
  select * into b from public.etablissement where id = p_bar;
  if not found then raise exception 'bar_introuvable' using errcode = 'P0002'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_mdp, extensions.gen_salt('bf')), updated_at = now() where id = b.cree_par;
  insert into public.journal_plateforme (acteur, etablissement_id, nom_bar, action, detail)
  values (auth.uid(), b.id, b.nom, 'mot_de_passe', 'mot de passe provisoire remis au promoteur');
end $$;
revoke all on function public.admin_remettre_mot_de_passe(uuid, text) from public, anon;
grant execute on function public.admin_remettre_mot_de_passe(uuid, text) to authenticated;

-- ---------- Comptes de test par numéro : hors de la règle « un seul mois gratuit » ----------
create or replace function public.etablissement_empreinte() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  courriel text;
begin
  begin
    select u.email into courriel from auth.users u where u.id = new.cree_par;
    if lower(coalesce(courriel, '')) like 'test-barpoint-%@gmail.com' or lower(coalesce(courriel, '')) ~ '^2290100[0-9]{6}@tel\.barpoint\.invalid$' then return new; end if;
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

-- ---------- Le nettoyage des tests connaît aussi ces comptes ----------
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
