// Un compte avec un numéro de téléphone, sans e-mail.
// Le numéro devient, en interne, une adresse que personne ne peut recevoir (`2290197201909@tel.barpoint.invalid`) : la base la voit comme
// n'importe quel compte, mot de passe compris. Le numéro n'est PAS vérifié par SMS (service payant) : ce qui le protège, c'est le mot de passe.
// Le jour où la personne ajoute une vraie adresse e-mail (Paramètres), elle devient l'identifiant du compte et sert à récupérer le mot de passe.
// ATTENTION : ce domaine ne doit JAMAIS changer, les comptes déjà créés le portent.
export const DOMAINE_TEL = 'tel.barpoint.invalid'

// Les pays proposés (Afrique de l'Ouest d'abord). garde0 : le 0 du début fait partie du numéro (sinon on l'enlève : 0803... et 803... sont le même numéro)
export const PAYS = [
  { code: '229', nom: 'Bénin', drapeau: '🇧🇯' },
  { code: '228', nom: 'Togo', drapeau: '🇹🇬' },
  { code: '234', nom: 'Nigeria', drapeau: '🇳🇬' },
  { code: '226', nom: 'Burkina Faso', drapeau: '🇧🇫' },
  { code: '227', nom: 'Niger', drapeau: '🇳🇪' },
  { code: '225', nom: 'Côte d’Ivoire', drapeau: '🇨🇮', garde0: true },
  { code: '233', nom: 'Ghana', drapeau: '🇬🇭' },
  { code: '221', nom: 'Sénégal', drapeau: '🇸🇳' },
  { code: '223', nom: 'Mali', drapeau: '🇲🇱' },
  { code: '237', nom: 'Cameroun', drapeau: '🇨🇲' },
  { code: '33', nom: 'France', drapeau: '🇫🇷' },
]

const chiffres = (s) => String(s ?? '').replace(/\D/g, '')

// Lit un numéro tapé : { ok, complet (indicatif + numéro, que des chiffres), national } ou { ok: false, erreur }.
// Bénin : 10 chiffres, toujours précédés de 01 (depuis novembre 2024). Un ancien numéro à 8 chiffres reçoit son 01.
export function lireTelephone(codePays, saisie) {
  const pays = PAYS.find((p) => p.code === String(codePays)) || PAYS[0]
  const brut = String(saisie ?? '').trim()
  if (!brut) return { ok: false, erreur: 'vide' }
  let n = chiffres(brut)
  // collé avec l'indicatif (+229 ... ou 00229 ...) : on l'enlève s'il est celui du pays choisi
  if (/^(\+|00)/.test(brut)) {
    const sans = brut.startsWith('+') ? n : n.replace(/^00/, '')
    if (!sans.startsWith(pays.code)) return { ok: false, erreur: 'pays' }
    n = sans.slice(pays.code.length)
  }
  if (pays.code === '229') {
    if (n.length === 8) n = `01${n}`
    if (!/^01\d{8}$/.test(n)) return { ok: false, erreur: 'format_benin' }
  } else {
    if (!pays.garde0) n = n.replace(/^0+/, '')
    if (n.length < 7 || n.length > 11) return { ok: false, erreur: 'longueur' }
  }
  return { ok: true, complet: `${pays.code}${n}`, national: n, pays }
}

export const MESSAGES_TEL = {
  vide: 'Écris ton numéro de téléphone.',
  pays: 'Ce numéro ne commence pas par l’indicatif du pays choisi. Change le pays, ou écris le numéro sans l’indicatif.',
  format_benin: 'Numéro béninois : 10 chiffres, toujours précédés de 01 (par exemple 01 97 20 19 09).',
  longueur: 'Ce numéro n’a pas la bonne longueur.',
}

export const emailDeTelephone = (complet) => `${chiffres(complet)}@${DOMAINE_TEL}`
export const estEmailTelephone = (email) => new RegExp(`^\\d{8,16}@${DOMAINE_TEL.replace(/\./g, '\\.')}$`, 'i').test(String(email ?? '').trim())

// « +229 01 97 20 19 09 » (par paires), ou l'adresse e-mail telle quelle
export function telephoneLisible(email) {
  const c = chiffres(String(email ?? '').split('@')[0])
  const pays = [...PAYS].sort((a, b) => b.code.length - a.code.length).find((p) => c.startsWith(p.code))
  const n = pays ? c.slice(pays.code.length) : c
  return `+${pays ? `${pays.code} ` : ''}${n.replace(/(\d{2})(?=\d)/g, '$1 ')}`
}
export const identifiantLisible = (email) => (estEmailTelephone(email) ? telephoneLisible(email) : String(email ?? ''))
