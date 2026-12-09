-- GÉNÉRÉ par scripts/generer-droits-sql.mjs à partir de src/domaine/droits.js (DROIT_DU_GESTE, DROITS_SECRETS).
-- NE PAS MODIFIER À LA MAIN : changez droits.js, puis relancez « npm run base:generer ».
-- droit  : la clé du droit qu'un compte utilisateur doit avoir pour écrire ce geste (le promoteur les a tous).
-- secret : les lignes de ce geste ne sont pas envoyées aux comptes qui n'ont pas ce droit.

update public.type_operation as t set droit = v.droit, secret = v.secret
from (values
  ('CAISSE_CLOTURER', 'tiroir', true),
  ('CAISSE_ROUVRIR', 'parametres', false)
) as v (type, droit, secret)
where t.type = v.type;

insert into public.droit_connu (cle) values
  ('caisse'),
  ('equipe'),
  ('stock'),
  ('ardoise'),
  ('momo'),
  ('point'),
  ('carte'),
  ('parametres'),
  ('benefice'),
  ('tiroir'),
  ('fournisseurs'),
  ('personnel'),
  ('charges'),
  ('sa_caisse')
on conflict (cle) do nothing;
