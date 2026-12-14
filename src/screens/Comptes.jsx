import { identifiantLisible } from '../domaine/index.js'
import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../store.jsx'
import { client } from '../donnees/clientSupabase.js'
import { raisonLisible } from '../donnees/depotSupabase.js'
import { DROITS, ROLES_UTILISATEUR, aTousLesAcces, avecTousLesAcces } from '../domaine/droits.js'
import { prochainIntitule } from '../domaine/outils.js'
import { Retour, Bouton, Feuille } from '../components/ui.jsx'

// COMPTES UTILISATEURS : réservé au promoteur du bar. Il invite des personnes (gérant adjoint, caissier...) avec un code,
// et règle ce que chacune peut voir et faire. Les serveurs n'ont pas de compte : ils restent des fiches dans Équipe.

const formaterCode = (c) => (c || '').replace(/(.{4})(?=.)/g, '$1-')
const chiffres = (t) => String(t || '').replace(/\D/g, '')
// numéro pour WhatsApp : indicatif du Bénin devant si la personne l'a tapé sans
const numeroWhatsApp = (t) => { const d = chiffres(t); return !d ? '' : d.startsWith('229') ? d : `229${d}` }
const messageInvitation = ({ nom, bar, code }) =>
  `Bonjour ${nom}, tu es invité(e) à utiliser BarPoint pour le bar « ${bar} ».\n\n1) Ouvre ${window.location.origin}\n2) Touche « Se connecter », puis « J'ai un code d'invitation »\n3) Écris ce code : ${formaterCode(code)}\n4) Choisis ton e-mail et ton mot de passe (note-les, ils serviront à te reconnecter)\n\nLe code est valable 7 jours et ne sert qu'une fois. Ne le partage avec personne.`
const lienWhatsApp = (tel, texte) => `https://wa.me/${numeroWhatsApp(tel)}?text=${encodeURIComponent(texte)}`
const erreurLisible = (e) => raisonLisible(String(e?.message || e || ''))

function ListeDroits({ valeur, onChange }) {
  // « Sa propre caisse » demande aussi le droit du tiroir : il compte et clôture sa caisse
  const basculer = (cle) => onChange(valeur.includes(cle) ? valeur.filter((c) => c !== cle) : cle === 'sa_caisse' && !valeur.includes('tiroir') ? [...valeur, cle, 'tiroir'] : [...valeur, cle])
  const tout = aTousLesAcces(valeur)
  return (
    <div className="flex flex-col gap-1" data-testid="liste-droits">
      <button type="button" data-testid="droits-tout" onClick={() => onChange(tout ? [] : avecTousLesAcces(valeur))}
        className="mb-1 min-h-10 self-start rounded-xl bg-white/8 px-3 text-lg font-semibold text-white/85 active:bg-white/15">{tout ? 'Tout désélectionner' : 'Tout sélectionner'}</button>
      {DROITS.map((d) => (
        <label key={d.cle} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 py-1 active:bg-white/5">
          <input type="checkbox" checked={valeur.includes(d.cle)} onChange={() => basculer(d.cle)} className="h-6 w-6 shrink-0 accent-[#ff7a00]" />
          <span className="min-w-0 flex-1 text-lg font-semibold leading-tight">{d.nom}</span>
          {d.secret && <span className="shrink-0 rounded-full border border-braise/40 px-2 text-sm font-bold text-braise">sensible</span>}
        </label>
      ))}
    </div>
  )
}

const Champ = ({ id, label, aide, ...p }) => (
  <div className="mb-3">
    <label htmlFor={id} className="mb-1 block text-base font-bold uppercase tracking-wider text-white/55">{label}</label>
    <input id={id} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl text-white placeholder:text-white/30" {...p} />
    {aide && <p className="mt-1 text-base text-white/50">{aide}</p>}
  </div>
)

// Une invitation créée : le code, et le moyen de l'envoyer
function InvitationPrete({ nom, bar, code, tel, onFermer }) {
  const [copie, setCopie] = useState(false)
  const texte = messageInvitation({ nom, bar, code })
  const copier = async () => { try { await navigator.clipboard.writeText(texte); setCopie(true) } catch { setCopie(false) } }
  return (
    <>
      <p className="text-lg text-white/75">Invitation prête pour <b>{nom}</b>. Envoie-lui ce code : il choisit son e-mail et son mot de passe, puis arrive dans ton bar avec les droits que tu as choisis.</p>
      <div className="my-4 rounded-2xl border border-braise/40 bg-braise/10 p-4 text-center">
        <div className="text-base font-bold uppercase tracking-widest text-braise">Code d'invitation</div>
        <div className="chiffres mt-1 text-[26px] font-bold tracking-[0.12em]" data-testid="code-invitation">{formaterCode(code)}</div>
        <div className="mt-1 text-base text-white/55">Valable 7 jours, une seule fois</div>
      </div>
      <a href={lienWhatsApp(tel, texte)} target="_blank" rel="noopener noreferrer" className="btn-braise brille flex min-h-12 w-full items-center justify-center rounded-2xl text-[15px] font-bold active:scale-[0.97]">Envoyer sur WhatsApp</a>
      <Bouton variante="neutre" className="mt-2" onClick={copier}>{copie ? 'Message copié ✓' : 'Copier le message'}</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Terminé</Bouton>
    </>
  )
}

function NouveauCompte({ eid, bar, existants = [], onFermer, onCree }) {
  const [nom, setNom] = useState('')
  const [role, setRole] = useState(ROLES_UTILISATEUR[1].libelle)
  const [libelle, setLibelle] = useState('')
  // Il y a déjà un caissier : le nouveau caissier a SA caisse (il ne voit que les serveurs qu'on lui attribue)
  const autreCaissier = existants.some((l) => /^caissi/i.test(String(l || '').trim()))
  const droitsDe = (l) => { const d = ROLES_UTILISATEUR.find((r) => r.libelle === l).droits; return l === 'Caissier' && autreCaissier ? [...d, 'sa_caisse', 'tiroir'] : d }
  const [droits, setDroits] = useState(() => droitsDe(ROLES_UTILISATEUR[1].libelle))
  const [perso, setPerso] = useState(false)
  const [tel, setTel] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [code, setCode] = useState(null)
  const choisirRole = (l) => { setRole(l); setDroits(droitsDe(l)) }
  // « Caissier » : on propose « Caissier 1 », « Caissier 2 »... (modifiable) pour que chaque caissier ait son nom de poste
  const numerote = role === 'Caissier'
  const [intitule, setIntitule] = useState(() => prochainIntitule('Caissier', existants))
  const libelleFinal = role === 'Autre' ? (libelle.trim() || 'Autre') : numerote ? (intitule.trim() || 'Caissier') : role

  const creer = async () => {
    setOccupe(true); setErreur(null)
    try {
      const r = await client.rpc('inviter', { p_etablissement: eid, p_nom: nom.trim(), p_libelle: libelleFinal, p_droits: droits, p_email: '', p_telephone: tel.trim() })
      if (r.error) { setErreur(erreurLisible(r.error)); return }
      setCode(r.data); onCree()
    } catch (e) { setErreur(erreurLisible(e)) } finally { setOccupe(false) }
  }

  return (
    <Feuille titre={code ? 'Invitation prête' : 'Nouveau compte'} onFermer={onFermer}>
      {code ? <InvitationPrete nom={nom.trim()} bar={bar} code={code} tel={tel} onFermer={onFermer} /> : (
        <form onSubmit={(e) => { e.preventDefault(); creer() }}>
          <Champ id="cu-nom" label="Prénom" placeholder="Ex : Awa" maxLength={30} autoComplete="off" required value={nom} onChange={(e) => setNom(e.target.value)} />
          <div className="mb-3">
            <label htmlFor="cu-role" className="mb-1 block text-base font-bold uppercase tracking-wider text-white/55">Rôle</label>
            <select id="cu-role" value={role} onChange={(e) => choisirRole(e.target.value)} className="h-12 w-full rounded-2xl border-2 border-white/15 bg-[#1e1e1e] px-3 text-xl text-white">
              {ROLES_UTILISATEUR.map((r) => <option key={r.libelle} value={r.libelle}>{r.libelle}</option>)}
            </select>
            <p className="mt-1 text-base text-white/50">Les droits d'accès par défaut de ce rôle sont appliqués. Tu peux les changer ci-dessous.</p>
          </div>
          {numerote && <Champ id="cu-intitule" label="Poste (pour les distinguer)" maxLength={40} placeholder="Ex : Caissier 2" value={intitule} onChange={(e) => setIntitule(e.target.value)} aide="Dans un grand bar : Caissier 1, Caissier 2, Caissier 3..." />}
          {numerote && autreCaissier && <p className="-mt-1 mb-3 rounded-xl border border-braise/40 bg-braise/10 p-3 text-base text-white/80">Il y a déjà un caissier. Celui-ci aura sa propre caisse (il la compte et la clôture lui-même) : il verra tous les serveurs, mais seulement ses propres prises et son propre argent. Pour que le premier caissier ait lui aussi sa caisse, ouvre son compte et coche « Ne voit que ses propres prises et sa propre caisse ».</p>}
          {role === 'Autre' && <Champ id="cu-libelle" label="Nom du rôle" placeholder="Ex : Comptable" value={libelle} onChange={(e) => setLibelle(e.target.value)} />}
          <Champ id="cu-tel" label="Téléphone WhatsApp (facultatif)" type="tel" inputMode="tel" autoComplete="off" placeholder="01 97 20 19 09" value={tel} onChange={(e) => setTel(e.target.value)} aide="Pour envoyer l'invitation directement. Bénin : 10 chiffres, avec le 01 devant." />
          <div className="mb-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3">
            <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
              <span className="text-xl font-bold">Personnaliser les droits d'accès</span>
              <input type="checkbox" role="switch" checked={perso} onChange={(e) => setPerso(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#ff7a00]" aria-label="Personnaliser les droits d'accès" />
            </label>
            {perso && <div className="mt-2 border-t border-white/10 pt-2"><ListeDroits valeur={droits} onChange={setDroits} /></div>}
            {!perso && <p className="mt-1 text-base text-white/55">{droits.length} droit{droits.length > 1 ? 's' : ''} : {DROITS.filter((d) => droits.includes(d.cle)).map((d) => d.nom.split(',')[0].split(' (')[0]).join(', ') || 'aucun'}.</p>}
          </div>
          {erreur && <p role="alert" className="mb-2 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
          <Bouton type="submit" brille disabled={occupe || nom.trim().length < 1 || droits.length === 0}>Créer l'invitation</Bouton>
          <Bouton type="button" variante="fantome" className="mt-2" onClick={onFermer}>Annuler</Bouton>
        </form>
      )}
    </Feuille>
  )
}

function FicheCompte({ eid, c, onFermer, onChange }) {
  const [libelle, setLibelle] = useState(c.libelle)
  const [droits, setDroits] = useState(c.droits)
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState(null)
  const enregistrer = async (actif) => {
    setOccupe(true); setErreur(null)
    try {
      const r = await client.rpc('definir_acces', { p_etablissement: eid, p_utilisateur: c.utilisateur, p_libelle: libelle.trim() || c.libelle, p_droits: droits, p_actif: actif })
      if (r.error) { setErreur(erreurLisible(r.error)); return }
      onChange(); onFermer()
    } catch (e) { setErreur(erreurLisible(e)) } finally { setOccupe(false) }
  }
  return (
    <Feuille titre={c.nom || identifiantLisible(c.email)} onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/60">{identifiantLisible(c.email)}</p>
      <Champ id="cu-fiche-libelle" label="Rôle" value={libelle} maxLength={40} onChange={(e) => setLibelle(e.target.value)} />
      <div className="mb-2 text-base font-bold uppercase tracking-wider text-white/55">Ce qu'il peut voir et faire</div>
      <ListeDroits valeur={droits} onChange={setDroits} />
      {erreur && <p role="alert" className="mt-2 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}
      <Bouton className="mt-3" disabled={occupe || droits.length === 0} onClick={() => enregistrer(c.actif)}>Enregistrer</Bouton>
      {c.actif
        ? <Bouton variante="fantome" className="mt-2" disabled={occupe} onClick={() => enregistrer(false)}>Suspendre l'accès</Bouton>
        : <Bouton variante="neutre" className="mt-2" disabled={occupe} onClick={() => enregistrer(true)}>Rétablir l'accès</Bouton>}
      <p className="mt-2 text-base text-white/50">Suspendre coupe l'accès tout de suite. Rien n'est effacé : tu peux rétablir quand tu veux.</p>
    </Feuille>
  )
}

export default function Comptes({ allerA }) {
  const { nuage } = useStore()
  const eid = nuage.bar?.etablissementId
  const nomBar = nuage.bar?.nom || ''
  const [comptes, setComptes] = useState(null)
  const [invitations, setInvitations] = useState([])
  const [erreur, setErreur] = useState(null)
  const [feuille, setFeuille] = useState(null) // 'nouveau' | { fiche }
  const [renvoi, setRenvoi] = useState(null)

  const lire = useCallback(async () => {
    if (!client || !eid) return
    try {
      const c = await client.rpc('liste_comptes', { p_etablissement: eid })
      if (c.error) { setErreur(erreurLisible(c.error)); return }
      setComptes(c.data || [])
      const i = await client.from('invitation').select('id, code, nom, libelle, telephone, expire_le, utilisee_par, annulee, cree_le').eq('etablissement_id', eid).is('utilisee_par', null).eq('annulee', false).order('cree_le', { ascending: false })
      setInvitations((i.data || []).filter((x) => new Date(x.expire_le) > new Date()))
      setErreur(null)
    } catch (e) { setErreur(erreurLisible(e)) }
  }, [eid])
  useEffect(() => { lire() }, [lire])

  const annuler = async (id) => { const r = await client.rpc('annuler_invitation', { p_id: id }); if (r.error) setErreur(erreurLisible(r.error)); lire() }

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre col-etroite">
      <Retour onClick={() => allerA('reglages')} label="Paramètres" />
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Comptes utilisateurs</h1>
      <p className="mt-1 text-lg text-white/65">Les personnes qui utilisent l'app avec leur propre compte : gérant, caissier... Toi seul gères les accès. Les serveurs n'ont pas de compte : ils restent dans Équipe.</p>

      <Bouton brille className="mt-4" onClick={() => setFeuille('nouveau')}>+ Nouveau compte</Bouton>
      {erreur && <p role="alert" className="mt-3 text-lg font-semibold text-[#ff7b7b]">{erreur}</p>}

      <h2 className="mb-2 mt-6 text-2xl font-bold tracking-tight">Comptes</h2>
      <div className="flex flex-col gap-2" data-testid="comptes-liste">
        {comptes === null && !erreur && <p className="text-lg text-white/60">Lecture…</p>}
        {(comptes || []).map((c) => c.role === 'gerant' ? (
          <div key={c.utilisateur} className="carte !rounded-2xl !p-3">
            <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-xl font-bold">{identifiantLisible(c.email)}</span><span className="shrink-0 rounded-full border border-argent/40 bg-argent/15 px-2 text-sm font-bold text-argent">Promoteur</span></div>
            <div className="text-lg text-white/60">Tous les droits, toujours</div>
          </div>
        ) : (
          <button key={c.utilisateur} onClick={() => setFeuille({ fiche: c })} className={`carte cliquable flex w-full items-center justify-between gap-3 !rounded-2xl !p-3 text-left ${c.actif ? '' : 'opacity-60'}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xl font-bold">{c.nom || identifiantLisible(c.email)}</span>
              <span className="block truncate text-lg text-white/60">{c.libelle} · {identifiantLisible(c.email)}</span>
            </span>
            <span className={`shrink-0 rounded-full border px-2 text-sm font-bold ${c.actif ? 'border-argent/40 bg-argent/15 text-argent' : 'border-alerte/50 bg-alerte/15 text-[#ff7b7b]'}`}>{c.actif ? 'Actif' : 'Suspendu'}</span>
          </button>
        ))}
        {comptes && comptes.filter((c) => c.role !== 'gerant').length === 0 && <p className="text-lg text-white/60">Aucun compte invité pour l'instant.</p>}
      </div>

      {invitations.length > 0 && (
        <>
          <h2 className="mb-2 mt-6 text-2xl font-bold tracking-tight">Invitations en attente</h2>
          <div className="flex flex-col gap-2" data-testid="invitations-liste">
            {invitations.map((i) => (
              <div key={i.id} className="carte !rounded-2xl !p-3">
                <div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-xl font-bold">{i.nom}</span><span className="shrink-0 text-base text-white/50">{i.libelle}</span></div>
                <div className="chiffres text-lg tracking-wider text-braise">{formaterCode(i.code)}</div>
                <div className="mt-2 flex gap-2">
                  <button onClick={() => setRenvoi(i)} className="btn-verre min-h-11 flex-1 rounded-xl text-lg font-semibold active:scale-95">Renvoyer</button>
                  <button onClick={() => annuler(i.id)} className="min-h-11 rounded-xl px-4 text-lg font-semibold text-[#ff7b7b] active:scale-95">Annuler</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {feuille === 'nouveau' && <NouveauCompte eid={eid} bar={nomBar} existants={[...(comptes || []).map((c) => c.libelle), ...invitations.map((i) => i.libelle)]} onFermer={() => setFeuille(null)} onCree={lire} />}
      {feuille?.fiche && <FicheCompte eid={eid} c={feuille.fiche} onFermer={() => setFeuille(null)} onChange={lire} />}
      {renvoi && (
        <Feuille titre="Renvoyer l'invitation" onFermer={() => setRenvoi(null)}>
          <InvitationPrete nom={renvoi.nom} bar={nomBar} code={renvoi.code} tel={renvoi.telephone} onFermer={() => setRenvoi(null)} />
        </Feuille>
      )}
    </div>
  )
}
