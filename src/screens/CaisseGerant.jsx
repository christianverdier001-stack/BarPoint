import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore } from '../store.jsx'
import { Retour, Bouton, Feuille } from '../components/ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0
// les heures après minuit (00:30) viennent après 23:50
const cleHeure = (h) => { const [hh, mm] = (h || '00:00').split(':').map(Number); return (hh < 6 ? hh + 24 : hh) * 60 + mm }

function Montant({ id, label, valeur, set, autoFocus }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
    </div>
  )
}

// ---- Argent de départ ----
function FondSheet({ onFermer }) {
  const { calc, dispatch } = useStore()
  const [v, setV] = useState(String(calc.caisse.fond))
  return (
    <Feuille titre="Argent de départ" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">C'est l'argent qu'il y avait dans le tiroir avant d'ouvrir (la monnaie pour rendre aux clients).</p>
      <Montant id="caisse-fond" label="Combien il y avait ?" valeur={v} set={setV} autoFocus />
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'CAISSE_FOND', montant: num(v) }); onFermer() }}>Enregistrer</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Sortir ou ajouter de l'argent ----
const MOTIFS = {
  sortie: ['Retrait du gérant', 'Achat', 'Autre'],
  apport: ['Monnaie', 'Argent du gérant', 'Autre'],
}
function MouvementSheet({ sens, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState('')
  const [motif, setMotif] = useState(MOTIFS[sens][0])
  const sortie = sens === 'sortie'
  const ok = num(v) > 0
  return (
    <Feuille titre={sortie ? "Sortir de l'argent" : "Ajouter de l'argent"} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">{sortie ? "Pour de l'argent qui quitte le tiroir sans être une dépense du bar (les dépenses se notent dans Dépenses)." : 'Pour de l’argent que tu mets dans le tiroir.'}</p>
      <Montant id="caisse-mvt" label="Combien ?" valeur={v} set={setV} autoFocus />
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Pourquoi ?</div>
      <div className="flex flex-wrap gap-2">
        {MOTIFS[sens].map((m) => (
          <button key={m} type="button" onClick={() => setMotif(m)} aria-pressed={motif === m} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${motif === m ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{m}</button>
        ))}
      </div>
      <Bouton brille={ok} className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!ok) return dispatch({ type: 'TOAST', texte: 'Écris le montant.', ton: 'erreur' })
        dispatch({ type: 'CAISSE_MOUVEMENT', sens, montant: num(v), motif, heure: heureMaintenant() })
        onFermer()
      }}>{sortie ? 'Noter la sortie' : "Noter l'argent ajouté"}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Compter le tiroir ----
function ComptageSheet({ onFermer }) {
  const { calc, dispatch } = useStore()
  const [v, setV] = useState('')
  const saisi = v !== ''
  const ecart = num(v) - calc.caisse.attendu
  return (
    <Feuille titre="Compter le tiroir" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Compte tous les billets et les pièces qui sont dans le tiroir, puis écris le total.</p>
      <Montant id="caisse-compte" label="Combien tu comptes ?" valeur={v} set={setV} autoFocus />
      {saisi && (
        <div className={`mt-3 rounded-xl p-3 text-lg font-semibold ${ecart === 0 ? 'bg-argent/12 text-argent' : ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`}>
          <div className="text-white/70">L'app attendait : {fcfa(calc.caisse.attendu)}</div>
          {ecart === 0 ? '✓ Le compte est bon' : ecart < 0 ? `Il manque ${fcfa(-ecart)}` : `Il y a ${fcfa(ecart)} de plus`}
        </div>
      )}
      <Bouton brille={saisi} className={`mt-4 ${saisi ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!saisi) return dispatch({ type: 'TOAST', texte: 'Écris ce que tu as compté.', ton: 'erreur' })
        dispatch({ type: 'CAISSE_COMPTER', compte: num(v), heure: heureMaintenant() })
        onFermer()
      }}>Enregistrer le comptage</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

export default function CaisseGerant({ allerA, retour }) {
  const { etat, calc, dispatch } = useStore()
  const [feuille, setFeuille] = useState(null) // 'fond' | 'sortie' | 'apport' | 'compte'
  const [retirer, setRetirer] = useState(null)
  const c = calc.caisse

  // Tout ce qui est entré ou sorti du tiroir, du plus récent au plus ancien
  const histoire = [
    ...etat.caisse.mouvements.map((m) => ({ cle: `m${m.id}`, heure: m.heure, texte: m.motif, montant: m.type === 'sortie' ? -m.montant : m.montant, id: m.id, annulee: m.annulee, lie: !!m.lien, m })),
    ...calc.lignes.flatMap((s) => s.remises.map((r, i) => ({ cle: `r${s.id}${i}`, heure: r.heure, texte: `${s.nom} a remis son argent`, montant: r.montant }))),
    ...calc.depenses.filter((d) => d.caisse !== false).map((d) => ({ cle: `d${d.id}`, heure: d.heure || '00:00', texte: `Dépense : ${d.label}`, montant: -d.montant })),
  ].sort((a, b) => cleHeure(b.heure) - cleHeure(a.heure))

  const Ligne = ({ signe, label, valeur, ton = '', action }) => (
    <div className="flex items-center gap-2 py-1.5">
      <span className="w-5 text-center text-xl font-bold text-white/45">{signe}</span>
      <span className="min-w-0 flex-1 text-xl text-white/80">{label}</span>
      {action}
      <span className={`chiffres text-xl font-bold ${ton}`}>{fcfa(valeur)}</span>
    </div>
  )

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA(retour || 'menu')} label={retour === 'point' ? 'Le Point' : retour === 'accueil' ? 'Accueil' : 'Menu'} />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Caisse du gérant</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">L'argent qui doit être dans le tiroir. L'app le calcule, tu le comptes.</p>

      <div className="carte-braise p-4 text-center">
        <div className="text-xl font-semibold text-white/75">Dans le tiroir</div>
        <div className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(c.attendu)}</div>
        <div className="text-lg text-white/55">calculé par l'app</div>
      </div>

      <Bouton brille className="mt-3" onClick={() => setFeuille('compte')}>Compter le tiroir</Bouton>

      {c.comptage && (
        <div className={`mt-3 rounded-2xl border p-3 ${c.comptage.ecart === 0 ? 'border-argent/40 bg-argent/10' : c.comptage.ecart < 0 ? 'border-alerte/50 bg-alerte/10' : 'border-braise/40 bg-braise/10'}`}>
          <div className="text-lg text-white/65">Dernier comptage à {c.comptage.heure}</div>
          <div className="text-xl font-bold">Tu as compté {fcfa(c.comptage.compte)}</div>
          <div className={`text-lg font-semibold ${c.comptage.ecart === 0 ? 'text-argent' : c.comptage.ecart < 0 ? 'text-[#ff7b7b]' : 'text-braise'}`}>
            {c.comptage.ecart === 0 ? '✓ Le compte était bon' : c.comptage.ecart < 0 ? `Il manquait ${fcfa(-c.comptage.ecart)} (l'app attendait ${fcfa(c.comptage.attendu)})` : `Il y avait ${fcfa(c.comptage.ecart)} de plus (l'app attendait ${fcfa(c.comptage.attendu)})`}
          </div>
        </div>
      )}

      <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Comment c'est calculé</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        <Ligne signe="" label="Argent de départ" valeur={c.fond} action={<button onClick={() => setFeuille('fond')} className="min-h-9 rounded-lg px-2 text-lg font-semibold text-braise">Changer</button>} />
        {c.direct > 0 && <Ligne signe="+" label="Espèces encaissées" valeur={c.direct} ton="text-argent" />}
        <Ligne signe="+" label="Remis par les serveurs" valeur={c.remis} ton="text-argent" />
        {c.apports > 0 && <Ligne signe="+" label="Argent ajouté" valeur={c.apports} ton="text-argent" />}
        <Ligne signe="−" label="Dépenses payées avec le tiroir" valeur={c.depenses} ton="text-[#ff7b7b]" />
        {c.sorties > 0 && <Ligne signe="−" label="Argent sorti" valeur={c.sorties} ton="text-[#ff7b7b]" />}
        {c.ecartsNotes !== 0 && <Ligne signe={c.ecartsNotes < 0 ? '−' : '+'} label="Écarts notés aux changements d’équipe" valeur={Math.abs(c.ecartsNotes)} ton={c.ecartsNotes < 0 ? 'text-[#ff7b7b]' : 'text-argent'} />}
        <div className="flex items-center gap-2 py-2">
          <span className="w-5 text-center text-xl font-bold text-white/45">=</span>
          <span className="min-w-0 flex-1 text-xl font-bold">Dans le tiroir</span>
          <span className="chiffres text-xl font-bold text-braise">{fcfa(c.attendu)}</span>
        </div>
      </div>
      <p className="mt-2 text-base text-white/50">Seul l'argent en espèces compte ici. Le Mobile Money arrive sur ton téléphone, pas dans le tiroir.</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Bouton variante="neutre" onClick={() => setFeuille('sortie')}>Sortir de l'argent</Bouton>
        <Bouton variante="neutre" onClick={() => setFeuille('apport')}>Ajouter de l'argent</Bouton>
      </div>
      <button onClick={() => allerA('depenses', null, 'caissegerant')} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Noter une dépense ›</button>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qui est entré et sorti</h2>
      <ul className="flex flex-col gap-2 grille-pc">
        {histoire.map((h) => (
          <li key={h.cle} className={`carte flex items-center gap-3 !rounded-xl !p-3 text-lg ${h.annulee ? 'opacity-55' : ''}`}>
            <span className="chiffres w-12 shrink-0 text-white/55">{h.heure}</span>
            <span className="min-w-0 flex-1"><span className={h.annulee ? 'line-through' : ''}>{h.texte}</span>{h.annulee && <span className="block text-base text-white/55">annulé à {h.annulee.heure} : {h.annulee.motif}</span>}</span>
            <span className={`chiffres font-bold ${h.annulee ? 'text-white/40 line-through' : h.montant < 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{h.montant < 0 ? '−' : '+'} {nombre(Math.abs(h.montant))}</span>
            {h.id && !h.annulee && <button aria-label="Annuler ce mouvement" onClick={() => setRetirer(h)} className="h-9 w-9 shrink-0 rounded-lg text-lg text-white/50">✕</button>}
          </li>
        ))}
        <li className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
          <span className="chiffres w-12 shrink-0 text-white/55">Matin</span>
          <span className="min-w-0 flex-1">Argent de départ</span>
          <span className="chiffres font-bold text-argent">+ {nombre(c.fond)}</span>
        </li>
      </ul>

      {feuille === 'fond' && <FondSheet onFermer={() => setFeuille(null)} />}
      {(feuille === 'sortie' || feuille === 'apport') && <MouvementSheet sens={feuille} onFermer={() => setFeuille(null)} />}
      {feuille === 'compte' && <ComptageSheet onFermer={() => setFeuille(null)} />}
      {retirer && (
        <Motif
          titre="Annuler ce mouvement ?"
          intro={<p className="text-lg text-white/70">« {retirer.texte} » reste écrit, barré, avec la raison.{retirer.lie ? ' Il est lié à une avance, une facture ou une ardoise : celle-ci est annulée avec lui.' : ''}</p>}
          choix={['Erreur de saisie', 'Doublon', 'Mauvais montant']}
          bouton="Oui, annuler"
          onConfirmer={(motif) => { dispatch({ type: 'CAISSE_ANNULER', id: retirer.id, motif, heure: heureMaintenant() }); setRetirer(null) }}
          onFermer={() => setRetirer(null)}
        />
      )}
    </div>
  )
}
