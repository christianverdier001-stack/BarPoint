// Journée libre dans le navigateur : une journée ouverte le soir n'est JAMAIS clôturée toute seule (ni à 6 h, ni plus tard), même après rechargement. Horloge simulée (Africa/Porto-Novo).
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
  // lundi 7 décembre 2026, 21 h 00 à Cotonou (= 20 h 00 UTC) : la journée est ouverte depuis 20 h 30
  const ouverture = Date.UTC(2026, 11, 7, 19, 30)
  seed.etat.ouvertLe = ouverture
  // un troisième serveur qui n'a rien pris du tout : il ne doit pas apparaître dans « Qui doit te remettre ? »
  seed.etat.serveurs.push({ id: 'seed3', nom: 'Paul', role: 'serveur' })
  seed.etat.ventes.seed1.remis = 2800 // Jean a tout remis
  seed.etat.ventes.seed3 = { espece: 0, momo: 0, remis: 0, remises: [], fin: null, qte: {} }
  await page.clock.install({ time: new Date(Date.UTC(2026, 11, 7, 20, 0)) })
  await page.addInitScript((s) => { if (!localStorage.getItem('barpoint-sauvegarde')) localStorage.setItem('barpoint-sauvegarde', JSON.stringify(s)) }, seed)
  await page.goto('http://localhost:8765/index.html')
  await page.waitForTimeout(500)
  const txt = () => page.locator('body').innerText()
  const lu = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('barpoint-sauvegarde'))).etat
  T('D1 Lundi 21 h : la journée est ouverte, pas de bandeau', !(await page.getByTestId('bandeau-coupure').count()) && !(await lu()).cloture)
  T('D1b Lundi 21 h : l’accueil dit « Bonsoir »', /^Bonsoir/m.test(await page.locator('h1').first().innerText()), await page.locator('h1').first().innerText())
  await page.clock.runFor('08:30:00')   // mardi 05:30
  T('D2 Mardi 5 h 30 : rien n’a changé', !(await lu()).cloture)
  T('D2b Mardi 5 h 30 : l’accueil dit « Bonjour »', /^Bonjour/m.test(await page.locator('h1').first().innerText()))
  await page.clock.runFor('00:31:00')   // mardi 06:01
  await page.waitForTimeout(800)
  const e = await lu()
  T('D3 Mardi 6 h 01 : la journée n’est PAS clôturée toute seule', e.cloture !== true && (e.soirees?.length || 0) === (seed.etat.soirees?.length || 0), `cloture=${e.cloture} journées=${e.soirees?.length}`)
  T('D5 Aucun bandeau de clôture automatique', !(await page.getByTestId('bandeau-coupure').count()) && !/clôturée automatiquement/.test(await txt()))
  await page.reload(); await page.waitForTimeout(600)
  await page.clock.runFor('08:00:00'); await page.waitForTimeout(500)   // mardi 14:01
  const e2 = await lu()
  T('D6a Mardi 14 h : l’accueil dit « Bon après-midi »', /^Bon après-midi/m.test(await page.locator('h1').first().innerText()), await page.locator('h1').first().innerText())
  T('D6 Après rechargement, mardi 14 h : toujours ouverte, rien n’a été clôturé', e2.cloture !== true && (e2.soirees?.length || 0) === (seed.etat.soirees?.length || 0), `cloture=${e2.cloture}`)
  // on clôture quand on veut : par le Point
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: /Le Point/ }).click(); await page.waitForTimeout(500)
  T('D6b Le Point s’ouvre, avec un bouton pour clôturer', /CLÔTURER LA JOURNÉE/i.test(await txt()))
  // « Qui doit te remettre ? » : dit la vérité sur chaque serveur
  const liste = await page.locator('h2', { hasText: 'Qui doit te remettre' }).locator('xpath=following-sibling::div[1]').innerText()
  T('D13 Un serveur qui n’a rien pris n’apparaît pas dans la liste', !/Paul/.test(liste), liste.replace(/\n/g, ' | '))
  T('D14 Un serveur dont le client n’a pas encore payé : on le dit, on ne dit pas « rien vendu » ni « a déjà payé »', /Mariam/.test(liste) && /Payé : 0 FCFA/.test(liste) && /Reste : 700 FCFA/.test(liste) && !/rien vendu/.test(liste) && !/Mariam a déjà payé/.test(liste))
  T('D15 Un serveur dont tout est payé : « a déjà payé »', /Jean a déjà payé/.test(liste) && /Payé : 4 200 FCFA/.test(liste.replace(/\u202f|\u00a0/g, ' ')), liste.replace(/\n/g, ' | '))
  // Changement d'équipe : l'équipe qui part compte le tiroir, la journée continue
  await page.getByTestId('changer-equipe').click(); await page.waitForTimeout(400)
  T('D8 Le bouton « Changer d’équipe » ouvre la feuille, avec ce que l’équipe a encaissé et le tiroir attendu', /Changement d’équipe/.test(await txt()) && /Encaissé par cette équipe/.test(await txt()) && /Dans le tiroir normalement/.test(await txt()))
  await page.locator('#releve-compte').fill('1000'); await page.waitForTimeout(200)
  T('D9 Dès que le montant est écrit, l’écart s’affiche', (await page.getByTestId('releve-ecart').count()) === 1 && /Il manque|Il y a/.test(await page.getByTestId('releve-ecart').innerText()))
  await page.locator('#releve-equipe').fill('Équipe de nuit')
  await page.getByRole('button', { name: /CHANGER D’ÉQUIPE/ }).click(); await page.waitForTimeout(600)
  const e3 = await lu()
  T('D10 Le changement est noté, la journée n’est pas clôturée', (e3.releves || []).length === 1 && e3.releves[0].compte === 1000 && e3.releves[0].a === 'Équipe de nuit' && e3.cloture !== true, JSON.stringify(e3.releves))
  T('D11 La liste « Changements d’équipe » s’affiche dans Le Point', (await page.getByTestId('liste-releves').count()) === 1 && /Équipe de nuit/.test(await page.getByTestId('liste-releves').innerText()))
  await page.getByRole('button', { name: /Annuler le dernier changement/ }).click(); await page.waitForTimeout(300)
  await page.getByRole('button', { name: 'Erreur de saisie' }).click(); await page.getByRole('button', { name: 'Oui, annuler' }).click(); await page.waitForTimeout(500)
  T('D12 Annuler le dernier changement : la ligne reste, barrée, avec le motif', /Annulé : Erreur de saisie/.test(await page.getByTestId('liste-releves').innerText()) && (await lu()).releves[0].annulee?.motif === 'Erreur de saisie')
  T('D7 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '))
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-journee : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
