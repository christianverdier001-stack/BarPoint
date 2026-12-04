-- Deuxième nettoyage des comptes et bars de test (essais de la mise en service). Même règle que le premier :
-- seulement les comptes « test-barpoint-…@gmail.com » et les bars dont tous les membres sont de tels comptes.
select * from public.nettoyer_donnees_de_test();
