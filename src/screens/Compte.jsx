import { useCallback, useEffect, useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { signalerAppareil } from '../donnees/appareil.js'
import { raisonLisible } from '../donnees/depotSupabase.js'
import { messageAuth } from '../auth.js'
import { Retour, Bouton } from '../components/ui.jsx'
import { marquerSortie } from '../deconnexion.js'
import { depotLocal } from '../donnees/depotLocal.js'
import { barsUniques } from '../donnees/adhesion.js'
import { prenomPropre, resumeBarLocal, identifiantLisible, codeOuverture } from '../domaine/index.js'
import { lienCodeOuverture } from './Offre.jsx'

const heure = (t) => (t ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')

// Ce que dit la pastille de l'en-tête, en un mot. Sert aussi à l'écran Compte.
export function resume(nuage) {
  if (!nuage.actif) return null
  const { sync, lecture, session } = nuage
  if (lecture.phase === 'refuse') return { ton: 'alerte', texte: 'Bar inaccessible' }
  if (sync.refus.length) return { ton: 'alerte', texte: 'Action refusée' }
  if (sync.connexionRequise || (session === null && sync.nbEnAttente)) return { ton: 'alerte', texte: 'Reconnecte-toi' }
  if (sync.nbEnAttente) return { ton: 'braise', texte: `${sync.nbEnAttente} à envoyer` }
  if (lecture.phase === 'demarrage') return { ton: 'neutre', texte: 'Lecture…' }
  if (sync.horsLigne || lecture.phase === 'copie') return { ton: 'braise', texte: 'Hors ligne' }
  return { ton: 'argent', texte: 'Synchronisé' }
}

const TONS = { alerte: 'bg-alerte/20 text-[#ff7b7b] border-alerte/50', braise: 'bg-braise/15 text-braise border-braise/40', argent: 'bg-argent/15 text-argent border-argent/40', neutre: 'bg-white/10 text-white/70 border-white/15' }
export function Pastille({ nuage, onClick }) {
  const r = resume(nuage)
  if (!r) return null
  return <button onClick={onClick} data-testid="pastille-synchro" className={`shrink-0 rounded-full border px-2 text-sm font-bold ${TONS[r.ton]}`}>{r.texte}</button>
}

const Champ = ({ id, label, ...p }) => (
  <>
    <label htmlFor={id} className="mb-1 block text-lg font-bold text-white/70">{label}</label>
    <input id={id} className="mb-3 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" {...p} />
  </>
)

// Le prénom du compte : écrit à la création, modifiable ici (c'est aussi comme ça qu'un compte plus ancien en reçoit un)
function PrenomCompte() {
  const { prenom } = useDroits()
  const [valeur, setValeur] = useState(prenom)
  const [etat, setEtat] = useState(null) // null | 'envoi' | 'ok' | 'erreur'
  useEffect(() => { setValeur((v) => v || prenom) }, [prenom])
  const propre = prenomPropre(valeur)
  const enregistrer = async (e) => {
    e.preventDefault()
    if (propre.length < 2) return
    setEtat('envoi')
    try {
      const r = await client.auth.updateUser({ data: { prenom: propre } })
      setEtat(r.error ? 'erreur' : 'ok')
    } catch { setEtat('erreur') }
  }
  return (
    <form onSubmit={enregistrer} className="mb-3" data-testid="prenom-compte">
      <label htmlFor="compte-prenom-modif" className="mb-1 block text-lg font-bold text-white/70">Ton prénom</label>
      <div className="flex gap-2">
        <input id="compte-prenom-modif" value={valeur} maxLength={20} autoComplete="given-name" placeholder="Ex : Céline" onChange={(e) => { setValeur(e.target.value); setEtat(null) }} className="h-11 min-w-0 flex-1 rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
        <button type="submit" disabled={etat === 'envoi' || propre.length < 2 || propre === prenom} className="min-h-11 shrink-0 rounded-2xl border border-braise/50 px-4 text-lg font-bold text-braise disabled:opacity-40">Enregistrer</button>
      </div>
      {etat === 'ok' && <p className="mt-1 text-base font-semibold text-argent">✓ Enregistré</p>}
      {etat === 'erreur' && <p role="alert" className="mt-1 text-base font-semibold text-[#ff7b7b]">Impossible pour le moment. Réessaie.</p>}
    </form>
  )
}

export default function Compte({ allerA, onConnexion }) {
  const { etat, nuage } = useStore()
  const { titre } = useDroits()
  const { disponible, actif, bar, session, lecture, sync } = nuage
  const [occupe, setOccupe] = useState(false)
  // Le bar gardé dans la mémoire du téléphone (pas en ligne), d'avant les comptes. On ne le propose que s'il contient vraiment quelque chose.
  const [local] = useState(() => {
    const l = depotLocal.charger()
    if (!l?.etat?.reel) return null
    const r = resumeBarLocal(l.etat)
    return { nom: l.etat.nomBar || 'ton bar', ...r }
  })
  const nomLocal = local?.nom || null
  const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`
  const contenuLocal = local ? [local.prises && pluriel(local.prises, 'prise'), local.soirees && pluriel(local.soirees, 'journée gardée'), local.depenses && pluriel(local.depenses, 'dépense')].filter(Boolean).join(', ') : ''
  const dateLocal = local?.derniere ? new Date(local.derniere).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : null
  const [reseau, setReseau] = useState(() => (typeof navigator === 'undefined' || navigator.onLine !== false))
  useEffect(() => {
    const f = () => setReseau(navigator.onLine !== false)
    window.addEventListener('online', f); window.addEventListener('offline', f)
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f) }
  }, [])
  const [erreur, setErreur] = useState(null)
  const [bars, setBars] = useState(null)
  const [nomNouveau, setNomNouveau] = useState('')
  const [codeNouveau, setCodeNouveau] = useState('') // code de création donné par le fondateur
  const [confirmer, setConfirmer] = useState(null)

  const connecte = !!session
  const lireBars = useCallback(async () => {
    if (!client || !connecte) return
    const a = await client.from('adhesion').select('role, libelle, actif, etablissement_id, etablissement(id, nom, type)')
    if (a.error) { setErreur(messageAuth(a.error)); return }
    setBars(barsUniques(a.data))
  }, [connecte])
  useEffect(() => { lireBars() }, [lireBars])

  if (!disponible) {
    return (
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
        <Retour onClick={() => allerA('reglages')} label="Paramètres" />
        <h1 className="mb-3 entre-doux text-[26px] font-bold leading-tight tracking-tight">Compte et synchronisation</h1>
        <p className="text-xl text-white/70">Cette version de BarPoint n’a pas la synchronisation. Ton bar reste sur ce téléphone.</p>
      </div>
    )
  }

  const sortir = async () => { setOccupe(true); marquerSortie(); try { await client.auth.signOut({ scope: 'local' }) } finally { setOccupe(false); setConfirmer(null) } }
  const creerBar = async () => {
    setOccupe(true); setErreur(null)
    try {
      const cle = codeOuverture(codeNouveau)
      if (!cle) { setErreur('Le code de création a 12 lettres et chiffres (par exemple 1A2B-3C4D-5E6F). Relis le message reçu.'); return }
      const u = await client.rpc('utiliser_code_ouverture', { p_code: cle })
      if (u.error) { setErreur(messageAuth(u.error)); return }
      const r = await client.rpc('creer_etablissement', { p_nom: nomNouveau.trim(), p_type: '' })
      if (r.error) setErreur(messageAuth(r.error))
      else { await signalerAppareil(client, r.data); nuage.choisirBar({ etablissementId: r.data, nom: nomNouveau.trim(), carteVide: true }) }
    } catch (e) { setErreur(messageAuth(e)) } finally { setOccupe(false) }
  }
  const resumeNuage = resume(nuage)
  const horsReseau = actif && (!reseau || sync.horsLigne || (lecture.phase === 'copie' && lecture.erreur !== 'non_connecte'))
  // Un compte = un bar = un abonnement. On ne propose de créer un bar qu'à un compte qui n'en a aucun (la base refuse de toute façon un deuxième).
  const peutCreer = bars !== null && bars.length === 0
  // Un compte avec un seul bar n'a jamais de choix à faire : ce bar s'ouvre tout seul à la connexion.
  // Filet de sécurité : s'il n'a pas pu s'ouvrir (connexion lancée depuis la démo, etc.), on propose quand même de l'ouvrir ici.
  // La liste « Changer de bar » n'existe que pour le cas rare d'un compte qui est dans plusieurs bars.
  const barUniqueFerme = bars !== null && bars.length === 1 && !(actif && bar?.etablissementId === bars[0].id)
  const listeBars = bars !== null && (bars.length > 1 || barUniqueFerme)

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('reglages')} label="Paramètres" />
      <h1 className="mb-4 entre-doux text-[26px] font-bold leading-tight tracking-tight">Compte et synchronisation</h1>

      {actif && (
        <section className="carte mb-4 !p-4" data-testid="bloc-synchro">
          <div className="text-lg text-white/60">Bar ouvert sur ce téléphone</div>
          <div className="mb-2 text-2xl font-bold">{bar.nom || etat.nomBar}</div>
          {resumeNuage && <div className="mb-2"><Pastille nuage={nuage} /></div>}
          {horsReseau && (
            <div className="mb-3 rounded-xl border border-braise/40 bg-braise/10 p-3 text-lg" data-testid="avis-hors-ligne" role="status">
              <div className="mb-1 font-bold text-braise">Pas de connexion internet</div>
              <p className="text-white/80">Continue à travailler : ce que tu notes reste dans le téléphone{sync.nbEnAttente ? ` (${sync.nbEnAttente} à envoyer)` : ''}. Dès que le réseau revient, ça part tout seul dans la base, tu n’as rien à faire. Tu peux aussi toucher « Synchroniser maintenant ».</p>
            </div>
          )}
          <ul className="mb-3 flex flex-col gap-1 text-lg text-white/75">
            <li>À envoyer à la base : <b data-testid="nb-attente">{sync.nbEnAttente}</b></li>
            {sync.derniere && <li>Dernier envoi confirmé à {heure(sync.derniere)}</li>}
            {lecture.le && <li>Bar relu depuis la base à {heure(lecture.le)}</li>}
            {lecture.phase === 'refuse' && <li className="text-[#ff7b7b]">{lecture.erreur === 'lecture_reservee_au_gerant' ? 'Seul le gérant peut ouvrir ce bar pour l’instant.' : 'Ce bar n’appartient pas au compte connecté. Déconnecte-toi puis reconnecte-toi : ton bar s’ouvrira.'}</li>}
            {sync.connexionRequise && <li className="text-[#ff7b7b]">Ta connexion a expiré. Connecte-toi : rien n’est perdu, tout part ensuite.</li>}
            {!sync.stockageOk && <li className="text-[#ff7b7b]">Le téléphone n’a plus de place : ne ferme pas l’app avant que « à envoyer » soit à 0.</li>}
          </ul>
          {sync.refus.length > 0 && (
            <div className="mb-3 rounded-xl border border-alerte/50 bg-alerte/10 p-3 text-lg">
              <div className="mb-1 font-bold text-[#ff7b7b]">{sync.refus.length} action{sync.refus.length > 1 ? 's' : ''} non enregistrée{sync.refus.length > 1 ? 's' : ''} :</div>
              {sync.refus.slice(-5).map((r) => <div key={r.id} className="text-white/80">• {raisonLisible(r.raison)}</div>)}
            </div>
          )}
          <Bouton variante="neutre" disabled={occupe} onClick={() => { nuage.recaler() }}>Synchroniser maintenant</Bouton>
          {sync.refus.length > 0 && <p className="mt-2 text-base text-white/60">« Synchroniser » ne les renvoie pas : une action refusée ne se rejoue pas. Refais-les si besoin, puis efface cette liste.</p>}
          {sync.refus.length > 0 && <Bouton variante="fantome" className="mt-2" onClick={() => nuage.effacerRefus()}>J’ai lu, effacer les refus</Bouton>}
        </section>
      )}

      <section className="carte mb-4 !p-4" data-testid="bloc-compte">
        <div className="mb-2 text-xl font-bold">Compte</div>
        {connecte ? (
          <>
            <p className="mb-1 text-lg text-white/75">Connecté : <b data-testid="email-connecte">{identifiantLisible(session.user?.email)}</b></p>
            {titre && <p className="mb-3 text-lg text-white/75">Ton titre : <b data-testid="titre-compte">{titre}</b></p>}
            {!titre && <div className="mb-2" />}
            <PrenomCompte />
            <Bouton variante="fantome" disabled={occupe} onClick={() => (sync.nbEnAttente ? setConfirmer('sortir') : sortir())}>Me déconnecter</Bouton>
          </>
        ) : (
          <>
            <p className="mb-3 text-lg text-white/70">Connecte-toi pour que ton bar soit gardé en ligne et ne se perde pas avec le téléphone.</p>
            <Bouton onClick={() => onConnexion('connexion')}>Se connecter ou créer un compte</Bouton>
          </>
        )}
        {erreur && <p role="alert" className="mt-3 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      </section>

      {connecte && (listeBars || peutCreer) && (
        <section className="carte mb-4 !p-4" data-testid="bloc-bars">
          {bars === null ? <p className="text-lg text-white/60">Lecture…</p> : (
            <>
              {listeBars && (
                <>
                  <div className="mb-2 text-xl font-bold">{bars.length > 1 ? 'Changer de bar' : 'Ton bar en ligne'}</div>
                  <div className="mb-3 flex flex-col gap-2">
                    {bars.map((b) => {
                      const ouvert = actif && bar?.etablissementId === b.id
                      return (
                        <button key={b.id} disabled={ouvert} onClick={() => nuage.choisirBar({ etablissementId: b.id, nom: b.nom })} className="btn-verre flex min-h-[52px] items-center justify-between rounded-2xl px-4 text-left text-xl font-bold active:scale-[0.98] disabled:opacity-70">
                          <span className="truncate">{b.nom}</span><span className="shrink-0 text-base font-semibold text-white/55">{ouvert ? 'ouvert ici' : `${b.role === 'gerant' ? 'promoteur' : b.libelle || 'utilisateur'} ›`}</span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
              {peutCreer && (
                <>
                  <Champ id="compte-nouveau" label="Créer ton bar" placeholder="Nom du bar" value={nomNouveau} onChange={(e) => setNomNouveau(e.target.value)} />
                  <Champ id="compte-code" label="Code de création" placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" value={codeNouveau} onChange={(e) => setCodeNouveau(e.target.value)} />
                  <p className="-mt-2 mb-3 text-base text-white/60">Nous te le donnons par WhatsApp. <a href={lienCodeOuverture(nomNouveau.trim())} target="_blank" rel="noreferrer" className="font-bold text-braise underline underline-offset-4">Demande-le ici</a>.</p>
                  <Bouton disabled={occupe || nomNouveau.trim().length < 2 || !codeOuverture(codeNouveau)} onClick={creerBar}>Créer ce bar en ligne</Bouton>
                  <p className="mt-3 text-base text-white/50">Un compte = un bar. Le bar déjà noté sur ce téléphone n’est pas copié en ligne.</p>
                </>
              )}
            </>
          )}
        </section>
      )}

      <details className="carte mb-4 !p-4" data-testid="bloc-donnees">
        <summary className="cursor-pointer text-xl font-bold">Où sont mes données ?</summary>
        <div className="mt-3 flex flex-col gap-2 text-lg text-white/75">
          <p>Avec un compte, les ventes, le stock et les chiffres de ton bar sont gardés en ligne, sur des serveurs en Europe, et aussi dans ton téléphone pour travailler sans internet.</p>
          <p>Seul ton compte peut relire les données de ton bar. Les serveurs de ton équipe n’ont pas de compte : ce sont des fiches.</p>
          <p>Ce qui est écrit ne s’efface pas : une erreur se corrige en laissant une trace, pas en effaçant.</p>
          <p>Fais quand même une copie de temps en temps (Paramètres, Sauvegarde et copies) et garde-la ailleurs, par exemple sur WhatsApp. Pour effacer ton compte et ton bar, demande-le sur WhatsApp au numéro du formulaire « Je veux BarPoint ».</p>
        </div>
      </details>

      {actif && local?.aDesDonnees && (
        <section className="carte mb-4 !p-4" data-testid="bloc-ancien-bar">
          <div className="mb-1 text-xl font-bold">Ancien bar de ce téléphone</div>
          <p className="mb-2 text-lg text-white/75">« {nomLocal} » : {contenuLocal || 'des données'}{dateLocal ? `, dernière activité le ${dateLocal}` : ''}.</p>
          <p className="mb-3 text-base text-white/55">C’est le bar d’avant les comptes. Il n’est pas en ligne : si tu l’ouvres, ce que tu notes ne part pas dans la base et n’arrive sur aucun autre téléphone. Ton bar en ligne ne change pas.</p>
          <Bouton variante="fantome" onClick={() => setConfirmer('local')}>{`Ouvrir « ${nomLocal} » (sans compte)`}</Bouton>
        </section>
      )}

      {confirmer && (
        <div className="carte mb-4 !border-braise/50 !p-4" role="alertdialog">
          {confirmer === 'sortir' ? (
            <>
              <p className="mb-3 text-lg font-semibold">{sync.nbEnAttente} action{sync.nbEnAttente > 1 ? 's' : ''} n’{sync.nbEnAttente > 1 ? 'ont' : 'a'} pas encore été envoyée{sync.nbEnAttente > 1 ? 's' : ''}. Elles restent sur ce téléphone et partiront quand tu te reconnecteras.</p>
              <Bouton variante="alerte" onClick={sortir}>Me déconnecter quand même</Bouton>
            </>
          ) : (
            <>
              <p className="mb-3 text-lg font-semibold">{sync.nbEnAttente ? `${sync.nbEnAttente} action${sync.nbEnAttente > 1 ? 's' : ''} attend${sync.nbEnAttente > 1 ? 'ent' : ''} d’être envoyée${sync.nbEnAttente > 1 ? 's' : ''} : elles resteront sur ce téléphone et ne partiront que si tu rouvres ce bar.` : nomLocal ? `Tu ouvres « ${nomLocal} », le bar gardé dans la mémoire de ce téléphone, sans compte (${contenuLocal || 'des données'}). Ce que tu y notes ne part pas en ligne. Le bar en ligne reste intact.` : 'Tu retrouves la démo de ce téléphone. Le bar en ligne reste intact.'}</p>
              <Bouton onClick={() => nuage.choisirBar(null)}>{`Ouvrir « ${nomLocal} »`}</Bouton>
            </>
          )}
          <Bouton variante="fantome" className="mt-2" onClick={() => setConfirmer(null)}>Annuler</Bouton>
        </div>
      )}
    </div>
  )
}
