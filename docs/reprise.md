# Où on en est (note de reprise)

## Fait
- Application, base de données et tests dans ce dépôt (voir `README.md`, `docs/phase2-rapport.md`).
- Les deux migrations de `supabase/migrations/` sont **jouées sur le vrai projet Supabase** par l'intégration GitHub : elles figurent dans `supabase_migrations.schema_migrations` (`base`, `droits`). La table des droits contient 54 gestes. Vérifié par le propriétaire du projet.
- Droits sur les tables vérifiés dans le vrai projet : le rôle `authenticated` a `SELECT` sur `etablissement` et `operation`.
- « Confirm email » est désactivé dans Supabase (pour les essais seulement : à réactiver avant de vrais gérants).

## Bloqué : le test réel contre le vrai projet
`tests/lancer-reel.sh` a tourné jusqu'à l'inscription d'un compte, puis a échoué à `creer_etablissement` (« permission denied »).
Cause très probable : l'environnement de travail utilisait un secret réseau qui injectait la clé publique dans l'en-tête `apikey`. Avec lui, l'en-tête `Authorization` du compte connecté n'arrive pas à Supabase : même un faux jeton donne « no_authorization ». La base voit alors un anonyme. **Ce n'est pas démontré, c'est l'explication qui colle aux observations.**

## Pour reprendre
1. Dans l'environnement : supprimer le secret réseau de `pjugenjfdrsdnwdflcch.supabase.co`, et définir la variable `SUPABASE_KEY` = clé **publique** (Publishable key). Jamais la clé secrète ni `service_role`.
2. Nouvelle session (les variables ne s'appliquent qu'au démarrage), puis : `cd tests && npm ci && bash lancer-reel.sh`.
3. Le test crée 2 comptes et 2 bars de TEST et laisse ~1 270 lignes de journal (non effaçables). À supprimer à la main : comptes `test-barpoint-...` dans Authentication, Users.
4. Si le test passe : phase 3 (écran de connexion du gérant, supabase-js, enregistrement asynchrone, fonction d'invitation d'un serveur).

## Pas testé sur le vrai projet
Le rôle serveur (aucun moyen d'ajouter un serveur à un bar sans la clé secrète : il faudra une fonction d'invitation), la file d'attente hors ligne, l'envoi réel d'e-mails de confirmation.
