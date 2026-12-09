import { Fragment, useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore, useDroits } from '../store.jsx'
import { plusieursCaisses } from '../domaine'
import { Montant, num, BandeauCloture, ClotureSheet, texteEcart, tonEcart } from '../components/ClotureCaisse.jsx'
import { Retour, Bouton, Feuille } from '../components/ui.jsx'
import { fcfa, nombre, heureMaintenant } from '../utils'

// les heures après minuit (00:30) viennent après 23:50
const cleHeure = (h) => { const [hh, mm] = (h || '00:00').split(':').map(Number); return (hh < 6 ? hh + 24 : hh) * 60 + mm }

// ---- Argent de départ ----
function FondSheet({ onFermer }) {
  const { calc, dispatch } = useStore()
  const [v, setV] = useState(String(calc.caisse.fond))
  return (
    <Feuille titre="Argent de départ" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">C'est l'argent qu'il y avait dans le tiroir avant d'ouvrir (la monnaie pour rendre aux clients).</p>
      <Montant id="caisse-fond" label="Combien il y avait ?" valeur={v} set={setV} autoFocus />
      <Bouton brille className="mt-4" onClick={() => { dispatch({ type: 'CAISSE_FOND', montant: num(v) }); onFermer() }}>Enregistrer</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Sortir ou ajouter de l'argent ----
const MOTIFS = {
  sortie: ['Retrait du gérant', 'Achat', 'Autre'],
  apport: ['Monnaie', 'Argent du gérant', 'Autre'],
}
function MouvementSheet({ sens, onFermer }) {
  const { dispatch } = useStore()
  const [v, setV] = useState('')
  const [motif, setMotif] = useState(MOTIFS[sens][0])
  const sortie = sens === 'sortie'
  const ok = num(v) > 0
  return (
    <Feuille titre={sortie ? "Sortir de l'argent" : "Ajouter de l'argent"} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">{sortie ? "Pour de l'argent qui quitte le tiroir sans être une dépense du bar (les dépenses se notent dans Dépenses)." : 'Pour de l’argent que tu mets dans le tiroir.'}</p>
      <Montant id="caisse-mvt" label="Combien ?" valeur={v} set={setV} autoFocus />
      <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Pourquoi ?</div>
      <div className="flex flex-wrap gap-2">
        {MOTIFS[sens].map((m) => (
          <button key={m} type="button" onClick={() => setMotif(m)} aria-pressed={motif === m} className={`min-h-10 rounded-full border px-4 text-lg font-semibold ${motif === m ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{m}</button>
        ))}
      </div>
      <Bouton brille={ok} className={`mt-4 ${ok ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!ok) return dispatch({ type: 'TOAST', texte: 'Écris le montant.', ton: 'erreur' })
        dispatch({ type: 'CAISSE_MOUVEMENT', sens, montant: num(v), motif, heure: heureMaintenant() })
        onFermer()
      }}>{sortie ? 'Noter la sortie' : "Noter l'argent ajouté"}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// ---- Compter le tiroir ----
function ComptageSheet({ onFermer }) {
  const { calc, dispatch } = useStore()
  const [v, setV] = useState('')
  const saisi = v !== ''
  const ecart = num(v) - calc.caisse.attendu
  return (
    <Feuille titre="Compter le tiroir" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Compte tous les billets et les pièces qui sont dans le tiroir, puis écris le total.</p>
      <Montant id="caisse-compte" label="Combien tu comptes ?" valeur={v} set={setV} autoFocus />
      {saisi && (
        <div className={`mt-3 rounded-xl p-3 text-lg font-semibold ${ecart === 0 ? 'bg-argent/12 text-argent' : ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`}>
          <div className="text-white/70">L'app attendait : {fcfa(calc.caisse.attendu)}</div>
          {ecart === 0 ? '✓ Le compte est bon' : ecart < 0 ? `Il manque ${fcfa(-ecart)}` : `Il y a ${fcfa(ecart)} de plus`}
        </div>
      )}
      <Bouton brille={saisi} className={`mt-4 ${saisi ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
        if (!saisi) return dispatch({ type: 'TOAST', texte: 'Écris ce que tu as compté.', ton: 'erreur' })
        dispatch({ type: 'CAISSE_COMPTER', compte: num(v), heure: heureMaintenant() })
        onFermer()
      }}>Enregistrer le comptage</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// La caisse « du tiroir » : celle du gérant, ou celle d'un caissier qui ne voit que la sienne (restreint).
function CaissePrincipale({ allerA, retour, restreint = false, sansEntete = false }) {
  const { etat, calc, dispatch } = useStore()
  const [feuille, setFeuille] = useState(null) // 'fond' | 'sortie' | 'apport' | 'compte' | 'cloture'
  const [retirer, setRetirer] = useState(null)
  const c = calc.caisse
  const fermee = !!c.cloture // un caissier a clôturé : plus rien ne bouge

  // Tout ce qui est entré ou sorti du tiroir, du plus récent au plus ancien
  const histoire = [
    ...etat.caisse.mouvements.map((m) => ({ cle: `m${m.id}`, heure: m.heure, texte: m.motif, montant: m.type === 'sortie' ? -m.montant : m.montant, id: m.id, annulee: m.annulee, lie: !!m.lien, m })),
    ...calc.lignes.flatMap((s) => s.remises.map((r, i) => ({ cle: `r${s.id}${i}`, heure: r.heure, texte: `${s.nom} a remis son argent`, montant: r.montant }))),
    ...calc.depenses.filter((d) => d.caisse !== false).map((d) => ({ cle: `d${d.id}`, heure: d.heure || '00:00', texte: `Dépense : ${d.label}`, montant: -d.montant })),
  ].sort((a, b) => cleHeure(b.heure) - cleHeure(a.heure))

  const Ligne = ({ signe, label, valeur, ton = '', action }) => (
    <div className="flex items-center gap-2 py-1.5">
      <span className="w-5 text-center text-xl font-bold text-white/45">{signe}</span>
      <span className="min-w-0 flex-1 text-xl text-white/80">{label}</span>
      {action}
      <span className={`chiffres text-xl font-bold ${ton}`}>{fcfa(valeur)}</span>
    </div>
  )

  const Racine = sansEntete ? Fragment : 'div'
  const propsRacine = sansEntete ? {} : { className: 'flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite' }
  return (
    <Racine {...propsRacine}>
      {!sansEntete && (
        <>
          <Retour onClick={() => allerA(retour || 'menu')} label={retour === 'point' ? 'Le Point' : retour === 'accueil' ? 'Accueil' : 'Menu'} />
          <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">{restreint ? 'Ma caisse' : 'Caisse du gérant'}</h1>
          <p className="mb-3 mt-2 text-lg text-white/65">{restreint ? "L'argent de tes serveurs qui doit être dans ta caisse. L'app le calcule, tu le comptes." : "L'argent qui doit être dans le tiroir. L'app le calcule, tu le comptes."}</p>
        </>
      )}

      <div className="carte-braise p-4 text-center">
        <div className="text-xl font-semibold text-white/75">{restreint ? 'Dans ma caisse' : 'Dans le tiroir'}</div>
        <div className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(c.attendu)}</div>
        <div className="text-lg text-white/55">calculé par l'app</div>
      </div>

      {fermee && <BandeauCloture cloture={c.cloture} />}
      {!fermee && <Bouton brille className="mt-3" onClick={() => setFeuille('compte')}>{restreint ? 'Compter ma caisse' : 'Compter le tiroir'}</Bouton>}
      {!fermee && restreint && <Bouton variante="neutre" className="mt-2" onClick={() => setFeuille('cloture')}>Clôturer ma caisse</Bouton>}

      {c.comptage && !fermee && (
        <div className={`mt-3 rounded-2xl border p-3 ${c.comptage.ecart === 0 ? 'border-argent/40 bg-argent/10' : c.comptage.ecart < 0 ? 'border-alerte/50 bg-alerte/10' : 'border-braise/40 bg-braise/10'}`}>
          <div className="text-lg text-white/65">Dernier comptage à {c.comptage.heure}</div>
          <div className="text-xl font-bold">Tu as compté {fcfa(c.comptage.compte)}</div>
          <div className={`text-lg font-semibold ${c.comptage.ecart === 0 ? 'text-argent' : c.comptage.ecart < 0 ? 'text-[#ff7b7b]' : 'text-braise'}`}>
            {c.comptage.ecart === 0 ? '✓ Le compte était bon' : c.comptage.ecart < 0 ? `Il manquait ${fcfa(-c.comptage.ecart)} (l'app attendait ${fcfa(c.comptage.attendu)})` : `Il y avait ${fcfa(c.comptage.ecart)} de plus (l'app attendait ${fcfa(c.comptage.attendu)})`}
          </div>
        </div>
      )}

      <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Comment c'est calculé</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        <Ligne signe="" label="Argent de départ" valeur={c.fond} action={!fermee && <button onClick={() => setFeuille('fond')} className="min-h-9 rounded-lg px-2 text-lg font-semibold text-braise">Changer</button>} />
        {c.direct > 0 && <Ligne signe="+" label="Espèces encaissées" valeur={c.direct} ton="text-argent" />}
        <Ligne signe="+" label="Remis par les serveurs" valeur={c.remis} ton="text-argent" />
        {c.apports > 0 && <Ligne signe="+" label="Argent ajouté" valeur={c.apports} ton="text-argent" />}
        {!restreint && <Ligne signe="−" label="Dépenses payées avec le tiroir" valeur={c.depenses} ton="text-[#ff7b7b]" />}
        {c.sorties > 0 && <Ligne signe="−" label="Argent sorti" valeur={c.sorties} ton="text-[#ff7b7b]" />}
        {c.ecartsNotes !== 0 && <Ligne signe={c.ecartsNotes < 0 ? '−' : '+'} label="Écarts notés aux changements d’équipe" valeur={Math.abs(c.ecartsNotes)} ton={c.ecartsNotes < 0 ? 'text-[#ff7b7b]' : 'text-argent'} />}
        <div className="flex items-center gap-2 py-2">
          <span className="w-5 text-center text-xl font-bold text-white/45">=</span>
          <span className="min-w-0 flex-1 text-xl font-bold">{restreint ? 'Dans ma caisse' : 'Dans le tiroir'}</span>
          <span className="chiffres text-xl font-bold text-braise">{fcfa(c.attendu)}</span>
        </div>
      </div>
      <p className="mt-2 text-base text-white/50">Seul l'argent en espèces compte ici. Le Mobile Money arrive sur le téléphone du promoteur, pas dans {restreint ? 'ta caisse' : 'le tiroir'}.</p>

      {!fermee && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Bouton variante="neutre" onClick={() => setFeuille('sortie')}>Sortir de l'argent</Bouton>
          <Bouton variante="neutre" onClick={() => setFeuille('apport')}>Ajouter de l'argent</Bouton>
        </div>
      )}
      {!restreint && <button onClick={() => allerA('depenses', null, 'caissegerant')} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Noter une dépense ›</button>}

      <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qui est entré et sorti</h2>
      <ul className="flex flex-col gap-2 grille-pc">
        {histoire.map((h) => (
          <li key={h.cle} className={`carte flex items-center gap-3 !rounded-xl !p-3 text-lg ${h.annulee ? 'opacity-55' : ''}`}>
            <span className="chiffres w-12 shrink-0 text-white/55">{h.heure}</span>
            <span className="min-w-0 flex-1"><span className={h.annulee ? 'line-through' : ''}>{h.texte}</span>{h.annulee && <span className="block text-base text-white/55">annulé à {h.annulee.heure} : {h.annulee.motif}</span>}</span>
            <span className={`chiffres font-bold ${h.annulee ? 'text-white/40 line-through' : h.montant < 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{h.montant < 0 ? '−' : '+'} {nombre(Math.abs(h.montant))}</span>
            {h.id && !h.annulee && !fermee && <button aria-label="Annuler ce mouvement" onClick={() => setRetirer(h)} className="h-9 w-9 shrink-0 rounded-lg text-lg text-white/50">✕</button>}
          </li>
        ))}
        <li className="carte flex items-center gap-3 !rounded-xl !p-3 text-lg">
          <span className="chiffres w-12 shrink-0 text-white/55">Matin</span>
          <span className="min-w-0 flex-1">Argent de départ</span>
          <span className="chiffres font-bold text-argent">+ {nombre(c.fond)}</span>
        </li>
      </ul>

      {feuille === 'fond' && <FondSheet onFermer={() => setFeuille(null)} />}
      {(feuille === 'sortie' || feuille === 'apport') && <MouvementSheet sens={feuille} onFermer={() => setFeuille(null)} />}
      {feuille === 'compte' && <ComptageSheet onFermer={() => setFeuille(null)} />}
      {feuille === 'cloture' && <ClotureSheet onFermer={() => setFeuille(null)} />}
      {retirer && (
        <Motif
          titre="Annuler ce mouvement ?"
          intro={<p className="text-lg text-white/70">« {retirer.texte} » reste écrit, barré, avec la raison.{retirer.lie ? ' Il est lié à une avance, une facture ou une ardoise : celle-ci est annulée avec lui.' : ''}</p>}
          choix={['Erreur de saisie', 'Doublon', 'Mauvais montant']}
          bouton="Oui, annuler"
          onConfirmer={(motif) => { dispatch({ type: 'CAISSE_ANNULER', id: retirer.id, motif, heure: heureMaintenant() }); setRetirer(null) }}
          onFermer={() => setRetirer(null)}
        />
      )}
    </Racine>
  )
}

// ---- Le promoteur, quand le bar a plusieurs caisses ----
const nomCaisse = (k, nom) => (k === '' ? 'Caisse du gérant' : nom)

// La caisse d'UN caissier, en lecture : le promoteur voit, il peut la rouvrir si elle est clôturée
function CaisseUnCaissier({ item }) {
  const { etat, calc, dispatch } = useStore()
  const { promoteur } = useDroits()
  const [rouvrir, setRouvrir] = useState(false)
  const d = item.d
  const mvts = (etat.caissesC?.[item.cle]?.mouvements || [])
  const histoire = [
    ...mvts.map((m) => ({ cle: `m${m.id}`, heure: m.heure, texte: m.motif, montant: m.type === 'sortie' ? -m.montant : m.montant, annulee: m.annulee })),
    ...calc.lignes.filter((l) => etat.serveurs.find((x) => x.id === l.id)?.caissier === item.cle).flatMap((l) => l.remises.map((r, i) => ({ cle: `r${l.id}${i}`, heure: r.heure, texte: `${l.nom} a remis son argent`, montant: r.montant }))),
  ].sort((a, b) => cleHeure(b.heure) - cleHeure(a.heure))
  const Ligne = ({ signe, label, valeur, ton = '' }) => (
    <div className="flex items-center gap-2 py-1.5">
      <span className="w-5 text-center text-xl font-bold text-white/45">{signe}</span>
      <span className="min-w-0 flex-1 text-xl text-white/80">{label}</span>
      <span className={`chiffres text-xl font-bold ${ton}`}>{fcfa(valeur)}</span>
    </div>
  )
  return (
    <div data-testid="caisse-un-caissier">
      <div className="carte-braise p-4 text-center">
        <div className="text-xl font-semibold text-white/75">Dans la caisse de {item.nom.split(' · ').pop()}</div>
        <div className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(d.attendu)}</div>
        <div className="text-lg text-white/55">calculé par l'app</div>
      </div>
      {d.cloture ? (
        <>
          <BandeauCloture cloture={d.cloture} promoteur />
          {promoteur && <Bouton variante="neutre" className="mt-2" onClick={() => setRouvrir(true)}>Rouvrir cette caisse</Bouton>}
        </>
      ) : (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-3 text-lg text-white/75">
          Caisse ouverte. {item.nom} la compte et la clôture lui-même.
          {d.comptage && <div className={`mt-1 font-semibold ${tonEcart(d.comptage)}`}>Dernier comptage à {d.comptage.heure} : {fcfa(d.comptage.compte)}. {texteEcart(d.comptage)}</div>}
        </div>
      )}
      <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Comment c'est calculé</h2>
      <div className="carte divide-y divide-white/10 px-4 py-1">
        <Ligne signe="" label="Argent de départ" valeur={d.fond} />
        {d.direct > 0 && <Ligne signe="+" label="Espèces encaissées" valeur={d.direct} ton="text-argent" />}
        <Ligne signe="+" label="Remis par les serveurs" valeur={d.remis} ton="text-argent" />
        {d.apports > 0 && <Ligne signe="+" label="Argent ajouté" valeur={d.apports} ton="text-argent" />}
        {d.sorties > 0 && <Ligne signe="−" label="Argent sorti" valeur={d.sorties} ton="text-[#ff7b7b]" />}
        <div className="flex items-center gap-2 py-2">
          <span className="w-5 text-center text-xl font-bold text-white/45">=</span>
          <span className="min-w-0 flex-1 text-xl font-bold">Dans la caisse</span>
          <span className="chiffres text-xl font-bold text-braise">{fcfa(d.attendu)}</span>
        </div>
      </div>
      {histoire.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 text-2xl font-bold tracking-tight">Ce qui est entré et sorti</h2>
          <ul className="flex flex-col gap-2 grille-pc">
            {histoire.map((h) => (
              <li key={h.cle} className={`carte flex items-center gap-3 !rounded-xl !p-3 text-lg ${h.annulee ? 'opacity-55' : ''}`}>
                <span className="chiffres w-12 shrink-0 text-white/55">{h.heure}</span>
                <span className={`min-w-0 flex-1 ${h.annulee ? 'line-through' : ''}`}>{h.texte}</span>
                <span className={`chiffres font-bold ${h.montant < 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{h.montant < 0 ? '−' : '+'} {nombre(Math.abs(h.montant))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {rouvrir && (
        <Motif
          titre={`Rouvrir la caisse de ${item.nom} ?`}
          intro={<p className="text-lg text-white/70">Ses serveurs pourront de nouveau encaisser. La clôture et la réouverture restent écrites dans les traces.</p>}
          choix={['Erreur de comptage', 'Vente oubliée', 'Autre']}
          bouton="Oui, rouvrir"
          ton="braise"
          onConfirmer={(motif) => { dispatch({ type: 'CAISSE_ROUVRIR', caisse: item.cle, motif, heure: heureMaintenant() }); setRouvrir(false) }}
          onFermer={() => setRouvrir(false)}
        />
      )}
    </div>
  )
}

// Toutes les caisses d'un coup : où en est chacune, et le total des espèces
function ToutesLesCaisses({ choisir }) {
  const { calc } = useStore()
  const fermees = calc.caisses.filter((x) => x.cle && x.d.cloture).length
  const nbCaissiers = calc.caisses.filter((x) => x.cle).length
  return (
    <div data-testid="caisses-toutes">
      <div className="carte-braise p-4 text-center">
        <div className="text-xl font-semibold text-white/75">Total des caisses</div>
        <div data-testid="caisse-total" className="chiffres degrade-argent text-[35px] font-bold leading-tight">{fcfa(calc.caisseTotale)}</div>
        <div className="text-lg text-white/55">{fermees} caisse{fermees > 1 ? 's' : ''} de caissier clôturée{fermees > 1 ? 's' : ''} sur {nbCaissiers}</div>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {calc.caisses.map((x) => {
          const cl = x.d.cloture
          const statut = x.cle ? (cl ? `✓ Clôturée à ${cl.heure}${cl.ecart === 0 ? ' : le compte est bon' : cl.ecart < 0 ? ` : il manque ${fcfa(-cl.ecart)}` : ` : ${fcfa(cl.ecart)} de plus`}` : 'Pas encore clôturée') : (x.d.comptage ? `Compté à ${x.d.comptage.heure}` : 'Pas encore comptée')
          const ton = x.cle && cl ? (cl.ecart === 0 ? 'text-argent' : cl.ecart < 0 ? 'text-[#ff7b7b]' : 'text-braise') : 'text-white/60'
          return (
            <button key={x.cle || 'gerant'} data-testid={`carte-caisse-${x.cle || 'gerant'}`} onClick={() => choisir(x.cle || 'gerant')} className="carte cliquable flex items-center gap-3 !rounded-2xl !p-4 text-left">
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold">{nomCaisse(x.cle, x.nom)}</span>
                <span className={`block text-lg ${ton}`}>{statut}</span>
              </span>
              <span className="chiffres text-xl font-bold">{fcfa(x.d.attendu)}</span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-base text-white/50">Seul l'argent en espèces compte ici. Les dépenses sont retirées de la caisse du gérant.</p>
    </div>
  )
}

function CaissesDuPromoteur({ allerA, retour }) {
  const { calc } = useStore()
  const [vue, setVue] = useState('toutes') // 'toutes' | 'gerant' | l'identifiant d'un caissier
  const onglets = [{ id: 'toutes', nom: 'Toutes les caisses' }, ...calc.caisses.map((x) => ({ id: x.cle || 'gerant', nom: x.nom }))]
  const item = calc.caisses.find((x) => (x.cle || 'gerant') === vue)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA(retour || 'menu')} label={retour === 'point' ? 'Le Point' : retour === 'accueil' ? 'Accueil' : 'Menu'} />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Les caisses</h1>
      <div role="tablist" aria-label="Choisir une caisse" className="-mx-4 mb-3 mt-2 flex gap-2 overflow-x-auto px-4 pb-1 sans-barre">
        {onglets.map((o) => (
          <button key={o.id} role="tab" id={`caisse-vue-${o.id}`} aria-selected={vue === o.id} aria-pressed={vue === o.id} onClick={() => setVue(o.id)} className={`min-h-10 shrink-0 rounded-full border px-4 text-lg font-semibold ${vue === o.id ? 'border-braise bg-braise/15 text-braise' : 'border-white/10 bg-white/5 text-white/70'}`}>{o.nom}</button>
        ))}
      </div>
      {vue === 'toutes' && <ToutesLesCaisses choisir={setVue} />}
      {vue === 'gerant' && <CaissePrincipale allerA={allerA} retour={retour} sansEntete />}
      {item && item.cle && <CaisseUnCaissier item={item} />}
    </div>
  )
}

export default function CaisseGerant(props) {
  const { etat } = useStore()
  const { restreint } = useDroits()
  if (restreint) return <CaissePrincipale {...props} restreint />
  if (plusieursCaisses(etat)) return <CaissesDuPromoteur {...props} />
  return <CaissePrincipale {...props} />
}
