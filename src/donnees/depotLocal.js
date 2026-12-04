// Dépôt local : les données restent dans le téléphone (localStorage). C'est ce qui sert aujourd'hui.
// En démo, rien n'est écrit : seul le vrai bar est gardé.
import { reducteur } from '../domaine/reducteur.js'
import { lireSauvegarde, instantane } from '../domaine/sauvegarde.js'

const CLE_SAUVEGARDE = 'barpoint-sauvegarde'

// Ce téléphone, avec ce navigateur, garde-t-il vraiment les données ? On écrit, on relit, et on demande un stockage durable.
async function tester() {
  let ok = false
  try {
    localStorage.setItem('barpoint-test', '1')
    ok = localStorage.getItem('barpoint-test') === '1'
    localStorage.removeItem('barpoint-test')
  } catch { /* le navigateur refuse */ }
  let durable = null
  try { if (navigator.storage?.persist) durable = await navigator.storage.persist() } catch { /* rien */ }
  const dansAppli = /FBAN|FBAV|Instagram|MicroMessenger|TikTok|Snapchat|Line\/|; wv\)/i.test(navigator.userAgent)
  return { ok, durable, dansAppli, adresse: window.location.host || 'fichier sur le téléphone' }
}

export const depotLocal = {
  nom: 'local',

  // Relit la sauvegarde du téléphone : { etat, enregistre } ou null.
  charger() {
    try {
      const brut = localStorage.getItem(CLE_SAUVEGARDE)
      const s = brut && lireSauvegarde(brut)
      // un contenu abîmé n'est jamais écrasé en silence : on en garde une copie à part
      if (brut && !s) localStorage.setItem(`${CLE_SAUVEGARDE}-abimee`, brut)
      return s || null
    } catch {
      return null
    }
  },

  // Écrit l'état. Lève une erreur si le téléphone refuse (espace plein) : l'appelant doit la voir et la montrer.
  enregistrer(etat) {
    localStorage.setItem(CLE_SAUVEGARDE, instantane(etat))
  },

  // Efface la sauvegarde du téléphone (retour à la démo).
  effacer() {
    try { localStorage.removeItem(CLE_SAUVEGARDE) } catch { /* rien */ }
  },

  // Exécute un geste sur un état et rend le nouvel état. En local c'est le réducteur, tout de suite.
  executer: reducteur,

  tester,
}
