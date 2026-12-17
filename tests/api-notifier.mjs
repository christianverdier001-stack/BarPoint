// /api/notifier : validation, droits (délégués à la base), envoi, abonnements morts. La base et le service de push sont simulés ;
// la bibliothèque web-push, elle, est la vraie (chiffrement du message et signature VAPID vérifiés).
import { readFileSync, writeFileSync } from 'node:fs'
import { createECDH, randomBytes } from 'node:crypto'
import { traiter, verifier } from '../api/_notifier.js'
import handler from '../api/notifier.js'
import { TYPES_NOTIF } from '../src/domaine/notifications.js'
import wp from 'web-push'

const res = []
const T = (id, titre, attendu, observe, ok) => { res.push({ id, titre, attendu, observe, ok: !!ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${id} ${titre}\n      attendu : ${attendu}\n      observé : ${observe}`) }
const cles = wp.generateVAPIDKeys()
const ENV = { VAPID_PRIVATE_KEY: cles.privateKey, VITE_VAPID_PUBLIC_KEY: cles.publicKey, VITE_SUPABASE_URL: 'https://base.exemple.test', VITE_SUPABASE_KEY: 'cle-publique' }
const BAR = '3f2b8c1e-9a4d-4e6f-8b1c-0d2e3f4a5b6c'
const ok = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) })
const ko = (status, texte) => ({ ok: false, status, json: async () => ({ message: texte }), text: async () => JSON.stringify({ message: texte }) })
const demande = { etablissement: BAR, type: 'stock_bas', cle: 'stock_bas:castel', objet: 'Castel', montant: '6 bouteilles' }
const SUBS = [{ endpoint: 'https://push.exemple.test/a', p256dh: 'p1', auth: 'a1' }, { endpoint: 'https://push.exemple.test/b', p256dh: 'p2', auth: 'a2' }]
const faux = (reponses) => { const appels = []; const f = async (url, init) => { appels.push({ url, init }); const r = reponses[url.split('/rpc/')[1]]; return typeof r === 'function' ? r(init) : r }; f.appels = appels; return f }

{
  const r = await traiter({ corps: demande, jeton: 'jeton', env: {}, fetchFn: faux({}) })
  T('A1', 'Pas configuré (clés VAPID absentes) : 501, rien n\'est tenté', '501 push_non_configure', `${r.statut} ${r.corps.raison}`, r.statut === 501 && r.corps.raison === 'push_non_configure')
  const r2 = await traiter({ corps: demande, jeton: '', env: ENV, fetchFn: faux({}) })
  T('A2', 'Sans jeton de connexion : 401', '401', String(r2.statut), r2.statut === 401)
}
{
  const f = faux({ destinataires_push: ok(SUBS) })
  const mauvais = [
    ['identifiant de bar', { ...demande, etablissement: 'pas-un-uuid' }], ['type inconnu', { ...demande, type: 'pirate' }], ['type hérité de l\'objet (__proto__)', { ...demande, type: 'toString' }],
    ['clé trop longue', { ...demande, cle: 'x'.repeat(121) }], ['objet trop long', { ...demande, objet: 'x'.repeat(61) }],
    ['montant texte pour une dépense', { ...demande, type: 'depense_elevee', montant: 'beaucoup' }], ['montant infini', { ...demande, type: 'ecart_caisse', montant: Infinity }],
    ['corps vide', null], ['corps texte', 'bonjour'],
  ]
  const sorties = []
  for (const [nom, c] of mauvais) { const r = await traiter({ corps: c, jeton: 'j', env: ENV, fetchFn: f, envoyer: async () => {} }); sorties.push(`${nom}:${r.statut}`) }
  T('A3', 'Toute demande mal formée est refusée (400) avant d\'appeler la base', 'tout en 400, 0 appel', `${sorties.join(' ')} appels=${f.appels.length}`, sorties.every((s) => s.endsWith(':400')) && f.appels.length === 0)
}
{
  const f = faux({ destinataires_push: ok(SUBS) }); const vus = []
  const r = await traiter({ corps: { ...demande, titre: 'PIRATE : envoie de l\'argent', detail: 'faux' }, jeton: 'MON-JETON', env: ENV, fetchFn: f, envoyer: async (ab, ch) => { vus.push([ab, ch]) } })
  const appel = f.appels[0]
  T('A4a', 'Envoi normal : la base est appelée avec le jeton de la personne et la clé publique', 'Bearer MON-JETON + apikey', `${appel.init.headers.Authorization} / ${appel.init.headers.apikey}`, appel.init.headers.Authorization === 'Bearer MON-JETON' && appel.init.headers.apikey === 'cle-publique' && appel.url.endsWith('/rest/v1/rpc/destinataires_push'))
  T('A4b', 'Un message part vers chaque destinataire', '2 envoyés', `${r.corps.envoyes} / ${vus.length}`, r.statut === 200 && r.corps.envoyes === 2 && vus.length === 2 && vus[0][0].keys.p256dh === 'p1')
  T('A4c', 'Le texte est fabriqué par le serveur : le titre venu du téléphone est ignoré', 'titre = « Castel : stock critique »', vus[0][1].titre, vus[0][1].titre === 'Castel : stock critique' && !/PIRATE/.test(JSON.stringify(vus[0][1])) && vus[0][1].vers[0] === 'stock')
  const body = JSON.parse(appel.init.body)
  T('A4d', 'La base reçoit le bar, le type et la clé', 'bar, stock_bas, stock_bas:castel', JSON.stringify(body), body.p_etablissement === BAR && body.p_type === 'stock_bas' && body.p_cle === 'stock_bas:castel')
}
{
  // l'approvisionnement : le téléphone envoie le produit et ce qui est arrivé ; le texte du message est fabriqué par le serveur
  const f = faux({ destinataires_push: ok(SUBS) }); const vus = []
  const corps = { etablissement: BAR, type: 'approvisionnement', cle: 'approvisionnement:op1.m', objet: 'Béninoise', montant: '2 casiers + 8 bouteilles', titre: 'PIRATE' }
  const r = await traiter({ corps, jeton: 'j', env: ENV, fetchFn: f, envoyer: async (ab, ch) => { vus.push(ch) } })
  T('A4e', 'Approvisionnement : accepté, et le message dit « Stock reçu : Béninoise, 2 casiers + 8 bouteilles » (texte fabriqué par le serveur)', '200 et texte exact', `${r.statut} ${vus[0]?.titre}`, r.statut === 200 && vus[0]?.titre === 'Stock reçu : Béninoise, 2 casiers + 8 bouteilles')
  const multi = await traiter({ corps: { ...corps, cle: 'approvisionnement:op2.m0', objet: '3 produits', montant: '' }, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ok(SUBS) }), envoyer: async (ab, ch) => { vus.push(ch) } })
  T('A4f', 'Livraison de plusieurs produits : « Stock reçu : 3 produits »', '200 et texte', `${multi.statut} ${vus.at(-1)?.titre}`, multi.statut === 200 && vus.at(-1)?.titre === 'Stock reçu : 3 produits')
  const cmd = await traiter({ corps: { etablissement: BAR, type: 'commande_passee', cle: 'commande_passee:c1', objet: 'Béninoise', montant: '5 casiers' }, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ok(SUBS) }), envoyer: async (ab, ch) => { vus.push(ch) } })
  T('A4h', 'Commande passée : « Commande : Béninoise, 5 casiers »', '200 et texte exact', `${cmd.statut} ${vus.at(-1)?.titre}`, cmd.statut === 200 && vus.at(-1)?.titre === 'Commande : Béninoise, 5 casiers')
  const trop = await traiter({ corps: { ...corps, montant: 'x'.repeat(41) }, jeton: 'j', env: ENV, fetchFn: faux({}), envoyer: async () => {} })
  T('A4g', 'Une quantité de plus de 40 caractères est refusée (400)', '400', `${trop.statut}`, trop.statut === 400)
}
{
  const r = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ko(400, 'pas_membre') }), envoyer: async () => {} })
  T('A5', 'La base dit « pas membre » : 403, rien n\'est envoyé', '403 refuse', `${r.statut} ${r.corps.raison}`, r.statut === 403 && r.corps.raison === 'refuse')
  const r2 = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ko(401, 'JWT expired') }), envoyer: async () => {} })
  T('A5b', 'Jeton expiré : 403', '403', String(r2.statut), r2.statut === 403)
}
{
  const f = faux({ destinataires_push: ok(SUBS), oublier_appareils_push: ok(null) })
  const r = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: f, envoyer: async (ab) => { if (ab.endpoint.endsWith('/b')) { const e = new Error('Gone'); e.statusCode = 410; throw e } } })
  const oubli = f.appels.find((a) => a.url.endsWith('/oublier_appareils_push'))
  T('A6', 'Un abonnement mort (410) est signalé à la base pour être oublié', '1 envoyé, 1 mort, oublier(b)', `${r.corps.envoyes}/${r.corps.morts} ${oubli && oubli.init.body}`, r.corps.envoyes === 1 && r.corps.morts === 1 && JSON.parse(oubli.init.body).p_endpoints[0].endsWith('/b'))
}
{
  const f = faux({ destinataires_push: ok([]) }); let n = 0
  const r = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: f, envoyer: async () => { n++ } })
  T('A7', 'Nouvelle déjà envoyée (la base ne rend personne) : rien ne part, 200', '0 destinataire, 0 envoi', `${r.corps.destinataires}/${n}`, r.statut === 200 && r.corps.destinataires === 0 && n === 0)
  const r2 = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: async () => { throw new Error('réseau') }, envoyer: async () => {} })
  T('A8', 'Base injoignable : 502, sans planter', '502', String(r2.statut), r2.statut === 502)
  const r3 = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ok(SUBS), oublier_appareils_push: ok(null) }), envoyer: async () => { const e = new Error('panne'); e.statusCode = 500; throw e } })
  T('A9', 'Panne passagère du service de push (500) : l\'abonnement est gardé, réponse 200', '0 envoyé, 0 mort', `${r3.corps.envoyes}/${r3.corps.morts}`, r3.statut === 200 && r3.corps.envoyes === 0 && r3.corps.morts === 0)
  const r4 = await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_push: ok(Array.from({ length: 150 }, (_, i) => ({ endpoint: `https://p.test/${i}`, p256dh: 'x', auth: 'y' }))) }), envoyer: async () => { n++ } })
  T('A9b', 'Plus de 100 destinataires : on s\'arrête à 100', '100', String(r4.corps.destinataires), r4.corps.destinataires === 100)
}
{
  // la vraie bibliothèque : un faux téléphone avec de vraies clés, le message est chiffré et signé
  const tel = createECDH('prime256v1'); tel.generateKeys()
  const ab = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', keys: { p256dh: tel.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } }
  wp.setVapidDetails('https://bar-poiint.vercel.app', cles.publicKey, cles.privateKey)
  const d = wp.generateRequestDetails(ab, JSON.stringify({ titre: 'x' }), { TTL: 3600, urgency: 'high' })
  T('A10', 'Avec de vraies clés : le message est chiffré (aes128gcm) et signé VAPID', 'Authorization vapid, corps chiffré', `${d.headers['Content-Encoding']} ${String(d.headers.Authorization).slice(0, 12)}… ${d.body.length} octets`, d.headers['Content-Encoding'] === 'aes128gcm' && /^vapid /.test(d.headers.Authorization) && d.body.length > 50 && d.headers.Urgency === 'high')
}
{
  let statut, json
  const rep = { setHeader() {}, status(s) { statut = s; return this }, json(j) { json = j; return this } }
  await handler({ method: 'GET', headers: {} }, rep)
  T('A11', 'Un GET sur /api/notifier est refusé (405)', '405', String(statut), statut === 405)
}
{
  // le téléphone qui signale reçoit aussi : l'API ne demande plus à la base de l'écarter, et ignore l'ancien champ « appareil »
  const f = faux({ destinataires_push: ok([]) })
  const r = await traiter({ corps: { ...demande, appareil: 'https://push.exemple.test/moi' }, jeton: 'j', env: ENV, fetchFn: f, envoyer: async () => {} })
  const corpsBase = JSON.parse(f.appels[0].init.body)
  T('A13', 'Une ancienne app qui envoie encore son adresse : acceptée, mais rien n\u2019est écarté (pas de p_exclure vers la base)', '200, pas de p_exclure', `${r.statut}, ${'p_exclure' in corpsBase}`, r.statut === 200 && !('p_exclure' in corpsBase))
  const g = faux({ destinataires_push: ok([]) })
  await traiter({ corps: demande, jeton: 'j', env: ENV, fetchFn: g, envoyer: async () => {} })
  T('A13b', 'Sans adresse : même appel à la base', 'pas de p_exclure', String('p_exclure' in JSON.parse(g.appels[0].init.body)), !('p_exclure' in JSON.parse(g.appels[0].init.body)))
}
{
  // la définition en vigueur de destinataires_push : celle de la DERNIÈRE migration qui la redéfinit
  const sql = readFileSync(new URL('../supabase/migrations/20261231000500_notifications_push_commande.sql', import.meta.url), 'utf8')
  const types = Object.keys(TYPES_NOTIF)
  const liste = (sql.match(/p_type not in \(([^)]*)\)/) || [, ''])[1]
  const manque = types.filter((t) => !liste.includes(`'${t}'`))
  T('A12', 'Chaque type de notification du domaine est connu de la base', 'aucun type manquant', manque.join(',') || 'aucun', manque.length === 0)
  const promoteurSeul = /and a\.role = 'gerant';/.test(sql) && !/droit_requis|a\.droits/.test(sql.split('return query')[1] || '')
  T('A12b', 'La base ne prévient que le promoteur (rôle « gerant »), sans aucun droit qui ouvrirait la porte à un invité', 'promoteur seul', String(promoteurSeul), promoteurSeul)
}
// ---------- Le test de bout en bout (« Envoyer un test ») : seulement vers les téléphones de la personne qui le demande ----------
{
  const test = { etablissement: BAR, type: 'test' }
  const recus = []
  const f = faux({ destinataires_test: ok(SUBS) })
  const r = await traiter({ corps: test, jeton: 'j', env: ENV, fetchFn: f, envoyer: async (ab, ch) => { recus.push({ ab, ch }) } })
  T('A14', 'Test : la base est interrogée par destinataires_test (jamais destinataires_push), chaque téléphone reçoit « Test BarPoint »', '200, 2 destinataires, 2 envoyés, texte de test', `${r.statut} ${r.corps.destinataires}/${r.corps.envoyes} ${recus[0]?.ch?.titre}`, r.statut === 200 && r.corps.destinataires === 2 && r.corps.envoyes === 2 && recus.every((x) => x.ch.titre === 'Test BarPoint' && x.ch.detail === 'Si tu vois ce message, les notifications fonctionnent parfaitement !') && f.appels.every((a) => /destinataires_test/.test(a.url)))
  const r0 = await traiter({ corps: test, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_test: ok([]) }), envoyer: async () => { throw new Error('ne devrait pas partir') } })
  T('A14b', 'Test sans aucun téléphone inscrit : 200 avec 0 destinataire (l\u2019app dit « pas inscrit »)', '0 / 0', `${r0.corps.destinataires} / ${r0.corps.envoyes}`, r0.statut === 200 && r0.corps.destinataires === 0 && r0.corps.envoyes === 0)
  const re = await traiter({ corps: test, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_test: ok(SUBS) }), envoyer: async () => { throw Object.assign(new Error('boom'), { statusCode: 500 }) } })
  T('A14c', 'Test : le service de push refuse l\u2019envoi : 2 destinataires, 0 envoyé (l\u2019app dit « envoi échoué »)', '2 / 0', `${re.corps.destinataires} / ${re.corps.envoyes}`, re.statut === 200 && re.corps.destinataires === 2 && re.corps.envoyes === 0)
  const rm = await traiter({ corps: test, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_test: ok([SUBS[0]]), oublier_appareils_push: ok(null) }), envoyer: async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }) } })
  T('A14d', 'Test : un abonnement mort (410) est compté et oublié', '1 mort', String(rm.corps.morts), rm.corps.morts === 1)
  const rj = await traiter({ corps: test, jeton: '', env: ENV, fetchFn: faux({}) })
  const rx = await traiter({ corps: test, jeton: 'j', env: ENV, fetchFn: faux({ destinataires_test: ko(403, 'pas_membre') }) })
  const rb = await traiter({ corps: { etablissement: 'pas-un-uuid', type: 'test' }, jeton: 'j', env: ENV, fetchFn: faux({}) })
  T('A14e', 'Test : sans jeton 401, pas membre du bar 403, identifiant de bar faux 400', '401 403 400', `${rj.statut} ${rx.statut} ${rb.statut}`, rj.statut === 401 && rx.statut === 403 && rb.statut === 400)
}
// Le service worker : tout le message dans le titre, texte vide, pour que « from BarPoint » (ajouté par iOS) soit tout en bas
{
  const vm = await import('node:vm')
  const montres = []
  let ecoute
  const self = { addEventListener: (n, f) => { if (n === 'push') ecoute = f }, registration: { showNotification: (t, o) => { montres.push({ t, o }); return Promise.resolve() } }, location: { origin: 'https://x' } }
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, caches: {}, URL, Request, Response, fetch: () => {}, Promise })
  const pousser = (charge) => ecoute({ data: { json: () => charge }, waitUntil: () => {} })
  pousser({ titre: 'Katia a payé', detail: '12 100 FCFA en espèces, remis au caissier.', cle: 'k', vers: ['equipe'] })
  pousser({ titre: 'Test BarPoint', detail: 'Si tu vois ce message, les notifications fonctionnent parfaitement !', cle: 't', vers: [] })
  pousser({ titre: 'Écart de caisse', detail: 'Il manque 3 000 FCFA dans le tiroir.', cle: 'e', vers: [] })
  pousser({ titre: 'Seul' , cle: 's' })
  T('A15', 'Service worker : tout le message est dans le titre et le texte reste vide (« from BarPoint » finit donc tout en bas)', 'titre complet, body vide, 4 notifications',
    JSON.stringify(montres.map((m) => [m.t, m.o.body])),
    montres.length === 4 && montres.every((m) => m.o.body === '') && montres[0].t === 'Katia a payé. 12 100 FCFA en espèces, remis au caissier.' && montres[1].t.startsWith('Test BarPoint. Si tu vois ce message') && montres[2].t === 'Écart de caisse. Il manque 3 000 FCFA dans le tiroir.' && montres[3].t === 'Seul')
}
console.log('\nRÉSUMÉ api-notifier :', res.filter((r) => r.ok).length, 'conformes /', res.length)
try { writeFileSync(new URL('./resultat-api-notifier.json', import.meta.url), JSON.stringify(res, null, 1)) } catch { /* rien */ }
process.exit(res.every((r) => r.ok) ? 0 : 1)
