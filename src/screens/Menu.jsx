import { useStore, useDroits, chargesDuMois, moisDe } from '../store.jsx'
import { useEcranPC } from '../ecranLarge.js'
import { Retour, Fleche } from '../components/ui.jsx'
import { plusieursCaisses } from '../domaine'
import { fcfa } from '../utils'

// Le Menu = gérer le bar au quotidien (argent, équipe, carte, rapports).
// La configuration (nom, logo, compte, sauvegarde, alertes, paiements, aide) est dans Paramètres, et seulement là.
// Sur ordinateur, Rapports et Paramètres ont déjà leur bouton dans le menu de gauche : on ne les répète pas ici.
export default function Menu({ allerA }) {
  const { etat, calc } = useStore()
  const large = useEcranPC()
  const { peut, promoteur, restreint } = useDroits()
  const multi = !restreint && plusieursCaisses(etat)
  const chm = chargesDuMois(etat, moisDe(Date.now()))
  const lignes = [
    ['Notifications', 'Stock critique, dépenses, tiroir', () => allerA('notifications'), '🔔'],
    ['Ardoise', calc.ardoiseTotal > 0 ? `On te doit ${fcfa(calc.ardoiseTotal)}` : 'Les clients qui paient plus tard', () => allerA('ardoise'), '📒'],
    ['Personnel', calc.personnelAPayer > 0 ? `Tu dois ${fcfa(calc.personnelAPayer)}` : 'Salaires et avances', () => allerA('personnel'), '👥'],
    ['Fournisseurs', calc.dettesFournisseurs > 0 ? `Tu dois ${fcfa(calc.dettesFournisseurs)}` : 'Tout est payé', () => allerA('fournisseurs'), '🚚'],
    ['Mobile Money', calc.momoDetail.nbAVerifier ? `${fcfa(calc.momoDetail.aVerifier)} à vérifier` : 'Tout est vérifié', () => allerA('momo', null, 'menu'), '📱'],
    restreint ? ['Ma caisse', `Dans ma caisse : ${fcfa(calc.caisse.attendu)}`, () => allerA('caissegerant', null, 'menu'), '💰']
      : multi ? ['Les caisses', `${calc.caisses.length} caisses · ${fcfa(calc.caisseTotale)} en tout`, () => allerA('caissegerant', null, 'menu'), '💰']
      : ['Caisse du gérant', `Dans le tiroir : ${fcfa(calc.caisse.attendu)}`, () => allerA('caissegerant', null, 'menu'), '💰'],
    ['Dépenses du jour', `${fcfa(calc.totalDepenses)} aujourd'hui`, () => allerA('depenses', null, 'menu'), '💸'],
    ['Charges du mois', chm.lignes.length === 0 ? 'Loyer, électricité, eau, internet' : chm.nbAPayer > 0 ? `${fcfa(chm.reste)} à payer ce mois` : 'Tout est payé ce mois', () => allerA('charges'), '🧾'],
    ['Carte, prix et stocks', `${calc.produits.length} produits sur la carte`, () => allerA('produits'), '🍺'],
    ['Promotions', calc.promosEnCours.length ? `${calc.promosEnCours.length} en cours : ${calc.promosEnCours.map((p) => p.nom).join(', ')}` : 'Happy hour, prix cassés', () => allerA('promotions'), '🏷️'],
    ...(large ? [] : [['Rapports', 'Plusieurs jours, pour le comptable', () => allerA('rapports'), '📊']]),
    ...(etat.reel ? [['Journées passées', etat.soirees.length ? `${etat.soirees.length} gardée${etat.soirees.length > 1 ? 's' : ''} en détail · ${etat.traces.length} trace${etat.traces.length > 1 ? 's' : ''}` : 'Le détail de chaque journée et les corrections', () => allerA('historique'), '🗂️']] : []),
    ...(large ? [] : [['Paramètres', 'Mon bar, compte, sauvegarde, alertes, paiements', () => allerA('reglages'), '⚙️']]),
  ]
  // chaque ligne n'apparaît que si le compte a le droit correspondant (le promoteur les a tous)
  const DROIT = { Ardoise: 'ardoise', Personnel: 'personnel', Fournisseurs: 'fournisseurs', 'Mobile Money': 'momo', 'Caisse du gérant': 'tiroir', 'Ma caisse': 'tiroir', 'Les caisses': 'tiroir', 'Dépenses du jour': 'benefice', 'Charges du mois': 'charges', 'Carte, prix et stocks': 'carte', Promotions: 'carte', Rapports: 'benefice', 'Journées passées': 'benefice' }
  // les notifications sont pour le promoteur seulement
  // la carte (boissons et plats, avec leurs prix) se LIT avec le droit de caisse ; la modifier demande le droit « carte »
  const visibles = lignes.filter(([titre]) => (titre !== 'Notifications' || promoteur) && (!DROIT[titre] || peut(DROIT[titre]) || (titre === 'Carte, prix et stocks' && peut('caisse'))))
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('accueil')} label="Accueil" />
      <div className="entre-doux mb-4">
        <div className="text-base font-semibold uppercase tracking-[0.16em] text-braise">Tout BarPoint</div>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight">Menu</h1>
      </div>
      <div className="cascade flex flex-col gap-2 grille-pc grille-pc-3">
        {visibles.map(([titre, sous, action, emoji]) => (
          <button key={titre} onClick={action} className="carte cliquable group flex min-h-[64px] items-center gap-3 !rounded-2xl !p-3 text-left">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-braise/25 to-white/[0.04] text-xl shadow-[0_8px_18px_-8px_rgba(255,122,0,0.5)]">{emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold leading-tight">{titre}</span>
              <span className="block text-lg text-white/60">{sous}</span>
            </span>
            <Fleche />
          </button>
        ))}
      </div>
      <p className="mt-6 text-center text-base text-white/40">{etat.reel ? 'BarPoint' : 'BarPoint · version démo'}</p>
    </div>
  )
}
