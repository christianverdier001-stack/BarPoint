import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Retour, Segment, Bouton, Puce } from '../components/ui.jsx'
import PrisesPanel from '../components/PrisesPanel.jsx'
import ArgentPanel from '../components/ArgentPanel.jsx'
import FinService from '../components/FinService.jsx'
import { fcfa } from '../utils'
import { libellePoste } from '../domaine/index.js'

export default function ServeurDetail({ serveurId, allerA }) {
  const { calc, dispatch } = useStore()
  const [onglet, setOnglet] = useState('prises')
  const [fin, setFin] = useState(false)
  const s = calc.lignes.find((l) => l.id === serveurId)
  if (!s) return null

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('equipe')} label="Équipe" />

      <div className="carte-braise mb-3 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="btn-braise flex h-12 w-12 items-center justify-center rounded-full text-2xl font-bold">{s.nom[0]}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[19px] font-bold leading-tight">{s.nom}</div>
            <div className="text-lg text-white/65">{libellePoste(s.role, s.poste)}</div>
          </div>
          <Puce ton={s.fin ? 'neutre' : 'argent'}>{s.fin ? 'Service terminé' : '● En service'}</Puce>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Encaissé', fcfa(s.vendu), ''],
            ['À remettre', fcfa(Math.max(0, s.doit)), s.doit > 0 ? 'text-braise' : 'text-argent'],
            ['Chez les clients', fcfa(s.aEncaisser), s.aEncaisser > 0 ? 'text-braise' : ''],
          ].map(([l, v, t]) => (
            <div key={l} className="rounded-xl bg-black/25 p-2">
              <div className="text-base text-white/60">{l}</div>
              <div className={`chiffres text-lg font-bold leading-tight ${t}`}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      <button onClick={() => allerA('personnel', serveurId)} className="carte mb-3 flex min-h-11 w-full items-center justify-between px-3 text-left text-lg font-semibold active:scale-[0.98]"><span>Son salaire et ses avances</span><span className="text-2xl text-white/40">›</span></button>
      <Segment options={[['prises', 'Prises'], ['argent', 'Argent']]} valeur={onglet} onChange={setOnglet} />

      {onglet === 'prises' && <PrisesPanel serveurId={s.id} allerA={allerA} />}
      {onglet === 'argent' && <ArgentPanel serveurId={s.id} />}

      <div className="mt-6 border-t border-white/10 pt-4">
        {s.fin ? (
          <>
            <div className="mb-2 text-lg text-white/65">
              Service terminé à {s.fin.heure}. Écart argent aujourd'hui : {s.ecart === 0 ? '0' : fcfa(s.ecart)}.{s.impayes > 0 ? ` Clients partis sans payer : ${fcfa(s.impayes)}.` : ''}
            </div>
            <Bouton variante="fantome" onClick={() => dispatch({ type: 'ROUVRIR_SERVICE', id: s.id })}>Rouvrir son service</Bouton>
          </>
        ) : (
          <Bouton variante="neutre" onClick={() => setFin(true)}>Fin de service de {s.nom}</Bouton>
        )}
      </div>
      {fin && <FinService serveurId={s.id} allerA={allerA} onFermer={() => setFin(false)} />}
    </div>
  )
}
