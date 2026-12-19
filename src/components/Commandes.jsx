import { useState } from 'react'
import Motif from './Motif.jsx'
import Facture from './Facture.jsx'
import { useStore, useDroits } from '../store.jsx'
import { PAIEMENTS } from '../data'
import { Feuille, Bouton } from './ui.jsx'
import { fcfa, nombre, heureMaintenant, cleTable } from '../utils'

// noms et prix lus dans la carte (les produits retirés restent lisibles dans l'historique)
function useCarte() {
  const { etat } = useStore()
  const nomProduit = (id) => etat.produits.find((p) => p.id === id)?.nom ?? id
  const prixDe = (c, pid) => c.px?.[pid] ?? etat.produits.find((p) => p.id === pid)?.prix ?? 0
  const texteLignes = (lignes) => Object.entries(lignes).map(([id, q]) => `${q} × ${nomProduit(id)}`).join(', ')
  return { nomProduit, prixDe, texteLignes }
}

// ================= Feuilles d'action =================

// Petite fenêtre de retrait d'une ligne avec confirmation (utilisée par A1 : panier en cours, et A2 : prise déjà validée).
// Rend le nombre à retirer via onConfirmer(n).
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

// Quand le client paie en Mobile Money : le numéro du SMS de confirmation, pour retrouver le paiement sur le téléphone
function ChampReference({ valeur, set }) {
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <label htmlFor="momo-ref" className="block text-lg font-semibold text-white/80">Numéro du SMS de confirmation</label>
      <input id="momo-ref" value={valeur} onChange={(e) => set(e.target.value.slice(0, 30))} placeholder="Ex : MP2412.2241.E90 (facultatif)" autoComplete="off" className="mt-1 h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <p className="mt-1 text-base text-white/55">Demande au serveur de te le montrer. Sans numéro, le paiement sera plus difficile à vérifier.</p>
    </div>
  )
}

// ---- Sur l'ardoise : le client paiera plus tard ----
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

// Le client paie : il n'a peut-être pas bu tout ce qu'il a pris
function Encaisser({ commande, onFermer, onEncaisse, initialMode = 'especes' }) {
  const { etat, dispatch } = useStore()
  const { serveur } = useDroits()
  const { nomProduit, prixDe } = useCarte()
  const [mode, setMode] = useState(initialMode)
  const [ref, setRef] = useState('')
  const [ret, setRet] = useState({})
  const moyens = PAIEMENTS.filter((p) => etat.reglages.moyens[p.id])
  const retours = Object.fromEntries(Object.entries(commande.lignes).map(([pid, q]) => [pid, Math.min(q, parseInt(ret[pid], 10) || 0)]).filter(([, n]) => n > 0))
  const valeurRetour = Object.entries(retours).reduce
