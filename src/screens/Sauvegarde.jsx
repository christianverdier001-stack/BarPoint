import { useEffect, useRef, useState } from 'react'
import { useStore, exporterSauvegarde, diagnostiquerSauvegarde, testerStockage, FREQUENCES, MAX_COPIES } from '../store.jsx'
import { lireReglage, regler, lister, copierSiDue } from '../donnees/copiesAuto.js'
import { Retour, Bouton, Feuille } from '../components/ui.jsx'
import EffacerDemo from '../components/EffacerDemo.jsx'
import { proposerFichier } from '../fichier.js'
import { isoJour } from '../utils'

const heureDe = (t) => (t ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const jourDe = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
const joursDepuis = (t) => Math.floor((Date.now() - t) / 86400000)
const quand = (t) => `${new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${heureDe(t)}`

export default function Sauvegarde({ allerA, onConnexion }) {
  const { etat, dispatch, sauvegarde, nuage } = useStore()
  const enLigne = nuage.actif
  // Dans l'app en ligne, un bar a toujours un compte : plus de bar « sans compte », ni de retour à la démo
  const compteObligatoire = nuage.disponible
  const [feuille, setFeuille] = useState(null)
  const [nom, setNom] = useState(etat.reel ? etat.nomBar : '')
  const [restaure, setRestaure] = useState(null)
  const fichier = useRef(null)
  const [test, setTest] = useState(null)
  const [freq, setFreq] = useState(() => lireReglage().frequence)
  const [copies, setCopies] = useState([])
  const relire = async () => setCopies(await lister())
  useEffect(() => { if (etat.reel && !enLigne) relire() }, [etat.reel, enLigne])
  const choisirFrequence = async (id) => {
    regler(id); setFreq(id)
    if (!enLigne && id !== 'jamais') { await copierSiDue(etat); relire() }
  }
  const lancerTest = async () => { setTest({ en: true }); setTest(await testerStockage()) }
  const commencer = async () => {
    const t = await testerStockage()
    if (!t.ok) { setTest(t); setFeuille(null); return }
    dispatch({ type: 'COMMENCER_REEL', nom })
    allerA('equipe')
  }

  const copie = async () => {
    try {
      const r = await proposerFichier(`BarPoint-copie-${isoJour()}.json`, exporterSauvegarde(etat), 'application/json;charset=utf-8')
      if (r === 'ok') {
        dispatch({ type: 'COPIE_FAITE' })
        dispatch({ type: 'TOAST', texte: 'Copie prête. Garde ce fichier en lieu sûr (WhatsApp à toi-même, e-mail).', ton: 'ok' })
      }
    } catch {
      dispatch({ type: 'TOAST', texte: "Le téléchargement n'a pas marché ici.", ton: 'erreur' })
    }
  }

  const choisirFichier = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const s = diagnostiquerSauvegarde(await f.text())
    if (!s.etat) return dispatch({ type: 'TOAST', texte: `${s.erreur}${s.details?.length ? ` (${s.details[0]})` : ''}`, ton: 'erreur' })
    setRestaure(s)
  }

  // ---------- démo : proposer de commencer pour de vrai ----------
  if (!etat.reel) {
    return (
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
        <Retour onClick={() => allerA('reglages')} label="Paramètres" />
        <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Sauvegarde</h1>
        <div className="carte-braise mt-3 p-4">
          <div className="text-xl font-bold">Tu es en démo</div>
          <p className="mt-1 text-lg text-white/75">Les chiffres sont faux. Ce que tu fais ici reste dans ce téléphone, rien n'est envoyé à personne : un autre promoteur qui essaie la démo ne voit rien de ce que tu fais.</p>
        </div>
        {compteObligatoire ? (
          <>
            <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Crée ton vrai bar</h2>
            <p className="text-lg text-white/70">Ton bar vit dans ton compte : tu retrouves tout, sur n'importe quel téléphone, et tu peux donner un accès à ton gérant ou à ton caissier. Une fois ton bar créé, la démo disparaît.</p>
            <Bouton brille className="mt-4" onClick={() => onConnexion('creer')}>Créer mon bar</Bouton>
            <Bouton variante="neutre" className="mt-2" onClick={() => onConnexion('connexion')}>J'ai déjà un compte</Bouton>
          </>
        ) : (
          <>
        <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Utiliser BarPoint sans compte</h2>
        <p className="text-lg text-white/70">Tu pars de zéro : aucun serveur, aucun stock, aucune vente. Ta carte (boissons et plats) est là comme exemple : change les prix et les noms. Ensuite, <b>tout est gardé sur ce téléphone</b>, même si tu fermes la page ou si le téléphone s'éteint.</p>
        <Bouton brille className="mt-4" onClick={() => setFeuille('commencer')}>Créer mon bar sans compte</Bouton>
        <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg text-white/65">Tu pourras toujours revenir à la démo, mais tes vraies données seraient effacées. Fais une copie avant.</p>
        {feuille === 'commencer' && (
          <Feuille titre="Comment s'appelle ton bar ?" onFermer={() => setFeuille(null)}>
            <input id="nom-bar" autoFocus value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Chez Maman Adèle" autoComplete="off" className="h-12 w-full rounded-xl border-2 border-white/15 bg-white/5 px-3 text-xl font-bold text-white placeholder:text-white/30" />
            <p className="mt-2 text-base text-white/60">La démo sera remplacée par un bar vide. Tu ajouteras tes serveurs dans Équipe.</p>
            <Bouton brille className="mt-4" onClick={commencer}>C'est parti</Bouton>
            <Bouton variante="fantome" className="mt-2" onClick={() => setFeuille(null)}>Annuler</Bouton>
          </Feuille>
        )}
        <TestStockage test={test} lancer={lancerTest} />
        <input ref={fichier} type="file" accept=".json,application/json" className="hidden" onChange={choisirFichier} aria-label="Choisir un fichier de sauvegarde" />
        <Bouton variante="neutre" className="mt-3" onClick={() => fichier.current?.click()}>J'ai déjà une copie : la restaurer</Bouton>
          </>
        )}
        <EffacerDemo className="mt-4" />
        {restaure && <Restaurer s={restaure} onFermer={() => setRestaure(null)} dispatch={dispatch} allerA={allerA} />}
      </div>
    )
  }

  // ---------- vrai bar ----------
  const age = etat.derniereCopie ? joursDepuis(etat.derniereCopie) : null
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('reglages')} label="Paramètres" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Sauvegarde</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">Tes données de {etat.nomBar}.</p>

      {sauvegarde.ok ? (
        <div className="carte-argent p-4">
          <div className="text-xl font-bold text-argent">✓ Tout est gardé sur ce téléphone</div>
          <p className="text-lg text-white/70">{sauvegarde.heure ? `Dernière sauvegarde à ${heureDe(sauvegarde.heure)}. ` : ''}Chaque vente, chaque dépense est gardée toute seule, même sans internet.{enLigne ? ' Elles partent aussi en ligne dès que le réseau est là.' : ''}</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-alerte/50 bg-alerte/10 p-4">
          <div className="text-xl font-bold text-[#ff7b7b]">⚠ Impossible de garder tes données</div>
          <p className="text-lg text-white/75">Le téléphone refuse (navigation privée ou place pleine). Télécharge une copie maintenant, sinon tu perdras tout en fermant la page.</p>
        </div>
      )}

      <TestStockage test={test} lancer={lancerTest} />

      <h2 className="mb-1 mt-5 text-2xl font-bold tracking-tight">Une copie, au cas où</h2>
      <p className="text-lg text-white/70">{enLigne ? 'Ton bar est déjà gardé en ligne. Un fichier te donne en plus une version à toi, rangée hors de BarPoint.' : 'Si tu perds ou changes de téléphone, ou si tu vides ton navigateur, les données gardées ici disparaissent. Une copie les sauve.'}</p>
      <p className={`mt-2 text-lg font-semibold ${age === null || age >= 7 ? 'text-braise' : 'text-argent'}`}>{age === null ? 'Tu n’as pas encore fait de copie.' : age === 0 ? 'Dernière copie : aujourd’hui.' : `Dernière copie : le ${jourDe(etat.derniereCopie)} (il y a ${age} jour${age > 1 ? 's' : ''}).`}</p>
      <Bouton brille className="mt-3" onClick={copie}>Télécharger une copie</Bouton>
      <p className="mt-1 text-base text-white/55">Un fichier. Envoie-le-toi par WhatsApp ou e-mail pour le garder ailleurs.</p>
      <input ref={fichier} type="file" accept=".json,application/json" className="hidden" onChange={choisirFichier} aria-label="Choisir un fichier de sauvegarde" />
      {!enLigne && <Bouton variante="neutre" className="mt-3" onClick={() => fichier.current?.click()}>Restaurer une copie</Bouton>}

      <h2 className="mb-1 mt-6 text-2xl font-bold tracking-tight">Copie automatique</h2>
      <p className="text-lg text-white/70">
        {freq === 'jamais'
          ? 'Désactivée : aucune copie automatique, aucun rappel. Pense à télécharger une copie toi-même.'
          : enLigne
            ? 'Ton bar est en ligne : le serveur garde déjà tout. Ce réglage te rappelle seulement, à cette fréquence, de télécharger un fichier.'
            : `Le téléphone garde tout seul une copie de ton bar à cette fréquence (les ${MAX_COPIES} dernières). Elle te sauve d’une fausse manœuvre. Elle ne te sauve pas si le téléphone est perdu ou vidé : pour ça, télécharge aussi un fichier. L’accueil te le rappelle à la même fréquence.`}
      </p>
      <div role="radiogroup" aria-label="Fréquence de la copie automatique" className="mt-3 grid grid-cols-2 gap-2">
        {FREQUENCES.map((f) => (
          <button key={f.id} role="radio" aria-checked={freq === f.id} onClick={() => choisirFrequence(f.id)}
            className={`min-h-12 rounded-xl border-2 px-3 text-lg font-bold active:scale-95 ${freq === f.id ? 'border-braise bg-braise/15 text-white' : 'border-white/15 bg-white/5 text-white/70'}`}>
            {f.label}
          </button>
        ))}
      </div>
      {!enLigne && freq !== 'jamais' && (
        <div className="mt-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-testid="copies-auto">
          <div className="text-xl font-bold">Copies gardées sur ce téléphone</div>
          {copies.length === 0 && <p className="text-lg text-white/65">Aucune pour l’instant. La première arrive dès que c’est l’heure.</p>}
          <ul className="mt-1 divide-y divide-white/10">
            {copies.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 text-lg text-white/80"><span className="first-letter:uppercase">{quand(c.le)}</span><span className="block text-base text-white/55">{c.serveurs} serveur{c.serveurs > 1 ? 's' : ''}</span></span>
                <button onClick={() => { const r = diagnostiquerSauvegarde(c.texte); if (r.etat) setRestaure(r); else dispatch({ type: 'TOAST', texte: 'Cette copie est abîmée.', ton: 'erreur' }) }} className="btn-verre min-h-11 shrink-0 rounded-xl px-3 text-lg font-semibold active:scale-95" aria-label={`Restaurer la copie du ${quand(c.le)}`}>Restaurer</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-lg text-white/65">
        {enLigne ? (
          <><b className="text-white/85">Ton bar est en ligne :</b> ses données sont gardées sur le serveur, en Europe, et sur ce téléphone. Un autre téléphone connecté au même compte voit les mêmes chiffres (Menu, Compte et synchronisation).</>
        ) : (
          <><b className="text-white/85">Ce que ça ne fait pas :</b> les données restent sur ce téléphone. Un deuxième téléphone ne voit pas les mêmes chiffres, et personne d'autre ne peut se connecter. Pour garder ton bar en ligne et le suivre depuis plusieurs téléphones : Menu, Compte et synchronisation.</>
        )}
      </div>

      {!enLigne && !compteObligatoire && <Bouton variante="fantome" className="mt-4 text-[#ff7b7b]" onClick={() => setFeuille('demo')}>Tout effacer et revenir à la démo</Bouton>}
      {feuille === 'demo' && (
        <Feuille titre="Tout effacer ?" onFermer={() => setFeuille(null)}>
          <p className="text-lg text-white/75">Toutes les ventes, le stock, les serveurs et l'historique de {etat.nomBar} seront effacés de ce téléphone. {age === null ? 'Tu n’as fait aucune copie.' : ''}</p>
          <Bouton variante="neutre" className="mt-3" onClick={copie}>D'abord, télécharger une copie</Bouton>
          <Bouton variante="alerte" className="mt-2" onClick={() => { dispatch({ type: 'REMETTRE_DEMO' }); setFeuille(null) }}>Oui, tout effacer</Bouton>
          <Bouton variante="fantome" className="mt-2" onClick={() => setFeuille(null)}>Non, garder</Bouton>
        </Feuille>
      )}
      {restaure && <Restaurer s={restaure} onFermer={() => setRestaure(null)} dispatch={dispatch} allerA={allerA} />}
    </div>
  )
}

function Restaurer({ s, onFermer, dispatch, allerA }) {
  return (
    <Feuille titre="Restaurer cette copie ?" onFermer={onFermer}>
      <div className="rounded-xl bg-black/25 p-3 text-lg">
        <div className="text-xl font-bold">{s.etat.nomBar}</div>
        <div className="text-white/65">{s.enregistre ? `Copie du ${jourDe(s.enregistre)} à ${heureDe(s.enregistre)}` : 'Date inconnue'}</div>
        <div className="text-white/65">{s.etat.serveurs.length} serveur{s.etat.serveurs.length > 1 ? 's' : ''} · {(s.etat.archive?.length || 0)} ligne{(s.etat.archive?.length || 0) > 1 ? 's' : ''} d’historique · {(s.etat.soirees?.length || 0)} journée{(s.etat.soirees?.length || 0) > 1 ? 's' : ''} gardée{(s.etat.soirees?.length || 0) > 1 ? 's' : ''} en détail</div>
      </div>
      <p className="mt-3 text-lg text-white/75">Ce que tu as maintenant sur ce téléphone sera remplacé.</p>
      <Bouton variante="alerte" className="mt-3" onClick={() => { dispatch({ type: 'RESTAURER', etat: s.etat }); onFermer(); allerA('accueil') }}>Oui, restaurer</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
    </Feuille>
  )
}

// Vérifie que ce téléphone garde bien les données, et explique les causes quand ce n'est pas le cas
function TestStockage({ test, lancer }) {
  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="text-xl font-bold">Ce téléphone garde-t-il bien tes données ?</div>
      {!test && <p className="text-lg text-white/65">Fais ce test avant de commencer. Il prend une seconde.</p>}
      {test?.en && <p className="text-lg text-white/65">Test en cours...</p>}
      {test && !test.en && (
        <div className="mt-1 text-lg">
          {test.ok ? (
            <p className="font-semibold text-argent">✓ Ce navigateur accepte de garder les données.</p>
          ) : (
            <p className="font-semibold text-[#ff7b7b]">✗ Ce navigateur refuse de garder les données. Tout disparaîtra à la fermeture.</p>
          )}
          <p className="mt-1 text-white/70">Stockage durable : <b>{test.durable === true ? 'oui' : test.durable === false ? 'non accordé' : 'inconnu'}</b>. Adresse utilisée : <b>{test.adresse}</b></p>
          {test.dansAppli && <p className="mt-1 text-[#ff9b3d]">Tu sembles être dans le navigateur d'une autre application (Facebook, Instagram...). Il efface souvent tout. Ouvre le lien dans Chrome ou Safari.</p>}
          {!test.ok && <p className="mt-1 text-white/70">Causes possibles : navigation privée, navigateur intégré à une application, ou réglage qui bloque les données de sites.</p>}
        </div>
      )}
      <button onClick={lancer} className="btn-verre mt-2 min-h-11 w-full rounded-xl px-3 text-lg font-semibold active:scale-95">{test && !test.en ? 'Refaire le test' : 'Tester maintenant'}</button>
      <p className="mt-2 text-base text-white/55">Ouvre toujours BarPoint avec la même adresse. Une autre adresse, c'est un autre espace vide.</p>
    </div>
  )
}
