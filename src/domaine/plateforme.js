// CONSOLE DU FONDATEUR : ce que le fondateur voit de la liste des bars, et comment on la trie. Pur : ni React, ni réseau.
// Les données viennent des fonctions « admin_ » de la base (compteurs seulement : jamais de ventes ni de caisse).
// Un bar : { id, nom, type, cree_le, statut, essai_fin, abonnement_fin, abonnement_mois, statut_le, promoteur_email, nb_comptes, nb_invitations, derniere_activite, gestes_7j }

import { dureeAbonnement } from './abonnement.js'

export const STATUTS = ['essai', 'actif', 'suspendu', 'resilie']
export const NOM_STATUT = { essai: 'En essai', actif: 'Actif', suspendu: 'Suspendu', resilie: 'Résilié' }
// Le statut d'un bar dans la console : « Actif · 3 mois », « Actif · à vie » (la durée du dernier abonnement activé), sinon le nom du statut
export function statutAvecDuree(b) {
  const d = b?.statut === 'actif' ? dureeAbonnement(b.abonnement_mois) : ''
  return d ? `${NOM_STATUT.actif} · ${d}` : NOM_STATUT[b?.statut] || b?.statut
}
export const NOM_RAISON = { essai_fini: 'Essai terminé', essai_bientot: 'Essai bientôt fini', abonnement_fini: 'Abonnement terminé', abonnement_bientot: 'Abonnement bientôt fini', inactif: 'Aucune activité' }

// Les ressemblances avec d'autres bars (calculées par la base, jamais d'e-mail ni d'adresse). Les deux premières sont fortes, les deux autres sont des indices.
export const NOM_DOUBLON = { email: 'Même e-mail', appareil: 'Même téléphone', reseau: 'Même réseau', nom: 'Même nom' }
export const DOUBLONS_FORTS = ['email', 'appareil']
export const doublonsDe = (b) => (Array.isArray(b?.doublons) ? b.doublons.filter((r) => NOM_DOUBLON[r]) : [])
export const aDoublonFort = (b) => doublonsDe(b).some((r) => DOUBLONS_FORTS.includes(r))

const JOUR = 86400000
const t = (x) => (x ? new Date(x).getTime() : NaN)

// Pourquoi ce bar mérite un coup d'œil. Rien pour un bar suspendu ou résilié : c'est déjà une décision prise.
//   essai_fini     la fin d'essai est passée et le bar n'est pas devenu client
//   essai_bientot  la fin d'essai tombe dans les 3 jours (le moment d'appeler)
//   abonnement_fini     l'abonnement payé est fini (c'est le moment de relancer pour le renouveler)
//   abonnement_bientot  l'abonnement payé finit dans les 7 jours
//   inactif        plus rien depuis 7 jours (ou rien du tout depuis 3 jours après la création)
export function raisonsDeSurveillance(b, maintenant = Date.now()) {
  if (b.statut === 'suspendu' || b.statut === 'resilie') return []
  const r = []
  const fin = t(b.essai_fin)
  if (b.statut === 'essai' && Number.isFinite(fin)) {
    if (fin < maintenant) r.push('essai_fini')
    else if (fin - maintenant <= 3 * JOUR) r.push('essai_bientot')
  }
  const finAbo = t(b.abonnement_fin)
  if (b.statut === 'actif' && Number.isFinite(finAbo)) {
    if (finAbo < maintenant) r.push('abonnement_fini')
    else if (finAbo - maintenant <= 7 * JOUR) r.push('abonnement_bientot')
  }
  const derniere = t(b.derniere_activite), cree = t(b.cree_le)
  const inactif = Number.isFinite(derniere) ? maintenant - derniere > 7 * JOUR : Number.isFinite(cree) && maintenant - cree > 3 * JOUR
  if (inactif) r.push('inactif')
  return r
}
export const aSurveiller = (b, maintenant = Date.now()) => raisonsDeSurveillance(b, maintenant).length > 0

// Un bar ne se supprime que s'il est suspendu (la base le refuse aussi : cette règle sert à griser le bouton)
export const peutSupprimer = (b) => b.statut === 'suspendu'

// Un bar actif ou en essai peut être suspendu ; un bar résilié ne se coche pas (il n'y a rien à lui faire en groupe)
export const peutSuspendre = (b) => b.statut === 'actif' || b.statut === 'essai'
export const peutCocher = (b) => b.statut !== 'resilie'

// Jours restants d'un essai (négatif : dépassé), ou null s'il n'y a pas de fin d'essai
export const joursDEssai = (b, maintenant = Date.now()) => (Number.isFinite(t(b.essai_fin)) ? Math.ceil((t(b.essai_fin) - maintenant) / JOUR) : null)

// Jours d'abonnement restants (négatif : fini), ou null s'il n'y a pas de fin d'abonnement
export const joursAbonnement = (b, maintenant = Date.now()) => (Number.isFinite(t(b.abonnement_fin)) ? Math.ceil((t(b.abonnement_fin) - maintenant) / JOUR) : null)

// Les durées qu'on peut activer, en mois (la base n'accepte que celles-là ; 0 = accès offert, sans fin)
export const DUREES_ABONNEMENT = [1, 3, 6, 12]
const ajouterMois = (date, n) => {
  const d = new Date(date), jour = d.getDate()
  d.setDate(1); d.setMonth(d.getMonth() + n)
  d.setDate(Math.min(jour, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())) // 31 janvier + 1 mois = 28 février, comme la base
  return d
}
// Où irait l'abonnement si on active N mois maintenant ? Les mois commencent à la fin de l'accès en cours s'il n'est pas fini (aucun jour perdu).
// Même règle que la base (admin_activer_abonnement) : ceci sert seulement à montrer la date avant de confirmer.
export function finAbonnementPrevue(b, mois, maintenant = Date.now()) {
  if (!mois) return null
  let depart = maintenant
  if (b.statut === 'essai' && t(b.essai_fin) > depart) depart = t(b.essai_fin)
  if (b.statut === 'actif' && t(b.abonnement_fin) > depart) depart = t(b.abonnement_fin)
  return ajouterMois(depart, mois)
}

// Quand on réactive un bar suspendu : abonnement payé → « actif » ; sinon période gratuite connue → « essai » ; sinon « actif »
export const statutDeReactivation = (b) => (b.abonnement_fin ? 'actif' : b.essai_fin ? 'essai' : 'actif')

// Les chiffres du haut de la console
export function compteurs(bars, maintenant = Date.now()) {
  const debutMois = debutDuMois(maintenant)
  const n = (st) => bars.filter((b) => b.statut === st).length
  const enService = bars.filter((b) => b.statut !== 'resilie')
  return {
    total: bars.length, actifs: n('actif'), essai: n('essai'), suspendus: n('suspendu'), resilies: n('resilie'),
    comptes: enService.reduce((s, b) => s + (b.nb_comptes || 0), 0),
    nouveauxCeMois: bars.filter((b) => t(b.cree_le) >= debutMois).length,
    aSurveiller: bars.filter((b) => aSurveiller(b, maintenant)).length,
    doublons: bars.filter(aDoublonFort).length,
  }
}

export const TRIS = {
  recentes: ['Plus récents', (a, b) => t(b.cree_le) - t(a.cree_le)],
  anciens: ['Plus anciens', (a, b) => t(a.cree_le) - t(b.cree_le)],
  nom: ['Nom (A à Z)', (a, b) => a.nom.localeCompare(b.nom, 'fr')],
  activite: ['Activité récente', (a, b) => (t(b.derniere_activite) || 0) - (t(a.derniere_activite) || 0)],
  inactifs: ['Les plus silencieux d’abord', (a, b) => (t(a.derniere_activite) || 0) - (t(b.derniere_activite) || 0)],
  comptes: ['Plus de comptes d’abord', (a, b) => (b.nb_comptes || 0) - (a.nb_comptes || 0) || t(b.cree_le) - t(a.cree_le)],
}

const sansAccent = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Le début du mois en cours (sert aux « Nouveaux ce mois », dans les chiffres du haut comme dans la liste)
const debutDuMois = (maintenant) => { const d = new Date(maintenant); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }

// Filtrer et trier. statut : 'tous' | 'essai' | 'actif' | 'suspendu' | 'resilie' | 'surveiller' | 'doublons'
//   + 'enservice' (tout sauf les résiliés : ce que compte « Bars en service », et « Comptes » qui en additionne les comptes)
//   + 'nouveaux' (créés ce mois-ci : ce que compte « Nouveaux ce mois »)
export function filtrerBars(bars, { statut = 'tous', recherche = '', tri = 'recentes' } = {}, maintenant = Date.now()) {
  const q = sansAccent(recherche).trim()
  const mois = debutDuMois(maintenant)
  return bars
    .filter((b) => (statut === 'tous' ? true : statut === 'surveiller' ? aSurveiller(b, maintenant) : statut === 'doublons' ? aDoublonFort(b) : statut === 'enservice' ? b.statut !== 'resilie' : statut === 'nouveaux' ? t(b.cree_le) >= mois : b.statut === statut))
    .filter((b) => !q || sansAccent(`${b.nom} ${b.promoteur_email} ${b.type}`).includes(q))
    .sort((TRIS[tri] || TRIS.recentes)[1])
}

// Le fichier CSV (séparateur « ; » : c'est celui qu'Excel attend en français). Les cellules sont protégées contre l'injection de formule.
const cellule = (v) => {
  let s = String(v ?? '')
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export function bonsEnCsv(bars) {
  const tete = ['Bar', 'Type', 'Statut', 'Créé le', 'Fin d’essai', 'Fin d’abonnement', 'Comptes', 'Invitations en attente', 'Dernière activité', 'Gestes (7 jours)', 'E-mail du promoteur']
  const jour = (x) => (x ? new Date(x).toISOString().slice(0, 10) : '')
  const lignes = bars.map((b) => [b.nom, b.type, statutAvecDuree(b), jour(b.cree_le), jour(b.essai_fin), jour(b.abonnement_fin), b.nb_comptes, b.nb_invitations, jour(b.derniere_activite), b.gestes_7j, b.promoteur_email])
  return `﻿${[tete, ...lignes].map((l) => l.map(cellule).join(';')).join('\r\n')}\r\n`
}
