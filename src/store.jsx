// L'interface et les données se parlent ici, et seulement ici.
//   règles et calculs : src/domaine/   (purs, sans React ni stockage)
//   où vivent les données : src/donnees/   (depot.js = le téléphone ; nuage.js = la base Supabase + la file d'attente)
// Les écrans importent toujours depuis ce fichier (useStore, joursArchive...) : ils ne changent pas.
//
// Deux modes :
//   LOCAL (par défaut) : démo + bar gardé dans le téléphone. Rien ne sort du téléphone.
//   NUAGE (un bar choisi dans « Compte et synchronisation ») : chaque geste est appliqué tout de suite sur le téléphone,
//     gardé dans une file, puis envoyé à la base dans l'ordre. L'état affiché est recalé sur la base à l'ouverture,
//     au retour du réseau, au retour sur l'app et après un refus.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { calculer, estRestreint, vueCaisse, prenomPropre, maintenant, etatDepart, nouvelId, detecter, peutRecevoir, ajouterNotifs, SEUIL_DEPENSE_DEFAUT } from './domaine/index.js'
import { depot } from './donnees/depot.js'
import { client } from './donnees/clientSupabase.js'
import { enDemoVisite } from './deconnexion.js'
import { creerNuage, lireConfig, ecrireConfig, avecEcran, marquerCarteVide } from './donnees/nuage.js'
import { raisonLisible } from './donnees/depotSupabase.js'
import { copierSiDue } from './donnees/copiesAuto.js'
import { lireNotifs, ecrireNotifs } from './donnees/notifs.js'
import { signaler, viderFile } from './donnees/push.js'

export * from './domaine/index.js'
export const testerStockage = () => depot.tester()
export { nuageDisponible } from './donnees/clientSupabase.js'

const Ctx = createContext(null)
export const useStore = () => useContext(Ctx)

// Ce que le compte connecté a le droit de voir et de faire. Démo, bar du téléphone, promoteur : tout.
// Un compte invité : seulement ses droits (et jamais les « comptes utilisateurs »).
export function useDroits() {
  const { nuage } = useContext(Ctx)
  const prenom = prenomPropre(nuage.session?.user?.user_metadata?.prenom)
  const a = nuage.actif ? nuage.acces : null
  // Premier chargement d'un bar en ligne, sans droits gardés sur ce téléphone : on ne sait pas encore qui on est.
  // Dans le doute on ne montre rien de sensible (quelques instants), puis la base répond.
  const inconnu = nuage.actif && !a && nuage.lecture?.phase === 'demarrage'
  const invite = (!!a && a.role === 'utilisateur') || inconnu
  const droits = invite ? (a?.droits || []) : null
  return {
    invite,
    prenom, // écrit à la création du compte ('' si le compte n'en a pas)
    promoteur: !invite,
    serveur: !!a && a.role === 'serveur', // un serveur qui encaisse lui-même garde l'argent : il le remettra
    restreint: estRestreint(a), // un caissier qui ne voit que ses serveurs (plusieurs caissiers dans le bar)
    monId: nuage.session?.user?.id || '', // mon compte : c'est lui qui est écrit sur les serveurs que le promoteur m'attribue
    libelle: a?.libelle || '',
    // Le titre affiché sur l'accueil : Promoteur, Gérant, Caissier… (rien pour la démo ou un bar gardé sur le téléphone)
    titre: !nuage.actif || !a ? '' : a.role === 'gerant' ? 'Promoteur' : a.role === 'serveur' ? 'Serveur' : (a.libelle || 'Utilisateur'),
    suspendu: !!a && a.actif === false,
    peut: (cle) => !invite || droits.includes(cle),
  }
}

// Ces gestes remplaceraient tout l'état du téléphone : sans sens pour un bar qui vit dans la base.
const INTERDITS_NUAGE = new Set(['COMMENCER_REEL', 'REMETTRE_DEMO', 'EFFACER_DEMO', 'RESTAURER'])
// Une journée ne se clôture / ne recommence pas tant que des lignes n'ont pas atteint la base (F7)
const BARRES_PAR_LA_FILE = new Set(['CLOTURER', 'NOUVELLE_JOURNEE'])
const SYNC_VIDE = { nbEnAttente: 0, enCours: false, horsLigne: false, connexionRequise: false, stockageOk: true, refus: [], derniere: null, essais: 0 }

export function StoreProvider({ children }) {
  // Le bar du nuage choisi sur ce téléphone, s'il y en a un (et seulement si l'app a été construite avec la connexion Supabase)
  const config = useRef(undefined)
  if (config.current === undefined) config.current = client && !enDemoVisite() ? lireConfig(localStorage) : null
  const cfg = config.current
  const surSync = useRef(() => {})
  const nuage = useRef(null)
  if (cfg && !nuage.current) {
    nuage.current = creerNuage({ client, etablissementId: cfg.etablissementId, nom: cfg.nom, stockage: localStorage, surChangement: (e) => surSync.current(e) })
  }
  const N = nuage.current
  const aCopie = useRef(N ? !!N.lireCopie() : false)

  const [etat, setEtat] = useState(() => {
    if (N) return N.depart()
    if (enDemoVisite()) return { ...(depot.chargerDemo()?.etat || etatDepart()), intro: false, reel: false } // « Voir la démo » : jamais le bar du téléphone
    const s = depot.charger()
    if (s) return s.etat
    return depot.chargerDemo()?.etat || etatDepart() // pas de vrai bar : la démo là où on l'avait laissée
  })
  const ref = useRef(etat)
  useEffect(() => { if (N) depot.effacerDemo() }, [N]) // un bar avec compte est ouvert sur ce téléphone : la démo gardée n'a plus lieu d'être
  // Le nom du bar change (geste NOM_BAR) : la mémoire du téléphone (config « barpoint-nuage ») doit suivre,
  // sinon « Compte et synchronisation » et un démarrage sans copie resteraient sur l'ancien nom.
  const nomGarde = useRef(cfg?.nom || '')
  useEffect(() => {
    if (!N || !cfg || !etat.reel) return
    const nom = etat.nomBar || ''
    if (!nom || nom === nomGarde.current) return
    nomGarde.current = nom
    ecrireConfig(localStorage, { etablissementId: cfg.etablissementId, nom })
  }, [etat.nomBar, etat.reel, N, cfg])
  const [tick, setTick] = useState(0)
  const [sauvegarde, setSauvegarde] = useState({ ok: true, heure: null })
  const [sync, setSync] = useState(N ? N.sync.etat() : SYNC_VIDE)
  // phase : 'demarrage' (première lecture), 'a_jour', 'copie' (on travaille sur la copie du téléphone, la base n'a pas répondu), 'refuse' (pas le droit de lire ce bar)
  const [lecture, setLecture] = useState({ phase: N ? 'demarrage' : 'local', erreur: null, le: null })
  const [session, setSession] = useState(undefined) // undefined : on ne sait pas encore ; null : pas connecté
  const [acces, setAcces] = useState(() => (N ? N.lireAcces() : null)) // { role, nom, libelle, droits, actif } ; null = pas encore su
  const [abo, setAbo] = useState(() => (N ? N.lireAbo() : null)) // { statut, essaiFin, abonnementFin, abonnementMois } : essai | actif | suspendu | resilie ; null = pas su (le bar reste utilisable)
  surSync.current = setSync
  // Notifications : la liste gardée sur ce téléphone, et ce qui vient d'arriver (bandeau en haut de l'écran, quelques secondes)
  const eidNotif = cfg?.etablissementId || 'local'
  const [notifs, setNotifs] = useState(() => lireNotifs(eidNotif))
  const notifsRef = useRef(notifs)
  const prevNotif = useRef(null)
  const sautNotif = useRef(false)
  const derniereLecture = useRef(0)
  const droitsNotif = useRef({ peut: () => true, promoteur: true })

  const changer = useCallback((e) => { ref.current = e; setEtat(e) }, [])
  {
    // les droits de ce compte, comme useDroits (inconnu au démarrage = restreint)
    const invite = !!N && (acces?.role === 'utilisateur' || (!acces && lecture.phase === 'demarrage'))
    droitsNotif.current = { peut: (c) => !invite || (acces?.droits || []).includes(c), promoteur: !invite }
  }

  // ---- Relire la base et se remettre d'accord ----
  const recaler = useCallback(async () => {
    if (!N) return { ok: false, erreur: 'pas_de_nuage' }
    const r = await N.recaler()
    if (r.ok) {
      const e = avecEcran(r.etat, ref.current)
      // Premier chargement, ou retour après une longue absence : ce qui a changé entre-temps n'est pas « nouveau » (pas de notification en rafale)
      sautNotif.current = !(derniereLecture.current && Date.now() - derniereLecture.current < 15 * 60 * 1000)
      derniereLecture.current = Date.now()
      changer(e)
      N.ecrireCopie(e)
      if (r.acces) { setAcces(r.acces); N.ecrireAcces(r.acces) }
      if (r.statutBar) { const a = { statut: r.statutBar, essaiFin: r.essaiFin || null, abonnementFin: r.abonnementFin || null, abonnementMois: Number.isInteger(r.abonnementMois) ? r.abonnementMois : null }; setAbo(a); N.ecrireAbo(a) }
      setLecture({ phase: 'a_jour', erreur: null, le: Date.now() })
    } else {
      const bloque = /bar_introuvable|lecture_reservee_au_gerant/.test(r.erreur)
      setLecture((x) => ({ phase: bloque ? 'refuse' : x.phase === 'demarrage' ? 'copie' : x.phase === 'a_jour' ? 'copie' : x.phase, erreur: r.erreur, le: x.le }))
    }
    return r
  }, [N, changer])

  // Qui est connecté ? (suivi dès que l'app a la synchro, même avant d'avoir choisi un bar)
  // Avec un bar du nuage ouvert : à la connexion on renvoie ce qui attend et on relit la base.
  useEffect(() => {
    if (!client) return
    let vivant = true
    client.auth.getSession().then(({ data }) => {
      if (!vivant) return
      setSession(data.session || null)
      if (!N) return
      if (data.session) { N.sync.reprendre(); recaler() } else setLecture((x) => ({ ...x, phase: 'copie', erreur: 'non_connecte' }))
    }).catch(() => { if (vivant) { setSession(null); if (N) setLecture((x) => ({ ...x, phase: 'copie', erreur: 'non_connecte' })) } })
    const { data: abo } = client.auth.onAuthStateChange((evt, s) => {
      if (!vivant) return
      setSession(s || null)
      if (N && (evt === 'SIGNED_IN' || evt === 'TOKEN_REFRESHED')) setTimeout(() => { N.sync.reprendre(); recaler() }, 0)
    })
    return () => { vivant = false; abo.subscription.unsubscribe() }
  }, [N, recaler])

  // Retour du réseau / retour sur l'app : on renvoie ce qui attend et on relit
  useEffect(() => {
    if (!N) return
    const reveil = () => { N.sync.reprendre(); recaler() }
    const visible = () => { if (document.visibilityState === 'visible') reveil() }
    window.addEventListener('online', reveil)
    document.addEventListener('visibilitychange', visible)
    return () => { window.removeEventListener('online', reveil); document.removeEventListener('visibilitychange', visible); N.sync.arreter() }
  }, [N, recaler])

  // La base a refusé une ligne : on le dit, et on se remet d'accord avec elle
  const nbRefus = useRef(sync.refus.length)
  useEffect(() => {
    if (sync.refus.length > nbRefus.current) {
      const dernier = sync.refus[sync.refus.length - 1]
      dispatchRef.current({ type: 'TOAST', texte: `La base a refusé une action : ${dernier.texte || raisonLisible(dernier.raison)}`, ton: 'erreur' })
      recaler()
    }
    nbRefus.current = sync.refus.length
  }, [sync.refus, recaler])

  // ---- Garder une copie dans le téléphone ----
  const ecrire = useCallback(() => {
    const e = ref.current
    try {
      if (N) { if (!N.ecrireCopie(e)) throw new Error('copie') } else if (e.reel) depot.enregistrer(e)
      else { // la démo est gardée à part, sauf sur la page d'accueil (rien n'a encore été touché) ; un refus du téléphone ne gêne pas une démo
        if (!e.intro) { try { depot.enregistrerDemo(e) } catch { /* rien */ } }
        return
      }
      setSauvegarde({ ok: true, heure: Date.now() })
    } catch {
      setSauvegarde((x) => ({ ...x, ok: false }))
    }
  }, [N])
  // Un battement toutes les 30 s : fait vivre les écrans qui montrent l'heure (aucune clôture automatique).
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30000)
    return () => clearInterval(t)
  }, [])

  // Copie automatique du téléphone (bar local seulement : un bar en ligne est déjà gardé par le serveur).
  // Vérifiée à l'ouverture, toutes les minutes et au retour sur l'app ; elle ne fait rien tant que ce n'est pas l'heure.
  useEffect(() => {
    if (N) return
    const faire = () => { if (ref.current.reel) copierSiDue(ref.current) }
    faire()
    const t = setInterval(faire, 60000)
    const visible = () => { if (document.visibilityState === 'visible') faire() }
    document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visible) }
  }, [N])

  // La façade : c'est ici, et nulle part ailleurs, qu'un geste reçoit son identifiant unique et sa date.
  // Un écran qui veut pouvoir réessayer le même geste garde l'objet action et le renvoie tel quel (même opId : une seule opération).
  const dispatchRef = useRef(null)
  const moi = useRef({ restreint: false, compte: false, id: '', nom: '' }) // qui je suis (mis à jour à chaque rendu, lu quand un geste part)
  const dispatch = useCallback((a) => {
    if (['PRISE', 'ENCAISSER_COMMANDE', 'REMISE', 'CLOTURER'].includes(a.type) && !a.auto) {
      try { navigator.vibrate?.(25) } catch { /* rien */ }
    }
    let geste = a.opId && a.le ? a : { ...a, opId: a.opId || nouvelId(), le: a.le || Date.now() }
    // Plusieurs caissiers : ce qu'un caissier restreint fait sur sa caisse (fond, comptage, mouvement, clôture) est écrit pour SA caisse
    if (moi.current.restreint && /^CAISSE_(FOND|MOUVEMENT|ANNULER|COMPTER|CLOTURER)$/.test(geste.type)) {
      if (!moi.current.id) { dispatchRef.current({ type: 'TOAST', texte: 'Reconnecte-toi pour utiliser ta caisse.', ton: 'erreur' }); return false }
      geste = { ...geste, caisse: moi.current.id }
    }
    // un caissier restreint : ses prises et ses encaissements sont à lui, et l'argent encaissé en espèces entre dans SA caisse
    if (moi.current.restreint && moi.current.id && ['PRISE', 'ENCAISSER_COMMANDE', 'ENCAISSER_TABLE'].includes(geste.type) && typeof geste.caisse !== 'string') geste = { ...geste, caisse: moi.current.id, caisseNom: moi.current.nom }
    // un gérant (sans caisse à lui) : on signe ses prises et ses encaissements, sans toucher à sa caisse
    else if (moi.current.compte && moi.current.id && ['PRISE', 'ENCAISSER_COMMANDE', 'ENCAISSER_TABLE'].includes(geste.type) && typeof geste.par !== 'string') geste = { ...geste, par: moi.current.id, caisseNom: moi.current.nom }
    let accepte = true // rendu à l'écran : false = le geste n'a pas été fait (il voit alors un message à la place)
    if (N && INTERDITS_NUAGE.has(geste.type)) {
      geste = { type: 'TOAST', texte: 'Ce bar est synchronisé : cette action n’existe pas ici.', ton: 'erreur' }; accepte = false
    } else if (N && BARRES_PAR_LA_FILE.has(geste.type) && geste.auto !== 'coupure') {
      const p = N.peutCloturer()
      if (!p.ok) { geste = { type: 'TOAST', texte: p.raison, ton: 'erreur' }; accepte = false }
    } else if (geste.type === 'REMETTRE_DEMO') {
      if (ref.current.reel) depot.effacer() // (depuis la démo, rien d'un vrai bar n'est touché)
      depot.effacerDemo()
    } else if (geste.type === 'EFFACER_DEMO') {
      if (!ref.current.reel) depot.effacerDemo()
    } else if (geste.type === 'COMMENCER_REEL') {
      depot.effacerDemo() // le vrai bar remplace la démo
    }
    const avant = ref.current
    const apres = depot.executer(avant, geste)
    if (apres !== avant) changer(apres)
    if (N) N.garder(avant, apres, geste)
    return accepte
  }, [N, changer])
  dispatchRef.current = dispatch

  // le vrai bar est gardé quelques instants après chaque changement, et tout de suite quand on quitte la page
  const premierePasse = useRef(true)
  useEffect(() => {
    if (premierePasse.current) { premierePasse.current = false; return }
    if (N && !etat.reel) return
    const t = setTimeout(ecrire, 400)
    return () => clearTimeout(t)
  }, [etat, ecrire, N])
  useEffect(() => {
    const quitter = () => ecrire()
    window.addEventListener('pagehide', quitter)
    document.addEventListener('visibilitychange', quitter)
    return () => { window.removeEventListener('pagehide', quitter); document.removeEventListener('visibilitychange', quitter) }
  }, [ecrire])

  useEffect(() => {
    if (!etat.toast) return
    const t = setTimeout(() => dispatch({ type: 'FERMER_TOAST' }), 2800)
    return () => clearTimeout(t)
  }, [etat.toast, dispatch])

  useEffect(() => {
    if (!etat.succes) return
    const t = setTimeout(() => dispatch({ type: 'FERMER_SUCCES' }), 2400)
    return () => clearTimeout(t)
  }, [etat.succes, dispatch])

  // Plusieurs caissiers : un caissier « restreint » ne voit du bar que ses serveurs (écrans, chiffres, notifications).
  // Sans compte connu, on ne montre aucun serveur plutôt que tous. Les gestes, eux, partent toujours de l'état complet.
  const restreint = !!N && estRestreint(acces)
  const monId = session?.user?.id || ''
  moi.current = { restreint, compte: !!N && !restreint && acces?.role === 'utilisateur', id: monId, nom: [acces?.libelle, prenomPropre(session?.user?.user_metadata?.prenom)].filter(Boolean).join(' · ') }
  const etatVu = useMemo(() => (restreint ? vueCaisse(etat, monId || '-') : etat), [etat, restreint, monId])
  const calc = useMemo(() => {
    void tick // les promos horaires se recalculent avec l'heure
    return calculer(etatVu, maintenant())
  }, [etatVu, tick])

  // Notifications : on compare chaque nouvel état au précédent. Seul un CHANGEMENT sonne (stock qui passe sous le seuil, grosse dépense...).
  // Chaque événement est signalé aux autres téléphones du bar (push) ; ce téléphone n'affiche que ce que son compte a le droit de voir.
  useEffect(() => {
    const p = prevNotif.current
    prevNotif.current = { etat: etatVu, calc }
    if (!p || !etatVu.reel || lecture.phase === 'demarrage') return
    if (sautNotif.current) { sautNotif.current = false; return }
    const trouvees = detecter({ avant: p.etat, apres: etatVu, calcAvant: p.calc, calcApres: calc, seuilDepense: etatVu.reglages?.seuilDepense ?? SEUIL_DEPENSE_DEFAUT })
    if (!trouvees.length) return
    if (N && session) trouvees.forEach((n) => signaler(cfg.etablissementId, n))
    const visibles = trouvees.filter((n) => peutRecevoir(n.type, droitsNotif.current.peut, droitsNotif.current.promoteur))
    if (!visibles.length) return
    const r = ajouterNotifs(notifsRef.current, visibles, Date.now())
    if (!r.ajoutees.length) return
    notifsRef.current = r.liste
    setNotifs(r.liste)
    ecrireNotifs(eidNotif, r.liste)
  }, [calc]) // eslint-disable-line react-hooks/exhaustive-deps
  // au retour du réseau, on renvoie les notifications qui n'avaient pas pu partir
  useEffect(() => {
    if (!N) return
    const f = () => viderFile()
    f()
    window.addEventListener('online', f)
    return () => window.removeEventListener('online', f)
  }, [N])
  const notifications = useMemo(() => {
    const garder = (l) => { notifsRef.current = l; setNotifs(l); ecrireNotifs(eidNotif, l) }
    return {
      liste: notifs,
      nonLues: notifs.filter((n) => !n.lue).length,
      marquerLue: (id) => garder(notifsRef.current.map((n) => (n.id === id ? { ...n, lue: true } : n))),
      marquerLues: () => garder(notifsRef.current.map((n) => ({ ...n, lue: true }))),
      effacer: () => garder([]),
    }
  }, [notifs, eidNotif])

  // Tout ce que l'écran « Compte et synchronisation » et la pastille de l'en-tête ont besoin de savoir
  const nuageInfo = useMemo(() => ({
    disponible: !!client,                 // l'app a-t-elle été construite avec la connexion ?
    actif: !!N,                           // ce téléphone ouvre-t-il un bar du nuage ?
    bar: cfg && { ...cfg, nom: etat.nomBar || cfg.nom }, // le nom suit l'état (geste NOM_BAR), pas celui noté à l'ouverture
    aCopie: aCopie.current,
    session,                              // undefined | null | { user: { email } }
    lecture,
    sync,
    acces,                                // les droits de ce compte dans ce bar (null : promoteur ou pas encore su)
    statutBar: abo?.statut || null,       // le statut du bar décidé par BarPoint : suspendu et résilié = lecture seule
    essaiFin: abo?.essaiFin || null,      // la fin de la période gratuite (statut « essai »)
    abonnementFin: abo?.abonnementFin || null, // la fin de l'abonnement payé (statut « actif » avec une date)
    abonnementMois: Number.isInteger(abo?.abonnementMois) ? abo.abonnementMois : null, // la durée du dernier abonnement activé (0 = à vie)
    recaler,
    effacerRefus: () => N?.sync.effacerRefus(),
    // Choisir le bar à ouvrir (ou null pour revenir au mode local) : la page se recharge pour tout remettre à plat
    // carteVide : un bar qui vient d'être créé (sa carte est vide : on ne montre pas la carte d'exemple en attendant la lecture)
    choisirBar(c) {
      if (c?.carteVide) marquerCarteVide(localStorage, c.etablissementId)
      const cfg = c ? { etablissementId: c.etablissementId, nom: c.nom } : c
      if (ecrireConfig(localStorage, cfg)) window.location.reload(); else return false
    },
  }), [N, cfg, etat.nomBar, session, lecture, sync, recaler, acces, abo])

  const value = useMemo(() => ({ etat: etatVu, calc, dispatch, sauvegarde, nuage: nuageInfo, notifications }), [etatVu, calc, dispatch, sauvegarde, nuageInfo, notifications])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
