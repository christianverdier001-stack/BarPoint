# BarPoint (maquette)

Application pour les bars du Bénin : prises de commande, encaissements (espèces, MTN MoMo, Moov Money, Celtiis Cash), stock, ardoise, caisse du gérant, clôture de journée. En français, en FCFA.

**État honnête :** par défaut, l'application marche entièrement dans le téléphone (démo qui n'écrit rien + « vrai bar » gardé dans le navigateur). Construite avec `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY`, elle propose en plus un compte et un bar en ligne pour le **gérant seul** (file d'attente, reprise après coupure, relecture depuis la base), testé sur le vrai projet Supabase avec un navigateur émulé, **pas sur un vrai Android**. Les serveurs n'ont pas de compte (décision D1 : ce sont des fiches). La soirée se clôture seule à 6 h si on l'oublie (D14). L'app est installable sur téléphone et s'ouvre sans réseau. Détail : `docs/phase3-rapport.md`. **Pour mettre en ligne : `docs/mise-en-service.md`.**

**Ouvre l'application par un lien https (hébergement), pas comme un fichier.** En mode fichier local (`file://`), le navigateur de test a perdu les données au rechargement environ une fois sur trois. Pas vérifié sur un vrai Android.

## Lancer
```
npm install
npm run dev        # développement
npm run build      # fabrique dist/ en plusieurs fichiers : c'est ce que publie l'hébergeur (installable, hors ligne)
npm run html       # UN seul fichier HTML (BarPoint-page.html), pour l'envoyer ou l'ouvrir directement
```
Hébergement : Vercel (`vercel.json`, en-têtes aussi dans `public/_headers` pour les tests et les autres hébergeurs ; `node tests/verif-entetes.mjs` vérifie qu'ils sont d'accord). Variables : `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY` (voir `.env.example`).

## Où est quoi
```
src/
  domaine/     Les règles du bar et les calculs. Purs : pas de React, pas de réseau, pas de stockage.
    reducteur.js  chaque geste (PRISE, ENCAISSER, CLÔTURER...) transforme l'état
    calcul.js     tous les chiffres, à un seul endroit
    outils.js     prix, stock, caisse, ardoise, identifiants
    etat.js       état de départ (démo) et bar vide
    sauvegarde.js format et vérification d'une sauvegarde
    droits.js     qui (gérant, serveur) peut faire quel geste
    journal.js    un geste devient une ligne du journal, et inversement
  donnees/     D'où viennent et où vont les données.
    depot.js      LE point de choix (contrat documenté dans le fichier)
    depotLocal.js le téléphone (localStorage) : le seul dépôt utilisé aujourd'hui
    depotSupabase.js la base (journal d'opérations) : écrit et testé sur PostgreSQL local, PAS branché
  store.jsx    Le lien entre l'interface et le dépôt (composant React).
  screens/, components/   L'interface. Elle passe par useStore() et dispatch().
  config.js    Réglages publics (numéro WhatsApp des demandes). Visible par tous : aucun secret ici.
supabase/migrations/   La base : tables, droits, règles d'accès, journal non modifiable.
                       `...droits.sql` est GÉNÉRÉ depuis src/domaine/droits.js (npm run base:generer / base:verifier).
tests/         Les tests (voir plus bas).
```
Brancher la base = un écran de connexion, la bibliothèque supabase-js, et un `StoreProvider` qui attend les réponses de la base. **Rien de tout ça n'est fait.**

## Secrets
Rien de secret dans le code. Voir `.env.example`. Les variables `VITE_...` sont publiques.

## Tests
Dans `tests/` (voir `tests/package.json`, `cd tests && npm ci`). Il faut avoir fait `npm install` et `npm run build` à la racine.
```
bash tests/lancer.sh          # 86 scénarios de logique + simulations aléatoires, sur domaine/ SEUL
bash tests/lancer-ui.sh       # navigateur (Chromium, écran de téléphone), l'appli servie en HTTP local
bash tests/lancer-base.sh     # la base, sur un PostgreSQL 16 local jetable (demande PostgreSQL 16 installé dans /usr/lib/postgresql/16/bin et un lancement en root, voir le script)
bash tests/sabotage-base.sh   # prouve que les tests de la base savent échouer
SUPABASE_KEY=<clé publique> bash tests/lancer-reel.sh   # test RÉEL contre le vrai projet Supabase (crée des comptes et des bars de TEST)
```
**Console du fondateur** (voir tous les bars, suspendre, réactiver) : `docs/console-fondateur.md`.

Les tests de la base lancent leur propre PostgreSQL local : rien n'est envoyé à Supabase. Le test `lancer-reel.sh` est le seul à toucher un vrai projet : 13 contrôles passés le 4 décembre 2026 (voir `docs/reprise.md`).
