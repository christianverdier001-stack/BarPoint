// Carte vide : un bar créé maintenant démarre SANS produit (le promoteur enregistre ses boissons et ses plats) ;
// les bars d'avant gardent leur carte de départ (leur journal en dépend). Sur un vrai PostgreSQL local, avec l'adaptateur.
import { admin, req, T, bilan, creerUtilisateur, creerBar, donnerCode, randomUUID } from './base-lib.mjs'
import { clientSimule } from './base-client-simule.mjs'
import * as M from './store.bundle.mjs'

const A = await creerUtilisateur('promo-neuf'), B = await creerUtilisateur('promo-ancien')
await donnerCode(A)
const neufId = await M.creerDepotSupabase({ client: clientSimule(A), etablissementId: 'x' }).creerEtablissement('Bar tout neuf', 'Bar')
const ancienId = await creerBar(B, 'Bar d’avant') // créé avec carte_vide = false : comme les bars qui existaient avant ce changement
const drapeau = async (id) => (await admin('select carte_vide from public.etablissement where id = $1', [id])).rows[0].carte_vide

T('CV1', 'Un bar créé par creer_etablissement est marqué « carte vide »', 'true', String(await drapeau(neufId)), (await drapeau(neufId)) === true)
T('CV2', 'Un bar d’avant garde son ancienne carte (marqué faux)', 'false', String(await drapeau(ancienId)), (await drapeau(ancienId)) === false)

const dNeuf = M.creerDepotSupabase({ client: clientSimule(A), etablissementId: neufId })
const lu = await dNeuf.charger()
T('CV3', 'Ouvrir un bar neuf : aucune boisson ni aucun plat, aucun stock', '0 produit, stock vide, carteVide=true', `${lu.etat.produits.length} produit, ${Object.keys(lu.etat.stock).length} stock, carteVide=${lu.carteVide}`, lu.etat.produits.length === 0 && Object.keys(lu.etat.stock).length === 0 && lu.carteVide === true)

const dAncien = M.creerDepotSupabase({ client: clientSimule(B), etablissementId: ancienId })
const luA = await dAncien.charger()
const nbExemple = M.etatVide('x').produits.length
T('CV4', 'Ouvrir un bar d’avant : sa carte de départ est intacte (les produits d’exemple y sont toujours)', `${nbExemple} produits, carteVide=false`, `${luA.etat.produits.length} produits, carteVide=${luA.carteVide}`, nbExemple > 0 && luA.etat.produits.length === nbExemple && luA.carteVide === false)

// le promoteur enregistre un produit, recharge, le retrouve ; il peut le vendre
let N = 0
const LE0 = Date.UTC(2026, 11, 15, 20, 0)
const faire = async (depot, e, geste) => { const act = { heure: '21:00', opId: randomUUID(), le: LE0 + ++N * 1000, ...geste }; const { apres, operation } = depot.appliquer(e, act); const envoi = operation ? await depot.envoyer(operation) : null; return { etat: apres, envoi } }
let e = lu.etat
const r1 = await faire(dNeuf, e, { type: 'PRODUIT_SAUVER', produit: { nom: 'Bière 65cl', prix: 700, categorie: 'Bières', suivi: true, recu: 24, seuil: 6, taille: 1 } })
e = r1.etat
const relu = await M.creerDepotSupabase({ client: clientSimule(A), etablissementId: neufId }).charger()
const p = relu.etat.produits[0]
T('CV5', 'Un produit enregistré par le promoteur est gardé : après rechargement il est seul sur la carte, avec son prix et son stock', '1 produit « Bière 65cl » 700 FCFA, stock 24', `${relu.etat.produits.length} produit ${p?.nom} ${p?.prix} FCFA, stock ${relu.etat.stock[p?.id]?.recu}`, r1.envoi?.statut === 'enregistree' && relu.etat.produits.length === 1 && p.nom === 'Bière 65cl' && p.prix === 700 && relu.etat.stock[p.id]?.recu === 24)

// la base ne laisse personne changer le marqueur à la main (ni le promoteur, ni un compte ordinaire)
const maj = await req(A, 'update public.etablissement set carte_vide = false where id = $1', [neufId])
const apres = await drapeau(neufId)
T('CV6', 'Un promoteur ne peut pas modifier le marqueur « carte vide » de son bar', 'refus, toujours true', `${maj.error ? 'refus' : 'accepté'}, ${apres}`, !!maj.error && apres === true)

// un deuxième bar neuf, lui aussi vide ; le premier n'a pas bougé
const C = await creerUtilisateur('promo-deux'); await donnerCode(C)
const deux = await req(C, "select public.creer_etablissement('Deuxième neuf', '') as id")
T('CV7', 'Chaque bar créé ensuite démarre vide aussi', 'true', String(deux.error ? deux.error.message : await drapeau(deux.rows[0].id)), !deux.error && (await drapeau(deux.rows[0].id)) === true)

bilan('base-carte-vide')
