// Toutes les données de la maquette sont FAUSSES et écrites ici, en dur.

export const BAR = {
  nom: 'LE PLEIN PLEIN',
  type: 'Bar-Restau',
}

export const BOUTEILLES_PAR_CASIER = 12
export const SEUIL_ALERTE = 2 * BOUTEILLES_PAR_CASIER // moins de 2 casiers

// Carte de départ. suivi/stockId : le stock est suivi. taille : unités par casier (12, 24 ou 1 = à l'unité).
// seuil : alerte quand il reste moins de N casiers (ou N unités si taille = 1).
// max : alerte "trop de stock" quand il y a plus de N casiers.
// achat : prix d'achat d'un casier (ou d'une unité si taille = 1). Fausses données.
export const PRODUITS = [
  { id: 'beninoise', nom: 'Béninoise', prix: 700, categorie: 'Bières', art: 'bouteille', etiquette: '#1e9e48', stockId: 'beninoise', taille: 12, seuil: 2, max: 6, achat: 6000, fournisseurId: 'f1', actif: true },
  { id: 'beaufort', nom: 'Beaufort', prix: 800, categorie: 'Bières', art: 'bouteille', etiquette: '#d8322f', stockId: 'beaufort', taille: 12, seuil: 2, max: 6, achat: 7200, fournisseurId: 'f2', actif: true },
  { id: 'castel', nom: 'Castel', prix: 700, categorie: 'Bières', art: 'bouteille', etiquette: '#2a68c9', stockId: 'castel', taille: 12, seuil: 2, max: 6, achat: 6600, fournisseurId: 'f1', actif: true },
  { id: 'poisson', nom: 'Poisson Braisé', prix: 5000, categorie: 'Cuisine', art: 'poisson', actif: true },
  { id: 'brochettes', nom: 'Brochettes', prix: 2500, categorie: 'Cuisine', art: 'brochettes', actif: true },
  { id: 'jus', nom: "Jus d'orange", prix: 1000, categorie: 'Boissons', art: 'jus', actif: true },
]

export const CATEGORIES_DEPART = ['Bières', 'Eau', 'Boissons', 'Vins', 'Champagnes', 'Whisky', 'Liqueurs', 'Cuisine']
// Les familles de produits qui se vendent en bouteille (dessin de bouteille + couleur d'étiquette) et la couleur proposée au départ
export const COULEUR_CATEGORIE = { Bières: undefined, Eau: '#2a68c9', Vins: '#d8322f', Champagnes: '#e0a23b', Whisky: '#e0a23b', Liqueurs: '#8e44ad' }
export const COULEURS_ETIQUETTE = ['#1e9e48', '#d8322f', '#2a68c9', '#e0a23b', '#8e44ad', '#16a6b6']

export const SERVEURS = [
  { id: 'jean', nom: 'Jean', role: 'serveur', il: 'Il' },
  { id: 'mariam', nom: 'Mariam', role: 'serveuse', il: 'Elle' },
  { id: 'koffi', nom: 'Koffi', role: 'serveur', il: 'Il' },
]

export const PAIEMENTS = [
  { id: 'especes', nom: 'Espèces', emoji: '💵', momo: false },
  { id: 'mtn', nom: 'MTN MoMo', emoji: '📱', momo: true },
  { id: 'moov', nom: 'Moov Money', emoji: '📱', momo: true },
  { id: 'celtiis', nom: 'Celtiis Cash', emoji: '📱', momo: true },
]

export const TYPES_DEPENSE = [
  { id: 'glace', nom: 'Glace', emoji: '❄️' },
  { id: 'poisson', nom: 'Poisson', emoji: '🐟' },
  { id: 'gaz', nom: 'Gaz', emoji: '🔥' },
  { id: 'charbon', nom: 'Charbon', emoji: '⚫' },
  { id: 'autre', nom: 'Autre', emoji: '➕' },
]

// État de départ de la journée (187 000 FCFA vendus)
// Ce que chaque serveur est venu prendre au comptoir ce soir (= ce qu'il a servi), par produit.
const vendu = {
  jean: { beninoise: 18, beaufort: 17, castel: 16, poisson: 9, brochettes: 6, jus: 4 }, //   95 000 payés + 6 400 à encaisser
  mariam: { beninoise: 19, beaufort: 17, castel: 14, poisson: 7, brochettes: 3, jus: 4 }, // 80 000 payés + 3 200 à encaisser
  koffi: { beninoise: 5, brochettes: 2, jus: 8 }, //                                         12 000 payés + 4 500 à encaisser
}

export const REGLAGES_DEPART = {
  seuil: 2, // alerte quand il reste moins de 2 casiers
  moyens: { especes: true, mtn: true, moov: true, celtiis: true },
}

export const JOURS = [
  { id: 1, court: 'Lun' }, { id: 2, court: 'Mar' }, { id: 3, court: 'Mer' }, { id: 4, court: 'Jeu' },
  { id: 5, court: 'Ven' }, { id: 6, court: 'Sam' }, { id: 0, court: 'Dim' },
]

// Promotions de départ. mode 'horaire' : jours + heures qui se répètent ; mode 'manuel' : allumée et éteinte à la main.
// lignes : { produitId: prix promo }
export const PROMOS_DEPART = [
  { id: 'pr1', nom: 'Happy hour', mode: 'horaire', jours: [0, 1, 2, 3, 4, 5, 6], debut: '17:00', fin: '19:00', lignes: { beninoise: 500, beaufort: 600 }, actif: true },
  { id: 'pr2', nom: 'Promo Castel', mode: 'manuel', jours: [], debut: '', fin: '', lignes: { castel: 600 }, actif: true },
]

// Paiements Mobile Money de la journée (fausses données). statut : 'recu' = vu sur le téléphone du gérant, 'attendu' = à vérifier.
const mm = (id, operateur, serveurId, libelle, montant, heure, reference, statut, ticketId = null) => ({ id, operateur, reference, heure, statut, libelle, ticketParts: [{ ticketId, serveurId, montant }] })
export const MOMO_DEPART = [
  mm('m1', 'mtn', 'jean', 'Jean', 10000, '20:14', 'MP2412.2014.B31', 'recu'),
  mm('m2', 'moov', 'jean', 'Jean', 8000, '21:02', 'MV2412.2102.C07', 'recu'),
  mm('m3', 'mtn', 'jean', 'Jean', 7000, '22:20', 'MP2412.2220.D55', 'attendu'),
  mm('m4', 'mtn', 'mariam', 'Mariam', 9500, '20:40', 'MP2412.2040.A12', 'recu'),
  mm('m5', 'celtiis', 'mariam', 'Mariam', 7000, '21:25', '', 'attendu'),
  mm('m6', 'mtn', 'mariam', 'Mariam', 3500, '22:41', 'MP2412.2241.E90', 'attendu', 5),
  mm('m7', 'moov', 'koffi', 'Koffi', 6000, '20:55', 'MV2412.2055.F18', 'recu'),
  mm('m8', 'mtn', 'koffi', 'Koffi', 3000, '21:45', '', 'attendu'),
  mm('m9', 'moov', 'koffi', 'Koffi', 3000, '22:12', 'MV2412.2212.G33', 'attendu', 3),
]

// Fournisseurs de départ (noms et numéros inventés)
export const FOURNISSEURS_DEPART = [
  { id: 'f1', nom: 'Dépôt du Calavi', tel: '01 97 00 00 11' },
  { id: 'f2', nom: 'Grossiste de Cotonou', tel: '01 96 00 00 22' },
]
// Les charges du mois de la démo (fausses données). L'internet tombe dans 2 jours : la démo montre toujours une alerte à traiter.
// Le mois dernier est entièrement payé ; ce mois-ci, le loyer l'est.
const moisCle = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const maintenantDemo = new Date()
const moisPrecedentDemo = moisCle(new Date(maintenantDemo.getFullYear(), maintenantDemo.getMonth() - 1, 1))
export const CHARGES_DEPART = [
  { id: 'ch1', nom: 'Loyer', montant: 150000, jour: 5 },
  { id: 'ch2', nom: 'Électricité', montant: 45000, jour: 15, variable: true },
  { id: 'ch3', nom: 'Eau', montant: 8000, jour: 20, variable: true },
  { id: 'ch4', nom: 'Internet', montant: 25000, jour: Math.min(28, maintenantDemo.getDate() + 2) },
]
export const PAIEMENTS_CHARGES_DEPART = [
  ...CHARGES_DEPART.map((c, i) => ({ id: `pc-${c.id}-prec`, chargeId: c.id, mois: moisPrecedentDemo, montant: c.id === 'ch2' ? 47500 : c.montant, le: new Date(maintenantDemo.getFullYear(), maintenantDemo.getMonth() - 1, Math.min(c.jour, 28), 10).getTime(), heure: '10:00' })),
  { id: 'pc-ch1-cours', chargeId: 'ch1', mois: moisCle(maintenantDemo), montant: 150000, le: Date.now() - 86400000, heure: '10:00' },
]
// Un imprévu d'exemple ce mois-ci (frigo en panne) : la démo montre les deux rubriques.
export const IMPREVUS_DEPART = [
  { id: 'im1', label: 'Réparation du frigo', montant: 35000, mois: moisCle(maintenantDemo), le: Date.now() - 86400000, heure: '16:00' },
]
// Ce que le bar doit aux fournisseurs. Une dette de la veille pour la démo (fausse donnée).
export const FACTURES_DEPART = [
  { id: 'F1', fournisseurId: 'f1', montant: 18000, heure: 'Hier', motif: 'Livraison', paiements: [] },
]

// Le compte de chaque employé (fausses données). jours = soirs travaillés avant ce soir.
// type d'un mouvement : 'avance' (argent donné avant la paie), 'retenue' (argent retenu), 'paiement' (salaire payé)
export const PERSONNEL_DEPART = {
  jean: { salaire: { montant: 3000, periode: 'soir' }, jours: 18, ecartRetenu: false, mouvements: [{ id: 'p1', type: 'avance', montant: 10000, motif: 'Avance', source: 'tiroir', heure: 'Hier' }] },
  mariam: { salaire: { montant: 3000, periode: 'soir' }, jours: 20, ecartRetenu: false, mouvements: [{ id: 'p2', type: 'avance', montant: 5000, motif: 'Avance', source: 'tiroir', heure: 'Il y a 3 jours' }] },
  koffi: { salaire: { montant: 2500, periode: 'soir' }, jours: 12, ecartRetenu: false, mouvements: [] },
}

// L'ardoise : des clients de confiance qui paient plus tard (fausses données)
// limite : 0 = pas de limite. type d'une ligne : 'dette' (boissons prises) ou 'paiement' (le client rembourse)
export const CLIENTS_DEPART = [
  { id: 'c1', nom: 'Monsieur Koffi', tel: '01 97 11 22 33', limite: 30000 },
  { id: 'c2', nom: 'Tantie Rose', tel: '', limite: 20000 },
  { id: 'c3', nom: 'Papa Eric', tel: '01 96 44 55 66', limite: 0 },
]
export const ARDOISE_DEPART = [
  { id: 'a1', clientId: 'c1', type: 'dette', montant: 12000, note: 'Boissons du week-end', heure: 'Hier' },
  { id: 'a2', clientId: 'c2', type: 'dette', montant: 8000, note: 'Anniversaire', heure: 'Il y a 3 jours' },
  { id: 'a3', clientId: 'c3', type: 'dette', montant: 15000, note: 'Match de foot', heure: 'Il y a 5 jours' },
  { id: 'a4', clientId: 'c3', type: 'paiement', montant: 5000, moyen: 'Espèces', note: '', heure: 'Il y a 2 jours' },
]

export const HIER = 164000 // ventes de la veille (fausse donnée)

// Ventes par heure ce soir (somme = 187 000). Les nouvelles ventes s'ajoutent à la dernière barre.
export const COURBE_DEPART = [
  { l: '19h', v: 12000 },
  { l: '20h', v: 21000 },
  { l: '21h', v: 38000 },
  { l: '22h', v: 52000 },
  { l: '23h', v: 44000 },
  { l: '00h', v: 20000 },
]

// Journées précédentes (fausses données) : du 1er octobre au 30 novembre.
// Les 7 dernières sont écrites à la main, les autres sont fabriquées avec un petit calcul fixe.
const DERNIERES = [
  { vendu: 142500, cout: 42000, depenses: 31000, manque: 0, momo: 52000 },
  { vendu: 128000, cout: 38500, depenses: 28500, manque: 2100, momo: 47000 },
  { vendu: 156000, cout: 46000, depenses: 35000, manque: 0, momo: 58000 },
  { vendu: 171500, cout: 51000, depenses: 40000, manque: 4200, momo: 66000 },
  { vendu: 214000, cout: 64000, depenses: 52000, manque: 0, momo: 83000 },
  { vendu: 238500, cout: 71000, depenses: 58000, manque: 7700, momo: 97000 },
  { vendu: 164000, cout: 49000, depenses: 36000, manque: 0, momo: 61000 },
]
const NOMS_JOUR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const NOMS_MOIS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
const COEF_JOUR = [1.5, 0.65, 0.7, 0.75, 0.85, 1.1, 1.4]
function fabriquerHistorique() {
  const liste = []
  let graine = 7
  const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647 }
  // l'historique de démonstration se termine toujours HIER : la démo suit la vraie date
  const auj = new Date()
  const debut = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 61)
  for (let i = 0; i < 61; i++) {
    const d = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const fixe = i >= 54 ? DERNIERES[i - 54] : null
    let j
    if (fixe) j = { ...fixe }
    else {
      const vendu = Math.round((135000 * COEF_JOUR[d.getDay()] * (1 + i * 0.004) * (0.92 + hasard() * 0.16)) / 500) * 500
      j = {
        vendu,
        cout: Math.round((vendu * (0.29 + hasard() * 0.02)) / 500) * 500,
        depenses: Math.round((vendu * (0.21 + hasard() * 0.03)) / 500) * 500,
        manque: hasard() < 0.25 ? Math.round((1000 + hasard() * 7000) / 100) * 100 : 0,
        momo: Math.round((vendu * (0.33 + hasard() * 0.09)) / 500) * 500,
      }
    }
    liste.push({ iso, mois: d.getMonth(), date: `${NOMS_JOUR[d.getDay()]} ${d.getDate()} ${NOMS_MOIS[d.getMonth()]}`, ...j })
  }
  return liste
}
export const HISTORIQUE = fabriquerHistorique()

export const DEPART = {
  serveurs: SERVEURS,
  // espece = vendu en espèces, momo = vendu par Mobile Money, remis = espèces déjà remises au gérant
  ventes: {
    jean: { espece: 70000, momo: 25000, remis: 0, remises: [], fin: null, qte: vendu.jean },
    mariam: { espece: 60000, momo: 20000, remis: 0, remises: [], fin: null, qte: vendu.mariam },
    koffi: { espece: 0, momo: 12000, remis: 0, remises: [], fin: null, qte: vendu.koffi }, // tout en MoMo : rien à remettre
  },
  // stock reçu en bouteilles. 1 casier = 12 bouteilles
  stock: {
    beninoise: { recu: 10 * 12 }, // vendu 42 : reste 6 casiers + 6
    beaufort: { recu: 5 * 12 },
    castel: { recu: 3 * 12 }, //    vendu 28 : reste 8 bouteilles, alerte
  },
  depenses: [
    { id: 1, label: 'Glace', montant: 5000, heure: '18:30', caisse: true },
    { id: 2, label: 'Poisson', montant: 25000, heure: '19:10', caisse: true },
    { id: 3, label: 'Gaz', montant: 10000, heure: '20:00', caisse: true },
  ],
  // la caisse du gérant : l'argent du tiroir. fond = argent de départ le matin (fausse donnée)
  caisse: { fond: 50000, mouvements: [], comptage: null },
  // la commande démarre vide : on choisit d'abord le serveur
  panier: {},
  // derniers tickets (sous-ensemble des ventes ci-dessus, annulables)
  journal: [
    // commandes ouvertes : le serveur a pris les boissons, le client n'a pas encore payé
    { id: 8, table: 'Table 6', serveurId: 'koffi', serveur: 'Koffi', lignes: { jus: 2, brochettes: 1 }, total: 4500, paiement: null, momo: false, heure: '22:52', h: null, statut: 'ouverte' },
    { id: 7, table: 'Table 4', serveurId: 'mariam', serveur: 'Mariam', lignes: { beaufort: 4 }, total: 3200, paiement: null, momo: false, heure: '22:50', h: null, statut: 'ouverte' },
    { id: 6, table: 'Table 4', serveurId: 'jean', serveur: 'Jean', lignes: { poisson: 1, castel: 2 }, total: 6400, paiement: null, momo: false, heure: '22:48', h: null, statut: 'ouverte' },
    { id: 5, table: 'Table 2', serveurId: 'mariam', serveur: 'Mariam', lignes: { beninoise: 5 }, total: 3500, paiement: 'MTN MoMo', momo: true, heure: '22:41', h: 3, statut: 'payee' },
    { id: 4, table: 'Table 4', serveurId: 'jean', serveur: 'Jean', lignes: { poisson: 1, beninoise: 2 }, total: 6400, paiement: 'Espèces', momo: false, heure: '22:30', h: 3, statut: 'payee' },
    { id: 3, table: 'Table 6', serveurId: 'koffi', serveur: 'Koffi', lignes: { jus: 3 }, total: 3000, paiement: 'Moov Money', momo: true, heure: '22:12', h: 3, statut: 'payee' },
    { id: 2, table: 'Table 1', serveurId: 'jean', serveur: 'Jean', lignes: { brochettes: 2, castel: 2 }, total: 6400, paiement: 'Espèces', momo: false, heure: '21:55', h: 2, statut: 'payee' },
    { id: 1, table: 'Table 3', serveurId: 'mariam', serveur: 'Mariam', lignes: { poisson: 2 }, total: 10000, paiement: 'Espèces', momo: false, heure: '21:40', h: 2, statut: 'payee' },
  ],
  // journal du stock : réceptions du matin et sorties du comptoir (une par prise d'un serveur)
  mouvements: [
    { id: 18, type: 'sortie', ticketId: 8, serveurId: 'koffi', lignes: { jus: 2, brochettes: 1 }, heure: '22:52' },
    { id: 17, type: 'sortie', ticketId: 7, serveurId: 'mariam', lignes: { beaufort: 4 }, heure: '22:50' },
    { id: 16, type: 'sortie', ticketId: 6, serveurId: 'jean', lignes: { poisson: 1, castel: 2 }, heure: '22:48' },
    { id: 15, type: 'sortie', ticketId: 5, serveurId: 'mariam', lignes: { beninoise: 5 }, heure: '22:41' },
    { id: 14, type: 'sortie', ticketId: 4, serveurId: 'jean', lignes: { poisson: 1, beninoise: 2 }, heure: '22:30' },
    { id: 13, type: 'sortie', ticketId: 3, serveurId: 'koffi', lignes: { jus: 3 }, heure: '22:12' },
    { id: 12, type: 'sortie', ticketId: 2, serveurId: 'jean', lignes: { brochettes: 2, castel: 2 }, heure: '21:55' },
    { id: 11, type: 'sortie', ticketId: 1, serveurId: 'mariam', lignes: { poisson: 2 }, heure: '21:40' },
    { id: 3, type: 'reception', produitId: 'castel', n: 36, heure: '08:14' },
    { id: 2, type: 'reception', produitId: 'beaufort', n: 60, heure: '08:12' },
    { id: 1, type: 'reception', produitId: 'beninoise', n: 120, heure: '08:10' },
  ],
}
