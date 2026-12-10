-- Le fondateur de BarPoint : le compte avec cette adresse (il doit déjà exister ; sinon rien n'est fait, et rien ne casse).
-- Aucun mot de passe ici : il n'est jamais écrit dans le dépôt.
-- Pour ajouter ou retirer un fondateur plus tard : une nouvelle migration du même genre, ou une requête SQL dans le tableau de bord Supabase.
insert into public.plateforme_admin (utilisateur)
select id from auth.users where lower(email) = 'barpoiint@gmail.com'
on conflict do nothing;
