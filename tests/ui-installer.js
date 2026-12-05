// Première visite : une fenêtre évidente dit d'installer BarPoint (iPhone, Android, ordinateur) ; elle ne revient pas tout de suite ; elle ne gêne pas les tests.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
const UA_FIREFOX_PC = 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0'
// un vrai visiteur n'est pas un robot : on le dit à la page
const humain = `Object.defineProperty(navigator, 'webdriver', { get: () => false })`
// un faux « beforeinstallprompt » comme Chrome le fait
const faux = `window.__prompts = 0; setTimeout(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = async () => { window.__prompts++ }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e) }, 300)`
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ouvrir = async (opts, script, attente = 900) => {
    const ctx = await b.newContext(opts); if (script) await ctx.addInitScript(script)
    const p = await ctx.newPage(); const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' }); await p.waitForTimeout(attente)
    return { ctx, p, erreurs }
  }
  const fenetre = (p) => p.getByRole('dialog', { name: 'Installer BarPoint' })

  // 1. iPhone : les 3 gestes, pas de bouton natif
  let { ctx, p, erreurs } = await ouvrir({ viewport: { width: 390, height: 844 }, userAgent: UA_IPHONE, isMobile: true, hasTouch: true }, humain)
  T('iPhone : la fenêtre d’installation s’affiche à la première visite', (await fenetre(p).count()) === 1)
  let t = await p.locator('body').innerText()
  T('iPhone : elle explique Partager, « Sur l’écran d’accueil », « Ajouter »', /Partager/.test(t) && /Sur l.écran d.accueil/.test(t) && /Ajouter/.test(t))
  T('iPhone : le titre dit « sur ton téléphone »', /Installe BarPoint sur ton téléphone/.test(t))
  await p.getByRole('button', { name: 'Plus tard' }).click(); await p.waitForTimeout(300)
  T('iPhone : « Plus tard » ferme la fenêtre', (await fenetre(p).count()) === 0)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  T('iPhone : après « Plus tard », elle ne revient pas à chaque visite', (await fenetre(p).count()) === 0)
  // le Menu permet de la rouvrir
  const passer = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await passer.count()) { await passer.click(); await p.waitForTimeout(300) }
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Installer l’application', { exact: true }).first().click(); await p.waitForTimeout(400)
  T('iPhone : « Installer l’application » dans Paramètres la rouvre', (await fenetre(p).count()) === 1)
  T('iPhone : aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
  await ctx.close()

  // 2. iPhone déjà installé (ouvert depuis l'icône) : rien
  ;({ ctx, p } = await ouvrir({ viewport: { width: 390, height: 844 }, userAgent: UA_IPHONE, isMobile: true, hasTouch: true }, humain + `;Object.defineProperty(navigator, 'standalone', { get: () => true })`))
  T('iPhone déjà installé : aucune fenêtre', (await fenetre(p).count()) === 0)
  await ctx.close()

  // 3. Android avec bouton natif
  ;({ ctx, p, erreurs } = await ouvrir({ viewport: { width: 412, height: 915 }, userAgent: UA_ANDROID, isMobile: true, hasTouch: true }, humain + ';' + faux))
  T('Android : la fenêtre s’affiche', (await fenetre(p).count()) === 1)
  const bt = p.getByRole('button', { name: 'Installer BarPoint' })
  T('Android : un gros bouton « Installer BarPoint »', (await bt.count()) === 1)
  await bt.click(); await p.waitForTimeout(500)
  T('Android : le bouton lance la vraie installation du navigateur', (await p.evaluate(() => window.__prompts)) === 1)
  T('Android : la fenêtre se ferme après l’installation', (await fenetre(p).count()) === 0)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(900)
  T('Android : une fois installée, elle ne revient plus', (await fenetre(p).count()) === 0)
  T('Android : aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
  await ctx.close()

  // 4. Android sans bouton natif : explication du menu ⋮ après quelques secondes
  ;({ ctx, p } = await ouvrir({ viewport: { width: 412, height: 915 }, userAgent: UA_ANDROID, isMobile: true, hasTouch: true }, humain, 5000))
  t = await p.locator('body').innerText()
  T('Android sans bouton : explique le menu ⋮ et « Installer l’application »', (await fenetre(p).count()) === 1 && /trois points/.test(t) && /Installer l.application/.test(t))
  await ctx.close()

  // 5. Ordinateur Chrome : bouton natif, « ton ordinateur », fenêtre centrée
  ;({ ctx, p } = await ouvrir({ viewport: { width: 1366, height: 768 } }, humain + ';' + faux))
  t = await p.locator('body').innerText()
  T('Ordinateur : « Installe BarPoint sur ton ordinateur » + bouton', /Installe BarPoint sur ton ordinateur/.test(t) && (await p.getByRole('button', { name: 'Installer BarPoint' }).count()) === 1)
  const r = await fenetre(p).boundingBox()
  T('Ordinateur : la fenêtre est centrée et lisible (pas pleine largeur)', r && r.width < 700 && Math.abs(r.x + r.width / 2 - 683) < 40, r ? `${Math.round(r.width)}px` : '')
  await ctx.close()

  // 6. Ordinateur sans possibilité d'installer (Firefox) : on ne dit rien
  ;({ ctx, p } = await ouvrir({ viewport: { width: 1366, height: 768 }, userAgent: UA_FIREFOX_PC }, humain))
  T('Firefox ordinateur : aucune fenêtre (impossible à installer)', (await fenetre(p).count()) === 0)
  await ctx.close()

  // 7. Navigateur piloté par un test : jamais de fenêtre (les autres tests ne sont pas gênés)
  ;({ ctx, p } = await ouvrir({ viewport: { width: 390, height: 844 }, userAgent: UA_IPHONE, isMobile: true, hasTouch: true }))
  T('Navigateur robot : aucune fenêtre', (await fenetre(p).count()) === 0)
  await ctx.close()

  await b.close()
  console.log(`RÉSUMÉ ui-installer : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
