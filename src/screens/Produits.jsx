import { useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { CATEGORIES_DEPART } from '../data'
import { Retour, Bouton, Fleche } from '../components/ui.jsx'
import { Art } from '../components/Art.jsx'
import ProduitForm from '../components/ProduitForm.jsx'
import { fcfa, casiersEtBouteilles, MODES_LIES, pluriel } from '../utils'

// Le stock d'un produit à deux formats se dit dans CHAQUE format : le petit (verre, dose) en nombre de petits, le gros (litre, bouteille) en gros + petits qui restent.
const texteStock = (p, st, petitLie) => {
  if (!st) return 'Stock non suivi'
  if (petitLie) return `Stock : ${pluriel(Math.max(0, st.reste), petitLie)}`
  return `Stock : ${casiersEtBouteilles(Math.max(0, st.reste), st.taille, st.unite)}`
}

function Ligne({ p, st, onClick, voirGain = true, voirStock = true }) {
  const cu = p.achat > 0 ? p.achat / ((p.taille || 1) > 1 ? p.taille : 1) : 0
  const marge = cu > 0 ? p.prix - cu : null
  return (
    <button onClick={onClick} disabled={!onClick} className={`carte flex items-center gap-3 !rounded-2xl !p-3 text-left ${onClick ? 'active:scale-[0.98]' : 'cursor-default'} ${p.actif ? '' : 'opacity-55'}`}>
      <div className="flex h-11 w-10 shrink-0 items-center justify-center">
        <div className={p.art === 'bouteille' || (!p.art && p.etiquette) ? 'h-11 w-6' : 'h-8 w-10'}><Art produit={p} /></div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-xl font-bold">{p.nom}</div>
        <div className="text-base text-white/60">
          {!p.actif ? 'Retiré de la carte' : !voirStock ? p.categorie : texteStock(p, st, p.lieA ? null : MODES_LIES[p.unite]?.petit)}
        </div>
        {voirGain && p.actif && marge !== null && <div className={`text-base font-semibold ${marge <= 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{marge <= 0 ? '⚠ Vendu à perte' : `Tu gagnes ${fcfa(Math.round(marge))} (${Math.round((marge / p.prix) * 100)} %)`}</div>}
        {voirGain && p.actif && marge === null && p.stockId && <div className="text-base font-semibold text-[#ffb36b]">Prix d'achat non noté</div>}
      </div>
      <div className="chiffres text-xl font-bold text-braise">{fcfa(p.prix)}</div>
      {onClick && <Fleche />}
    </button>
  )
}

// La carte du bar : boissons, repas, prix, et réglages de stock de chaque produit
export default function Produits({ allerA, retour }) {
  const { etat, calc } = useStore()
  const { peut } = useDroits()
  const modifier = peut('carte') // sans ce droit, la carte se lit seulement (boissons, plats, prix)
  const [form, setForm] = useState(undefined) // undefined = fermé, null = nouveau, objet = modifier
  const categories = [...new Set([...CATEGORIES_DEPART, ...etat.produits.map((p) => p.categorie)])]
  const retires = etat.produits.filter((p) => !p.actif && !p.sansLitre)
  const stockDe = (id) => calc.stocks.find((s) => s.id === id)

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA(retour || 'menu')} label={retour === 'accueil' ? 'Accueil' : 'Menu'} />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">{modifier ? 'Carte, prix et stocks' : 'La carte et les prix'}</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">{modifier ? 'Ajoute tes boissons et tes plats, fixe leur prix et choisis ceux dont tu suis le stock. Touche un produit pour le modifier.' : 'Les boissons et les plats du bar, avec leur prix.'}</p>

      {modifier && <Bouton brille onClick={() => setForm(null)}>+ Ajouter un produit</Bouton>}

      {etat.produits.length === 0 && (
        <div className="carte mt-5 p-4 text-center" data-testid="carte-vide">
          <div className="text-xl font-bold">Ta carte est vide</div>
          <p className="mt-1 text-lg text-white/65">{modifier ? 'Ajoute tes boissons et tes plats un par un, avec leur prix. Tu pourras ensuite les vendre à la caisse.' : 'Le promoteur n’a pas encore ajouté de produit.'}</p>
        </div>
      )}

      {categories.map((c) => {
        const liste = etat.produits.filter((p) => p.actif && p.categorie === c)
        if (liste.length === 0) return null
        return (
          <div key={c} className="mt-5">
            <h2 className="mb-2 text-lg font-semibold uppercase tracking-wider text-white/50">{c} ({liste.length})</h2>
            <div className="flex flex-col gap-2 grille-pc">
              {liste.map((p) => <Ligne key={p.id} p={p} st={stockDe(p.lieA || p.id)} onClick={modifier ? () => setForm(p.lieA ? etat.produits.find((x) => x.id === p.lieA) : p) : undefined} voirGain={peut('benefice')} voirStock={peut('stock')} />)}
            </div>
          </div>
        )
      })}

      {modifier && retires.length > 0 && (
        <div className="mt-5">
          <h2 className="mb-2 text-lg font-semibold uppercase tracking-wider text-white/50">Retirés de la carte ({retires.length})</h2>
          <div className="flex flex-col gap-2 grille-pc">
            {retires.map((p) => <Ligne key={p.id} p={p} st={null} onClick={modifier ? () => setForm(p.lieA ? etat.produits.find((x) => x.id === p.lieA) : p) : undefined} voirGain={peut('benefice')} voirStock={peut('stock')} />)}
          </div>
        </div>
      )}

      {modifier && form !== undefined && <ProduitForm key={form?.id || 'nouveau'} produit={form} onFermer={() => setForm(undefined)} />}
    </div>
  )
}
