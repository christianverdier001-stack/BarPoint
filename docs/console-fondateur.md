# Console du fondateur

La console d'administration de BarPoint. Une seule personne y entre : le fondateur. Elle sert à voir tous les bars et à suspendre ou réactiver un bar qui ne paie pas.

## Comment on y entre

On se connecte sur la page normale de BarPoint, avec l'e-mail du fondateur. L'app s'ouvre directement sur la console, jamais sur un bar. Un bar n'a aucun bouton ni aucun lien vers la console, et son code n'est même pas téléchargé par les téléphones des promoteurs.

Le droit vient de la base, pas de l'écran : chaque fonction `admin_…` refuse tout autre compte (erreur `pas_fondateur`). Cacher l'écran ne protège rien, la base si.

## Ce que le fondateur voit

Des compteurs par bar : nom, type, e-mail du promoteur, nombre de comptes, invitations en attente, dernière activité, nombre de gestes sur 7 jours, statut, plan, fin d'essai.

Jamais : les ventes, la caisse, le stock, les dépenses d'un promoteur. Aucune fonction ne les renvoie, et un test le vérifie (`tests/base-admin.mjs`).

Les codes d'invitation ne sont pas renvoyés non plus : c'est le code qui donne l'accès à un bar.

## Ce que le fondateur peut faire

| Action | Effet |
|---|---|
| Suspendre un bar | Le bar reste lisible, mais la base refuse tout nouveau geste (code `55000`, message `bar_suspendu`). |
| Réactiver | Le bar reprend. Ce qu'il avait tapé pendant la suspension est gardé sur son téléphone et part tout seul, dans l'ordre. |
| Résilier | Même blocage que la suspension, pour un bar qui n'est plus client. Réversible. |
| Supprimer un bar | Définitif. Seulement si le bar est **suspendu** (le bouton « Supprimer » est grisé sinon, et la base refuse aussi). Il faut écrire SUPPRIMER pour confirmer. Le bar part avec ses gestes, ses liens de comptes, ses invitations et ses notifications. Les personnes gardent leur compte. Une ligne reste dans le journal (nom du bar, nombre de gestes et de comptes). |
| Prolonger l'essai | + 7, + 14 ou + 30 jours. |

Statuts : `essai` (30 jours pour un bar créé après la migration), `actif`, `suspendu`, `resilie`. Les bars qui existaient avant la console sont `actif`, sans date de fin d'essai.

Il n'y a qu'un seul abonnement, avec toutes les fonctions. La console n'affiche plus de plan (ni pastille, ni filtre, ni colonne CSV). La colonne `plan` et la fonction `admin_changer_plan` restent en base, inutilisées : elles serviront si un palier supérieur existe un jour, qui ne contiendra que des fonctions nouvelles. Ce qu'un bar a aujourd'hui, il le garde.

### Sélectionner plusieurs bars

Le bouton « Sélectionner », au-dessus de la liste, fait apparaître des cases à cocher et une barre flottante : Annuler, Tout, le nombre de bars cochés, Suspendre, Supprimer. Tous les bars se cochent sauf les résiliés. « Tout » coche les bars de la liste affichée (filtres compris).

- **Suspendre N** : suspend les bars actifs ou en essai cochés (un seul motif pour tous, gardé dans le journal). La sélection reste cochée, pour enchaîner avec Supprimer.
- **Supprimer N** : supprime les bars suspendus cochés, jamais les autres. Il faut écrire SUPPRIMER pour confirmer. Les deux actions s'arrêtent au premier refus de la base et le disent.

Un filtre qui cache un bar le retire de ce que les boutons touchent : on n'agit que sur ce qui est affiché et coché.

Pendant quelques instants de la suppression, les autres bars attendent leur tour pour enregistrer : la base lève le verrou du journal le temps d'une transaction (même méthode que le nettoyage des comptes de test).

## Ce que voit un bar suspendu

Un bandeau rouge « Ton bar est suspendu » (ou « Ton abonnement est terminé » pour un bar résilié), avec un lien WhatsApp vers le fondateur et un bouton « Vérifier ». Le bandeau se remet à jour tout seul chaque minute et disparaît à la réactivation.

Rien n'est jeté : la base répond avec un code que la file d'attente du téléphone traite comme « réessayer plus tard » (`tests/base-synchro.mjs`, S15).

## Le journal

Chaque décision (statut, plan, essai) est écrite dans `journal_plateforme`, avec le motif saisi. Ce journal ne peut ni être modifié ni être effacé, même par le fondateur. Les lignes créées par des tests y restent donc.

L'onglet « Journal d'activité » y ajoute les bars créés et les comptes qui ont rejoint un bar.

## Désigner le fondateur

La migration `20261223000100_fondateur_initial.sql` désigne le fondateur par son e-mail. Cet e-mail est donc écrit dans le dépôt (pas le mot de passe). Le compte doit exister avant l'application de la migration, sinon personne n'est désigné.

Pour désigner ou changer le fondateur à la main, dans l'éditeur SQL de Supabase :

```sql
insert into public.plateforme_admin (utilisateur)
select id from auth.users where lower(email) = lower('adresse@exemple.com')
on conflict do nothing;
-- pour retirer un fondateur :
-- delete from public.plateforme_admin where utilisateur = (select id from auth.users where lower(email) = lower('adresse@exemple.com'));
```

Le mot de passe du fondateur ne doit jamais être écrit dans le dépôt, un fichier ou un message. Un mot de passe partagé dans une conversation est à changer.

## Tests

- `tests/base-admin.mjs` : droits, aucune donnée d'argent, suspension, réactivation, suppression (suspendu seulement, tout part, les autres bars intacts, verrous remis), journal immuable (PostgreSQL local).
- `tests/base-synchro.mjs` S15 : les gestes d'un bar suspendu restent dans le téléphone.
- `tests/base-adapter.mjs` A5 : le statut est lu avec le journal, et son absence n'empêche pas d'ouvrir le bar.
- `tests/tests.mjs` AP1 à AP11 : classement, filtres, compteurs, CSV.
- `tests/ui-admin.js` et `tests/ui-bar-suspendu.js` : les écrans, avec une base simulée.
