// Dépôt Supabase (PostgreSQL) : le journal d'opérations d'un bar, relu et rejoué.
//
// ÉTAT : écrit et testé contre un client SIMULÉ branché sur un vrai PostgreSQL local (tests/base-adapter.mjs).
// PAS testé contre un vrai projet Supabase, ni avec la vraie bibliothèque @supabase/supabase-js, ni avec la vraie
// authentification. PAS branché dans l'application (voir docs/phase2-rapport.md).
//
// Le « client » reçu doit avoir la forme de supabase-js (seulement ces appels sont utilisés) :
//   client.from(table).select(colonnes).eq(col, val).order(col, { ascending }).range(a, b)   -> { data, error }
//   client.from(table).select(colonnes).eq(col, val).maybeSingle()                          -> { data, error }
//   client.from(table).insert(ligne)                                                         -> { error }
//   client.rpc(nom, args)                                                                    -> { data, error }
// Il n'est pas importé ici : l'application n'embarque pas supabase-js tant que rien n'est branché.
import { etatVide, rejouer, reducteur, versOperation } from '../domaine/index.js'

// Supabase (PostgREST) ne rend jamais plus de 1000 lignes par requête : on lit le journal page par page.
export const TAILLE_PAGE = 1000

// Ce que dit la base, traduit pour le gérant
export const RAISONS = {
  reserve_au_gerant: 'Cette action est réservée au gérant.',
  pas_membre: 'Ce compte n’a pas accès à ce bar.',
  non_authentifie: 'Tu n’es pas connecté.',
  compte_avec_email: 'Ce compte a déjà une adresse e-mail.',
  email_invalide: 'Cette adresse e-mail n’est pas valide.',
  non_lie: 'Ce compte n’a pas d’adresse e-mail ajoutée.',
  code_requis: 'Pour créer un bar, il faut un code de création. Demande-le sur WhatsApp.',
  code_inconnu: 'Ce code n’existe pas. Relis-le bien, ou demande-en un nouveau.',
  code_annule: 'Ce code a été annulé. Demande-en un nouveau.',
  code_utilise: 'Ce code a déjà été utilisé. Demande-en un nouveau.',
  code_expire: 'Ce code est trop ancien. Demande-en un nouveau.',
  numero_pris: 'Ce numéro est déjà utilisé par un autre compte.',
  email_deja_utilise: 'Cette adresse e-mail est déjà prise par un autre compte.',
  mot_de_passe_invalide: 'Le mot de passe doit faire au moins 6 caractères.',
  soiree_cloturee: 'La journée est clôturée : elle ne bouge plus. Pour la corriger, ouvre une correction.',
  deja_cloturee: 'La journée est déjà clôturée.',
  un_seul_bar: 'Ce compte a déjà son bar. Un compte = un bar. Pour un autre bar, il faut un autre compte (et un autre abonnement).',
  nom_invalide: 'Le nom du bar doit faire entre 2 et 80 caractères.',
  type_invalide: 'Le type du bar est trop long.',
  correction_impossible: 'Il n’y a pas de journée clôturée à corriger.',
  pas_de_correction: 'Aucune correction n’est ouverte.',
  type_inconnu: 'Cette action n’est pas reconnue par la base.',
  lecture_reservee_au_gerant: 'Ce compte ne peut pas ouvrir ce bar sur cet appareil.',
  droit_manquant: 'Tu n’as pas le droit de faire cette action. Demande au promoteur du bar.',
  reserve_au_promoteur: 'Seul le promoteur du bar peut faire cela.',
  droit_inconnu: 'Un droit demandé n’existe pas.',
  libelle_invalide: 'Le rôle doit faire entre 1 et 40 caractères.',
  trop_d_invitations: 'Trop d’invitations en attente : annule-en ou attends qu’elles soient utilisées.',
  trop_de_comptes: 'Ce bar a atteint la limite de comptes (25).',
  invitation_inconnue: 'Ce code n’existe pas. Vérifie-le avec la personne qui te l’a donné.',
  invitation_annulee: 'Cette invitation a été annulée par le promoteur.',
  invitation_utilisee: 'Ce code a déjà servi.',
  invitation_expiree: 'Ce code a expiré (7 jours). Demande-en un nouveau.',
  invitation_autre_adresse: 'Cette invitation est prévue pour une autre adresse e-mail.',
  deja_membre: 'Ce compte fait déjà partie de ce bar.',
  compte_introuvable: 'Ce compte est introuvable.',
  bar_sans_soiree: 'Ce bar n’est pas prêt côté base.',
  immuable: 'Les opérations enregistrées ne se modifient pas et ne s’effacent pas.',
}
// « permission denied for table … » : la requête est partie sans compte connecté (ancienne version de l'app : l'action a été jetée). Un message de bar, pas de base de données.
const SANS_COMPTE = 'Envoyée alors que l’app n’était plus connectée à ton compte : cette action n’est pas arrivée dans la base. Refais-la.'
export const raisonLisible = (raison) => RAISONS[raison] || (/permission denied for/i.test(String(raison)) ? SANS_COMPTE : `La base a refusé : ${raison}`)

export function creerDepotSupabase({ client, etablissementId }) {
  if (!client || !etablissementId) throw new Error('creerDepotSupabase : client et etablissementId sont obligatoires')
  return {
    nom: 'supabase',
    reseau: true,

    // Appliquer un geste sur l'appareil, tout de suite (l'état local est mis à jour sans attendre la base).
    // Rend le nouvel état et, si le geste doit être gardé, la ligne à envoyer (sinon null).
    appliquer(avant, geste) {
      const apres = reducteur(avant, geste)
      return { apres, operation: versOperation(avant, apres, geste) }
    },

    // Relit tout le journal du bar, page par page, et le rejoue : c'est l'état de référence.
    // Sert au démarrage, au rechargement de la page, à un deuxième téléphone, et à se remettre d'accord après un refus.
    async charger() {
      const bar = await client.from('etablissement').select('id, nom, type').eq('id', etablissementId).maybeSingle()
      if (bar.error) throw new Error(`lecture du bar impossible : ${bar.error.message}`)
      if (!bar.data) throw new Error('bar_introuvable')   // inexistant, ou pas membre : la base ne fait pas la différence
      // Un membre qui n'est pas gérant voit la fiche du bar mais PAS le journal : sans ce contrôle, il recevrait un bar « vide »
      // et croirait que tout a disparu. L'état de la journée n'est lisible que par le gérant : c'est notre sonde.
      const droit = await client.from('etat_soiree').select('cloture').eq('etablissement_id', etablissementId).maybeSingle()
      if (droit.error) throw new Error(`lecture du bar impossible : ${droit.error.message}`)
      if (!droit.data) throw new Error('lecture_reservee_au_gerant')
      // Ce que CE compte a le droit de faire : promoteur (role 'gerant') ou compte invité avec ses droits. Gardé aussi hors ligne.
      const s = await client.auth.getSession()
      const uid = s.data?.session?.user?.id
      const mon = uid ? await client.from('adhesion').select('role, nom, libelle, droits, actif').eq('etablissement_id', etablissementId).eq('utilisateur', uid).maybeSingle() : null
      const acces = mon?.data ? { role: mon.data.role, nom: mon.data.nom, libelle: mon.data.libelle, droits: mon.data.droits || [], actif: mon.data.actif } : null
      // Le statut du bar (essai, actif, suspendu, résilié) et la fin de sa période gratuite. Lus à part : une base pas encore à jour
      // ou une erreur ne doit jamais empêcher d'ouvrir le bar.
      let statutBar = null, essaiFin = null, abonnementFin = null, abonnementMois = null
      try {
        // avec la fin et la durée d'abonnement ; si la base n'a pas encore ces colonnes, on relit sans elles (le bar s'ouvre dans tous les cas)
        let st = await client.from('etablissement').select('statut, essai_fin, abonnement_fin, abonnement_mois').eq('id', etablissementId).maybeSingle()
        if (st.error) st = await client.from('etablissement').select('statut, essai_fin, abonnement_fin').eq('id', etablissementId).maybeSingle()
        if (st.error) st = await client.from('etablissement').select('statut, essai_fin').eq('id', etablissementId).maybeSingle()
        if (!st.error && st.data?.statut) { statutBar = st.data.statut; essaiFin = st.data.essai_fin || null; abonnementFin = st.data.abonnement_fin || null; abonnementMois = Number.isInteger(st.data.abonnement_mois) ? st.data.abonnement_mois : null }
      } catch { /* inconnu : le bar reste utilisable */ }
      const lignes = []
      let pages = 0
      for (let debut = 0; ; debut += TAILLE_PAGE) {
        const page = await client.from('operation').select('id, type, charge, saisi_le, seq').eq('etablissement_id', etablissementId).order('seq', { ascending: true }).range(debut, debut + TAILLE_PAGE - 1)
        if (page.error) throw new Error(`lecture du journal impossible : ${page.error.message}`)
        pages++
        lignes.push(...page.data)
        if (page.data.length < TAILLE_PAGE) break
      }
      // Un bar créé depuis la carte vide démarre sans produit ; les autres gardent leur carte de départ (leur journal en dépend).
      // Colonne pas encore là (base pas à jour) : on lit comme avant.
      let carteVide = false
      try { const cv = await client.from('etablissement').select('carte_vide').eq('id', etablissementId).maybeSingle(); carteVide = !cv.error && cv.data?.carte_vide === true } catch { /* ancienne base */ }
      const etat = rejouer(etatVide(bar.data.nom, { carteVide }), lignes)
      return { etat, nbOperations: lignes.length, pages, acces, statutBar, essaiFin, abonnementFin, abonnementMois, carteVide }
    },

    // Envoie UNE ligne. Réponses possibles :
    //   enregistree        la base l'a gardée
    //   deja_enregistree   elle l'avait déjà (renvoi, ou autre téléphone) : rien n'est ajouté, c'est un succès
    //   refusee            la base refuse, avec la raison (droit, journée clôturée...) : il faut recharger l'état de la base
    //   injoignable        pas de réponse de la base (réseau) : rien ne dit si c'est passé ; on peut renvoyer la même ligne sans risque de doublon
    async envoyer(ligne) {
      let r
      try {
        // Pas de compte connecté (session perdue, déconnexion depuis un autre téléphone) : on n'envoie pas en visiteur, on attend la reconnexion.
        const session = client.auth?.getSession ? (await client.auth.getSession())?.data?.session : true
        if (!session) return { statut: 'refusee', raison: 'non_authentifie', code: 'PGRST301', texte: raisonLisible('non_authentifie') }
        r = await client.from('operation').insert({ id: ligne.id, etablissement_id: etablissementId, type: ligne.type, charge: ligne.charge, saisi_le: ligne.saisi_le })
      } catch (e) {
        return { statut: 'injoignable', raison: String(e?.message || e) }
      }
      if (!r || !r.error) return { statut: 'enregistree' }
      const { code, message } = r.error
      if (message === 'deja_enregistree' || code === '23505') return { statut: 'deja_enregistree' }
      if (!code) return { statut: 'injoignable', raison: message }
      return { statut: 'refusee', raison: message, code, texte: raisonLisible(message) }
    },

    // Créer un bar (on en devient le gérant). Rend l'identifiant du bar.
    async creerEtablissement(nom, type = '') {
      const r = await client.rpc('creer_etablissement', { p_nom: nom, p_type: type })
      if (r.error) throw new Error(r.error.message)
      return r.data
    },
  }
}
