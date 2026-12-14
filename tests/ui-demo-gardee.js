// La démo est gardée d'une session à l'autre, sur CE téléphone seulement, à part du vrai bar.
const { chromium } = require('playwright')
const res = []
const T = (n, ok, i = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${n}${i ? ' : ' + i : ''}`) }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const err = []
  page.on('pageerror', (e) => err.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') err.push(m.text()) })
  const URL = 'http://localhost:8765/index.html'
  const txt = () => page.locator('body').innerText()
  const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k)
  const nbPrises = async () => { const d = await ls('barpoint-demo'); return d ? JSON.parse(d).etat.journal.length : -1 }
  const nav = async (n) => { await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: n }).click(); await page.waitForTimeout(300) }

  await page.goto(URL); await page.waitForTimeout(800)
  const bt = page.getByRole('button', { name: /^Essayer la démo$/ }).first()
  T('D0 Rien n\'est gardé tant qu\'on regarde seulement la page d\'accueil', (await ls('barpoint-demo')) === null)
  if (await bt.count()) { await bt.click(); await page.waitForTimeout(500) }
  await page.waitForTimeout(800)
  const avant = await nbPrises()
  T('D1 En démo, l\'état est gardé dans une clé à part, et pas dans celle du vrai bar', avant >= 0 && (await ls('barpoint-sauvegarde')) === null, `prises ${avant}`)

  // une prise
  await nav('Caisse')
  await page.locator('[role=tab], button').filter({ hasText: /^Nouvelle prise/ }).first().click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: /Jean/ }).first().click(); await page.waitForTimeout(200)
  await page.getByPlaceholder(/Table 4/).fill('T77')
  await page.locator('#cmd-beninoise').fill('4'); await page.waitForTimeout(200)
  await page.getByRole('button', { name: /VALIDER LA PRISE/i }).first().click(); await page.waitForTimeout(1200)
  const apres = await nbPrises()
  T('D2 La prise faite en démo est écrite dans la démo gardée', apres === avant + 1, `${avant} -> ${apres}`)

  // on ferme tout et on rouvre : elle est toujours là
  await page.reload(); await page.waitForTimeout(1200)
  let t = await txt()
  T('D3 Après un rechargement, on retombe dans la démo (bandeau DÉMO, pas la page d\'accueil)', /DÉMO/.test(t) && !/Créer mon bar/.test(t.split('\n').slice(0, 5).join(' ')))
  T('D4 … avec la prise d\'avant (pas remise à zéro)', (await nbPrises()) === apres)
  await nav('Caisse'); await page.waitForTimeout(500)
  t = await txt()
  T('D5 … et on la voit à l\'écran : 4 prises à encaisser au lieu de 3', /À encaisser\s+4\b/.test(t), t.replace(/\n+/g, ' | ').slice(0, 120))

  // une autre personne (un autre téléphone) ne voit rien de cela
  const autre = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await autre.goto(URL); await autre.waitForTimeout(800)
  T('D6 Un autre appareil ne reçoit rien de cette démo', (await autre.evaluate(() => localStorage.getItem('barpoint-demo'))) === null)
  await autre.close()

  // recommencer la démo : une démo neuve
  await nav('Accueil')
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Paramètres', { exact: true }).first().click(); await page.waitForTimeout(500)
  const rec = page.getByRole('button', { name: 'Recommencer la démo' })
  T('D7 « Recommencer la démo » est dans les paramètres', (await rec.count()) > 0)
  if (await rec.count()) { await rec.click(); await page.waitForTimeout(1200) }
  T('D8 Recommencer remet la démo à neuf (la prise a disparu)', (await nbPrises()) === avant, `${await nbPrises()} (départ ${avant})`)
  await page.reload(); await page.waitForTimeout(1000)
  T('D9 … et ça reste neuf après un rechargement', (await nbPrises()) === avant && /DÉMO/.test(await txt()))

  // effacer la démo de ce téléphone pour partir sur son vrai bar
  await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(300)
  await page.getByText('Paramètres', { exact: true }).first().click(); await page.waitForTimeout(500)
  const eff = page.getByRole('button', { name: 'Effacer la démo de ce téléphone' })
  T('D12 « Effacer la démo de ce téléphone » est dans les paramètres (démo)', (await eff.count()) > 0)
  await eff.click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Non, garder' }).click(); await page.waitForTimeout(300)
  T('D13 « Non, garder » ne touche à rien', (await nbPrises()) === avant)
  await eff.click(); await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Oui, tout effacer' }).click(); await page.waitForTimeout(1200)
  t = await txt()
  T('D14 Effacer la démo : plus rien de gardé, et on arrive sur la page d\'accueil avec « Créer mon bar »', (await ls('barpoint-demo')) === null && (await ls('barpoint-sauvegarde')) === null && (await page.getByTestId('landing').isVisible().catch(() => false)) && /Créer mon bar/.test(t), t.replace(/\n+/g, ' | ').slice(0, 120))
  await page.reload(); await page.waitForTimeout(1000)
  T('D15 … et ça reste effacé après un rechargement', (await ls('barpoint-demo')) === null && /Créer mon bar/.test(await txt()))

  // une démo abîmée ne casse rien
  await page.evaluate(() => localStorage.setItem('barpoint-demo', '{pas du json'))
  await page.reload(); await page.waitForTimeout(1000)
  T('D10 Une démo gardée abîmée est ignorée : l\'app démarre quand même sur une démo neuve', /DÉMO/.test(await txt()))

  // un vrai bar prend la place de la démo
  await page.evaluate(() => localStorage.setItem('barpoint-demo', '{}'))
  T('D11 Aucune erreur de script', err.length === 0, err.slice(0, 3).join(' | '))
  console.log('RÉSUMÉ DÉMO GARDÉE', res.filter(Boolean).length, '/', res.length)
  await b.close()
  process.exit(res.every(Boolean) ? 0 : 1)
})().catch((e) => { console.error('ERREUR', e); process.exit(2) })
