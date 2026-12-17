import { useState } from 'react'
import { useStore, resteFacture } from '../store.jsx'
import { Retour, Bouton, Feuille, Puce, Fleche } from '../components/ui.jsx'
import { fcfa, nombre, heureMaintenant, casiersEtBouteilles, MODES_LIES } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

function Montant({ id, label, valeur, set, autoFocus }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 champ-cadre">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
    </div>
  )
}

// ---- Ajouter ou modifier un fournisseur ----
function FournisseurForm({ fournisseur, onFermer }) {
  const { dispatch } = useStore()
  const [nom, setNom] = useState(fournisseur?.nom ?? '')
  const [tel, setTel] = useState(fournisseur?.tel ?? '')
  return (
    <Feuille titre={fournisseur ? fournisseur.nom : 'Nouveau fournisseur'} onFermer={onFermer}>
      <label htmlFor="fo-nom" className="mb-1 block text-lg font-semibold text-white/75">Nom</label>
      <input id="fo-nom" autoFocus value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Dépôt de Calavi" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <label htmlFor="fo-tel" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Téléphone (facultatif)</label>
      <input id="fo-tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Ex : 01 97 00 00 11" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'FOURNISSEUR_SAUVER', fournisseur: { id: fournisseur?.id, nom, tel } }); if (nom.trim()) onFermer() }}>Enregistrer</Bouton>
      {fournisseur && <Bouton variante="fantome" className="mt-2 text-[#ff7b7b]" onClick={() => { dispatch({ type: 'FOURNISSEUR_SUPPRIMER', id: fournisseur.id }); onFermer() }}>Supprimer ce fournisseur</Bouton>}
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Payer une dette (en entier ou en partie) ----
function PayerSheet({ facture, nomFournisseur, onFermer }) {
  const { dispatch } = useStore()
  const reste = resteFacture(facture)
  const [v, setV] = useState(String(reste))
  const [source, setSource] = useState('tiroir')
  const montant = Math.min(num(v), reste)
  return (
    <Feuille titre={`Payer ${nomFournisseur}`} onFermer={onFermer}>
      <div className="rounded-xl bg-black/25 p-3">
        <div className="text-lg text-white/65">{facture.motif} · {facture.heure}</div>
        <div className="text-lg text-white/65">Il reste à payer</div>
        <div className="chiffres text-[24px] font-bold text-braise">{fcfa(reste)}</div>
      </div>
      <div className="mt-3"><Montant id="fo-paye" label="Combien tu paies ?" valeur={v} set={setV} autoFocus /></div>
      {montant < reste && montant > 0 && <div className="mt-1 text-base text-white/55">Il te restera {fcfa(reste - montant)} à payer.</div>}
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Avec quel argent ?</div>
      <div className="grid gap-2">
        {[['tiroir', "L'argent du tiroir", "La caisse du gérant baisse."], ['ailleurs', 'Autre (Mobile Money, banque, ta poche)', 'La caisse ne bouge pas.']].map(([id, l, s]) => (
          <button key={id} type="button" onClick={() => setSource(id)} aria-pressed={source === id} className={`rounded-xl border-2 p-3 text-left ${source === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>
            <span className="block text-xl font-bold">{l}</span>
            <span className="block text-base text-white/55">{s}</span>
          </button>
        ))}
      </div>
      <Bouton variante="argent" brille={montant > 0} className={`mt-4 ${montant > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (montant <= 0) return dispatch({ type: 'TOAST', texte: 'Écris combien tu paies.', ton: 'erreur' })
        dispatch({ type: 'FACTURE_PAYER', id: facture.id, montant, source, heure: heureMaintenant() })
        onFermer()
      }}>Payer {fcfa(montant)}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Noter une dette (livraison sans commande, par exemple) ----
function DetteSheet({ fournisseur, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState('')
  const [motif, setMotif] = useState('Livraison')
  const ok = num(v) > 0
  return (
    <Feuille titre="Noter une dette" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Une livraison que tu n'as pas payée tout de suite, sans commande dans l'app.</p>
      <Montant id="fo-dette" label="Combien tu dois ?" valeur={v} set={setV} autoFocus />
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Pourquoi ?</div>
      <div className="flex flex-wrap gap-2">
        {['Livraison', 'Casiers vides non rendus', 'Autre'].map((m) => (
          <button key={m} type="button" onClick={() => setMotif(m)} aria-pressed={motif === m} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${motif === m ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{m}</button>
        ))}
      </div>
      <Bouton brille={ok} className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!ok) return dispatch({ type: 'TOAST', texte: 'Écris le montant.', ton: 'erreur' })
        dispatch({ type: 'FACTURE_AJOUTER', fournisseurId: fournisseur.id, montant: num(v), motif, heure: heureMaintenant() })
        onFermer()
      }}>Noter la dette</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ================= La fiche d'un fournisseur =================
function Fiche({ id, allerA }) {
  const { etat, dispatch } = useStore()
  const [feuille, setFeuille] = useState(null) // { type: 'modif' | 'dette' | 'payer', facture? }
  const fo = etat.fournisseurs.find((f) => f.id === id)
  if (!fo) return null
  const factures = etat.factures.filter((f) => f.fournisseurId === id)
  const aPayer = factures.filter((f) => resteFacture(f) > 0)
  const payees = factures.filter((f) => resteFacture(f) <= 0)
  const dette = aPayer.reduce((t, f) => t + resteFacture(f), 0)
  const produits = etat.produits.filter((p) => p.fournisseurId === id && p.actif)
  const attendues = etat.commandesF.filter((c) => c.fournisseurId === id && c.statut === 'attendue')
  const nomP = (pid) => etat.produits.find((p) => p.id === pid)?.nom
  const sourceTexte = { tiroir: 'avec le tiroir', ailleurs: 'autrement', plustard: '' }

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('fournisseurs')} label="Fournisseurs" />
      <div className="carte-braise p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-bold leading-tight">{fo.nom}</h1>
            <div className="chiffres text-xl text-white/75">{fo.tel || 'Pas de téléphone noté'}</div>
          </div>
          <button onClick={() => setFeuille({ type: 'modif' })} className="btn-verre min-h-10 shrink-0 rounded-xl px-3 text-lg font-semibold active:scale-95">Modifier</button>
        </div>
        <div className="mt-3 rounded-xl bg-black/25 p-3">
          <div className="text-lg text-white/65">Tu lui dois</div>
          <div className={`chiffres text-[28px] font-bold leading-tight ${dette > 0 ? 'text-braise' : 'text-argent'}`}>{dette > 0 ? fcfa(dette) : '0 FCFA'}</div>
          {dette === 0 && <div className="text-lg text-argent">✓ Tout est payé</div>}
        </div>
      </div>

      {aPayer.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">À payer</h2>
          <div className="flex flex-col gap-2">
            {aPayer.map((f) => (
              <div key={f.id} className="carte !rounded-2xl p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xl font-bold">{f.motif}</span>
                  <span className="text-lg text-white/55">{f.heure}</span>
                </div>
                <div className="text-lg text-white/65">Total : {fcfa(f.montant)}{f.paiements.length > 0 ? ` · déjà payé ${fcfa(f.montant - resteFacture(f))}` : ''}</div>
                <div className="chiffres text-[22px] font-bold text-braise">Reste : {fcfa(resteFacture(f))}</div>
                <Bouton variante="argent" className="mt-2 min-h-11" onClick={() => setFeuille({ type: 'payer', facture: f })}>Payer</Bouton>
              </div>
            ))}
          </div>
        </>
      )}
      <Bouton variante="neutre" className="mt-3 text-braise" onClick={() => setFeuille({ type: 'dette' })}>+ Noter une dette</Bouton>

      {attendues.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Commandes pas encore livrées</h2>
          <div className="flex flex-col gap-2">
            {attendues.map((c) => (
              <div key={c.id} className="rounded-2xl border border-dashed border-white/25 bg-white/[0.03] p-3 opacity-85">
                <div className="text-base font-semibold uppercase tracking-[0.12em] text-white/45">Commande de {c.heure}</div>
                <div className="text-lg text-white/70">{Object.entries(c.lignes).map(([pid, n]) => `${n} de ${nomP(pid)}`).join(', ')}</div>
              </div>
            ))}
          </div>
          <button onClick={() => allerA('stock')} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Quand elles arrivent : Stock, puis « À commander » ›</button>
        </>
      )}

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qu'il te vend</h2>
      {produits.length === 0 ? (
        <p className="text-lg text-white/55">Aucun produit n'est lié à ce fournisseur. Dans la carte, ouvre un produit et choisis son fournisseur.</p>
      ) : (
        <div className="carte divide-y divide-white/10 !rounded-2xl px-3">
          {produits.map((p) => (
            <div key={p.id} className="flex items-baseline justify-between gap-2 py-2.5">
              <span className="min-w-0 flex-1 truncate text-xl font-semibold">{p.nom}</span>
              <span className="chiffres text-lg text-white/65">{p.achat ? `${fcfa(p.achat)} ${MODES_LIES[p.unite] ? `le ${MODES_LIES[p.unite].gros}` : (p.taille || 1) > 1 ? 'le casier' : "l'unité"}` : "Prix d'achat non noté"}</span>
            </div>
          ))}
        </div>
      )}

      {payees.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Déjà payé</h2>
          <div className="flex flex-col gap-2">
            {payees.map((f) => (
              <div key={f.id} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
                <span className="min-w-0 flex-1">{f.motif} · {f.heure}{f.paiements[0] ? ` · ${sourceTexte[f.paiements[0].source] || ''}` : ''}</span>
                <b className="chiffres text-argent">{fcfa(f.montant)}</b>
              </div>
            ))}
          </div>
        </>
      )}

      {feuille?.type === 'modif' && <FournisseurForm fournisseur={fo} onFermer={() => setFeuille(null)} />}
      {feuille?.type === 'dette' && <DetteSheet fournisseur={fo} onFermer={() => setFeuille(null)} />}
      {feuille?.type === 'payer' && <PayerSheet facture={feuille.facture} nomFournisseur={fo.nom} onFermer={() => setFeuille(null)} />}
    </div>
  )
}

// ================= La liste =================
function Liste({ allerA }) {
  const { etat, calc } = useStore()
  const [ajout, setAjout] = useState(false)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Fournisseurs</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Ceux chez qui tu achètes tes boissons, et ce que tu leur dois.</p>

      <div className={`mb-3 p-4 ${calc.dettesFournisseurs > 0 ? 'carte-braise' : 'carte-argent'}`}>
        <div className="text-lg text-white/70">Tu dois en tout</div>
        <div className={`chiffres text-[30px] font-bold leading-tight ${calc.dettesFournisseurs > 0 ? 'degrade-braise' : 'degrade-argent'}`}>{fcfa(calc.dettesFournisseurs)}</div>
        {calc.dettesFournisseurs === 0 && <div className="text-lg text-argent">✓ Tout est payé</div>}
      </div>

      <div className="flex flex-col gap-2.5 grille-pc">
        {etat.fournisseurs.map((f) => {
          const dette = etat.factures.filter((x) => x.fournisseurId === f.id).reduce((t, x) => t + resteFacture(x), 0)
          const prods = etat.produits.filter((p) => p.fournisseurId === f.id && p.actif)
          return (
            <button key={f.id} onClick={() => allerA('fournisseurs', f.id)} className="carte cliquable group p-3 text-left">
              <div className="flex items-center gap-3">
                <div className="btn-braise flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-bold">{f.nom[0]}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold">{f.nom}</div>
                  <div className="text-base text-white/60">{f.tel || 'Pas de téléphone'} · {prods.length} produit{prods.length > 1 ? 's' : ''}</div>
                </div>
                {dette > 0 ? <Puce ton="braise">Tu dois {fcfa(dette)}</Puce> : <Puce ton="argent">Payé</Puce>}
                <Fleche />
              </div>
            </button>
          )
        })}
        {etat.fournisseurs.length === 0 && <p className="carte p-4 text-xl text-white/55">Aucun fournisseur pour le moment.</p>}
      </div>

      <Bouton variante="neutre" className="mt-4 !border-braise/60 text-braise" onClick={() => setAjout(true)}>+ Ajouter un fournisseur</Bouton>
      {ajout && <FournisseurForm onFermer={() => setAjout(false)} />}
    </div>
  )
}

export default function Fournisseurs({ allerA, id }) {
  return id ? <Fiche id={id} allerA={allerA} /> : <Liste allerA={allerA} />
}
