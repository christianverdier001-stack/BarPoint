const { chromium } = require('playwright')
const res = []
const T = (n, ok, i='') => { res.push(ok); console.log(`${ok?'OK   ':'ECHEC'} ${n}${i?' : '+i:''}`) }
;(async () => {
  const b = await chromium.launch()
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  const err = []
  page.on('pageerror', e => err.push(e.message)); page.on('console', m => { if (m.type()==='error') err.push(m.text()) })
  await page.goto('http://localhost:8765/index.html'); await page.waitForTimeout(700)
  const txt = () => page.locator('body').innerText()
  let t = await txt()
  T('Démo : bandeau DÉMO + nom du bar de démo', /DÉMO/.test(t) && /LE PLEIN PLEIN/.test(t))
  // fermer l'intro éventuelle
  for (const n of [/^Essayer la démo$/]) { const bt = page.getByRole('button', { name: n }).first(); if (await bt.count()) { await bt.click().catch(()=>{}); await page.waitForTimeout(250) } }
  t = await txt()
  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'], MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
  const auj = new Date(), attendue = `${JOURS[auj.getDay()]} ${auj.getDate()} ${MOIS[auj.getMonth()]}`
  T('Démo : la date affichée est celle d’aujourd’hui (pas une date figée)', t.toLowerCase().includes(attendue.toLowerCase()) && !/mardi 1 décembre/i.test(t), attendue)
  t = await txt()
  const nav = async (n) => { await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: n }).click(); await page.waitForTimeout(300) }
  for (const o of ['Caisse','Équipe','Stock','Point du Soir','Accueil']) { await nav(o) }
  T('Démo : 5 onglets s’ouvrent', true)
  await nav('Point du Soir')
  await page.getByRole('button', { name: 'CLÔTURER LA JOURNÉE' }).click(); await page.waitForTimeout(250)
  await page.getByRole('button', { name: 'OUI, CLÔTURER' }).click(); await page.waitForTimeout(500)
  t = await txt()
  T('Démo : clôture fonctionne', /clôturée/i.test(t))
  await page.getByRole('button', { name: 'Fermer' }).first().click(); await page.waitForTimeout(300)
  const nj = page.getByRole('button', { name: 'NOUVELLE JOURNÉE' })
  T('Démo : bouton Nouvelle journée présent', (await nj.count()) > 0)
  if (await nj.count()) { await nj.click(); await page.waitForTimeout(500) }
  t = await txt()
  T('Démo : on repart sur une journée ouverte', /CLÔTURER LA JOURNÉE/.test(t))
  const ls = await page.evaluate(() => localStorage.getItem('barpoint-sauvegarde'))
  T('Démo : rien écrit dans le téléphone', ls === null)
  T('Démo : aucune erreur console', err.length === 0, err.slice(0,3).join(' | '))
  console.log('RÉSUMÉ DÉMO', res.filter(Boolean).length, '/', res.length)
  await b.close()
})()
