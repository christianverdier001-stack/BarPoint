-- Les bars créés avant la console du fondateur ont reçu le statut « actif » sans date de fin : ils n'auraient jamais expiré.
-- La règle de BarPoint est : un mois gratuit à partir de la création du bar. Ils passent donc en « essai », avec pour fin
-- leur date de création + 30 jours. Aucun bar récent n'est coupé : seuls des bars de plus de 30 jours le seraient, et il n'y en a pas.
-- Ne touche JAMAIS :
--   - un bar dont le statut a déjà été décidé à la main (il a une ligne « statut » dans le journal de la plateforme) ;
--   - un bar qui a déjà une date de fin d'essai ;
--   - un bar suspendu ou résilié.
-- Rejouable sans effet : après une première exécution, plus aucun bar ne correspond.
update public.etablissement e
   set statut = 'essai', essai_fin = e.cree_le + interval '30 days', statut_le = now()
 where e.statut = 'actif'
   and e.essai_fin is null
   and not exists (select 1 from public.journal_plateforme j where j.etablissement_id = e.id and j.action = 'statut');
