// Qui a le droit de quoi, et ce qui est gardé dans le journal. SOURCE UNIQUE.
// Le SQL de la base (supabase/migrations/..._droits.sql) est GÉNÉRÉ à partir de ce fichier (npm run base:generer).
// Un test vérifie que chaque geste du réducteur est classé ici : on ne peut pas en ajouter un sans décider de ses droits.
// Pur : aucune dépendance.

// Gestes qui restent sur l'appareil : écran, démo, passage au vrai bar, import complet, date de la dernière copie.
// Ils ne partent jamais dans le journal d'une base.
export const LOCAUX = new Set([
  'SET_QTE', 'RETIRER_DU_PANIER', 'SET_TABLE', 'VIDER_PANIER', 'CHOISIR_SERVEUR',
  'FIN_INTRO', 'OUVRIR_OFFRE', 'FERMER_OFFRE', 'TOAST', 'FERMER_TOAST', 'FERMER_SUCCES',
  'COPIE_FAITE', 'SIMULER_EQUIPE', 'REMETTRE_DEMO', 'EFFACER_DEMO', 'COMMENCER_REEL', 'RESTAURER',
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
  'AFFECTER_CAISSIER', 'CAISSE_CLOTURER', 'CAISSE_ROUVRIR', 'CLOTURER', 'CORRECTION_OUVRIR', 'CORRECTION_FERMER', 'NOUVELLE_JOURNEE', 'NOM_BAR', 'LOGO_BAR', 'RELEVE', 'RELEVE_ANNULER',
  'CHARGE_SAUVER', 'CHARGE_SUPPRIMER', 'CHARGE_PAYER', 'CHARGE_ANNULER_PAIEMENT', 'IMPREVU_AJOUTER', 'IMPREVU_ANNULER', // charges du mois : pas liées à la journée, donc jamais gelées
])

// ---- Après la clôture, la journée est figée ----
// Refusés dès que la journée est clôturée, même pendant une correction : une nouvelle prise n'a pas sa place dans une journée passée.
export const GEL_TOTAL = new Set(['PRISE'])
// Refusés une fois clôturée, SAUF pendant une correction ouverte par le gérant.
export const GELEES = new Set([
  'ENCAISSER_COMMANDE', 'ENCAISSER_TABLE', 'RETOUR_COMMANDE', 'ANNULER_COMMANDE', 'ANNULER_VENTE',
  'REMISE', 'ANNULER_REMISE', 'FIN_SERVICE', 'ROUVRIR_SERVICE',
  'ARDOISE_PAYER', 'ARDOISE_ANNULER', 'AJOUTER_DEPENSE', 'SUPPRIMER_DEPENSE',
  'CAISSE_FOND', 'CAISSE_MOUVEMENT', 'CAISSE_ANNULER', 'CAISSE_COMPTER', 'CAISSE_CLOTURER', 'CAISSE_ROUVRIR', 'MOMO_STATUT', 'MOMO_CONTROLE', 'RELEVE', 'RELEVE_ANNULER',
])
// Les gestes qui font bouger le tiroir sont gelés aussi, mais seulement dans ce cas précis : { geste: [champ, valeur] }
export const GEL_TIROIR = {
  PERSONNEL_MVT: ['source', 'tiroir'],
  FACTURE_PAYER: ['source', 'tiroir'],
  COMMANDE_RECUE: ['paiement', 'tiroir'],
  ARDOISE_AVOIR_SOLDER: ['mode', 'rembourse'],
}
export const toucheLeTiroir = (a) => { const c = GEL_TIROIR[a.type]; return !!c && a[c[0]] === c[1] }

// ---- Ce qui change l'état de la journée (la base en tient la même comptabilité) ----
//   CLOTURER : clôturée   | CORRECTION_OUVRIR : correction ouverte (journée clôturée requise)
//   CORRECTION_FERMER : correction fermée | NOUVELLE_JOURNEE : ni clôturée ni en correction

export const estGarde = (type) => !LOCAUX.has(type)
export const peutServeur = (type) => SERVEUR_PEUT.has(type)
// Tous les gestes classés (gardés ou locaux)
export const TOUS_LES_GESTES = [...LOCAUX, ...SERVEUR_PEUT, ...GERANT_SEUL]

// ======================================================================================================
// COMPTES UTILISATEURS : ce qu'un compte invité (caissier, gérant adjoint...) a le droit de voir et de faire.
// Le promoteur (celui qui a créé le bar) a tous les droits, toujours. Les serveurs n'ont pas de compte.
// ======================================================================================================
// Chaque droit : clé (gardée en base), libellé (affiché), et s'il est « secret » : les lignes du journal qui en relèvent
// ne sont PAS envoyées aux comptes qui n'ont pas ce droit (la base les retient, ce n'est pas qu'un écran caché).
export const DROITS = [
  { cle: 'caisse', nom: 'Prises, commandes et encaissements', secret: false },
  { cle: 'equipe', nom: 'Équipe (ajouter des serveurs)', secret: false },
  { cle: 'stock', nom: 'Stock, casiers et commandes de stock', secret: false },
  { cle: 'ardoise', nom: 'Ardoise (clients à crédit)', secret: false },
  { cle: 'momo', nom: 'Mobile Money', secret: false },
  { cle: 'point', nom: 'Le Point et clôture', secret: false },
  { cle: 'carte', nom: 'Carte, prix et promotions', secret: false },
  { cle: 'parametres', nom: 'Paramètres du bar', secret: false },
  { cle: 'benefice', nom: 'Bénéfice, dépenses et prix d’achat', secret: true },
  { cle: 'tiroir', nom: 'Caisse du tiroir (fond, mouvements, comptage)', secret: true },
  { cle: 'fournisseurs', nom: 'Fournisseurs et factures', secret: true },
  { cle: 'personnel', nom: 'Personnel et salaires', secret: true },
  { cle: 'charges', nom: 'Charges du mois (loyer, électricité...)', secret: true },
  // Un droit « à l'envers » : il RESTREINT. Avec lui, le compte ne voit que les serveurs qui lui sont attribués (et leur argent), pas ceux des autres caissiers.
  { cle: 'sa_caisse', nom: 'Ne voit que ses propres prises et sa propre caisse', secret: false },
]
export const CLES_DROITS = DROITS.map((d) => d.cle)
// Les droits qui DONNENT un accès. « sa_caisse » n'en fait pas partie : il restreint, donc « tout sélectionner » ne le coche jamais.
export const CLES_ACCES = CLES_DROITS.filter((c) => c !== 'sa_caisse')
export const aTousLesAcces = (valeur = []) => CLES_ACCES.every((c) => valeur.includes(c))
export const avecTousLesAcces = (valeur = []) => [...new Set([...valeur, ...CLES_ACCES])] // garde « sa_caisse » tel que le promoteur l'a mis
export const DROITS_SECRETS = DROITS.filter((d) => d.secret).map((d) => d.cle)

// Les rôles proposés : un point de départ, que le promoteur peut ajuster case par case.
export const ROLES_UTILISATEUR = [
  { libelle: 'Gérant', droits: CLES_ACCES.filter((c) => c !== 'parametres' && c !== 'personnel' && c !== 'charges') }, // jamais « sa_caisse » : un gérant voit tout le bar
  { libelle: 'Caissier', droits: ['caisse', 'ardoise', 'momo', 'point'] },
  { libelle: 'Autre', droits: ['caisse'] },
]

// Quel droit faut-il pour écrire chaque geste gardé dans le journal ? (chaque geste gardé doit y figurer : test T16)
export const DROIT_DU_GESTE = {
  PRISE: 'caisse', ENCAISSER_COMMANDE: 'caisse', ENCAISSER_TABLE: 'caisse', RETOUR_COMMANDE: 'caisse', ORDER_TABLE: 'caisse',
  ANNULER_COMMANDE: 'caisse', ANNULER_VENTE: 'caisse', REMISE: 'caisse', ANNULER_REMISE: 'caisse',
  AJOUTER_SERVEUR: 'equipe', AFFECTER_CAISSIER: 'equipe',
  AJOUTER_CASIERS: 'stock', COMMANDE_ENREGISTRER: 'stock', COMMANDE_RECUE: 'stock', COMMANDE_ANNULER: 'stock', STOCK_COMPTER: 'stock', STOCK_ECART_REGLER: 'stock', ECART_IGNORER: 'stock',
  CLIENT_SAUVER: 'ardoise', CLIENT_SUPPRIMER: 'ardoise', ARDOISE_DETTE: 'ardoise', ARDOISE_PAYER: 'ardoise', ARDOISE_ANNULER: 'ardoise', ARDOISE_AVOIR_SOLDER: 'ardoise',
  MOMO_STATUT: 'momo', MOMO_CONTROLE: 'momo',
  FIN_SERVICE: 'point', ROUVRIR_SERVICE: 'point', CLOTURER: 'point', CORRECTION_OUVRIR: 'point', CORRECTION_FERMER: 'point', NOUVELLE_JOURNEE: 'point', RELEVE: 'point', RELEVE_ANNULER: 'point',
  PRODUIT_SAUVER: 'carte', PRODUIT_ACTIF: 'carte', PROMO_SAUVER: 'carte', PROMO_ACTIF: 'carte', PROMO_SUPPRIMER: 'carte',
  REGLAGE: 'parametres', MOYEN: 'parametres', NOM_BAR: 'parametres', LOGO_BAR: 'parametres',
  AJOUTER_DEPENSE: 'benefice', SUPPRIMER_DEPENSE: 'benefice',
  CAISSE_FOND: 'tiroir', CAISSE_MOUVEMENT: 'tiroir', CAISSE_ANNULER: 'tiroir', CAISSE_COMPTER: 'tiroir',
  CAISSE_CLOTURER: 'tiroir', CAISSE_ROUVRIR: 'parametres', // un caissier clôture sa caisse ; seul le promoteur la rouvre
  FOURNISSEUR_SAUVER: 'fournisseurs', FOURNISSEUR_SUPPRIMER: 'fournisseurs', FACTURE_AJOUTER: 'fournisseurs', FACTURE_PAYER: 'fournisseurs',
  PRESENCE: 'personnel', SALAIRE: 'personnel', PERSONNEL_MVT: 'personnel', PERSONNEL_ANNULER: 'personnel', PERSONNEL_RAZ: 'personnel',
  CHARGE_SAUVER: 'charges', CHARGE_SUPPRIMER: 'charges', CHARGE_PAYER: 'charges', CHARGE_ANNULER_PAIEMENT: 'charges', IMPREVU_AJOUTER: 'charges', IMPREVU_ANNULER: 'charges',
}
