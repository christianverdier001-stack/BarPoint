import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore, chargesDuMois, moisDe, moisAvantCle, moisApresCle, libelleMois, SUGGESTIONS_CHARGES } from '../store.jsx'
import { Retour, Titre, Bouton, Feuille, Puce, Fleche } from '../components/ui.jsx'
import { cleTable, fcfa, nombre, heureMaintenant } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const jourCourt = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

function ChampMontant({ id, label, valeur, set }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input id={id} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
    </div>
  )
}

// ---- Ajouter ou modifier une charge (loyer, électricité...) ----
function ChargeForm({ charge, existantes, onFermer }) {
  const { dispatch } = useStore()
  const [nom, setNom] = useState(charge?.nom ?? '')
  const [montant, setMontant] = useState(charge ? String(charge.montant) : '')
  const [jour, setJour] = useState(charge?.jour ? String(charge.jour) : '')
  const [erreur, setErreur] = useState('')
  const pris = (n) => existantes.some((c) => c.id !== charge?.id && !c.fin && cleTable(c.nom) === cleTable(n))
  const libres = SUGGESTIONS_CHARGES.filter((s) => !pris(s))
  const enregistrer = () => {
    const n = nom.trim()
    const j = jour.trim() === '' ? 0 : num(jour)
    if (!n) return setErreur('Écris le nom de la charge.')
    if (pris(n)) return setErreur(`« ${n} » existe déjà dans tes charges.`)
    if (!num(montant)) return setErreur('Écris le montant du mois.')
    if (j < 0 || j > 31) return setErreur('Le jour doit être entre 1 et 31, ou laisse vide.')
    dispatch({ type: 'CHARGE_SAUVER', charge: { id: charge?.id, nom: n, montant: num(montant), jour: j } })
    onFermer()
  }
  return (
    <Feuille titre={charge ? `Modifier ${charge.nom}` : 'Nouvelle charge du mois'} onFermer={onFermer}>
      {!charge && libres.length > 0 && (
        <>
          <div className="text-lg font-semibold text-white/75">Choisis, ou écris plus bas</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {libres.map((s) => (
              <button key={s} type="button" onClick={() => { setNom(s); setErreur('') }} aria-pressed={cleTable(nom) === cleTable(s)} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${cleTable(nom) === cleTable(s) ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>{s}</button>
            ))}
          </div>
        </>
      )}
      <label htmlFor="charge-nom" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Nom de la charge</label>
      <input id="charge-nom" value={nom} maxLength={40} onChange={(e) => { setNom(e.target.value); setErreur('') }} placeholder="Ex : Loyer, Gardiennage, Assurance" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <div className="mt-3"><ChampMontant id="charge-montant" label="Montant habituel, par mois" valeur={montant} set={(v) => { setMontant(v); setErreur('') }} /></div>
      <label htmlFor="charge-jour" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Jour du mois où il faut payer (facultatif)</label>
      <input id="charge-jour" inputMode="numeric" value={jour} maxLength={2} onChange={(e) => { setJour(e.target.value.replace(/\D/g, '')); setErreur('') }} placeholder="Ex : 5" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <p className="mt-1 text-base text-white/55">Avec un jour, l’accueil te prévient 3 jours avant. L’électricité ou l’eau change chaque mois : tu corriges le montant quand tu paies.</p>
      {erreur && <p role="alert" className="mt-2 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      <Bouton brille className="mt-4" onClick={enregistrer}>{charge ? 'Enregistrer' : 'Ajouter cette charge'}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Une charge, pour un mois : marquer payée, corriger, annuler, modifier, retirer ----
function Detail({ ligne, mois, existantes, onFermer }) {
  const { dispatch } = useStore()
  const { charge, paiement } = ligne
  const [montant, setMontant] = useState(String(paiement ? paiement.montant : charge.montant))
  const [vue, setVue] = useState('payer') // payer | annuler | modifier | retirer
  const valeur = num(montant)
  const payer = () => {
    if (!valeur) return dispatch({ type: 'TOAST', texte: 'Écris le montant payé.', ton: 'erreur' })
    dispatch({ type: 'CHARGE_PAYER', chargeId: charge.id, mois, montant: valeur, heure: heureMaintenant() })
    onFermer()
  }
  if (vue === 'modifier') return <ChargeForm charge={charge} existantes={existantes} onFermer={onFermer} />
  if (vue === 'annuler') {
    return (
      <Motif
        titre="Annuler ce paiement ?"
        intro={<p className="text-lg text-white/70">Le paiement de {charge.nom} ({fcfa(paiement.montant)}, {libelleMois(mois)}) reste écrit, barré, avec la raison. La charge redevient « à payer ».</p>}
        choix={['Erreur de saisie', 'Mauvais mois', 'Pas encore payé']}
        bouton="Oui, annuler le paiement"
        onConfirmer={(motif) => { dispatch({ type: 'CHARGE_ANNULER_PAIEMENT', id: paiement.id, motif, heure: heureMaintenant() }); onFermer() }}
        onFermer={onFermer}
      />
    )
  }
  if (vue === 'retirer') {
    return (
      <Feuille titre={`Retirer ${charge.nom} ?`} onFermer={onFermer}>
        <p className="text-lg text-white/75">{charge.nom} ne sera plus demandée à partir de ce mois. Les mois passés et ce qui est déjà noté payé restent dans tes rapports.</p>
        <Bouton variante="alerte" className="mt-4" onClick={() => { dispatch({ type: 'CHARGE_SUPPRIMER', id: charge.id }); onFermer() }}>Oui, retirer cette charge</Bouton>
        <Bouton variante="fantome" className="mt-2" onClick={() => setVue('payer')}>Non, la garder</Bouton>
      </Feuille>
    )
  }
  return (
    <Feuille titre={charge.nom} onFermer={onFermer}>
      <p className="text-lg text-white/70">{cap(libelleMois(mois))}{paiement ? ` · payé le ${jourCourt(paiement.le)}` : ligne.echeance ? ` · à payer avant le ${ligne.echeance.getDate()}` : ''}</p>
      <div className="mt-3"><ChampMontant id="charge-paye" label={paiement ? 'Montant payé' : 'Montant payé ce mois-ci'} valeur={montant} set={setMontant} /></div>
      {!paiement && charge.montant !== valeur && valeur > 0 && <p className="mt-1 text-base text-white/55">Le montant habituel est {fcfa(charge.montant)}.</p>}
      <Bouton brille className="mt-4" onClick={payer} disabled={paiement && valeur === paiement.montant} style={paiement && valeur === paiement.montant ? { opacity: 0.45 } : undefined}>{paiement ? 'Corriger le montant' : 'Marquer comme payé'}</Bouton>
      {paiement && <Bouton variante="alerte" className="mt-2" onClick={() => setVue('annuler')}>Annuler ce paiement</Bouton>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Bouton variante="neutre" onClick={() => setVue('modifier')}>Modifier la charge</Bouton>
        <Bouton variante="fantome" onClick={() => setVue('retirer')}>Retirer</Bouton>
      </div>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

export default function Charges({ allerA }) {
  const { etat } = useStore()
  const courant = moisDe(Date.now())
  const [mois, setMois] = useState(courant)
  const [feuille, setFeuille] = useState(null) // 'ajouter' | { ligne }
  const d = chargesDuMois(etat, mois)
  const auj = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()
  const tout = d.lignes.length > 0 && d.nbAPayer === 0
  const statut = (l) => {
    if (l.paye) return <Puce ton="argent">Payé</Puce>
    if (mois < courant) return <Puce ton="alerte">Pas noté payé</Puce>
    if (l.echeance && l.echeance.getTime() < auj) return <Puce ton="alerte">En retard</Puce>
    return <Puce ton="braise">À payer</Puce>
  }
  const ligneOuverte = feuille && feuille !== 'ajouter' ? d.lignes.find((l) => l.charge.id === feuille.id) : null

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <Titre eyebrow="Chaque mois" sous="Loyer, électricité, eau, internet : à part des dépenses du soir.">Charges du mois</Titre>

      <div className="mb-3 flex items-center justify-between gap-2">
        <button aria-label="Mois précédent" onClick={() => setMois(moisAvantCle(mois))} className="btn-verre flex h-11 w-11 items-center justify-center rounded-full text-2xl font-bold active:scale-90">‹</button>
        <div className="text-xl font-bold" aria-live="polite">{cap(libelleMois(mois))}</div>
        <button aria-label="Mois suivant" disabled={mois >= courant} onClick={() => setMois(moisApresCle(mois))} className="btn-verre flex h-11 w-11 items-center justify-center rounded-full text-2xl font-bold active:scale-90 disabled:opacity-30">›</button>
      </div>

      {d.lignes.length > 0 && (
        <div className={`${tout ? 'carte-argent' : 'carte-braise'} entre p-4`} data-testid="resume-charges">
          <div className="text-base font-semibold uppercase tracking-[0.16em] text-white/60">{tout ? 'Tout est payé' : 'Reste à payer'}</div>
          <div className={`chiffres my-1 text-[34px] font-bold leading-none ${tout ? 'text-argent' : 'text-braise'}`}>{fcfa(d.reste)}</div>
          <div className="text-lg text-white/70">Payé : <b className="chiffres text-white/90">{fcfa(d.paye)}</b> sur <b className="chiffres text-white/90">{fcfa(d.total)}</b></div>
        </div>
      )}

      {d.lignes.length === 0 ? (
        <div className="carte mt-2 p-4">
          <div className="text-xl font-bold">{mois === courant ? 'Aucune charge pour l’instant' : 'Aucune charge ce mois-là'}</div>
          <p className="mt-1 text-lg text-white/70">Ajoute ton loyer, l’électricité, l’eau, internet... BarPoint te rappelle de les payer et les compte dans le résultat du mois.</p>
        </div>
      ) : (
        <ul className="cascade mt-3 flex flex-col gap-2">
          {d.lignes.map((l) => (
            <li key={l.charge.id}>
              <button onClick={() => setFeuille({ id: l.charge.id })} className="carte cliquable group flex w-full items-center gap-3 !p-3 text-left" aria-label={`${l.charge.nom}, ${fcfa(l.montant)}, ${l.paye ? 'payé' : 'à payer'}`}>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold">{l.charge.nom}</div>
                  <div className="chiffres text-2xl font-bold text-white/90">{fcfa(l.montant)}</div>
                  <div className="text-base text-white/55">{l.paye ? `Payé le ${jourCourt(l.paiement.le)}` : l.echeance ? `À payer avant le ${l.echeance.getDate()}` : 'Pas de jour fixé'}</div>
                </div>
                {statut(l)}
                <Fleche />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Bouton brille className="mt-4" onClick={() => setFeuille('ajouter')}>+ Ajouter une charge</Bouton>

      <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-lg text-white/65">
        <b className="text-white/85">Bon à savoir :</b> ces charges ne sont retirées ni du bénéfice du soir, ni du tiroir. Elles sont retirées du bénéfice total des soirées du mois, dans Rapports (page du mois), pour te donner ton vrai résultat. Si tu paies avec l’argent du tiroir, ajoute aussi une sortie dans Caisse du gérant.
      </div>

      {feuille === 'ajouter' && <ChargeForm existantes={etat.charges || []} onFermer={() => setFeuille(null)} />}
      {ligneOuverte && <Detail key={ligneOuverte.charge.id + (ligneOuverte.paiement?.id || '')} ligne={ligneOuverte} mois={mois} existantes={etat.charges || []} onFermer={() => setFeuille(null)} />}
    </div>
  )
}
