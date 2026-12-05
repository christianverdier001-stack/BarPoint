// Dépenses : un cadre de texte est TOUJOURS visible pour une dépense qui n'est pas dans la liste.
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
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(250) }
    if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click()
    else await p.getByRole('button', { name: 'Menu', exact: true }).click()
    await p.waitForTimeout(250)
    await p.getByText('Dépenses du jour').first().click(); await p.waitForTimeout(300)
    const champ = p.locator('#nom-depense')
    T(`${nom} : le cadre de texte est visible sans rien choisir`, (await champ.count()) === 1 && await champ.isVisible())
    await champ.fill('Réparation frigo')
    await p.locator('#montant-depense').fill('7500')
    await p.getByRole('button', { name: 'Ajouter dépense' }).click(); await p.waitForTimeout(400)
    const t = await p.locator('body').innerText()
    T(`${nom} : la dépense écrite apparaît avec son nom`, /Réparation frigo/.test(t))
    T(`${nom} : le cadre est vidé après l'ajout`, (await champ.inputValue()) === '')
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-depenses : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
