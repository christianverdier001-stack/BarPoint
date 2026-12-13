import { useStore } from '../store.jsx'
import { bilanDuCaissier, detailCaisse } from '../domaine/index.js'
import { fcfa } from '../utils'

const court = (nom) => String(nom || '').split(' · ').pop()

// Pour le promoteur, dans Caisse : le point d'un caissier (ce qu'il a encaissé, ce qui lui reste à encaisser, sa caisse),
// ou le point de tous les caissiers avec le total.
export default function PointCaissier({ cle, caissiers, allerA }) {
  const { etat } = useStore()
  if (cle === 'tous') {
    const lignes = caissiers.map((c) => ({ ...c, b: bilanDuCaissier(etat, c.cle), caisse: detailCaisse(etat, c.cle) }))
    const tot = (f) => lignes.reduce((t, l) => t + f(l), 0)
    return (
      <div data-testid="point-tous-caissiers" className="mt-3">
        <div className="carte-braise p-4 text-center">
          <div className="text-xl font-semibold text-white/75">Total encaissé par les caissiers</div>
          <div data-testid="total-caissiers" className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(tot((l) => l.b.encaisse))}</div>
          <div className="text-lg text-white/55">dont {fcfa(tot((l) => l.b.especes))} en espèces, {fcfa(tot((l) => l.b.momo))} en Mobile Money</div>
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {lignes.map((l) => (
            <div key={l.cle} className="carte flex items-center gap-3 !rounded-2xl !p-4">
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold">{l.nom}</span>
                <span className="block text-lg text-white/60">{l.b.payees.length} encaissement{l.b.payees.length > 1 ? 's' : ''}{l.b.ouvertes.length > 0 ? ` · ${fcfa(l.b.aEncaisser)} à encaisser` : ''}</span>
              </span>
              <span className="chiffres text-xl font-bold">{fcfa(l.b.encaisse)}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  const c = caissiers.find((x) => x.cle === cle)
  if (!c) return null
  const b = bilanDuCaissier(etat, cle)
  const d = detailCaisse(etat, cle)
  return (
    <div data-testid="point-un-caissier" className="mt-3">
      <div className="carte-braise p-4 text-center">
        <div className="text-xl font-semibold text-white/75">Encaissé par {court(c.nom)}</div>
        <div data-testid="encaisse-caissier" className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(b.encaisse)}</div>
        <div className="text-lg text-white/55">{fcfa(b.especes)} en espèces · {fcfa(b.momo)} en Mobile Money{b.ardoise > 0 ? ` · ${fcfa(b.ardoise)} sur ardoise` : ''}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="carte !rounded-2xl !p-3 text-center"><div className="text-base text-white/60">À encaisser</div><div className="chiffres text-xl font-bold text-braise">{fcfa(b.aEncaisser)}</div></div>
        {c.restreint
          ? <div className="carte !rounded-2xl !p-3 text-center"><div className="text-base text-white/60">Dans sa caisse</div><div className="chiffres text-xl font-bold">{fcfa(d.attendu)}</div></div>
          : <div className="carte !rounded-2xl !p-3 text-center"><div className="text-base text-white/60">Son argent</div><div className="text-lg font-semibold">Dans la caisse du gérant</div></div>}
      </div>
      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ses encaissements</h2>
      {b.payees.length === 0 ? <p className="text-lg text-white/60">Rien d'encaissé pour le moment.</p> : (
        <ul className="flex flex-col gap-2 grille-pc">
          {b.payees.map((j) => (
            <li key={j.id} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
              <span className="chiffres w-12 shrink-0 text-white/55">{j.heurePaiement || j.heure}</span>
              <span className="min-w-0 flex-1">{j.serveur}{j.table ? ` · ${j.table}` : ''}<span className="block text-base text-white/55">{j.ardoise ? 'Ardoise' : j.paiement}</span></span>
              <span className="chiffres font-bold text-argent">{fcfa(j.total)}</span>
            </li>
          ))}
        </ul>
      )}
      {b.ouvertes.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ses prises pas encore payées</h2>
          <ul className="flex flex-col gap-2 grille-pc">
            {b.ouvertes.map((j) => (
              <li key={j.id} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
                <span className="chiffres w-12 shrink-0 text-white/55">{j.heure}</span>
                <span className="min-w-0 flex-1">{j.serveur}{j.table ? ` · ${j.table}` : ''}</span>
                <span className="chiffres font-bold text-braise">{fcfa(j.total)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {c.restreint && <button onClick={() => allerA('caissegerant', null, 'menu')} className="btn-verre mt-4 min-h-12 w-full rounded-xl px-3 text-lg font-semibold text-braise active:scale-95">Sa caisse en détail (comptage, clôture) ›</button>}
    </div>
  )
}
