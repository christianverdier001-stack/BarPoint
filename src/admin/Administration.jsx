// LA CONSOLE DU FONDATEUR. Une seule personne y entre : le fondateur de BarPoint (la base le vérifie à chaque demande).
// Elle voit des compteurs par bar (jamais les ventes ni la caisse d'un promoteur) et peut suspendre, réactiver, activer un abonnement, prolonger un essai.
import { identifiantLisible, codeLisible } from '../domaine/index.js'
import MiseAJour from '../components/MiseAJour.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bouton, Carte, Logo } from '../components/ui.jsx'
import { NOM_DOUBLON, NOM_RAISON, NOM_STATUT, STATUTS, statutAvecDuree, TRIS, bonsEnCsv, DUREES_ABONNEMENT, compteurs, doublonsDe, filtrerBars, finAbonnementPrevue, joursAbonnement, joursDEssai, peutCocher, peutSupprimer, peutSuspendre, raisonsDeSurveillance, statutDeReactivation } from '../domaine/plateforme.js'
import { proposerFichier } from '../fichier.js'
import { marquerSortie } from '../deconnexion.js'
import { activerAbonnement, changerStatut, chargerTout, deconnecter, prolongerEssai, supprimerBar, remettreMotDePasse, creerCode, annulerCode } from './donnees.js'

const jour = (x) => (x ? new Date(x).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const heure = (x) => (x ? new Date(x).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const ilYa = (x, maintenant = Date.now()) => {
  if (!x) return 'jamais'
  const j = Math.floor((maintenant - new Date(x).getTime()) / 86400000)
  return j <= 0 ? 'aujourd’hui' : j === 1 ? 'hier' : `il y a ${j} jours`
}
const COULEUR_STATUT = { actif: 'bg-argent/15 text-argent', essai: 'bg-braise/15 text-braise', suspendu: 'bg-alerte/15 text-alerte', resilie: 'bg-white/10 text-white/55' }
const ACTION = { bar_cree: 'Bar créé', compte_rejoint: 'Un compte a rejoint le bar', statut: 'Statut changé', plan: 'Plan changé', essai: 'Essai prolongé', supprime: 'Bar supprimé', mot_de_passe: 'Mot de passe remis' }
const ETAT_INVITATION = { en_attente: ['En attente', 'bg-braise/15 text-braise'], utilisee: ['Utilisée', 'bg-argent/15 text-argent'], annulee: ['Annulée', 'bg-white/10 text-white/55'], expiree: ['Expirée', 'bg-white/10 text-white/55'] }
const MESSAGES = { pas_fondateur: 'Ce compte n’est pas celui du fondateur.', bar_inconnu: 'Ce bar n’existe plus.', statut_invalide: 'Statut inconnu.', plan_invalide: 'Plan inconnu.', jours_invalide: 'Nombre de jours invalide.', bar_non_suspendu: 'Ce bar n’est pas suspendu : suspends-le d’abord.', code_inconnu: 'Ce code n’existe pas.', code_utilise: 'Ce code est déjà pris : on ne peut plus l’annuler.', bar_introuvable: 'Ce bar n’existe plus.', mot_de_passe_invalide: 'Le mot de passe doit avoir au moins 6 caractères.' }
const messageErreur = (e) => { const m = String(e?.message || e); return MESSAGES[m] || (/fetch|network|failed/i.test(m) ? 'Pas de connexion à internet.' : 'Ça n’a pas marché. Réessaie.') }

const Corbeille = ({ taille = 16 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" /></svg>
)

const Pause = ({ taille = 20 }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M10 9v6M14 9v6" /></svg>
)

const Pastille = ({ className = '', children, ...reste }) => <span {...reste} className={`inline-flex items-center rounded-full px-2 py-0.5 text-sm font-bold ${className}`}>{children}</span>

function Interrupteur({ actif, desactive, label, onClick }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={label} disabled={desactive} onClick={onClick}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${actif ? 'bg-argent' : 'bg-white/20'} ${desactive ? 'opacity-40' : ''}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${actif ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  )
}

function Fenetre({ titre, onFermer, children }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onFermer])
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/80 sm:items-center" onClick={onFermer}>
      <div className="carte max-h-[92%] w-full max-w-xl overflow-y-auto !rounded-b-none !rounded-t-[28px] p-5 pb-8 sm:!rounded-[28px]" role="dialog" aria-label={titre} onClick={(e) => e.stopPropagation()}>
        <h2 className="mb-4 text-2xl font-bold leading-tight">{titre}</h2>
        {children}
      </div>
    </div>
  )
}

const Choix = ({ options, valeur, onChoisir, desactive }) => (
  <div className="flex flex-wrap gap-2">
    {options.map(([id, label]) => (
      <button key={id} type="button" disabled={desactive} aria-pressed={valeur === id} onClick={() => onChoisir(id)}
        className={`min-h-10 rounded-xl px-3 text-lg font-semibold transition ${valeur === id ? 'btn-braise' : 'bg-white/8 text-white/70'}`}>{label}</button>
    ))}
  </div>
)

// Une décision : un seul écran de confirmation pour suspendre, réactiver ou résilier
function Confirmation({ bar, vers, onFermer, onValider, occupe }) {
  const [motif, setMotif] = useState('')
  const titre = vers === 'suspendu' ? `Suspendre « ${bar.nom} » ?` : vers === 'resilie' ? `Résilier « ${bar.nom} » ?` : `Réactiver « ${bar.nom} » ?`
  const texte = vers === 'suspendu'
    ? 'Le bar reste lisible mais ne peut plus rien enregistrer (ventes, stock, caisse). Ce qu’il a déjà tapé reste en attente et partira à la réactivation.'
    : vers === 'resilie'
      ? 'Le bar est fermé comme client : lecture seule, plus aucun geste. Tu pourras le remettre en service plus tard.'
      : 'Le bar peut de nouveau enregistrer. Ce qu’il avait tapé pendant la suspension part tout de suite.'
  return (
    <Fenetre titre={titre} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">{texte}</p>
      {vers !== 'actif' && vers !== 'essai' && (
        <>
          <label htmlFor="adm-motif" className="mb-1 block text-lg font-semibold text-white/70">Motif (gardé dans le journal)</label>
          <input id="adm-motif" value={motif} maxLength={120} onChange={(e) => setMotif(e.target.value)} placeholder="Ex : abonnement non payé"
            className="mb-4 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
        </>
      )}
      <div className="flex gap-2">
        <Bouton variante="neutre" onClick={onFermer} disabled={occupe}>Annuler</Bouton>
        <Bouton variante={vers === 'actif' || vers === 'essai' ? 'argent' : 'alerte'} disabled={occupe} onClick={() => onValider(vers, motif)}>
          {occupe ? '…' : vers === 'suspendu' ? 'Suspendre' : vers === 'resilie' ? 'Résilier' : 'Réactiver'}
        </Bouton>
      </div>
    </Fenetre>
  )
}

// Ouverte quand on clique sur « Actif » dans la fiche d'un bar : on choisit 1, 3, 6 ou 12 mois payés, ou on offre l'accès sans fin (0).
// La date de fin est montrée avant d'envoyer. La note (montant, mode de paiement) va dans le journal.
function ConfirmationAbonnement({ bar, maintenant, onFermer, onValider, occupe }) {
  const [mois, setMois] = useState(null)
  const [note, setNote] = useState('')
  const fin = mois ? finAbonnementPrevue(bar, mois, maintenant) : null
  const choix = (n, label) => (
    <button key={n} type="button" disabled={occupe} aria-pressed={mois === n} onClick={() => setMois(n)}
      className={`min-h-10 rounded-xl px-3 text-lg font-semibold transition ${mois === n ? 'btn-braise' : 'bg-white/8 text-white/70'}`}>{label}</button>
  )
  return (
    <Fenetre titre={`Activer « ${bar.nom} »`} onFermer={onFermer}>
      <div className="mb-3 flex flex-wrap gap-2">
        {DUREES_ABONNEMENT.map((n) => choix(n, `${n} mois`))}
        {choix(0, 'Offrir sans fin')}
      </div>
      <p className="mb-3 text-lg text-white/70" aria-live="polite">
        {mois === null
          ? 'Choisis la durée payée. Le bar passe « actif ». Les mois commencent à la fin de son accès en cours, s’il n’est pas fini.'
          : mois === 0
            ? 'Le bar passe « actif », sans date de fin : il ne sera plus jamais relancé. À réserver aux bars que tu offres.'
            : <>Le bar passe « actif ». L’abonnement ira jusqu’au <strong className="text-white">{jour(fin)}</strong>{bar.statut === 'essai' && fin && new Date(bar.essai_fin) > new Date(maintenant) ? ' (les jours d’essai qui restent ne sont pas perdus)' : ''}. Il sera prévenu 7 jours puis 3 jours avant la fin.</>}
      </p>
      <label htmlFor="adm-note" className="mb-1 block text-lg font-semibold text-white/70">Note (gardée dans le journal)</label>
      <input id="adm-note" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Ex : 15 000 FCFA, MoMo"
        className="mb-4 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
      <div className="flex gap-2">
        <Bouton variante="neutre" onClick={onFermer} disabled={occupe}>Annuler</Bouton>
        <Bouton variante="argent" disabled={occupe || mois === null} onClick={() => onValider(mois, note)}>{occupe ? '…' : 'Activer'}</Bouton>
      </div>
    </Fenetre>
  )
}

// Suspendre plusieurs bars d'un coup : un seul motif, gardé dans le journal pour chacun
function ConfirmationSuspensionGroupee({ bars, onFermer, onValider, occupe }) {
  const [motif, setMotif] = useState('')
  return (
    <Fenetre titre={`Suspendre ${bars.length} bar${bars.length > 1 ? 's' : ''} ?`} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Ces bars restent lisibles mais ne peuvent plus rien enregistrer. Ce qu’ils tapent en attendant reste sur leur téléphone et part à la réactivation.</p>
      <ul className="mb-3 max-h-32 list-disc overflow-y-auto pl-5 text-lg text-white/80">{bars.map((b) => <li key={b.id}>{b.nom}</li>)}</ul>
      <label htmlFor="adm-motif-groupe" className="mb-1 block text-lg font-semibold text-white/70">Motif (gardé dans le journal)</label>
      <input id="adm-motif-groupe" value={motif} maxLength={120} onChange={(e) => setMotif(e.target.value)} placeholder="Ex : abonnement non payé"
        className="mb-4 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
      <div className="flex gap-2">
        <Bouton variante="neutre" onClick={onFermer} disabled={occupe}>Annuler</Bouton>
        <Bouton variante="alerte" disabled={occupe} onClick={() => onValider(motif)}>{occupe ? '…' : 'Suspendre'}</Bouton>
      </div>
    </Fenetre>
  )
}

// Supprimer pour de bon : on doit écrire SUPPRIMER pour que le bouton s'active
function ConfirmationSuppression({ bars, onFermer, onValider, occupe }) {
  const [mot, setMot] = useState('')
  const un = bars.length === 1
  return (
    <Fenetre titre={un ? `Supprimer « ${bars[0].nom} » ?` : `Supprimer ${bars.length} bars ?`} onFermer={onFermer}>
      <p className="mb-2 text-lg font-semibold text-alerte">Cette action est définitive. Elle ne peut pas être annulée.</p>
      <p className="mb-3 text-lg text-white/70">
        {un ? 'Le bar disparaît' : 'Les bars disparaissent'} avec tous leurs gestes (ventes, stock, caisse), leurs comptes liés, leurs invitations et leurs notifications.
        Les personnes gardent leur compte et pourront créer un autre bar. Une ligne reste dans le journal.
      </p>
      {!un && <ul className="mb-3 max-h-32 list-disc overflow-y-auto pl-5 text-lg text-white/80">{bars.map((b) => <li key={b.id}>{b.nom}</li>)}</ul>}
      <label htmlFor="adm-suppr" className="mb-1 block text-lg font-semibold text-white/70">Pour confirmer, écris SUPPRIMER</label>
      <input id="adm-suppr" value={mot} autoComplete="off" autoCapitalize="characters" onChange={(e) => setMot(e.target.value)} placeholder="SUPPRIMER"
        className="mb-4 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
      <div className="flex gap-2">
        <Bouton variante="neutre" onClick={onFermer} disabled={occupe}>Annuler</Bouton>
        <Bouton variante="alerte" disabled={occupe || mot.trim().toUpperCase() !== 'SUPPRIMER'} onClick={onValider}>{occupe ? '…' : 'Supprimer définitivement'}</Bouton>
      </div>
    </Fenetre>
  )
}

const ETAT_CODE = { libre: ['Libre', 'bg-argent/15 text-argent'], utilise: ['Pris, bar pas encore créé', 'bg-braise/15 text-braise'], bar_cree: ['Bar créé', 'bg-white/10 text-white/70'], annule: ['Annulé', 'bg-white/10 text-white/55'], expire: ['Expiré', 'bg-white/10 text-white/55'] }

// Les codes de création : sans code donné par le fondateur, personne ne peut créer un bar. Un code sert une fois, vaut 30 jours.
function PanneauCodes({ codes, agir, occupe }) {
  const [note, setNote] = useState('')
  const [dernier, setDernier] = useState(null)
  const [copie, setCopie] = useState(null)
  const message = (c) => `Bonjour, voici ton code de création BarPoint : ${codeLisible(c)}\nVa sur ${window.location.origin}, touche « Créer mon bar » et écris ce code. Il sert une seule fois et vaut 30 jours.`
  const copier = async (c) => { try { await navigator.clipboard.writeText(message(c)); setCopie(c) } catch { setCopie(null) } }
  const creer = () => agir(async () => { setDernier(await creerCode(note.trim())); setNote('') }, 'Code créé. Envoie-le à la personne.')
  return (
    <div data-testid="codes-ouverture">
      <Carte className="mb-3 !p-3">
        <label htmlFor="adm-code-note" className="mb-1 block text-lg font-semibold text-white/70">Pour qui est ce code ?</label>
        <input id="adm-code-note" value={note} maxLength={80} onChange={(e) => setNote(e.target.value)} placeholder="Ex : Awa, bar Chez Maman"
          className="mb-3 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
        <Bouton disabled={occupe} onClick={creer}>Créer un code</Bouton>
        {dernier && (
          <div className="mt-3 rounded-2xl bg-white/5 p-3" data-testid="code-cree">
            <p className="text-base text-white/55">Nouveau code</p>
            <p className="text-3xl font-black tracking-widest text-braise">{codeLisible(dernier)}</p>
          </div>
        )}
      </Carte>
      <ul className="space-y-2">
        {codes.map((c) => {
          const [nom, cl] = ETAT_CODE[c.etat] || [c.etat, 'bg-white/10 text-white/55']
          return (
            <li key={c.code} data-code={c.code}>
              <Carte className="!p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xl font-black tracking-wider">{codeLisible(c.code)}</p>
                  <Pastille className={cl}>{nom}</Pastille>
                </div>
                <p className="truncate text-lg text-white/65">{c.note || 'Sans nom'} · créé le {jour(c.cree_le)}{c.etat === 'libre' ? `, valable jusqu’au ${jour(c.expire_le)}` : ''}</p>
                {c.utilise_par && <p className="truncate text-lg text-white/55">Pris par {identifiantLisible(c.utilise_par)}{c.bar ? ` · bar « ${c.bar} »` : ''}</p>}
                {c.etat === 'libre' && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a href={`https://wa.me/?text=${encodeURIComponent(message(c.code))}`} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/80">Envoyer sur WhatsApp</a>
                    <button type="button" onClick={() => copier(c.code)} className="min-h-10 rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/80">{copie === c.code ? 'Copié ✓' : 'Copier le message'}</button>
                    <button type="button" disabled={occupe} onClick={() => agir(() => annulerCode(c.code), 'Code annulé.')} className="min-h-10 rounded-xl bg-alerte/15 px-3 text-lg font-semibold text-alerte">Annuler</button>
                  </div>
                )}
              </Carte>
            </li>
          )
        })}
        {!codes.length && <p className="py-8 text-center text-xl text-white/55">Aucun code pour l’instant.</p>}
      </ul>
    </div>
  )
}

function Detail({ bar, maintenant, onFermer, agir, occupe, onStatut }) {
  const raisons = raisonsDeSurveillance(bar, maintenant)
  const j = joursDEssai(bar, maintenant)
  const ja = joursAbonnement(bar, maintenant)
  const [choixDuree, setChoixDuree] = useState(false)
  const [mdp, setMdp] = useState('')
  const ligne = (a, b) => <div className="flex justify-between gap-3 border-b border-white/8 py-2 text-lg"><span className="text-white/55">{a}</span><span className="text-right font-semibold">{b}</span></div>
  return (
    <Fenetre titre={bar.nom} onFermer={onFermer}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Pastille className={COULEUR_STATUT[bar.statut]}>{statutAvecDuree(bar)}</Pastille>
        {raisons.map((r) => <Pastille key={r} className="bg-alerte/15 text-alerte">{NOM_RAISON[r]}</Pastille>)}
        {doublonsDe(bar).map((r) => <Pastille key={r} className="bg-orange-400/15 text-orange-300" data-doublon={r}>{NOM_DOUBLON[r]}</Pastille>)}
      </div>
      <div className="mb-4">
        {ligne('Promoteur', identifiantLisible(bar.promoteur_email) || '—')}
        {ligne('Type', bar.type)}
        {ligne('Créé le', jour(bar.cree_le))}
        {ligne('Comptes', bar.nb_comptes)}
        {ligne('Invitations en attente', bar.nb_invitations)}
        {ligne('Dernière activité', ilYa(bar.derniere_activite, maintenant))}
        {ligne('Gestes sur 7 jours', bar.gestes_7j)}
        {bar.essai_fin && bar.statut !== 'actif' && ligne('Fin d’essai', `${jour(bar.essai_fin)}${j !== null ? (j >= 0 ? ` (${j} j)` : ` (dépassé de ${-j} j)`) : ''}`)}
        {bar.statut === 'actif' && ligne('Abonnement', bar.abonnement_fin ? `jusqu’au ${jour(bar.abonnement_fin)}${ja >= 0 ? ` (${ja} j)` : ` (fini depuis ${-ja} j)`}` : 'sans date de fin')}
      </div>
      {choixDuree && <ConfirmationAbonnement bar={bar} maintenant={maintenant} occupe={occupe} onFermer={() => setChoixDuree(false)}
        onValider={async (m, note) => { await agir(() => activerAbonnement(bar.id, m, note), m === 0 ? 'Accès offert, sans fin.' : `Abonnement de ${m} mois activé.`); setChoixDuree(false) }} />}
      <h3 className="mb-2 text-lg font-bold text-white/70">Statut</h3>
      <div className="mb-4"><Choix options={STATUTS.map((s) => [s, NOM_STATUT[s]])} valeur={bar.statut} desactive={occupe} onChoisir={(s) => (s === 'actif' ? setChoixDuree(true) : s !== bar.statut && onStatut(bar, s))} /></div>
      <h3 className="mb-2 text-lg font-bold text-white/70">Prolonger l’essai</h3>
      <div className="mb-2 flex gap-2">
        {[7, 14, 30].map((n) => (
          <button key={n} type="button" disabled={occupe} onClick={() => agir(() => prolongerEssai(bar.id, n), `Essai prolongé de ${n} jours.`)} className="min-h-10 rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/80">+ {n} jours</button>
        ))}
      </div>
      {bar.promoteur_email && (
        <div className="mb-3" data-testid="remise-mdp">
          <h3 className="mb-2 text-lg font-bold text-white/70">Mot de passe perdu</h3>
          <p className="mb-2 text-base text-white/55">Après avoir vérifié que c’est bien le promoteur (WhatsApp), tu lui donnes un mot de passe provisoire. Il le change ensuite dans Paramètres.</p>
          <div className="flex gap-2">
            <input id="adm-mdp" aria-label="Mot de passe provisoire" value={mdp} maxLength={72} onChange={(e) => setMdp(e.target.value)} placeholder="6 caractères minimum"
              className="h-11 min-w-0 flex-1 rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
            <button type="button" disabled={occupe || mdp.length < 6} onClick={async () => { await agir(() => remettreMotDePasse(bar.id, mdp), 'Mot de passe remis. Donne-le au promoteur.'); setMdp('') }}
              className="min-h-11 rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/80 disabled:opacity-40">Remettre</button>
          </div>
        </div>
      )}
      <p className="text-base text-white/45">Les chiffres d’argent d’un bar (ventes, caisse) ne sont jamais visibles ici.</p>
    </Fenetre>
  )
}

export default function Administration() {
  const [donnees, setDonnees] = useState(null) // { bars, invitations, journal }
  const [erreur, setErreur] = useState(null)
  const [info, setInfo] = useState(null)
  const [actualise, setActualise] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [onglet, setOnglet] = useState('bars')
  const [statut, setStatut] = useState('tous')
  const [tri, setTri] = useState('recentes')
  const [recherche, setRecherche] = useState('')
  const [ouvert, setOuvert] = useState(null) // id du bar dont la fiche est ouverte
  const [decision, setDecision] = useState(null) // { bar, vers }
  const [aSuspendre, setASuspendre] = useState(null) // liste de bars en cours de confirmation de suspension groupée
  const [aSupprimer, setASupprimer] = useState(null) // liste de bars en cours de confirmation de suppression
  const [selection, setSelection] = useState(null) // null : mode normal ; Set d'identifiants : mode « Sélectionner »
  const [maintenant, setMaintenant] = useState(() => Date.now())

  // Rend le nombre de bars lus, ou null si la lecture a échoué
  const charger = useCallback(async () => {
    try { const d = await chargerTout(); setDonnees(d); setErreur(null); setMaintenant(Date.now()); return d.bars.length } catch (e) { setErreur(messageErreur(e)); return null }
  }, [])
  // Le bouton « Actualiser » : il dit qu'il travaille, puis il dit l'heure et le nombre de bars lus (sinon, quand rien n'a changé, on croit qu'il ne marche pas)
  const actualiser = async () => {
    setActualise(true); setInfo(null)
    const n = await charger()
    setActualise(false)
    if (n !== null) setInfo(`Liste à jour à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} : ${n} bar${n > 1 ? 's' : ''}.`)
  }
  useEffect(() => { charger() }, [charger])

  const bars = donnees?.bars || []
  const c = useMemo(() => compteurs(bars, maintenant), [bars, maintenant])
  const liste = useMemo(() => filtrerBars(bars, { statut, recherche, tri }, maintenant), [bars, statut, recherche, tri, maintenant])
  const barOuvert = ouvert ? bars.find((b) => b.id === ouvert) : null

  const agir = async (fait, ok) => {
    setOccupe(true); setInfo(null)
    try { await fait(); await charger(); setInfo(ok) } catch (e) { setErreur(messageErreur(e)) } finally { setOccupe(false) }
  }
  const valider = async (vers, motif) => {
    const { bar } = decision
    await agir(() => changerStatut(bar.id, vers, motif), vers === 'suspendu' ? `« ${bar.nom} » est suspendu.` : vers === 'resilie' ? `« ${bar.nom} » est résilié.` : `« ${bar.nom} » est de nouveau ${vers === 'essai' ? 'en essai' : 'actif'}.`)
    setDecision(null)
  }
  // On ne touche que ce qui est affiché ET coché : un filtre qui cache un bar le sort de la sélection
  const coches = selection ? liste.filter((b) => selection.has(b.id) && peutCocher(b)) : []
  const choisis = coches.filter(peutSupprimer) // à supprimer : les suspendus cochés
  const suspendables = coches.filter(peutSuspendre) // à suspendre : les actifs et en essai cochés
  const cochables = liste.filter(peutCocher)
  const cocher = (b) => { if (!peutCocher(b)) return; setSelection((s) => { const n = new Set(s); n.has(b.id) ? n.delete(b.id) : n.add(b.id); return n }) }
  const toutCocher = () => setSelection((s) => (cochables.length > 0 && cochables.every((b) => s.has(b.id)) ? new Set() : new Set(cochables.map((b) => b.id))))
  const suspendreGroupe = async (motif) => {
    const cibles = aSuspendre
    setOccupe(true); setInfo(null); setErreur(null)
    let faits = 0, echec = null
    for (const b of cibles) { try { await changerStatut(b.id, 'suspendu', motif); faits++ } catch (e) { echec = `« ${b.nom} » : ${messageErreur(e)}`; break } }
    try { await charger() } catch { /* l'erreur de lecture s'affiche d'elle-même */ }
    setOccupe(false); setASuspendre(null)
    if (faits) setInfo(faits === 1 ? 'Un bar suspendu.' : `${faits} bars suspendus.`)
    if (echec) setErreur(`${echec}${faits ? ` (${faits} déjà suspendu${faits > 1 ? 's' : ''}).` : ''}`)
  }
  const supprimer = async () => {
    const cibles = aSupprimer
    setOccupe(true); setInfo(null); setErreur(null)
    let faits = 0, echec = null
    for (const b of cibles) { try { await supprimerBar(b.id); faits++ } catch (e) { echec = `« ${b.nom} » : ${messageErreur(e)}`; break } }
    try { await charger() } catch { /* l'erreur de lecture s'affiche d'elle-même */ }
    setOccupe(false); setASupprimer(null); setOuvert(null)
    if (faits) { setSelection(null); setInfo(faits === 1 ? 'Un bar supprimé.' : `${faits} bars supprimés.`) }
    if (echec) setErreur(`${echec}${faits ? ` (${faits} déjà supprimé${faits > 1 ? 's' : ''}).` : ''}`)
  }
  const basculer = (b) => setDecision({ bar: b, vers: b.statut === 'suspendu' ? statutDeReactivation(b) : 'suspendu' })
  const sortir = async () => { marquerSortie(); await deconnecter() }
  const exporter = () => proposerFichier(`barpoint-bars-${new Date().toISOString().slice(0, 10)}.csv`, bonsEnCsv(liste), 'text/csv;charset=utf-8').catch(() => setErreur('Le fichier n’a pas pu être créé.'))

  const KPI = [
    // chaque chiffre ouvre la liste des bars qui le composent : [nom, chiffre, filtre, tri]
    ['Bars en service', c.total - c.resilies, 'enservice', null],
    ['Comptes', c.comptes, 'enservice', 'comptes'],
    ['En essai', c.essai, 'essai', null],
    ['Nouveaux ce mois', c.nouveauxCeMois, 'nouveaux', null],
    ['À surveiller', c.aSurveiller, 'surveiller', null],
  ]
  const FILTRES_CARTES = { enservice: 'Bars en service', nouveaux: 'Nouveaux ce mois' } // filtres sans pastille dans la liste : on affiche leur nom au-dessus
  const CHIPS = [['tous', 'Tous', bars.length], ['actif', 'Actifs', c.actifs], ['essai', 'En essai', c.essai], ['suspendu', 'Suspendus', c.suspendus], ['resilie', 'Résiliés', c.resilies], ['surveiller', 'À surveiller', c.aSurveiller], ['doublons', 'Doublons', c.doublons]]
  const champ = 'h-11 rounded-2xl border-2 border-white/15 bg-white/5 px-3 text-lg font-semibold text-white'

  return (
    <div className="fixed inset-0 overflow-y-auto bg-fond text-white">
      {/* « Nouvelle version disponible » : sans lui, une console ouverte depuis l'écran d'accueil du téléphone reste sur son ancienne copie */}
      <div className="fixed inset-x-0 top-0 z-[95]"><MiseAJour /></div>
      <div className={`mx-auto w-full max-w-5xl px-4 pt-5 ${selection ? 'pb-28' : 'pb-16'}`}>
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Logo taille={36} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-3xl font-bold leading-tight">Administration</h1>
              <p className="truncate whitespace-nowrap text-lg text-white/55" data-testid="sous-titre">Console plateforme · {new Date(maintenant).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button type="button" onClick={actualiser} disabled={actualise} aria-busy={actualise} className="min-h-10 rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/80 disabled:opacity-60">{actualise ? 'Actualisation…' : 'Actualiser'}</button>
            <button type="button" onClick={sortir} className="min-h-10 rounded-xl border border-white/20 px-3 text-lg font-semibold text-white/80">Se déconnecter</button>
          </div>
        </header>

        {erreur && <div role="alert" className="mb-4 rounded-2xl bg-alerte/15 p-3 text-lg font-semibold text-alerte">{erreur}</div>}
        {info && <div role="status" className="mb-4 rounded-2xl bg-argent/15 p-3 text-lg font-semibold text-argent">{info}</div>}

        {!donnees && !erreur && <p className="py-10 text-center text-xl text-white/55">Chargement…</p>}

        {donnees && (
          <>
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {KPI.map(([nom, n, filtre, ordre]) => (
                <button key={nom} type="button" data-carte={nom} onClick={() => { setOnglet('bars'); setStatut(filtre); setTri(ordre || 'recentes'); setRecherche('') }}
                  className="carte block p-4 text-left transition active:scale-[0.98]">
                  <span className="block text-4xl font-bold leading-none" data-kpi={nom}>{n}</span>
                  <span className="mt-1 block text-lg text-white/55">{nom}</span>
                </button>
              ))}
            </div>

            <div className="verre mb-4 flex gap-1 rounded-xl p-1" role="tablist">
              {[['bars', 'Bars'], ['codes', 'Codes'], ['invitations', 'Invitations'], ['journal', 'Journal']].map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={onglet === id} onClick={() => setOnglet(id)}
                  className={`min-h-10 flex-1 rounded-lg px-2 text-lg font-semibold transition ${onglet === id ? 'btn-braise' : 'text-white/60'}`}>{label}</button>
              ))}
            </div>

            {onglet === 'bars' && (
              <>
                <div className="mb-3 flex flex-wrap gap-2">
                  {CHIPS.map(([id, label, n]) => (
                    <button key={id} type="button" aria-pressed={statut === id} onClick={() => setStatut(id)}
                      className={`min-h-9 rounded-full px-3 text-lg font-semibold transition ${statut === id ? 'btn-braise' : 'bg-white/8 text-white/70'}`}>{label} · {n}</button>
                  ))}
                </div>
                {FILTRES_CARTES[statut] && (
                  <p className="mb-3 flex items-center gap-2 text-lg text-white/70" data-testid="filtre-carte">
                    <span className="rounded-full bg-braise/20 px-3 py-1 font-semibold text-braise">{FILTRES_CARTES[statut]}</span>
                    <button type="button" onClick={() => setStatut('tous')} className="min-h-9 rounded-full px-3 text-base font-semibold text-white/60 underline">Voir tous</button>
                  </p>
                )}
                <div className="mb-3 flex flex-wrap gap-2">
                  <input aria-label="Chercher un bar" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un bar, un e-mail…" className={`${champ} min-w-0 flex-1 basis-56`} />
                  <select aria-label="Trier" value={tri} onChange={(e) => setTri(e.target.value)} className={champ}>
                    {Object.entries(TRIS).map(([id, [nom]]) => <option key={id} value={id}>{nom}</option>)}
                  </select>
                  <button type="button" onClick={exporter} disabled={!liste.length} className="min-h-11 rounded-2xl bg-white/8 px-4 text-lg font-semibold text-white/80 disabled:opacity-40">Exporter CSV</button>
                </div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-lg text-white/55">{liste.length} bar{liste.length > 1 ? 's' : ''}</p>
                  {!selection && <button type="button" onClick={() => setSelection(new Set())} disabled={!liste.length} className="min-h-10 rounded-full border border-braise/50 px-4 text-lg font-bold uppercase tracking-wider text-braise disabled:opacity-40">Sélectionner</button>}
                </div>
                <ul className="space-y-2">
                  {liste.map((b) => {
                    const raisons = raisonsDeSurveillance(b, maintenant)
                    return (
                      <li key={b.id}>
                        <Carte className={`flex items-center gap-3 !p-3 ${selection && !peutCocher(b) ? 'opacity-60' : ''}`} data-bar={b.nom}>
                          {selection && (
                            <input type="checkbox" aria-label={`Sélectionner ${b.nom}`} checked={selection.has(b.id) && peutCocher(b)} disabled={!peutCocher(b)} onChange={() => cocher(b)}
                              className="h-6 w-6 shrink-0 accent-[#ff7a00] disabled:opacity-40" />
                          )}
                          <button type="button" onClick={() => (selection ? cocher(b) : setOuvert(b.id))} aria-label={selection ? undefined : `Ouvrir ${b.nom}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xl font-bold">{b.nom}</p>
                              <p className="truncate text-lg text-white/55">{identifiantLisible(b.promoteur_email) || '—'} · {b.nb_comptes} compte{b.nb_comptes > 1 ? 's' : ''} · actif {ilYa(b.derniere_activite, maintenant)}</p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                <Pastille className={COULEUR_STATUT[b.statut]}>{statutAvecDuree(b)}</Pastille>
                                {raisons.map((r) => <Pastille key={r} className="bg-alerte/15 text-alerte">{NOM_RAISON[r]}</Pastille>)}
                                {doublonsDe(b).map((r) => <Pastille key={r} className="bg-orange-400/15 text-orange-300" data-doublon={r}>{NOM_DOUBLON[r]}</Pastille>)}
                              </div>
                            </div>
                            {!selection && <span aria-hidden="true" className="text-2xl text-white/40">›</span>}
                          </button>
                          {!selection && (
                            <>
                              <button type="button" aria-label={`Supprimer ${b.nom}`} title={peutSupprimer(b) ? 'Supprimer ce bar' : 'Suspends le bar pour pouvoir le supprimer'} disabled={occupe || !peutSupprimer(b)} onClick={() => setASupprimer([b])}
                                className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-bold transition ${peutSupprimer(b) ? 'bg-alerte/15 text-alerte active:scale-95' : 'bg-white/5 text-white/25'}`}><Corbeille />Supprimer</button>
                              <Interrupteur actif={b.statut === 'actif' || b.statut === 'essai'} desactive={occupe || b.statut === 'resilie'} label={b.statut === 'suspendu' ? `Réactiver ${b.nom}` : `Suspendre ${b.nom}`} onClick={() => basculer(b)} />
                            </>
                          )}
                        </Carte>
                      </li>
                    )
                  })}
                </ul>
                {!liste.length && <p className="py-8 text-center text-xl text-white/55">Aucun bar ne correspond.</p>}
              </>
            )}

            {onglet === 'codes' && <PanneauCodes codes={donnees.codes || []} agir={agir} occupe={occupe} />}

            {onglet === 'invitations' && (
              <ul className="space-y-2">
                {donnees.invitations.map((i) => {
                  const [nom, cl] = ETAT_INVITATION[i.etat] || [i.etat, 'bg-white/10 text-white/55']
                  return (
                    <li key={i.id}>
                      <Carte className="flex items-center gap-3 !p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xl font-bold">{i.bar}</p>
                          <p className="truncate text-lg text-white/55">{i.nom || i.libelle || 'Invitation'} · créée le {jour(i.cree_le)}</p>
                        </div>
                        <Pastille className={cl}>{nom}</Pastille>
                      </Carte>
                    </li>
                  )
                })}
                {!donnees.invitations.length && <p className="py-8 text-center text-xl text-white/55">Aucune invitation.</p>}
              </ul>
            )}

            {onglet === 'journal' && (
              <ul className="space-y-2">
                {donnees.journal.map((l, k) => (
                  <li key={k}>
                    <Carte className="!p-3">
                      <p className="text-xl font-bold">{ACTION[l.action] || l.action} · {l.nom_bar}</p>
                      <p className="text-lg text-white/55">{heure(l.le)}{l.detail ? ` · ${l.detail}` : ''}</p>
                    </Carte>
                  </li>
                ))}
                {!donnees.journal.length && <p className="py-8 text-center text-xl text-white/55">Rien pour l’instant.</p>}
              </ul>
            )}
          </>
        )}
      </div>

      {selection && onglet === 'bars' && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" data-testid="barre-selection">
          <div className="verre flex w-full max-w-xl flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-3xl border border-white/15 bg-[#1c1c1f]/95 p-2 shadow-[0_10px_40px_-5px_rgba(0,0,0,0.8)]" style={{ backdropFilter: 'blur(14px)' }}>
            <div className="flex items-center gap-2">
            <button type="button" onClick={() => setSelection(null)} className="min-h-10 rounded-full border border-braise/50 px-3 text-base font-bold uppercase tracking-wider text-braise">Annuler</button>
            <button type="button" onClick={toutCocher} disabled={!cochables.length} className="min-h-10 rounded-full border border-braise/50 px-3 text-base font-bold uppercase tracking-wider text-braise disabled:opacity-40">Tout</button>
            <span className="min-w-5 text-center text-2xl font-bold text-braise" aria-live="polite" data-testid="nb-selection">{coches.length}</span>
            </div>
            <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={() => setASuspendre(suspendables)} disabled={!suspendables.length || occupe} aria-label={`Suspendre${suspendables.length ? ` ${suspendables.length}` : ''}`} title="Suspendre les bars actifs ou en essai cochés" className="flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2.5 text-lg font-bold text-braise disabled:opacity-35"><Pause />{suspendables.length ? suspendables.length : ''}</button>
            <button type="button" onClick={() => setASupprimer(choisis)} disabled={!choisis.length || occupe} aria-label={`Supprimer${choisis.length ? ` ${choisis.length}` : ''}`} title="Supprimer les bars suspendus cochés" className="flex min-h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2.5 text-lg font-bold text-alerte disabled:opacity-35"><Corbeille taille={20} />{choisis.length ? choisis.length : ''}</button>
            </div>
          </div>
        </div>
      )}
      {aSuspendre && <ConfirmationSuspensionGroupee bars={aSuspendre} occupe={occupe} onFermer={() => setASuspendre(null)} onValider={suspendreGroupe} />}
      {aSupprimer && <ConfirmationSuppression bars={aSupprimer} occupe={occupe} onFermer={() => setASupprimer(null)} onValider={supprimer} />}
      {barOuvert && !decision && <Detail bar={barOuvert} maintenant={maintenant} occupe={occupe} agir={agir} onFermer={() => setOuvert(null)} onStatut={(b, s) => setDecision({ bar: b, vers: s })} />}
      {decision && <Confirmation bar={decision.bar} vers={decision.vers} occupe={occupe} onFermer={() => setDecision(null)} onValider={valider} />}
    </div>
  )
}
