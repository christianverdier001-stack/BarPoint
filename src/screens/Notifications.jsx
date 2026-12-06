import { useCallback, useEffect, useState } from 'react'
import { useStore, useDroits } from '../store.jsx'
import { SEUIL_DEPENSE_DEFAUT } from '../domaine/index.js'
import { Retour, Bouton, Section, Fleche } from '../components/ui.jsx'
import { activerPush, desactiverPush, etatPush, testerPush } from '../donnees/push.js'
import { fcfa } from '../utils'

// NOTIFICATIONS : ce qui mérite d'être su (stock critique, dépense élevée, écart de caisse...), et le réglage « sur ce téléphone ».
// Chaque compte ne voit que ce que ses droits permettent : un caissier ne voit pas les dépenses ni le tiroir.

const PALIERS = [0, 5000, 10000, 20000, 30000, 50000, 100000]
const quand = (le) => {
  const m = Math.round((Date.now() - le) / 60000)
  if (m < 1) return 'à l’instant'
  if (m < 60) return `il y a ${m} min`
  const d = new Date(le), h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  return new Date().toDateString() === d.toDateString() ? `aujourd’hui ${h}` : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${h}`
}
const RAISONS = {
  non_supporte: 'Ce navigateur ne sait pas recevoir de notifications quand BarPoint est fermé.',
  non_configure: 'Les notifications sur téléphone fermé ne sont pas encore branchées sur ce site.',
  refuse: 'Tu as refusé les notifications. Pour les autoriser : réglages du navigateur, puis « Notifications » pour ce site.',
  ignore: 'Tu n’as pas répondu à la demande. Touche « Activer » pour réessayer.',
  sw_indisponible: 'L’application n’est pas encore prête à recevoir des notifications. Ferme-la, rouvre-la avec du réseau, puis réessaie.',
}

function Push({ eid, allerA }) {
  const [e, setE] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [msg, setMsg] = useState(null)
  const relire = useCallback(() => etatPush(eid).then(setE), [eid])
  useEffect(() => { relire() }, [relire])
  if (!e) return null
  const agir = async (f) => { setOccupe(true); setMsg(null); try { await f() } catch (x) { setMsg(RAISONS[x.message] || 'Ça n’a pas marché. Vérifie ta connexion et réessaie.') } finally { setOccupe(false); relire() } }
  let corps
  if (!e.supporte) corps = <p className="text-lg text-white/70">{RAISONS.non_supporte} <span className="text-white/50">Sur iPhone : ouvre BarPoint depuis l’écran d’accueil (iOS 16.4 ou plus), après l’avoir ajouté avec « Sur l’écran d’accueil ».</span></p>
  else if (!e.configure) corps = <p className="text-lg text-white/70">{RAISONS.non_configure}</p>
  else if (e.permission === 'denied') corps = <p className="text-lg text-[#ff9a9a]">{RAISONS.refuse}</p>
  else if (e.abonne) corps = (
    <>
      <p className="mb-3 flex items-center gap-2 text-lg font-semibold text-argent" data-testid="push-actif"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-argent/15">✓</span> Activées sur ce téléphone</p>
      <p className="mb-3 text-base text-white/60">Tu es prévenu(e) même quand BarPoint est fermé.</p>
      <div className="flex gap-2">
        <Bouton variante="neutre" disabled={occupe} onClick={() => agir(testerPush)}>Envoyer un test</Bouton>
        <Bouton variante="fantome" disabled={occupe} onClick={() => agir(() => desactiverPush(eid))}>Désactiver</Bouton>
      </div>
    </>
  )
  else corps = (
    <>
      <p className="mb-3 text-lg text-white/70">Reçois l’alerte sur ce téléphone, même quand BarPoint est fermé.</p>
      <Bouton disabled={occupe} onClick={() => agir(() => activerPush(eid))} data-testid="push-activer">{occupe ? 'Un instant…' : 'Activer les notifications'}</Bouton>
    </>
  )
  return (
    <div className="carte p-4" data-testid="carte-push">
      <div className="mb-2 text-xl font-bold">Sur ce téléphone</div>
      {corps}
      {msg && <p className="mt-3 text-base font-semibold text-[#ff9a9a]" role="alert">{msg}</p>}
    </div>
  )
}

export default function Notifications({ allerA }) {
  const { etat, dispatch, nuage, notifications: n } = useStore()
  const { peut, promoteur } = useDroits()
  const seuil = etat.reglages.seuilDepense ?? SEUIL_DEPENSE_DEFAUT
  const i = Math.max(0, PALIERS.findIndex((p) => p >= seuil))
  const regler = (k) => dispatch({ type: 'REGLAGE', cle: 'seuilDepense', valeur: PALIERS[Math.min(PALIERS.length - 1, Math.max(0, k))] })
  const aller = (x) => { n.marquerLue(x.id); allerA(...(x.vers?.length ? x.vers : ['accueil'])) }
  const regles = [
    peut('stock') && ['Stock critique', 'Une boisson passe sous son seuil d’alerte.'],
    peut('stock') && ['Écart de stock', 'Un comptage donne moins que le stock noté.'],
    peut('benefice') && ['Dépense élevée', seuil > 0 ? `Une dépense d’au moins ${fcfa(seuil)} est notée.` : 'Désactivée.'],
    peut('tiroir') && ['Écart de caisse', 'Le tiroir compté ne tombe pas juste.'],
    peut('caisse') && ['Un serveur a payé', 'Tu encaisses la prise d’un serveur (espèces ou MoMo).'],
    peut('caisse') && ['Remise d’un serveur', 'Un serveur remet le reste de son argent (« A payé »).'],
    promoteur && ['Nouveau compte', 'Quelqu’un accepte ton invitation.'],
  ].filter(Boolean)
  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('menu')} label="Menu" />
      <div className="entre-doux mb-3">
        <div className="text-base font-semibold uppercase tracking-[0.16em] text-braise">Alertes</div>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight">Notifications</h1>
      </div>

      {etat.reel && nuage.actif && nuage.session ? <Push eid={nuage.bar.etablissementId} allerA={allerA} /> : (
        <div className="carte p-4 text-lg text-white/70" data-testid="push-hors-ligne">Pour être prévenu(e) même quand BarPoint est fermé, ouvre un bar en ligne avec ton compte. En attendant, les alertes s’affichent ici et en haut de l’écran.</div>
      )}

      <Section titre="Quand te prévient-on ?">
        <div className="carte flex flex-col divide-y divide-white/10 p-1">
          {regles.length === 0 && <p className="p-3 text-lg text-white/60">Avec les droits de ce compte, aucune alerte n’est prévue.</p>}
          {regles.map(([t, d]) => (
            <div key={t} className="px-3 py-2.5"><div className="text-xl font-semibold">{t}</div><div className="text-base text-white/60">{d}</div></div>
          ))}
          {peut('benefice') && (
            <div className="flex items-center justify-between gap-3 px-3 py-3">
              <div className="min-w-0"><div className="text-lg font-semibold">Dépense élevée à partir de</div>{!peut('parametres') && <div className="text-sm text-white/50">Réglé par le promoteur.</div>}</div>
              <div className="flex items-center gap-2">
                <button aria-label="Moins" disabled={!peut('parametres')} onClick={() => regler(i - 1)} className="btn-verre h-10 w-10 rounded-xl text-2xl font-bold active:scale-90 disabled:opacity-40">−</button>
                <span data-testid="seuil-depense" className="chiffres min-w-[96px] text-center text-lg font-bold">{seuil > 0 ? fcfa(PALIERS[i]) : 'Jamais'}</span>
                <button aria-label="Plus" disabled={!peut('parametres')} onClick={() => regler(i + 1)} className="btn-braise h-10 w-10 rounded-xl text-2xl font-bold active:scale-90 disabled:opacity-40">+</button>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section titre={n.nonLues ? `Reçues (${n.nonLues} non lue${n.nonLues > 1 ? 's' : ''})` : 'Reçues'}>
        {n.liste.length === 0 ? (
          <div className="carte p-4 text-lg text-white/60" data-testid="notifs-vide">Aucune notification pour l’instant.</div>
        ) : (
          <>
            <div className="flex flex-col gap-2" data-testid="liste-notifs">
              {n.liste.map((x) => (
                <button key={x.id} onClick={() => aller(x)} className={`cliquable group relative flex items-center gap-3 overflow-hidden rounded-2xl border p-3.5 pl-4 text-left ${x.sensible ? 'border-braise/40 bg-braise/[0.08]' : 'border-white/10 bg-white/[0.04]'}`}>
                  <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${x.lue ? 'bg-white/20' : 'bg-braise'}`} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-xl leading-snug ${x.lue ? 'font-semibold text-white/80' : 'font-bold'}`}>{x.titre}</div>
                    <div className="text-lg text-white/65">{x.detail}</div>
                    <div className="mt-0.5 text-sm text-white/45">{quand(x.le)}</div>
                  </div>
                  {!x.lue && <span className="h-3 w-3 shrink-0 rounded-full bg-braise" aria-label="Non lue" />}
                  <Fleche />
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              {n.nonLues > 0 && <Bouton variante="neutre" onClick={n.marquerLues}>Tout marquer comme lu</Bouton>}
              <Bouton variante="fantome" onClick={n.effacer}>Vider la liste</Bouton>
            </div>
          </>
        )}
      </Section>
    </div>
  )
}
