import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Retour, Segment, Carte } from '../components/ui.jsx'
import { fcfa, nombre } from '../utils'
import { servicesDe } from '../domaine/outils.js'
import { ParCaisseJour } from '../components/ParCaisse.jsx'

// Les journées clôturées, gardées en entier, et le journal de tout ce qui a été annulé ou corrigé.
// Rien ici ne se modifie : c'est la mémoire du bar.
const GENRE = { annulation: ['Annulé', 'text-[#ff7b7b]'], correction: ['Corrigé', 'text-braise'], decision: ['Décision', 'text-argent'] }

function Delta({ avant, apres, label }) {
  if (avant === apres) return null
  return <div className="text-base text-white/70">{label} : <span className="chiffres line-through text-white/45">{nombre(avant)}</span> → <b className="chiffres">{nombre(apres)}</b></div>
}

function Soiree({ s }) {
  const [ouvert, setOuvert] = useState(false)
  const d = s.detail
  const vendus = d.journal.filter((c) => c.statut === 'payee')
  const annulees = d.journal.filter((c) => c.statut === 'annulee')
  const impayees = d.journal.filter((c) => c.statut === 'impayee')
  const nom = (id) => d.produits.find((p) => p.id === id)?.nom || id
  return (
    <Carte className="!rounded-2xl p-3">
      <button onClick={() => setOuvert(!ouvert)} className="flex w-full items-baseline justify-between gap-2 text-left" aria-expanded={ouvert}>
        <span className="text-xl font-bold">{s.date}{s.corrigee && <span className="ml-2 rounded-md border border-braise/50 bg-braise/10 px-1.5 py-0.5 align-middle text-sm font-bold uppercase tracking-wider text-braise">Corrigé après clôture</span>}</span>
        <span className="chiffres text-xl font-bold">{fcfa(s.bilan.vendu)}</span>
      </button>
      <div className="mt-1 flex flex-wrap gap-x-4 text-lg text-white/65">
        <span>Bénéfice : <b className="text-argent">{nombre(s.bilan.benefice)}</b></span>
        <span>{vendus.length} vente{vendus.length > 1 ? 's' : ''}</span>
        {annulees.length > 0 && <span className="text-[#ff7b7b]">{annulees.length} annulée{annulees.length > 1 ? 's' : ''}</span>}
        {s.auto && <span className="text-white/50">clôturée automatiquement</span>}
      </div>
      {ouvert && (
        <div className="mt-3 border-t border-white/10 pt-3 text-lg">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-white/75">
            <span>Encaissé</span><b className="chiffres text-right">{fcfa(s.bilan.vendu)}</b>
            <span>dont MoMo</span><b className="chiffres text-right">{fcfa(s.bilan.momo)}</b>
            <span>Coût des boissons</span><b className="chiffres text-right">− {fcfa(s.bilan.cout)}</b>
            <span>Dépenses</span><b className="chiffres text-right">− {fcfa(s.bilan.depenses)}</b>
            <span>Manque d'argent</span><b className={`chiffres text-right ${s.bilan.manque > 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{fcfa(s.bilan.manque)}</b>
            {s.bilan.tiroirCompte != null && <><span>Tiroir compté</span><b className="chiffres text-right">{fcfa(s.bilan.tiroirCompte)}</b></>}
          </div>
          {impayees.length > 0 && <div className="mt-2 text-base text-[#ff7b7b]">{impayees.length} commande{impayees.length > 1 ? 's' : ''} laissée{impayees.length > 1 ? 's' : ''} impayée{impayees.length > 1 ? 's' : ''} : {fcfa(impayees.reduce((t, c) => t + c.total, 0))}</div>}
          <div className="mt-3 text-base font-semibold uppercase tracking-wider text-white/50">Par serveur</div>
          {d.lignes.map((l) => (
            <div key={l.id} className="flex justify-between gap-2 text-base text-white/75"><span>{l.nom}</span><span className="chiffres">{fcfa(l.vendu)} · remis {fcfa(l.remis + (l.direct || 0))}{l.doit > 0 ? ` · doit ${fcfa(l.doit)}` : ''}</span></div>
          ))}
          <ParCaisseJour detail={d} />
          {(d.releves || []).length > 0 && (
            <>
              <div className="mt-3 text-base font-semibold uppercase tracking-wider text-white/50">Changements d’équipe</div>
              {servicesDe({ releves: d.releves }).map((r) => <div key={r.id} className={`flex justify-between gap-2 text-base ${r.annulee ? 'text-white/40 line-through' : 'text-white/75'}`}><span>{r.heure} · {r.de || 'Équipe qui part'} → {r.a || 'Équipe qui arrive'}</span><span className="chiffres">{r.annulee ? 'annulé' : `${fcfa(r.part)} · ${r.ecart === 0 ? 'juste' : r.ecart < 0 ? `manque ${fcfa(-r.ecart)}` : `+ ${fcfa(r.ecart)}`}`}</span></div>)}
            </>
          )}
          {d.depenses.length > 0 && (
            <>
              <div className="mt-3 text-base font-semibold uppercase tracking-wider text-white/50">Dépenses</div>
              {d.depenses.map((x) => <div key={x.id} className={`flex justify-between gap-2 text-base ${x.annulee ? 'text-white/40 line-through' : 'text-white/75'}`}><span>{x.label}{x.annulee ? ` (annulée : ${x.annulee.motif})` : ''}</span><span className="chiffres">{fcfa(x.montant)}</span></div>)}
            </>
          )}
          {annulees.length > 0 && (
            <>
              <div className="mt-3 text-base font-semibold uppercase tracking-wider text-white/50">Ventes annulées</div>
              {annulees.map((c) => <div key={c.id} className="flex justify-between gap-2 text-base text-white/60"><span>{c.heure} · {c.serveur} · {Object.entries(c.lignes).map(([pid, q]) => `${q} ${nom(pid)}`).join(', ')}{c.annulation?.motif ? ` (${c.annulation.motif})` : ''}</span><span className="chiffres line-through">{fcfa(c.total)}</span></div>)}
            </>
          )}
          {s.corrections.length > 0 && (
            <>
              <div className="mt-3 text-base font-semibold uppercase tracking-wider text-braise">Corrections après clôture</div>
              {s.corrections.map((c) => (
                <div key={c.id} className="mt-1 rounded-xl border border-braise/30 bg-braise/10 p-2">
                  <div className="text-base text-white/80">{c.heure} · {c.motif}</div>
                  <Delta label="Dépenses" avant={c.avant.depenses} apres={c.apres.depenses} />
                  <Delta label="Encaissé" avant={c.avant.vendu} apres={c.apres.vendu} />
                  <Delta label="Manque d'argent" avant={c.avant.manque} apres={c.apres.manque} />
                  <Delta label="Bénéfice" avant={c.avant.benefice} apres={c.apres.benefice} />
                  <div className="text-sm text-white/50">La version d'avant est gardée.</div>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </Carte>
  )
}

function Journal() {
  const { etat } = useStore()
  const [tout, setTout] = useState(false)
  const liste = tout ? etat.traces : etat.traces.slice(0, 30)
  if (etat.traces.length === 0) return <p className="carte p-4 text-xl text-white/55">Rien n'a été annulé ni corrigé pour le moment.</p>
  return (
    <>
      <ul className="flex flex-col gap-2 grille-pc">
        {liste.map((t) => {
          const [mot, ton] = GENRE[t.genre] || ['', 'text-white/60']
          return (
            <li key={t.id} className="carte !rounded-xl !p-3 text-lg">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`text-sm font-bold uppercase tracking-wider ${ton}`}>{mot} · {t.objet}</span>
                <span className="chiffres text-base text-white/50">{t.date} {t.heure}</span>
              </div>
              <div className="text-white/85">{t.label}</div>
              {t.motif && <div className="text-base text-white/60">Raison : {t.motif}{t.issue ? ` · ${t.issue}` : ''}</div>}
            </li>
          )
        })}
      </ul>
      {etat.traces.length > 30 && <button onClick={() => setTout(!tout)} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">{tout ? 'Voir moins' : `Voir les ${etat.traces.length} lignes`}</button>}
    </>
  )
}

export default function Historique({ allerA }) {
  const { etat } = useStore()
  const [vue, setVue] = useState('soirees')
  const soirees = [...etat.soirees].reverse()
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Journées passées</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Chaque journée clôturée est gardée en entier. Ce qui est annulé ou corrigé reste écrit, avec la raison.</p>
      <Segment options={[['soirees', 'Journées', etat.soirees.length], ['journal', 'Annulations et corrections', etat.traces.length]]} valeur={vue} onChange={setVue} />
      {vue === 'soirees' && (
        <div className="flex flex-col gap-2 grille-pc">
          {soirees.length === 0 && <p className="carte p-4 text-xl text-white/55">Aucune journée gardée pour le moment. La première apparaît quand tu clôtures dans Le Point.</p>}
          {soirees.map((s) => <Soiree key={s.id} s={s} />)}
          {etat.archive.some((x) => x.ancienne) && <p className="rounded-xl bg-white/5 p-3 text-base text-white/60">Les journées d'avant cette version n'ont que leurs totaux, dans les Rapports.</p>}
        </div>
      )}
      {vue === 'journal' && <Journal />}
    </div>
  )
}
