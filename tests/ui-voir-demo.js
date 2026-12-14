// « Voir la démo » depuis la page d'accueil d'après déconnexion : la démo s'ouvre sans toucher au bar du téléphone, et on peut la quitter.
const { chromium } = require('playwright')
const res = []
const T = (n, ok, i = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${n}${i ? ' : ' + i : ''}`) }
;(async () => {
  const b = await chromium.launch()
  const URL = process.env.URL_APP || 'http://localhost:8765/index.html'
  const CONFIG = JSON.stringify({ etablissementId: 'bar-test-voir-demo', nom: 'Chez Tata' })

  // 1) un nouveau venu (aucun bar sur ce téléphone) n'a pas ce bouton : il a déjà « Essayer la démo »
  const neuf = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  await neuf.goto(URL); await neuf.waitForTimeout(900)
  T('V0 Un nouveau venu n\'a pas « Voir la démo » (il a « Essayer la démo »)', (await neuf.getByTestId('voir-demo').count()) === 0 && (await neuf.getByRole('button', { name: /Essayer la démo/ }).count()) > 0)
  // (on prend une démo valide pour s'en servir de « copie du bar » sur le téléphone de la personne déconnectée)
  await neuf.getByRole('button', { name: /Essayer la démo/ }).first().click(); await neuf.waitForTimeout(1500)
  const copie = await neuf.evaluate(() => localStorage.getItem('barpoint-demo'))
  await neuf.close()

  // 2) quelqu'un qui s'est déconnecté de son bar
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const err = []
  page.on('pageerror', (e) => err.push(e.message))
  await page.addInitScript(([c, cp]) => { try { if (!localStorage.getItem('barpoint-nuage')) { localStorage.setItem('barpoint-nuage', c); localStorage.setItem('barpoint-sorti', '1'); localStorage.setItem('barpoint-copie-bar-test-voir-demo', cp) } } catch { /* rien */ } }, [CONFIG, copie])
  await page.goto(URL); await page.waitForTimeout(1500)
  const ls = (k) => page.evaluate((x) => localStorage.getItem(x), k)
  const txt = () => page.locator('body').innerText()
  T('V1 Après une déconnexion, la page d\'accueil propose « Se connecter », « Créer mon bar » et « Voir la démo »', (await page.getByTestId('voir-demo').count()) > 0 && (await page.getByRole('button', { name: 'Se connecter' }).count()) > 0, (await txt()).replace(/\n+/g, ' | ').slice(0, 100))
  await page.getByTestId('voir-demo').first().click(); await page.waitForTimeout(2000)
  let t = await txt()
  T('V2 « Voir la démo » ouvre la démo (bandeau DÉMO) avec « Quitter la démo »', /DÉMO/.test(t) && /Quitter la démo/.test(t) && !(await page.getByTestId('landing').isVisible().catch(() => false)))
  T('V3 Le bar du téléphone n\'est pas touché (même configuration, la copie du bar est toujours là)', (await ls('barpoint-nuage')) === CONFIG && (await ls('barpoint-sorti')) === '1' && (await ls('barpoint-sauvegarde')) === null && JSON.parse((await ls('barpoint-copie-bar-test-voir-demo')) || '{}').etat?.nomBar === JSON.parse(copie).etat.nomBar)
  await page.reload(); await page.waitForTimeout(1500)
  T('V4 Un rechargement reste dans la démo', /DÉMO/.test(await txt()) && (await ls('barpoint-nuage')) === CONFIG)
  await page.getByRole('button', { name: 'Quitter la démo' }).click(); await page.waitForTimeout(2000)
  t = await txt()
  T('V5 « Quitter la démo » ramène à la page d\'accueil de déconnexion, bar intact', (await page.getByTestId('voir-demo').count()) > 0 && !/Quitter la démo/.test(t) && (await ls('barpoint-nuage')) === CONFIG)
  T('V6 Aucune erreur de script', err.length === 0, err.slice(0, 3).join(' | '))
  console.log('RÉSUMÉ VOIR DÉMO', res.filter(Boolean).length, '/', res.length)
  await b.close()
  process.exit(res.every(Boolean) ? 0 : 1)
})().catch((e) => { console.error('ERREUR', e); process.exit(2) })
