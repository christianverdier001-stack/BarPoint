// « Quel serveur vient prendre ? » : peu de serveurs = tous les noms ; beaucoup (50) = les derniers + une fenêtre avec recherche et ordre alphabétique.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); const p = await ctx.newPage()
  const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
  await p.goto(URL_APP, { waitUntil: 'networkidle' })
  const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(400) }
  const nav = p.getByRole('navigation', { name: 'Menu principal' })
  const versCaisse = async () => { await nav.getByRole('button', { name: 'Caisse' }).click(); await p.waitForTimeout(500) }
  const tous = p.getByRole('button', { name: /^Tous les serveurs \(\d+\)/ })

  await versCaisse()
  T('S1 Trois serveurs : les trois noms sont là, pas de bouton « Tous les serveurs »', (await Promise.all(['Jean', 'Mariam', 'Koffi'].map((n) => p.getByRole('button', { name: n }).count()))).every((n) => n === 1) && await tous.count() === 0)

  // on porte l'équipe à 50 serveurs
  await nav.getByRole('button', { name: 'Équipe' }).click(); await p.waitForTimeout(400)
  const noms = ['Zoé', 'Éric', 'Aïcha', ...Array.from({ length: 44 }, (_, i) => `Serveur ${String(i + 1).padStart(2, '0')}`)]
  for (const n of noms) {
    await p.getByRole('button', { name: '+ Ajouter un serveur' }).click()
    await p.locator('#nom-serveur').fill(n)
    await p.getByRole('button', { name: 'Ajouter', exact: true }).click(); await p.waitForTimeout(120)
  }
  await versCaisse()
  T('S2 Avec 50 serveurs : un bouton « Tous les serveurs (50) »', await tous.count() === 1, await tous.innerText().catch(() => ''))
  const recents = p.getByTestId('serveurs-recents')
  const nbRecents = await recents.getByRole('button').count()
  T('S3 Les noms ne sont plus étalés : au plus 4 « derniers serveurs » sont visibles, pas 50', nbRecents <= 4 && await p.getByRole('button', { name: /Serveur 30/ }).count() === 0, `${nbRecents} récents`)
  await p.screenshot({ path: process.env.CAPTURE_CHOIX || 'choix-serveur.png' })

  await tous.click(); await p.waitForTimeout(400)
  const fen = p.getByRole('dialog', { name: 'Tous les serveurs (50)' })
  const liste = fen.getByTestId('tous-les-serveurs')
  const ordre = (await liste.getByRole('button').allInnerTexts()).map((t) => t.replace(/^.\n/, '').trim())
  T('S4 La fenêtre liste les 50 serveurs', ordre.length === 50, String(ordre.length))
  T('S5 En ordre alphabétique, sans tenir compte des accents (Aïcha, Éric… avant Jean, Zoé à la fin)', ordre[0] === 'Aïcha' && ordre.indexOf('Éric') < ordre.indexOf('Jean') && ordre[ordre.length - 1] === 'Zoé', ordre.slice(0, 4).join(', ') + ' … ' + ordre.slice(-2).join(', '))
  await p.screenshot({ path: (process.env.CAPTURE_CHOIX || 'choix-serveur.png').replace('.png', '-liste.png') })
  await fen.getByLabel('Chercher un serveur').fill('zoe')
  const trouves = (await liste.getByRole('button').allInnerTexts()).map((t) => t.replace(/^.\n/, '').trim())
  T('S6 La recherche ignore les accents et les majuscules : « zoe » trouve Zoé', trouves.length === 1 && trouves[0] === 'Zoé', trouves.join(','))
  await fen.getByLabel('Chercher un serveur').fill('xyzq')
  T('S7 Aucun résultat : un message clair', /Aucun serveur ne s’appelle comme ça/.test(await fen.innerText()))
  await fen.getByLabel('Chercher un serveur').fill('serveur 3')
  const n3 = await liste.getByRole('button').count()
  T('S8 « serveur 3 » garde Serveur 30 à 39 (10 noms)', n3 === 10, String(n3))
  await fen.getByLabel('Chercher un serveur').fill('zoe')
  await liste.getByRole('button', { name: 'Zoé' }).click(); await p.waitForTimeout(400)
  T('S9 Choisir dans la liste ferme la fenêtre et sélectionne le serveur (il passe dans les « derniers », en premier, coloré)', await fen.count() === 0 && (await recents.getByRole('button').first().innerText()).includes('Zoé') && (await recents.getByRole('button').first().getAttribute('aria-pressed')) === 'true')
  await tous.click(); await p.waitForTimeout(300)
  T('S10 Rouverte, la liste montre Zoé comme choisi', (await p.getByRole('dialog').getByRole('button', { name: 'Zoé' }).getAttribute('aria-pressed')) === 'true')
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  T('S11 « Échap » ferme la fenêtre sans changer de serveur', await p.getByRole('dialog').count() === 0 && (await recents.getByRole('button').first().getAttribute('aria-pressed')) === 'true')
  T('S12 Aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | '))
  await b.close()
  const ko = res.filter((x) => !x).length
  console.log(`\nRÉSUMÉ ui-choix-serveur : ${res.length - ko} OK / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage du test)', e.message.split('\n')[0]); process.exit(1) })
