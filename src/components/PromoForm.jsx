import { useState } from 'react'
import { useStore } from '../store.jsx'
import { JOURS } from '../data'
import { Feuille, Bouton } from './ui.jsx'
import { Art } from './Art.jsx'
import { fcfa, nombre } from '../utils'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0
const arrondi50 = (n) => Math.max(50, Math.round(n / 50) * 50)

export default function PromoForm({ promo, preset, onFermer }) {
  const { etat, dispatch } = useStore()
  const edition = !!promo
  const produits = etat.produits.filter((p) => p.actif)

  const presetProduit = preset ? etat.produits.find((p) => p.id === preset) : null
  const [nom, setNom] = useState(promo?.nom ?? (presetProduit ? `Écouler ${presetProduit.nom}` : ''))
  const [mode, setMode] = useState(promo?.mode ?? (presetProduit ? 'manuel' : 'horaire'))
  const [jours, setJours] = useState(promo?.jours ?? [0, 1, 2, 3, 4, 5, 6])
  const [debut, setDebut] = useState(promo?.debut || '17:00')
  const [fin, setFin] = useState(promo?.fin || '19:00')
  const [lignes, setLignes] = useState(presetProduit ? { [presetProduit.id]: String(arrondi50(presetProduit.prix * 0.8)) } : Object.fromEntries(Object.entries(promo?.lignes ?? {}).map(([k, v]) => [k, String(v)])))

  const choisis = produits.filter((p) => lignes[p.id] !== undefined)
  const basculerJour = (id) => setJours((j) => (j.includes(id) ? j.filter((x) => x !== id) : [...j, id]))
  const basculerProduit = (p) => {
    const l = { ...lignes }
    if (l[p.id] !== undefined) delete l[p.id]
    else l[p.id] = String(arrondi50(p.prix * 0.8))
    setLignes(l)
  }
  const remise = (pct) => setLignes(Object.fromEntries(choisis.map((p) => [p.id, String(arrondi50(p.prix * (1 - pct / 100)))])))

  const enregistrer = () => {
    const l = Object.fromEntries(choisis.map((p) => [p.id, num(lignes[p.id])]).filter(([, v]) => v > 0))
    dispatch({ type: 'PROMO_SAUVER', promo: { id: promo?.id, actif: promo?.actif ?? true, nom, mode, jours: mode === 'horaire' ? jours : [], debut: mode === 'horaire' ? debut : '', fin: mode === 'horaire' ? fin : '', lignes: l } })
    if (nom.trim() && Object.keys(l).length) onFermer()
  }

  return (
    <Feuille titre={edition ? promo.nom : 'Nouvelle promotion'} onFermer={onFermer}>
      <label htmlFor="pr-nom" className="mb-1 block text-lg font-semibold text-white/70">Nom</label>
      <input id="pr-nom" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Happy hour, Promo du week-end" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />

      <div className="mb-1 mt-3 text-lg font-semibold text-white/70">Quand ?</div>
      <div className="grid grid-cols-2 gap-2">
        {[['horaire', 'À certaines heures'], ['manuel', 'Je l’allume moi-même']].map(([id, l]) => (
          <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id} className={`min-h-11 rounded-xl border-2 px-2 text-lg font-semibold ${mode === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>{l}</button>
        ))}
      </div>

      {mode === 'horaire' ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-lg font-semibold text-white/70">Jours</span>
            <button type="button" onClick={() => setJours(jours.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])} className="min-h-9 rounded-lg px-1 text-base font-semibold text-braise">{jours.length === 7 ? 'Aucun' : 'Tous'}</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {JOURS.map((j) => (
              <button key={j.id} type="button" onClick={() => basculerJour(j.id)} aria-pressed={jours.includes(j.id)} className={`min-h-10 min-w-[48px] rounded-lg border px-2 text-lg font-semibold ${jours.includes(j.id) ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/60'}`}>{j.court}</button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="pr-debut" className="mb-1 block text-base text-white/60">De</label>
              <input id="pr-debut" type="time" value={debut} onChange={(e) => setDebut(e.target.value)} className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white" />
            </div>
            <div>
              <label htmlFor="pr-fin" className="mb-1 block text-base text-white/60">À</label>
              <input id="pr-fin" type="time" value={fin} onChange={(e) => setFin(e.target.value)} className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white" />
            </div>
          </div>
          <p className="mt-2 text-base text-white/55">Une promo de nuit (par exemple de 22:00 à 02:00) est possible.</p>
        </div>
      ) : (
        <p className="mt-2 text-lg text-white/60">Tu l’allumes et tu l’éteins avec l’interrupteur dans la liste des promotions.</p>
      )}

      <div className="mb-1 mt-4 flex items-center justify-between">
        <span className="text-lg font-semibold text-white/70">Produits en promo ({choisis.length})</span>
      </div>
      {choisis.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-base text-white/55">Remise sur tout :</span>
          {[10, 20, 30, 50].map((pct) => (
            <button key={pct} type="button" onClick={() => remise(pct)} className="btn-verre min-h-9 rounded-lg px-3 text-lg font-semibold text-braise active:scale-95">-{pct} %</button>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {produits.map((p) => {
          const pris = lignes[p.id] !== undefined
          const px = num(lignes[p.id])
          return (
            <div key={p.id} className={`flex items-center gap-3 rounded-xl border p-2.5 ${pris ? 'border-braise/50 bg-braise/10' : 'border-white/10 bg-white/[0.03]'}`}>
              <button type="button" onClick={() => basculerProduit(p)} aria-pressed={pris} aria-label={`${pris ? 'Retirer' : 'Mettre'} ${p.nom} en promo`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-base font-bold ${pris ? 'border-braise bg-braise text-fond' : 'border-white/30'}`}>{pris ? '✓' : ''}</span>
                <span className="flex h-9 w-8 shrink-0 items-center justify-center"><span className={p.art === 'bouteille' ? 'h-9 w-5' : 'h-7 w-8'}><Art produit={p} /></span></span>
                <span className="min-w-0">
                  <span className="block truncate text-lg font-bold">{p.nom}</span>
                  <span className="chiffres block text-base text-white/55">Normal : {fcfa(p.prix)}</span>
                </span>
              </button>
              {pris && (
                <div className="text-right">
                  <input id={`pr-px-${p.id}`} aria-label={`Prix promo de ${p.nom}`} inputMode="numeric" value={px ? nombre(px) : ''} onChange={(e) => setLignes({ ...lignes, [p.id]: e.target.value })} placeholder="0" className="h-11 w-24 rounded-xl border-2 border-braise/60 bg-white/5 px-2 text-right text-xl font-bold text-white placeholder:text-white/30" />
                  {px >= p.prix && px > 0 && <div className="text-sm text-[#ff7b7b]">Pas moins cher</div>}
                  {px > 0 && px < p.prix && p.achat > 0 && px < p.achat / ((p.taille || 1) > 1 ? p.taille : 1) && <div className="text-sm font-semibold text-[#ff7b7b]">Tu perds de l'argent</div>}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Bouton brille className="mt-4" onClick={enregistrer}>{edition ? 'Enregistrer' : 'Créer la promotion'}</Bouton>
      {edition && <Bouton variante="fantome" className="mt-2 text-[#ff7b7b]" onClick={() => { dispatch({ type: 'PROMO_SUPPRIMER', id: promo.id }); onFermer() }}>Supprimer cette promotion</Bouton>}
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}
