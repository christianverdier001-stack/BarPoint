// Fiche produit : « Qui te le vend ? » a un cadre de texte libre ; le fournisseur écrit apparaît ensuite dans Menu, Fournisseurs.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) }
    const versMenu = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); else await p.getByLabel('Menu', { exact: true }).first().click(); await p.waitForTimeout(300) }
    await versMenu()
    await p.getByText('Carte, prix et stocks', { exact: true }).first().click(); await p.waitForTimeout(400)
    await p.getByRole('button', { name: '+ Ajouter un produit' }).click(); await p.waitForTimeout(400)
    T(`${nom} : « Qui te le vend ? » est là`, (await p.getByText('Qui te le vend ?').count()) === 1)
    T(`${nom} : un cadre de texte vide pour écrire le fournisseur`, (await p.locator('#p-fournisseur').count()) === 1 && (await p.locator('#p-fournisseur').inputValue()) === '')
    await p.locator('#p-nom').fill('Sucrerie test'); await p.locator('#p-prix').fill('500')
    await p.locator('#p-fournisseur').fill('Mama Rose')
    T(`${nom} : plus aucun choix de la liste n'est coché quand on écrit`, (await p.getByRole('button', { name: /Personne en particulier|Dépôt du Calavi|Grossiste de Cotonou/ }).evaluateAll((l) => l.every((x) => x.getAttribute('aria-pressed') === 'false'))))
    await p.getByRole('button', { name: 'Ajouter à la carte' }).click(); await p.waitForTimeout(500)
    await versMenu()
    await p.getByText('Fournisseurs', { exact: true }).first().click().catch(() => {}); await p.waitForTimeout(500)
    T(`${nom} : « Mama Rose » est maintenant dans la liste des fournisseurs`, /Mama Rose/.test(await p.locator('body').innerText()))
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-produit-fournisseur : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
