# Où se trouve chaque chose (règle : une seule porte d'entrée par fonction)

Un bouton de menu = un écran, et un écran n'a qu'un seul bouton de menu. Les raccourcis qui mènent à un écran depuis un autre écran
(une alerte de l'accueil, un lien « Voir les charges ») ne sont pas des entrées de menu : ils restent.

## Les 5 onglets (barre du bas sur téléphone, menu de gauche sur ordinateur)
Accueil, Caisse, Équipe, Stock, Le Point.

## Menu : gérer le bar au quotidien
Notifications (première ligne, avec le nombre de non lues), Ardoise, Personnel, Fournisseurs, Mobile Money, Caisse du gérant, Dépenses du jour, Charges du mois (avec les imprévus),
Carte, prix et stocks, Promotions, Rapports, Journées passées (vrai bar seulement), Paramètres.

Sur ordinateur, **Rapports** et **Paramètres** ont leur bouton dans le menu de gauche : la page Menu ne les répète pas.

## Carte, prix et stocks : comment un produit est reçu
Dans la fiche d'un produit, « Comment tu le reçois ? » propose : casier de 12, casier de 24, pack de 6, à l'unité, et **Bidon / litre (jus)**.
- **Vins, champagnes, whisky, liqueurs** : catégories proposées d'office, avec la bouteille et une couleur d'étiquette. Le promoteur ajoute autant de produits qu'il veut dans chacune (une fiche par marque ou par variété), chacun à son prix.
- **Ajouter du stock à un produit existant** : en haut de la fiche d'un produit dont le stock est suivi, le bloc « Ajouter du stock » montre ce qu'il reste et demande combien de casiers (ou de bouteilles, de litres) sont arrivés. Le total est augmenté, rien n'est écrasé. Enregistrer la fiche sans toucher à la case « Stock reçu » ne change plus le stock.
- **Plats (catégorie Cuisine)** : le stock n'est pas suivi d'office (pas de casier). Le promoteur peut écrire ce que lui coûte une portion pour voir son gain, ou le laisser vide et noter ses achats dans les dépenses du jour. Il peut activer le suivi lui-même ; l'app ne le lui retire plus ensuite.
- **Bouteilles, eau** : un produit par marque (Eau Possotomé 1,5 L, Eau Fifa 0,5 L...), avec son prix, son pack et son stock. La catégorie « Eau » existe d'office.
- **Bouteille + dose** (whisky, vin, champagne, liqueur) : même principe que le jus. Le promoteur écrit le prix de la bouteille entière, le prix de la dose et combien de doses
  il y a dans une bouteille (12 au départ). La carte affiche « Hennessy VS (dose) » et « Hennessy VS (bouteille) » ; le stock est un seul, compté en doses, et s'affiche
  « 1 bouteille + 15 doses ». Comme pour le jus, ce nombre est fixé à la création et un produit déjà créé ne passe pas dans ce mode (il faut en créer un nouveau).
- **Jus en bidon** : la fiche crée deux lignes sur la carte, « Jus de gingembre (verre) » et « Jus de gingembre (litre) » (le litre seulement si un prix au litre est écrit).
  Le stock est un seul, compté en verres : 1 litre vendu retire autant de verres que le nombre choisi à la création (4 au départ). Ce nombre ne change plus après la création,
  sinon les litres déjà vendus compteraient autrement. Toucher l'une des deux lignes ouvre la fiche du jus entier. On ne passe pas un produit existant en mode litre.

## Paramètres : configurer le bar
- Mon bar : nom (modifiable), logo (vrai bar), monnaie
- Compte et synchronisation
- Comptes utilisateurs (promoteur seulement, bar en ligne)
- Sauvegarde et copies (promoteur seulement) (en démo : pour commencer un vrai bar)
- Alerte stock bas par défaut
- Moyens de paiement
- Aide : écrire sur WhatsApp (vrai bar), installer l'application
- Démo seulement : simuler une équipe, recommencer la démo (remet la démo à neuf)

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

« Se connecter » (page d'accueil, Compte) et « Créer mon bar » ouvrent le même écran, pleine page : e-mail et mot de passe (œil pour l'afficher), « Mot de passe oublié ? », « Continuer ». Le lien « Créer un bar » bascule sur : nom du bar, e-mail, mot de passe (le compte et le bar naissent ensemble). Deux onglets en haut des champs : « E-mail » (par défaut) et « Téléphone » (voir plus bas). L'écran Compte n'a plus de formulaire : il propose seulement « Se connecter ou créer un compte » quand on n'est pas connecté.
Après la connexion : si le compte n'a qu'un bar en ligne et que le téléphone n'a pas de bar à lui, il s'ouvre tout seul. Sinon on arrive sur Compte, « Mes bars ».
Mot de passe oublié : avec une **adresse e-mail**, « Mot de passe oublié ? » envoie un **code par e-mail** (envoyé depuis barpoiint@gmail.com par Supabase) ; on l'écrit, puis on choisit un nouveau mot de passe. Il faut que les modèles d'e-mail de Supabase contiennent le code (`{{ .Token }}`) : voir `docs/emails-supabase.md`. Sans e-mail reçu : lien « Pas de code ? Écrire sur WhatsApp ». Avec un **numéro** sans adresse ajoutée : lien WhatsApp vers le fondateur, qui vérifie qui c'est puis remet un mot de passe provisoire (console, fiche du bar, « Mot de passe perdu », fonction `admin_remettre_mot_de_passe`, écrit au journal sans le mot de passe), à changer ensuite dans Paramètres. Un compte par numéro peut ajouter une adresse e-mail dans Paramètres (carte « Ajoute une adresse e-mail », vérifiée par un code reçu par e-mail) : il se connecte alors avec cette adresse et récupère son mot de passe lui-même.

## Comptes utilisateurs

Seul le promoteur (celui qui a créé le bar en ligne) voit la carte « Comptes utilisateurs » dans Paramètres. Les serveurs n'ont pas de compte : ils n'utilisent pas l'app. Les comptes sont pour le gérant, le caissier, le magasinier, un comptable, etc.
- « + Nouveau compte » : nom, rôle (Gérant, Caissier, Autre), e-mail et téléphone facultatifs, « Personnaliser les droits d'accès » (cases à cocher). « Créer l'invitation » donne un code de 12 caractères, valable 7 jours, qui ne sert qu'une fois. On l'envoie par WhatsApp (lien prêt) ou on copie le message.
- La personne ouvre l'app, « Se connecter », « J'ai un code d'invitation », écrit le code, son e-mail et son mot de passe, « Rejoindre le bar ». Elle n'a jamais accès à plus que ce que le promoteur a coché.
- Toucher un compte : changer le rôle et les droits, « Suspendre l'accès » (plus rien ne se lit ni ne s'écrit, rien n'est effacé) ou « Rétablir l'accès ». Une invitation en attente peut être renvoyée ou annulée.
- Droits normaux : Caisse, Équipe, Stock, Ardoise, Mobile Money, Le Point, Carte et promotions, Paramètres.
- Droits sensibles (jamais donnés par défaut sauf au Gérant pour certains) : Bénéfice, rapports et dépenses ; Caisse du gérant (tiroir) ; Fournisseurs ; Personnel et salaires ; Charges du mois. Sans le droit, l'écran est caché, la base refuse l'écriture, et les lignes du journal correspondantes ne sont pas envoyées à ce compte.
- Limite connue : les détails d'un produit (par exemple le prix d'achat) voyagent avec l'événement « produit modifié », qui lui n'est pas filtré. Ils sont masqués à l'écran mais pas protégés au niveau de la base.
- L'e-mail d'invitation automatique n'existe pas encore : il faudrait une fonction Supabase déployée. Pour l'instant, c'est le code par WhatsApp.
- Sur l'accueil, un petit badge sous « Bonjour/Bonsoir » rappelle le titre de la personne connectée : Promoteur, Gérant, Caissier, ou le nom du rôle choisi pour « Autre ». Rien en démo ni pour un bar gardé sur le téléphone.

## En-tête du téléphone, quand on est connecté
De droite à gauche : le bouton du menu (carré arrondi dont la moitié gauche est pleine), puis juste à sa gauche le bouton « Se déconnecter » (flèche qui sort d'une porte). Il demande confirmation, et prévient s'il reste des actions pas encore envoyées. Il n'existe pas en démo ni pour un bar gardé sur le téléphone sans compte.
Dans Compte et synchronisation, le bouton de retour au bar du téléphone donne maintenant le nom de ce bar (ou « la démo » s'il n'y a pas de vrai bar sur le téléphone).
Le bouton menu bascule : un premier toucher ouvre le menu, un deuxième le referme et revient à l'accueil.

## Plus de bar sans compte, plus de démo après
Dans l'app en ligne, un bar a toujours un compte. « Créer mon bar » (page d'accueil, ou Paramètres, Sauvegarde et copies, en démo) ouvre le formulaire e-mail, mot de passe, nom du bar. Il n'y a plus « Créer mon bar sans compte », ni « Plutôt sans compte », ni « La restaurer » en démo, ni « Tout effacer et revenir à la démo ».
Après « Se déconnecter » d'un bar en ligne, il n'y a plus de porte « Ouvrir mon bar sans me connecter » : il faut se connecter. La copie reste sur le téléphone, les actions pas encore envoyées partent à la reconnexion.
Seul un ancien bar gardé sur le téléphone sans compte garde sa porte « Ouvrir mon bar sans me connecter » (pour ne pas enfermer ses données).
La démo n'est proposée qu'à quelqu'un qui n'a pas encore de bar. Pour tester sans compte, la version de l'app construite sans Supabase (les variables VITE_SUPABASE_URL et VITE_SUPABASE_KEY vides) garde l'ancien mode hors ligne.

## La journée, sans heure imposée

Il n'y a pas de coupure automatique : un bar du soir, un bar de jour ou un bar ouvert 24 h sur 24 avec des équipes qui se relaient travaillent de la même façon. La personne qui a le droit « Le Point » (promoteur, gérant, caissier) fait le point **quand elle veut** (« Clôturer la journée »), puis démarre une nouvelle journée **quand elle veut** (« Nouvelle journée »). La journée s'ouvre toute seule au premier geste qui compte (une vente, une dépense, un mouvement d'argent) et porte la date de ce jour d'ouverture. L'app ne clôture jamais rien à la place de quelqu'un. (Les anciennes clôtures automatiques « à 6 h » déjà gardées restent lisibles dans « Journées passées ».)

## Changer d'équipe (bars où les équipes se relaient)

Dans **Le Point**, le bouton **Changer d'équipe** sert quand une autre équipe prend le relais pendant que la journée continue. L'équipe qui part compte le tiroir et écrit le total (et, si elle veut, le nom de l'équipe qui arrive). L'app note le changement : ce que l'équipe a encaissé, le tiroir attendu, le tiroir compté, et l'écart. Un écart reste **pour l'équipe qui part** : l'équipe qui arrive repart du montant compté, et le promoteur est prévenu comme pour un écart de caisse. Il n'y a qu'un seul tiroir pour tout le bar. Une erreur de saisie s'annule (« Annuler le dernier changement », avec la raison : la ligne reste, barrée). Les changements d'équipe sont gardés dans « Journées passées ». Un bar qui n'a pas d'équipes qui se relaient n'utilise jamais ce bouton : rien ne change pour lui. Droit nécessaire : « Le Point » (comme pour clôturer).

## Encaisser en espèces : l'argent va dans le tiroir
Quand le gérant ou le caissier touche « Encaisser » et que le client paie en espèces, l'argent est pris tout de suite : il entre dans le tiroir et le serveur n'a rien à remettre. Le geste porte la marque `tiroir` (posée par l'écran). Les gestes d'avant, sans cette marque, gardent l'ancien fonctionnement (le serveur remet ensuite avec « A payé »), pour ne pas changer l'historique d'un bar déjà en route. Un serveur qui encaisse lui-même ne pose pas la marque : il garde l'argent et le remet. Mobile Money et ardoise ne sont pas concernés. Annuler la vente reprend l'argent du tiroir.

## Plusieurs caissiers : serveurs communs, chacun ses prises et son argent
Dans un grand bar, les **serveurs sont à tous les caissiers** : un caissier qui crée son compte les retrouve tous, il ne ressaisit rien, et il peut choisir n'importe quel serveur pour une prise. Mais chaque caissier a **sa propre caisse** et ne voit que **ses propres prises** et l'argent qu'il a encaissé. Le promoteur voit tout (Menu > Les caisses : Toutes les caisses, Gérant, un onglet par caissier), et l'accueil garde le total du bar.
- **Le droit « Ne voit que ses propres prises et sa propre caisse »** (clé `sa_caisse`) est un droit qui *restreint*. Il n'est pas coché pour le premier caissier (un bar à un seul caissier fonctionne comme avant). À la création du deuxième caissier, il est coché d'office et un encadré rappelle de le cocher aussi dans la fiche du premier.
- **À qui est une prise ?** Une prise faite par un caissier restreint porte son compte (`proprio`, avec son nom). Une prise faite sur le téléphone d'un serveur ou par le promoteur n'est à personne : tant qu'elle est ouverte, tous les caissiers la voient, et le premier qui l'encaisse la prend (`prendreCaisse`). Les anciennes prises gardent leur règle d'avant : elles sont au caissier à qui leur serveur était attribué (`proprioDe`).
- **Plus d'attribution de serveur** : l'ajout d'un serveur ne demande plus de caissier, et Équipe n'a plus de ligne « Caissier » (elle ne reste, avec « Aucun caissier (à tous) », que sous les anciens serveurs encore attribués, pour pouvoir les détacher). Le geste `AFFECTER_CAISSIER` existe toujours pour l'historique.
- **Ce que voit un caissier restreint** : `vueCaisse(etat, compte)` (src/domaine/caisses.js) garde tous les serveurs mais réduit les prises, la monnaie, les quantités et le Mobile Money à ses prises. Les chiffres d'un serveur qui a travaillé avec plusieurs caissiers sont recalculés à partir de ses prises (`ventesDe`) ; quand toutes les prises d'un serveur sont à lui, ses chiffres sont ceux du bar, tels quels. Le stock reste **juste** pour tout le bar : ce que les autres ont sorti est retiré du « reçu » dans la vue. Sans compte connu, la vue ne montre aucun serveur ni aucune prise (jamais tout).
- **Le point de chaque caissier, dans Caisse** (promoteur) : dès qu'un bar a plusieurs caissiers, l'onglet Caisse a un menu déroulant « Voir » : *Les prises du bar* (l'écran normal), *Tous les caissiers (total)*, puis *Caissier 1 · Awa*, *Caissier 2 · Kofi*... Un caissier choisi montre ce qu'il a encaissé (espèces, Mobile Money, ardoise), ce qui lui reste à encaisser, sa caisse, la liste de ses encaissements et de ses prises pas payées (`bilanDuCaissier`, composant PointCaissier). « Tous » donne le total et une ligne par caissier. Menu > Les caisses reste l'endroit pour compter, clôturer et rouvrir une caisse.
  Le menu liste **tous les comptes qui peuvent faire des prises** (gérants, caissiers, autres), même ceux qui n'ont encore rien fait (point à zéro). Un gérant ou un « autre » n'a pas de caisse à lui : ses prises et ses encaissements sont signés de son nom (champ `par`), son point se voit comme les autres, et son argent reste dans la caisse du gérant (le point le dit : « Dans la caisse du gérant »).
- **Encaisser une table** (« T4 ») ne prend que les prises du caissier qui encaisse : celle d'un autre caissier, à la même table, reste ouverte.
- **Limite assumée** : c'est caché dans l'app, pas verrouillé dans la base. L'app télécharge tout le journal du bar ; une personne très à l'aise en informatique pourrait donc le lire. Les gestes restent écrits avec les droits normaux.
- **Le Point d'un caissier restreint** : pas de bouton « Clôturer la journée » ni « Nouvelle journée » ni « Changer d'équipe » ni carte « Dépenses » : c'est le promoteur qui clôture la journée du bar. Il a à la place « CLÔTURER MA CAISSE ».
- **Une caisse par caissier** : chaque encaissement en espèces entre dans la caisse du caissier qui encaisse (le ticket porte `caisse`) ; pour les anciens tickets, dans celle du caissier du serveur. Un caissier restreint a le droit du tiroir (cocher « sa caisse » l'ajoute) ; son écran s'appelle **Ma caisse** : argent de départ, espèces encaissées, remis par ses serveurs, argent ajouté ou sorti. Pas de dépenses : elles restent dans la caisse du gérant. Tout se calcule dans `detailCaisse(etat, caisse)` ; la somme des caisses est `calc.caisseTotale`.
- **Clôturer sa caisse** : le caissier compte, voit l'écart avant de valider (et un avertissement s'il reste des commandes pas payées), puis la caisse se **fige** : plus aucune prise, encaissement, remise ni mouvement sur ses serveurs, le réducteur les refuse avec un message. Seul le promoteur peut la **rouvrir** (avec un motif, écrit dans les traces). Gestes : `CAISSE_CLOTURER` (droit tiroir), `CAISSE_ROUVRIR` (réservé au promoteur, droit paramètres). La réouverture est visible de tous ceux qui voient les paramètres (aucun montant dedans), la clôture ne l'est qu'avec le droit du tiroir.
- **Côté promoteur** : quand au moins un serveur a un caissier, « Caisse du gérant » devient **Les caisses** : un sélecteur *Toutes les caisses / Gérant / Caissier 1 / Caissier 2*. « Toutes » montre le total et l'état de chaque caisse ; l'onglet d'un caissier montre son détail en lecture, avec « Rouvrir cette caisse » si elle est clôturée. Le Point a une carte « Caisses des caissiers ». L'accueil garde le total du bar.
- **Clôturer la journée** : si des caisses de caissiers ne sont pas clôturées, la feuille de confirmation les nomme et le bouton devient « CLÔTURER QUAND MÊME » (on peut forcer). Au lendemain (`NOUVELLE_JOURNÉE`), chaque caisse repart du montant compté (ou, sinon, de l'attendu) avec des mouvements vides.
- **Hypothèses retenues** : un serveur non attribué qui remet son argent (« A payé ») le remet à la caisse du gérant ; le promoteur n'encaisse pas à la place d'un caissier absent.
- **Après coup** : dans *Journées passées*, le détail d'une journée a une section **Par caisse** (gérant, puis chaque caissier : encaissé, compté, écart ou « pas clôturée »). Dans *Rapports*, une carte **Les caissiers** (sur la période choisie, journées déjà clôturées) : ce que les serveurs de chacun ont encaissé, le nombre et le total des écarts, et les fois où la caisse n'a pas été clôturée. Bar à une seule caisse : rien de tout ça n'apparaît. Calculs dans `caissesDuJour` et `bilanCaissiers` (src/domaine/caisses.js). Les CSV du comptable ne changent pas. Un caissier restreint ne garde plus les journées passées du bar dans sa vue (elles montrent les serveurs des autres).
- **Notifications** : le promoteur reçoit « Awa a clôturé sa caisse » ou « Awa clôture : il manque 100 FCFA » (type `caisse_cloturee`, migration `20261222000000`), et « Caisse de Awa : il manque … » quand un caissier compte sans clôturer. Voir docs/notifications.md.

## La démo est gardée sur le téléphone
La démo n'est pas dans la base : chaque personne a la sienne, dans son navigateur (clé `barpoint-demo`, à part du vrai bar `barpoint-sauvegarde`). Deux promoteurs qui s'exercent ne voient donc jamais les mouvements de l'autre.
Depuis la version qui garde la démo : ce qu'on y fait (prises, dépenses, réglages) est retrouvé à la prochaine ouverture, tant qu'on ne vide pas les données du navigateur. « Recommencer la démo » (Paramètres) la remet à neuf. Rien n'est gardé tant qu'on n'a fait que regarder la page d'accueil. Créer son vrai bar efface la démo gardée. Un contenu abîmé est ignoré : l'app repart sur une démo neuve.

## Voir la démo après une déconnexion
Sur la page d'accueil d'après « Me déconnecter » (Se connecter, Créer mon bar), un lien « Voir la démo » ouvre la démo, avec de fausses données. Le temps de cette ouverture de l'app (sessionStorage `barpoint-demo-visite`), l'app ignore le bar du téléphone : son compte, sa configuration et ses copies ne sont jamais touchés. Un bandeau « DÉMO » avec « Quitter la démo » reste en haut. « Quitter la démo », ou fermer l'app, ramène à la page d'accueil de la déconnexion. Toute porte vers un compte (Créer mon bar, Se connecter, Je veux ça) quitte aussi la démo d'abord. « Recommencer la démo » n'efface jamais un vrai bar quand on vient de la démo.

## Code de création : personne ne crée un bar sans le fondateur
« Créer mon bar » demande, en plus du nom du bar, du prénom, de l'e-mail ou du numéro et du mot de passe, un **code de création** (12 caractères, écrits avec ou sans tirets, `XXXX-XXXX-XXXX`). Le fondateur le crée dans la console, onglet **Codes** (« Pour qui est ce code ? », « Créer un code »), puis l'envoie par WhatsApp (bouton « Envoyer sur WhatsApp », ou « Copier le message »). Sans code, un lien WhatsApp permet de le demander.
- Un code sert **une seule fois**, vaut **30 jours**, et le fondateur peut l'annuler tant qu'il n'est pas pris. La liste dit l'état : Libre, Pris (bar pas encore créé), Bar créé (avec le compte et le nom du bar), Annulé, Expiré.
- Le code est vérifié **avant** d'ouvrir le compte (`code_ouverture_valide`, ouverte à tous, répond oui ou non) : un mauvais code ne laisse pas de compte vide. Ensuite `utiliser_code_ouverture` le réserve à la personne et `creer_etablissement` le consomme : sans code réservé, la base refuse (`code_requis`), même si on l'appelle directement.
- Un compte = un bar = un code. L'écran Paramètres, Compte (compte sans bar) demande aussi le code.
- Ne concerne pas : les bars déjà ouverts, et les personnes invitées dans un bar (elles ont le code d'invitation du promoteur, « J'ai un code d'invitation »).
- Limite : le compte lui-même (e-mail ou numéro, mot de passe) peut encore être ouvert par n'importe qui ; sans code il est vide et ne peut rien faire. Fermer aussi cette porte demanderait un « hook » d'inscription à régler dans Supabase.
- Tests : les codes de test ont la note `test-barpoint…` (supprimés par `admin_nettoyer_tests`) ; `tests/lancer-ui-nuage.sh` en crée 6 par lancement (il faut donc `FOND_MDP`).

## Compte avec un numéro de téléphone (pour les promoteurs sans e-mail)
Dans les écrans de connexion et de création, l'onglet « Téléphone » montre un pays (Bénin +229 d'abord) et le numéro. Au Bénin : 10 chiffres, toujours précédés de 01 (les anciens numéros à 8 chiffres sont complétés avec 01). Les autres pays (Togo, Nigeria, Burkina, Niger, Côte d'Ivoire, Ghana, Sénégal, Mali, Cameroun, France) retirent le 0 du début.
**Comment ça marche :** le numéro complet, sans espace ni plus, devient une adresse technique `2290197201909@tel.barpoint.invalid` (le suffixe `tel.barpoint.invalid` ne doit JAMAIS changer, `src/domaine/telephone.js`). Le compte marche comme les autres : mot de passe de 6 caractères au moins. Aucun SMS n'est envoyé : c'est gratuit, mais **le numéro n'est pas vérifié** (rien ne prouve qu'il appartient à la personne). Le code de création du fondateur est la vraie barrière.
**Ajouter une adresse e-mail (recommandé) :** Paramètres, carte « Ajoute une adresse e-mail » (écrite deux fois). L'adresse devient celle du compte (`lier_email`) : on se connecte ensuite avec elle, onglet « E-mail », avec le même mot de passe. Un code arrive tout de suite par e-mail ; on l'écrit dans la carte « Vérifie ton adresse e-mail » (garde-fou contre la faute de frappe : le serveur ne l'impose pas). « Je me suis trompé d'adresse » (`delier_email`) redonne le numéro comme identifiant. `telephone_a_email` dit oui ou non (jamais l'adresse) quand on tape un numéro déjà lié, pour renvoyer vers l'onglet « E-mail » et empêcher un second compte avec le même numéro.
**Mot de passe perdu :** sans adresse ajoutée, WhatsApp puis mot de passe provisoire remis par le fondateur ; avec une adresse ajoutée, le code par e-mail (voir plus haut).
**Tests :** un numéro `0100xxxxxx` (local) / `2290100xxxxxx` est impossible pour un vrai abonné : les tests l'utilisent, le nettoyage `admin_nettoyer_tests` les supprime, et ils n'entrent pas dans la mémoire « un mois gratuit par personne ».
