-- Troisième nettoyage : comptes et bars de test créés pendant la vérification du site en ligne.
-- Même règle : seulement les comptes « test-barpoint-…@gmail.com » et les bars dont tous les membres sont de tels comptes.
select * from public.nettoyer_donnees_de_test();
