# BarPoint, phase 2 : la base de données (rapport)

Objectif : avoir une vraie base PostgreSQL qui garde les données du bar, qui refuse ce qu'un serveur n'a pas le droit de faire, et dont on retrouve exactement l'état en la relisant. Tout est testé sur un PostgreSQL 16 local jetable. Rien n'est testé sur un vrai projet Supabase.

## Ce qui a été fait
- `supabase/migrations/20261203000000_base.sql` : tables, règles d'accès (RLS), gardien (trigger), journal non modifiable, droits des comptes, fonction `creer_etablissement`.
- `supabase/migrations/20261203000100_droits.sql` : table des 54 gestes gardés, **générée** depuis `src/domaine/droits.js` (`npm run base:generer`, vérifiée par `npm run base:verifier`). Une seule source de vérité : le code, pas deux listes à tenir d'accord à la main.
- `src/domaine/droits.js` et `src/domaine/journal.js` : qui peut faire quoi, et comment un geste devient une ligne du journal (et inversement).
- `src/donnees/depotSupabase.js` : l'adaptateur (lecture page par page, envoi, doublons, coupure réseau, erreurs lisibles).
- `PRISE` est maintenant autonome : elle emporte son panier, son serveur et sa table, au lieu de les lire dans l'écran.
- Règle D6 : plus de vente sans stock (déjà faite, comptée ici car les tests de base la reprennent).

## Le choix de conception que je dois te signaler
J'ai fait un **journal d'opérations** (une table `operation` où on ne fait qu'ajouter), pas des tables normalisées (une table pour les ventes, une pour les produits, etc.). L'état d'un bar = on rejoue le journal avec le même code que sur le téléphone.
- Avantage : un seul code de règles, impossible que le téléphone et la base disent deux choses différentes, historique complet, retour en arrière facile.
- Prix à payer : on ne peut pas faire de requête SQL du genre « total des ventes du mois » directement dans la base. Pour ça, il faudra des vues ou des tables de résumé plus tard.
- Ça s'écarte de ce que le brief laissait entendre. Si tu tiens aux tables classiques, il faut me le dire maintenant, après ce sera plus cher à changer.

## Preuves (lancées, résultats observés)
- **Droits et règles de la base : 32/32** (base-droits). Serveur : il ne peut envoyer que prise, encaissement, retour, et il ne lit rien du journal. Sans compte : rien. Compte d'un autre bar : rien. Doublons, soirée clôturée qui ne bouge plus (sauf mode correction), 50 prises simultanées pendant une clôture, journal impossible à modifier ou à vider, même avec la clé « service ».
- **Test différentiel réducteur / base : 7/7.** 24 simulations (6 955 gestes envoyés, 6 845 acceptés, 110 refus « soirée clôturée » vérifiés, 93 soirées clôturées dont 27 corrigées). Une exécution plus longue à 60 simulations : 17 268 gestes, 60/60. Dans chaque simulation : aucun faux refus, relire le journal et le rejouer redonne EXACTEMENT l'état en direct, les mois recalculés = somme des soirées, tout renvoyer une 2e fois n'ajoute rien.
- **Adaptateur : 16/16.** Rechargement de page en pleine soirée, deuxième téléphone, même ligne envoyée 3 fois, réseau coupé puis rétabli avec renvoi, journal de 2 350 opérations lu en 3 pages (la limite de 1 000 lignes par requête ne fait rien perdre), compte serveur qui essaie d'ouvrir le bar (erreur claire, pas un bar vide).
- **Les tests savent échouer** (sabotage de copies) :
  - base : 13 sabotages sur 15 détectés. Les 2 non détectés seuls (RLS d'écriture ouverte, ou contrôle de membre du gardien retiré) sont deux couches qui font le même travail : en casser une ne change rien de visible, car l'autre bloque. Les casser **ensemble** est détecté. C'est voulu (double sécurité), mais ça veut dire que ces deux tests ne prouvent pas chaque couche séparément.
  - adaptateur : 6/6 détectés (pagination, sonde du rôle, doublon, coupure réseau, tri, panier de la prise).
- **Domaine : 86/86 scénarios** et 5 simulations, 0 violation. Navigateur : mode réel 27/27, démo 7/7, règle du stock 5/5, alerte stockage plein OK.

## Un défaut de mes tests, découvert et corrigé
Après la règle D6 (pas de vente sans stock), deux scripts de la suite (`repro.mjs`, `stale.mjs`) plantaient. `lancer.sh` s'arrêtait dessus sans bruit, et comme je ne filtrais que les mots RÉSUMÉ et ECHEC, je ne l'ai pas vu. Je l'ai trouvé en phase 2. Ils sont corrigés (du stock est ajouté et ils contiennent de vrais contrôles). Entre les deux, ce que je t'ai annoncé « vert » pour la phase 1 ne couvrait pas ces deux cas.

## Ce qui n'est PAS fait
- **Pas testé sur un vrai Supabase.** Le client des tests imite supabase-js (même forme d'appels, limite de 1 000 lignes, erreurs) sur un vrai PostgreSQL, mais ce n'est ni PostgREST, ni la vraie authentification, ni la vraie bibliothèque. Le format exact des erreurs HTTP et les en-têtes ne sont pas vérifiés.
- **Pas branché dans l'application.** Les écrans utilisent toujours le téléphone seul. Il manque : écran de connexion, installation de supabase-js, `StoreProvider` asynchrone (appliquer tout de suite sur le téléphone, envoyer, et se recaler sur la base en cas de refus), file d'attente et états visibles « envoyé / en attente » (F6, F7, prévus en phase 3, à tester sur un vrai Android).
- **V1 : seul le gérant lit le journal.** Un serveur n'ouvre pas le bar sur son téléphone pour l'instant (il reçoit un message clair). Il faudra une lecture filtrée pour lui.
- **Journal long** : il se relit en entier à chaque ouverture. Correct jusqu'à quelques milliers d'opérations (2 350 testées), mais il faudra des instantanés (snapshots) pour un bar qui tourne depuis des mois.
- **Décisions encore ouvertes** : D5 (base du bénéfice à valider avec un vrai gérant), D13 (numéro WhatsApp du formulaire), D14 (heure de coupure automatique, 6 h par défaut), D15 (région d'hébergement et budget : pas étudiés).
- Pas de dépôt git ni de déploiement Vercel.

## Pour passer au vrai Supabase
1. Tu crées un projet Supabase (région à choisir, voir D15).
2. On joue les 2 migrations (`supabase db push`).
3. Les clés ne passent jamais par le chat : je les demande par le formulaire sécurisé de l'environnement, et seule la clé publique (anon) va dans l'application. La clé `service_role` ne va jamais dans le code.
4. Je relance les mêmes tests contre ce projet, avec la vraie bibliothèque.

## Ajouts après la phase 2 (3 décembre)
- **D13 fait sans base** : le formulaire « Je veux BarPoint » ouvre WhatsApp avec le message déjà écrit (nom du bar, numéro saisi) vers le numéro du gérant. L'ancien texte « C'est noté, on te rappelle » promettait un envoi qui n'existait pas : il est remplacé par « Appuie sur Envoyer dans WhatsApp, tant que tu ne l'as pas fait, on ne reçoit rien », avec un lien de secours. Le numéro est dans `src/config.js` : il est visible par quiconque ouvre l'application, comme n'importe quel lien WhatsApp. Test `ui-offre.js` : 7/7, et il échoue bien quand on change un chiffre du numéro. **Non vérifié** : que WhatsApp accepte le format indicatif 229 + numéro à 10 chiffres sur un vrai téléphone (le Bénin est passé à 10 chiffres en 2024). À tester en appuyant sur le bouton.
- **D14** : 6 h du matin, confirmé (pas encore codé : la coupure automatique n'existe pas dans l'application).
- **Une trouvaille sur le mode fichier local (`file://`)** : mes tests navigateur échouaient parfois (1 fois sur 4, puis 5 sur 14 avec mesures). La sauvegarde du téléphone était bien écrite juste avant le rechargement de la page, et absente juste après, sans qu'aucun code ne l'efface (j'ai espionné les suppressions). En servant la même application par HTTP : 20 essais sur 20 sans perte. Donc, dans Chromium de test, ouvrir `BarPoint.html` comme un fichier perd parfois les données au rechargement ; en HTTP non. Les tests tournent désormais en HTTP (`lancer-ui.sh`). **Pas testé sur un vrai Android** : je ne sais pas si Chrome mobile se comporte pareil avec un fichier local. Si oui, ça expliquerait des pertes de données chez quelqu'un qui ouvre le fichier au lieu d'un lien https. La cause de ta perte avec Netlify reste inconnue : Netlify sert en https, donc ce n'est probablement pas ça.
