const { chromium } = require('playwright')
const fs = require('fs')
const S = require('os').tmpdir()
const seed = fs.readFileSync(__dirname + '/seed-navigateur.json', 'utf8')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); if(!ok) console.log('   >>> ÉCRAN:', (global.__d||'').replace(/\n+/g,' | ').slice(0,700)); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const erreurs = []
  page.on('pageerror', (e) => erreurs.push('pageerror: ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push('console: ' + m.text()) })
  await page.addInitScript((s) => { if (!localStorage.getItem('barpoint-sauvegarde') && !sessionStorage.getItem('seeded')) { localStorage.setItem('barpoint-sauvegarde', s); sessionStorage.setItem('seeded', '1') } }, seed)
  await page.goto('http://localhost:8765/index.html')
  await page.waitForTimeout(600)
  let dernier='';  const txt = async () => (global.__d = dernier = await page.locator('body').innerText())
  const clic = async (nom, opts = {}) => { await page.getByRole('button', { name: nom, ...opts }).first().click(); await page.waitForTimeout(250) }
  const onglet = async (nom) => { await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: nom }).click(); await page.waitForTimeout(300) }
  const shot = async (n) => page.screenshot({ path: `${S}/barpoint-${n}.png` })

  // 1. Accueil : vraie date, alertes
  let t = await txt()
  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'], MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
  const auj = new Date(), attendue = `${JOURS[auj.getDay()]} ${auj.getDate()} ${MOIS[auj.getMonth()]}`
  T('Accueil : vraie date du jour', t.toLowerCase().includes(attendue.toLowerCase()) && !/mardi 1 décembre/i.test(t), t.match(/(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche) \d+ \S+/)?.[0])
  T('Accueil : alerte écart de stock + nom du bar réel', /écart de stock à régler/.test(t) && /Chez Maman/.test(t))
  await shot('01-accueil')

  // 2. Stock : écart à régler
  await onglet('Stock')
  t = await txt()
  T('Stock : écart noté, stock pas corrigé', /Écart à régler/.test(t) && /Le stock n'a pas bougé/.test(t))
  await shot('02-stock-ecart')
  await clic('Corriger le stock')
  t = await txt()
  T('Stock : après décision, écart réglé et écrit', /stock corrigé/.test(t) && !/Écart à régler/.test(t))

  // 3. Annuler la vente ardoise de Mariam (Table 3) avec motif
  await onglet('Équipe')
  await page.getByText('Mariam').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Fiche serveur : numéro de prise lisible', /Prise n°\d+/i.test(t) && !/Prise n°[0-9a-f]{8}-/i.test(t))
  const carteT3 = page.locator('li', { hasText: 'Table 3' }).first()
  await carteT3.getByRole('button', { name: 'Annuler' }).click(); await page.waitForTimeout(250)
  const confirmer = page.getByRole('button', { name: 'Oui, annuler cette vente' })
  T('Annuler une vente : bouton bloqué sans motif', await confirmer.isDisabled())
  await shot('03-motif')
  await page.getByRole('button', { name: 'Erreur de saisie' }).click()
  T('… débloqué avec un motif', await confirmer.isEnabled())
  await confirmer.click(); await page.waitForTimeout(300)
  t = await txt()
  T('Vente annulée : reste visible avec son motif', /Annulée à .*: Erreur de saisie/.test(t))

  // 4. Ardoise : avoir visible puis réglé
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Ardoise', { exact: false }).first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Ardoise : avoir affiché au lieu d’une dette négative', /Avoir 500/.test(t) && /en avoirs/.test(t), t.match(/Avoir[^\n]*/)?.[0])
  await page.getByText('Koffi').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Fiche client : « Tu lui dois » 500 + lignes gardées', /Tu lui dois/.test(t) && /Vente annulée/.test(t) && /A payé/.test(t))
  await shot('04-avoir')
  await clic('Régler cet avoir')
  await clic('Je lui rends l\'argent (sort du tiroir)')
  t = await txt()
  T('Avoir rendu : client à zéro', /Il ne doit rien/.test(t) && /Avoir rendu en espèces/.test(t))

  // 5. Dépenses : annulation avec motif
  await onglet('Point du Soir')
  await page.getByText('Dépenses du jour').first().click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Enlever la dépense Glace' }).click(); await page.waitForTimeout(250)
  await page.getByRole('button', { name: 'Doublon' }).click()
  await page.getByRole('button', { name: 'Oui, annuler la dépense' }).click(); await page.waitForTimeout(300)
  t = await txt()
  T('Dépense annulée : reste visible, barrée, avec motif', /Annulée à .*: Doublon/.test(t))
  await shot('05-depense')

  // 6. Clôture
  await onglet('Point du Soir')
  await page.getByRole('button', { name: 'CLÔTURER LA JOURNÉE' }).click(); await page.waitForTimeout(250)
  await page.getByRole('button', { name: 'OUI, CLÔTURER' }).click(); await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Fermer' }).click().catch(() => {}); await page.waitForTimeout(300)
  t = await txt()
  T('Clôture : soirée clôturée', /Soirée clôturée/i.test(t))

  // 7. Gel : une dépense/annulation est refusée après clôture
  await page.getByText('Dépenses du jour').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Après clôture : la dépense annulée est toujours annulée (rien ne bouge)', /Annulée à/.test(t))
  await page.getByRole('button', { name: 'Point du Soir', exact: false }).first().click().catch(() => {})
  await onglet('Équipe')
  await page.getByText('Jean').first().click(); await page.waitForTimeout(300)
  const bAnn = page.locator('li', { hasText: 'Table 1' }).first().getByRole('button', { name: 'Annuler' })
  T('Après clôture : plus de bouton « Annuler » sur les ventes', (await bAnn.count()) === 0)

  // 8. Correction : ouvrir (motif), corriger, terminer
  await onglet('Point du Soir')
  await clic('Corriger cette soirée')
  const ouvrir = page.getByRole('button', { name: 'Ouvrir la correction' })
  T('Correction : bloquée sans motif', await ouvrir.isDisabled())
  await page.getByRole('button', { name: 'Dépense oubliée' }).click()
  await ouvrir.click(); await page.waitForTimeout(300)
  t = await txt()
  T('Correction ouverte : bandeau visible', /Correction en cours/.test(t))
  await shot('06-correction')
  // pendant la correction, on peut de nouveau annuler une vente
  await onglet('Équipe')
  await page.getByText('Jean').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Pendant la correction : bandeau partout + bouton Annuler revenu', /Correction de soirée ouverte/.test(t) && (await page.locator('li', { hasText: 'Table 1' }).first().getByRole('button', { name: 'Annuler' }).count()) === 1)
  await page.locator('li', { hasText: 'Table 1' }).first().getByRole('button', { name: 'Annuler' }).click(); await page.waitForTimeout(250)
  await page.getByRole('button', { name: 'Doublon' }).click()
  await page.getByRole('button', { name: 'Oui, annuler cette vente' }).click(); await page.waitForTimeout(300)
  await onglet('Point du Soir')
  await clic('Terminer la correction')
  t = await txt()
  T('Correction terminée : soirée marquée corrigée', /corrigée après clôture/i.test(t) && !/Correction en cours/.test(t))
  await shot('07-corrigee')

  // 9. Rapports + Historique
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Rapports').first().click(); await page.waitForTimeout(400)
  t = await txt()
  T('Rapports : « Corrigé après clôture »', /Corrigé après clôture/i.test(t))
  await page.getByText('Voir le détail de chaque soirée').click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: /Corrigé après clôture/i }).first().click(); await page.waitForTimeout(250)
  t = await txt()
  T('Historique : correction avant/après + version d’avant gardée', /Corrections après clôture/i.test(t) && /Bénéfice/.test(t) && /La version d'avant est gardée/.test(t))
  await shot('08-historique')
  await page.getByRole('tab', { name: /Annulations et corrections/ }).click(); await page.waitForTimeout(250)
  t = await txt()
  T('Journal : annulations et corrections listées avec raison', /Annulé · vente/i.test(t) && /Corrigé · soirée clôturée/i.test(t) && /Raison : Doublon/.test(t))
  await shot('09-journal')

  // 10. Rechargement : tout est gardé
  await page.reload(); await page.waitForTimeout(600)
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Soirées passées').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Après rechargement : la soirée corrigée est toujours là', /Corrigé après clôture/i.test(t))

  // 11. Nouvelle soirée : la soirée reste gardée
  await onglet('Point du Soir')
  await page.getByRole('button', { name: 'NOUVELLE JOURNÉE' }).click(); await page.waitForTimeout(500)
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Soirées passées').first().click(); await page.waitForTimeout(300)
  t = await txt()
  T('Nouvelle soirée : l’ancienne reste dans les soirées passées', /Corrigé après clôture/i.test(t) && /vente/.test(t))
  const store = await page.evaluate(() => JSON.parse(localStorage.getItem('barpoint-sauvegarde')))
  T('Données sur le téléphone : version 2, 1 soirée, traces gardées', store.v === 2 && store.etat.soirees.length === 1 && store.etat.traces.length >= 4, `v=${store.v} soirées=${store.etat.soirees.length} traces=${store.etat.traces.length} taille=${JSON.stringify(store).length} octets`)

  // 12. Débordement horizontal
  const deborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
  T('Pas de défilement horizontal à 390 px', !deborde)
  T('Aucune erreur dans la console', erreurs.length === 0, erreurs.slice(0, 3).join(' | '))
  console.log('\nRÉSUMÉ UI', res.filter((r) => r.ok).length, '/', res.length)
  await b.close()
})()
