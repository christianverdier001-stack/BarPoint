import { caissesDuJour, bilanCaissiers, prenomDeCaissier } from '../domaine/caisses.js'
import { fcfa } from '../utils'

const ecartTexte = (e) => (e === 0 ? '✓ compte bon' : e < 0 ? `il manquait ${fcfa(-e)}` : `${fcfa(e)} de plus`)
const ecartTon = (e) => (e === 0 ? 'text-argent' : 'text-[#ff7b7b]')

// Une journée gardée : où en était chaque caisse. Rien du tout quand le bar n'avait qu'une caisse ce jour-là.
export function ParCaisseJour({ detail, titre = 'text-base font-semibold uppercase tracking-wider text-white/50' }) {
  const lignes = caissesDuJour(detail)
  if (!lignes.length) return null
  return (
    <div data-testid="par-caisse">
      <div className={`mt-3 ${titre}`}>Par caisse</div>
      {lignes.map((x) => (
        <div key={x.cle || 'gerant'} className="flex justify-between gap-2 text-base text-white/75">
          <span>{x.cle ? prenomDeCaissier(x.nom) : 'Gérant'}</span>
          <span className="chiffres text-right">
            {fcfa(x.encaisse)} encaissés
            {x.cle ? (x.cloturee ? <> · compté {fcfa(x.compte)} · <span className={ecartTon(x.ecart)}>{ecartTexte(x.ecart)}</span></> : <> · <span className="text-braise">pas clôturée</span></>) : x.compte !== null ? <> · compté {fcfa(x.compte)}</> : null}
          </span>
        </div>
      ))}
    </div>
  )
}

// Plusieurs journées gardées : chaque caissier, ce que ses serveurs ont encaissé, les écarts de sa caisse
export function CaissiersPeriode({ soirees, nomPeriode }) {
  const l = bilanCaissiers(soirees)
  if (!l.length) return null
  return (
    <div className="carte mt-3 p-4" data-testid="rapport-caissiers">
      <div className="mb-1 flex items-center gap-2 text-lg font-semibold text-white/80"><span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />Les caissiers · {nomPeriode}</div>
      {l.map((x) => (
        <div key={x.cle} className="border-t border-white/10 py-2 first:border-t-0">
          <div className="flex items-baseline justify-between gap-2 text-lg"><b>{prenomDeCaissier(x.nom)}</b><span className="chiffres font-bold">{fcfa(x.encaisse)}</span></div>
          <div className="text-base text-white/65">
            {x.jours} journée{x.jours > 1 ? 's' : ''} ·{' '}
            {x.nbEcarts === 0 ? <span className="text-argent">aucun écart</span> : <span className={ecartTon(x.ecart)}>{x.nbEcarts} écart{x.nbEcarts > 1 ? 's' : ''}, {x.ecart === 0 ? 'qui se compensent' : x.ecart < 0 ? `${fcfa(-x.ecart)} en moins` : `${fcfa(x.ecart)} en plus`}</span>}
            {x.pasCloturee > 0 && <span className="text-braise"> · caisse non clôturée {x.pasCloturee} fois</span>}
          </div>
        </div>
      ))}
      <div className="mt-1 text-base text-white/55">Ce que les serveurs de chacun ont encaissé (hors ardoise), sur les journées déjà clôturées.</div>
    </div>
  )
}
