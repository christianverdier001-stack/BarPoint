// Ce que la console demande à la base. Tout passe par des fonctions « admin_ » qui refusent quiconque n'est pas le fondateur.
import { client } from '../donnees/clientSupabase.js'

const appeler = async (nom, args) => {
  const { data, error } = await client.rpc(nom, args)
  if (error) throw new Error(error.message || 'erreur')
  return data
}
export const chargerTout = async () => {
  const [bars, invitations, journal] = await Promise.all([appeler('admin_bars'), appeler('admin_invitations'), appeler('admin_journal', { p_limite: 200 })])
  return { bars: bars || [], invitations: invitations || [], journal: journal || [] }
}
export const changerStatut = (bar, statut, motif = '') => appeler('admin_changer_statut', { p_bar: bar, p_statut: statut, p_motif: motif })
export const changerPlan = (bar, plan) => appeler('admin_changer_plan', { p_bar: bar, p_plan: plan })
export const prolongerEssai = (bar, jours) => appeler('admin_prolonger_essai', { p_bar: bar, p_jours: jours })
export const supprimerBar = (bar) => appeler('admin_supprimer_bar', { p_bar: bar })
export const deconnecter = async () => { try { await client.auth.signOut({ scope: 'local' }) } catch { /* la marque est effacée à l'événement de sortie */ } }
