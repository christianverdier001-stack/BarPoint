// Sauvegarde : copie automatique (jour / semaine / mois / jamais), liste des copies du téléphone, restauration.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) }
    const versMenu = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); else await p.getByLabel('Menu', { exact: true }).first().click(); await p.waitForTimeout(300) }
    const versParametres = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Paramètres/ }).click(); else { await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click() } await p.waitForTimeout(300) }
    const versSauvegarde = async () => { await versParametres(); await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(400) }
    const nomGarde = () => p.evaluate(() => JSON.parse(localStorage.getItem('barpoint-sauvegarde')).etat.nomBar)
    const nbCopies = () => p.locator('[data-testid="copies-auto"] li').count()
    const choisir = async (n) => { await p.getByRole('radio', { name: n }).click(); await p.waitForTimeout(600) }

    // démo : pas de copie automatique proposée
    await versSauvegarde()
    T(`${nom} : en démo, pas de réglage de copie automatique`, (await p.getByText('Copie automatique').count()) === 0)
    await p.getByRole('button', { name: 'Créer mon bar sans compte' }).click(); await p.waitForTimeout(300)
    await p.locator('#nom-bar').fill('Chez Test'); await p.getByRole('button', { name: "C'est parti" }).click(); await p.waitForTimeout(600)
    await versSauvegarde()

    T(`${nom} : les 4 choix sont là`, (await p.getByRole('radiogroup', { name: 'Fréquence de la copie automatique' }).getByRole('radio').allInnerTexts()).map((x) => x.trim()).join('|') === 'Chaque jour|Chaque semaine|Chaque mois|Jamais')
    T(`${nom} : « Chaque semaine » est choisi par défaut`, (await p.getByRole('radio', { name: 'Chaque semaine' }).getAttribute('aria-checked')) === 'true')
    await choisir('Chaque jour')
    T(`${nom} : « Chaque jour » choisi, une première copie est faite tout de suite`, (await p.getByRole('radio', { name: 'Chaque jour' }).getAttribute('aria-checked')) === 'true' && (await nbCopies()) === 1, `copies=${await nbCopies()}`)
    await choisir('Chaque mois'); await choisir('Chaque jour')
    T(`${nom} : changer de choix ne fait pas de copie en trop le même jour`, (await nbCopies()) === 1, `copies=${await nbCopies()}`)

    // fausse manœuvre puis retour en arrière avec la copie automatique
    await versParametres(); await p.locator('#param-nom-bar').fill('Nom changé par erreur'); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(700)
    T(`${nom} : le nom a bien changé`, (await nomGarde()) === 'Nom changé par erreur')
    await versSauvegarde()
    await p.getByRole('button', { name: /Restaurer la copie du/ }).click(); await p.waitForTimeout(300)
    T(`${nom} : la fenêtre montre la copie « Chez Test »`, /Chez Test/.test(await p.locator('body').innerText()))
    await p.getByRole('button', { name: 'Oui, restaurer' }).click(); await p.waitForTimeout(900)
    T(`${nom} : après restauration, le bar est revenu à « Chez Test »`, (await nomGarde()) === 'Chez Test', await nomGarde())

    // le réglage survit à un rechargement, et pas de nouvelle copie le même jour
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(800)
    await versSauvegarde()
    T(`${nom} : après rechargement, « Chaque jour » est toujours choisi`, (await p.getByRole('radio', { name: 'Chaque jour' }).getAttribute('aria-checked')) === 'true')
    T(`${nom} : et toujours une seule copie (déjà faite aujourd'hui)`, (await nbCopies()) === 1, `copies=${await nbCopies()}`)

    await choisir('Jamais')
    T(`${nom} : « Jamais » : le réglage le dit et la liste disparaît`, /Désactivée/.test(await p.locator('body').innerText()) && (await p.locator('[data-testid="copies-auto"]').count()) === 0)
    T(`${nom} : le texte ne dit plus que les données ne sont que sur le téléphone sans proposer le compte`, /Compte et synchronisation/.test(await p.locator('body').innerText()))
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-copie-auto : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
