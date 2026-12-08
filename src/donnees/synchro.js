// La file d'attente : les opérations qui doivent partir vers la base, gardées DANS LE TÉLÉPHONE, envoyées une par une, dans l'ordre.
// Pas de React ici : ce fichier se teste seul (tests/base-synchro.mjs).
//
// Ce que la file garantit :
//   - une opération ajoutée est écrite dans le téléphone AVANT toute tentative d'envoi : fermer la page ne la perd pas ;
//   - l'ordre est respecté (un seul envoi à la fois) ;
//   - pas de réponse de la base (réseau coupé) : l'opération reste en tête, on réessaie plus tard (2 s, 4 s, 8 s... jusqu'à 60 s) ;
//   - la même opération peut être renvoyée autant de fois qu'il faut : la base la reconnaît (même identifiant), jamais de doublon ;
//   - la base REFUSE (droit, journée clôturée...) : l'opération sort de la file, le refus est gardé et montré, la suite continue ;
//   - la connexion a expiré : rien n'est jeté, on attend que la personne se reconnecte.
//
// Ce qu'elle ne garantit pas : qu'une opération refusée soit rejouée (elle est perdue, avec la raison affichée) ;
// ni qu'elle marche si le navigateur vide le stockage du téléphone.

const FORMAT = 1
const GARDER_REFUS = 20
export const DELAI_MIN = 2000
export const DELAI_MAX = 60000

// Erreurs de la base qui ne disent rien sur l'opération elle-même : on réessaie, on ne la jette pas.
// 08 connexion, 40 conflit de transaction, 53 ressources, 54 limite, 55 verrou, 57 arrêt/délai dépassé, 58 système, XX interne, PGRST000-003 connexion.
export const transitoire = (code) => !code || /^(08|40|53|54|55|57|58|XX)/.test(String(code)) || /^PGRST00[0-3]$/.test(String(code))
// Connexion expirée ou absente : à réparer en se reconnectant, pas en jetant l'opération.
export const connexionPerdue = (r) => r.code === 'PGRST301' || r.code === 'PGRST302' || /jwt|non_authentifie|not authenticated|permission denied for (table|schema|sequence|function)/i.test(String(r.raison || ''))
// (« permission denied for table operation » : la requête est partie SANS compte connecté, la base la traite en visiteur. Ce n'est jamais un vrai refus de droit : ceux-là ont un code de la base, comme droit_manquant.)

export function creerSynchro({ envoyer, stockage, cle, surChangement = () => {}, planifier = (fn, ms) => setTimeout(fn, ms), annuler = (t) => clearTimeout(t) }) {
  if (typeof envoyer !== 'function' || !cle) throw new Error('creerSynchro : envoyer et cle sont obligatoires')
  let file = []
  let refus = []
  let enCours = false
  let horsLigne = false
  let connexionRequise = false
  let stockageOk = true
  let derniere = null // heure de la dernière opération confirmée par la base
  let essais = 0
  let minuteur = null

  const lire = () => {
    let brut = null
    try { brut = stockage?.getItem(cle) } catch { /* le navigateur refuse la lecture */ }
    if (!brut) return
    try {
      const o = JSON.parse(brut)
      if (!o || o.v !== FORMAT || !Array.isArray(o.file)) throw new Error('format')
      file = o.file.filter((x) => x && typeof x.id === 'string' && typeof x.type === 'string' && x.charge && typeof x.saisi_le === 'string')
      refus = Array.isArray(o.refus) ? o.refus.slice(-GARDER_REFUS) : []
    } catch {
      // un contenu abîmé n'est jamais écrasé en silence : on en garde une copie
      try { stockage.setItem(`${cle}-abimee`, brut) } catch { /* rien */ }
    }
  }
  const ecrire = () => {
    try { stockage.setItem(cle, JSON.stringify({ v: FORMAT, file, refus })); stockageOk = true } catch { stockageOk = false }
  }
  const etat = () => ({ nbEnAttente: file.length, enCours, horsLigne, connexionRequise, stockageOk, refus: refus.slice(), derniere, essais })
  const dire = () => { try { surChangement(etat()) } catch { /* l'affichage ne doit jamais casser la file */ } }

  const planifierEssai = () => {
    if (minuteur) return
    const ms = Math.min(DELAI_MAX, DELAI_MIN * 2 ** Math.min(essais, 10))
    essais++
    minuteur = planifier(() => { minuteur = null; return vider() }, ms)
  }
  const arreterEssai = () => { if (minuteur) { annuler(minuteur); minuteur = null } }

  async function vider() {
    if (enCours) return
    enCours = true
    dire()
    try {
      while (file.length) {
        const op = file[0]
        let r
        try { r = await envoyer(op) } catch (e) { r = { statut: 'injoignable', raison: String(e?.message || e) } }
        if (r.statut === 'enregistree' || r.statut === 'deja_enregistree') {
          file.shift(); ecrire()
          horsLigne = false; connexionRequise = false; essais = 0; derniere = Date.now()
          dire()
        } else if (r.statut === 'refusee' && connexionPerdue(r)) {
          connexionRequise = true
          return // l'opération reste en tête de file ; on reprend quand la personne s'est reconnectée (reprendre())
        } else if (r.statut === 'refusee' && !transitoire(r.code)) {
          file.shift()
          refus.push({ id: op.id, type: op.type, raison: r.raison, texte: r.texte || r.raison, code: r.code, le: Date.now() })
          refus = refus.slice(-GARDER_REFUS)
          ecrire(); dire()
        } else {
          horsLigne = true
          dire()
          planifierEssai()
          return
        }
      }
    } finally {
      enCours = false
      dire()
    }
  }

  lire()
  return {
    etat,
    file: () => file.slice(),
    // Ajouter une opération : écrite dans le téléphone tout de suite, envoyée dès que possible.
    ajouter(op) {
      if (!file.some((x) => x.id === op.id)) { file.push(op); ecrire() }
      dire()
      vider()
    },
    // À appeler quand le réseau revient, quand la page redevient visible, ou après une reconnexion.
    reprendre() { arreterEssai(); essais = 0; connexionRequise = false; return vider() },
    // Une journée ne se clôture pas tant que des opérations n'ont pas atteint la base (F7).
    peutCloturer() { return file.length === 0 ? { ok: true } : { ok: false, raison: `${file.length} opération${file.length > 1 ? 's attendent' : ' attend'} encore d'être envoyée${file.length > 1 ? 's' : ''} à la base. Attends la confirmation (la pastille passe à « Synchronisé »), puis clôture.` } },
    effacerRefus() { refus = []; ecrire(); dire() },
    // Vider la file (déconnexion volontaire, changement de bar) : les opérations non envoyées sont PERDUES.
    abandonner() { arreterEssai(); file = []; refus = []; try { stockage.removeItem(cle) } catch { /* rien */ } dire() },
    arreter: arreterEssai,
  }
}
