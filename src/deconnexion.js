// « Je me suis déconnecté » : on s'en souvient sur le téléphone, pour remontrer la page d'accueil (même après un rechargement).
// Une session expirée sans clic sur « Me déconnecter » n'y touche pas : le bar reste utilisable hors ligne.
const CLE = 'barpoint-sorti'
export const marquerSortie = () => { try { localStorage.setItem(CLE, '1') } catch { /* sans stockage : tant pis, la page d'accueil ne reviendra qu'à la session en cours */ } }
export const effacerSortie = () => { try { localStorage.removeItem(CLE) } catch { /* rien */ } }
export const estSorti = () => { try { return localStorage.getItem(CLE) === '1' } catch { return false } }

// « Voir la démo » depuis la page d'accueil d'après déconnexion : le temps de cette ouverture de l'app (sessionStorage), l'app ignore le bar
// du téléphone et montre la démo. Le bar, son compte et ses copies ne sont jamais touchés. Fermer l'app, ou « Quitter la démo », y met fin.
const CLE_VISITE = 'barpoint-demo-visite'
export const enDemoVisite = () => { try { return sessionStorage.getItem(CLE_VISITE) === '1' } catch { return false } }
export const entrerDemoVisite = () => { try { sessionStorage.setItem(CLE_VISITE, '1') } catch { return false } window.location.reload(); return true }
export const sortirDemoVisite = () => { try { sessionStorage.removeItem(CLE_VISITE) } catch { /* rien */ } window.location.reload() }
