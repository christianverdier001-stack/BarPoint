// « Je veux ça » est réservé à la démo. Avec un vrai bar, il laisse la place à « Écrire sur WhatsApp » (dans Paramètres).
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
    await p.evaluate(() => { window.__ouvert = []; window.open = (u, t, f) => { window.__ouvert.push([u, t, f]); return null } })
    const versMenu = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); else { const bm = p.getByLabel('Menu', { exact: true }).first(); if ((await bm.getAttribute('aria-expanded')) !== 'true') await bm.click() } await p.waitForTimeout(300) }
    const jeVeux = () => p.getByRole('button', { name: /^Je veux ça$/ }).count()

    T(`${nom} : en démo, le bouton « Je veux ça » est là`, (await jeVeux()) === 1)
    await versMenu()
    T(`${nom} : en démo, le Menu ne répète pas « Je veux ça » (déjà en haut), ni WhatsApp`, (await p.getByText('Je veux BarPoint dans mon bar').count()) === 0 && (await p.getByText('Écrire sur WhatsApp').count()) === 0)

    const versParam = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Paramètres/ }).click(); else { await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click() } await p.waitForTimeout(300) }
    await versParam(); await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Créer mon bar sans compte' }).click(); await p.waitForTimeout(300)
    await p.locator('#nom-bar').fill('Chez Maman Adèle'); await p.getByRole('button', { name: "C'est parti" }).click(); await p.waitForTimeout(700)

    T(`${nom} : avec un vrai bar, « Je veux ça » a disparu`, (await jeVeux()) === 0)
    await versMenu()
    T(`${nom} : le Menu ne propose ni d'acheter ni WhatsApp (c'est dans Paramètres)`, (await p.getByText('Je veux BarPoint dans mon bar').count()) === 0 && (await p.getByText('Une question ? Écrire sur WhatsApp').count()) === 0)
    await versParam()
    await p.getByText('Une question ? Écrire sur WhatsApp').first().click(); await p.waitForTimeout(300)
    const o = await p.evaluate(() => window.__ouvert)
    const url = o[0]?.[0] || ''
    T(`${nom} : « Écrire sur WhatsApp » ouvre WhatsApp une fois, vers le bon numéro`, o.length === 1 && url.startsWith('https://wa.me/2290196159994?text='), url.slice(0, 45))
    const msg = decodeURIComponent(url.split('text=')[1] || '')
    T(`${nom} : le message parle d'une question et donne le nom du bar`, /question/.test(msg) && msg.includes('Chez Maman Adèle'), msg.replace(/\n/g, ' / '))
    T(`${nom} : ouvert avec noopener`, o[0]?.[2] === 'noopener')
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-whatsapp : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
