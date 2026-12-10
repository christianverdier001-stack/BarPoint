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
- Passer le statut à `actif` supprime toute date limite.

## Bars existants

La migration `20261225000100_essai_bars_existants.sql` passe les bars « actif » sans date et sans décision du fondateur en « essai », avec fin = création + 30 jours. Elle est rejouable sans effet. Un bar suspendu, un bar déjà daté ou un bar dont le fondateur a décidé le statut n'est pas touché. Pour garder un bar gratuit, le passer à `actif` dans la console.

## Limites connues

- Les fenêtres sont dans l'application seulement, pas de notification sur un téléphone fermé.
- Hors ligne, le mur utilise l'heure du téléphone et la date mise en cache. La base reste l'autorité pour les écritures. Seule faille : un téléphone dont l'heure est reculée voit l'application, mais ses gestes seront refusés à la synchronisation.
