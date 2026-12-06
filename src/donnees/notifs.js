// La liste des notifications gardée sur ce téléphone, bar par bar. Rien ne quitte le téléphone ici.
const cle = (eid) => `barpoint.notifs.${eid || 'local'}`
export const lireNotifs = (eid, stockage = globalThis.localStorage) => {
  try { const l = JSON.parse(stockage.getItem(cle(eid)) || '[]'); return Array.isArray(l) ? l.filter((n) => n && typeof n.id === 'string') : [] } catch { return [] }
}
export const ecrireNotifs = (eid, liste, stockage = globalThis.localStorage) => { try { stockage.setItem(cle(eid), JSON.stringify(liste)); return true } catch { return false } }
