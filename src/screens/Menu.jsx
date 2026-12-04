import { useStore } from '../store.jsx'
import { Retour } from '../components/ui.jsx'
import { fcfa } from '../utils'
import { resume } from './Compte.jsx'
import { dejaInstallee, modeInstallation, reproposer } from '../installer.js'

const Fleche = () => <span className="text-2xl text-white/40">›</span>

export default function Menu({ allerA }) {
  const { etat, calc, dispatch, sauvegarde, nuage } = useStore()
  const lignes = [
    ['Sauvegarde', etat.reel ? (sauvegarde.ok ? 'Gardé sur ce téléphone' : '⚠ Impossible de garder') : 'Démo : rien n’est gardé', () => allerA('sauvegarde'), '💾'],
    ...(nuage.disponible ? [['Compte et synchronisation', nuage.actif ? `${resume(nuage)?.texte || ''} · ${nuage.bar.nom}` : nuage.session ? `Connecté : ${nuage.session.user?.email}` : 'Garder ton bar en ligne', () => allerA('compte'), '☁️']] : []),
    ['Ardoise', calc.ardoiseTotal > 0 ? `On te doit ${fcfa(calc.ardoiseTotal)}` : 'Les clients qui paient plus tard', () => allerA('ardoise'), '📒'],
    ['Personnel', calc.personnelAPayer > 0 ? `Tu dois ${fcfa(calc.personnelAPayer)}` : 'Salaires et avances', () => allerA('personnel'), '👥'],
    ['Fournisseurs', calc.dettesFournisseurs > 0 ? `Tu dois ${fcfa(calc.dettesFournisseurs)}` : 'Tout est payé', () => allerA('fournisseurs'), '🚚'],
    ['Mobile Money', calc.momoDetail.nbAVerifier ? `${fcfa(calc.momoDetail.aVerifier)} à vérifier` : 'Tout est vérifié', () => allerA('momo', null, 'menu'), '📱'],
    ['Caisse du gérant', `Dans le tiroir : ${fcfa(calc.caisse.attendu)}`, () => allerA('caissegerant', null, 'menu'), '💰'],
    ['Dépenses du jour', `${fcfa(calc.totalDepenses)} aujourd'hui`, () => allerA('depenses', null, 'menu'), '💸'],
    ['Carte, prix et stocks', `${calc.produits.length} produits sur la carte`, () => allerA('produits'), '🍺'],
    ['Promotions', calc.promosEnCours.length ? `${calc.promosEnCours.length} en cours : ${calc.promosEnCours.map((p) => p.nom).join(', ')}` : 'Happy hour, prix cassés', () => allerA('promotions'), '🏷️'],
    ['Rapports', 'Plusieurs jours, pour le comptable', () => allerA('rapports'), '📊'],
    ...(etat.reel ? [['Soirées passées', etat.soirees.length ? `${etat.soirees.length} gardée${etat.soirees.length > 1 ? 's' : ''} en détail · ${etat.traces.length} trace${etat.traces.length > 1 ? 's' : ''}` : 'Le détail de chaque soirée et les corrections', () => allerA('historique'), '🗂️']] : []),
    ...(!dejaInstallee() && modeInstallation() ? [['Installer l’application', 'Une icône sur ton écran, même sans réseau', reproposer, '📲']] : []),
    ['Réglages', "Alertes, moyens de paiement", () => allerA('reglages'), '⚙️'],
    ['Je veux BarPoint dans mon bar', 'Être rappelé sur WhatsApp', () => dispatch({ type: 'OUVRIR_OFFRE' }), '🍺'],
  ]
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('accueil')} label="Accueil" />
      <h1 className="mb-4 text-[24px] font-bold leading-none tracking-tight">Menu</h1>
      <div className="flex flex-col gap-2 grille-pc grille-pc-3">
        {lignes.map(([titre, sous, action, emoji]) => (
          <button key={titre} onClick={action} className="carte flex min-h-[60px] items-center gap-3 !rounded-2xl !p-3 text-left active:scale-[0.98]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-xl">{emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xl font-bold leading-tight">{titre}</span>
              <span className="block text-lg text-white/60">{sous}</span>
            </span>
            <Fleche />
          </button>
        ))}
      </div>
      <p className="mt-6 text-center text-base text-white/40">BarPoint · version démo</p>
    </div>
  )
}
