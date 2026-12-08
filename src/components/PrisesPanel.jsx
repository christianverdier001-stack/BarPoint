import { useStore } from '../store.jsx'
import { Bouton } from './ui.jsx'
import { Art } from './Art.jsx'
import Commandes from './Commandes.jsx'
import { fcfa } from '../utils'

// Ce que ce serveur est venu prendre au comptoir ce soir.
// Les boissons restent au comptoir : le serveur vient demander quand un client commande.
export default function PrisesPanel({ serveurId, allerA }) {
  const { calc, dispatch } = useStore()
  const s = calc.lignes.find((l) => l.id === serveurId)
  const prises = calc.produits.filter((p) => (s.qte[p.id] || 0) > 0)

  return (
    <div>
      {s.fin ? (
        <div className="mb-3 rounded-xl border border-white/10 bg-white/5 p-3 text-lg text-white/70">Son service est terminé. Rouvre-le (en bas) pour noter une nouvelle prise.</div>
      ) : (
        <Bouton
          brille
          onClick={() => {
            dispatch({ type: 'CHOISIR_SERVEUR', id: s.id })
            allerA('caisse')
          }}
        >
          + Nouvelle prise pour {s.nom}
        </Bouton>
      )}

      <h3 className="mb-2 mt-5 text-xl font-bold">Ce que {s.nom} a pris dans la journée</h3>
      {prises.length === 0 ? (
        <p className="text-lg text-white/55">{s.nom} n'est encore venu rien prendre.</p>
      ) : (
        <div className="carte divide-y divide-white/10 !rounded-2xl px-3">
          {prises.map((p) => (
            <div key={p.id} className="flex items-center gap-3 py-2.5">
              <div className="flex h-9 w-8 shrink-0 items-center justify-center">
                <div className={p.etiquette ? 'h-9 w-5' : 'h-7 w-8'}><Art produit={p} /></div>
              </div>
              <div className="min-w-0 flex-1 truncate text-xl font-semibold">{p.nom}</div>
              <div className="chiffres text-xl font-bold">× {s.qte[p.id]}</div>
              <div className="chiffres w-24 text-right text-lg text-white/65">{fcfa(s.qte[p.id] * p.prix)}</div>
            </div>
          ))}
          <div className="flex items-baseline justify-between py-2.5">
            <span className="text-xl text-white/70">Total de ses prises</span>
            <span className="chiffres text-xl font-bold text-braise">{fcfa(s.valeurPrises)}</span>
          </div>
        </div>
      )}

      <h3 className="mb-2 mt-5 text-xl font-bold">Ses dernières prises</h3>
      <Commandes serveurId={s.id} />
    </div>
  )
}
