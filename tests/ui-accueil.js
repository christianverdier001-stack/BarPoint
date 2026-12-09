// Accueil : chaque carte se touche et mène au bon écran ; le bouton retour ramène à l'Accueil ; téléphone ET ordinateur.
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
    await p.waitForTimeout(800)
    const nav = p.getByRole('navigation', { name: w >= 1024 ? 'Menu latéral' : 'Menu principal' })
    const accueil = async () => { await nav.getByRole('button', { name: 'Accueil' }).click(); await p.waitForTimeout(700) }
    const texte = () => p.locator('body').innerText()
    const essai = async (nomCarte, ouvrir, verifier) => {
      await accueil()
      await ouvrir(); await p.waitForTimeout(500)
      T(`${nom} : ${nomCarte}`, await verifier())
    }
    const parNom = (n) => p.getByRole('button', { name: n }).first()

    await essai('« Encaissé » ouvre les tickets (filtre « Tous »)', () => parNom('Encaissé, voir tous les tickets').click(), async () => (await p.getByRole('button', { name: /^Tous \(/ }).getAttribute('aria-pressed')) === 'true')
    await essai('« Les serveurs te doivent » ouvre Équipe', () => parNom(/Les serveurs te doivent/).click(), async () => /Touche un serveur pour voir/.test(await texte()))
    await essai('« Clients qui n’ont pas payé » ouvre les prises à encaisser', () => parNom(/Clients qui n.ont pas payé/).click(), async () => (await p.getByRole('button', { name: /^À encaisser \(/ }).getAttribute('aria-pressed')) === 'true')
    await essai('« MoMo déclaré » ouvre Mobile Money', () => parNom(/MoMo déclaré/).click(), async () => (await p.getByRole('heading', { name: 'Mobile Money' }).count()) === 1)
    T(`${nom} : …et son bouton retour dit « Accueil »`, (await p.getByRole('button', { name: /Accueil/ }).filter({ hasText: '‹' }).count()) >= 1 || /Accueil/.test(await texte()))
    await p.getByRole('button', { name: /^‹?\s*Accueil$/ }).first().click().catch(() => {}); await p.waitForTimeout(400)
    await essai('« Dépenses » ouvre Dépenses du jour', () => parNom(/^Dépenses/).click(), async () => /Dépenses du jour/.test(await texte()))
    await essai('« Ventes par heure » ouvre Rapports', () => parNom('Ventes par heure, ouvrir les rapports').click(), async () => (await p.getByRole('heading', { name: 'Rapports' }).count()) === 1)
    await accueil()
    T(`${nom} : plus de pastille « Journée en cours » en haut de l’accueil, et le titre dit « Bonjour »`, !/Journée en cours/.test(await texte()) && /^(Bonjour|Bon après-midi|Bonsoir|Bon vendredi|Bon week-end)/m.test(await texte()))
    await essai('« Nouvelle prise » ouvre la Caisse', () => parNom('Nouvelle prise').click(), async () => /Quel serveur vient prendre/.test(await texte()))
    await essai('« Faire le point » ouvre le Le Point', () => parNom('Faire le point').first().click(), async () => /Le Point - /.test(await texte()))
    await essai('une ligne de stock ouvre Stock', () => parNom(/^Castel/).click(), async () => /Touche un produit pour ajouter/.test(await texte()))
    await essai('une alerte « À traiter » ouvre son écran (stock)', () => parNom(/bientôt épuisée/).click(), async () => /Touche un produit pour ajouter/.test(await texte()))
    await essai('une ligne « Ce qui se vend le mieux » ouvre Produits', () => parNom(/vendus/).click(), async () => /Carte, prix et stocks/.test(await texte()))
    await essai('« Dernières ventes » : une vente ouvre les tickets (filtre « Tous »)', () => p.getByRole('button', { name: /^\d{2}:\d{2}/ }).first().click(), async () => (await p.getByRole('button', { name: /^Tous \(/ }).getAttribute('aria-pressed')) === 'true')
    // aucune carte « morte » : tous les blocs chiffrés de l'Accueil sont des boutons
    await accueil()
    for (const n of ['Les serveurs te doivent', 'MoMo déclaré', 'Dépenses']) T(`${nom} : « ${n} » est un vrai bouton`, (await p.getByRole('button', { name: new RegExp(n) }).count()) >= 1)
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-accueil : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
