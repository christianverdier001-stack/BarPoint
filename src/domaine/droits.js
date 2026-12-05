// Qui a le droit de quoi, et ce qui est gardé dans le journal. SOURCE UNIQUE.
// Le SQL de la base (supabase/migrations/..._droits.sql) est GÉNÉRÉ à partir de ce fichier (npm run base:generer).
// Un test vérifie que chaque geste du réducteur est classé ici : on ne peut pas en ajouter un sans décider de ses droits.
// Pur : aucune dépendance.

// Gestes qui restent sur l'appareil : écran, démo, passage au vrai bar, import complet, date de la dernière copie.
// Ils ne partent jamais dans le journal d'une base.
export const LOCAUX = new Set([
  'SET_QTE', 'RETIRER_DU_PANIER', 'SET_TABLE', 'VIDER_PANIER', 'CHOISIR_SERVEUR',
  'FIN_INTRO', 'OUVRIR_OFFRE', 'FERMER_OFFRE', 'TOAST', 'FERMER_TOAST', 'FERMER_SUCCES',
  'COPIE_FAITE', 'SIMULER_EQUIPE', 'REMETTRE_DEMO', 'COMMENCER_REEL', 'RESTAURER',
])

// Ce qu'un compte « serveur » aurait le droit d'écrire. Tout le reste est réservé au gérant.
export const SERVEUR_PEUT = new Set(['PRISE', 'ENCAISSER_COMMANDE', 'ENCAISSER_TABLE', 'RETOUR_COMMANDE'])

// Gestes gardés et réservés au gérant (tout ce qui est gardé et pas dans SERVEUR_PEUT).
export const GERANT_SEUL = new Set([
  'ORDER_TABLE', 'ANNULER_COMMANDE', 'ANNULER_VENTE', 'AJOUTER_SERVEUR', 'REMISE', 'ANNULER_REMISE', 'FIN_SERVICE', 'ROUVRIR_SERVICE',
  'AJOUTER_CASIERS', 'COMMANDE_ENREGISTRER', 'COMMANDE_RECUE', 'COMMANDE_ANNULER', 'STOCK_COMPTER', 'STOCK_ECART_REGLER',
  'CLIENT_SAUVER', 'CLIENT_SUPPRIMER', 'ARDOISE_DETTE', 'ARDOISE_PAYER', 'ARDOISE_ANNULER', 'ARDOISE_AVOIR_SOLDER',
  'PRESENCE', 'SALAIRE', 'PERSONNEL_MVT', 'ECART_IGNORER', 'PERSONNEL_ANNULER', 'PERSONNEL_RAZ',
  'FOURNISSEUR_SAUVER', 'FOURNISSEUR_SUPPRIMER', 'FACTURE_AJOUTER', 'FACTURE_PAYER', 'MOMO_STATUT', 'MOMO_CONTROLE',
  'CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_ANNULER', 'CAISSE_COMPTER', 'AJOUTER_DEPENSE', 'SUPPRIMER_DEPENSE',
  'PROMO_SAUVER', 'PROMO_ACTIF', 'PROMO_SUPPRIMER', 'PRODUIT_SAUVER', 'PRODUIT_ACTIF', 'REGLAGE', 'MOYEN',
  'CLOTURER', 'CORRECTION_OUVRIR', 'CORRECTION_FERMER', 'NOUVELLE_JOURNEE', 'NOM_BAR', 'LOGO_BAR',
  'CHARGE_SAUVER', 'CHARGE_SUPPRIMER', 'CHARGE_PAYER', 'CHARGE_ANNULER_PAIEMENT', 'IMPREVU_AJOUTER', 'IMPREVU_ANNULER', // charges du mois : pas liées à la soirée, donc jamais gelées
])

// ---- Après la clôture, la soirée est figée ----
// Refusés dès que la soirée est clôturée, même pendant une correction : une nouvelle prise n'a pas sa place dans une soirée passée.
export const GEL_TOTAL = new Set(['PRISE'])
// Refusés une fois clôturée, SAUF pendant une correction ouverte par le gérant.
export const GELEES = new Set([
  'ENCAISSER_COMMANDE', 'ENCAISSER_TABLE', 'RETOUR_COMMANDE', 'ANNULER_COMMANDE', 'ANNULER_VENTE',
  'REMISE', 'ANNULER_REMISE', 'FIN_SERVICE', 'ROUVRIR_SERVICE',
  'ARDOISE_PAYER', 'ARDOISE_ANNULER', 'AJOUTER_DEPENSE', 'SUPPRIMER_DEPENSE',
  'CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_ANNULER', 'CAISSE_COMPTER', 'MOMO_STATUT', 'MOMO_CONTROLE',
])
// Les gestes qui font bouger le tiroir sont gelés aussi, mais seulement dans ce cas précis : { geste: [champ, valeur] }
export const GEL_TIROIR = {
  PERSONNEL_MVT: ['source', 'tiroir'],
  FACTURE_PAYER: ['source', 'tiroir'],
  COMMANDE_RECUE: ['paiement', 'tiroir'],
  ARDOISE_AVOIR_SOLDER: ['mode', 'rembourse'],
}
export const toucheLeTiroir = (a) => { const c = GEL_TIROIR[a.type]; return !!c && a[c[0]] === c[1] }

// ---- Ce qui change l'état de la soirée (la base en tient la même comptabilité) ----
//   CLOTURER : clôturée   | CORRECTION_OUVRIR : correction ouverte (soirée clôturée requise)
//   CORRECTION_FERMER : correction fermée | NOUVELLE_JOURNEE : ni clôturée ni en correction

export const estGarde = (type) => !LOCAUX.has(type)
export const peutServeur = (type) => SERVEUR_PEUT.has(type)
// Tous les gestes classés (gardés ou locaux)
export const TOUS_LES_GESTES = [...LOCAUX, ...SERVEUR_PEUT, ...GERANT_SEUL]
