import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore } from '../store.jsx'
import { Retour, Bouton, Feuille, Puce, Fleche } from '../components/ui.jsx'
import { PAIEMENTS } from '../data'
import { fcfa, nombre, heureMaintenant } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

function Montant({ id, label, valeur, set, autoFocus, suffixe = 'FCFA' }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 champ-cadre">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">{suffixe}</span>
      </div>
    </div>
  )
}

// ---- Ajouter ou modifier un client ----
function ClientForm({ client, onFermer, onSupprime }) {
  const { dispatch } = useStore()
  const [nom, setNom] = useState(client?.nom ?? '')
  const [tel, setTel] = useState(client?.tel ?? '')
  const [limite, setLimite] = useState(client?.limite ? String(client.limite) : '')
  return (
    <Feuille titre={client ? client.nom : 'Nouveau client'} onFermer={onFermer}>
      <label htmlFor="cl-nom" className="mb-1 block text-lg font-semibold text-white/75">Nom</label>
      <input id="cl-nom" autoFocus value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Monsieur Koffi" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <label htmlFor="cl-tel" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Téléphone (facultatif)</label>
      <input id="cl-tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Ex : 01 97 00 00 11" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <div className="mt-3"><Montant id="cl-lim" label="Jusqu'à combien tu lui fais confiance ?" valeur={limite} set={setLimite} /></div>
      <p className="mt-1 text-base text-white/55">Laisse vide si tu ne veux pas de limite. Au-delà, l'app refuse de mettre sur son ardoise.</p>
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'CLIENT_SAUVER', client: { id: client?.id, nom, tel, limite: num(limite) } }); if (nom.trim()) onFermer() }}>Enregistrer</Bouton>
      {client && <Bouton variante="fantome" className="mt-2 text-[#ff7b7b]" onClick={() => { dispatch({ type: 'CLIENT_SUPPRIMER', id: client.id }); onSupprime ? onSupprime() : onFermer() }}>Retirer ce client</Bouton>}
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Le client rembourse ----
function PayerSheet({ client, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState(String(client.du))
  const [moyen, setMoyen] = useState('especes')
  const [ref, setRef] = useState('')
  const montant = Math.min(num(v), client.du)
  const p = PAIEMENTS.find((x) => x.id === moyen)
  return (
    <Feuille titre={`${client.nom} paie`} onFermer={onFermer}>
      <div className="rounded-xl bg-black/25 p-3">
        <div className="text-lg text-white/65">Il doit</div>
        <div className="chiffres text-[24px] font-bold text-braise">{fcfa(client.du)}</div>
      </div>
      <div className="mt-3"><Montant id="ar-paye" label="Combien il donne ?" valeur={v} set={setV} autoFocus /></div>
      {montant > 0 && montant < client.du && <div className="mt-1 text-base text-white/55">Il devra encore {fcfa(client.du - montant)}.</div>}
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Il paie comment ?</div>
      <div className="grid grid-cols-2 gap-2">
        {PAIEMENTS.map((x) => (
          <button key={x.id} type="button" onClick={() => setMoyen(x.id)} aria-pressed={moyen === x.id} className={`flex min-h-11 items-center justify-center gap-2 rounded-xl border-2 px-2 text-xl font-bold transition active:scale-95 ${moyen === x.id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}><span>{x.emoji}</span>{x.nom}</button>
        ))}
      </div>
      {p.momo ? (
        <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <label htmlFor="ar-ref" className="block text-lg font-semibold text-white/80">Numéro du SMS de confirmation</label>
          <input id="ar-ref" value={ref} onChange={(e) => setRef(e.target.value.slice(0, 30))} placeholder="Facultatif" autoComplete="off" className="mt-1 h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
          <p className="mt-1 text-base text-white/55">Le paiement ira dans Mobile Money, à vérifier sur ton téléphone.</p>
        </div>
      ) : (
        <p className="mt-2 text-base text-white/55">L'argent entre dans le tiroir : la caisse du gérant monte.</p>
      )}
      <Bouton variante="argent" brille={montant > 0} className={`mt-4 ${montant > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (montant <= 0) return dispatch({ type: 'TOAST', texte: 'Écris combien il donne.', ton: 'erreur' })
        dispatch({ type: 'ARDOISE_PAYER', clientId: client.id, montant, moyen, reference: ref, heure: heureMaintenant() })
        onFermer()
      }}>Recevoir {fcfa(montant)}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Une dette notée à la main ----
function DetteSheet({ client, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState('')
  const [note, setNote] = useState('')
  return (
    <Feuille titre="Ajouter une dette" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Pour des boissons prises avant, ou en dehors de l'app. Les prises faites avec l'app s'ajoutent toutes seules quand tu choisis « Sur l'ardoise » en encaissant.</p>
      <Montant id="ar-dette" label="Combien il doit en plus ?" valeur={v} set={setV} autoFocus />
      <label htmlFor="ar-note" className="mb-1 mt-3 block text-lg font-semibold text-white/75">Pourquoi ? (facultatif)</label>
      <input id="ar-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : Boissons du samedi" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
      <Bouton brille={num(v) > 0} className={`mt-4 ${num(v) > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => { dispatch({ type: 'ARDOISE_DETTE', clientId: client.id, montant: num(v), note, heure: heureMaintenant() }); if (num(v) > 0) onFermer() }}>Ajouter {fcfa(num(v))}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ================= La fiche =================
function Fiche({ id, allerA }) {
  const { etat, calc, dispatch } = useStore()
  const [feuille, setFeuille] = useState(null)
  const [retirer, setRetirer] = useState(null)
  const cl = calc.clients.find((c) => c.id === id)
  if (!cl) return null
  const lignes = etat.ardoise.filter((l) => l.clientId === id)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('ardoise')} label="Ardoise" />
      <div className="carte-braise p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-bold leading-tight">{cl.nom}</h1>
            <div className="chiffres text-xl text-white/75">{cl.tel || 'Pas de téléphone noté'}</div>
          </div>
          <button onClick={() => setFeuille({ type: 'modif' })} className="btn-verre min-h-10 shrink-0 rounded-xl px-3 text-lg font-semibold active:scale-95">Modifier</button>
        </div>
        <div className="mt-3 rounded-xl bg-black/25 p-3">
          <div className="text-lg text-white/65">{cl.du < 0 ? 'Tu lui dois (un avoir)' : 'Il te doit'}</div>
          <div className={`chiffres text-[28px] font-bold leading-tight ${cl.du > 0 ? 'text-braise' : cl.du < 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{fcfa(Math.abs(cl.du))}</div>
          {cl.du === 0 && <div className="text-lg text-argent">✓ Il ne doit rien</div>}
          {cl.du < 0 && (
            <div className="mt-1">
              <p className="text-base text-white/70">Une de ses ventes a été annulée alors qu'il avait déjà payé une partie. Cet argent est à lui.</p>
              <Bouton variante="neutre" className="mt-2 !border-braise/60 text-braise" onClick={() => setFeuille({ type: 'avoir' })}>Régler cet avoir</Bouton>
            </div>
          )}
          <div className="text-base text-white/55">{cl.limite > 0 ? `Limite : ${fcfa(cl.limite)}${cl.du >= cl.limite ? ' (atteinte)' : ` · il peut encore prendre ${fcfa(cl.limite - cl.du)}`}` : 'Pas de limite'}</div>
        </div>
      </div>

      <Bouton variante="argent" brille={cl.du > 0} className={`mt-3 ${cl.du > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => cl.du > 0 ? setFeuille({ type: 'payer' }) : dispatch({ type: 'TOAST', texte: 'Il ne doit rien.', ton: 'info' })}>Il paie</Bouton>
      <Bouton variante="neutre" className="mt-2 text-braise" onClick={() => setFeuille({ type: 'dette' })}>+ Ajouter une dette</Bouton>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qui s'est passé</h2>
      {lignes.length === 0 ? <p className="text-lg text-white/55">Rien pour le moment.</p> : (
        <div className="flex flex-col gap-2">
          {lignes.map((l) => {
            const mort = l.momoId && etat.momo.some((m) => m.id === l.momoId && (m.statut === 'introuvable' || m.statut === 'annule'))
            const plus = l.type === 'dette' || l.type === 'avoir'
            const titre = l.type === 'dette' ? (l.note || 'Boissons') : l.type === 'annulation' ? (l.note || 'Vente annulée') : l.type === 'avoir' ? l.note : `A payé${l.moyen ? ` · ${l.moyen}` : ''}`
            return (
              <div key={l.id} className={`carte flex items-center gap-3 !rounded-xl !p-3 text-lg ${l.annulee ? 'opacity-55' : ''}`}>
                <div className="min-w-0 flex-1">
                  <div className={`truncate font-semibold ${l.annulee ? 'line-through' : ''}`}>{titre}</div>
                  <div className="text-base text-white/55">{l.heure}{mort ? ' · paiement introuvable' : ''}{l.annulee ? ` · enlevée à ${l.annulee.heure} : ${l.annulee.motif}` : ''}</div>
                </div>
                <b className={`chiffres ${l.annulee ? 'text-white/40 line-through' : plus ? 'text-braise' : mort ? 'text-white/40 line-through' : 'text-argent'}`}>{plus ? '+' : '−'} {fcfa(l.montant)}</b>
                {!l.ticketIds && !l.annulee && <button aria-label="Enlever cette ligne" onClick={() => setRetirer(l)} className="h-9 w-9 rounded-lg text-xl text-white/45">✕</button>}
              </div>
            )
          })}
        </div>
      )}

      {feuille?.type === 'modif' && <ClientForm client={cl} onFermer={() => setFeuille(null)} onSupprime={() => allerA('ardoise')} />}
      {feuille?.type === 'payer' && <PayerSheet client={cl} onFermer={() => setFeuille(null)} />}
      {feuille?.type === 'dette' && <DetteSheet client={cl} onFermer={() => setFeuille(null)} />}
      {feuille?.type === 'avoir' && (
        <Feuille titre={`Avoir de ${cl.nom}`} onFermer={() => setFeuille(null)}>
          <p className="text-lg text-white/75">Tu lui dois <b>{fcfa(-cl.du)}</b>. Comment le règles-tu ?</p>
          <Bouton variante="argent" className="mt-3" onClick={() => { dispatch({ type: 'ARDOISE_AVOIR_SOLDER', clientId: cl.id, mode: 'rembourse', heure: heureMaintenant() }); setFeuille(null) }}>Je lui rends l'argent (sort du tiroir)</Bouton>
          <Bouton variante="neutre" className="mt-2" onClick={() => { dispatch({ type: 'ARDOISE_AVOIR_SOLDER', clientId: cl.id, mode: 'consomme', heure: heureMaintenant() }); setFeuille(null) }}>Il le consomme en boissons</Bouton>
          <Bouton variante="fantome" className="mt-2" onClick={() => setFeuille(null)}>Plus tard</Bouton>
        </Feuille>
      )}
      {retirer && (
        <Motif
          titre="Enlever cette ligne ?"
          intro={<p className="text-lg text-white/70">« {retirer.type === 'dette' ? (retirer.note || 'Boissons') : retirer.type === 'paiement' ? 'Paiement' : retirer.note} » de {fcfa(retirer.montant)} reste écrite dans l'historique, barrée, avec la raison.{retirer.caisseId ? ' L’argent entré dans le tiroir est annulé avec elle.' : ''}</p>}
          bouton="Oui, enlever"
          onConfirmer={(motif) => { dispatch({ type: 'ARDOISE_ANNULER', id: retirer.id, motif, heure: heureMaintenant() }); setRetirer(null) }}
          onFermer={() => setRetirer(null)}
        />
      )}
    </div>
  )
}

// ================= La liste =================
function Liste({ allerA }) {
  const { calc } = useStore()
  const [ajout, setAjout] = useState(false)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Ardoise</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Les clients de confiance qui paient plus tard.</p>

      <div className={`mb-3 p-4 ${calc.ardoiseTotal > 0 ? 'carte-braise' : 'carte-argent'}`}>
        <div className="text-lg text-white/70">Les clients te doivent en tout</div>
        <div className={`chiffres text-[30px] font-bold leading-tight ${calc.ardoiseTotal > 0 ? 'degrade-braise' : 'degrade-argent'}`}>{fcfa(calc.ardoiseTotal)}</div>
        {calc.ardoiseTotal === 0 && <div className="text-lg text-argent">✓ Personne ne te doit</div>}
        {calc.avoirTotal > 0 && <div className="mt-1 text-lg font-semibold text-[#ff7b7b]">Tu dois {fcfa(calc.avoirTotal)} en avoirs à des clients.</div>}
      </div>

      <div className="flex flex-col gap-2.5 grille-pc">
        {[...calc.clients].sort((a, b) => b.du - a.du).map((c) => (
          <button key={c.id} onClick={() => allerA('ardoise', c.id)} className="carte cliquable group p-3 text-left">
            <div className="flex items-center gap-3">
              <div className="btn-braise flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-bold">{c.nom[0]}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xl font-bold">{c.nom}</div>
                <div className="text-base text-white/60">{c.limite > 0 ? `Limite ${fcfa(c.limite)}` : 'Pas de limite'}</div>
              </div>
              {c.du > 0 ? <Puce ton={c.limite > 0 && c.du >= c.limite ? 'alerte' : 'braise'}>Doit {fcfa(c.du)}</Puce> : c.du < 0 ? <Puce ton="alerte">Avoir {fcfa(-c.du)}</Puce> : <Puce ton="argent">À jour</Puce>}
              <Fleche />
            </div>
          </button>
        ))}
        {calc.clients.length === 0 && <p className="carte p-4 text-xl text-white/55">Aucun client pour le moment.</p>}
      </div>

      <Bouton variante="neutre" className="mt-4 !border-braise/60 text-braise" onClick={() => setAjout(true)}>+ Ajouter un client</Bouton>
      <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg text-white/65">Pour mettre une prise sur l'ardoise : dans « À encaisser », touche Encaisser, puis « Sur l'ardoise ».</p>
      {ajout && <ClientForm onFermer={() => setAjout(false)} />}
    </div>
  )
}

export default function Ardoise({ allerA, id }) {
  return id ? <Fiche id={id} allerA={allerA} /> : <Liste allerA={allerA} />
}
