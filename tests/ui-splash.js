// Écran de lancement : le logo carré pulse 2 secondes, puis l'app apparaît. Sans l'option « ?splash », un navigateur piloté ne le voit pas.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(`${URL_APP}?splash`, { waitUntil: 'load' })
    const t0 = Date.now()
    await p.waitForTimeout(250)
    const etat = await p.evaluate(() => {
      const s = document.getElementById('splash'); const i = s?.querySelector('img')
      const r = i?.getBoundingClientRect(); const c = s && getComputedStyle(s)
      return { present: !!s, logoCharge: !!i && i.complete && i.naturalWidth > 0, anim: i ? getComputedStyle(i).animationName : '', iter: i ? getComputedStyle(i).animationIterationCount : '', carre: !!r && Math.abs(r.width - r.height) < 2 && r.width > 80, plein: !!s && s.getBoundingClientRect().width >= innerWidth && s.getBoundingClientRect().height >= innerHeight, fond: c?.backgroundColor, rootRempli: document.getElementById('root').children.length > 0 }
    })
    T(`${nom} : le logo carré est à l'écran dès le début, sur fond noir plein écran`, etat.present && etat.logoCharge && etat.carre && etat.plein && etat.fond === 'rgb(0, 0, 0)', JSON.stringify(etat))
    T(`${nom} : il pulse (animation, 2 fois d'une seconde = 2 s)`, etat.anim === 'splash-pouls' && etat.iter === '2', `${etat.anim} x${etat.iter}`)
    T(`${nom} : l'app se prépare dessous pendant ce temps`, etat.rootRempli)
    // pendant les 2 s, on ne peut pas toucher l'app : le logo est par-dessus
    const dessus = await p.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#splash') !== null)
    T(`${nom} : le logo recouvre l'app (rien ne se touche par erreur)`, dessus)
    await p.waitForSelector('#splash', { state: 'detached', timeout: 6000 })
    const duree = Date.now() - t0 + 250
    T(`${nom} : l'écran disparaît après environ 2 secondes (+ fondu)`, duree >= 1900 && duree <= 3300, `${duree} ms`)
    T(`${nom} : l'app est alors visible`, /Essayer la démo|Bonsoir|Continuer/.test(await p.locator('body').innerText()))
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  // test automatique sans option : pas d'écran de lancement (sinon tous les autres tests attendraient 2 s)
  { const ctx = await b.newContext(); const p = await ctx.newPage(); await p.goto(URL_APP, { waitUntil: 'load' })
    T('Navigateur piloté, sans « ?splash » : pas d\'écran de lancement', (await p.locator('#splash').count()) === 0); await ctx.close() }
  // réglage « réduire les animations » : le logo ne pulse pas et part plus vite
  { const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } }); const p = await ctx.newPage()
    await p.goto(`${URL_APP}?splash`, { waitUntil: 'load' }); const t0 = Date.now(); await p.waitForTimeout(150)
    const anim = await p.evaluate(() => getComputedStyle(document.querySelector('#splash img')).animationName)
    await p.waitForSelector('#splash', { state: 'detached', timeout: 4000 })
    const d = Date.now() - t0
    T('« Réduire les animations » : le logo ne bouge pas et part en moins de 1,6 s', anim === 'none' && d < 1600, `${anim}, ${d} ms`); await ctx.close() }
  await b.close()
  console.log(`RÉSUMÉ ui-splash : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
