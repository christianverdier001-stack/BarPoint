// Notifications dans l'app : plus de bandeau en haut de l'écran (l'alerte passe par la notification du téléphone), réglage du seuil de dépense, lien profond (/?aller=...).
// Sur l'app construite SANS connexion Supabase (bar du téléphone) : la partie « téléphone fermé » (push) a ses propres tests (api-notifier, base-notifications).
const { chromium } = require('playwright')
const fs = require('fs')
const URL_APP = process.env.URL_APP || 'http://localhost:8767/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
// La graine a déjà un comptage de stock (−24) qui fait tomber la Béninoise à 5 : elle est donc DÉJÀ sous son seuil, rien ne peut « passer » dessous.
// On le retire pour partir de 29 bouteilles (seuil 24) : vendre 13 bouteilles fait alors vraiment passer le produit sous le seuil.
const graine = (() => {
  const g = JSON.parse(fs.readFileSync(__dirname + '/seed-navigateur.json', 'utf8'))
  g.etat.mouvements = g.etat.mouvements.filter((m) => m.type !== 'comptage')
  g.etat.inventaire = { heure: null, lignes: {} }
  return JSON.stringify(g)
})()
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage()
  const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
  await p.addInitScript((g) => { try { if (!localStorage.getItem('barpoint-sauvegarde') && !sessionStorage.getItem('seeded')) { localStorage.setItem('barpoint-sauvegarde', g); sessionStorage.setItem('seeded', '1') } } catch { /* rien */ } }, graine)
  await p.goto(URL_APP, { waitUntil: 'networkidle' })
  const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) }
  const corps = () => p.locator('body').innerText()
  const menu = async () => { if ((await p.getByTestId('bouton-menu').getAttribute('aria-expanded')) !== 'true') await p.getByTestId('bouton-menu').click(); await p.waitForTimeout(250) }
  const depense = async (nom, montant) => { await menu(); await p.getByText('Dépenses du jour').first().click(); await p.waitForTimeout(300); await p.locator('#nom-depense').fill(nom); await p.locator('#montant-depense').fill(String(montant)); await p.getByRole('button', { name: 'Ajouter dépense' }).click(); await p.waitForTimeout(500) }
  const nbPoint = async () => { const l = p.getByTestId('point-notifs'); return (await l.count()) ? (await l.innerText()).trim() : '0' }

  // ---------- Départ : rien ----------
  T('N-UI1 Le bar s\'ouvre sans aucune notification (pas de bandeau)', (await nbPoint()) === '0' && (await p.getByTestId('bandeau-notif').count()) === 0)
  await menu()
  T('N-UI2 Le menu a une ligne « Notifications »', (await p.getByText('Notifications', { exact: true }).count()) === 1)
  await p.getByText('Notifications', { exact: true }).first().click(); await p.waitForTimeout(300)
  T('N-UI3 L\'écran n\'affiche aucune liste « Reçues »', !/Reçues|Vider la liste/.test(await corps()))
  T('N-UI4 Sans bar en ligne, l\'écran l\'explique au lieu de proposer un réglage impossible', await p.getByTestId('push-hors-ligne').count() === 1 && (await p.getByTestId('push-activer').count()) === 0)
  T('N-UI5 Le seuil de dépense est à 20 000 FCFA par défaut', /20\s?000/.test((await p.getByTestId('seuil-depense').innerText()).replace(/ | /g, ' ')))

  // ---------- Une grosse dépense ----------
  await depense('Groupe électrogène', 25000)
  T('N-UI6 Une dépense de 25 000 F : plus aucun bandeau dans l\'app (l\'alerte passe par la notification du téléphone)', (await p.getByTestId('bandeau-notif').count()) === 0 && /Groupe électrogène/.test(await corps()))
  T('N-UI7 Le bouton menu ne porte aucun point', (await nbPoint()) === '0')

  // ---------- Une petite dépense ----------
  await depense('Glace', 5000)
  T('N-UI10 Une dépense de 5 000 F ne prévient personne', (await p.getByTestId('bandeau-notif').count()) === 0)

  // ---------- Le stock passe sous le seuil ----------
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Caisse' }).click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /Jean/ }).first().click(); await p.waitForTimeout(200)
  const champ = p.locator('#cmd-beninoise'); await champ.fill('13'); await p.waitForTimeout(200)
  await p.getByRole('button', { name: /VALIDER LA PRISE/i }).first().click(); await p.waitForTimeout(700)
  T('N-UI11 Vendre 13 Béninoise (stock sous le seuil) : aucun bandeau non plus', (await p.getByTestId('bandeau-notif').count()) === 0)
  // ---------- Régler le seuil ----------
  await menu(); await p.getByText('Notifications', { exact: true }).first().click(); await p.waitForTimeout(300)
  const seuil = async () => (await p.getByTestId('seuil-depense').innerText()).replace(/ | /g, ' ')
  await p.getByRole('button', { name: 'Moins' }).first().click(); await p.waitForTimeout(150)
  T('N-UI17 « Moins » ramène le seuil à 10 000 FCFA', /^10 000/.test(await seuil()), await seuil())
  await p.getByRole('button', { name: 'Moins' }).first().click(); await p.getByRole('button', { name: 'Moins' }).first().click(); await p.getByRole('button', { name: 'Moins' }).first().click(); await p.waitForTimeout(150)
  T('N-UI18 Tout en bas : « Jamais »', /Jamais/.test(await seuil()), await seuil())
  await p.getByRole('button', { name: 'Plus' }).first().click(); await p.getByRole('button', { name: 'Plus' }).first().click(); await p.waitForTimeout(150)
  T('N-UI19 « Plus » deux fois : 10 000 FCFA', /^10 000/.test(await seuil()), await seuil())
  await depense('Réparation', 12000)
  T('N-UI20 Avec le seuil à 10 000 F, une dépense de 12 000 F ne montre pas de bandeau non plus', (await p.getByTestId('bandeau-notif').count()) === 0)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(400)
  if (await p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).count()) { await p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first().click(); await p.waitForTimeout(300) }
  await menu(); await p.getByText('Notifications', { exact: true }).first().click(); await p.waitForTimeout(300)
  T('N-UI21 Le seuil réglé est gardé après rechargement', /^10 000/.test(await seuil()), await seuil())

  // ---------- Écart de caisse ----------
  await menu(); await p.getByText('Caisse du gérant').first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: 'Compter le tiroir' }).first().click(); await p.waitForTimeout(300)
  await p.locator('#caisse-compte').fill('1000'); await p.getByRole('button', { name: 'Enregistrer le comptage' }).click(); await p.waitForTimeout(600)
  T('N-UI23 Compter 1 000 F dans le tiroir : aucun bandeau', (await p.getByTestId('bandeau-notif').count()) === 0)

  // ---------- Un serveur remet son argent ----------
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Équipe' }).click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /Jean/ }).first().click(); await p.waitForTimeout(400)
  await p.getByText('Argent', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByRole('button', { name: /A payé/ }).first().click(); await p.waitForTimeout(300)
  await p.locator('#somme-recue').fill('2800'); await p.getByRole('button', { name: 'Valider' }).click(); await p.waitForTimeout(600)
  T('N-UI30 Un serveur remet son argent : aucun bandeau', (await p.getByTestId('bandeau-notif').count()) === 0)

  // ---------- L'ardoise : un client rembourse, un client prend à crédit ----------
  await menu(); await p.getByText('Ardoise', { exact: true }).first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /Koffi/ }).first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: 'Il paie' }).first().click(); await p.waitForTimeout(300)
  await p.locator('#ar-paye').fill('400'); await p.getByRole('button', { name: /^Recevoir/ }).click(); await p.waitForTimeout(600)
  T('N-UI32 Un client rembourse son ardoise : aucun bandeau', (await p.getByTestId('bandeau-notif').count()) === 0)
  await p.getByRole('button', { name: /Ajouter une dette/ }).first().click(); await p.waitForTimeout(300)
  await p.locator('#ar-dette').fill('2500'); await p.getByRole('button', { name: /^Ajouter 2/ }).click(); await p.waitForTimeout(600)
  T('N-UI33 Une dette notée sur l\'ardoise : aucun bandeau', (await p.getByTestId('bandeau-notif').count()) === 0)

  // ---------- Encaisser la prise d'un serveur = il remet l'argent ----------
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Caisse' }).click(); await p.waitForTimeout(400)
  await p.locator('[role=tab], button').filter({ hasText: /^À encaisser/ }).first().click(); await p.waitForTimeout(400)
  await p.getByText('Mariam', { exact: true }).first().click(); await p.waitForTimeout(400)
  await p.getByText(/^Encaisser/).first().click(); await p.waitForTimeout(400)
  await p.getByRole('button', { name: /^Encaisser [\d ]/ }).first().click(); await p.waitForTimeout(600)
  T('N-UI31 Encaisser la prise de Mariam : aucun bandeau', (await p.getByTestId('bandeau-notif').count()) === 0)

  // ---------- Lien profond (toucher une notification du téléphone) ----------
  await p.goto(URL_APP.replace('index.html', '') + '?aller=stock', { waitUntil: 'networkidle' }); await p.waitForTimeout(600)
  if (await p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).count()) { await p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first().click(); await p.waitForTimeout(300) }
  T('N-UI25 Une adresse /?aller=stock ouvre le stock', /Stocks?/.test(await corps()) && /Touche un produit/.test(await corps()))
  T('N-UI26 L\'adresse est nettoyée ensuite', !/aller=/.test(p.url()), p.url())

  // ---------- Le service worker sait afficher un push ----------
  const sw = await (await p.request.get(URL_APP.replace('index.html', 'sw.js'))).text()
  T('N-UI27 Le service worker écoute « push » et « notificationclick »', /addEventListener\('push'/.test(sw) && /addEventListener\('notificationclick'/.test(sw))

  // ---------- Ordinateur ----------
  const pc = await b.newContext({ viewport: { width: 1366, height: 800 } }); const q = await pc.newPage()
  await q.addInitScript((g) => { try { if (!localStorage.getItem('barpoint-sauvegarde')) localStorage.setItem('barpoint-sauvegarde', g) } catch { /* rien */ } }, graine)
  await q.goto(URL_APP, { waitUntil: 'networkidle' }); await q.waitForTimeout(500)
  if (await q.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).count()) { await q.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first().click(); await q.waitForTimeout(300) }
  await q.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); await q.waitForTimeout(300)
  await q.getByText('Notifications', { exact: true }).first().click(); await q.waitForTimeout(300)
  T('N-UI28 Sur ordinateur aussi : l\'écran Notifications s\'ouvre', /Quand te prévient-on/.test(await q.locator('body').innerText()))
  T('N-UI29 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
  await b.close()
  console.log(`RÉSUMÉ ui-notifications : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
