import { useState } from 'react'
import { useStore } from '../store.jsx'
import { PAIEMENTS } from '../data'
import { Retour, Bouton, Feuille, Puce } from '../components/ui.jsx'
import { fcfa, nombre } from '../utils'

const OPS = ['mtn', 'moov', 'celtiis']
const nomOp = (id) => PAIEMENTS.find((p) => p.id === id)?.nom ?? id
const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

export default function MobileMoney({ allerA, retour }) {
  const { calc, dispatch } = useStore()
  const m = calc.momoDetail
  const [filtre, setFiltre] = useState('averifier') // 'averifier' | 'tous'
  const [confirme, setConfirme] = useState(null) // paiement "pas reçu" à confirmer
  const total = Math.max(1, m.declare + m.introuvable)
  const liste = m.liste.filter((x) => filtre === 'tous' || x.statut === 'attendu').sort((a, b) => b.heure.localeCompare(a.heure))

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA(retour || 'menu')} label={retour === 'point' ? 'Le Point' : retour === 'accueil' ? 'Accueil' : 'Menu'} />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Mobile Money</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Vérifie que l'argent déclaré par les serveurs est bien arrivé sur ton téléphone.</p>

      <div className="carte-braise p-4">
        <div className="text-lg text-white/70">Déclaré dans la journée</div>
        <div className="chiffres degrade-argent text-[30px] font-bold leading-tight">{fcfa(m.declare)}</div>
        <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className="bg-argent" style={{ width: `${(m.verifie / total) * 100}%` }} />
          <div className="bg-braise" style={{ width: `${(m.aVerifier / total) * 100}%` }} />
          <div className="bg-alerte" style={{ width: `${(m.introuvable / total) * 100}%` }} />
        </div>
        <div className="mt-2 grid gap-1 text-lg">
          <div className="flex justify-between"><span className="text-white/70"><span className="text-argent">●</span> Vu sur ton téléphone</span><b className="chiffres text-argent">{fcfa(m.verifie)}</b></div>
          <div className="flex justify-between"><span className="text-white/70"><span className="text-braise">●</span> À vérifier ({m.nbAVerifier})</span><b className="chiffres text-braise">{fcfa(m.aVerifier)}</b></div>
          {m.introuvable > 0 && <div className="flex justify-between"><span className="text-white/70"><span className="text-[#ff7b7b]">●</span> Pas reçu</span><b className="chiffres text-[#ff7b7b]">{fcfa(m.introuvable)}</b></div>}
        </div>
        {m.sansRef > 0 && <div className="mt-2 rounded-lg bg-black/25 p-2 text-base text-[#ffb36b]">{m.sansRef} paiement{m.sansRef > 1 ? 's' : ''} sans numéro de SMS : plus difficile{m.sansRef > 1 ? 's' : ''} à vérifier.</div>}
      </div>

      <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Ton solde sur chaque compte</h2>
      <p className="mb-2 text-lg text-white/60">Ouvre ton compte MoMo, additionne ce que tu as reçu dans la journée, et écris le total.</p>
      <div className="flex flex-col gap-2">
        {OPS.map((op) => {
          const o = m.parOp[op]
          return (
            <div key={op} className="carte !rounded-2xl p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xl font-bold">{nomOp(op)}</span>
                <span className="text-lg text-white/60">Déclaré : <b className="chiffres text-white">{fcfa(o.declare)}</b></span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="flex min-w-0 flex-1 items-center rounded-xl border-2 border-white/15 bg-white/5 pr-3 focus-within:border-braise">
                  <input id={`momo-ctl-${op}`} aria-label={`Total reçu sur ${nomOp(op)}`} inputMode="numeric" autoComplete="off" value={o.controle == null ? '' : nombre(o.controle)} onChange={(e) => dispatch({ type: 'MOMO_CONTROLE', operateur: op, montant: e.target.value.replace(/\D/g, '') === '' ? null : num(e.target.value) })} placeholder="Reçu sur ton compte" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-xl font-bold text-white placeholder:text-base placeholder:font-normal placeholder:text-white/35 focus:outline-none" />
                  <span className="text-lg text-white/55">FCFA</span>
                </div>
              </div>
              {o.ecart !== null && (
                <div className={`mt-2 rounded-lg p-2 text-lg font-semibold ${o.ecart === 0 ? 'bg-argent/12 text-argent' : o.ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`}>
                  {o.ecart === 0 ? '✓ Le compte est bon' : o.ecart < 0 ? `Il manque ${fcfa(-o.ecart)}. Cherche dans les paiements ci-dessous celui qui n'est pas arrivé.` : `Tu as reçu ${fcfa(o.ecart)} de plus que déclaré.`}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Les paiements</h2>
      <div className="mb-3 flex gap-2">
        {[['averifier', `À vérifier (${m.nbAVerifier})`], ['tous', `Tous (${m.liste.length})`]].map(([id, l]) => (
          <button key={id} onClick={() => setFiltre(id)} aria-pressed={filtre === id} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${filtre === id ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{l}</button>
        ))}
      </div>
      {liste.length === 0 ? (
        <div className="carte p-4 text-xl font-semibold text-argent">✓ Tous les paiements sont vérifiés.</div>
      ) : (
        <ul className="flex flex-col gap-2 grille-pc">
          {liste.map((x) => (
            <li key={x.id} className={`carte !rounded-2xl p-3 ${x.statut === 'introuvable' ? '!border-alerte/50' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="chiffres text-[19px] font-bold">{fcfa(x.montant)}</div>
                  <div className="text-lg text-white/65">{nomOp(x.operateur)} · {x.libelle} · {x.heure}</div>
                </div>
                {x.statut === 'recu' && <Puce ton="argent">Vu ✓</Puce>}
                {x.statut === 'introuvable' && <Puce ton="alerte">Pas reçu</Puce>}
                {x.statut === 'attendu' && <Puce ton="braise">À vérifier</Puce>}
              </div>
              <div className={`mt-1 text-lg ${x.reference ? 'text-white/70' : 'font-semibold text-[#ffb36b]'}`}>{x.reference ? <>SMS : <span className="chiffres">{x.reference}</span></> : '⚠ Pas de numéro de SMS'}</div>
              {x.statut === 'attendu' && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Bouton variante="argent" className="min-h-11" onClick={() => dispatch({ type: 'MOMO_STATUT', id: x.id, statut: 'recu' })}>Reçu</Bouton>
                  <Bouton variante="fantome" className="min-h-11 text-[#ff7b7b]" onClick={() => setConfirme(x)}>Pas reçu</Bouton>
                </div>
              )}
              {x.statut === 'introuvable' && <p className="mt-1 text-base text-[#ff7b7b]">{x.ticketParts[0]?.serveurId ? `Le serveur doit te remettre ${fcfa(x.montant)} en espèces.` : 'Ce paiement ne compte pas : le client doit encore cette somme sur son ardoise.'}</p>}
              {x.statut !== 'attendu' && (
                <button onClick={() => dispatch({ type: 'MOMO_STATUT', id: x.id, statut: 'attendu' })} className="mt-1 min-h-10 rounded-lg px-1 text-lg font-semibold text-white/55">Remettre « à vérifier »</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {confirme && (
        <Feuille titre="Tu ne vois pas ce paiement ?" onFermer={() => setConfirme(null)}>
          <div className="rounded-xl bg-black/25 p-3">
            <div className="chiffres text-[22px] font-bold">{fcfa(confirme.montant)}</div>
            <div className="text-lg text-white/65">{nomOp(confirme.operateur)} · {confirme.libelle} · {confirme.heure}</div>
          </div>
          <p className="mt-3 text-lg text-white/75">{confirme.ticketParts[0]?.serveurId ? <>Cet argent n'est pas arrivé sur ton téléphone. Le serveur te devra donc cette somme <b>en espèces</b>. Tu peux revenir en arrière après.</> : <>Cet argent n'est pas arrivé sur ton téléphone. Le client devra donc encore cette somme <b>sur son ardoise</b>. Tu peux revenir en arrière après.</>}</p>
          <Bouton variante="alerte" className="mt-4" onClick={() => { dispatch({ type: 'MOMO_STATUT', id: confirme.id, statut: 'introuvable' }); setConfirme(null) }}>Oui, je ne l'ai pas reçu</Bouton>
          <Bouton variante="fantome" className="mt-2" onClick={() => setConfirme(null)}>Non, je vais re-regarder</Bouton>
        </Feuille>
      )}
    </div>
  )
}
