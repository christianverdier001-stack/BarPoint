-- Nettoyage UNIQUE des comptes et bars de test créés pendant la mise au point (emails « test-barpoint-…@gmail.com »).
-- Ne touche jamais un bar qui a au moins un membre qui n'est pas un compte de test (voir la fonction, migration précédente).
select * from public.nettoyer_donnees_de_test();
