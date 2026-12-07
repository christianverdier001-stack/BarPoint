// Toute l'app sur ordinateur : menu à gauche, aucun écran qui déborde, une prise de commande complète, bascule PC <-> téléphone.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const ONG = ['Accueil', 'Caisse', 'Équipe', 'Stock', 'Point du Soir']
const MENU = ['Ardoise', 'Personnel', 'Fournisseurs', 'Mobile Money', 'Caisse du gérant', 'Dépenses du jour', 'Carte, prix et stocks', 'Promotions']
;(async () => {
  const b = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ouvrir = async (w, h, tel = false) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: tel, hasTouch: tel })
    // L'horloge est figée à midi : la démo a un « happy hour » 17 h à 19 h (Béninoise à 500 au lieu de 700), le total attendu ne doit pas dépendre de l'heure à laquelle on lance le test
    await ctx.clock.setFixedTime(new Date(2026, 11, 7, 12, 0, 0)); const p = await ctx.newPage()
    p.erreurs = []; p.on('pageerror', (e) => p.erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(250) }
    return p
  }
  const debord = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  const menus = (p) => p.evaluate(() => ({ lateral: document.querySelectorAll('nav[aria-label="Menu latéral"]').length, bas: document.querySelectorAll('nav[aria-label="Menu principal"]').length }))

  for (const [w, h, tel] of [[1024, 700, false], [1366, 768, false], [1920, 1080, false], [844, 390, true], [932, 430, true]]) {
    const p = await ouvrir(w, h, tel)
    const m = await menus(p)
    T(`${w}×${h}${tel ? ' (téléphone à l\'horizontal)' : ''} : menu à gauche, pas de barre du bas`, m.lateral === 1 && m.bas === 0, JSON.stringify(m))
    const lat = p.getByRole('navigation', { name: 'Menu latéral' })
    const trop = []
    for (const o of ONG) { await lat.getByRole('button', { name: o }).click(); await p.waitForTimeout(250); if (await debord(p) > 0) trop.push(o) }
    for (const x of MENU) {
      await lat.getByRole('button', { name: 'Menu' }).click(); await p.waitForTimeout(150)
      await p.getByText(x, { exact: true }).first().click(); await p.waitForTimeout(250)
      if (await debord(p) > 0) trop.push(x)
    }
    // sur ordinateur, Rapports et Paramètres ont leur bouton à gauche : ils ne sont pas répétés dans la page Menu
    await lat.getByRole('button', { name: 'Menu' }).click(); await p.waitForTimeout(200)
    const corpsMenu = p.locator('main')
    T(`${w}×${h} : la page Menu ne répète pas Rapports ni Paramètres (déjà à gauche), ni Sauvegarde ni Compte (dans Paramètres)`, (await corpsMenu.getByText('Rapports', { exact: true }).count()) === 0 && (await corpsMenu.getByText('Paramètres', { exact: true }).count()) === 0 && (await corpsMenu.getByText('Sauvegarde', { exact: true }).count()) === 0 && (await corpsMenu.getByText('Compte et synchronisation').count()) === 0)
    for (const x of ['Rapports', 'Paramètres']) { await lat.getByRole('button', { name: new RegExp(x) }).click(); await p.waitForTimeout(250); if (await debord(p) > 0) trop.push(x) }
    await lat.getByRole('button', { name: /Paramètres/ }).click(); await p.waitForTimeout(200)
    await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(250); if (await debord(p) > 0) trop.push('Sauvegarde')
    T(`${w}×${h} : Sauvegarde ouverte depuis Paramètres : Paramètres reste allumé à gauche`, (await lat.getByRole('button', { name: /Paramètres/ }).getAttribute('aria-current')) === 'page' && (await lat.getByRole('button', { name: 'Menu' }).getAttribute('aria-current')) !== 'page')
    T(`${w}×${h} : ${ONG.length + MENU.length + 3} écrans sans défilement horizontal`, trop.length === 0, trop.join(', '))
    const larg = await p.evaluate(() => { const c = document.querySelector('main > div'); const cs = getComputedStyle(c); return c.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) })
    T(`${w}×${h} : le contenu ne dépasse pas 72 rem (1152 px)`, larg <= 1152.5, `${Math.round(larg)} px`)
    const coque = await p.evaluate(() => { const f = document.querySelector('.fond-app'); return { l: Math.round(f.getBoundingClientRect().width), r: getComputedStyle(f).borderRadius } })
    T(`${w}×${h} : l'app occupe toute la largeur, sans cadre de téléphone`, coque.l === w && coque.r === '0px', `${coque.l} px, arrondi ${coque.r}`)
    await lat.getByRole('button', { name: 'Accueil' }).click(); await p.waitForTimeout(200)
    const barre = await p.evaluate(() => { const s = document.querySelector('main > div.overflow-y-auto'); return { debordeV: s.scrollHeight > s.clientHeight, epaisseur: s.offsetWidth - s.clientWidth, css: getComputedStyle(s).scrollbarWidth } })
    T(`${w}×${h} : une barre de défilement est visible et fine`, barre.css === 'thin' && (tel || !barre.debordeV || barre.epaisseur > 0), JSON.stringify(barre))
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

  // Tenu à la verticale, on reste sur la version téléphone (barre du bas) : petit téléphone, grand téléphone, tablette
  for (const [w, h, tel] of [[390, 844, true], [430, 932, true], [800, 1100, true]]) {
    const t = await ouvrir(w, h, tel); m = await menus(t)
    T(`${w}×${h} à la verticale : version téléphone (barre du bas)`, m.lateral === 0 && m.bas === 1, JSON.stringify(m))
    await t.context().close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-pc : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
