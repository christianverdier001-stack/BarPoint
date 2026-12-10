# Le mois gratuit (30 jours)

Chaque bar a un premier mois gratuit, compté depuis sa date de création. La date de fin est `etablissement.essai_fin`, posée à la création du bar (création + 30 jours).

## Ce que voit le client

- **7 jours avant la fin** : une fenêtre dans l'application, une seule fois : « Ta période gratuite finit dans 7 jours. Pour renouveler ton accès, contacte le +229 01 96 15 99 94. »
- **3 jours avant la fin** : la même fenêtre, une seule fois.
- **Après la fin** : un écran plein, impossible à fermer : « Ta période gratuite est terminée ». Boutons : écrire sur WhatsApp, appeler, « J'ai renouvelé : vérifier mon accès », se déconnecter. Les données sont gardées.
- Les fenêtres de rappel ne s'adressent qu'au promoteur. Les caissiers voient le mur, avec « Dis au promoteur du bar de contacter le … ».

Le numéro est `WHATSAPP_DEMANDES` dans `src/config.js`.

## Ce que fait la base

Le mur n'est pas la seule protection. Le trigger `operation_0_statut` refuse tout geste d'un membre d'un bar dont l'essai est terminé (`essai_termine`, code 55000), comme pour un bar suspendu (`bar_suspendu`). Le code 55000 est « transitoire » pour la synchronisation : les gestes restent dans le téléphone et partent dès que l'accès est renouvelé. Rien n'est perdu.

La lecture reste possible, pour que l'écran puisse s'afficher.

## Renouveler

Dans la console fondateur, sur le bar :
- « Prolonger l'essai » ajoute des jours.
- Pour un client qui paie : clic sur « Actif » dans la fiche du bar (voir plus bas).

## Bars existants

La migration `20261225000100_essai_bars_existants.sql` passe les bars « actif » sans date et sans décision du fondateur en « essai », avec fin = création + 30 jours. Elle est rejouable sans effet. Un bar suspendu, un bar déjà daté ou un bar dont le fondateur a décidé le statut n'est pas touché. Pour garder un bar gratuit, le passer à `actif` dans la console.

## Limites connues

- Les fenêtres sont dans l'application seulement, pas de notification sur un téléphone fermé.
- Hors ligne, le mur utilise l'heure du téléphone et la date mise en cache. La base reste l'autorité pour les écritures. Seule faille : un téléphone dont l'heure est reculée voit l'application, mais ses gestes seront refusés à la synchronisation.

## Abonnement payé : 1, 3, 6 ou 12 mois

### Comment activer un bar qui a payé

Console fondateur, ouvrir le bar, puis cliquer sur **« Actif »** dans la ligne Statut. Une petite fenêtre s'ouvre, avec **1 mois, 3 mois, 6 mois, 12 mois** et **Offrir sans fin** (rien n'est choisi d'avance). Elle montre la date de fin et demande une note (montant, mode de paiement : elle va dans le journal). On confirme, c'est fait. Il n'y a plus de façon de passer un bar à « Actif » sans choisir une durée (ou « Offrir sans fin »), donc plus de bar actif oublié sans date de fin.

- Le bar passe « actif » avec une **date de fin d'abonnement**.
- Les mois commencent à la **fin de l'accès en cours** s'il n'est pas fini : un bar qui paie à 5 jours de la fin de son essai ne perd pas ces 5 jours. Si l'accès est déjà fini (ou le bar suspendu), les mois commencent maintenant.
- **Renouveler** : même geste, avant ou après la fin. Avant la fin, les mois s'ajoutent à la fin de l'abonnement en cours.
- **Offrir sans fin** : « actif » sans date. Pour un bar que tu offres : il ne sera jamais relancé. Tous les bars « actif » qui existaient avant restent comme ça.

### Ce que voit le client

Comme pour la période gratuite : une fenêtre 7 jours puis 3 jours avant la fin (« Ton abonnement finit dans 7 jours. Pour renouveler ton accès, contacte le … »), puis, après la fin, l'écran plein « Ton abonnement est terminé » avec le numéro. Quand tu renouvelles, la fin avance : les messages de la nouvelle fin reviennent à leur tour (7 jours puis 3 jours avant elle).

### Ce que voit la console

Pastilles « Abonnement bientôt fini » (7 jours ou moins) et « Abonnement terminé » sur la ligne du bar, et la fin d'abonnement dans la fiche et l'export CSV.

### Détails

- La base refuse les gestes d'un abonnement terminé (`abonnement_termine`, 55000), comme pour l'essai : ils restent dans le téléphone et partent au renouvellement.
- « Réactiver » un bar suspendu le remet comme il était : « actif » s'il avait un abonnement, « en essai » s'il était en période gratuite (avant, il devenait « actif » sans fin).
- Chaque activation est dans le journal de la plateforme : durée, date de fin, note.
- Migration `20261227000000_abonnement.sql`. Tests : `tests/base-admin.mjs` AD46 à AD57, `tests/tests.mjs` AA1 à AA7, `tests/ui-admin.js` G1 à G8, `tests/ui-bar-suspendu.js` Q1 à Q7.

## Un seul mois gratuit par personne (anti-doublons)

Le risque : quelqu'un dont le mois est fini ouvre un autre compte (autre e-mail, autre téléphone) pour recommencer un mois.

### Ce que le système reconnaît

| Signal | Force | Comment |
|---|---|---|
| Même e-mail « réel » | Fort | Gmail ignore les points et ce qui suit « + » : `jean.dupont+2@gmail.com` et `jeandupont@gmail.com` sont la même boîte. La base compare l'e-mail ainsi « nettoyé ». |
| Même appareil | Fort | Un identifiant au hasard est gardé dans le navigateur (`barpoint-appareil`). L'app l'envoie à la base juste après la création du bar. |
| Même réseau (adresse IP) | Indice | Gardée seulement sous forme hachée. Sur mobile au Bénin, beaucoup de gens partagent la même adresse : ce n'est jamais une preuve. |
| Même nom de bar | Indice | À l'accent et à la ponctuation près. |

### Ce que ça change

- **Signal fort** : le nouveau bar ne reçoit pas un nouveau mois. Sa fin d'essai est celle du bar précédent (donc, si l'ancien essai est fini, il voit tout de suite l'écran « période gratuite terminée »). Si la personne est déjà cliente (statut « actif »), rien ne change : elle a un mois normal.
- **Indice** : rien ne change tout seul. Le fondateur voit une pastille « Même réseau » ou « Même nom » dans la console.
- Le fondateur garde le dernier mot : « Prolonger l'essai » ou le passer à « actif » lève la restriction, et elle ne revient pas toute seule (elle ne s'applique qu'à la création du bar).
- Chaque restriction est écrite dans le journal de la plateforme (action « doublon »).

Dans la console : une pastille orange par ressemblance, sur la ligne du bar et dans sa fiche, et un filtre « Doublons » qui ne compte que les signaux forts. Jamais d'e-mail, d'adresse ni d'identifiant d'appareil des autres bars.

### Ce que ça ne peut pas faire

- Un autre téléphone, **et** une autre boîte e-mail, **et** un navigateur vidé : rien ne reconnaît cette personne.
- Bloquer par adresse IP ou par pays n'est pas une bonne idée : beaucoup de clients légitimes partagent la même adresse mobile, l'adresse change entre wifi et 4G, et un VPN contourne un filtre par pays. L'adresse IP reste donc un indice, jamais un blocage.
- Le seul moyen vraiment solide : exiger un numéro de téléphone vérifié par SMS ou WhatsApp à l'ouverture du compte. C'est un service payant (chaque code coûte quelques francs), à décider plus tard.

### Fonctionnement technique

- Migration `20261226000000_anti_doublons.sql` : table `bar_empreinte` (fermée à tous les comptes), un trigger à la création du bar, la fonction `enregistrer_appareil` (une seule fois par bar, par son gérant, dans le jour qui suit la création) et `admin_doublons` (fondateur seulement).
- Tout est dans des blocs qui avalent les erreurs : la création d'un bar ne peut pas échouer à cause de cette mémoire.
- Les comptes de test (`test-barpoint-…@gmail.com`) sont hors de la règle (migration `20261226000100`) : sinon les tests réels se bloqueraient entre eux 30 jours après le premier.
- Un bar supprimé par le fondateur laisse sa trace : un essai consommé reste consommé.
- Les anciens bars sont retenus par leur e-mail nettoyé et leur nom (pas d'appareil ni de réseau : on ne les a jamais vus). Les doublons déjà présents apparaissent donc dans la console dès la mise en ligne.
- Le sel qui sert à hacher les adresses est créé dans la base à la migration. Il n'est écrit nulle part dans le dépôt.
- Tests : `tests/base-doublons.mjs` (D1 à D31), `tests/tests.mjs` AD1c à AD4c, `tests/ui-admin.js` F1 à F6.

## Les prix affichés
Un seul abonnement, toutes les fonctions. Le mur de fin de période montre les prix au promoteur (pas aux caissiers) : 1 mois 5 000, 3 mois 14 000, 6 mois 27 000, 12 mois 50 000 FCFA, avec l'économie par rapport à 1 mois. Ils sont définis à un seul endroit : `TARIFS` dans `src/config.js`. Pour les changer, modifier ce tableau et pousser. L'application ne débite rien : le promoteur paie par WhatsApp ou par téléphone, puis tu actives son accès dans la console (clic sur « Actif »).

## Où le statut s'affiche
- **Console :** chaque bar porte son statut avec la durée du dernier abonnement activé : « Actif · 1 mois », « Actif · 3 mois », « Actif · 6 mois », « Actif · 12 mois », « Actif · à vie » (accès offert sans fin). Un bar actif dont la durée n'est pas connue (activé avant cette version) reste « Actif » tout court. Cette durée vient de la colonne `abonnement_mois`, remplie par « Activer » dans la console. Un renouvellement remplace la durée par celle du dernier achat.
- **Écran d'accueil du bar :** une pastille à côté de « Promoteur », visible par le promoteur seulement : « Essai · 12 jours restants », « Actif · 3 mois » ou « Actif · à vie ». Rien pour un bar suspendu ou résilié (le bandeau rouge en parle).
