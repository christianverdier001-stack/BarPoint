// Vins, champagnes, whisky, liqueurs : autant de produits que le promoteur veut, à des prix différents (téléphone 390 px)
const { chromium } = require('playwright'); const fs = require('fs')
const seed = fs.readFileSync(__dirname + '/seed-navigateur.json', 'utf8')
const res = []; const T = (n, ok, i = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${n}${i ? ' : ' + i : ''}`) }
;(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  const err = []; page.on('pageerror', e => err.push(e.message)); page.on('console', m => { if (m.type() === 'error') err.push(m.text()) })
  await page.addInitScript((s) => { if (!sessionStorage.getItem('s')) { localStorage.setItem('barpoint-sauvegarde', s); sessionStorage.setItem('s', '1') } }, seed)
  await page.goto('http://localhost:8765/index.html'); await page.waitForTimeout(500)
  const txt = () => page.locator('body').innerText()
  await page.getByLabel('Menu', { exact: true }).first().click(); await page.waitForTimeout(300)
  await page.getByText('Carte, prix et stocks', { exact: true }).first().click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: '+ Ajouter un produit' }).click(); await page.waitForTimeout(300)
  T('Fiche produit : Vins, Champagnes, Whisky et Liqueurs sont proposés d’office', (await Promise.all(['Vins', 'Champagnes', 'Whisky', 'Liqueurs'].map((c) => page.getByRole('button', { name: c, exact: true }).count()))).every((x) => x === 1))
  await page.getByRole('button', { name: 'Annuler' }).click(); await page.waitForTimeout(300)
  const produits = [
    ['Vin rouge Cuvée du Roi', 'Vins', '12000', '8000', '3'], ['Vin blanc Chardonnay', 'Vins', '9500', '6000', '2'], ['Vin rosé de Provence', 'Vins', '15000', '10000', '2'],
    ['Champagne Moët', 'Champagnes', '45000', '32000', '2'], ['Champagne Veuve Clicquot', 'Champagnes', '60000', '42000', '1'],
    ['Johnnie Walker Black', 'Whisky', '25000', '17000', '4'], ['Jack Daniel’s', 'Whisky', '22000', '15000', '3'],
    ['Amarula', 'Liqueurs', '14000', '9500', '2'], ['Baileys', 'Liqueurs', '16000', '11000', '2'],
  ]
  for (const [nom, cat, prix, achat, n] of produits) {
    await page.getByRole('button', { name: '+ Ajouter un produit' }).click(); await page.waitForTimeout(250)
    await page.locator('#p-nom').fill(nom); await page.getByRole('button', { name: cat, exact: true }).click()
    await page.locator('#p-prix').fill(prix); await page.getByRole('button', { name: "À l'unité" }).click(); await page.locator('#p-achat').fill(achat); await page.locator('#p-recu').fill(n)
    if (nom === 'Vin rouge Cuvée du Roi') T('Un vin : dessin de bouteille et couleur d’étiquette rouge choisie d’office', (await page.getByLabel('Couleur #d8322f').getAttribute('aria-pressed')) === 'true')
    await page.getByRole('button', { name: 'Ajouter à la carte' }).click(); await page.waitForTimeout(350)
  }
  let t = await txt()
  T('La carte regroupe : VINS (3), CHAMPAGNES (2), WHISKY (2), LIQUEURS (2)', /VINS \(3\)/i.test(t) && /CHAMPAGNES \(2\)/i.test(t) && /WHISKY \(2\)/i.test(t) && /LIQUEURS \(2\)/i.test(t))
  T('Chaque produit garde son prix (3 vins à 3 prix différents)', /12\s000\sFCFA/.test(t) && /9\s500\sFCFA/.test(t) && /15\s000\sFCFA/.test(t) && /60\s000\sFCFA/.test(t))
  T('Le bénéfice est calculé pour chacun (vin à 12 000, acheté 8 000 : 4 000)', /Tu gagnes 4\s000\sFCFA/.test(t), t.match(/Tu gagnes[^\n]*/g)?.slice(0, 3).join(' | '))
  // à la caisse : les familles sont des filtres, et un vin se vend comme n’importe quel produit
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Caisse' }).click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Jean' }).first().click(); await page.waitForTimeout(250)
  T('Caisse : un filtre par famille (Vins, Champagnes, Whisky, Liqueurs)', (await Promise.all(['Vins', 'Champagnes', 'Whisky', 'Liqueurs'].map((c) => page.getByRole('button', { name: c, exact: true }).count()))).every((x) => x >= 1))
  await page.getByRole('button', { name: 'Whisky', exact: true }).first().click(); await page.waitForTimeout(250)
  T('Filtre Whisky : seulement les 2 whisky', (await page.getByLabel(/^Quantité de /).count()) === 2 && (await page.getByLabel('Quantité de Johnnie Walker Black').count()) === 1)
  await page.getByLabel('Quantité de Johnnie Walker Black').fill('2'); await page.waitForTimeout(250)
  t = await txt()
  T('Deux Johnnie Walker : 50 000 FCFA dans la prise', /50\s000\sFCFA/.test(t))
  T('Aucune erreur console', err.length === 0, err.slice(0, 2).join(' | '))
  console.log('RÉSUMÉ', res.filter(Boolean).length, '/', res.length); await b.close(); process.exit(res.every(Boolean) ? 0 : 1)
})()
