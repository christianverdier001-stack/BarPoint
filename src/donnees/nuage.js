// Le mode « nuage » d'un bar : un dépôt Supabase + une file d'attente + une copie gardée dans le téléphone. Pas de React ici : testable seul.
//
// Principe : le téléphone applique chaque geste TOUT DE SUITE (le serveur n'est jamais attendu pour vendre),
// la file envoie les lignes à la base dans l'ordre, et `recaler()` remet l'état d'accord avec la base.
//   recaler = relire tout le journal de la base, puis rejouer par-dessus ce que la base n'a pas encore reçu.
// Ce qui est à l'écran seulement (panier, table, messages) n'est pas touché par un recalage.
import { creerDepotSupabase } from './depotSupabase.js'
import { creerSynchro } from './synchro.js'
import { reducteur, etatVide, depuisOperation, versOperation, CHAMPS_ECRAN } from '../domaine/index.js'
import { instantane, lireSauvegarde } from '../domaine/sauvegarde.js'

export const CLE_CONFIG = 'barpoint-nuage'
const cleFile = (id) => `barpoint-file-${id}`
const cleCopie = (id) => `barpoint-copie-${id}`
const cleAcces = (id) => `barpoint-acces-${id}`
const cleAbo = (id) => `barpoint-abo-${id}`
const cleCarte = (id) => `barpoint-carte-vide-${id}` // ce bar est parti d'une carte vide (retenu pour ne pas montrer la carte d'exemple avant la 1re lecture)
// Retient (ou oublie) que ce bar est parti d'une carte vide. Sans effet si le stockage refuse.
export const marquerCarteVide = (stockage, id, vide = true) => { try { vide ? stockage.setItem(cleCarte(id), '1') : stockage.removeItem(cleCarte(id)) } catch { /* pas grave : la lecture du bar le redira */ } }

// Quel bar ce téléphone ouvre-t-il ? { etablissementId, nom } ou null (mode local / démo)
export function lireConfig(stockage) {
  try {
    const o = JSON.parse(stockage.getItem(CLE_CONFIG) || 'null')
    return o && typeof o.etablissementId === 'string' && o.etablissementId ? { etablissementId: o.etablissementId, nom: String(o.nom || '') } : null
  } catch { return null }
}
export const ecrireConfig = (stockage, cfg) => { try { cfg ? stockage.setItem(CLE_CONFIG, JSON.stringify(cfg)) : stockage.removeItem(CLE_CONFIG); return true } catch { return false } }

// Remet l'écran (panier, table, messages...) de l'état courant dans un état venu de la base.
export const avecEcran = (etat, ecran) => { const e = { ...etat }; for (const k of CHAMPS_ECRAN) if (k in ecran) e[k] = ecran[k]; return e }

export function creerNuage({ client, etablissementId, nom, stockage, surChangement = () => {}, planifier, annuler }) {
  const depot = creerDepotSupabase({ client, etablissementId })
  const sync = creerSynchro({ envoyer: (l) => depot.envoyer(l), stockage, cle: cleFile(etablissementId), surChangement, planifier, annuler })
  let suivi = null // pendant une relecture : les lignes ajoutées entre-temps, à rejouer par-dessus
  let recalage = null

  // Copie du bar dans le téléphone : ouvrir sans réseau, ouvrir vite. Ce n'est PAS la vérité (la base l'est).
  const lireCopie = () => {
    try {
      const s = lireSauvegarde(stockage.getItem(cleCopie(etablissementId)))
      return s ? s.etat : null
    } catch { return null }
  }
  // Les droits de ce compte dans ce bar, gardés pour travailler sans réseau ({ role, libelle, droits } ou null : inconnu = promoteur historique)
  const lireAcces = () => { try { return JSON.parse(stockage.getItem(cleAcces(etablissementId)) || 'null') } catch { return null } }
  const ecrireAcces = (a) => { try { a ? stockage.setItem(cleAcces(etablissementId), JSON.stringify(a)) : stockage.removeItem(cleAcces(etablissementId)); return true } catch { return false } }
  // L'abonnement du bar ({ statut, essaiFin, abonnementFin, abonnementMois }), gardé pour que l'écran de fin d'essai marche aussi sans réseau
  const lireAbo = () => { try { return JSON.parse(stockage.getItem(cleAbo(etablissementId)) || 'null') } catch { return null } }
  const ecrireAbo = (a) => { try { a ? stockage.setItem(cleAbo(etablissementId), JSON.stringify(a)) : stockage.removeItem(cleAbo(etablissementId)); return true } catch { return false } }
  const ecrireCopie = (etat) => { try { stockage.setItem(cleCopie(etablissementId), instantane(etat)); return true } catch { return false } }

  // Les lignes en attente rejouées par-dessus un état
  const rejouerFile = (etat, lignes) => lignes.reduce((e, l) => reducteur(e, depuisOperation(l)), etat)

  return {
    depot, sync, lireCopie, ecrireCopie, lireAcces, ecrireAcces, lireAbo, ecrireAbo,
    // état de départ : la copie du téléphone + ce qui attend d'être envoyé (déjà dedans, mais les rejouer est sans danger : même identifiant)
    depart() {
      const c = lireCopie()
      let carteVide = false
      try { carteVide = stockage.getItem(cleCarte(etablissementId)) === '1' } catch { /* inconnu : carte de départ habituelle */ }
      return rejouerFile(c || etatVide(nom, { carteVide }), sync.file())
    },
    // Un geste vient d'être appliqué sur l'appareil : on garde la ligne et on l'envoie.
    garder(avant, apres, geste) {
      const operation = versOperation(avant, apres, geste)
      if (!operation) return null
      if (suivi) suivi.push(operation)
      sync.ajouter(operation)
      return operation
    },
    // Relire la base, et rejouer par-dessus ce qu'elle n'a pas encore. Rend le nouvel état (sans l'écran : à toi de le remettre).
    // Une seule relecture à la fois ; si elle échoue, on rend l'erreur et rien ne change.
    recaler() {
      if (recalage) return recalage
      suivi = sync.file()
      recalage = (async () => {
        try {
          const { etat, nbOperations, acces, statutBar, essaiFin, abonnementFin, abonnementMois, carteVide } = await depot.charger()
          if (typeof carteVide === 'boolean') marquerCarteVide(stockage, etablissementId, carteVide) // la base fait foi
          return { ok: true, etat: rejouerFile(etat, suivi), nbOperations, acces, statutBar, essaiFin, abonnementFin, abonnementMois }
        } catch (e) {
          return { ok: false, erreur: String(e?.message || e) }
        } finally { suivi = null; recalage = null }
      })()
      return recalage
    },
    // La clôture n'est permise que si tout est parti (F7)
    peutCloturer: () => sync.peutCloturer(),
  }
}
