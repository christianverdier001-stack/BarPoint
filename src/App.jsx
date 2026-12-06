import { useEffect, useState } from 'react'
import { useStore, useDroits } from './store.jsx'
import { useEcranPC } from './ecranLarge.js'
import Accueil from './screens/Accueil.jsx'
import Caisse from './screens/Caisse.jsx'
import Equipe from './screens/Equipe.jsx'
import ServeurDetail from './screens/ServeurDetail.jsx'
import Stock from './screens/Stock.jsx'
import PointDuSoir from './screens/PointDuSoir.jsx'
import Depenses from './screens/Depenses.jsx'
import Menu from './screens/Menu.jsx'
import Produits from './screens/Produits.jsx'
import Rapports from './screens/Rapports.jsx'
import Promotions from './screens/Promotions.jsx'
import CaisseGerant from './screens/CaisseGerant.jsx'
import MobileMoney from './screens/MobileMoney.jsx'
import Fournisseurs from './screens/Fournisseurs.jsx'
import Personnel from './screens/Personnel.jsx'
import Ardoise from './screens/Ardoise.jsx'
import Sauvegarde from './screens/Sauvegarde.jsx'
import Charges from './screens/Charges.jsx'
import Reglages from './screens/Reglages.jsx'
import Historique from './screens/Historique.jsx'
import Landing from './screens/Landing.jsx'
import Connexion from './screens/Connexion.jsx'
import { client } from './donnees/clientSupabase.js'
import { effacerSortie, estSorti, marquerSortie } from './deconnexion.js'
import { ecranAutorise } from './droitsEcrans.js'
import Comptes from './screens/Comptes.jsx'
import Notifications from './screens/Notifications.jsx'
import InstallerApp from './components/InstallerApp.jsx'
import MiseAJour from './components/MiseAJour.jsx'
import Offre from './screens/Offre.jsx'
import Compte, { Pastille } from './screens/Compte.jsx'
import { IconeAccueil, IconeCaisse, IconeServeurs, IconeStock, IconeSoir, IconeMenu, IconeSortie, BoutonMenu, LogoHorizontal, Feuille, Bouton } from './components/ui.jsx'
import { fcfa } from './utils'
import { BAR } from './data'

const ONGLETS = [
  { id: 'accueil', nom: 'Accueil', Icone: IconeAccueil },
  { id: 'caisse', nom: 'Caisse', Icone: IconeCaisse },
  { id: 'equipe', nom: 'Équipe', Icone: IconeServeurs },
  { id: 'stock', nom: 'Stock', Icone: IconeStock },
  { id: 'point', nom: 'Point du Soir', Icone: IconeSoir },
]
// sous-pages : l'onglet qui reste allumé
const PARENT = { serveur: 'equipe', depenses: 'point' }
// Paramètres et ses pages : Paramètres reste allumé dans le menu de gauche
const PARAMETRES = ['reglages', 'sauvegarde', 'compte']
const SOUS_MENU = ['notifications', 'comptes', 'menu', 'produits', 'promotions', 'rapports', 'reglages', 'caissegerant', 'momo', 'fournisseurs', 'personnel', 'ardoise', 'sauvegarde', 'historique', 'compte', 'charges']

function ItemNav({ id, nom, Icone, actif, calc, allerA, lateral = false }) {
  const pastille = (cls, n) => <span className={`absolute -right-3 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold ${cls}`}>{n}</span>
  const badges = (
    <span className="relative">
      <Icone />
      {id === 'caisse' && calc.nbOuvertes > 0 && pastille('bg-braise text-fond', calc.nbOuvertes)}
      {id === 'stock' && calc.nbAlertes > 0 && pastille('bg-alerte text-white', calc.nbAlertes)}
    </span>
  )
  return (
    <button
      onClick={() => allerA(id)}
      aria-current={actif ? 'page' : undefined}
      className={lateral
        ? `flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-lg font-semibold transition ${actif ? 'bg-braise/15 text-braise' : 'text-white/60 hover:bg-white/5'}`
        : `relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-0.5 text-[11px] font-semibold leading-tight transition ${actif ? 'bg-braise/15 text-braise shadow-[0_0_24px_-6px_rgba(255,122,0,0.7)_inset]' : 'text-white/55'}`}
    >
      {badges}
      <span className={lateral ? '' : 'text-center'}>{nom}</span>
    </button>
  )
}

// En haut : le nom du bar quand c'est un vrai bar (inscrit), le logo BarPoint pour la démo
function MarqueBar({ etat, allerA, hauteur }) {
  if (!etat.reel) {
    return <button onClick={() => allerA('accueil')} className="flex items-center rounded-lg" aria-label="BarPoint, accueil"><LogoHorizontal hauteur={hauteur} /></button>
  }
  return (
    <button onClick={() => allerA('accueil')} className="flex min-w-0 items-center gap-2.5 rounded-lg text-left" aria-label={`${etat.nomBar}, accueil`} data-testid="nom-du-bar">
      {etat.logoBar && <img src={etat.logoBar} alt="" data-testid="logo-du-bar" style={{ height: hauteur, width: hauteur }} className="shrink-0 rounded-xl bg-white/5 object-contain" />}
      <span className={`block min-w-0 truncate font-bold leading-tight tracking-tight text-white ${hauteur > 36 ? 'text-[26px]' : 'text-[24px]'}`}>{etat.nomBar}</span>
    </button>
  )
}

export default function App() {
  const { etat, calc, dispatch, nuage, notifications } = useStore()
  const large = useEcranPC()
  const [nav, setNav] = useState({ ecran: 'accueil', id: null, retour: null })
  const { peut, promoteur } = useDroits()
  // un écran sans le droit nécessaire n'existe pas pour ce compte : on revient à l'accueil
  const allerA = (ecran, id = null, retour = null) => setNav(ecranAutorise(ecran, peut, promoteur) ? { ecran, id, retour } : { ecran: 'accueil', id: null, retour: null })
  const ONGLET_DROIT = { caisse: ['caisse'], equipe: ['caisse', 'equipe'], stock: ['stock'], point: ['point'] }
  const onglets = ONGLETS.filter((o) => !ONGLET_DROIT[o.id] || ONGLET_DROIT[o.id].some(peut))
  // bar du nuage choisi mais ni compte connecté ni copie sur ce téléphone : on ne peut qu'ouvrir la session
  // déconnexion voulue (clic sur « Me déconnecter ») : la page d'accueil revient, puis l'écran de connexion tant qu'on n'est pas reconnecté
  const [sortiVu, setSortiVu] = useState(false)
  const [confirmSortie, setConfirmSortie] = useState(false)
  const deconnecter = async () => { marquerSortie(); setConfirmSortie(false); try { await client.auth.signOut() } catch { /* la session reste, l'écran Compte le dira */ } }
  // l'écran de connexion : null (fermé) | 'connexion' | 'creer' | 'nouveau-mdp' (après le lien reçu par e-mail)
  const [connexion, setConnexion] = useState(() => (typeof window !== 'undefined' && /type=recovery/.test(window.location.hash) ? 'nouveau-mdp' : null))
  const sorti = nuage.disponible && nuage.session === null && estSorti()
  useEffect(() => { if (nuage.session) { if (estSorti()) allerA('accueil'); effacerSortie(); setSortiVu(false); setConnexion((c) => (c === 'nouveau-mdp' ? c : null)) } }, [nuage.session])
  useEffect(() => {
    if (!client) return undefined
    const { data } = client.auth.onAuthStateChange((evt) => { if (evt === 'PASSWORD_RECOVERY') setConnexion('nouveau-mdp') })
    return () => data.subscription.unsubscribe()
  }, [])
  const accueil = etat.intro || (sorti && !sortiVu)
  // « Ouvrir mon bar sans me connecter » : le bar du téléphone reste utilisable, comme avant la déconnexion
  // Seulement pour un bar resté sur le téléphone sans compte (ancien). Un bar en ligne, lui, demande toujours de se reconnecter.
  const sansCompte = etat.reel && !nuage.actif ? () => { effacerSortie(); setSortiVu(true); setConnexion(null); allerA('accueil') } : null
  // bar du nuage choisi mais ni compte connecté ni copie sur ce téléphone : on ne peut qu'ouvrir la session
  const portail = nuage.actif && nuage.session === null && !nuage.aCopie
  const ouvrirConnexion = (mode) => { setSortiVu(true); setConnexion(mode) }
  const modeConnexion = connexion ?? (portail ? 'connexion' : null)
  // retour : impossible si la connexion est obligatoire ; après une déconnexion, on revient à la page d'accueil
  const retourConnexion = sorti ? () => { setConnexion(null); setSortiVu(false) } : portail || connexion === 'nouveau-mdp' ? null : () => setConnexion(null)
  // Toucher une notification du téléphone : on arrive sur l'écran concerné (adresse /?aller=stock, ou message du service worker si l'app était ouverte)
  useEffect(() => {
    const ouvrir = (vers) => { const v = (Array.isArray(vers) ? vers : String(vers || '').split('.')).filter(Boolean); if (v.length) allerA(...v) }
    try { const q = new URLSearchParams(window.location.search).get('aller'); if (q) { ouvrir(q); window.history.replaceState(null, '', window.location.pathname) } } catch { /* rien */ }
    const msg = (e) => { if (e.data?.type === 'OUVRIR') ouvrir(e.data.vers) }
    navigator.serviceWorker?.addEventListener?.('message', msg)
    return () => navigator.serviceWorker?.removeEventListener?.('message', msg)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const ecran = nav.ecran
  const onglet = PARENT[ecran] || ecran

  return (
    <div className="fond-ecran flex h-full w-full items-center justify-center tablette:p-4 pc:p-0">
      <div className="fond-app relative flex h-full w-full max-w-md flex-col overflow-hidden tablette:max-h-[900px] tablette:rounded-[44px] tablette:border tablette:border-white/10 tablette:shadow-[0_40px_120px_-20px_rgba(0,0,0,0.9)] pc:max-h-none pc:max-w-none pc:flex-row pc:rounded-none pc:border-0 pc:shadow-none">
        {/* Ordinateur (écran large) : un menu à gauche à la place de la barre du bas et de l'en-tête */}
        {large && !sorti && <aside className="flex w-48 shrink-0 lg:w-60 flex-col overflow-y-auto border-r border-white/10 bg-black/25 p-4" aria-label="Navigation principale">
          <MarqueBar etat={etat} allerA={allerA} hauteur={40} />
          {!etat.reel && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-base text-white/55">
              <span className="shrink-0 rounded-md border border-white/20 px-1.5 text-sm font-bold tracking-wider text-white/60">DÉMO</span>
              <span className="min-w-0 truncate font-semibold text-white/80">{etat.nomBar}</span>
            </div>
          )}
          {etat.typeBar && <div className="text-sm text-white/45">{etat.typeBar}</div>}
          <div className="mt-2"><Pastille nuage={nuage} onClick={() => allerA('compte')} /></div>
          <nav className="mt-5 flex flex-col gap-1" aria-label="Menu latéral">
            {onglets.map(({ id, nom, Icone }) => <ItemNav key={id} id={id} nom={nom} Icone={Icone} actif={onglet === id} calc={calc} allerA={allerA} lateral />)}
            <div className="my-2 border-t border-white/10" />
            {peut('benefice') && <button onClick={() => allerA('rapports')} aria-current={ecran === 'rapports' ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-lg font-semibold transition ${ecran === 'rapports' ? 'bg-braise/15 text-braise' : 'text-white/60 hover:bg-white/5'}`}><span className="w-6 text-center text-xl">📊</span> Rapports</button>}
            <button onClick={() => allerA('menu')} aria-current={ecran === 'menu' ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-lg font-semibold transition ${SOUS_MENU.includes(ecran) && ecran !== 'rapports' && !PARAMETRES.includes(ecran) || ecran === 'menu' ? 'bg-braise/15 text-braise' : 'text-white/60 hover:bg-white/5'}`}><span className="w-6 text-center text-xl"><IconeMenu /></span> Menu</button>
            <button onClick={() => allerA('reglages')} aria-current={PARAMETRES.includes(ecran) ? 'page' : undefined} className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-lg font-semibold transition ${PARAMETRES.includes(ecran) ? 'bg-braise/15 text-braise' : 'text-white/60 hover:bg-white/5'}`}><span className="w-6 text-center text-xl" aria-hidden="true">⚙️</span> Paramètres</button>
          </nav>
          {!etat.reel ? <button onClick={() => dispatch({ type: 'OUVRIR_OFFRE' })} className="btn-braise brille mt-auto min-h-11 rounded-full px-4 text-lg font-bold active:scale-95">Je veux ça</button> : <div className="mt-auto" />}
        </aside>}

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {sorti && <header className="shrink-0 px-4 pb-2 pt-3" data-testid="entete-deconnecte"><LogoHorizontal hauteur={32} /></header>}
        {!large && !sorti && <header className="shrink-0 px-4 pb-2 pt-3">
          <div className="flex items-center justify-between gap-2">
            <MarqueBar etat={etat} allerA={allerA} hauteur={32} />
            <div className="flex shrink-0 items-center gap-2">
              {!etat.reel && (
                <button onClick={() => dispatch({ type: 'OUVRIR_OFFRE' })} className="btn-braise brille min-h-10 shrink-0 rounded-full px-4 text-lg font-bold active:scale-95">
                  Je veux ça
                </button>
              )}
              {nuage.session && (
                <button aria-label="Se déconnecter" onClick={() => setConfirmSortie(true)} className="flex h-[33px] w-9 shrink-0 items-center justify-center rounded-[6.5px] border-[2.3px] border-[#ff4d4d] text-[#ff4d4d] active:scale-95 [&>svg]:h-5 [&>svg]:w-5">
                  <IconeSortie />
                </button>
              )}
              <BoutonMenu point={notifications.nonLues} ouvert={ecran === 'menu'} onClick={() => allerA(ecran === 'menu' ? 'accueil' : 'menu')} />
            </div>
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-base text-white/55">
            {!etat.reel && <span className="shrink-0 rounded-md border border-white/20 px-1.5 text-sm font-bold tracking-wider text-white/60">DÉMO</span>}
            {!etat.reel && <span className="truncate font-semibold text-white/75">{etat.nomBar}</span>}
            <Pastille nuage={nuage} onClick={() => allerA('compte')} />
          </div>
          {etat.typeBar && <div className="text-sm text-white/45">{etat.typeBar}</div>}
        </header>}

        {!sorti && etat.correction && ecran !== 'point' && (
          <button onClick={() => allerA('point')} className="mx-4 mb-2 flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-xl border border-braise/60 bg-braise/15 px-3 text-left text-base font-semibold text-braise">
            <span className="min-w-0 truncate">Correction de soirée ouverte : {etat.correction.motif}</span>
            <span className="shrink-0">Terminer ›</span>
          </button>
        )}
        {!sorti && etat.reel && etat.cloture && !etat.correction && ecran !== 'point' && etat.soirees?.at(-1)?.id === etat.soireeId && etat.soirees.at(-1)?.auto === 'coupure' && (
          <button onClick={() => allerA('point')} data-testid="bandeau-coupure" className="mx-4 mb-2 flex min-h-10 shrink-0 items-center justify-between gap-2 rounded-xl border border-braise/60 bg-braise/15 px-3 text-left text-base font-semibold text-braise">
            <span className="min-w-0">La soirée du {etat.soirees.at(-1).date} a été clôturée automatiquement à 6 h. Compte le tiroir, puis lance la nouvelle journée.</span>
            <span className="shrink-0">Voir ›</span>
          </button>
        )}
        <main key={ecran} className="contenu-large page-entre flex min-h-0 flex-1 flex-col">
          {ecran === 'accueil' && <Accueil allerA={allerA} />}
          {ecran === 'caisse' && <Caisse key={nav.id || 'prise'} initial={nav.id} allerA={allerA} />}
          {ecran === 'equipe' && <Equipe allerA={allerA} />}
          {ecran === 'serveur' && <ServeurDetail key={nav.id} serveurId={nav.id} allerA={allerA} />}
          {ecran === 'stock' && <Stock allerA={allerA} />}
          {ecran === 'point' && <PointDuSoir allerA={allerA} />}
          {ecran === 'depenses' && <Depenses allerA={allerA} retour={nav.retour} />}
          {ecran === 'menu' && <Menu allerA={allerA} />}
          {ecran === 'produits' && <Produits allerA={allerA} retour={nav.retour} />}
          {ecran === 'rapports' && <Rapports allerA={allerA} retour={nav.retour} />}
          {ecran === 'sauvegarde' && <Sauvegarde allerA={allerA} onConnexion={ouvrirConnexion} />}
          {ecran === 'charges' && <Charges allerA={allerA} />}
          {ecran === 'ardoise' && <Ardoise key={nav.id || 'liste'} allerA={allerA} id={nav.id} />}
          {ecran === 'personnel' && <Personnel key={nav.id || 'liste'} allerA={allerA} id={nav.id} />}
          {ecran === 'fournisseurs' && <Fournisseurs key={nav.id || 'liste'} allerA={allerA} id={nav.id} />}
          {ecran === 'momo' && <MobileMoney allerA={allerA} retour={nav.retour} />}
          {ecran === 'caissegerant' && <CaisseGerant allerA={allerA} retour={nav.retour} />}
          {ecran === 'promotions' && <Promotions key={nav.id || 'liste'} allerA={allerA} initial={nav.id} />}
          {ecran === 'reglages' && <Reglages allerA={allerA} />}
          {ecran === 'historique' && <Historique allerA={allerA} />}
          {ecran === 'comptes' && <Comptes allerA={allerA} />}
          {ecran === 'notifications' && <Notifications allerA={allerA} />}
          {ecran === 'compte' && <Compte allerA={allerA} onConnexion={ouvrirConnexion} />}
        </main>

        {!large && !sorti && <nav className="verre mx-3 mb-3 mt-1 grid shrink-0 gap-0.5 rounded-[22px] p-1.5 shadow-[0_10px_40px_-8px_rgba(0,0,0,0.9)]" style={{ gridTemplateColumns: `repeat(${onglets.length}, minmax(0, 1fr))` }} aria-label="Menu principal">
          {onglets.map(({ id, nom, Icone }) => <ItemNav key={id} id={id} nom={nom} Icone={Icone} actif={onglet === id} calc={calc} allerA={allerA} />)}
        </nav>}
        </div>

        {!sorti && !accueil && notifications.recentes[0] && (() => {
          const x = notifications.recentes[0]
          return (
            <div className="absolute inset-x-3 top-3 z-[75]" data-testid="bandeau-notif">
              <div key={x.id} className="apparait relative flex items-center gap-3 overflow-hidden rounded-2xl border border-braise/50 bg-[#1b1a18] p-3.5 pl-4 shadow-2xl">
                <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-braise" />
                <button className="min-w-0 flex-1 text-left" onClick={() => { notifications.marquerLue(x.id); notifications.fermerBandeau(x.id); allerA(...(x.vers?.length ? x.vers : ['notifications'])) }}>
                  <div className="truncate text-xl font-bold leading-snug">{x.titre}</div>
                  <div className="truncate text-lg text-white/70">{x.detail}</div>
                </button>
                <button aria-label="Fermer" onClick={() => notifications.fermerBandeau(x.id)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg text-white/70 active:scale-90">✕</button>
              </div>
            </div>
          )
        })()}

        {etat.toast && (
          <div className="pointer-events-none absolute inset-x-4 top-20 z-[70] flex justify-center">
            <div
              key={etat.toast.id}
              className={`apparait rounded-2xl px-5 py-3 text-center text-xl font-bold shadow-2xl ${
                etat.toast.ton === 'erreur' ? 'bg-alerte text-white' : etat.toast.ton === 'ok' ? 'bg-argent text-fond' : 'bg-white text-fond'
              }`}
            >
              {etat.toast.texte}
            </div>
          </div>
        )}

        {etat.succes && (
          <button
            onClick={() => dispatch({ type: 'FERMER_SUCCES' })}
            className="absolute inset-0 z-[65] flex flex-col items-center justify-center gap-3 px-6 text-center"
            style={{ background: 'radial-gradient(70% 50% at 50% 40%, #1fb457, #0b4d24 75%, #07210f)' }}
          >
            <div className="relative flex h-28 w-28 items-center justify-center">
              <span className="onde absolute inset-0 rounded-full bg-white/40" />
              <span className="onde absolute inset-0 rounded-full bg-white/30" style={{ animationDelay: '0.45s' }} />
              <div className="pop relative flex h-28 w-28 items-center justify-center rounded-full bg-white shadow-[0_0_60px_rgba(255,255,255,0.5)]">
                <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <path className="trace" d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </div>
            </div>
            <div className="entre text-3xl font-bold text-white">Encaissé !</div>
            <div className="entre chiffres text-[29px] font-bold leading-none text-white" style={{ animationDelay: '0.08s' }}>
              {fcfa(etat.succes.total)}
            </div>
            <div className="entre text-2xl font-bold text-white/90" style={{ animationDelay: '0.16s' }}>
              {etat.succes.serveur} · {etat.succes.paiement}
            </div>
            {etat.succes.retourne && (
              <div className="entre rounded-xl bg-black/25 px-4 py-2 text-lg font-semibold text-white" style={{ animationDelay: '0.2s' }}>
                Retourné au stock : {etat.succes.retourne}
              </div>
            )}
            <div className="entre mt-2 rounded-full bg-black/25 px-5 py-2 text-xl font-bold text-white" style={{ animationDelay: '0.24s' }}>
              Aujourd'hui : {fcfa(calc.totalVendu)}
            </div>
          </button>
        )}

        {confirmSortie && (
          <Feuille titre="Se déconnecter" onFermer={() => setConfirmSortie(false)}>
            <p className="mb-3 text-lg font-semibold">
              {nuage.sync?.nbEnAttente ? `${nuage.sync.nbEnAttente} action${nuage.sync.nbEnAttente > 1 ? 's' : ''} n’${nuage.sync.nbEnAttente > 1 ? 'ont' : 'a'} pas encore été envoyée${nuage.sync.nbEnAttente > 1 ? 's' : ''}. Elles restent sur ce téléphone et partiront quand tu te reconnectes à ce bar.` : 'Tu seras déconnecté(e). Tes données restent dans la base, tu les retrouves en te reconnectant.'}
            </p>
            <Bouton variante="alerte" onClick={deconnecter}>Me déconnecter</Bouton>
            <Bouton variante="fantome" className="mt-2" onClick={() => setConfirmSortie(false)}>Annuler</Bouton>
          </Feuille>
        )}
        {etat.offre && <Offre />}
        {accueil && <Landing allerA={allerA} onConnexion={ouvrirConnexion} sortie={!etat.intro && sorti && (etat.reel || nuage.actif)} onQuitter={() => setSortiVu(true)} onSansCompte={sansCompte} />}
        {modeConnexion && <Connexion key={modeConnexion} mode={modeConnexion} allerA={allerA} onRetour={retourConnexion} onSansCompte={sorti ? sansCompte : null} onTermine={(vers) => { setConnexion(null); if (vers) allerA(vers) }} />}
        <InstallerApp />
        <MiseAJour masque={accueil || !!modeConnexion} />
      </div>
    </div>
  )
}
