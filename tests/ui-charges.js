// Charges du mois : loyer, électricité, eau, internet. Démo (exemples), vrai bar (départ vide), payer, corriger, annuler, ajouter, rapports.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const MOIS = (d) => d.toLocaleDateString('fr-FR', { month: 'long' })
const nbDe = (t, re) => { const m = t.replace(/\s/g, '').match(re); return m ? Number(m[1]) : null }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  const auj = new Date(), moisAvant = new Date(auj.getFullYear(), auj.getMonth() - 1, 1)
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) }
    const versMenu = async () => { if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); else await p.getByLabel('Menu', { exact: true }).first().click(); await p.waitForTimeout(300) }
    const corps = async () => p.locator('body').innerText()
    const reste = async () => nbDe(await p.getByTestId('resume-charges').innerText(), /Resteàpayer(\d+)FCFA/i)
    const ligne = (n) => p.getByRole('button', { name: new RegExp(`^${n},`) })

    // ---- l'accueil de la démo prévient d'une charge qui arrive ----
    T(`${nom} : l'accueil prévient d'une charge à payer bientôt (Internet)`, /Internet.*à payer (avant le|aujourd)|\d+ charges du mois à payer[\s\S]*Internet/i.test(await corps())) // seule, ou groupée avec l'électricité quand les deux arrivent à échéance (selon le jour du mois)
    await p.getByRole('button', { name: /Internet.*à payer|charges du mois à payer/i }).first().click(); await p.waitForTimeout(400)
    T(`${nom} : toucher l'alerte ouvre les charges du mois`, /Charges du mois/i.test(await corps()) && (await p.getByTestId('resume-charges').count()) === 1)

    // ---- la démo : 4 charges d'exemple ----
    T(`${nom} : la démo montre Loyer, Électricité, Eau, Internet`, (await Promise.all(['Loyer', 'Électricité', 'Eau', 'Internet'].map(async (n) => (await ligne(n).count()) === 1))).every(Boolean))
    T(`${nom} : le loyer est payé, internet à payer`, /Loyer.*, payé$/.test(await ligne('Loyer').getAttribute('aria-label')) && /Internet.*à payer$/.test(await ligne('Internet').getAttribute('aria-label')))
    const r0 = await reste()
    T(`${nom} : « Reste à payer » = électricité (estimée d'après le mois dernier, 47 500) + eau + internet = 80 500`, r0 === 80500, String(r0))
    T(`${nom} : l'électricité (variable) montre « ≈ » et « facture variable »`, /≈/.test(await ligne('Électricité').innerText()) && /facture variable/.test(await ligne('Électricité').innerText()))
    T(`${nom} : chaque ligne à payer a un bouton « Payer » sous son statut « À payer » (Internet, Électricité, Eau), pas le loyer payé`, (await Promise.all(['Internet', 'Électricité', 'Eau'].map((n) => p.getByRole('button', { name: `Payer ${n}`, exact: true }).count()))).every((c) => c === 1) && (await p.getByRole('button', { name: 'Payer Loyer', exact: true }).count()) === 0)

    // ---- payer : une charge fixe d'un seul geste ----
    await p.getByRole('button', { name: 'Payer Internet' }).click(); await p.waitForTimeout(400)
    T(`${nom} : un seul geste : Internet est payé 25 000, le reste baisse d'autant`, /Internet.*, payé$/.test(await ligne('Internet').getAttribute('aria-label')) && (await reste()) === r0 - 25000 && (await p.getByRole('button', { name: 'Payer Internet' }).count()) === 0, String(await reste()))
    // ---- le variable demande la facture : la fenêtre propose l'estimation ----
    await ligne('Eau').click(); await p.waitForTimeout(300)
    T(`${nom} : pour l'eau (variable), la fenêtre demande la facture et rappelle l'estimation`, /Montant de la facture/.test(await corps()) && /Estimation d.après le dernier paiement/.test(await corps()))
    await p.locator('#charge-facture').fill('9 400')
    T(`${nom} : le montant « Je paie maintenant » suit la facture (9 400)`, (await p.locator('#charge-paye').inputValue()).replace(/\D/g, '') === '9400')
    await p.getByRole('button', { name: 'Marquer comme payé' }).click(); await p.waitForTimeout(400)
    T(`${nom} : l'eau est payée avec la vraie facture (9 400), plus d'estimation`, /9\s?400/.test(await ligne('Eau').innerText()) && !/≈/.test(await ligne('Eau').innerText()))

    // ---- corriger le montant (l'électricité change chaque mois) ----
    await p.getByRole('button', { name: 'Payer Électricité', exact: true }).click(); await p.waitForTimeout(300)
    T(`${nom} : « Payer » sur l'électricité ouvre la fenêtre de la facture`, (await p.locator('#charge-facture').count()) === 1)
    await p.locator('#charge-facture').fill('52 300'); await p.getByRole('button', { name: 'Marquer comme payé' }).click(); await p.waitForTimeout(400)
    T(`${nom} : l'électricité payée 52 300 (autre que l'habituel)`, /52\s?300/.test(await ligne('Électricité').innerText()) && /payé$/.test(await ligne('Électricité').getAttribute('aria-label')))
    // erreur de facture : on retire le paiement, puis on le note de nouveau avec le bon montant
    await ligne('Électricité').click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Marquer comme non payé' }).click(); await p.waitForTimeout(400)
    await p.getByRole('button', { name: 'Payer Électricité', exact: true }).click(); await p.waitForTimeout(300)
    await p.locator('#charge-facture').fill('54 000'); await p.getByRole('button', { name: 'Marquer comme payé' }).click(); await p.waitForTimeout(400)
    T(`${nom} : corriger la facture (retirer puis re-noter : 54 000)`, /54\s?000/.test(await ligne('Électricité').innerText()) && /payé$/.test(await ligne('Électricité').getAttribute('aria-label')))

    // ---- une erreur : « Marquer comme non payé », en un geste ----
    await ligne('Internet').click(); await p.waitForTimeout(300)
    T(`${nom} : sur une charge payée, la fenêtre propose « Marquer comme non payé »`, (await p.getByRole('button', { name: 'Marquer comme non payé' }).count()) === 1)
    const r1 = await reste()
    await p.getByRole('button', { name: 'Marquer comme non payé' }).click(); await p.waitForTimeout(400)
    T(`${nom} : un seul geste : Internet redevient « à payer », le reste remonte de 25 000`, /Internet.*à payer$/.test(await ligne('Internet').getAttribute('aria-label')) && (await reste()) === r1 + 25000, String(await reste()))
    T(`${nom} : et le bouton « Payer » est de retour`, (await p.getByRole('button', { name: 'Payer Internet', exact: true }).count()) === 1)

    // ---- payer en plusieurs fois : le propriétaire paie une partie, puis le reste ----
    const r2 = await reste()
    await ligne('Internet').click(); await p.waitForTimeout(300)
    T(`${nom} : la fenêtre propose « Je paie maintenant » avec tout le montant (25 000)`, (await p.locator('#charge-paye').inputValue()).replace(/\D/g, '') === '25000')
    await p.locator('#charge-paye').fill('10 000'); await p.waitForTimeout(150)
    T(`${nom} : en écrivant moins, la fenêtre annonce ce qui restera (15 000)`, /il restera.*15\s?000/i.test(await corps()) && (await p.getByRole('button', { name: 'Enregistrer ce paiement' }).count()) === 1)
    await p.getByRole('button', { name: 'Enregistrer ce paiement' }).click(); await p.waitForTimeout(400)
    const ti = await ligne('Internet').innerText()
    T(`${nom} : Internet est « Partiel » : payé 10 000, reste 15 000, et le « Reste à payer » baisse de 10 000`, /Payé\s*10\s?000.*reste\s*15\s?000/i.test(ti.replace(/\n/g, ' ')) && /partiellement payé$/.test(await ligne('Internet').getAttribute('aria-label')) && (await reste()) === r2 - 10000 && (await p.getByText('Partiel', { exact: true }).count()) >= 1, `${await reste()} ${ti.replace(/\s+/g, ' ')}`)
    await p.getByRole('button', { name: 'Payer Internet', exact: true }).click(); await p.waitForTimeout(300)
    T(`${nom} : « Payer » sur une charge partielle propose le reste (15 000)`, (await p.locator('#charge-paye').inputValue()).replace(/\D/g, '') === '15000')
    await p.getByRole('button', { name: 'Marquer comme payé' }).click(); await p.waitForTimeout(400)
    T(`${nom} : le reste payé, Internet est payé en entier (25 000)`, /Internet.*, payé$/.test(await ligne('Internet').getAttribute('aria-label')) && ((await reste()) === r2 - 25000 || (r2 === 25000 && /Tout est payé/i.test(await p.getByTestId('resume-charges').innerText()))), `${await ligne('Internet').getAttribute('aria-label')} ${await reste()} ${r2}`)
    await ligne('Internet').click(); await p.waitForTimeout(300)
    T(`${nom} : l'historique montre les 2 paiements, chacun avec « Retirer »`, (await p.getByRole('button', { name: /^Retirer le paiement de/ }).count()) === 2)
    await p.getByRole('button', { name: /^Retirer le paiement de 15/ }).click(); await p.waitForTimeout(400)
    T(`${nom} : retirer le 2e paiement : Internet redevient partiel (reste 15 000)`, /partiellement payé$/.test(await ligne('Internet').getAttribute('aria-label')) && (await reste()) === r2 - 10000)
    await ligne('Internet').click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: /^Retirer le paiement de 10/ }).click(); await p.waitForTimeout(400)
    T(`${nom} : tout retiré : Internet est de nouveau « à payer »`, /Internet.*à payer$/.test(await ligne('Internet').getAttribute('aria-label')) && (await reste()) === r2)

    // ---- ajouter une charge écrite à la main, et refuser un doublon ----
    await p.getByRole('button', { name: '+ Ajouter une charge' }).click(); await p.waitForTimeout(300)
    T(`${nom} : fixe / variable : « Fixe » choisi d'office ; Canal+ est proposé`, (await p.getByRole('radio', { name: /^Fixe/ }).getAttribute('aria-checked')) === 'true' && (await p.getByRole('button', { name: 'Canal+', exact: true }).count()) === 1)
    T(`${nom} : un cadre de texte libre est toujours là, et les noms déjà pris ne sont pas proposés`, (await p.locator('#charge-nom').count()) === 1 && (await p.getByRole('button', { name: 'Loyer', exact: true }).count()) === 0)
    await p.locator('#charge-nom').fill('loyer'); await p.locator('#charge-montant').fill('5000')
    await p.getByRole('button', { name: 'Ajouter cette charge' }).click(); await p.waitForTimeout(250)
    T(`${nom} : un nom déjà pris (« loyer ») est refusé avec un message`, /existe déjà/.test(await corps()))
    await p.locator('#charge-nom').fill('Gardiennage'); await p.locator('#charge-montant').fill('12 000'); await p.locator('#charge-jour').fill('28')
    await p.getByRole('radio', { name: /^Variable/ }).click()
    await p.getByRole('button', { name: 'Ajouter cette charge' }).click(); await p.waitForTimeout(400)
    T(`${nom} : « Gardiennage » est ajoutée (variable), à payer avant le 28, sans bouton rapide`, /Gardiennage.*à payer$/.test(await ligne('Gardiennage').getAttribute('aria-label')) && /avant le 28/.test(await ligne('Gardiennage').innerText()) && /facture variable/.test(await ligne('Gardiennage').innerText()) && (await p.getByRole('button', { name: 'Marquer Gardiennage comme payé' }).count()) === 0)

    // ---- imprévus : une dépense d'un seul mois, qui ne revient pas ----
    T(`${nom} : la démo montre « Imprévus du mois » avec « Réparation du frigo » 35 000`, /Imprévus du mois/.test(await corps()) && (await p.getByRole('button', { name: /^Imprévu : Réparation du frigo, 35/ }).count()) === 1 && nbDe(await p.getByTestId('total-imprevus').innerText(), /(\d+)FCFA/) === 35000)
    const resteAvantImprevu = await reste()
    await p.getByRole('button', { name: '+ Ajouter un imprévu' }).click(); await p.waitForTimeout(300)
    T(`${nom} : la fenêtre propose des choix et un cadre de texte libre`, (await p.locator('#imprevu-label').count()) === 1 && (await p.getByRole('button', { name: 'Plomberie', exact: true }).count()) === 1)
    await p.getByRole('button', { name: 'Ajouter cet imprévu' }).click(); await p.waitForTimeout(250)
    T(`${nom} : sans texte, un message explique ce qui manque`, /Écris ce qui s’est passé/.test(await corps()))
    await p.getByRole('button', { name: 'Plomberie', exact: true }).click()
    await p.getByRole('button', { name: 'Ajouter cet imprévu' }).click(); await p.waitForTimeout(250)
    T(`${nom} : sans montant, un message explique ce qui manque`, /Écris le montant payé/.test(await corps()))
    await p.locator('#imprevu-label').fill('Plombier, fuite sous l’évier'); await p.locator('#imprevu-montant').fill('12 500')
    await p.getByRole('button', { name: 'Ajouter cet imprévu' }).click(); await p.waitForTimeout(400)
    T(`${nom} : l'imprévu est ajouté et le total passe à 47 500`, (await p.getByRole('button', { name: /^Imprévu : Plombier/ }).count()) === 1 && nbDe(await p.getByTestId('total-imprevus').innerText(), /(\d+)FCFA/) === 47500)
    T(`${nom} : l'imprévu ne change pas « Reste à payer » des charges`, (await reste()) === resteAvantImprevu)
    await p.getByRole('button', { name: /^Imprévu : Plombier/ }).click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Retirer cet imprévu' }).click(); await p.waitForTimeout(400)
    T(`${nom} : « Retirer cet imprévu » d'un seul geste : il disparaît, le total revient à 35 000`, (await p.getByRole('button', { name: /^Imprévu : Plombier/ }).count()) === 0 && nbDe(await p.getByTestId('total-imprevus').innerText(), /(\d+)FCFA/) === 35000)

    // ---- les mois : le dernier est entièrement payé, le suivant n'existe pas ----
    T(`${nom} : « mois suivant » est bloqué sur le mois en cours`, await p.getByRole('button', { name: 'Mois suivant' }).isDisabled())
    await p.getByRole('button', { name: 'Mois précédent' }).click(); await p.waitForTimeout(300)
    T(`${nom} : le mois dernier (${MOIS(moisAvant)}) : tout est payé, Gardiennage n'y est pas`, new RegExp(MOIS(moisAvant), 'i').test(await corps()) && /Tout est payé/i.test(await p.getByTestId('resume-charges').innerText()) && (await ligne('Gardiennage').count()) === 0)

    T(`${nom} : le mois dernier n'a aucun imprévu`, /Aucun imprévu ce mois-là/.test(await corps()))
    await p.getByRole('button', { name: '+ Ajouter un imprévu' }).click(); await p.waitForTimeout(300)
    await p.locator('#imprevu-label').fill('Panne de groupe'); await p.locator('#imprevu-montant').fill('40 000')
    await p.getByRole('button', { name: 'Ajouter cet imprévu' }).click(); await p.waitForTimeout(400)
    T(`${nom} : un imprévu ajouté sur le mois dernier reste sur le mois dernier`, nbDe(await p.getByTestId('total-imprevus').innerText(), /(\d+)FCFA/) === 40000)
    await p.getByRole('button', { name: 'Mois suivant' }).click(); await p.waitForTimeout(300)
    T(`${nom} : et n'apparaît pas ce mois-ci (35 000)`, nbDe(await p.getByTestId('total-imprevus').innerText(), /(\d+)FCFA/) === 35000)
    await p.getByRole('button', { name: 'Mois précédent' }).click(); await p.waitForTimeout(300)

    // ---- Rapports : le résultat du mois après charges ----
    if (w >= 1024) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Rapports/ }).click(); else { await versMenu(); await p.getByText('Rapports', { exact: true }).first().click() } await p.waitForTimeout(500)
    await p.getByRole('tab', { name: new RegExp(`^${MOIS(moisAvant)}`, 'i') }).click(); await p.waitForTimeout(400)
    const carte = p.getByTestId('resultat-mois')
    const tc = await carte.innerText()
    T(`${nom} : Rapports du mois dernier : bénéfice, charges 230 500, imprévus 40 000 et résultat`, /Bénéfice des journées/.test(tc) && nbDe(tc, /Chargesdumois−(\d+)FCFA/i) === 230500 && nbDe(tc, /Imprévusdumois−(\d+)FCFA/i) === 40000 && (await p.getByTestId('resultat-chiffre').count()) === 1, tc.replace(/\s+/g, ' ').slice(0, 140))
    { const flat = tc.replace(/\s/g, ''); const be = nbDe(tc, /Bénéficedesjournées(\d+)FCFA/i), re = nbDe(flat, /Résultat(-?\d+)FCFA/i); T(`${nom} : résultat = bénéfice − charges − imprévus`, be != null && re === be - 230500 - 40000, `${be} ${re}`) }
    await ctx.close()
    T(`${nom} : aucune erreur JavaScript (démo)`, erreurs.length === 0, erreurs.join('|'))
  }

  // ---- un vrai bar démarre sans charge, et garde celles qu'on ajoute ----
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) }
    const versMenu = async () => { await p.getByLabel('Menu', { exact: true }).first().click(); await p.waitForTimeout(300) }
    await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(250); await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Créer mon bar sans compte' }).click(); await p.waitForTimeout(300)
    await p.locator('#nom-bar').fill('Chez Test'); await p.getByRole('button', { name: "C'est parti" }).click(); await p.waitForTimeout(600)
    await versMenu()
    T('Vrai bar : le menu propose les charges, sans rien dedans', /Charges du mois/.test(await p.locator('body').innerText()) && /Loyer, électricité, eau, internet/.test(await p.locator('body').innerText()))
    await p.getByText('Charges du mois', { exact: true }).first().click(); await p.waitForTimeout(400)
    T('Vrai bar : « Aucune charge pour l\'instant »', /Aucune charge pour l’instant/.test(await p.locator('body').innerText()))
    await p.getByRole('button', { name: '+ Ajouter une charge' }).click(); await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Loyer', exact: true }).click(); await p.locator('#charge-montant').fill('150000'); await p.locator('#charge-jour').fill('5')
    await p.getByRole('button', { name: 'Ajouter cette charge' }).click(); await p.waitForTimeout(500)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(700)
    const pas2 = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas2.count()) { await pas2.click(); await p.waitForTimeout(300) }
    await versMenu(); await p.getByText('Charges du mois', { exact: true }).first().click(); await p.waitForTimeout(400)
    T('Vrai bar : le loyer ajouté (chip + montant + jour) est gardé après rechargement', (await p.getByRole('button', { name: /^Loyer,/ }).count()) === 1 && /150\s?000/.test(await p.getByRole('button', { name: /^Loyer,/ }).innerText()))
    await p.getByRole('button', { name: '+ Ajouter un imprévu' }).click(); await p.waitForTimeout(300)
    await p.locator('#imprevu-label').fill('Frigo en panne'); await p.locator('#imprevu-montant').fill('20000')
    await p.getByRole('button', { name: 'Ajouter cet imprévu' }).click(); await p.waitForTimeout(500)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(700)
    const pas3 = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas3.count()) { await pas3.click(); await p.waitForTimeout(300) }
    await versMenu(); await p.getByText('Charges du mois', { exact: true }).first().click(); await p.waitForTimeout(400)
    T('Vrai bar : l\'imprévu (20 000) est gardé après rechargement', (await p.getByRole('button', { name: /^Imprévu : Frigo en panne/ }).count()) === 1)
    await versMenu(); await p.getByText('Rapports', { exact: true }).first().click(); await p.waitForTimeout(500)
    await p.getByRole('tab', { name: new RegExp(`^${MOIS(auj)}`, 'i') }).click().catch(() => {}); await p.waitForTimeout(300)
    T('Vrai bar : Rapports du mois en cours montre les charges (150 000) et note que le mois n\'est pas fini', /Charges du mois/.test(await p.locator('body').innerText()) && /150\s?000/.test(await p.getByTestId('resultat-mois').innerText()) && /Imprévus du mois/.test(await p.getByTestId('resultat-mois').innerText()) && /pas fini/.test(await p.getByTestId('resultat-mois').innerText()))
    T('Vrai bar : aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-charges : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
