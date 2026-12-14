// Code d'ouverture donné par le fondateur (par WhatsApp) : 12 caractères, écrits avec ou sans tirets, majuscules ou non.
// Rend le code propre (12 caractères en majuscules) ou '' s'il n'a pas la bonne forme.
export const codeOuverture = (saisie) => {
  const c = String(saisie ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return c.length === 12 ? c : ''
}
// « 1A2B3C4D5E6F » -> « 1A2B-3C4D-5E6F » (pour le montrer et l'envoyer)
export const codeLisible = (c) => String(c ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1-')
