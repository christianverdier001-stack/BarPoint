import { useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { useEcranPC } from '../ecranLarge.js'
import { PAIEMENTS } from '../data'
import { Retour, Bouton, Fleche } from '../components/ui.jsx'
import EffacerDemo from '../components/EffacerDemo.jsx'
import SecuriteCompte from '../components/SecuriteCompte.jsx'
import { identifiantLisible } from '../domaine/index.js'
import { resume } from './Compte.jsx'
import { lienQuestion } from './Offre.jsx'
import { preparerLogo } from '../logoBar.js'
import { dejaInstallee, modeInstallation, reproposer } from '../installer.js'

// Une ligne qui mène vers un autre écran de réglage
function Lien({ emoji, titre, sous, onClick }) {
  return (
    <button onClick={onClick} className="carte cliquable group flex min-h-[64px] w-full items-center gap-3 !rounded-2xl !p-3 text-left">
      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-braise/25 to-white/[0.04] text-xl">{emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-bold leading-tight">{titre}</span>
        <span className="block truncate text-lg text-white/60">{sous}</span>
      </span>
      <Fleche />
    </button>
  )
}

function Interrupteur({ actif, onChange, desactive }) {
  return (
    <button
      role="switch"
      aria-checked={actif}
      onClick={() => onChange(!actif)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition ${actif ? 'bg-argent' : 'bg-white/15'} ${desactive ? 'opacity-50' : ''}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${actif ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

function Rangee({ titre, sous, children }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-xl font-semibold">{titre}</div>
        {sous && <div className="text-base text-white/55">{sous}</div>}
      </div>
      {children}
    </div>
  )
}

function Stepper({ valeur, moins, plus, formater }) {
  return (
    <div className="flex items-center gap-2">
      <button aria-label="Moins" onClick={moins} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">−</button>
      <span className="chiffres min-w-[84px] text-center text-xl font-bold">{formater(valeur)}</span>
      <button aria-label="Plus" onClick={plus} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">+</button>
    </div>
  )
}

export default function Reglages({ allerA }) {
  const { etat, dispatch, nuage, sauvegarde } = useStore()
  const { peut, promoteur } = useDroits()
  const modifier = peut('parametres') // nom, logo, alertes et paiements : réservés à ceux qui ont ce droit
  const r = etat.reglages
  const large = useEcranPC()
  const [nom, setNom] = useState(etat.nomBar)
  const [logoErreur, setLogoErreur] = useState('')
  const choisirLogo = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { setLogoErreur(''); dispatch({ type: 'LOGO_BAR', logo: await preparerLogo(f) }) } catch (err) { setLogoErreur(err.message) }
  }
  const nomChange = nom.trim() !== '' && nom.trim() !== etat.nomBar
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      {large ? <Retour onClick={() => allerA('accueil')} label="Accueil" /> : <Retour onClick={() => allerA('menu')} label="Menu" />}
      <h1 className="mb-3 entre-doux text-[26px] font-bold leading-tight tracking-tight">Paramètres</h1>

      <div className="carte mb-3 p-4">
        <div className="text-lg text-white/60">Mon bar</div>
        {etat.reel && modifier ? (
          <>
            <label htmlFor="param-nom-bar" className="sr-only">Nom du bar</label>
            <div className="mt-1 flex gap-2">
              <input id="param-nom-bar" value={nom} maxLength={40} onChange={(e) => setNom(e.target.value)} autoComplete="off" className="h-12 min-w-0 flex-1 rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
              <button onClick={() => dispatch({ type: 'NOM_BAR', nom })} disabled={!nomChange} className="btn-verre min-h-12 shrink-0 rounded-xl px-4 text-lg font-semibold active:scale-95 disabled:opacity-40">Enregistrer</button>
            </div>
            <p className="mt-1 text-base text-white/55">Ce nom s’affiche en haut de l’application.</p>
          </>
        ) : (
          <div className="text-xl font-bold">{etat.nomBar}</div>
        )}
        {etat.typeBar && <div className="text-lg text-white/60">{etat.typeBar}</div>}
        <div className="text-lg text-white/60">Monnaie : FCFA</div>
      </div>

      {etat.reel && modifier && (
        <div className="carte mb-3 p-4" data-testid="carte-logo">
          <div className="text-lg text-white/60">Logo du bar</div>
          <div className="mt-2 flex items-center gap-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/5">
              {etat.logoBar ? <img src={etat.logoBar} alt="Logo actuel du bar" className="h-full w-full object-contain" /> : <span aria-hidden="true" className="text-3xl text-white/30">🍺</span>}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <label htmlFor="param-logo" className="btn-verre flex min-h-12 cursor-pointer items-center justify-center rounded-xl px-3 text-center text-lg font-semibold active:scale-95">{etat.logoBar ? 'Changer le logo' : 'Choisir une image'}</label>
              <input id="param-logo" type="file" accept="image/*" onChange={choisirLogo} className="sr-only" />
              {etat.logoBar && <button onClick={() => dispatch({ type: 'LOGO_BAR', logo: '' })} className="min-h-10 rounded-xl text-base font-semibold text-white/60 underline">Retirer le logo</button>}
            </div>
          </div>
          {logoErreur && <p role="alert" className="mt-2 text-lg font-semibold text-[#ff7b7b]">{logoErreur}</p>}
          <p className="mt-2 text-base text-white/55">Une photo ou un logo de ton bar. Il s’affiche en haut, à côté du nom. L’image est réduite sur ton téléphone.</p>
        </div>
      )}

      <div className="mb-3 flex flex-col gap-2">
        {nuage.disponible && <Lien emoji="☁️" titre="Compte et synchronisation" sous={nuage.actif ? `${resume(nuage)?.texte || ''} · ${nuage.bar.nom}` : nuage.session ? `Connecté : ${identifiantLisible(nuage.session.user?.email)}` : 'Garder ton bar en ligne'} onClick={() => allerA('compte')} />}
        {nuage.actif && promoteur && <Lien emoji="👥" titre="Comptes utilisateurs" sous="Inviter un gérant ou un caissier, régler ce qu'il voit" onClick={() => allerA('comptes')} />}
        {promoteur && <Lien emoji="💾" titre="Sauvegarde et copies" sous={etat.reel ? (sauvegarde.ok ? 'Gardé sur ce téléphone' : '⚠ Impossible de garder') : 'Démo : rien n’est gardé'} onClick={() => allerA('sauvegarde')} />}
      </div>

      {nuage.session && <SecuriteCompte />}

      {modifier && <div className="carte mb-3 divide-y divide-white/10 px-4 py-2">
        <Rangee titre="Alerte stock bas (par défaut)" sous="Pour les nouveaux produits. Chaque produit a son propre seuil.">
          <Stepper valeur={r.seuil} formater={(v) => `${v} casier${v > 1 ? 's' : ''}`} moins={() => dispatch({ type: 'REGLAGE', cle: 'seuil', valeur: Math.max(1, r.seuil - 1) })} plus={() => dispatch({ type: 'REGLAGE', cle: 'seuil', valeur: Math.min(10, r.seuil + 1) })} />
        </Rangee>
      </div>}

      {modifier && <><h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Moyens de paiement</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        {PAIEMENTS.map((p) => (
          <Rangee key={p.id} titre={`${p.emoji} ${p.nom}`} sous={p.id === 'especes' ? 'Toujours actif' : p.momo ? 'Mobile Money (arrive directement chez toi)' : ''}>
            <Interrupteur actif={r.moyens[p.id]} desactive={p.id === 'especes'} onChange={(v) => dispatch({ type: 'MOYEN', id: p.id, valeur: v })} />
          </Rangee>
        ))}
      </div></>}

      {(etat.reel || (!dejaInstallee() && modeInstallation())) && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Aide</h2>
          <div className="flex flex-col gap-2">
            {etat.reel && <Lien emoji="💬" titre="Une question ? Écrire sur WhatsApp" sous="Une réponse directement, sur WhatsApp" onClick={() => window.open(lienQuestion(etat.nomBar), '_blank', 'noopener')} />}
            {!dejaInstallee() && modeInstallation() && <Lien emoji="📲" titre="Installer l’application" sous="Une icône sur ton écran, même sans réseau" onClick={reproposer} />}
          </div>
        </>
      )}

      {!etat.reel && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Démo</h2>
          <Bouton variante="neutre" className="mb-2 text-braise" onClick={() => dispatch({ type: 'SIMULER_EQUIPE' })}>Simuler une équipe de 20 serveurs</Bouton>
          <Bouton variante="fantome" onClick={() => dispatch({ type: 'REMETTRE_DEMO' })}>Recommencer la démo</Bouton>
          <EffacerDemo className="mt-1" />
        </>
      )}
    </div>
  )
}
