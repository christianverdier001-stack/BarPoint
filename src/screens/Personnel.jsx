import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore } from '../store.jsx'
import AjoutServeur from '../components/AjoutServeur.jsx'
import { Retour, Bouton, Feuille, Puce } from '../components/ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'
import { libellePoste } from '../domaine/index.js'

const num = (t) => parseInt(String(t).replace(/\D/g, ''), 10) || 0

function Montant({ id, label, valeur, set, autoFocus, suffixe = 'FCFA' }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center gap-2 rounded-xl border-2 border-white/15 bg-white/5 pr-4 focus-within:border-braise">
        <input id={id} autoFocus={autoFocus} inputMode="numeric" autoComplete="off" value={num(valeur) ? nombre(num(valeur)) : ''} onChange={(e) => set(e.target.value)} placeholder="0" className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        <span className="text-lg font-bold text-white/60">{suffixe}</span>
      </div>
    </div>
  )
}

const Choix = ({ options, valeur, set }) => (
  <div className="flex flex-wrap gap-2">
    {options.map(([id, l]) => (
      <button key={id} type="button" onClick={() => set(id)} aria-pressed={valeur === id} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${valeur === id ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{l}</button>
    ))}
  </div>
)

// ---- Fixer le salaire ----
function SalaireSheet({ s, pe, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState(String(pe.salaire?.montant || ''))
  const [periode, setPeriode] = useState(pe.salaire?.periode || 'soir')
  return (
    <Feuille titre={`Salaire de ${s.nom}`} onFermer={onFermer}>
      <Montant id="sal-m" label="Combien il gagne ?" valeur={v} set={setV} autoFocus />
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">C'est pour :</div>
      <Choix options={[['soir', 'Chaque soir travaillé'], ['mois', 'Un mois entier']]} valeur={periode} set={setPeriode} />
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'SALAIRE', id: s.id, montant: num(v), periode }); onFermer() }}>Enregistrer</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Avance, retenue ou paiement ----
const TEXTES = {
  avance: { titre: 'Donner une avance', q: 'Combien tu lui donnes ?', btn: 'Donner', motifs: null, source: true },
  retenue: { titre: "Retenir de l'argent", q: 'Combien tu retiens ?', btn: 'Retenir', motifs: ['Manque d’argent', 'Casse', 'Autre'], source: false },
  paiement: { titre: 'Payer le salaire', q: 'Combien tu paies ?', btn: 'Payer', motifs: null, source: true },
}
function MouvementSheet({ s, pe, mvt, onFermer }) {
  const { dispatch, calc } = useStore()
  const t = TEXTES[mvt]
  const [v, setV] = useState(mvt === 'paiement' ? String(Math.max(0, pe.reste)) : '')
  const [motif, setMotif] = useState(t.motifs ? t.motifs[0] : mvt === 'avance' ? 'Avance' : 'Salaire')
  const [source, setSource] = useState('tiroir')
  const montant = num(v)
  return (
    <Feuille titre={`${t.titre} · ${s.nom}`} onFermer={onFermer}>
      {mvt === 'paiement' && (
        <div className="mb-3 rounded-xl bg-black/25 p-3">
          <div className="text-lg text-white/65">Il lui reste à recevoir</div>
          <div className="chiffres text-[24px] font-bold text-braise">{fcfa(Math.max(0, pe.reste))}</div>
        </div>
      )}
      <Montant id="pe-m" label={t.q} valeur={v} set={setV} autoFocus />
      {mvt === 'paiement' && montant > 0 && montant < pe.reste && <div className="mt-1 text-base text-white/55">Il lui restera {fcfa(pe.reste - montant)}.</div>}
      {t.motifs && (
        <>
          <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Pourquoi ?</div>
          <Choix options={t.motifs.map((m) => [m, m])} valeur={motif} set={setMotif} />
        </>
      )}
      {t.source && (
        <>
          <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Avec quel argent ?</div>
          <div className="grid gap-2">
            {[['tiroir', "L'argent du tiroir", 'La caisse du gérant baisse.'], ['ailleurs', 'Autre (ta poche, Mobile Money)', 'La caisse ne bouge pas.']].map(([id, l, sub]) => (
              <button key={id} type="button" onClick={() => setSource(id)} aria-pressed={source === id} className={`rounded-xl border-2 p-3 text-left ${source === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>
                <span className="block text-xl font-bold">{l}</span>
                <span className="block text-base text-white/55">{sub}</span>
              </button>
            ))}
          </div>
          {source === 'tiroir' && montant > Math.max(0, calc.caisse.attendu) && <div className="mt-2 rounded-xl border border-alerte/50 bg-alerte/10 p-2 text-base text-[#ff7b7b]">Attention : il n'y a que {fcfa(Math.max(0, calc.caisse.attendu))} dans le tiroir selon l'app.</div>}
        </>
      )}
      <Bouton variante={mvt === 'paiement' ? 'argent' : 'braise'} brille={montant > 0} className={`mt-4 ${montant > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (montant <= 0) return dispatch({ type: 'TOAST', texte: 'Écris le montant.', ton: 'erreur' })
        dispatch({ type: 'PERSONNEL_MVT', id: s.id, mvt, montant, motif, source: t.source ? source : null, heure: heureMaintenant() })
        onFermer()
      }}>{t.btn} {fcfa(montant)}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

const ligneSalaire = (sal) => (sal ? `${fcfa(sal.montant)} ${sal.periode === 'soir' ? 'par soir' : 'par mois'}` : 'Salaire pas encore noté')

// ================= La fiche =================
function Fiche({ id, allerA }) {
  const { etat, calc, dispatch } = useStore()
  const [feuille, setFeuille] = useState(null)
  const s = etat.serveurs.find((x) => x.id === id)
  const pe = calc.personnel[id]
  if (!s || !pe) return null
  const sal = pe.salaire
  const horodate = { avance: 'Avance', retenue: 'Retenue', paiement: 'Salaire payé' }
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('personnel')} label="Personnel" />
      <div className="carte-braise p-4">
        <div className="flex items-center gap-3">
          <div className="btn-braise flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl font-bold">{s.nom[0]}</div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[22px] font-bold leading-tight">{s.nom}</h1>
            <div className="text-lg text-white/70">{ligneSalaire(sal)}</div>
          </div>
          <button onClick={() => setFeuille({ type: 'salaire' })} className="btn-verre min-h-10 shrink-0 rounded-xl px-3 text-lg font-semibold active:scale-95">{sal ? 'Modifier' : 'Noter'}</button>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-black/25 p-3">
          <div>
            <div className="text-lg text-white/65">Ce soir</div>
            <div className={`text-xl font-bold ${pe.present ? 'text-argent' : 'text-white/60'}`}>{pe.present ? '✓ Présent' : 'Absent'}</div>
          </div>
          <button onClick={() => dispatch({ type: 'PRESENCE', id, present: !pe.present })} className="btn-verre min-h-10 rounded-xl px-3 text-lg font-semibold active:scale-95">{pe.present ? 'Mettre absent' : 'Mettre présent'}</button>
        </div>
      </div>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Son compte</h2>
      <div className="carte divide-y divide-white/10 !rounded-2xl px-3">
        <div className="flex items-baseline justify-between gap-2 py-2.5 text-xl">
          <span className="text-white/75">{sal?.periode === 'mois' ? 'Salaire du mois' : `${pe.jours} soir${pe.jours > 1 ? 's' : ''} travaillé${pe.jours > 1 ? 's' : ''}`}</span>
          <b className="chiffres">{fcfa(pe.gagne)}</b>
        </div>
        <div className="flex items-baseline justify-between gap-2 py-2.5 text-xl"><span className="text-white/75">Avances déjà données</span><b className="chiffres">− {fcfa(pe.avances)}</b></div>
        <div className="flex items-baseline justify-between gap-2 py-2.5 text-xl"><span className="text-white/75">Retenues</span><b className="chiffres">− {fcfa(pe.retenues)}</b></div>
        <div className="flex items-baseline justify-between gap-2 py-2.5 text-xl"><span className="text-white/75">Déjà payé</span><b className="chiffres">− {fcfa(pe.payes)}</b></div>
        <div className="flex items-baseline justify-between gap-2 py-3">
          <span className="text-xl font-bold">{pe.reste < 0 ? 'Il te doit' : 'Reste à lui payer'}</span>
          <b className={`chiffres text-[24px] ${pe.reste < 0 ? 'text-[#ff7b7b]' : pe.reste > 0 ? 'text-braise' : 'text-argent'}`}>{fcfa(Math.abs(pe.reste))}</b>
        </div>
      </div>
      {!sal && <p className="mt-2 text-lg text-white/60">Note son salaire pour que le compte se calcule.</p>}

      {pe.ecartSoir > 0 && (
        <div className="mt-4 rounded-2xl border border-alerte/50 bg-alerte/10 p-3">
          <div className="text-xl font-bold text-[#ff7b7b]">Il a un manque ce soir : {fcfa(pe.ecartSoir)}</div>
          <p className="text-lg text-white/70">Argent pas remis ou clients qui n'ont pas payé. Tu peux le retenir sur son salaire.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Bouton variante="neutre" className="!border-braise/60 text-braise" onClick={() => dispatch({ type: 'PERSONNEL_MVT', id, mvt: 'retenue', montant: pe.ecartSoir, motif: 'Écart du soir', source: null, heure: heureMaintenant() })}>Le retenir</Bouton>
            <Bouton variante="fantome" onClick={() => setFeuille({ type: 'laisser' })}>Laisser tomber</Bouton>
          </div>
        </div>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Bouton variante="neutre" onClick={() => setFeuille({ type: 'avance' })}>Donner une avance</Bouton>
        <Bouton variante="neutre" onClick={() => setFeuille({ type: 'retenue' })}>Retenir de l'argent</Bouton>
      </div>
      <Bouton variante="argent" brille={pe.reste > 0} className="mt-2" onClick={() => setFeuille({ type: 'paiement' })}>Payer le salaire</Bouton>

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qui s'est passé</h2>
      {pe.mouvements.length === 0 ? (
        <p className="text-lg text-white/55">Rien pour le moment.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {pe.mouvements.map((m) => (
            <div key={m.id} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
              <div className="min-w-0 flex-1">
                <div className="font-semibold">{horodate[m.type]}{m.type === 'retenue' ? ` · ${m.motif}` : ''}</div>
                <div className="text-base text-white/55">{m.heure}{m.source === 'tiroir' ? ' · tiroir' : ''}</div>
              </div>
              <b className={`chiffres ${m.type === 'paiement' ? 'text-argent' : 'text-braise'}`}>{fcfa(m.montant)}</b>
              <button aria-label="Enlever cette ligne" onClick={() => setFeuille({ type: 'enlever', m })} className="h-9 w-9 rounded-lg text-xl text-white/45">✕</button>
            </div>
          ))}
        </div>
      )}
      {pe.mouvementsAnnules?.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          {pe.mouvementsAnnules.map((m) => (
            <div key={m.id} className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg opacity-55">
              <div className="min-w-0 flex-1">
                <div className="font-semibold line-through">{horodate[m.type]}{m.type === 'retenue' ? ` · ${m.motif}` : ''}</div>
                <div className="text-base text-white/55">{m.heure} · enlevée à {m.annulee.heure} : {m.annulee.motif}</div>
              </div>
              <b className="chiffres text-white/40 line-through">{fcfa(m.montant)}</b>
            </div>
          ))}
        </div>
      )}
      {pe.reste <= 0 && (pe.jours > 0 || pe.mouvements.length > 0) && sal?.periode !== 'mois' && (
        <Bouton variante="fantome" className="mt-3" onClick={() => dispatch({ type: 'PERSONNEL_RAZ', id })}>Tout est réglé : repartir à zéro</Bouton>
      )}

      {feuille?.type === 'salaire' && <SalaireSheet s={s} pe={pe} onFermer={() => setFeuille(null)} />}
      {['avance', 'retenue', 'paiement'].includes(feuille?.type) && <MouvementSheet s={s} pe={pe} mvt={feuille.type} onFermer={() => setFeuille(null)} />}
      {feuille?.type === 'enlever' && (
        <Motif
          titre="Enlever cette ligne ?"
          intro={<p className="text-lg text-white/70">La ligne de {fcfa(feuille.m.montant)} reste écrite, barrée, avec la raison.{feuille.m.caisseId ? ' La sortie du tiroir est annulée avec elle.' : ''}</p>}
          choix={['Erreur de saisie', 'Doublon', 'Mauvais employé']}
          bouton="Oui, enlever"
          onConfirmer={(motif) => { dispatch({ type: 'PERSONNEL_ANNULER', id, mvtId: feuille.m.id, motif, heure: heureMaintenant() }); setFeuille(null) }}
          onFermer={() => setFeuille(null)}
        />
      )}
      {feuille?.type === 'laisser' && (
        <Motif
          titre="Laisser tomber cet écart ?"
          intro={<p className="text-lg text-white/70">Tu ne retiens rien sur son salaire. Ta décision est gardée avec la date et la raison.</p>}
          choix={['Il rembourse en dehors de l’app', 'Erreur de comptage', 'Je lui pardonne']}
          bouton="Laisser tomber"
          ton="braise"
          onConfirmer={(motif) => { dispatch({ type: 'ECART_IGNORER', id, motif, heure: heureMaintenant() }); setFeuille(null) }}
          onFermer={() => setFeuille(null)}
        />
      )}
    </div>
  )
}

// ================= La liste =================
function Liste({ allerA }) {
  const { calc } = useStore()
  const [ajout, setAjout] = useState(false)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <h1 className="text-[24px] font-bold leading-none tracking-tight">Personnel</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Les salaires, les avances et ce que tu dois à chacun.</p>

      <div className={`mb-3 p-4 ${calc.personnelAPayer > 0 ? 'carte-braise' : 'carte-argent'}`}>
        <div className="text-lg text-white/70">Tu dois au personnel</div>
        <div className={`chiffres text-[30px] font-bold leading-tight ${calc.personnelAPayer > 0 ? 'degrade-braise' : 'degrade-argent'}`}>{fcfa(calc.personnelAPayer)}</div>
        {calc.personnelAPayer === 0 && <div className="text-lg text-argent">✓ Tout le monde est payé</div>}
      </div>

      <div className="flex flex-col gap-2.5 grille-pc">
        {calc.lignes.map((l) => {
          const pe = calc.personnel[l.id]
          if (!pe) return null
          return (
            <button key={l.id} onClick={() => allerA('personnel', l.id)} className="carte p-3 text-left active:scale-[0.98]">
              <div className="flex items-center gap-3">
                <div className="btn-braise flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-bold">{l.nom[0]}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xl font-bold">{l.nom}</div>
                  <div className="text-base text-white/60">{libellePoste(l.role, l.poste)} · {ligneSalaire(pe.salaire)}{pe.present ? ' · présent' : ''}</div>
                </div>
                {!pe.salaire ? <Puce ton="neutre">À noter</Puce> : pe.reste > 0 ? <Puce ton="braise">{fcfa(pe.reste)}</Puce> : pe.reste < 0 ? <Puce ton="alerte">Doit {fcfa(-pe.reste)}</Puce> : <Puce ton="argent">À jour</Puce>}
                <span className="text-2xl text-white/40">›</span>
              </div>
            </button>
          )
        })}
      </div>
      <Bouton variante="neutre" className="mt-4 !border-braise/60 text-braise lg:max-w-sm" onClick={() => setAjout(true)}>+ Ajouter un personnel</Bouton>
      <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg text-white/65">Serveurs, caissiers, vigiles, agents d'entretien… Seuls les serveurs apparaissent dans la Caisse et l'Équipe.</p>
      {ajout && <AjoutServeur tous titre="Ajouter un personnel" onFermer={() => setAjout(false)} />}
    </div>
  )
}

export default function Personnel({ allerA, id }) {
  return id ? <Fiche id={id} allerA={allerA} /> : <Liste allerA={allerA} />
}
