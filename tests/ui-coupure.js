// D14 dans le navigateur : une soirée oubliée ouverte se clôture toute seule à 6 h, même après rechargement. Horloge simulée (Africa/Porto-Novo).
const { chromium } = require('playwright')
const fs = require('fs')
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed-navigateur.json', 'utf8'))
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Africa/Porto-Novo' })
  const page = await ctx.newPage()
  const erreurs = []
  page.on('pageerror', (e) => erreurs.push(e.message))
  // lundi 7 décembre 2026, 21 h 00 à Cotonou (= 20 h 00 UTC) : la soirée est ouverte depuis 20 h 30
  const ouverture = Date.UTC(2026, 11, 7, 19, 30)
  seed.etat.ouvertLe = ouverture
  await page.clock.install({ time: new Date(Date.UTC(2026, 11, 7, 20, 0)) })
  await page.addInitScript((s) => { if (!localStorage.getItem('barpoint-sauvegarde')) localStorage.setItem('barpoint-sauvegarde', JSON.stringify(s)) }, seed)
  await page.goto('http://localhost:8765/index.html')
  await page.waitForTimeout(500)
  const txt = () => page.locator('body').innerText()
  const lu = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('barpoint-sauvegarde'))).etat
  T('D1 Lundi 21 h : la soirée est ouverte, pas de bandeau', !(await page.getByTestId('bandeau-coupure').count()) && !(await lu()).cloture)
  await page.clock.runFor('08:30:00')   // mardi 05:30
  T('D2 Mardi 5 h 30 : rien n’a changé', !(await lu()).cloture)
  await page.clock.runFor('00:31:00')   // mardi 06:01
  await page.waitForTimeout(800)
  const e = await lu()
  T('D3 Mardi 6 h 01 : la soirée est clôturée automatiquement', e.cloture === true && e.soirees?.at(-1)?.auto === 'coupure', `cloture=${e.cloture} auto=${e.soirees?.at(-1)?.auto}`)
  T('D4 … nommée d’après le lundi, et datée de 6 h', e.soirees?.at(-1)?.date === 'Lun 7 Déc' && e.soirees.at(-1).clotureHeure === '06:00', `${e.soirees?.at(-1)?.date} ${e.soirees?.at(-1)?.clotureHeure}`)
  T('D5 Le bandeau explique ce qui s’est passé', /clôturée automatiquement à 6 h/.test(await txt()))
  await page.reload(); await page.waitForTimeout(600)
  const n1 = (await lu()).soirees.length
  await page.clock.runFor('01:00:00'); await page.waitForTimeout(300)
  T('D6 Après rechargement et une heure de plus : toujours une seule clôture', (await lu()).soirees.length === n1 && n1 === (seed.etat.soirees?.length || 0) + 1, `soirées=${(await lu()).soirees.length}`)
  T('D7 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '))
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-coupure : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
