// Les copies automatiques gardées dans le téléphone (IndexedDB, à part du bar lui-même) et le réglage de fréquence.
// Ce que ça protège : une fausse manœuvre, un effacement, une restauration ratée. Ce que ça ne protège pas : un téléphone perdu
// ou un navigateur vidé (les copies partent avec lui). Pour ça, il faut un fichier rangé ailleurs.
import { exporterSauvegarde, copieDue, frequenceValide, FREQUENCE_DEFAUT, MAX_COPIES } from '../domaine/index.js'

const BASE = 'barpoint-copies'
const MAGASIN = 'copies'
const CLE = 'barpoint-copie-auto'

export function lireReglage() {
  try {
    const o = JSON.parse(localStorage.getItem(CLE) || 'null')
    return { frequence: frequenceValide(o?.frequence), derniere: Number.isFinite(o?.derniere) ? o.derniere : null }
  } catch { return { frequence: FREQUENCE_DEFAUT, derniere: null } }
}
function ecrireReglage(r) { try { localStorage.setItem(CLE, JSON.stringify(r)); return true } catch { return false } }
export const regler = (frequence) => ecrireReglage({ ...lireReglage(), frequence: frequenceValide(frequence) })

const ouvrir = () => new Promise((ok, ko) => {
  if (typeof indexedDB === 'undefined') return ko(new Error('indexedDB'))
  const r = indexedDB.open(BASE, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => ko(r.error)
})
async function transaction(mode, f) {
  const db = await ouvrir()
  return new Promise((ok, ko) => {
    const t = db.transaction(MAGASIN, mode)
    const req = f(t.objectStore(MAGASIN))
    t.oncomplete = () => { db.close(); ok(req?.result) }
    t.onerror = t.onabort = () => { db.close(); ko(t.error) }
  })
}

// Les copies, de la plus récente à la plus ancienne. Jamais d'erreur lancée : une liste vide si le téléphone refuse.
export async function lister() {
  try { return (await transaction('readonly', (s) => s.getAll())).sort((a, b) => b.le - a.le) } catch { return [] }
}

let enCours = false
// Fait une copie maintenant (sans regarder la fréquence). Rend true si elle est gardée.
export async function copierMaintenant(etat, le = Date.now()) {
  try {
    const entree = { id: `${le}`, le, nomBar: etat.nomBar || '', serveurs: etat.serveurs?.length || 0, texte: exporterSauvegarde(etat) }
    await transaction('readwrite', (s) => s.put(entree))
    const toutes = await lister()
    for (const v of toutes.slice(MAX_COPIES)) await transaction('readwrite', (s) => s.delete(v.id))
    ecrireReglage({ ...lireReglage(), derniere: le })
    return true
  } catch { return false }
}

// Appelée à l'ouverture, au retour sur l'app et toutes les 30 s : ne fait rien tant que ce n'est pas l'heure.
export async function copierSiDue(etat, maintenant = Date.now()) {
  if (enCours) return false
  const r = lireReglage()
  if (!copieDue(r.frequence, r.derniere, maintenant)) return false
  enCours = true
  try { return await copierMaintenant(etat, maintenant) } finally { enCours = false }
}

export async function oublier(id) { try { await transaction('readwrite', (s) => s.delete(id)); return true } catch { return false } }
