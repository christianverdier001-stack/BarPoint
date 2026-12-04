// Le journal d'opérations : comment un geste devient une ligne gardée, et comment on rejoue les lignes. Pur : pas de réseau.
//
// Une ligne = { id, type, charge, saisi_le }.  id = l'opId du geste (c'est l'anti-doublon), saisi_le = l'heure de l'appareil (ISO),
// charge = tout le reste du geste. L'état d'un bar = on rejoue ses lignes, dans l'ordre de la base, dans le même réducteur.
import { reducteur, achange } from './reducteur.js'
import { estGarde } from './droits.js'

// Ce qui vit à l'écran et pas dans le bar : jamais comparé, jamais gardé.
export const CHAMPS_ECRAN = ['panier', 'serveurId', 'table', 'toast', 'seqToast', 'succes', 'attention', 'offre', 'intro', 'derniereCopie']
export const sansEcran = (etat) => { const c = { ...etat }; for (const k of CHAMPS_ECRAN) delete c[k]; return c }

// Le geste qui vient d'être appliqué (avant -> apres) doit-il être gardé ? Si oui, la ligne à envoyer ; sinon null.
// Non gardés : les gestes d'écran, et tout geste qui n'a rien changé (refusé, ou rejoué).
// Une PRISE emporte son panier, son serveur et sa table : à l'écran ils n'étaient que de l'état temporaire.
export function versOperation(avant, apres, geste, { forcer = false } = {}) {
  if (!estGarde(geste.type)) return null
  if (!forcer && !(apres !== avant && achange(avant, apres))) return null
  const { type, opId, le, ...reste } = geste
  const charge = { ...reste }
  if (type === 'PRISE') {
    if (charge.panier === undefined) charge.panier = { ...avant.panier }
    if (charge.serveurId === undefined) charge.serveurId = avant.serveurId
    if (charge.table === undefined) charge.table = avant.table ?? ''
  }
  return { id: opId, type, charge: JSON.parse(JSON.stringify(charge)), saisi_le: new Date(le).toISOString() }
}

// Une ligne relue de la base -> le geste d'origine
export const depuisOperation = (ligne) => ({ ...ligne.charge, type: ligne.type, opId: ligne.id, le: new Date(ligne.saisi_le).getTime() })

// L'état d'un bar = on rejoue ses lignes (déjà dans l'ordre de la base) à partir de l'état de départ
export const rejouer = (etatInitial, lignes) => lignes.reduce((e, l) => reducteur(e, depuisOperation(l)), etatInitial)
