// Quel écran demande quel droit (comptes utilisateurs). Le promoteur, la démo et le bar du téléphone ont tous les droits.
// Une liste = un seul de ces droits suffit. (« produits » : avec le droit « caisse », la carte se lit, sans pouvoir la modifier.) Un écran absent d'ici est ouvert à tous les comptes du bar.
export const ECRAN_DROIT = {
  caisse: ['caisse'], equipe: ['caisse', 'equipe'], serveur: ['caisse', 'equipe'], stock: ['stock'], point: ['point'],
  depenses: ['benefice'], rapports: ['benefice'], historique: ['benefice'],
  produits: ['carte', 'caisse'], promotions: ['carte'], charges: ['charges'], ardoise: ['ardoise'], personnel: ['personnel'],
  fournisseurs: ['fournisseurs'], momo: ['momo'], caissegerant: ['tiroir'],
}
// Réservés au promoteur : les comptes invités n'y vont jamais
export const ECRANS_PROMOTEUR = ['sauvegarde', 'comptes']
export const ecranAutorise = (ecran, peut, promoteur) => {
  if (ECRANS_PROMOTEUR.includes(ecran)) return promoteur
  const d = ECRAN_DROIT[ecran]
  return !d || d.some((c) => peut(c))
}
