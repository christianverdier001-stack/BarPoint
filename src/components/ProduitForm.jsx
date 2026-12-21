import { useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { COULEURS_ETIQUETTE, CATEGORIES_DEPART, COULEUR_CATEGORIE } from '../data'
import { Feuille, Bouton } from './ui.jsx'
import { Art } from './Art.jsx'
import { nombre, heureMaintenant, MODES_LIES, casiersEtBouteilles, motsDe } from '../utils'

function Interrupteur({ actif, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={label} onClick={() => onChange(!actif)} className={`relative h-8 w-14 shrink-0 rounded-full transition ${actif ? 'bg-argent' : 'bg-white/15'}`}>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${actif ? 'left-7' : 'left-1'}`} />
    </button>
  )
}

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

// Ajouter ou modifier un produit de la carte, avec ses réglages de stock.
// `produit` = null : nouveau produit.
export default function ProduitForm({ produit, onFermer }) {
  const { etat, calc, dispatch } = useStore()
  const { peut } = useDroits()
  const edition = !!produit
  const categories = [...new Set([...CATEGORIES_DEPART, ...etat.produits.map((p) => p.categorie)])]

  const [nom, setNom] = useState(produit?.nomBase ?? produit?.nom ?? '')
  const [categorie, setCategorie] = useState(produit?.categorie ?? 'Bières')
  const [autreCat, setAutreCat] = useState('')
  const [prix, setPrix] = useState(produit ? String(produit.prix) : '')
  const [couleur, setCouleur] = useState(produit?.etiquette ?? COULEURS_ETIQUETTE[0])
  const [suivi, setSuivi] = useState(produit ? !!produit.stockId : true)
  const [suiviChoisi, setSuiviChoisi] = useState(false) // dès que le promoteur touche lui-même l'interrupteur, on ne décide plus à sa place
  // Deux formats, un seul stock : jus en bidon (verre + litre) ou alcool (dose + bouteille entière). null = produit ordinaire.
  const [mode, setMode] = useState(MODES_LIES[produit?.unite] ? produit.unite : null)
  const litre = !!mode
  const m = MODES_LIES[mode]
  const [taille, setTaille] = useState(produit?.taille ?? 12)
  const enfantLitre = produit ? etat.produits.find((x) => x.lieA === produit.id && !x.sansLitre) : null
  const [prixLitreTxt, setPrixLitreTxt] = useState(enfantLitre ? String(enfantLitre.prix) : '')
  const [recuTouche, setRecuTouche] = useState(false) // tant que le promoteur ne change pas lui-même ce chiffre, enregistrer la fiche ne touche pas au stock
  const [ajoutTxt, setAjoutTxt] = useState('')
  const [plusTxt, setPlusTxt] = useState('') // bouteilles seules arrivées en plus des casiers (2 casiers et 8 bouteilles)
  const [recuTxt, setRecuTxt] = useState(produit?.stockId ? String(Math.round((etat.stock[produit.id]?.recu ?? 0) / (produit.taille || 1))) : '')
  const [seuil, setSeuil] = useState(produit?.seuil ?? etat.reglages.seuil)
  const [fournisseurId, setFournisseurId] = useState(produit?.fournisseurId ?? '')
  const [fournisseurNom, setFournisseurNom] = useState('') // un fournisseur qui n'est pas encore dans la liste : écrit à la main
  const [achatTxt, setAchatTxt] = useState(produit?.achat ? String(produit.achat) : '')
  const [maxC, setMaxC] = useState(produit?.max ?? (produit?.seuil ?? etat.reglages.seuil) * 4)

  const catFinale = categorie === '__autre' ? autreCat.trim() : categorie
  const art = mode === 'litre' ? 'jus' : mode === 'bouteille' ? 'bouteille' : Object.hasOwn(COULEUR_CATEGORIE, catFinale) ? 'bouteille' : produit?.art && produit.categorie === catFinale ? produit.art : catFinale === 'Cuisine' ? 'plat' : 'jus'
  const apercu = { nom, categorie: catFinale, art, etiquette: couleur }
  const unite = m ? m.gros : taille > 1 ? 'casier' : 'unité'
  const petit = m ? m.petit : taille > 1 ? 'bouteille' : 'unité'
  const recuUnites = num(recuTxt) * (taille || 1)
  const ok = nom.trim() && num(prix) > 0 && catFinale && (mode !== 'bouteille' || num(prixLitreTxt) > 0)

  // Du stock est arrivé : on l'ajoute à ce qu'il y a déjà (sans ouvrir l'écran Stock)
  const stockDe = produit?.stockId ? calc.stocks.find((x) => x.id === produit.id) : null
  const mots = motsDe(produit)
  const ajouter = () => {
    const n = num(ajoutTxt)
    const plus = (produit.taille || 1) > 1 ? num(plusTxt) : 0
    if (n + plus <= 0) return dispatch({ type: 'TOAST', texte: 'Écris combien tu as reçu.', ton: 'erreur' })
    dispatch({ type: 'AJOUTER_CASIERS', id: produit.id, casiers: n, plus, heure: heureMaintenant() })
    // la case « stock reçu » plus bas reste juste : elle montre le nouveau total
    setRecuTxt(String(Math.round(((etat.stock[produit.id]?.recu ?? 0) + n * (produit.taille || 1) + plus) / (produit.taille || 1))))
    setRecuTouche(false)
    setAjoutTxt('')
    setPlusTxt('')
  }

  const enregistrer = () => {
    if (!ok) return dispatch({ type: 'TOAST', texte: !nom.trim() ? 'Écris le nom du produit.' : !catFinale ? 'Choisis une catégorie.' : mode === 'bouteille' && !(num(prixLitreTxt) > 0) ? 'Écris le prix de la bouteille.' : mode === 'bouteille' ? 'Écris le prix de la dose.' : 'Écris le prix.', ton: 'erreur' })
    dispatch({ type: 'PRODUIT_SAUVER', heure: heureMaintenant(), produit: { id: produit?.id, nom, categorie: catFinale, prix: num(prix), art, etiquette: art === 'bouteille' ? couleur : undefined, suivi: litre ? true : suivi, taille, unite: mode || undefined, prixLitre: litre ? num(prixLitreTxt) : undefined, recu: edition && !recuTouche ? undefined : recuUnites, seuil, max: Math.max(maxC, seuil + 1), achat: num(achatTxt), fournisseurId, fournisseurNom: fournisseurNom.trim() } })
    onFermer()
  }

  return (
    <Feuille titre={edition ? produit.nom : 'Nouveau produit'} onFermer={onFermer}>
      <div className="flex items-center gap-3 rounded-xl bg-black/25 p-3">
        <div className="flex h-14 w-12 shrink-0 items-center justify-center"><div className={art === 'bouteille' ? 'h-14 w-7' : 'h-10 w-12'}><Art produit={apercu} /></div></div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-bold">{nom || 'Nom du produit'}</div>
          <div className="chiffres text-lg font-semibold text-braise">{num(prix) ? `${nombre(num(prix))} FCFA` : 'Prix'}</div>
        </div>
      </div>

      {edition && stockDe && peut('stock') && (
        <div className="mt-3 rounded-2xl border border-braise/40 bg-braise/[0.06] p-3" data-testid="ajouter-stock">
          <div className="text-xl font-bold">Ajouter du stock</div>
          <div className="text-lg text-white/70">Il reste : <b className="chiffres text-braise">{casiersEtBouteilles(Math.max(0, stockDe.reste), stockDe.taille, stockDe.unite)}</b></div>
          <div className={`mt-2 grid items-end gap-2 ${stockDe.taille > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label htmlFor="p-ajout" className="mb-1 block text-lg font-semibold text-white/75">{`Combien de ${mots.gros}s ?`}</label>
              <input id="p-ajout" inputMode="numeric" autoComplete="off" value={ajoutTxt} onChange={(e) => setAjoutTxt(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-[22px] font-bold text-white placeholder:text-white/30" />
            </div>
            {stockDe.taille > 1 && (
              <div>
                <label htmlFor="p-ajout-plus" className="mb-1 block text-lg font-semibold text-white/75">{`${mots.petit === 'bouteille' ? 'Bouteilles' : mots.petit === 'dose' ? 'Doses' : 'Verres'} en plus`}</label>
                <input id="p-ajout-plus" inputMode="numeric" autoComplete="off" value={plusTxt} onChange={(e) => setPlusTxt(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="0" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-[22px] font-bold text-white placeholder:text-white/30" />
              </div>
            )}
          </div>
          {stockDe.taille > 1 && num(ajoutTxt) + num(plusTxt) > 0 && <div className="mt-1 text-base text-white/55">= {nombre(num(ajoutTxt) * stockDe.taille + num(plusTxt))} {mots.petit}s au total</div>}
          <button type="button" onClick={ajouter} className={`mt-2 min-h-12 w-full rounded-xl px-4 text-lg font-bold active:scale-95 ${num(ajoutTxt) + (stockDe.taille > 1 ? num(plusTxt) : 0) > 0 ? 'btn-braise' : 'bg-white/10 text-white/45'}`}>Ajouter au stock</button>
        </div>
      )}

      <label htmlFor="p-nom" className="mb-1 mt-3 block text-lg font-semibold text-white/70">Nom</label>
      <input id="p-nom" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Flag, Johnnie Walker, Eau Possotomé 1,5 L" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />

      <div className="mb-1 mt-3 text-lg font-semibold text-white/70">Catégorie</div>
      <div className="flex flex-wrap gap-2">
        {[...categories, '__autre'].map((c) => (
          <button key={c} type="button" onClick={() => { setCategorie(c); if (!produit && COULEUR_CATEGORIE[c]) setCouleur(COULEUR_CATEGORIE[c]); if (!produit && !mode && !suiviChoisi) setSuivi(c !== 'Cuisine') /* un plat ne se compte pas en casiers : stock non suivi d'office */ }} aria-pressed={categorie === c} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${categorie === c ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>
            {c === '__autre' ? '+ Autre' : c}
          </button>
        ))}
      </div>
      {categorie === '__autre' && <input id="p-cat" aria-label="Nom de la nouvelle catégorie" value={autreCat} onChange={(e) => setAutreCat(e.target.value)} placeholder="Ex : Alcools forts, Desserts" autoComplete="off" className="mt-2 h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />}

      <div className="flex flex-col">
      <div className="order-2">
      <label htmlFor="p-prix" className="mb-1 mt-3 block text-lg font-semibold text-white/70">{m ? (m.petit === 'verre' ? 'Prix du verre' : 'Prix de la dose') : 'Prix'}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 champ-cadre">
        <input id="p-prix" inputMode="numeric" value={num(prix) ? nombre(num(prix)) : ''} onChange={(e) => setPrix(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">FCFA</span>
      </div>
      </div>

      {litre && (
        <div className="order-1">
          <label htmlFor="p-prix-litre" className="mb-1 mt-3 block text-lg font-semibold text-white/70">Prix {mode === 'bouteille' ? 'de la bouteille entière' : 'du litre'} {mode === 'litre' && <span className="font-normal text-white/50">(facultatif)</span>}</label>
          <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 champ-cadre">
            <input id="p-prix-litre" inputMode="numeric" value={num(prixLitreTxt) ? nombre(num(prixLitreTxt)) : ''} onChange={(e) => setPrixLitreTxt(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
            <span className="text-lg font-bold text-white/60">FCFA</span>
          </div>
          <p className="mt-1 text-base text-white/55">{mode === 'bouteille' ? 'À la caisse, le produit apparaît deux fois : à la dose et à la bouteille entière. Les deux puisent dans le même stock.' : 'Si tu écris un prix, le jus apparaît à la caisse deux fois : au verre et au litre. Les deux puisent dans le même stock. Laisse vide pour ne le vendre qu\'au verre.'}</p>
        </div>
      )}
      </div>

      {art === 'bouteille' && (
        <>
          <div className="mb-1 mt-3 text-lg font-semibold text-white/70">Couleur de l'étiquette</div>
          <div className="flex gap-2">
            {COULEURS_ETIQUETTE.map((c) => (
              <button key={c} type="button" aria-label={`Couleur ${c}`} aria-pressed={couleur === c} onClick={() => setCouleur(c)} className={`h-10 w-10 rounded-full border-2 ${couleur === c ? 'border-white' : 'border-transparent'}`} style={{ background: c }} />
            ))}
          </div>
        </>
      )}



      <div className="mb-1 mt-3 text-lg font-semibold text-white/70">Qui te le vend ?</div>
      <div className="flex flex-wrap gap-2">
        {[{ id: '', nom: 'Personne en particulier' }, ...etat.fournisseurs].map((fo) => {
          const actif = !fournisseurNom.trim() && fournisseurId === fo.id
          return (
            <button key={fo.id || 'aucun'} type="button" onClick={() => { setFournisseurId(fo.id); setFournisseurNom('') }} aria-pressed={actif} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${actif ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{fo.nom}</button>
          )
        })}
      </div>
      <label htmlFor="p-fournisseur" className="mb-1 mt-2 block text-base text-white/60">{etat.fournisseurs.length > 0 ? 'Pas dans la liste ? Écris son nom ici' : 'Écris le nom de ton fournisseur (facultatif)'}</label>
      <input
        id="p-fournisseur"
        value={fournisseurNom}
        maxLength={40}
        onChange={(e) => setFournisseurNom(e.target.value)}
        placeholder="Ex : Dépôt du Calavi, Mama Rose"
        autoComplete="off"
        className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/35"
      />
      {fournisseurNom.trim() && <p className="mt-1 text-base text-white/55">Il sera ajouté à ta liste de fournisseurs (Menu, Fournisseurs).</p>}
      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <label htmlFor="p-achat" className="block text-xl font-bold">
          {m ? `Prix d\u2019${m.gros === 'litre' ? 'un litre' : 'une bouteille'} chez ton fournisseur` : suivi && taille > 1 ? 'Prix d\u2019un casier chez ton fournisseur' : suivi ? 'Prix d\u2019achat d\u2019une unité' : 'Ce que te coûte une portion (facultatif)'}
        </label>
        <div className="mt-2 flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 champ-cadre">
          <input id="p-achat" inputMode="numeric" value={num(achatTxt) ? nombre(num(achatTxt)) : ''} onChange={(e) => setAchatTxt(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
          <span className="text-lg font-bold text-white/60">FCFA</span>
        </div>
        {(() => {
          const achat = num(achatTxt)
          const vente = num(prix)
          if (!achat) return suivi ? <p className="mt-2 text-base text-[#ffb36b]">Sans prix d'achat, l'app ne peut pas calculer ton vrai bénéfice.</p> : <p className="mt-2 text-base text-white/55">Laisse vide si tu notes déjà tes achats (poisson, charbon...) dans les dépenses. Sinon ils seraient comptés deux fois.</p>
          const unitaire = suivi && taille > 1 ? achat / taille : achat
          const marge = vente - unitaire
          return (
            <div className={`mt-2 rounded-xl p-3 text-lg font-semibold ${marge <= 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-argent/12 text-argent'}`}>
              {suivi && taille > 1 && <div className="text-white/70">{m ? (m.petit === 'dose' ? 'Une dose' : 'Un verre') : 'Une bouteille'} te coûte {nombre(Math.round(unitaire))} FCFA</div>}
              {litre && num(prixLitreTxt) > 0 && <div className="text-white/70">{m.gros === 'litre' ? 'Un litre vendu' : 'Une bouteille vendue'} {nombre(num(prixLitreTxt))} FCFA te rapporte {nombre(num(prixLitreTxt) - achat)} FCFA</div>}
              {vente > 0 ? (marge <= 0 ? '⚠ Tu vends à perte' : `Tu gagnes ${nombre(Math.round(marge))} FCFA par vente (${Math.round((marge / vente) * 100)} %)`) : 'Écris le prix de vente pour voir ce que tu gagnes'}
            </div>
          )
        })()}
      </div>

      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
        <div className={`flex items-center justify-between gap-3 ${litre ? 'hidden' : ''}`}>
          <div>
            <div className="text-xl font-bold">Suivre le stock</div>
            <div className="text-base text-white/55">Le stock baisse à chaque prise et l'app alerte quand il est bas.</div>
          </div>
          <Interrupteur actif={suivi} onChange={(v) => { setSuiviChoisi(true); setSuivi(v) }} label="Suivre le stock de ce produit" />
        </div>

        {suivi && (
          <div className="mt-3">
            <div className="mb-1 text-lg font-semibold text-white/70">Comment tu le reçois ?</div>
            {litre ? (
              <>
                <div className="flex items-center justify-between gap-2 rounded-xl bg-braise/10 px-3 py-2 text-lg font-semibold text-braise">
                  <span>{mode === 'litre' ? 'Au litre (bidon de jus)' : 'À la bouteille (vendue entière ou à la dose)'}</span>
                  {!edition && <button type="button" onClick={() => { setMode(null); setTaille(12); setRecuTxt(''); setPrixLitreTxt('') }} className="min-h-9 text-base font-semibold text-white/70 underline">Changer</button>}
                </div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-lg font-semibold">{mode === 'litre' ? 'Verres dans 1 litre' : 'Doses dans 1 bouteille'}</div>
                    <div className="text-base text-white/55">{edition ? 'Ce nombre ne change plus une fois le produit créé.' : mode === 'litre' ? 'Compte selon la taille de ton verre.' : 'Ex : 70 cl de whisky avec des doses de 4 cl = 17.'}</div>
                  </div>
                  {mode === 'bouteille' ? (
                    <input id="p-doses" aria-label="Doses dans 1 bouteille" inputMode="numeric" disabled={edition} value={taille || ''} onChange={(e) => { setTaille(Math.min(m.max, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0)); setRecuTxt('') }} onBlur={() => setTaille((t) => Math.max(m.min, t || m.defaut))} className="h-12 w-20 rounded-xl border-2 border-white/15 bg-white/5 px-2 text-center text-xl font-bold text-white disabled:opacity-40" />
                  ) : (
                  <div className="flex items-center gap-2">
                    <button type="button" aria-label="Moins de verres" disabled={edition} onClick={() => { setTaille((t) => Math.max(2, t - 1)); setRecuTxt('') }} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90 disabled:opacity-30">−</button>
                    <span className="chiffres w-8 text-center text-xl font-bold" data-testid="verres-par-litre">{taille}</span>
                    <button type="button" aria-label="Plus de verres" disabled={edition} onClick={() => { setTaille((t) => Math.min(12, t + 1)); setRecuTxt('') }} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90 disabled:opacity-30">+</button>
                  </div>
                  )}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {[[12, 'Casier de 12'], [24, 'Casier de 24'], [6, 'Pack de 6'], [1, "À l'unité"]].map(([t, l]) => (
                  <button key={t} type="button" onClick={() => { const unites = num(recuTxt) * (taille || 1); setTaille(t); setRecuTxt(String(Math.round(unites / t))) }} aria-pressed={taille === t} className={`min-h-11 rounded-xl border-2 px-1 text-lg font-semibold ${taille === t ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>{l}</button>
                ))}
                {!edition && <button type="button" onClick={() => { setMode('litre'); setSuivi(true); setTaille(MODES_LIES.litre.defaut); setRecuTxt('') }} aria-pressed={false} className="min-h-11 rounded-xl border-2 border-white/10 bg-white/5 px-1 text-lg font-semibold">Bidon / litre (jus)</button>}
                {!edition && <button type="button" onClick={() => { setMode('bouteille'); setSuivi(true); setTaille(MODES_LIES.bouteille.defaut); setRecuTxt('') }} aria-pressed={false} className="min-h-11 rounded-xl border-2 border-white/10 bg-white/5 px-1 text-lg font-semibold">Bouteille + dose</button>}
              </div>
            )}

            <label htmlFor="p-recu" className="mb-1 mt-3 block text-lg font-semibold text-white/70">{edition ? `Stock actuel reçu (en ${unite}s)` : `Stock de départ (en ${unite}s)`}</label>
            <input id="p-recu" inputMode="numeric" value={recuTxt} onChange={(e) => { setRecuTouche(true); setRecuTxt(e.target.value.replace(/\D/g, '').slice(0, 4)) }} placeholder="0" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
            {taille > 1 && num(recuTxt) > 0 && <div className="mt-1 text-base text-white/55">= {nombre(recuUnites)} {petit}s</div>}

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-semibold">Alerte stock bas</div>
                <div className="text-base text-white/55">Prévenir sous {seuil} {unite}{seuil > 1 ? 's' : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Moins" onClick={() => setSeuil(Math.max(1, seuil - 1))} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">−</button>
                <span className="chiffres w-8 text-center text-xl font-bold">{seuil}</span>
                <button type="button" aria-label="Plus" onClick={() => { setSeuil(Math.min(99, seuil + 1)); setMaxC((m) => Math.max(m, seuil + 2)) }} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">+</button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-lg font-semibold">Alerte trop de stock</div>
                <div className="text-base text-white/55">Prévenir au-delà de {Math.max(maxC, seuil + 1)} {unite}{Math.max(maxC, seuil + 1) > 1 ? 's' : ''}</div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Moins de stock maximum" onClick={() => setMaxC(Math.max(seuil + 1, maxC - 1))} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">−</button>
                <span className="chiffres w-8 text-center text-xl font-bold">{Math.max(maxC, seuil + 1)}</span>
                <button type="button" aria-label="Plus de stock maximum" onClick={() => setMaxC(Math.min(999, Math.max(maxC, seuil + 1) + 1))} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90">+</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <Bouton brille={!!ok} className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={enregistrer}>
        {edition ? 'Enregistrer' : 'Ajouter à la carte'}
      </Bouton>
      {edition && (
        <Bouton variante={produit.actif ? 'fantome' : 'argent'} className={`mt-2 ${produit.actif ? 'text-[#ff7b7b]' : ''}`} onClick={() => { dispatch({ type: 'PRODUIT_ACTIF', id: produit.id, actif: !produit.actif }); onFermer() }}>
          {produit.actif ? 'Retirer de la carte' : 'Remettre sur la carte'}
        </Bouton>
      )}
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
