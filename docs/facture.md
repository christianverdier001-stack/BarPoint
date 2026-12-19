# Facture (reçu d'encaissement)

Une facture est construite **à partir du journal** (jamais stockée) dès qu'une prise est encaissée : espèces, Mobile Money ou ardoise. Elle porte le logo du bar (ou le logo BarPoint si le bar n'en a pas), son nom, la date et l'heure, le mode de paiement, et — pour une table payée d'un coup — toutes ses prises sur une seule facture.

## Ce que voit le client

- **En-tête** : logo du bar (`etat.logoBar`) ou logo BarPoint · nom du bar (`etat.nomBar`)
- **Facture F-000n** · heure · date longue (« Jeudi 3 Décembre 2026 »)
- **Contexte** : table(s), serveur(s), caissier (s'il y en a), n° de prise(s)
- **Lignes** : `quantité × produit — (PU) — total`, mention « Promo » si une promotion s'appliquait
- **Boissons rendues** (si retours) : listées pour information, **hors total**
- **Total** en gros
- **Paiement** : Espèces / MTN MoMo / Moov Money / Celtiis Cash (avec la référence du SMS si saisie) / **Ardoise de *client***
- Pied : « Merci de votre visite »

## Comment on l'affiche et on l'imprime

- Sur un ticket **payé** : bouton **« Facture »** à côté d'« Annuler ».
- Après un **encaissement** (prise ou table) : la facture **s'ouvre automatiquement**, avec **Imprimer** (`window.print()` + CSS `@media print`) et **Fermer**.
- Imprimer fait apparaître la boîte d'impression du navigateur : **« Enregistrer en PDF »** est proposé par le navigateur, sans rien installer.
- **Impression : deux exemplaires sur A4 paysage.** À l'écran, une seule copie. Quand on imprime, la même facture sort **deux fois côte à côte** sur une page A4 en paysage (le classique « double exemplaire » : un pour le client, un pour le bar). Chaque exemplaire a un fin cadre gris pour découper aux ciseaux. Le navigateur ouvre la boîte d'impression directement en **A4 paysage** (grâce à `@page { size: A4 landscape }`) — si ta boîte d'impression s'ouvre en portrait, choisis « Paysage » manuellement.
- **Hors ligne** : oui. Le logo du bar est dans l'état (`data:`), rien à télécharger.
- **Démo** : oui. Les prises créées dans la démo ont une facture. Les prises d'exemple au départ (sans `lePaiement`) n'en ont pas — c'est voulu.

## Décisions (D17–D20)

- **D17** — Format : `window.print()` + CSS `@media print` dans le composant. Aucune lib, aucun serveur, marche hors ligne.
- **D18** — Numérotation : `F-0001`, `F-0002`… par bar, dérivée de l'ordre des `lePaiement` dans le journal. **Aucune migration, aucune écriture.** Stable après annulation (une vente annulée garde son rang, sa facture n'est plus affichée ; la suivante prend le rang suivant).
- **D19** — Contenu : voir ci-dessus. Pas d'IFU, pas de RCCM, pas de téléphone (pas de données).
- **D20** — Immutabilité : dérivée du journal (jamais stockée). Réimprimable à l'identique.

## Ce que ça ne fait PAS (à savoir)

- Pas de reçu pour un **remboursement d'ardoise** (`ARDOISE_PAYER`) — autre flux, autre décision.
- Pas de **PDF stocké** sur un serveur : l'impression/PDF se fait dans le navigateur.
- Pas de **numéro en base** : rien à migrer, rien à synchroniser.
- Pas de **renumérotation** après suppression d'une vente annulée : les numéros sautent (F-0001, F-0003 si F-0002 est annulée) — c'est voulu pour que les numéros restent stables.
- Pas de **mise en page pour rouleau thermique** (ticket 58/80 mm) : l'impression est prévue pour du papier A4 (deux exemplaires côte à côte, paysage). Un ticket thermique demanderait une seconde mise en page.

## Tests

- `node tests/facture.mjs` — 12 tests de domaine (numérotation, regroupement table, retours, ardoise, MoMo, annulation, stabilité, promo, logo, nom).
- `bash tests/sabotage-facture.sh` — 4 sabotages prouvant que les tests savent échouer.
