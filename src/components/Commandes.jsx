import { useState } from 'react'
import Motif from './Motif.jsx'
import Facture from './Facture.jsx'
import { useStore, useDroits } from '../store.jsx'
import { PAIEMENTS } from '../data'
import { Feuille, Bouton } from './ui.jsx'
import { fcfa, nombre, heureMaintenant, cleTable } from '../utils'

function useCarte() {
  const { etat } = useStore()
  const nomProduit = (id) => etat.produits.find((p) => p.id === id)?.nom ?? id
  const prixDe = (c, pid) => c.px?.[pid] ?? etat.produits.find((p) => p.id === pid)?.prix ?? 0
  const texteLignes = (lignes) => Object.entries(lignes).map(([id, q]) => `${q} × ${nomProduit(id)}`).join(', ')
  return { nomProduit, prixDe, texteLignes }
}

export function RetirerLigne({ maxQte, nomProduit, onConfirmer, onFermer }) {
  const [txt, setTxt] = useState(String(maxQte))
  const n = Math.min(maxQte, Math.max(0, parseInt(txt, 10) || 0))
  const ok = n > 0 && n <= maxQte
  const dernier = n === maxQte
  return (
    <Feuille titre={`Retirer ${nomProduit}`} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Combien veux-tu retirer ? (Il y en a {maxQte} dans la commande.)</p>
      <label htmlFor="retirer-qte" className="mb-1 block text-lg font-semibold text-white/70">Quantité à retirer</label>
      <input
        id="retirer-qte"
        inputMode="numeric"
        autoComplete="off"
        autoFocus
        value={txt}
        onChange={(e) => setTxt(e.target.value.replace(/\D/g, '').slice(0, 3))}
        placeholder="0"
        className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-[22px] font-bold text-white placeholder:text-white/30"
      />
      {dernier
        ? <div className="mt-2 rounded-xl border border-alerte/50 bg-alerte/10 p-2 text-base text-[#ff7b7b]">{maxQte > 1 ? `Tu retires tout (${maxQte} × ${nomProduit}) : la commande sera annulée.` : `C'est le dernier produit : la commande sera annulée.`}</div>
        : ok && <div className="mt-2 text-base text-white/60">Il restera {maxQte - n} × {nomProduit} dans la commande.</div>
      }
      <Bouton
        variante="alerte"
        brille={ok}
        className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`}
        onClick={() => { if (ok) onConfirmer(n) }}
      >
        {ok ? `Retirer ${n} × ${nomProduit}` : 'Retirer'}
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

function ChampReference({ valeur, set }) {
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <label htmlFor="momo-ref" className="block text-lg font-semibold text-white/80">Numéro du SMS de confirmation</label>
      <input id="momo-ref" value={valeur} onChange={(e) => set(e.target.value.slice(0, 30))} placeholder="Ex : MP2412.2241.E90 (facultatif)" autoComplete="off" className="mt-1 h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <p className="mt-1 text-base text-white/55">Demande au serveur de te le montrer. Sans numéro, le paiement sera plus difficile à vérifier.</p>
    </div>
  )
}

function useArdoise(montant, table) {
  const { calc } = useStore()
  const trouve = table ? calc.clients.find((c) => c.nom.toLowerCase() === table.trim().toLowerCase()) : null
  const [clientId, setClientId] = useState(trouve?.id || null)
  const [nouveau, setNouveau] = useState('')
  const nom = nouveau.trim()
  const cl = nom ? null : calc.clients.find((c) => c.id === clientId)
  const limite = cl?.limite || 0
  const apres = (cl?.du || 0) + montant
  const depasse = limite > 0 && apres > limite
  return { clientId, setClientId, nouveau, setNouveau, nom, cl, limite, apres, depasse, ok: (!!cl || !!nom) && !depasse }
}

function PanneauArdoise({ ar, montant }) {
  const { calc } = useStore()
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="text-lg font-semibold text-white/80">Sur l'ardoise de qui ?</div>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {calc.clients.map((c) => (
          <button key={c.id} type="button" onClick={() => { ar.setClientId(c.id); ar.setNouveau('') }} aria-pressed={ar.clientId === c.id && !ar.nom} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${ar.clientId === c.id && !ar.nom ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>
            {c.nom}{c.du > 0 ? <span className="text-base font-normal text-white/50"> · doit {nombre(c.du)}</span> : ''}
          </button>
        ))}
      </div>
      <label htmlFor="ardoise-nouveau" className="mb-1 mt-3 block text-base text-white/60">Ou un nouveau client</label>
      <input id="ardoise-nouveau" value={ar.nouveau} onChange={(e) => { ar.setNouveau(e.target.value.slice(0, 30)); if (e.target.value) ar.setClientId(null) }} placeholder="Ex : Madame Awa" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      {ar.depasse && <div className="mt-2 rounded-xl border border-alerte/50 bg-alerte/10 p-2 text-base text-[#ff7b7b]">{ar.cl.nom} devrait {fcfa(ar.apres)}, et sa limite est {fcfa(ar.limite)}. Change sa limite dans Menu, Ardoise.</div>}
      {ar.cl && !ar.depasse && <div className="mt-2 text-base text-white/60">{ar.cl.nom} devra {fcfa(ar.apres)} en tout.</div>}
      {ar.nom && <div className="mt-2 text-base text-white/60">{ar.nom} aura une ardoise de {fcfa(montant)}.</div>}
    </div>
  )
}

const ModeArdoise = ({ mode, setMode }) => (
  <button onClick={() => setMode('ardoise')} aria-pressed={mode === 'ardoise'} className={`col-span-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 border-dashed px-2 text-xl font-bold transition active:scale-95 ${mode === 'ardoise' ? 'border-braise bg-braise/15 shadow-[0_0_22px_-8px_rgba(255,122,0,0.8)]' : 'border-white/20 bg-white/5'}`}>
    <span>📒</span>Sur l'ardoise (il paiera plus tard)
  </button>
)

function Encaisser({ commande, onFermer, onEncaisse, initialMode = 'especes' }) {
  const { etat, dispatch } = useStore()
  const { serveur } = useDroits()
  const { nomProduit, prixDe } = useCarte()
  const [mode, setMode] = useState(initialMode)
  const [ref, setRef] = useState('')
  const [ret, setRet] = useState({})
  const moyens = PAIEMENTS.filter((p) => etat.reglages.moyens[p.id])
  const retours = Object.fromEntries(Object.entries(commande.lignes).map(([pid, q]) => [pid, Math.min(q, parseInt(ret[pid], 10) || 0)]).filter(([, n]) => n > 0))
  const valeurRetour = Object.entries(retours).reduce((t, [pid, n]) => t + n * prixDe(commande, pid), 0)
  const aPayer = commande.total - valeurRetour
  const toutRetourne = aPayer <= 0
  const ar = useArdoise(Math.max(0, aPayer), commande.table)
  const surArdoise = mode === 'ardoise'
  return (
    <Feuille titre="Le client paie" onFermer={onFermer}>
      <div className="rounded-xl bg-black/25 p-3">
        <div className="text-lg text-white/65">{commande.serveur} · pris à {commande.heure}</div>
        <div className="mt-1 text-lg text-white/65">Le client doit payer</div>
        <div className="chiffres degrade-argent text-[27px] font-bold leading-tight">{fcfa(Math.max(0, aPayer))}</div>
        {valeurRetour > 0 && <div className="text-base text-white/55 line-through">{fcfa(commande.total)}</div>}
      </div>
      <h3 className="mb-1 mt-4 text-xl font-bold">A-t-il tout bu ?</h3>
      <p className="mb-2 text-lg text-white/60">S'il en rend, écris la quantité qu'il n'a pas bue. Elle retourne au stock et il ne la paie pas.</p>
      <div className="flex flex-col gap-2">
        {Object.entries(commande.lignes).map(([pid, q]) => {
          const n = retours[pid] || 0
          return (
            <div key={pid} className="flex items-center gap-3 rounded-xl bg-black/25 p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-bold">{nomProduit(pid)}</div>
                <div className="text-base text-white/60">Pris : {q} · <span className={n > 0 ? 'font-semibold text-argent' : ''}>il paie : {q - n}</span></div>
              </div>
              <div className="text-right">
                <div className="text-sm text-white/50">Pas bu</div>
                <input
                  id={`pasbu-${pid}`}
                  aria-label={`Quantité de ${nomProduit(pid)} que le client n'a pas bue`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={ret[pid] || ''}
                  onChange={(e) => setRet({ ...ret, [pid]: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                  placeholder="0"
                  className={`h-11 w-16 rounded-xl border-2 bg-white/5 px-2 text-center text-xl font-bold text-white placeholder:text-white/30 ${n > 0 ? 'border-braise' : 'border-white/15'}`}
                />
              </div>
            </div>
          )
        })}
      </div>
      {!toutRetourne && (
        <>
          <h3 className="mb-2 mt-4 text-xl font-bold">Il paie comment ?</h3>
          <div className="grid grid-cols-2 gap-2">
            {moyens.map((p) => (
              <button
                key={p.id}
                onClick={() => setMode(p.id)}
                aria-pressed={mode === p.id}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 px-2 text-xl font-bold transition active:scale-95 ${mode === p.id ? 'border-braise bg-braise/15 shadow-[0_0_22px_-8px_rgba(255,122,0,0.8)]' : 'border-white/10 bg-white/5'}`}
              >
                <span>{p.emoji}</span>{p.nom}
              </button>
            ))}
            <ModeArdoise mode={mode} setMode={setMode} />
          </div>
          {surArdoise ? (
            <PanneauArdoise ar={ar} montant={aPayer} />
          ) : PAIEMENTS.find((p) => p.id === mode).momo ? (
            <>
              <p className="mt-2 text-lg text-white/60">Mobile Money : l'argent doit arriver sur ton téléphone.</p>
              <ChampReference valeur={ref} set={setRef} />
            </>
          ) : (
            <p className="mt-2 text-lg text-white/60">{serveur ? `Espèces : ${commande.serveur} te remet cette somme.` : 'Espèces : tu prends l’argent, il va dans le tiroir.'}</p>
          )}
        </>
      )}
      <Bouton
        variante={toutRetourne ? 'alerte' : 'argent'}
        brille={!toutRetourne && (!surArdoise || ar.ok)}
        className={`mt-3 ${!toutRetourne && surArdoise && !ar.ok ? '!bg-none !bg-white/10 !text-white/45 !shadow-none' : ''}`}
        onClick={() => {
          if (!toutRetourne && surArdoise && !ar.ok) return dispatch({ type: 'TOAST', texte: ar.depasse ? 'La limite du client est dépassée.' : 'Choisis le client.', ton: 'erreur' })
          const ok = dispatch({ type: 'ENCAISSER_COMMANDE', id: commande.id, paiementId: mode, retours, reference: ref, clientId: ar.clientId, nouveauClient: ar.nom, heure: heureMaintenant(), tiroir: !serveur })
          if (ok && onEncaisse && !toutRetourne) onEncaisse([commande.id])
          onFermer()
        }}
      >
        {toutRetourne ? 'Tout est retourné : annuler la commande' : surArdoise ? `Mettre ${fcfa(aPayer)} sur l'ardoise` : `Encaisser ${fcfa(aPayer)}`}
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Pas encore</Bouton>
    </Feuille>
  )
}
function Retour({ commande, onFermer }) {
  const { dispatch } = useStore()
  const { nomProduit } = useCarte()
  const [vals, setVals] = useState({})
  const retours = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, parseInt(v, 10) || 0]).filter(([, v]) => v > 0))
  const ok = Object.keys(retours).length > 0
  return (
    <Feuille titre="Retour de boisson" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Le client renvoie quelque chose ? Écris la quantité retournée. Les boissons reviennent dans le stock et la somme baisse.</p>
      <div className="flex flex-col gap-2">
        {Object.entries(commande.lignes).map(([pid, q]) => (
          <div key={pid} className="flex items-center gap-3 rounded-xl bg-black/25 p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xl font-bold">{nomProduit(pid)}</div>
              <div className="text-base text-white/60">Pris : {q}</div>
            </div>
            <input
              id={`ret-${pid}`}
              aria-label={`Quantité retournée de ${nomProduit(pid)}`}
              inputMode="numeric"
              autoComplete="off"
              value={vals[pid] || ''}
              onChange={(e) => setVals({ ...vals, [pid]: e.target.value.replace(/\D/g, '').slice(0, 3) })}
              placeholder="0"
              className="h-11 w-20 rounded-xl border-2 border-white/15 bg-white/5 px-2 text-center text-xl font-bold text-white placeholder:text-white/30"
            />
          </div>
        ))}
      </div>
      <Bouton brille={ok} className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!ok) return dispatch({ type: 'TOAST', texte: 'Écris la quantité retournée.', ton: 'erreur' })
        dispatch({ type: 'RETOUR_COMMANDE', id: commande.id, retours, heure: heureMaintenant() })
        onFermer()
      }}>
        Valider le retour
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

export function TablesEnCours({ onChoisir, actuelle = '' }) {
  const { etat } = useStore()
  const vues = new Map()
  for (const c of etat.journal) if (c.statut === 'ouverte' && c.table && !vues.has(cleTable(c.table))) vues.set(cleTable(c.table), c.table)
  const liste = [...vues.values()].slice(0, 8)
  if (liste.length === 0) return null
  return (
    <div className="mt-2">
      <div className="mb-1 text-base text-white/55">Tables en cours :</div>
      <div className="flex flex-wrap gap-1.5">
        {liste.map((t) => (
          <button key={t} type="button" onClick={() => onChoisir(t)} aria-pressed={cleTable(actuelle) === cleTable(t)} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${cleTable(actuelle) === cleTable(t) ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>{t}</button>
        ))}
      </div>
    </div>
  )
}

function ModifTable({ commande, onFermer }) {
  const { dispatch } = useStore()
  const [txt, setTxt] = useState(commande.table || '')
  return (
    <Feuille titre="Table ou client" onFermer={onFermer}>
      <label htmlFor="table-edit" className="mb-1 block text-lg font-semibold text-white/70">Ex : Table 4, Monsieur Koffi, Match de foot</label>
      <input id="table-edit" autoFocus value={txt} onChange={(e) => setTxt(e.target.value.slice(0, 30))} placeholder="Table..." autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <TablesEnCours onChoisir={setTxt} actuelle={txt} />
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'ORDER_TABLE', id: commande.id, table: txt }); onFermer() }}>Enregistrer</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

export function EncaisserTable({ groupe, onFermer, onEncaisse, initialMode = 'especes' }) {
  const { etat, dispatch } = useStore()
  const { serveur } = useDroits()
  const { texteLignes } = useCarte()
  const [mode, setMode] = useState(initialMode)
  const [ref, setRef] = useState('')
  const moyens = PAIEMENTS.filter((p) => etat.reglages.moyens[p.id])
  const ouvertes = groupe.prises.filter((c) => c.statut === 'ouverte')
  const total = ouvertes.reduce((t, c) => t + c.total, 0)
  const ar = useArdoise(total, groupe.nom)
  const surArdoise = mode === 'ardoise'
  return (
    <Feuille titre={`${groupe.nom} paie`} onFermer={onFermer}>
      <div className="rounded-xl bg-black/25 p-3">
        <div className="mb-1 text-lg text-white/65">{ouvertes.length} prise{ouvertes.length > 1 ? 's' : ''} à encaisser</div>
        <ul className="flex flex-col gap-1">
          {ouvertes.map((c) => (
            <li key={c.id} className="flex items-baseline gap-2 text-lg">
              <span className="min-w-0 flex-1 truncate"><b>{c.serveur}</b> : {texteLignes(c.lignes)}</span>
              <span className="chiffres text-white/75">{nombre(c.total)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex items-baseline justify-between border-t border-white/10 pt-2">
          <span className="text-lg text-white/65">Total à payer</span>
          <span className="chiffres degrade-argent text-[24px] font-bold">{fcfa(total)}</span>
        </div>
      </div>
      <p className="mt-2 text-base text-white/55">Le client a tout bu ? Sinon, encaisse les prises une par une, pour retirer ce qu'il rend.</p>
      <h3 className="mb-2 mt-3 text-xl font-bold">Il paie comment ?</h3>
      <div className="grid grid-cols-2 gap-2">
        {moyens.map((p) => (
          <button key={p.id} onClick={() => setMode(p.id)} aria-pressed={mode === p.id} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 px-2 text-xl font-bold transition active:scale-95 ${mode === p.id ? 'border-braise bg-braise/15 shadow-[0_0_22px_-8px_rgba(255,122,0,0.8)]' : 'border-white/10 bg-white/5'}`}>
            <span>{p.emoji}</span>{p.nom}
          </button>
        ))}
        <ModeArdoise mode={mode} setMode={setMode} />
      </div>
      {surArdoise ? <PanneauArdoise ar={ar} montant={total} /> : PAIEMENTS.find((p) => p.id === mode).momo && <ChampReference valeur={ref} set={setRef} />}
      <Bouton variante="argent" brille={!surArdoise || ar.ok} className={`mt-3 ${surArdoise && !ar.ok ? '!bg-none !bg-white/10 !text-white/45 !shadow-none' : ''}`} onClick={() => {
        if (surArdoise && !ar.ok) return dispatch({ type: 'TOAST', texte: ar.depasse ? 'La limite du client est dépassée.' : 'Choisis le client.', ton: 'erreur' })
        const ok = dispatch({ type: 'ENCAISSER_TABLE', cle: groupe.cle, paiementId: mode, reference: ref, clientId: ar.clientId, nouveauClient: ar.nom, heure: heureMaintenant(), tiroir: !serveur })
        if (ok && onEncaisse) onEncaisse(ouvertes.map((c) => c.id))
        onFermer()
      }}>
        {surArdoise ? `Mettre ${fcfa(total)} sur l'ardoise` : `Encaisser ${fcfa(total)}`}
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Pas encore</Bouton>
    </Feuille>
  )
}

export function FeuillesCommande({ action, setAction, onEncaisse }) {
  const { dispatch } = useStore()
  const { texteLignes } = useCarte()
  if (!action) return null
  const fermer = () => setAction(null)
  if (action.type === 'encaisser') return <Encaisser commande={action.c} onFermer={fermer} onEncaisse={onEncaisse} initialMode={action.initialMode || 'especes'} />
  if (action.type === 'retour') return <Retour commande={action.c} onFermer={fermer} />
  if (action.type === 'table') return <ModifTable commande={action.c} onFermer={fermer} />
  if (action.type === 'facture') return <Facture priseId={action.c.id} onFermer={fermer} />
  if (action.type === 'retirer') {
    return (
      <RetirerLigne
        maxQte={action.maxQte}
        nomProduit={action.nomProduit}
        onConfirmer={(n) => {
          dispatch({ type: 'RETOUR_COMMANDE', id: action.c.id, retours: { [action.produitId]: n }, heure: heureMaintenant(), silencieux: true })
          fermer()
        }}
        onFermer={fermer}
      />
    )
  }
  if (action.type === 'annuler') {
    return (
      <Motif
        titre="Annuler cette vente ?"
        intro={
          <>
            <div className="rounded-xl bg-black/25 p-3">
              <div className="text-lg text-white/65">{action.c.heure} · {action.c.serveur}</div>
              <div className="text-xl font-semibold">{texteLignes(action.c.lignes)}</div>
              <div className="chiffres text-[19px] font-bold">{fcfa(action.c.total)}</div>
            </div>
            <p className="mt-3 text-lg text-white/70">Le total du jour baisse, {action.c.serveur} doit te remettre moins, et les boissons reviennent dans le stock. La vente reste écrite dans le journal, marquée « annulée ».</p>
          </>
        }
        bouton="Oui, annuler cette vente"
        onConfirmer={(motif) => { dispatch({ type: 'ANNULER_VENTE', id: action.c.id, motif, heure: heureMaintenant() }); fermer() }}
        onFermer={fermer}
      />
    )
  }
  return (
    <Feuille titre="Annuler cette commande ?" onFermer={fermer}>
      <div className="rounded-xl bg-black/25 p-3">
        <div className="text-lg text-white/65">{action.c.heure} · {action.c.serveur}</div>
        <div className="text-xl font-semibold">{texteLignes(action.c.lignes)}</div>
        <div className="chiffres text-[19px] font-bold">{fcfa(action.c.total)}</div>
      </div>
      <p className="mt-3 text-lg text-white/70">
        Toutes les boissons reviennent dans le stock. Le client ne doit rien.
      </p>
      <Bouton variante="alerte" className="mt-4" onClick={() => { dispatch({ type: 'ANNULER_COMMANDE', id: action.c.id, heure: heureMaintenant() }); fermer() }}>
        Oui, annuler
      </Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={fermer}>Non, garder</Bouton>
    </Feuille>
  )
}
// ================= Le ticket =================
const TAMPON = { payee: ['Encaissé', 'text-argent'], impayee: ['Impayée', 'text-[#ff7b7b]'], annulee: ['Annulée', 'text-white/45'] }

export function Ticket({ c, onAction, cloture, montrerServeur = false }) {
  const { nomProduit, prixDe } = useCarte()
  const { etat } = useStore()
  const nomClient = (id) => etat.clients.find((x) => x.id === id)?.nom ?? 'un client'
  const tampon = c.statut === 'payee' && c.ardoise ? ['Ardoise', 'text-braise'] : TAMPON[c.statut]
  const ouverte = c.statut === 'ouverte'
  return (
    <li className={`ticket-papier relative overflow-hidden rounded-2xl border p-3 ${ouverte ? 'border-braise/45 shadow-[0_0_26px_-12px_rgba(255,122,0,0.7)]' : 'border-white/10'} ${c.statut === 'annulee' ? 'opacity-60' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-base font-semibold uppercase tracking-[0.14em] text-white/50">
            Prise n°{c.num ?? c.id} · <span className="chiffres">{c.heure}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xl font-bold leading-tight">
            {ouverte ? (
              <button onClick={() => onAction('table', c)} aria-label="Changer la table ou le client" className={`min-h-9 rounded-lg px-1 text-left ${c.table ? 'text-braise' : 'text-white/45'}`}>
                {c.table || '+ Ajouter une table'} <span className="text-base text-white/35">✎</span>
              </button>
            ) : (
              c.table && <span className="text-braise">{c.table}</span>
            )}
            {montrerServeur && <span className="text-lg font-semibold text-white/70">· {c.serveur}</span>}
          </div>
        </div>
        {tampon ? (
          <span className={`tampon shrink-0 ${tampon[1]}`}>{tampon[0]}</span>
        ) : (
          <span className="shrink-0 rounded-md border border-braise/50 bg-braise/10 px-2 py-0.5 text-sm font-bold uppercase tracking-wider text-braise">En attente</span>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-0.5">
        {Object.entries(c.lignes).map(([pid, q]) => (
          <div key={pid} className="flex items-center gap-1 text-lg">
            <span className="min-w-0 flex-1">{q} × {nomProduit(pid)}</span>
            {c.promo?.[pid] && <span className="rounded bg-braise/20 px-1.5 text-sm font-bold uppercase tracking-wider text-braise">Promo</span>}
            <span className="pointille" />
            <span className="chiffres text-white/75">{nombre(q * prixDe(c, pid))}</span>
            {ouverte && (
              <button
                type="button"
                onClick={() => onAction('retirer', c, { produitId: pid, maxQte: q, nomProduit: nomProduit(pid) })}
                aria-label={`Retirer ${nomProduit(pid)} de la commande`}
                className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-base font-bold text-[#ff7b7b] active:scale-90"
              >×</button>
            )}
          </div>
        ))}
      </div>

      {/* bord perforé */}
      <div className="relative my-2.5 border-t-2 border-dashed border-white/15">
        <span className="absolute -left-[21px] -top-[10px] h-[18px] w-[18px] rounded-full border border-white/10 bg-[#141414]" />
        <span className="absolute -right-[21px] -top-[10px] h-[18px] w-[18px] rounded-full border border-white/10 bg-[#141414]" />
      </div>

      <div className="flex items-baseline justify-between">
        <span className="text-base font-semibold uppercase tracking-[0.14em] text-white/50">Total</span>
        <span className={`chiffres text-[19px] font-bold ${c.statut === 'annulee' ? 'line-through' : ''}`}>{fcfa(c.total)}</span>
      </div>

      {c.origine && (
        <div className="mt-1 text-base text-white/55">
          Commande d'origine : {fcfa(c.origine.total)} · rendu : {c.retours?.map((r) => Object.entries(r.lignes).map(([pid, q]) => `${q} ${nomProduit(pid)}`).join(', ')).join(' ; ')}
        </div>
      )}
      {c.statut === 'annulee' && c.annulation?.motif && (
        <div className="mt-1 text-base text-[#ff7b7b]/90">Annulée à {c.annulation.heure} : {c.annulation.motif}</div>
      )}

      {c.statut === 'payee' && (
        <div className="mt-1 flex items-center justify-between gap-1 text-lg text-white/60">
          <span className="min-w-0 flex-1 truncate">{c.ardoise ? `Sur l'ardoise de ${nomClient(c.ardoise)}` : c.paiement}{c.heurePaiement ? ` · ${c.ardoise ? 'noté' : 'payé'} à ${c.heurePaiement}` : ''}</span>
          <div className="flex shrink-0 items-center gap-1">
            {typeof c.lePaiement === 'number' && <button onClick={() => onAction('facture', c)} className="min-h-10 rounded-lg px-2 font-semibold text-braise">Facture</button>}
            {!cloture && <button onClick={() => onAction('annuler', c)} className="min-h-10 rounded-lg px-2 font-semibold text-[#ff7b7b]">Annuler</button>}
          </div>
        </div>
      )}

      {ouverte && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <Bouton variante="argent" className="min-h-11" onClick={() => onAction('encaisser', c)}>Encaisser</Bouton>
            <Bouton variante="neutre" className="min-h-11" onClick={() => onAction('encaisser', c, { initialMode: 'ardoise' })}>Ardoise</Bouton>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => onAction('retour', c)} className="btn-verre min-h-10 rounded-xl px-3 text-base font-semibold active:scale-95">Retour</button>
            <button onClick={() => onAction('annuler-commande', c)} className="min-h-10 rounded-lg px-3 text-base font-semibold text-[#ff7b7b]">Annuler</button>
          </div>
        </div>
      )}
    </li>
  )
}

// ================= Liste simple (fiche d'un serveur) =================
const ORDRE = { ouverte: 0, payee: 1, impayee: 2, annulee: 3 }
const rang = (c) => c.le ?? 0
const numero = (c) => (typeof c.num === 'number' ? c.num : typeof c.id === 'number' ? c.id : 0)
export const trierPrises = (liste) => [...liste].sort((a, b) => ORDRE[a.statut] - ORDRE[b.statut] || rang(b) - rang(a) || numero(b) - numero(a))

export default function Commandes({ serveurId = null, limite = 6 }) {
  const { etat } = useStore()
  const [action, setAction] = useState(null)
  const [tout, setTout] = useState(false)
  const [aFacturer, setAFacturer] = useState(null)
  const liste = trierPrises(etat.journal.filter((c) => !serveurId || c.serveurId === serveurId))
  const visibles = tout ? liste : liste.slice(0, limite)
  return (
    <div>
      {liste.length === 0 ? (
        <p className="carte p-4 text-xl text-white/55">Rien pour le moment.</p>
      ) : (
        <ul className="flex flex-col gap-2.5 grille-pc">
          {visibles.map((c) => <Ticket key={c.id} c={c} cloture={etat.cloture && !etat.correction} onAction={(type, cc, extra) => setAction({ type, c: cc, ...(extra || {}) })} />)}
        </ul>
      )}
      {liste.length > limite && (
        <button onClick={() => setTout(!tout)} className="btn-verre mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise active:scale-[0.98]">
          {tout ? 'Réduire la liste' : `Voir les ${liste.length - limite} autres prises`}
        </button>
      )}
      <FeuillesCommande action={action} setAction={setAction} onEncaisse={setAFacturer} />
      {aFacturer && <Facture ids={aFacturer} onFermer={() => setAFacturer(null)} />}
    </div>
  )
}
