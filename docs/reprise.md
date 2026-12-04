# Où on en est (note de reprise)

## Fait
- Application, base de données et tests dans ce dépôt (voir `README.md`, `docs/phase2-rapport.md`).
- Les deux migrations de `supabase/migrations/` sont **jouées sur le vrai projet Supabase** par l'intégration GitHub : elles figurent dans `supabase_migrations.schema_migrations` (`base`, `droits`). La table des droits contient 54 gestes. Vérifié par le propriétaire du projet.
- Droits sur les tables vérifiés dans le vrai projet : le rôle `authenticated` a `SELECT` sur `etablissement` et `operation`.
- « Confirm email » est désactivé dans Supabase (pour les essais seulement : à réactiver avant de vrais gérants).

## Test réel contre le vrai projet : 13 sur 13 (4 décembre 2026)
`tests/lancer-reel.sh`, avec la vraie bibliothèque supabase-js et la vraie authentification :
- visiteur sans compte refusé (lecture et écriture) ;
- inscription de deux comptes, création d'un bar par le gérant ;
- 120 gestes d'une soirée simulée envoyés (118 acceptés, 2 refus attendus pour « soirée clôturée », 0 faux refus) ;
- le journal relu est identique : mêmes lignes, même ordre, même contenu, et l'état reconstruit est le bon ;
- renvoyer une opération déjà enregistrée n'ajoute rien ;
- même le gérant ne peut ni modifier ni effacer le journal ;
- un compte étranger ne voit rien du bar d'un autre (0 ligne, bar invisible, écriture refusée, ouverture refusée) ;
- 1 150 opérations relues page par page, aucune perdue (2 pages).
Durée moyenne d'un envoi : environ 153 ms depuis le serveur de test (pas depuis le Bénin).

### Le blocage rencontré, et sa cause (démontrée)
Un premier essai a échoué à `creer_etablissement` (« permission denied »). Cause : un secret réseau de l'environnement de travail injectait la clé publique et faisait disparaître l'en-tête `Authorization` du compte connecté (même un faux jeton donnait « no_authorization »). Après avoir changé d'environnement (sans ce secret) et passé la clé en variable `SUPABASE_KEY`, un faux jeton donne bien « bad_jwt » et le test passe. Le test avait donc bien su échouer avant.

### Ce que le test laisse dans la base (à nettoyer à la main)
5 comptes de test (`test-barpoint-...@example.com`, dans Authentication, Users), 2 bars de test et environ 1 270 lignes de journal (non effaçables, voulu).

## Suite prévue (phase 3)
Écran de connexion du gérant, bibliothèque supabase-js dans l'application, enregistrement qui attend la base (appliquer tout de suite sur le téléphone, envoyer, se recaler en cas de refus), fonction d'invitation d'un serveur, file d'attente hors ligne (F6, F7, à tester sur un vrai Android), réactiver « Confirm email » avant de vrais gérants.

## Pas testé sur le vrai projet
Le rôle serveur (aucun moyen d'ajouter un serveur à un bar sans la clé secrète : il faudra une fonction d'invitation), la file d'attente hors ligne, l'envoi réel d'e-mails de confirmation.


## État au 4 décembre 2026 : phase 3 faite (voir docs/phase3-rapport.md)

- App branchée à Supabase pour un gérant seul : compte, bar, file d'attente, pastille, recalage. Tests : `tests/lancer-ui-nuage.sh` (vrai projet, 24/24), `tests/base-synchro.mjs` (14/14), sabotages `tests/sabotage-synchro.sh`.
- Pour construire avec la synchro : variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY` (fichier `.env`, ignoré par git). Sans elles, l'app reste en mode démo + téléphone.
- Prochaine étape : phase 4 (invitation des serveurs, lecture par un serveur), D14 (coupure 6 h), hébergement, décision sur le plan Supabase payant.
