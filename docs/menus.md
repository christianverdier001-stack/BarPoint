# Où se trouve chaque chose (règle : une seule porte d'entrée par fonction)

Un bouton de menu = un écran, et un écran n'a qu'un seul bouton de menu. Les raccourcis qui mènent à un écran depuis un autre écran
(une alerte de l'accueil, un lien « Voir les charges ») ne sont pas des entrées de menu : ils restent.

## Les 5 onglets (barre du bas sur téléphone, menu de gauche sur ordinateur)
Accueil, Caisse, Équipe, Stock, Point du Soir.

## Menu : gérer le bar au quotidien
Ardoise, Personnel, Fournisseurs, Mobile Money, Caisse du gérant, Dépenses du jour, Charges du mois (avec les imprévus),
Carte, prix et stocks, Promotions, Rapports, Soirées passées (vrai bar seulement), Paramètres.

Sur ordinateur, **Rapports** et **Paramètres** ont leur bouton dans le menu de gauche : la page Menu ne les répète pas.

## Paramètres : configurer le bar
- Mon bar : nom (modifiable), logo (vrai bar), monnaie
- Compte et synchronisation
- Sauvegarde et copies (en démo : pour commencer un vrai bar)
- Alerte stock bas par défaut
- Moyens de paiement
- Aide : écrire sur WhatsApp (vrai bar), installer l'application
- Démo seulement : simuler une équipe, recommencer la démo

## En haut de l'écran
Le nom du bar (et son logo) pour un vrai bar ; le logo BarPoint pour la démo.
Démo : « Je veux ça » (aussi en bas du menu de gauche sur ordinateur). Vrai bar : la pastille de synchronisation.

## Pour ajouter un nouvel écran
1. Dire dans quelle liste il va (Menu ou Paramètres), et vérifier qu'il n'est pas déjà dans l'autre.
2. Le bouton « Retour » de l'écran mène à sa liste (Menu ou Paramètres).
3. Ajouter l'écran au parcours de `tests/ui-csp.js`, et à `tests/ui-pc.js` s'il est dans le Menu.

## Page d'accueil (premier lancement)

À la première ouverture (démo, rien de gardé), la page d'accueil montre ce que fait l'app. Trois portes, pas une de plus :
- **Créer mon bar** : compte en ligne (nom du bar, e-mail, mot de passe en un seul formulaire). Sans synchronisation possible, elle mène à « Créer mon bar sans compte » (Paramètres, Sauvegarde et copies).
- **Se connecter** : l'écran Compte, formulaire de connexion.
- **Essayer la démo** : la démo avec de fausses données.

Une fois passée, elle ne revient pas. Les chiffres des maquettes sont des exemples.

La page d'accueil revient aussi quand on clique sur « Me déconnecter » (même après un rechargement), avec « Se connecter » et « Créer mon bar » mais sans la démo : le bar reste sur le téléphone. Une session qui expire toute seule ne la ramène pas, pour que le bar reste utilisable hors ligne.

## Écran de connexion

« Se connecter » (page d'accueil, Compte) et « Créer mon bar » ouvrent le même écran, pleine page : e-mail et mot de passe (œil pour l'afficher), « Mot de passe oublié ? », « Continuer ». Le lien « Créer un bar » bascule sur : nom du bar, e-mail, mot de passe (le compte et le bar naissent ensemble). Pas de téléphone. L'écran Compte n'a plus de formulaire : il propose seulement « Se connecter ou créer un compte » quand on n'est pas connecté.
Après la connexion : si le compte n'a qu'un bar en ligne et que le téléphone n'a pas de bar à lui, il s'ouvre tout seul. Sinon on arrive sur Compte, « Mes bars ».
Mot de passe oublié : l'e-mail de Supabase renvoie vers l'app, qui demande le nouveau mot de passe. Il faut que l'adresse du site soit dans Supabase, Authentication, URL Configuration (Site URL et Redirect URLs).
