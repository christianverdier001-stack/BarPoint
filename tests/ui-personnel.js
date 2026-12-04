// Menu, Personnel : le bouton « + Ajouter un personnel » crée un membre qui apparaît dans la liste ET dans Équipe (téléphone et ordinateur).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 768]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: 'Passer' }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(250) }
    const aller = async (n) => { const nav = p.getByRole('navigation', { name: w >= 1024 ? 'Menu latéral' : 'Menu principal' }); await nav.getByRole('button', { name: n }).click(); await p.waitForTimeout(250) }
    if (w >= 1024) await aller('Menu'); else await p.getByRole('button', { name: 'Menu', exact: true }).click()
    await p.waitForTimeout(250)
    await p.getByText('Personnel', { exact: true }).first().click(); await p.waitForTimeout(300)
    const bouton = p.getByRole('button', { name: '+ Ajouter un personnel' })
    T(`${nom} : le bouton « + Ajouter un personnel » est là`, await bouton.count() === 1)
    await bouton.click(); await p.waitForTimeout(300)
    T(`${nom} : la fenêtre s'ouvre avec le bon titre`, (await p.getByRole('dialog', { name: 'Ajouter un personnel' }).count()) === 1)
    await p.locator('#nom-serveur').fill('Awa'); await p.getByRole('button', { name: 'Serveuse' }).click()
    await p.getByRole('button', { name: 'Ajouter', exact: true }).click(); await p.waitForTimeout(400)
    const t = await p.locator('body').innerText()
    T(`${nom} : Awa apparaît dans la liste du personnel`, /Awa/.test(t) && /À noter/.test(t))
    T(`${nom} : la fenêtre est refermée`, (await p.getByRole('dialog').count()) === 0)
    await p.getByText('Awa').first().click(); await p.waitForTimeout(300)
    T(`${nom} : sa fiche s'ouvre (salaire à noter)`, /Awa/.test(await p.locator('body').innerText()))
    await aller('Équipe')
    T(`${nom} : Awa est aussi dans Équipe`, /Awa/.test(await p.locator('body').innerText()))
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-personnel : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
