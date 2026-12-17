# Notifications

L'alerte arrive par la notification du téléphone (push), jamais par un bandeau dans l'app : quand on fait un geste (encaisser, noter une dépense...), l'app montre sa confirmation (la bulle verte « Encaissé ! » par exemple), et la notification du téléphone arrive en plus. Il faut configurer deux clés une seule fois (plus bas) et activer le bouton sur chaque téléphone du promoteur. **Menu > Notifications** sert à activer, tester et à régler le seuil de dépense.

## Ce qui prévient, et qui le reçoit

| Événement | Quand | Droit nécessaire pour le recevoir |
|---|---|---|
| Stock critique | une boisson passe sous son seuil, et aucune commande n'est déjà en route | Stock |
| Commande passée | une commande est enregistrée chez le fournisseur. Message : « Commande : Béninoise, 5 casiers » ; plusieurs produits = « Commande : 2 produits ». Une commande annulée ne prévient pas ; sa livraison est dite ensuite par « Stock reçu » | Stock |
| Stock reçu | du stock arrive : « Ajouter du stock » (2 casiers + 8 bouteilles), « J'ai reçu des casiers » dans Stock, ou une commande fournisseur reçue. Message : « Stock reçu : Béninoise, 2 casiers + 8 bouteilles » ; une commande de plusieurs produits = une seule notification (« Stock reçu : 3 produits »). Ni la mise en place du stock d'un produit qui vient d'être créé, ni une correction ou un comptage ne préviennent | Stock |
| Écart de stock | un comptage trouve moins de bouteilles que prévu | Stock |
| Dépense élevée | une dépense non annulée atteint le seuil (20 000 FCFA au départ, réglable dans Menu > Notifications, « Jamais » possible) | Bénéfice, rapports et dépenses |
| Écart de caisse | le tiroir est compté et le total ne tombe pas juste. Si c'est un caissier qui compte sa caisse : « Caisse de Awa : il manque 100 FCFA » | Caisse du gérant (tiroir) |
| Caisse clôturée | un caissier clôture sa caisse (même si le compte est bon) : « Awa a clôturé sa caisse », ou « Awa clôture : il manque 100 FCFA ». La clôture ne produit pas en plus un écart de caisse. Rouvrir une caisse ne prévient pas | Caisse du gérant (tiroir) |
| Un serveur a payé | tu encaisses la prise d'un serveur en espèces ou en MoMo (« Encaisser »). C'est le moment où il te remet l'argent. Pas pour l'ardoise. Une table payée d'un coup = une seule notification | Caisse |
| Boisson rendue | un client rend une boisson qu'il n'a pas bue (au moment de payer, ou avant : « Retour de boissons »). Annuler toute une prise par erreur ne prévient pas | Caisse |
| Remise d'un serveur | un serveur remet le reste de son argent (bouton « A payé », hors annulation) | Caisse |
| Ardoise : un client prend à crédit | une vente est mise sur l'ardoise (« Sur l'ardoise » à l'encaissement), ou une dette est notée à la main. Une ligne annulée ne prévient pas | Ardoise |
| Ardoise : un client rembourse | un client paie une partie ou tout de son ardoise (espèces ou MoMo) | Ardoise |
| Invitation acceptée | quelqu'un rejoint le bar avec son code | promoteur seulement |

Le promoteur reçoit tout. Les droits sont les mêmes que pour les écrans : sans le droit, on ne voit ni la notification dans la liste, ni le push.
Le seuil de dépense est le même pour tout le bar (réglage gardé dans le journal, il faut le droit Paramètres pour le changer).

## Règles de bon sens

- Les serveurs n'ont pas l'app : l'app ne sait qu'un client a payé que lorsque le caissier encaisse la prise. C'est donc l'encaissement qui prévient. Prendre une commande ne prévient pas, mettre une prise sur l'ardoise non plus, et vérifier ensuite un paiement MoMo ne renotifie pas.
- Une notification naît d'un **changement** (avant / après), jamais de l'état tout seul. Un bar qui s'ouvre avec un stock déjà bas ne sonne pas : c'est déjà dans « À traiter » sur l'accueil.
- À l'ouverture et après une longue absence (plus de 15 minutes), l'app se remet à jour sans rien déclencher.
- La même nouvelle (même clé) n'apparaît qu'une fois par période de 12 heures, dans la liste comme sur le téléphone.
- Un produit qui remonte au-dessus de son seuil puis redescend sonne à nouveau, mais seulement si c'est plus de 12 heures après la précédente alerte.

## Comment le push marche

1. Sur Menu > Notifications, **Activer** : le téléphone s'abonne auprès du service de push de son navigateur. L'abonnement est enregistré dans la base (`appareil_push`), lié au bar et à la personne.
2. Un téléphone **où l'app est ouverte** voit l'événement (c'est lui qui calcule avant / après). Il appelle `/api/notifier` avec son jeton de connexion.
3. `/api/notifier` demande à la base **qui doit recevoir** (`destinataires_push`, avec le jeton de la personne : la base vérifie qu'elle est membre, applique les droits et réserve la clé pour éviter les doublons). L'appareil qui a détecté n'est pas notifié lui-même.
4. La fonction envoie avec `web-push`, signé avec la clé privée VAPID. Les abonnements morts (404 / 410) sont oubliés.
5. Toucher la notification ouvre l'app sur le bon écran (`/?aller=stock`, etc.).

Aucune clé « service_role » n'est utilisée. Si le réseau coupe, l'appareil garde jusqu'à 20 signalements (6 h) et les renvoie au retour du réseau.

## Mise en place (une fois)

1. Générer une paire de clés VAPID :
   ```
   node -e "console.log(require('web-push').generateVAPIDKeys())"
   ```
2. Dans Vercel > Settings > Environment Variables :
   - `VITE_VAPID_PUBLIC_KEY` : la clé publique (utilisée à la construction, donc **redéployer** après l'avoir ajoutée)
   - `VAPID_PRIVATE_KEY` : la clé privée. **Jamais dans git, jamais dans un message.**
   - `VAPID_SUJET` (facultatif) : `mailto:ton-adresse` ou l'adresse du site
3. Redéployer. La migration `20261209000000_notifications_push.sql` s'applique toute seule au push sur `main`.
4. Sur chaque téléphone : ouvrir BarPoint, Menu > Notifications > **Activer**, accepter, puis **Envoyer un test**. Le test passe par le serveur (fonction `destinataires_test`, migration `20261215000000`), vers TOUS les téléphones du compte, celui-ci compris : s'il arrive, tout le chemin marche. Sinon l'écran dit où ça coince : téléphone non enregistré dans la base, ou envoi refusé par le service de notifications du téléphone.

Sans ces clés, la carte Notifications le dit simplement et le reste fonctionne.

## « BarPoint est déjà installée, ouvre-la depuis l'icône »

Les notifications n'arrivent que dans l'app installée. Quand quelqu'un ouvre BarPoint dans un navigateur alors qu'il l'a déjà installée, un bandeau en bas le lui dit (« Compris » le cache 3 jours). Deux façons de le savoir :

- **Android (Chrome)** : le navigateur sait lui-même si l'app est installée (`getInstalledRelatedApps`, grâce à la ligne `related_applications` du manifeste, qui contient l'adresse de production `bar-poiint.vercel.app`). Ça marche même sans compte connecté.
- **iPhone, et tout le reste** : Safari ne dit rien. L'app installée se signale au compte quand elle s'ouvre (au plus une fois par jour : table `app_installee`, compte + genre d'appareil `ios`/`android`/`pc` + date). Si le même compte ouvre ensuite BarPoint dans un navigateur du même genre d'appareil, le bandeau s'affiche. Une app jamais rouverte depuis 90 jours est oubliée. Le bouton « Je ne l'ai plus sur ton téléphone » efface la ligne et rend la proposition d'installer.

Limites : sur iPhone, le bandeau n'apparaît qu'une fois connecté dans Safari avec le même compte (avant, rien ne permet de savoir). Si quelqu'un a installé l'app sur un iPhone et se connecte avec le même compte dans Safari sur un autre iPhone, le bandeau s'affiche à tort ; il appuie sur « Compris ». Quand l'app est détectée, la grande fenêtre « Installe BarPoint » ne s'affiche plus.

## Limites à connaître

- **iPhone** : le push ne marche que si BarPoint est installé sur l'écran d'accueil (iOS 16.4 ou plus).
- Seul un appareil où **l'app est ouverte** détecte les événements. Si personne n'a l'app ouverte, il n'y a personne pour voir le stock passer sous le seuil. Dès que quelqu'un l'ouvre, il voit déjà l'état à jour (accueil « À traiter »).
- La notification « invitation acceptée » part de l'appareil de la personne invitée, donc uniquement en push (le promoteur n'a pas l'app ouverte à ce moment-là).
- Le serveur ne fait pas confiance au texte : il ne reçoit qu'un type, une clé et un nom court, et fabrique le message lui-même.
- Chrome sur Android peut retarder les push si le téléphone est en économie d'énergie poussée.

## Tests

- `./tests/lancer.sh` : détection et droits (blocs N1 à N6)
- `TESTS="base-notifications" ./tests/lancer-base.sh` : tables, fonctions, droits et doublons sur PostgreSQL
- `node tests/api-notifier.mjs` : la fonction `/api/notifier` (refus, droits, envoi, abonnements morts)
- `./tests/lancer-ui.sh` : aucun bandeau dans l'app, seuil, liens (`ui-notifications`)
- Non testable ici : l'envoi réel jusqu'au téléphone. À vérifier sur un vrai téléphone après la mise en place.

## Plusieurs téléphones, un seul compte

**Seul le promoteur** (celui qui a créé le bar) reçoit les notifications, sur tous ses téléphones, **même quand c'est lui qui fait le geste** (migration `20261217000000`). Jamais un caissier ni un gérant invité : la base ne renvoie que le rôle « gerant » (le promoteur) comme destinataire, donc même une ancienne version de l'app ne peut pas en envoyer à un invité. Un geste fait par un caissier ou un gérant (encaisser, noter une dépense...) est toujours signalé : c'est le promoteur qui est prévenu. Une même nouvelle n'est envoyée qu'une fois en 12 h (clé de dédoublonnage), même si deux téléphones la signalent.

## Session perdue

Une requête envoyée sans compte connecté reçoit « permission denied for table operation » de la base. Ce n'est pas un refus de droit : l'action reste dans la file, l'app dit « Reconnecte-toi », et tout part dans l'ordre après la reconnexion. « Me déconnecter » ne coupe que ce téléphone, pas les autres appareils du même compte.

## Qui reçoit une alerte

Le promoteur, sur tous ses téléphones inscrits, et personne d'autre. Dans l'app aussi : l'écran « Notifications » (Menu) n'existe que pour le promoteur. Pour vérifier avec un seul téléphone (celui du promoteur) : faire un encaissement, puis regarder l'écran verrouillé. « Envoyer un test » passe aussi par le serveur.

## Comment le message s'affiche sur le téléphone

Sur iPhone, iOS ajoute lui-même la ligne « from BarPoint » entre le titre et le texte. On ne peut ni la déplacer, ni la traduire. Pour qu'elle se retrouve quand même tout en bas, chaque notification est UNE seule phrase courte, mise dans le titre (« Katia a payé 12 500 FCFA en espèces »), et le texte reste vide. « from BarPoint » reste donc juste en dessous. iOS ne montre qu'une trentaine de caractères dans la bannière du haut (le reste est coupé), d'où des phrases courtes : qui, combien, comment. Le détail (la table, la valeur d'un retour de boisson) n'est plus dans la phrase. La phrase est fabriquée par `texteNotif` (écran et téléphone), et collée par `public/sw.js`.
