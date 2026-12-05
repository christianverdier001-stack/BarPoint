# Phase 3 : l'app branchée à Supabase (rapport)

> Mis à jour le 4 décembre 2026 : depuis ce rapport, la coupure à 6 h (D14), l'installation sur téléphone avec ouverture sans réseau, le durcissement de la base (nom de bar, 5 bars par compte, nettoyage des données de test) et les en-têtes de sécurité de l'hébergement ont été faits et testés. Pour mettre en ligne : `docs/mise-en-service.md`.

Date : 4 décembre 2026. État : **fonctionne de bout en bout pour un gérant seul, testé sur le vrai projet. Pas encore prêt pour un vrai bar** (voir « Ce qui manque »).

## Ce qui existe maintenant

- **Écran « Compte et synchronisation »** (Paramètres) : créer un compte, se connecter, créer un bar en ligne, ouvrir un bar, voir l'état de la synchro, se déconnecter, revenir au bar du téléphone.
- **Pastille dans l'en-tête** : Synchronisé / N à envoyer / Hors ligne / Reconnecte-toi / Action refusée / Bar inaccessible.
- **Mode nuage** (`src/store.jsx`, `src/donnees/nuage.js`) : chaque geste est appliqué tout de suite sur le téléphone, gardé dans une file (dans le téléphone), envoyé à la base dans l'ordre. L'état est relu depuis la base à l'ouverture, au retour du réseau, au retour sur l'app, après une connexion et après un refus.
- **File d'attente** (`src/donnees/synchro.js`) : écrite dans le téléphone avant tout envoi, un envoi à la fois, renvoi sans doublon (même identifiant), délais 2 s, 4 s, 8 s… jusqu'à 60 s.
- **Clôture bloquée tant que des lignes attendent** (F7) : message clair, pas de bilan affiché à tort.
- Sans variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_KEY` à la construction, **rien de tout cela n'apparaît** : l'app reste la démo + le bar du téléphone, comme avant.

## Ce qui a été vérifié

| Quoi | Résultat | Où |
|---|---|---|
| File d'attente : ordre, coupure, réponse perdue, rechargement, refus, connexion expirée, erreur passagère, stockage plein/abîmé, doublon | 14 / 14 | PostgreSQL local + client simulé (`tests/base-synchro.mjs`) |
| Les 10 sabotages de la file d'attente | 10 détectés | `tests/sabotage-synchro.sh` |
| Navigateur + vrai projet Supabase : compte, bar, geste, coupure, rechargement coupé, retour réseau, clôture bloquée puis acceptée, 2e téléphone qui relit tout | 24 / 24 | `tests/lancer-ui-nuage.sh` |
| Sabotage de la protection de clôture dans l'app | détecté (C5a, C5b, C5c échouent) | copie du projet |
| Non-régression : domaine 86, droits 32, fuzz 7, adaptateur 16, navigateur local 27+7+5+7 | tout passe | `tests/` |

Les « coupures » du test navigateur sont simulées en refusant les requêtes vers Supabase (l'app reste chargée). Ce n'est **pas** un vrai téléphone Android avec un vrai réseau instable.

## Ce que j'ai corrigé en route

- L'écran Compte ne voyait pas la connexion tant qu'aucun bar n'était choisi (suivi de la session ajouté dès que la synchro existe).
- Clôture refusée par la file : l'écran ouvrait quand même le bilan. `dispatch` dit maintenant si le geste a été fait.

## Ce qui manque (honnête)

1. **Seul le gérant a un compte** : décision D1 que tu as retenue (les serveurs restent des fiches). La base sait déjà accueillir un rôle « serveur » qui écrit seulement prise et encaissement, mais **aucun écran ne l'utilise et la lecture du journal leur est fermée** : si un jour les serveurs ont leur téléphone, ce sera un vrai chantier (que voit un serveur, comment l'inviter), à décider avec un vrai gérant.
2. **Le bar déjà noté sur le téléphone n'est pas copié en ligne.** Un bar en ligne démarre vide. L'état local est une photo, pas une suite de gestes : on ne peut pas la convertir sans inventer des opérations.
3. **Une action refusée par la base est perdue** (la raison est affichée, l'écran se recale sur la base). C'est voulu : la rejouer n'aurait pas de sens (soirée clôturée ailleurs, droit retiré).
4. ~~La coupure automatique à 6 h (D14)~~ : **faite depuis** (voir `docs/mise-en-service.md`).
5. **Pas de test sur vrai Android, ni sur réseau 2G/3G réel.** Seulement Chromium émulé.
6. **Le plan gratuit Supabase met le projet en pause après environ une semaine sans activité** : pas acceptable pour un vrai bar (Pro environ 25 $/mois).
7. « Confirm email » est désactivé pour les tests : à **réactiver** avant de vrais gérants.
8. L'hébergement Vercel n'est pas encore relié au dépôt. Ouvrir le fichier HTML directement (`file://`) est déconseillé : Chromium y perd parfois le stockage du téléphone, ce qui casse aussi la copie locale et la file.
9. Le déplacement d'un bar vers un autre téléphone se fait en se connectant : la file non envoyée d'un téléphone ne suit pas.

## Ménage à faire à la main

Les tests réels créent de vrais comptes et de vrais bars dans Supabase. Dans **Authentication, Users**, filtre « test-barpoint » et supprime tous les comptes (environ 10 au total : phase 2 et phase 3). Les bars de test restent en base tant que leurs comptes existent côté données (suppression des comptes impossible si un bar les référence : `on delete restrict`). À nettoyer par SQL ou en recréant le projet avant la mise en service.
