// « BarPoint est déjà installée » : le bandeau n'apparaît que dans un navigateur, quand l'app est installée (Android le sait lui-même).
// Il remplace la fenêtre « Installe BarPoint », ne revient pas pendant 3 jours, et ne gêne jamais l'app installée.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
const UA_PC = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
// un vrai visiteur (pas un robot) ; __forcerOuvrirApp : on veut voir le bandeau malgré le test
const humain = `Object.defineProperty(navigator, 'webdriver', { get: () => false })`
const installee = `navigator.getInstalledRelatedApps = async () => [{ platform: 'webapp', url: 'https://bar-poiint.vercel.app/manifest.webmanifest' }]`
const pasInstallee = `navigator.getInstalledRelatedApps = async () => []`
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ouvrir = async (opts, script, attente = 5800) => {
    const ctx = await b.newContext(opts); if (script) await ctx.addInitScript(script)
    const p = await ctx.newPage(); const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' }); await p.waitForTimeout(attente)
    return { ctx, p, erreurs }
  }
  const bandeau = (p) => p.getByTestId('ouvrir-dans-app')
  const fenetre = (p) => p.getByRole('dialog', { name: 'Installer BarPoint' })
  const tel = { viewport: { width: 412, height: 915 }, userAgent: UA_ANDROID, isMobile: true, hasTouch: true }

  // 1. Android, app installée
  let { ctx, p, erreurs } = await ouvrir(tel, humain + ';window.__forcerOuvrirApp = true;' + installee)
  T('Android installée : le bandeau s’affiche', (await bandeau(p).count()) === 1)
  let t = await bandeau(p).innerText().catch(() => '')
  T('Il dit que BarPoint est installée sur ton téléphone et où l’ouvrir', /déjà installée sur ton téléphone/.test(t) && /icône sur ton écran d.accueil/.test(t) && /notifications/.test(t), t.replace(/\n/g, ' | '))
  T('Pas de bouton « Je ne l’ai plus » quand le navigateur lui-même le sait', !/Je ne l.ai plus/.test(t))
  T('Et la fenêtre « Installe BarPoint » ne s’affiche pas (elle est déjà installée)', (await fenetre(p).count()) === 0)
  await bandeau(p).getByRole('button', { name: 'Compris' }).click(); await p.waitForTimeout(300)
  T('« Compris » ferme le bandeau', (await bandeau(p).count()) === 0)
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  T('Il ne revient pas à la visite suivante (pause de 3 jours)', (await bandeau(p).count()) === 0)
  // 3 jours plus tard : il revient
  await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('barpoint.ouvrirApp')); o.ferme = Date.now() - 4 * 86400000; localStorage.setItem('barpoint.ouvrirApp', JSON.stringify(o)) })
  await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  T('4 jours plus tard, il revient', (await bandeau(p).count()) === 1)
  T('Aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
  await ctx.close()

  // 2. Android, pas installée : aucun bandeau, la fenêtre d'installation apparaît comme avant
  ;({ ctx, p } = await ouvrir(tel, humain + ';window.__forcerOuvrirApp = true;' + pasInstallee))
  T('Android pas installée : aucun bandeau', (await bandeau(p).count()) === 0)
  T('Android pas installée : la fenêtre d’installation s’affiche toujours', (await fenetre(p).count()) === 1)
  await ctx.close()

  // 3. Dans l'app installée elle-même : jamais de bandeau
  ;({ ctx, p } = await ouvrir({ ...tel }, humain + ';window.__forcerOuvrirApp = true;' + installee + ";const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q))"))
  T('Dans l’app installée : aucun bandeau', (await bandeau(p).count()) === 0)
  await ctx.close()

  // 4. iPhone dans Safari, sans compte : Safari ne dit rien, donc rien (la fenêtre d'installation reste comme avant)
  ;({ ctx, p } = await ouvrir({ viewport: { width: 390, height: 844 }, userAgent: UA_IPHONE, isMobile: true, hasTouch: true }, humain + ';window.__forcerOuvrirApp = true', 1500))
  T('iPhone sans compte reconnu : pas de bandeau, la fenêtre d’installation reste', (await bandeau(p).count()) === 0 && (await fenetre(p).count()) === 1)
  await ctx.close()

  // 5. Ordinateur : le texte parle de l'ordinateur
  ;({ ctx, p } = await ouvrir({ viewport: { width: 1280, height: 800 }, userAgent: UA_PC }, humain + ';window.__forcerOuvrirApp = true;' + installee, 1500))
  t = await bandeau(p).innerText().catch(() => '')
  T('Ordinateur : « installée sur ton ordinateur »', /installée sur ton ordinateur/.test(t) && !/écran d.accueil/.test(t), t.replace(/\n/g, ' | '))
  await ctx.close()

  // 6. Un test automatique (robot) : pas de bandeau qui gêne
  ;({ ctx, p } = await ouvrir(tel, installee, 1500))
  T('Navigateur piloté par un robot : pas de bandeau', (await bandeau(p).count()) === 0)
  await ctx.close()

  await b.close()
  const ko = res.filter((x) => !x).length
  console.log(`\nRÉSUMÉ ui-app-installee : ${res.length - ko} conformes / ${res.length}`)
  process.exit(ko ? 1 : 0)
})()
