// Ce que la console demande à la base. Tout passe par des fonctions « admin_ » qui refusent quiconque n'est pas le fondateur.
import { client } from '../donnees/clientSupabase.js'

const appeler = async (nom, args) => {
  const { data, error } = await client.rpc(nom, args)
  if (error) throw new Error(error.message || 'erreur')
  return data
}
export const chargerTout = async () => {
  const [bars, invitations, journal, doublons] = await Promise.all([
    appeler('admin_bars'), appeler('admin_invitations'), appeler('admin_journal', { p_limite: 200 }),
    appeler('admin_doublons').catch(() => []), // les doublons sont un plus : s'ils manquent, la console marche comme avant
  ])
  const codes = await appeler('admin_codes_ouverture').catch(() => []) // un plus : s'il manque, le reste de la console marche
  const parBar = new Map((doublons || []).map((d) => [d.etablissement_id, d]))
  return { bars: (bars || []).map((b) => (parBar.has(b.id) ? { ...b, doublons: parBar.get(b.id).raisons || [], doublons_lies: parBar.get(b.id).lies || 0 } : b)), invitations: invitations || [], journal: journal || [], codes: codes || [] }
}
export const changerStatut = (bar, statut, motif = '') => appeler('admin_changer_statut', { p_bar: bar, p_statut: statut, p_motif: motif })
export const prolongerEssai = (bar, jours) => appeler('admin_prolonger_essai', { p_bar: bar, p_jours: jours })
export const activerAbonnement = (bar, mois, note = '') => appeler('admin_activer_abonnement', { p_bar: bar, p_mois: mois, p_note: note })
export const remettreMotDePasse = (bar, mdp) => appeler('admin_remettre_mot_de_passe', { p_bar: bar, p_mdp: mdp })
export const creerCode = (note = '') => appeler('admin_creer_code_ouverture', { p_note: note })
export const annulerCode = (code) => appeler('admin_annuler_code_ouverture', { p_code: code })
export const supprimerBar = (bar) => appeler('admin_supprimer_bar', { p_bar: bar })
export const deconnecter = async () => { try { await client.auth.signOut({ scope: 'local' }) } catch { /* la marque est effacée à l'événement de sortie */ } }
