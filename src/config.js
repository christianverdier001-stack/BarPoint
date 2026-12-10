// Réglages publics de l'application. Tout ce qui est ici est visible par quiconque ouvre l'application : aucun secret.
// Numéro WhatsApp qui reçoit les demandes « Je veux BarPoint » : indicatif du Bénin (229) + numéro à 10 chiffres, sans « + » ni espaces.
export const WHATSAPP_DEMANDES = '2290196159994'

// Prix de l'abonnement BarPoint (un seul abonnement, toutes les fonctions) : [nombre de mois, prix en FCFA]. Affichés sur l'écran de fin de période.
// Pour changer un prix, c'est ici et nulle part ailleurs. Le montant n'est jamais débité par l'application : le fondateur active l'accès après paiement.
export const TARIFS = [[1, 5000], [3, 14000], [6, 27000], [12, 50000]]
