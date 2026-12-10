// Un identifiant au hasard, gardé dans ce navigateur, qui sert à reconnaître un même téléphone qui ouvre plusieurs bars (un seul mois gratuit par personne).
// Ce n'est pas un identifiant secret : il ne donne accès à rien. Il n'est PAS effacé quand on se déconnecte (sinon il ne servirait à rien).
// Tout est protégé : si le stockage est bloqué, ou si la base n'a pas encore la fonction, la création du bar se passe exactement comme avant.
const CLE = 'barpoint-appareil'

const alea = () => {
  try { if (globalThis.crypto?.randomUUID) return `app-${globalThis.crypto.randomUUID()}` } catch { /* repli ci-dessous */ }
  return `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`
}

export function idAppareil() {
  try {
    let id = localStorage.getItem(CLE)
    if (!id || !/^[A-Za-z0-9-]{16,64}$/.test(id)) { id = alea().slice(0, 64); localStorage.setItem(CLE, id) }
    return id
  } catch { return null }
}

// À appeler juste après la création d'un bar. N'échoue jamais, n'attend pas plus de 3 secondes.
export async function signalerAppareil(client, barId) {
  try {
    const id = idAppareil()
    if (!id || !barId || typeof client?.rpc !== 'function') return
    await Promise.race([
      Promise.resolve(client.rpc('enregistrer_appareil', { p_bar: barId, p_appareil: id })).catch(() => null),
      new Promise((ok) => setTimeout(ok, 3000)),
    ])
  } catch { /* sans conséquence : le bar est déjà créé */ }
}
