// Rapports sur ordinateur : colonnes + tableau. Sur téléphone : rien ne change (cartes, pas de tableau).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const nb = (t) => Number(String(t).replace(/[^\d]/g, ''))
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const ouvrir = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    p.erreurs = []; p.on('pageerror', (e) => p.erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(250) }
    await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(250)
    await p.getByText('Rapports').first().click(); await p.waitForTimeout(400)
    return p
  }
  const info = (p) => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, coque: Math.round(document.querySelector('.fond-app').getBoundingClientRect().width), tableau: !!document.querySelector('[data-testid=tableau-soirees]') }))

  const pc = await ouvrir(1366, 800); let i = await info(pc)
  T('PC : la page utilise la largeur (coque > 900 px)', i.coque > 900, `${i.coque}px`)
  T('PC : un tableau « journée par journée »', i.tableau)
  T('PC : pas de défilement horizontal', i.sw <= i.iw, `${i.sw}/${i.iw}`)
  await pc.getByRole('tab', { name: '30 jours' }).click(); await pc.waitForTimeout(300)
  const t = await pc.evaluate(() => {
    const lignes = [...document.querySelectorAll('[data-testid=tableau-soirees] tbody tr')].map((tr) => [...tr.children].map((td) => td.innerText))
    const total = [...document.querySelectorAll('[data-testid=tableau-soirees] tfoot td')].map((td) => td.innerText)
    return { lignes, total }
  })
  const col = (k) => t.lignes.reduce((s, l) => s + (/^\d/.test(l[k].replace(/\s/g, '')) ? nb(l[k]) : 0), 0)
  T('PC : le total du bas = la somme des lignes (ventes, espèces, MoMo, bénéfice)', [1, 2, 3, 6].every((k) => col(k) === nb(t.total[k])), `${t.lignes.length} lignes, ventes ${nb(t.total[1])}`)
  T('PC : ventes = espèces + Mobile Money sur chaque ligne', t.lignes.every((l) => nb(l[1]) === nb(l[2]) + nb(l[3])))
  const texte = await pc.locator('body').innerText()
  T('PC : le bénéfice du haut = le total du tableau', texte.includes(t.total[6].replace(/\s/g, ' ')) || nb(await pc.locator('.carte-argent .chiffres').first().innerText()) === nb(t.total[6]))
  T('PC : aucune erreur JavaScript', pc.erreurs.length === 0, pc.erreurs.join('|'))
  // on rétrécit la fenêtre : on retombe sur les cartes du téléphone, sans recharger
  await pc.setViewportSize({ width: 600, height: 800 }); await pc.waitForTimeout(400); i = await info(pc)
  T('PC → étroit : le tableau laisse la place aux cartes', !i.tableau && i.sw <= i.iw, `coque ${i.coque}px`)

  for (const [w, h] of [[390, 844], [320, 568]]) {
    const p = await ouvrir(w, h); i = await info(p)
    T(`Téléphone ${w} px : pas de tableau, pas de défilement horizontal`, !i.tableau && i.sw <= i.iw, `${i.sw}/${i.iw}`)
    T(`Téléphone ${w} px : la liste en cartes est là`, /Journée par journée/.test(await p.locator('body').innerText()))
    T(`Téléphone ${w} px : aucune erreur JavaScript`, p.erreurs.length === 0, p.erreurs.join('|'))
  }
  await b.close()
  console.log(`RÉSUMÉ ui-rapports-pc : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
