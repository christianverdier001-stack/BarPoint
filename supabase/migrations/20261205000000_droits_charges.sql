-- GÉNÉRÉ par scripts/generer-droits-sql.mjs à partir de src/domaine/droits.js.
-- NE PAS MODIFIER À LA MAIN : changez droits.js, puis relancez « npm run base:generer ».
-- Un geste absent de cette table est REFUSÉ par la base (type_inconnu).
-- gel : 'aucun' | 'cloture' (refusé dès que la soirée est clôturée) | 'sauf_correction' (refusé une fois clôturée, sauf correction ouverte).
-- gel_cle / gel_valeur : si renseignés, le gel ne s'applique que quand charge->>gel_cle = gel_valeur (geste qui touche le tiroir).

insert into public.type_operation (type, serveur_autorise, gel, gel_cle, gel_valeur) values
  ('CHARGE_ANNULER_PAIEMENT', false, 'aucun', null, null),
  ('CHARGE_PAYER', false, 'aucun', null, null),
  ('CHARGE_SAUVER', false, 'aucun', null, null),
  ('CHARGE_SUPPRIMER', false, 'aucun', null, null)
on conflict (type) do update
  set serveur_autorise = excluded.serveur_autorise, gel = excluded.gel, gel_cle = excluded.gel_cle, gel_valeur = excluded.gel_valeur;
