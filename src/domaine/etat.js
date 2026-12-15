// L’état de départ : la démo, et un vrai bar vide.
import { ARDOISE_DEPART, BAR, CHARGES_DEPART, IMPREVUS_DEPART, PAIEMENTS_CHARGES_DEPART, CLIENTS_DEPART, COURBE_DEPART, DEPART, FACTURES_DEPART, FOURNISSEURS_DEPART, MOMO_DEPART, PERSONNEL_DEPART, PRODUITS, PROMOS_DEPART, REGLAGES_DEPART } from '../data'

export const copie = (o) => JSON.parse(JSON.stringify(o))

export function etatDepart() {
  return {
    ...copie({
      serveurs: DEPART.serveurs,
      ventes: DEPART.ventes,
      stock: DEPART.stock,
      depenses: DEPART.depenses,
      panier: DEPART.panier,
      journal: DEPART.journal,
      mouvements: DEPART.mouvements,
      courbe: COURBE_DEPART,
      reglages: REGLAGES_DEPART,
      produits: PRODUITS, // la carte : modifiable par le gérant
      promos: PROMOS_DEPART,
      commandesF: [], // commandes au fournisseur, en attente de livraison
      caisse: DEPART.caisse,
      caissesC: {}, // plusieurs caissiers : la caisse de chacun { fond, mouvements, comptage, cloture }, par compte de caissier (la caisse principale reste `caisse`)
      momo: MOMO_DEPART, // paiements Mobile Money à vérifier
      fournisseurs: FOURNISSEURS_DEPART,
      clients: CLIENTS_DEPART, // les clients qui ont une ardoise
      ardoise: ARDOISE_DEPART, // leurs dettes et leurs remboursements
      personnel: PERSONNEL_DEPART, // le compte de chaque employé
      presence: {}, // présent ou absent ce soir (sinon : présent s'il a travaillé)
      factures: FACTURES_DEPART, // ce que le bar doit aux fournisseurs
      momoControle: { mtn: null, moov: null, celtiis: null }, // ce que le gérant a vraiment reçu sur chaque compte
      charges: CHARGES_DEPART, // les charges qui reviennent chaque mois : loyer, électricité, eau, internet...
      paiementsCharges: PAIEMENTS_CHARGES_DEPART, // ce qui a été payé, mois par mois
      imprevus: IMPREVUS_DEPART, // les dépenses d'un seul mois qui ne reviennent pas (panne, réparation...)
    }),
    inventaire: null, // dernier comptage
    reel: false, // false = démo (rien n'est gardé), true = vrai bar (tout est gardé sur le téléphone)
    nomBar: BAR.nom,
    typeBar: BAR.type, // petite ligne sous le nom (démo)
    logoBar: '', // le logo du bar (image réduite, texte « data: »), vide = pas de logo
    archive: [], // une ligne par jour, calculée à partir des journées gardées (c'est ce que lisent les Rapports)
    soirees: [], // le détail complet de chaque journée clôturée (tickets, dépenses, MoMo, caisse...)
    traces: [], // journal permanent : annulations, corrections, décisions. Jamais effacé.
    soireeId: null, // la journée clôturée qui est encore affichée (corrigeable)
    releves: [], // les changements d'équipe de la journée en cours : { id, le, heure, de, a, compte, attendu, ecart, vendu, annulee? }
    correction: null, // { motif, le, heure } tant que le gérant corrige une journée clôturée
    opsFaites: [], // les dernières opérations déjà appliquées : rejouer la même ne fait rien
    seq: 0,
    seqToast: 0,
    derniereCopie: null, // date de la dernière copie de sauvegarde téléchargée
    serveurId: null,
    table: '', // table ou client de la prise en cours de saisie
    cloture: false,
    toast: null,
    succes: null,
    attention: 0,
    intro: true,
    offre: false,
  }
}

// ---- Un vrai bar : on part de zéro (aucun serveur, aucun stock). La carte : celle d'exemple, sans prix d'achat, pour les bars créés avant ;
// { carteVide: true } pour un bar neuf, où le promoteur enregistre lui-même ses boissons et ses plats. L'état d'un bar du nuage est
// reconstruit en rejouant son journal sur CE départ : un bar ne change donc jamais de départ après coup (la colonne etablissement.carte_vide le retient).
export function etatVide(nomBar, { carteVide = false } = {}) {
  const base = etatDepart()
  return {
    ...base,
    serveurs: [],
    ventes: {},
    stock: carteVide ? {} : Object.fromEntries(Object.keys(DEPART.stock).map((id) => [id, { recu: 0 }])),
    depenses: [],
    panier: {},
    journal: [],
    mouvements: [],
    courbe: COURBE_DEPART.map((x) => ({ ...x, v: 0 })),
    produits: carteVide ? [] : PRODUITS.map(({ achat, fournisseurId, ...p }) => p),
    promos: [],
    caisse: { fond: 0, mouvements: [], comptage: null },
    momo: [],
    fournisseurs: [],
    clients: [],
    ardoise: [],
    personnel: {},
    factures: [],
    commandesF: [],
    charges: [],
    paiementsCharges: [],
    imprevus: [],
    intro: false,
    reel: true,
    nomBar: (nomBar || '').trim() || 'Mon bar',
    typeBar: '',
    logoBar: '',
    archive: [],
  }
}
