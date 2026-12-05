// Mise à jour : un bandeau évident apparaît quand /version.json annonce une autre version ; pas avant ; « Plus tard » le repousse ; sans réseau, silence.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const bandeau = (p) => p.getByRole('alert').filter({ hasText: 'Nouvelle version disponible' })
  const ouvrir = async (opts, id) => {
    const ctx = await b.newContext(opts); const p = await ctx.newPage(); const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    if (id !== undefined) await p.route('**/version.json*', (r) => id === 'panne' ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id }) }))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(200) }
    return { ctx, p, erreurs }
  }

  // 1. la version en ligne = celle de l'app : rien
  let { ctx, p } = await ouvrir({ viewport: { width: 390, height: 844 } })
  await p.waitForTimeout(3200)
  T('Même version en ligne : aucun bandeau', (await bandeau(p).count()) === 0)
  const vraie = await p.evaluate(async () => (await (await fetch('/version.json', { cache: 'no-store' })).json()).id)
  T('/version.json existe et donne un identifiant', typeof vraie === 'string' && vraie.length > 3, vraie)
  await ctx.close()

  // 2. une autre version en ligne : bandeau évident (téléphone, iPhone, Android, ordinateur)
  for (const [nom, opts] of [
    ['Android', { viewport: { width: 412, height: 915 }, userAgent: UA_ANDROID, isMobile: true, hasTouch: true }],
    ['iPhone', { viewport: { width: 390, height: 844 }, userAgent: UA_IPHONE, isMobile: true, hasTouch: true }],
    ['Ordinateur', { viewport: { width: 1366, height: 768 } }],
  ]) {
    let r = await ouvrir(opts, 'une-autre-version'); p = r.p
    await p.waitForTimeout(3200)
    T(`${nom} : le bandeau « Nouvelle version disponible » apparaît`, (await bandeau(p).count()) === 1)
    const box = await bandeau(p).boundingBox()
    T(`${nom} : il est tout en haut, visible et lisible`, box && box.y < 40 && box.width >= 300 && box.width <= 460, box ? `y=${Math.round(box.y)} l=${Math.round(box.width)}` : '')
    T(`${nom} : un gros bouton « Mettre à jour maintenant »`, (await p.getByRole('button', { name: 'Mettre à jour maintenant' }).count()) === 1)
    if (nom === 'Ordinateur') {
      await p.screenshot({ path: '/tmp/claude-0/maj-pc.png' })
      await p.getByRole('button', { name: 'Plus tard' }).click(); await p.waitForTimeout(400)
      T('« Plus tard » masque le bandeau', (await bandeau(p).count()) === 0)
    }
    if (nom === 'iPhone') await p.screenshot({ path: '/tmp/claude-0/maj-iphone.png' })
    T(`${nom} : aucune erreur JavaScript`, r.erreurs.length === 0, r.erreurs.join('|'))
    await r.ctx.close()
  }

  // 3. la mise à jour arrive PENDANT que l'app est ouverte : on revient dans l'app (retour d'onglet) et le bandeau apparaît
  ;({ ctx, p } = await ouvrir({ viewport: { width: 390, height: 844 } }))
  await p.waitForTimeout(2500)
  T('Pendant l’utilisation : pas de bandeau au départ', (await bandeau(p).count()) === 0)
  await p.route('**/version.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ id: 'nouvelle-publication' }) }))
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
  await p.waitForTimeout(1200)
  T('Au retour dans l’app, la nouvelle version est détectée tout de suite', (await bandeau(p).count()) === 1)
  await ctx.close()

  // 4. pas de réseau : silence, aucune erreur
  let r4 = await ouvrir({ viewport: { width: 390, height: 844 } }, 'panne'); p = r4.p
  await p.waitForTimeout(3200)
  T('Sans réseau (version.json injoignable) : aucun bandeau', (await bandeau(p).count()) === 0)
  T('Sans réseau : aucune erreur JavaScript', r4.erreurs.length === 0, r4.erreurs.join('|'))
  await r4.ctx.close()

  await b.close()
  console.log(`RÉSUMÉ ui-miseajour : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
