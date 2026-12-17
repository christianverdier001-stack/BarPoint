// La logique « BarPoint est déjà installée » (src/appInstallee.js), sans navigateur : genre d'appareil, pause, détection Android,
// signalement à la base (une fois par jour), lecture, « je ne l'ai plus ».
const mem = new Map()
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }
const M = await import('./src/appInstallee.js').catch(() => import('../src/appInstallee.js')) // copié à côté par lancer.sh, sinon depuis le projet
const res = []
const T = (id, titre, attendu, observe, ok) => { res.push(ok); console.log(`${ok ? 'OK  ' : 'ECHEC'} ${id} ${titre}`); if (!ok) console.log(`      attendu : ${attendu}\n      observé : ${observe}`) }

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1'
const AND = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36'
const PC = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'
const p = (ua, plat = '', tact = 0) => M.plateforme(ua, plat, tact)
T('AP1', 'Le genre d’appareil : iPhone = ios, Android = android, ordinateur = pc', 'ios android pc', `${p(IOS)} ${p(AND)} ${p(PC)}`, p(IOS) === 'ios' && p(AND) === 'android' && p(PC) === 'pc')
T('AP2', 'Un iPad récent (qui se présente comme un Mac tactile) = ios ; un vrai Mac = pc', 'ios pc', `${p(PC, 'MacIntel', 5)} ${p(PC, 'MacIntel', 0)}`, p(PC, 'MacIntel', 5) === 'ios' && p(PC, 'MacIntel', 0) === 'pc')

const nav = (retour) => ({ getInstalledRelatedApps: typeof retour === 'function' ? retour : async () => retour })
T('AP3', 'Android : le navigateur dit que l’app web est installée', 'true', String(await M.installeeSelonNavigateur(nav([{ platform: 'webapp', url: 'x' }]))), (await M.installeeSelonNavigateur(nav([{ platform: 'webapp', url: 'x' }]))) === true)
T('AP4', 'Android : liste vide = pas installée ; une appli d’un autre genre ne compte pas', 'false false', `${await M.installeeSelonNavigateur(nav([]))} ${await M.installeeSelonNavigateur(nav([{ platform: 'play', id: 'a' }]))}`, !(await M.installeeSelonNavigateur(nav([]))) && !(await M.installeeSelonNavigateur(nav([{ platform: 'play', id: 'a' }]))))
T('AP5', 'Navigateur sans cette fonction (Safari) ou qui plante : false, jamais d’erreur', 'false false', `${await M.installeeSelonNavigateur({})} ${await M.installeeSelonNavigateur(nav(async () => { throw new Error('non') }))}`, !(await M.installeeSelonNavigateur({})) && !(await M.installeeSelonNavigateur(nav(async () => { throw new Error('non') }))))

const faux = (reponses = {}) => { const appels = []; return { appels, rpc: async (nom, args) => { appels.push([nom, args]); return reponses[nom] ?? { data: null, error: null } } } }
let c = faux()
const J = 86400000, T0 = Date.UTC(2026, 11, 20, 10, 0)
T('AP6', 'L’app installée s’ouvre : elle le signale à la base avec le genre d’appareil', 'signaler_app_installee ios', JSON.stringify(c.appels), (await M.signalerOuverture(c, 'u1', 'ios', T0)) === true && c.appels[0]?.[0] === 'signaler_app_installee' && c.appels[0][1].p_plateforme === 'ios')
await M.signalerOuverture(c, 'u1', 'ios', T0 + 3600000)
T('AP7', 'Une deuxième ouverture dans la journée ne refait pas d’appel', '1 appel', String(c.appels.length), c.appels.length === 1)
await M.signalerOuverture(c, 'u1', 'ios', T0 + J + 1000)
T('AP8', 'Le lendemain : nouvel appel', '2 appels', String(c.appels.length), c.appels.length === 2)
await M.signalerOuverture(c, 'u2', 'ios', T0 + J + 2000)
T('AP9', 'Un autre compte sur le même téléphone signale aussi', '3 appels', String(c.appels.length), c.appels.length === 3)
const ko = faux({ signaler_app_installee: { data: null, error: { message: 'x' } } })
await M.signalerOuverture(ko, 'u3', 'ios', T0)
await M.signalerOuverture(ko, 'u3', 'ios', T0 + 1000)
T('AP10', 'Si la base refuse (ou ne connaît pas la fonction), on réessaie la prochaine fois et rien ne plante', '2 appels', String(ko.appels.length), ko.appels.length === 2)
T('AP11', 'Sans compte connecté ou sans base : aucun appel, aucune erreur', 'false false', `${await M.signalerOuverture(faux(), '', 'ios')} ${await M.signalerOuverture(null, 'u1', 'ios')}`, !(await M.signalerOuverture(faux(), '', 'ios')) && !(await M.signalerOuverture(null, 'u1', 'ios')))
T('AP12', 'Connue selon le compte : la base répond vrai', 'true', String(await M.installeeSelonCompte(faux({ app_installee_connue: { data: true, error: null } }), 'u1', 'ios')), (await M.installeeSelonCompte(faux({ app_installee_connue: { data: true, error: null } }), 'u1', 'ios')) === true)
T('AP13', 'Réponse fausse, erreur ou base sans cette fonction : on ne dit rien', 'false false false', `${await M.installeeSelonCompte(faux({ app_installee_connue: { data: false, error: null } }), 'u1', 'ios')} ${await M.installeeSelonCompte(faux({ app_installee_connue: { data: null, error: { message: 'x' } } }), 'u1', 'ios')} ${await M.installeeSelonCompte(null, 'u1', 'ios')}`, !(await M.installeeSelonCompte(faux({ app_installee_connue: { data: false, error: null } }), 'u1', 'ios')) && !(await M.installeeSelonCompte(faux({ app_installee_connue: { data: null, error: { message: 'x' } } }), 'u1', 'ios')) && !(await M.installeeSelonCompte(null, 'u1', 'ios')))
const cr = { rpc: async () => { throw new TypeError('Failed to fetch') } }
T('AP14', 'Réseau coupé : pas de bandeau, pas d’erreur', 'false', String(await M.installeeSelonCompte(cr, 'u1', 'ios')), (await M.installeeSelonCompte(cr, 'u1', 'ios')) === false)

M.mettreEnPause(T0)
T('AP15', '« Compris » : pas de bandeau pendant 3 jours, puis il revient', 'pause à J+2, plus à J+4', `${M.faitPause(T0 + 2 * J)} ${M.faitPause(T0 + 4 * J)}`, M.faitPause(T0 + 2 * J) === true && M.faitPause(T0 + 4 * J) === false)
const o = faux()
await M.signalerOuverture(o, 'u9', 'ios', T0)
await M.oublier(o, 'u9', 'ios')
await M.signalerOuverture(o, 'u9', 'ios', T0 + 1000)
T('AP16', '« Je ne l’ai plus » : la base efface, et si l’app est rouverte le jour même elle se resignale', 'signaler, oublier, signaler', o.appels.map((a) => a[0]).join(', '), o.appels.map((a) => a[0]).join(', ') === 'signaler_app_installee, oublier_app_installee, signaler_app_installee')
console.log(`\nRÉSUMÉ app-installee : ${res.filter(Boolean).length} conformes / ${res.length}`)
process.exit(res.every(Boolean) ? 0 : 1)
