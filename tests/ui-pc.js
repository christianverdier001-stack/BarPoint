// Toute l'app sur ordinateur : menu à gauche, aucun écran qui déborde, une prise de commande complète, bascule PC <-> téléphone.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const ONG = ['Accueil', 'Caisse', 'Équipe', 'Stock', 'Point du Soir']
const MENU = ['Sauvegarde', 'Ardoise', 'Personnel', 'Fournisseurs', 'Mobile Money', 'Caisse du gérant', 'Dépenses du jour', 'Carte, prix et stocks', 'Promotions', 'Rapports', 'Réglages']
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ouvrir = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    p.erreurs = []; p.on('pageerror', (e) => p.erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: 'Passer' }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(250) }
    return p
  }
  const debord = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const menus = (p) => p.evaluate(() => ({ lateral: document.querySelectorAll('nav[aria-label="Menu latéral"]').length, bas: document.querySelectorAll('nav[aria-label="Menu principal"]').length }))

  for (const [w, h] of [[1024, 700], [1366, 768], [1920, 1080]]) {
    const p = await ouvrir(w, h)
    const m = await menus(p)
    T(`${w}×${h} : menu à gauche, pas de barre du bas`, m.lateral === 1 && m.bas === 0, JSON.stringify(m))
    const lat = p.getByRole('navigation', { name: 'Menu latéral' })
    const trop = []
    for (const o of ONG) { await lat.getByRole('button', { name: o }).click(); await p.waitForTimeout(250); if (await debord(p) > 0) trop.push(o) }
    for (const x of MENU) {
      await lat.getByRole('button', { name: 'Menu' }).click(); await p.waitForTimeout(150)
      await p.getByText(x, { exact: true }).first().click(); await p.waitForTimeout(250)
      if (await debord(p) > 0) trop.push(x)
    }
    T(`${w}×${h} : ${ONG.length + MENU.length} écrans sans défilement horizontal`, trop.length === 0, trop.join(', '))
    const larg = await p.evaluate(() => { const c = document.querySelector('main > div'); const cs = getComputedStyle(c); return c.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) })
    T(`${w}×${h} : le contenu ne dépasse pas 72 rem (1152 px)`, larg <= 1152.5, `${Math.round(larg)} px`)
    T(`${w}×${h} : aucune erreur JavaScript`, p.erreurs.length === 0, p.erreurs.join('|'))
    await p.context().close()
  }

  // Une prise de commande, de bout en bout, à la souris et au clavier, sur ordinateur
  const p = await ouvrir(1366, 768)
  const lat = p.getByRole('navigation', { name: 'Menu latéral' })
  await lat.getByRole('button', { name: 'Caisse' }).click(); await p.waitForTimeout(300)
  await p.getByRole('button', { name: /Jean/ }).first().click(); await p.waitForTimeout(200)
  await p.getByLabel('Quantité de Béninoise').fill('2'); await p.waitForTimeout(200)
  await p.getByLabel('Quantité de Brochettes').fill('1'); await p.waitForTimeout(200)
  const haut = await p.evaluate(() => { const r = [...document.querySelectorAll('h2')].find((h) => /Prise de Jean/.test(h.textContent)); return r ? Math.round(r.getBoundingClientRect().top) : -1 })
  T('Prise sur PC : le panier est visible à côté de la liste (sans défiler)', haut > 0 && haut < 768, `en haut à ${haut} px`)
  T('Prise sur PC : le panier calcule le total', /3\s?900/.test(await p.locator('body').innerText()), '2 × 700 + 1 × 2 500')
  await p.getByRole('button', { name: /VALIDER LA PRISE/ }).click(); await p.waitForTimeout(600)
  await p.getByRole('tab', { name: /À encaisser/ }).click().catch(() => {}); await p.waitForTimeout(300)
  T('Prise sur PC : la prise apparaît dans « À encaisser »', /À encaisser/.test(await p.locator('body').innerText()) && (await debord(p)) <= 0)
  T('Prise sur PC : aucune erreur JavaScript', p.erreurs.length === 0, p.erreurs.join('|'))

  // On rétrécit la fenêtre sous 1024 px : on retrouve le téléphone (barre du bas), sans recharger
  await p.setViewportSize({ width: 600, height: 800 }); await p.waitForTimeout(500)
  let m = await menus(p)
  T('PC → étroit : la barre du bas revient, le menu de gauche part', m.lateral === 0 && m.bas === 1, JSON.stringify(m))
  await p.setViewportSize({ width: 1300, height: 800 }); await p.waitForTimeout(500)
  m = await menus(p)
  T('Étroit → PC : le menu de gauche revient', m.lateral === 1 && m.bas === 0, JSON.stringify(m))
  await p.context().close()

  const t = await ouvrir(1023, 800); m = await menus(t)
  T('1023 px : encore le téléphone (barre du bas)', m.lateral === 0 && m.bas === 1, JSON.stringify(m))
  await b.close()
  console.log(`RÉSUMÉ ui-pc : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
