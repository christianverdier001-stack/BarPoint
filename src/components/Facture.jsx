import { useEffect } from 'react'
import { useStore } from '../store.jsx'
import { Bouton, LogoHorizontal } from './ui.jsx'
import { fcfa, nombre } from '../utils.js'
import { factureDepuisIds, factureDe } from '../domaine/index.js'

// CSS d'impression : n'imprime QUE la facture, et la duplique DEUX FOIS côte à côte sur A4 paysage.
// Injecté dans le composant (retiré quand la facture se ferme) : aucun impact sur le reste de l'app.
const STYLE_IMPRESSION = `
@media print {
  @page { size: A4 landscape; margin: 5mm; }
  body * { visibility: hidden !important; }
  .facture-portail, .facture-portail * { visibility: visible !important; }
  .facture-portail {
    position: absolute !important;
    inset: 0 !important;
    background: white !important;
    backdrop-filter: none !important;
  }
  .facture-fond { background: white !important; backdrop-filter: none !important; }
  .facture-feuille { overflow: visible !important; padding: 0 !important; }
  .facture-actions { display: none !important; }
  .facture-ecran { display: none !important; }
  .facture-print {
    display: flex !important;
    gap: 4mm;
    width: 100%;
    box-sizing: border-box;
    padding: 0;
    align-items: flex-start;
  }
  .facture-print > .facture-contenu {
    flex: 1 1 0 !important;
    min-width: 0 !important;
    max-width: none !important;
    margin: 0 !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    padding: 4mm !important;
    border: 1px solid #999 !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
}
@media screen {
  .facture-print { display: none; }
}
`

// Le contenu d'UNE facture. Réutilisé deux fois à l'impression (exemplaire 1 et 2).
// avecTestIds : true uniquement pour la copie écran (évite les doublons d'id pour les tests UI).
function FactureContenu({ f, avecTestIds = false }) {
  const tid = (name) => (avecTestIds ? { 'data-testid': name } : {})
  return (
    <div className="facture-contenu mx-auto max-w-md rounded-2xl bg-white p-6 text-black shadow-2xl" {...tid('facture-contenu')}>
      {/* En-tête : logo du bar (ou BarPoint à défaut) + nom */}
      <div className="text-center">
        {f.logoBar
          ? <img src={f.logoBar} alt="" className="mx-auto max-h-20 max-w-[160px] object-contain" {...tid('facture-logo')} />
          : <div className="flex justify-center"><LogoHorizontal hauteur={36} /></div>}
        <div className="mt-2 text-xl font-bold">{f.nomBar || 'Mon bar'}</div>
      </div>

      {/* Numéro + date + heure */}
      <div className="mt-4 border-t border-black/15 pt-3">
        <div className="flex items-baseline justify-between text-base">
          <span className="font-bold" {...tid('facture-numero')}>Facture {f.numero}</span>
          <span className="font-semibold">{f.heure}</span>
        </div>
        <div className="text-sm text-black/60">{f.date}</div>
      </div>

      {/* Contexte : table, serveur, caissier, n° de prises */}
      <div className="mt-3 text-sm leading-relaxed">
        {f.tables.length > 0 && <div><span className="text-black/60">Table : </span><span className="font-semibold">{f.tables.join(', ')}</span></div>}
        {f.serveurs.length > 0 && <div><span className="text-black/60">Serveur{f.serveurs.length > 1 ? 's' : ''} : </span><span className="font-semibold">{f.serveurs.join(', ')}</span></div>}
        {f.caissier && <div><span className="text-black/60">Caissier : </span><span className="font-semibold">{f.caissier}</span></div>}
        {f.numerosPrises.length > 0 && <div><span className="text-black/60">Prise{f.numerosPrises.length > 1 ? 's' : ''} : </span><span className="font-semibold">n°{f.numerosPrises.join(', ')}</span></div>}
      </div>

      {/* Lignes */}
      <div className="mt-4 border-t border-black/15 pt-3" {...tid('facture-lignes')}>
        {f.lignes.map((l) => (
          <div key={l.produitId} className="flex items-baseline justify-between gap-2 py-1 text-base">
            <div className="min-w-0 flex-1">
              <span className="font-semibold">{l.quantite} × {l.nom}</span>
              {l.promo && <span className="ml-2 rounded bg-orange-100 px-1.5 text-xs font-bold text-orange-700">{l.promo}</span>}
              <span className="ml-2 text-sm text-black/55">({nombre(l.prixUnitaire)} F)</span>
            </div>
            <span className="shrink-0 font-bold">{nombre(l.total)}</span>
          </div>
        ))}
      </div>

      {/* Retours (information, hors total) */}
      {f.retours.length > 0 && (
        <div className="mt-3 rounded bg-black/5 p-2 text-sm" {...tid('facture-retours')}>
          <div className="font-semibold text-black/70">Boissons rendues (non facturées) :</div>
          {f.retours.map((r, i) => <div key={i}>{r.quantite} × {r.nom}</div>)}
        </div>
      )}

      {/* Total */}
      <div className="mt-4 flex items-baseline justify-between border-t-2 border-black/30 pt-3">
        <span className="text-lg font-bold uppercase tracking-wide">Total</span>
        <span className="text-2xl font-bold" {...tid('facture-total')}>{fcfa(f.total)}</span>
      </div>

      {/* Paiement */}
      <div className="mt-3 text-base">
        <span className="text-black/60">Paiement : </span>
        <span className="font-semibold">{f.paiement}</span>
        {f.refMomo && <div className="text-sm text-black/60">Réf. : {f.refMomo}</div>}
        {f.ardoise && <div className="text-sm font-semibold text-orange-700">Sur l'ardoise de {f.ardoise.nom}</div>}
      </div>

      <div className="mt-6 text-center text-sm text-black/45">Merci de votre visite</div>
    </div>
  )
}

// L'aperçu d'une facture + Impression. Reçoit soit `ids` (liste de prises), soit `priseId` (une prise).
// Ferme avec Échap, clic sur le fond, ou le bouton Fermer.
export default function Facture({ ids = null, priseId = null, onFermer }) {
  const { etat } = useStore()
  const f = ids ? factureDepuisIds(etat, ids) : priseId ? factureDe(etat, priseId) : null

  useEffect(() => {
    const f2 = (e) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', f2)
    return () => window.removeEventListener('keydown', f2)
  }, [onFermer])

  if (!f) return null

  return (
    <>
      <style>{STYLE_IMPRESSION}</style>
      <div className="facture-portail facture-fond absolute inset-0 z-[92] flex flex-col bg-black/85" style={{ backdropFilter: 'blur(5px)' }} onClick={onFermer} data-testid="facture">
        <div className="facture-feuille flex-1 overflow-y-auto p-4" onClick={(e) => e.stopPropagation()}>
          {/* Écran : une seule copie (centrée dans la fenêtre) */}
          <div className="facture-ecran">
            <FactureContenu f={f} avecTestIds />
          </div>
          {/* Impression : DEUX copies identiques côte à côte sur A4 paysage */}
          <div className="facture-print">
            <FactureContenu f={f} />
            <FactureContenu f={f} />
          </div>
        </div>

        {/* Actions */}
        <div className="facture-actions flex gap-2 p-4">
          <Bouton onClick={() => window.print()} className="flex-1">Imprimer</Bouton>
          <Bouton variante="fantome" onClick={onFermer} className="flex-1">Fermer</Bouton>
        </div>
      </div>
    </>
  )
}
