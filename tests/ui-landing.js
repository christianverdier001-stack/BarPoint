// Page d'accueil : ce qu'elle montre, ses 3 portes (démo, se connecter, créer mon bar), et qu'elle ne revient pas une fois passée.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const neuf = async () => { const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const er = []; p.on('pageerror', (e) => er.push(e.message)); await p.goto(URL_APP, { waitUntil: 'load' }); await p.waitForTimeout(600); return { ctx, p, er } }
    let { ctx, p, er } = await neuf()
    const land = p.getByTestId('landing')
    T(`${nom} : la page d'accueil est la première chose vue`, await land.isVisible())
    const txt = await land.innerText()
    T(`${nom} : l'accroche dit ce que fait l'app`, /combien on te doit/.test(txt) && /Mobile Money/.test(txt))
    T(`${nom} : 3 portes en haut : Se connecter, Créer mon bar, Essayer la démo`, (await p.getByRole('button', { name: 'Se connecter' }).count()) === 1 && (await p.getByRole('button', { name: 'Créer mon bar', exact: true }).count()) >= 1 && (await p.getByRole('button', { name: /^Essayer la démo$/ }).count()) >= 1)
    const sansDefilement = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)
    T(`${nom} : pas de défilement de côté`, sansDefilement)
    // on défile : les blocs apparaissent, la barre du bas se montre
    await land.evaluate((e) => e.scrollTo(0, 1500)); await p.waitForTimeout(1200)
    T(`${nom} : en défilant, la barre du bas apparaît`, (await p.getByRole('button', { name: /^Essayer la démo$/ }).count()) >= 2)
    await land.evaluate((e) => e.scrollTo(0, e.scrollHeight)); await p.waitForTimeout(1200)
    const fin = await land.innerText()
    T(`${nom} : les blocs du bas sont lisibles (3 étapes, J'ai déjà un compte)`, /Prêt en 3 étapes/.test(fin) && (await p.getByRole('button', { name: "J'ai déjà un compte" }).isVisible()))
    // démo
    await p.getByRole('button', { name: /^Essayer la démo$/ }).last().click(); await p.waitForTimeout(500)
    T(`${nom} : « Essayer la démo » ouvre la démo`, !(await land.count()) && /Bon(jour|soir| après-midi| vendredi| week-end)|Encaiss|Aujourd/.test(await p.locator('body').innerText()))
    T(`${nom} : aucune erreur JavaScript`, er.length === 0, er.join('|'))
    await ctx.close()
    // se connecter
    ;({ ctx, p, er } = await neuf())
    await p.getByRole('button', { name: 'Se connecter' }).click(); await p.waitForTimeout(500)
    T(`${nom} : « Se connecter » ouvre l'écran de connexion (e-mail, mot de passe, mot de passe oublié, onglets E-mail et Téléphone, E-mail d'abord)`, !(await p.getByTestId('landing').count()) && (await p.getByTestId('ecran-connexion').count()) === 1 && (await p.locator('#compte-email').count()) === 1 && /Mot de passe oublié/.test(await p.locator('body').innerText()) && (await p.getByTestId('moyen-email').getAttribute('aria-selected')) === 'true' && (await p.getByTestId('moyen-tel').count()) === 1)
    await ctx.close()
    // créer mon bar
    ;({ ctx, p, er } = await neuf())
    await p.getByRole('button', { name: 'Créer mon bar', exact: true }).first().click(); await p.waitForTimeout(500)
    const corps = await p.locator('body').innerText()
    T(`${nom} : « Créer mon bar » ouvre la création (nom du bar, e-mail, mot de passe)`, !(await p.getByTestId('landing').count()) && (await p.locator('#creer-nom-bar').count()) === 1 && (await p.locator('#compte-email').count()) === 1 && (await p.locator('#compte-mdp').count()) === 1, corps.slice(0, 80))
    await p.getByRole('button', { name: 'Se connecter', exact: true }).click(); await p.waitForTimeout(300)
    T(`${nom} : « Se connecter » depuis la création bascule sur la connexion`, (await p.locator('#creer-nom-bar').count()) === 0)
    await p.getByRole('button', { name: 'Retour' }).first().click(); await p.waitForTimeout(300)
    T(`${nom} : Retour ferme l'écran de connexion`, (await p.getByTestId('ecran-connexion').count()) === 0)
    await ctx.close()
  }
  await b.close()
  console.log(`\n${res.filter(Boolean).length}/${res.length} OK`)
  process.exit(res.every(Boolean) ? 0 : 1)
})().catch((e) => { console.error(e); process.exit(1) })
