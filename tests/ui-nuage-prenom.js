// Le prénom du compte CONTRE LE VRAI SUPABASE : demandé à la création, « Bonjour {prénom} » sur l'accueil, modifiable dans Compte,
// et plus de pastille « Journée en cours ». Chaque lancement crée 1 compte et 1 bar de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const suffixe = Date.now().toString(36)
const email = `test-barpoint-prenom-${suffixe}@gmail.com`, mdp = `Tst-${suffixe}-Zx9`
const nomBar = `Bar prénom ${suffixe}`
;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const ctx = await b.newContext({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); const erreurs = []
  p.on('pageerror', (e) => erreurs.push(e.message))
  const txt = () => p.locator('body').innerText()
  const clic = async (nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  await p.goto(URL_APP); await p.waitForTimeout(600)
  await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {})
  await p.waitForTimeout(400)
  if (!(await p.getByTestId('ecran-connexion').count())) { await p.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p.waitForTimeout(300); await clic('Créer un bar') }
  await p.locator('#creer-nom-bar').waitFor({ timeout: 8000 }).catch(() => {})
  T('P1 La création du compte demande le prénom', (await p.locator('#compte-prenom').count()) === 1 && /ton prénom/i.test(await txt()))
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#creer-code').fill(codeOuv()); await p.locator('#compte-email').fill(email); await p.locator('#compte-mdp').fill(mdp)
  T('P2 Sans prénom, on ne peut pas créer', await p.getByRole('button', { name: 'Créer mon bar' }).first().isDisabled())
  await p.locator('#compte-prenom').fill('  céline ')
  await p.screenshot({ path: (process.env.CAPTURE || 'accueil-prenom.png').replace('accueil', 'creation') })
  T('P3 Avec un prénom, le bouton s’active', await p.getByRole('button', { name: 'Créer mon bar' }).first().isEnabled())
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic('Créer mon bar')])
  await p.waitForTimeout(1500)
  for (let i = 0; i < 20 && !/Synchronisé/.test(await txt()); i++) await p.waitForTimeout(500)
  const titre = async () => (await p.locator('h1').first().innerText().catch(() => '')).trim()
  T('P4 L’accueil dit « <salut> Céline »', /^(Bonjour|Bon après-midi|Bonsoir|Bon vendredi|Bon week-end) Céline$/.test(await titre()), await titre())
  T('P5 Plus de pastille « Journée en cours »', !/Journée en cours/.test(await txt()))
  await p.screenshot({ path: process.env.CAPTURE || 'accueil-prenom.png' })
  await p.reload(); await p.waitForTimeout(1500)
  T('P6 Après rechargement, le prénom est toujours là', /^(Bonjour|Bon après-midi|Bonsoir|Bon vendredi|Bon week-end) Céline$/.test(await titre()), await titre())
  // modifier le prénom dans Compte (Paramètres)
  await p.getByTestId('pastille-synchro').first().click(); await p.waitForTimeout(800)
  T('P7 Compte propose de changer le prénom', (await p.getByTestId('prenom-compte').count()) === 1)
  if (await p.getByTestId('prenom-compte').count()) {
    await p.locator('#compte-prenom-modif').fill('awa'); await clic('Enregistrer'); await p.waitForTimeout(1200)
    T('P8 Le prénom modifié est enregistré', /Enregistré/.test(await txt()))
    await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: /Accueil/ }).click(); await p.waitForTimeout(800)
    T('P9 L’accueil dit « <salut> Awa »', /^(Bonjour|Bon après-midi|Bonsoir|Bon vendredi|Bon week-end) Awa$/.test(await titre()), await titre())
  }
  T('P10 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '))
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-nuage-prenom : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
