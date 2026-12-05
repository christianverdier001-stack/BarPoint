// « Je me suis déconnecté » : on s'en souvient sur le téléphone, pour remontrer la page d'accueil (même après un rechargement).
// Une session expirée sans clic sur « Me déconnecter » n'y touche pas : le bar reste utilisable hors ligne.
const CLE = 'barpoint-sorti'
export const marquerSortie = () => { try { localStorage.setItem(CLE, '1') } catch { /* sans stockage : tant pis, la page d'accueil ne reviendra qu'à la session en cours */ } }
export const effacerSortie = () => { try { localStorage.removeItem(CLE) } catch { /* rien */ } }
export const estSorti = () => { try { return localStorage.getItem(CLE) === '1' } catch { return false } }
