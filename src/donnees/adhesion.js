// Lignes de la table « adhesion » : un promoteur voit tous les membres de son bar (règle d'accès de la base).
// Une même barre peut donc revenir plusieurs fois. On regroupe par bar pour savoir à quels bars un compte a accès.
export function barsUniques(data) {
  const uniques = new Map()
  for (const x of (data || []).filter((y) => y.etablissement)) {
    const b = x.etablissement
    const deja = uniques.get(b.id)
    // Pour un même bar, on garde la ligne de promoteur si elle existe (elle donne le rôle et le libellé justes).
    if (!deja || (x.role === 'gerant' && deja.role !== 'gerant')) {
      uniques.set(b.id, { id: b.id, nom: b.nom, type: b.type, role: x.role, libelle: x.libelle })
    }
  }
  return [...uniques.values()]
}
