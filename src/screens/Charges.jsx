import { useState } from 'react'
import { useStore, chargesDuMois, moisDe, moisAvantCle, moisApresCle, libelleMois, SUGGESTIONS_CHARGES, SUGGESTIONS_VARIABLES, SUGGESTIONS_IMPREVUS } from '../store.jsx'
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
  const [variable, setVariable] = useState(!!charge?.variable)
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
    dispatch({ type: 'CHARGE_SAUVER', charge: { id: charge?.id, nom: n, montant: num(montant), jour: j, variable } })
    onFermer()
  }
  return (
    <Feuille titre={charge ? `Modifier ${charge.nom}` : 'Nouvelle charge du mois'} onFermer={onFermer}>
      {!charge && libres.length > 0 && (
        <>
          <div className="text-lg font-semibold text-white/75">Choisis, ou écris plus bas</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {libres.map((s) => (
              <button key={s} type="button" onClick={() => { setNom(s); setVariable(SUGGESTIONS_VARIABLES.includes(s)); setErreur('') }} aria-pressed={cleTable(nom) === cleTable(s)} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${cleTable(nom) === cleTable(s) ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>{s}</button>
            ))}
          </div>
        </>
      )}
      <label htmlFor="charge-nom" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Nom de la charge</label>
      <input id="charge-nom" value={nom} maxLength={40} onChange={(e) => { setNom(e.target.value); setErreur('') }} placeholder="Ex : Loyer, Gardiennage, Assurance" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <div className="mt-3 text-lg font-semibold text-white/75">Le montant est-il le même chaque mois ?</div>
      <div role="radiogroup" aria-label="Type de charge" className="mt-2 grid grid-cols-2 gap-2">
        {[[false, 'Fixe', 'Loyer, internet, Canal+'], [true, 'Variable', 'Électricité, eau']].map(([v, titre, ex]) => (
          <button key={titre} type="button" role="radio" aria-checked={variable === v} onClick={() => setVariable(v)} className={`min-h-14 rounded-xl border-2 px-3 py-2 text-left active:scale-95 ${variable === v ? 'border-braise bg-braise/15 text-white' : 'border-white/15 bg-white/5 text-white/70'}`}>
            <span className="block text-lg font-bold">{titre}</span><span className="block text-base text-white/55">{ex}</span>
          </button>
        ))}
      </div>
      <div className="mt-3"><ChampMontant id="charge-montant" label={variable ? 'Montant estimé (tu mets la vraie facture en la payant)' : 'Montant, chaque mois'} valeur={montant} set={(v) => { setMontant(v); setErreur('') }} /></div>
      <label htmlFor="charge-jour" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Jour du mois où il faut payer (facultatif)</label>
      <input id="charge-jour" inputMode="numeric" value={jour} maxLength={2} onChange={(e) => { setJour(e.target.value.replace(/\D/g, '')); setErreur('') }} placeholder="Ex : 5" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <p className="mt-1 text-base text-white/55">Avec un jour, l’accueil te prévient 3 jours avant.{variable ? ' Tant que la facture n’est pas saisie, BarPoint compte le montant du mois dernier.' : ' Une charge fixe se marque payée d’un seul geste.'}</p>
      {erreur && <p role="alert" className="mt-2 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      <Bouton brille className="mt-4" onClick={enregistrer}>{charge ? 'Enregistrer' : 'Ajouter cette charge'}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Une charge, pour un mois : payer (tout ou une partie), retirer un paiement, modifier, retirer la charge ----
function Detail({ ligne, mois, existantes, onFermer }) {
  const { dispatch } = useStore()
  const { charge, paiements } = ligne
  const [facture, setFacture] = useState(String(ligne.du)) // variable : la vraie facture du mois
  const [montant, setMontant] = useState(String(ligne.reste))
  const [touche, setTouche] = useState(false) // le montant « je paie maintenant » est suivi tant qu'on n'y touche pas
  const [vue, setVue] = useState('payer') // payer | modifier | retirer
  const du = ligne.variable ? num(facture) : ligne.du
  const resteApres = Math.max(0, du - ligne.dejaPaye)
  const valeur = num(montant)
  const changerFacture = (v) => { setFacture(v); if (!touche) setMontant(String(Math.max(0, num(v) - ligne.dejaPaye))) }
  const payer = () => {
    if (ligne.variable && !num(facture)) return dispatch({ type: 'TOAST', texte: 'Écris le montant de la facture.', ton: 'erreur' })
    if (!valeur) return dispatch({ type: 'TOAST', texte: 'Écris le montant que tu paies maintenant.', ton: 'erreur' })
    dispatch({ type: 'CHARGE_PAYER', chargeId: charge.id, mois, montant: valeur, ...(ligne.variable ? { du: num(facture) } : {}), heure: heureMaintenant() })
    onFermer()
  }
  const retirerPaiement = (p) => { dispatch({ type: 'CHARGE_ANNULER_PAIEMENT', id: p.id, motif: 'Paiement retiré (erreur ou pas encore payé)', heure: heureMaintenant() }); onFermer() }
  if (vue === 'modifier') return <ChargeForm charge={charge} existantes={existantes} onFermer={onFermer} />
  if (vue === 'retirer') {
    return (
      <Feuille titre={`Retirer ${charge.nom} ?`} onFermer={onFermer}>
        <p className="text-lg text-white/75">{charge.nom} ne sera plus demandée à partir de ce mois. Les mois passés et ce qui est déjà noté payé restent dans tes rapports.</p>
        <Bouton variante="alerte" className="mt-4" onClick={() => { dispatch({ type: 'CHARGE_SUPPRIMER', id: charge.id }); onFermer() }}>Oui, retirer cette charge</Bouton>
        <Bouton variante="fantome" className="mt-2" onClick={() => setVue('payer')}>Non, la garder</Bouton>
      </Feuille>
    )
  }
  const etat = ligne.paye ? 'payé en entier' : ligne.partiel ? `payé ${fcfa(ligne.dejaPaye)} sur ${fcfa(ligne.du)}, il reste ${fcfa(ligne.reste)}` : ligne.echeance ? `à payer avant le ${ligne.echeance.getDate()}` : 'à payer'
  return (
    <Feuille titre={charge.nom} onFermer={onFermer}>
      <p className="text-lg text-white/70">{cap(libelleMois(mois))} · {etat}</p>

      {paiements.length > 0 && (
        <div className="mt-3" data-testid="paiements-charge">
          <div className="text-lg font-semibold text-white/75">{paiements.length > 1 || !ligne.paye ? 'Déjà payé' : 'Payé'}</div>
          {paiements.length === 1 && ligne.paye ? (
            <p className="mt-1 text-lg text-white/85"><b className="chiffres">{fcfa(paiements[0].montant)}</b> le {jourCourt(paiements[0].le)}</p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {paiements.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 text-lg text-white/85">
                  <span><b className="chiffres">{fcfa(p.montant)}</b> le {jourCourt(p.le)}</span>
                  <button onClick={() => retirerPaiement(p)} aria-label={`Retirer le paiement de ${fcfa(p.montant)}`} className="min-h-10 rounded-xl px-3 text-base font-semibold text-white/60 underline">Retirer</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!ligne.paye ? (
        <>
          {ligne.variable && <div className="mt-3"><ChampMontant id="charge-facture" label="Montant de la facture" valeur={facture} set={changerFacture} /></div>}
          {ligne.variable && !paiements.length && <p className="mt-1 text-base text-white/55">{ligne.estime ? `Estimation d’après le dernier paiement : ${fcfa(ligne.prevu)}.` : `Montant noté : ${fcfa(charge.montant)}.`} Écris la vraie facture.</p>}
          {!ligne.variable && <p className="mt-3 text-lg text-white/70">À payer ce mois-ci : <b className="chiffres text-white/90">{fcfa(ligne.du)}</b></p>}
          <div className="mt-3"><ChampMontant id="charge-paye" label="Je paie maintenant" valeur={montant} set={(v) => { setTouche(true); setMontant(v) }} /></div>
          {valeur > 0 && valeur < resteApres && <p className="mt-1 text-base text-white/55">Paiement d’une partie : il restera <b className="chiffres text-white/80">{fcfa(resteApres - valeur)}</b> à payer.</p>}
          <Bouton brille className="mt-4" onClick={payer}>{valeur > 0 && valeur < resteApres ? 'Enregistrer ce paiement' : 'Marquer comme payé'}</Bouton>
        </>
      ) : (
        paiements.length === 1 && <Bouton variante="neutre" className="mt-4" onClick={() => retirerPaiement(paiements[0])}>Marquer comme non payé</Bouton>
      )}
      {paiements.length > 0 && <p className="mt-1 text-base text-white/55">Pour corriger une erreur. Le paiement retiré reste écrit dans l’historique.</p>}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Bouton variante="neutre" onClick={() => setVue('modifier')}>Modifier la charge</Bouton>
        <Bouton variante="fantome" onClick={() => setVue('retirer')}>Retirer</Bouton>
      </div>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

// ---- Ajouter un imprévu : une dépense d'un seul mois, qui ne revient pas (panne, réparation, amende...) ----
function ImprevuForm({ mois, onFermer }) {
  const { dispatch } = useStore()
  const [label, setLabel] = useState('')
  const [montant, setMontant] = useState('')
  const [erreur, setErreur] = useState('')
  const enregistrer = () => {
    if (!label.trim()) return setErreur('Écris ce qui s’est passé (réparation, panne...).')
    if (!num(montant)) return setErreur('Écris le montant payé.')
    dispatch({ type: 'IMPREVU_AJOUTER', label: label.trim(), montant: num(montant), mois, heure: heureMaintenant() })
    onFermer()
  }
  return (
    <Feuille titre={`Imprévu de ${libelleMois(mois)}`} onFermer={onFermer}>
      <div className="text-lg font-semibold text-white/75">Choisis, ou écris plus bas</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {SUGGESTIONS_IMPREVUS.map((s) => (
          <button key={s} type="button" onClick={() => { setLabel(s); setErreur('') }} aria-pressed={cleTable(label) === cleTable(s)} className={`min-h-10 rounded-full border px-3 text-lg font-semibold ${cleTable(label) === cleTable(s) ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/75'}`}>{s}</button>
        ))}
      </div>
      <label htmlFor="imprevu-label" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Ce qui s’est passé</label>
      <input id="imprevu-label" value={label} maxLength={60} onChange={(e) => { setLabel(e.target.value); setErreur('') }} placeholder="Ex : Frigo en panne, plombier" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <div className="mt-3"><ChampMontant id="imprevu-montant" label="Montant payé" valeur={montant} set={(v) => { setMontant(v); setErreur('') }} /></div>
      <p className="mt-1 text-base text-white/55">Cette dépense compte une seule fois, dans le résultat de {libelleMois(mois)}. Elle ne revient pas le mois suivant.</p>
      {erreur && <p role="alert" className="mt-2 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      <Bouton brille className="mt-4" onClick={enregistrer}>Ajouter cet imprévu</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Un imprévu : le retirer d'un seul geste (erreur de saisie) ----
function ImprevuDetail({ imprevu, onFermer }) {
  const { dispatch } = useStore()
  return (
    <Feuille titre={imprevu.label} onFermer={onFermer}>
      <p className="text-lg text-white/70">{cap(libelleMois(imprevu.mois))} · noté le {jourCourt(imprevu.le)}</p>
      <div className="chiffres my-2 text-[30px] font-bold text-braise">{fcfa(imprevu.montant)}</div>
      <Bouton variante="neutre" className="mt-2" onClick={() => { dispatch({ type: 'IMPREVU_ANNULER', id: imprevu.id, motif: 'Imprévu retiré (erreur de saisie ou finalement pas payé)', heure: heureMaintenant() }); onFermer() }}>Retirer cet imprévu</Bouton>
      <p className="mt-1 text-base text-white/55">Pour corriger une erreur. Il reste écrit dans l’historique.</p>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

export default function Charges({ allerA }) {
  const { etat, dispatch } = useStore()
  const courant = moisDe(Date.now())
  const [mois, setMois] = useState(courant)
  const [feuille, setFeuille] = useState(null) // 'ajouter' | { ligne }
  const d = chargesDuMois(etat, mois)
  const auj = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()
  const tout = d.lignes.length > 0 && d.nbAPayer === 0
  const statut = (l) => {
    if (l.paye) return <Puce ton="argent">Payé</Puce>
    if (l.partiel) return <Puce ton="braise">Partiel</Puce>
    if (mois < courant) return <Puce ton="alerte">Pas noté payé</Puce>
    if (l.echeance && l.echeance.getTime() < auj) return <Puce ton="alerte">En retard</Puce>
    return <Puce ton="braise">À payer</Puce>
  }
  const imprevuOuvert = feuille && feuille.imprevu ? d.imprevus.find((i) => i.id === feuille.imprevu) : null
  const ligneOuverte = feuille && feuille.id ? d.lignes.find((l) => l.charge.id === feuille.id) : null

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <Titre eyebrow="Chaque mois" sous="Loyer, électricité, eau, internet, et les imprévus : à part des dépenses du jour.">Charges du mois</Titre>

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
          {d.totalImprevus > 0 && <div className="mt-1 text-lg text-white/70">+ Imprévus : <b className="chiffres text-white/90">{fcfa(d.totalImprevus)}</b></div>}
          {d.lignes.some((l) => l.estime) && <div className="mt-1 text-base text-white/55">Les montants avec ≈ sont des estimations (le mois dernier) : écris la vraie facture en la payant.</div>}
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
            <li key={l.charge.id} className="carte cliquable group flex items-center gap-2 !p-3">
              <button onClick={() => setFeuille({ id: l.charge.id })} className="min-w-0 flex-1 text-left" aria-label={`${l.charge.nom}, ${fcfa(l.montant)}, ${l.paye ? 'payé' : l.partiel ? 'partiellement payé' : 'à payer'}`}>
                <div className="truncate text-xl font-bold">{l.charge.nom}</div>
                <div className="chiffres text-2xl font-bold text-white/90">{l.estime ? '≈ ' : ''}{fcfa(l.montant)}</div>
                <div className="text-base text-white/55">{l.paye ? `Payé le ${jourCourt(l.paiement.le)}` : l.partiel ? `Payé ${fcfa(l.dejaPaye)} · reste ${fcfa(l.reste)}` : `${l.echeance ? `À payer avant le ${l.echeance.getDate()}` : 'Pas de jour fixé'}${l.variable ? ' · facture variable' : ''}`}</div>
              </button>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <button onClick={() => setFeuille({ id: l.charge.id })} tabIndex={-1} aria-hidden="true" className="flex items-center gap-1">{statut(l)}{l.paye && <Fleche />}</button>
                {!l.paye && (
                  <button
                    onClick={() => (l.variable || l.partiel ? setFeuille({ id: l.charge.id }) : dispatch({ type: 'CHARGE_PAYER', chargeId: l.charge.id, mois, montant: l.reste, heure: heureMaintenant() }))}
                    aria-label={`Payer ${l.charge.nom}`}
                    className="btn-argent min-h-10 rounded-xl px-4 text-lg font-bold active:scale-95"
                  >Payer</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Bouton brille className="mt-4" onClick={() => setFeuille('ajouter')}>+ Ajouter une charge</Bouton>

      <section className="mt-7" aria-label="Imprévus du mois">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">Imprévus du mois</h2>
          {d.totalImprevus > 0 && <span className="chiffres text-xl font-bold text-braise" data-testid="total-imprevus">{fcfa(d.totalImprevus)}</span>}
        </div>
        <p className="mt-1 text-lg text-white/65">Une panne, une réparation, une amende : une dépense qui ne revient pas chaque mois.</p>
        {d.imprevus.length === 0 ? (
          <div className="carte mt-3 p-4 text-lg text-white/70">{mois === courant ? 'Aucun imprévu ce mois-ci.' : 'Aucun imprévu ce mois-là.'}</div>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {d.imprevus.map((i) => (
              <li key={i.id}>
                <button onClick={() => setFeuille({ imprevu: i.id })} aria-label={`Imprévu : ${i.label}, ${fcfa(i.montant)}`} className="carte cliquable flex w-full items-center gap-3 !p-3 text-left">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xl font-bold">{i.label}</div>
                    <div className="text-base text-white/55">Noté le {jourCourt(i.le)}</div>
                  </div>
                  <div className="chiffres text-2xl font-bold text-white/90">{fcfa(i.montant)}</div>
                  <Fleche />
                </button>
              </li>
            ))}
          </ul>
        )}
        <Bouton variante="neutre" className="mt-3" onClick={() => setFeuille('imprevu')}>+ Ajouter un imprévu</Bouton>
      </section>

      <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-lg text-white/65">
        <b className="text-white/85">Bon à savoir :</b> les charges et les imprévus ne sont retirés ni du bénéfice du jour, ni du tiroir. Ils sont retirés du bénéfice total des journées du mois, dans Rapports (page du mois), pour te donner ton vrai résultat. Si tu paies avec l’argent du tiroir, ajoute aussi une sortie dans Caisse du gérant.
      </div>

      {feuille === 'imprevu' && <ImprevuForm mois={mois} onFermer={() => setFeuille(null)} />}
      {imprevuOuvert && <ImprevuDetail key={imprevuOuvert.id} imprevu={imprevuOuvert} onFermer={() => setFeuille(null)} />}
      {feuille === 'ajouter' && <ChargeForm existantes={etat.charges || []} onFermer={() => setFeuille(null)} />}
      {ligneOuverte && <Detail key={ligneOuverte.charge.id + (ligneOuverte.paiement?.id || '')} ligne={ligneOuverte} mois={mois} existantes={etat.charges || []} onFermer={() => setFeuille(null)} />}
    </div>
  )
}
