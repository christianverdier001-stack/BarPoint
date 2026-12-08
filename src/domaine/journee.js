// La journée d'activité. Il n'y a PLUS de coupure automatique : le promoteur, le gérant ou le caissier qui a le droit
// fait le point quand il veut (CLOTURER) et démarre une nouvelle journée quand il veut (NOUVELLE_JOURNEE). Bar du soir,
// bar de jour, bar ouvert 24 h sur 24 avec des équipes qui se relaient : l'app ne décide rien à leur place.
// (Les anciennes clôtures automatiques « à 6 h » déjà gardées dans le journal se relisent toujours.)

// Les gestes qui OUVRENT une journée : tant qu'aucun n'a eu lieu, il n'y a rien d'ouvert (régler un prix n'ouvre pas de journée).
export const OUVRENT_SOIREE = new Set([
  'PRISE', 'AJOUTER_DEPENSE', 'CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_COMPTER', 'ARDOISE_DETTE', 'ARDOISE_PAYER',
  'PERSONNEL_MVT', 'FACTURE_PAYER', 'COMMANDE_RECUE', 'FIN_SERVICE', 'RELEVE',
])

// Le nom (la date) d'une journée : celle de son ouverture. Un premier geste avant 6 h du matin compte pour la veille.
// Règle gardée telle quelle : la changer déplacerait la date des journées déjà gardées quand on relit le journal.
export const HEURE_DATE_JOUR = 6
export const jourActivite = (t) => new Date(t - HEURE_DATE_JOUR * 3600 * 1000)
