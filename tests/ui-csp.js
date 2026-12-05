// La politique de sécurité (CSP) de l'hébergement : elle est bien appliquée, et l'app marche quand même, écran par écran, sans la violer.
const { chromium } = require('playwright')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const erreurs = [], consoles = []
  page.on('pageerror', (e) => erreurs.push(e.message))
  page.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) consoles.push(m.text().slice(0, 160)) })
  await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)) })
  const rep = await page.goto('http://localhost:8765/index.html')
  const h = rep.headers()
  T('S1 La politique de sécurité est envoyée avec la page', /default-src 'self'/.test(h['content-security-policy'] || '') && h['x-content-type-options'] === 'nosniff' && /frame-ancestors 'none'/.test(h['content-security-policy']), (h['content-security-policy'] || '').slice(0, 50))
  await page.waitForTimeout(600)
  const bt = page.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await bt.count()) await bt.click()
  const bloque = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__x = 1'; document.head.append(s); return window.__x === 1 ? 'exécuté' : 'bloqué' })
  T('S2 Un script injecté dans la page est bloqué (la politique agit vraiment)', bloque === 'bloqué', bloque)
  const ext = await page.evaluate(async () => { try { await fetch('https://exemple.invalid/collecte'); return 'parti' } catch (e) { return 'bloqué' } })
  T('S3 Une requête vers un site inconnu est bloquée (aucune fuite de données possible)', ext === 'bloqué', ext)
  await page.evaluate(() => { window.__csp = [] }); consoles.length = 0   // les deux blocages ci-dessus étaient voulus : on repart de zéro
  // on parcourt les écrans
  const ecrans = ['Équipe', 'Stock', 'Point du Soir', 'Caisse', 'Accueil']
  for (const e of ecrans) { await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: e }).click(); await page.waitForTimeout(250) }
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(250)
  for (const e of ['Ardoise', 'Personnel', 'Fournisseurs', 'Mobile Money', 'Dépenses du jour', 'Charges du mois', 'Promotions', 'Rapports', 'Paramètres']) {
    const l = page.getByText(e, { exact: false }).first(); if (await l.count()) { await l.click().catch(() => {}); await page.waitForTimeout(250); await page.getByRole('button', { name: /Menu|Retour/ }).first().click().catch(() => {}); await page.waitForTimeout(150) }
  }
  // les pages de configuration se trouvent dans Paramètres
  for (const e of ['Sauvegarde et copies', 'Compte et synchronisation']) {
    await page.getByRole('button', { name: 'Menu', exact: true }).click().catch(() => {}); await page.waitForTimeout(200)
    const par = page.getByText('Paramètres', { exact: true }).first(); if (await par.count()) { await par.click().catch(() => {}); await page.waitForTimeout(250) }
    const l = page.getByText(e, { exact: true }).first(); if (await l.count()) { await l.click().catch(() => {}); await page.waitForTimeout(250) }
  }
  await page.getByRole('button', { name: 'Menu', exact: true }).click().catch(() => {})
  const viol = await page.evaluate(() => window.__csp)
  T('S4 Parcours de tous les écrans : aucune violation de la politique', viol.length === 0 && consoles.length === 0, [...viol, ...consoles].slice(0, 3).join(' | '))
  T('S5 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '))
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-csp : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
