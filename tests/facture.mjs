// Tests du domaine de la facture. Lancés par node tests/facture.mjs.
// RÈGLE du dépôt : chaque test DOIT pouvoir échouer (voir tests/sabotage-facture.sh).
import assert from 'node:assert/strict'
import { etatVide, reducteur, construireFacture, factureDe, factureDepuisIds, numeroFacture, paiementsDistincts, numeroDePaiement } from '../src/domaine/index.js'

let ok = 0, ko = 0
const test = (nom, fn) => {
  try { fn(); ok++; console.log(`  ✓ ${nom}`) }
  catch (e) { ko++; console.error(`  ✗ ${nom}: ${e.message}`) }
}

// --- Petit bac à sable pour les tests (2 serveurs, 2 produits, stock suffisant) ---
function etatTest() {
  const e = etatVide('Mon bar')
  e.serveurs = [
    { id: 's1', nom: 'Jean', role: 'serveur' },
    { id: 's2', nom: 'Mariam', role: 'serveuse' },
  ]
  e.ventes = {
    s1: { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {}, ardoise: 0 },
    s2: { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {}, ardoise: 0 },
  }
  e.produits = [
    { id: 'b1', nom: 'Béninoise', prix: 700, categorie: 'Bières', actif: true, stockId: 'b1', taille: 1 },
    { id: 'b2', nom: 'Castel', prix: 700, categorie: 'Bières', actif: true, stockId: 'b2', taille: 1 },
  ]
  e.stock = { b1: { recu: 100 }, b2: { recu: 100 } }
  return e
}

// Chaque geste a un opId et un le croissants (le tri des lePaiement est donc déterministe)
let seq = 0
const BASE = 1700000000000
const geste = (type, extra = {}) => ({ type, opId: `op${++seq}`, le: BASE + seq * 1000, heure: '20:00', ...extra })

// ---------- 1. Encaissement simple en espèces ----------
test('Encaissement simple en espèces → facture F-0001', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 3 }, table: 'Table 4' }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes', heure: '20:05' }))
  const f = factureDe(e, p)
  assert.ok(f, 'la facture doit exister')
  assert.equal(f.numero, 'F-0001')
  assert.equal(f.total, 2100)
  assert.equal(f.paiement, 'Espèces')
  assert.equal(f.tables[0], 'Table 4')
  assert.equal(f.serveurs[0], 'Jean')
  assert.equal(f.heure, '20:05')
  assert.equal(f.lignes.length, 1)
  assert.equal(f.lignes[0].quantite, 3)
  assert.equal(f.lignes[0].nom, 'Béninoise')
  assert.equal(f.lignes[0].prixUnitaire, 700)
  assert.equal(f.lignes[0].total, 2100)
  assert.equal(f.nomBar, 'Mon bar')
})

// ---------- 2. Deux encaissements → numéros successifs ----------
test('Deux encaissements → F-0001 puis F-0002', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 } }))
  const p1 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p1, paiementId: 'especes' }))
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b2: 4 } }))
  const p2 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p2, paiementId: 'especes' }))
  assert.equal(factureDe(e, p1).numero, 'F-0001')
  assert.equal(factureDe(e, p2).numero, 'F-0002')
})

// ---------- 3. Table payée d'un coup → une seule facture pour plusieurs prises ----------
test('Table payée d\'un coup → une seule facture (regroupement)', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 }, table: 'Table 4' }))
  e = reducteur(e, geste('PRISE', { serveurId: 's2', panier: { b2: 3 }, table: 'Table 4' }))
  const ids = e.journal.map((c) => c.id)
  e = reducteur(e, geste('ENCAISSER_TABLE', { cle: 'table 4', paiementId: 'especes' }))
  const f = factureDepuisIds(e, ids)
  assert.ok(f)
  assert.equal(f.numero, 'F-0001')
  assert.equal(f.total, 2 * 700 + 3 * 700)
  assert.equal(f.lignes.length, 2)
  assert.deepEqual(f.serveurs.sort(), ['Jean', 'Mariam'])
  assert.equal(f.tables[0], 'Table 4')
  assert.equal(f.nombrePrises, 2)
})

// ---------- 4. Avec retours → lignes réduites, retours listés hors total ----------
test('Encaissement avec retours → lignes réduites, retours listés', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 5 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes', retours: { b1: 2 } }))
  const f = factureDe(e, p)
  assert.equal(f.lignes[0].quantite, 3)
  assert.equal(f.total, 2100)
  assert.equal(f.retours.length, 1)
  assert.equal(f.retours[0].nom, 'Béninoise')
  assert.equal(f.retours[0].quantite, 2)
})

// ---------- 5. Vente sur ardoise → mention du client ----------
test('Vente sur ardoise → mention du client', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 }, table: 'Monsieur Koffi' }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'ardoise', nouveauClient: 'Monsieur Koffi' }))
  const f = factureDe(e, p)
  assert.equal(f.paiement, 'Ardoise')
  assert.ok(f.ardoise)
  assert.equal(f.ardoise.nom, 'Monsieur Koffi')
})

// ---------- 6. MoMo avec référence ----------
test('Encaissement MoMo → référence si présente', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'mtn', reference: 'MP2412.2241.E90' }))
  const f = factureDe(e, p)
  assert.equal(f.paiement, 'MTN MoMo')
  assert.equal(f.refMomo, 'MP2412.2241.E90')
})

// ---------- 7. Vente annulée → pas de facture ----------
test('Vente annulée → pas de facture', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes' }))
  e = reducteur(e, geste('ANNULER_VENTE', { id: p, motif: 'Erreur' }))
  assert.equal(factureDe(e, p), null)
})

// ---------- 8. Numérotation stable après annulation ----------
test('Annulation garde la numérotation stable', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 } }))
  const p1 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p1, paiementId: 'especes' }))
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b2: 2 } }))
  const p2 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p2, paiementId: 'especes' }))
  e = reducteur(e, geste('ANNULER_VENTE', { id: p1, motif: 'Erreur' }))
  assert.equal(factureDe(e, p2).numero, 'F-0002') // F-0002 n'a PAS bougé
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 1 } }))
  const p3 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p3, paiementId: 'especes' }))
  assert.equal(factureDe(e, p3).numero, 'F-0003') // nouvelle = F-0003, pas F-0001
})

// ---------- 9. Réimpression identique ----------
test('Réimpression identique (même facture deux fois)', () => {
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 3 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes' }))
  assert.deepEqual(factureDe(e, p), factureDe(e, p))
})

// ---------- 10. Logo et nom du bar ----------
test('Logo et nom du bar dans la facture', () => {
  let e = etatTest()
  e.nomBar = 'Chez Awa'
  e.logoBar = 'data:image/png;base64,AAAA'
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 1 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes' }))
  const f = factureDe(e, p)
  assert.equal(f.nomBar, 'Chez Awa')
  assert.equal(f.logoBar, 'data:image/png;base64,AAAA')
})

// ---------- 11. Mention de promo ----------
test('Mention de promo sur une ligne', () => {
  let e = etatTest()
  e.promos = [{ id: 'pr1', nom: 'Happy hour', mode: 'manuel', jours: [], debut: '', fin: '', lignes: { b1: 500 }, actif: true }]
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 2 } }))
  const p = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p, paiementId: 'especes' }))
  const f = factureDe(e, p)
  assert.equal(f.lignes[0].prixUnitaire, 500)
  assert.equal(f.lignes[0].promo, 'Happy hour')
})

// ---------- 12. Numérotation : formats et stabilité des rangs ----------
test('Numérotation : F-0001 format, rangs croissants par lePaiement', () => {
  assert.equal(numeroFacture(1), 'F-0001')
  assert.equal(numeroFacture(42), 'F-0042')
  assert.equal(numeroFacture(9999), 'F-9999')
  let e = etatTest()
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 1 } }))
  const p1 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p1, paiementId: 'especes' }))
  e = reducteur(e, geste('PRISE', { serveurId: 's1', panier: { b1: 1 } }))
  const p2 = e.journal[0].id
  e = reducteur(e, geste('ENCAISSER_COMMANDE', { id: p2, paiementId: 'especes' }))
  const rangs = paiementsDistincts(e)
  assert.equal(rangs.length, 2)
  assert.equal(numeroDePaiement(e, rangs[0]), 1)
  assert.equal(numeroDePaiement(e, rangs[1]), 2)
})

console.log(`\nRÉSUMÉ facture : ${ok} OK, ${ko} ÉCHEC`)
if (ko > 0) process.exit(1)
