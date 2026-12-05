// Le nom du bar en haut (à la place du logo) pour un vrai bar, et l'écran Paramètres (aussi dans le menu de gauche sur ordinateur).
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
    const pc = w >= 1024
    const versMenu = async () => { if (pc) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: 'Menu' }).click(); else await p.getByLabel('Menu', { exact: true }).first().click(); await p.waitForTimeout(300) }
    const corps = async () => p.locator('body').innerText()
    const debord = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)

    // ---- la démo garde le logo BarPoint ----
    T(`${nom} : la démo montre le logo BarPoint, pas un nom de bar à la place`, (await p.getByRole('button', { name: 'BarPoint, accueil' }).count()) === 1 && (await p.getByTestId('nom-du-bar').count()) === 0)
    if (pc) {
      const lat = p.getByRole('navigation', { name: 'Menu latéral' })
      T(`${nom} : le menu de gauche a un bouton « Paramètres »`, (await lat.getByRole('button', { name: /Paramètres/ }).count()) === 1)
      await lat.getByRole('button', { name: /Paramètres/ }).click(); await p.waitForTimeout(300)
      T(`${nom} : « Paramètres » ouvre la page (Mon bar, Moyens de paiement) et s'allume dans le menu`, /Paramètres/.test(await corps()) && /Moyens de paiement/.test(await corps()) && (await lat.getByRole('button', { name: /Paramètres/ }).getAttribute('aria-current')) === 'page' && (await lat.getByRole('button', { name: 'Menu' }).getAttribute('aria-current')) !== 'page')
    } else {
      await versMenu()
      T(`${nom} : le Menu ne répète pas la configuration (Sauvegarde, Compte, Installer, WhatsApp)`, (await p.getByText('Sauvegarde', { exact: true }).count()) === 0 && (await p.getByText('Compte et synchronisation').count()) === 0 && (await p.getByText('Installer l’application').count()) === 0 && (await p.getByText('Écrire sur WhatsApp').count()) === 0)
      T(`${nom} : le menu propose « Paramètres » (et plus « Réglages »)`, (await p.getByText('Paramètres', { exact: true }).count()) === 1 && (await p.getByText('Réglages', { exact: true }).count()) === 0)
      await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
    }
    T(`${nom} : en démo, le nom du bar et le logo ne sont pas modifiables`, (await p.locator('#param-nom-bar').count()) === 0 && (await p.getByTestId('carte-logo').count()) === 0)

    // ---- un vrai bar : son nom remplace le logo ----
    await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(300)
    T(`${nom} : en démo, Paramètres propose « Sauvegarde et copies » (pour commencer un vrai bar)`, (await p.getByRole('button', { name: 'Créer mon bar sans compte' }).count()) === 1)
    await p.getByRole('button', { name: 'Créer mon bar sans compte' }).click(); await p.waitForTimeout(300)
    await p.locator('#nom-bar').fill('Chez Kokou'); await p.getByRole('button', { name: "C'est parti" }).click(); await p.waitForTimeout(700)
    T(`${nom} : le nom « Chez Kokou » est en haut, à la place du logo BarPoint`, (await p.getByTestId('nom-du-bar').innerText()).trim() === 'Chez Kokou' && (await p.locator('header img[alt="BarPoint"], aside img[alt="BarPoint"]').count()) === 0)
    T(`${nom} : le nom mène à l'accueil et n'est pas écrit une 2e fois dessous`, (await p.getByRole('button', { name: 'Chez Kokou, accueil' }).count()) === 1 && (await p.locator('header, aside').first().getByText('Chez Kokou', { exact: true }).count()) === 1)
    T(`${nom} : plus d'étiquette DÉMO`, (await p.locator('header, aside').first().getByText('DÉMO', { exact: true }).count()) === 0)

    // ---- Paramètres d'un vrai bar ----
    if (pc) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Paramètres/ }).click()
    else { await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click() }
    await p.waitForTimeout(300)
    T(`${nom} : Paramètres d'un vrai bar : nom modifiable, sauvegarde, aide WhatsApp`, (await p.locator('#param-nom-bar').inputValue()) === 'Chez Kokou' && /Sauvegarde et copies/.test(await corps()) && /Écrire sur WhatsApp/.test(await corps()))
    T(`${nom} : pas de doublon : Paramètres ne répète ni « Carte, prix et stocks » ni « Charges du mois » (déjà dans le Menu)`, !/Carte, prix et stocks/.test(await corps()) && !/Charges du mois/.test(await corps()))
    await p.getByText('Sauvegarde et copies', { exact: true }).first().click(); await p.waitForTimeout(300)
    T(`${nom} : la page Sauvegarde ne répète pas le nom du bar (il est dans Paramètres)`, (await p.locator('#nom-bar').count()) === 0 && !/Nom du bar/.test(await corps()))
    if (pc) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Paramètres/ }).click()
    else { await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click() }
    await p.waitForTimeout(300)
    T(`${nom} : « Enregistrer » est grisé tant que le nom n'a pas changé`, await p.getByRole('button', { name: 'Enregistrer' }).isDisabled())
    await p.locator('#param-nom-bar').fill('Maquis de la Corniche du Grand Marché de Cotonou'); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(400)
    const long = (await p.getByTestId('nom-du-bar').innerText()).trim()
    T(`${nom} : un nom long est coupé à 40 lettres et ne fait pas déborder l'écran`, long.length === 40 && (await debord()) <= 0, `${long.length} / débord ${await debord()}`)
    await p.locator('#param-nom-bar').fill('Bar Le Palmier'); await p.getByRole('button', { name: 'Enregistrer' }).click(); await p.waitForTimeout(400)
    T(`${nom} : changer le nom met à jour le haut de l'écran`, (await p.getByTestId('nom-du-bar').innerText()).trim() === 'Bar Le Palmier')
    // ---- le logo du bar ----
    T(`${nom} : pas de logo au départ (pastille 🍺), et le choix d'une image est proposé`, (await p.getByTestId('logo-du-bar').count()) === 0 && (await p.getByText('Choisir une image').count()) === 1)
    // une grande image (1600 x 900) fabriquée par le navigateur
    const gros = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#c0392b'; g.fillRect(0, 0, 1600, 900); g.fillStyle = '#f1c40f'; g.beginPath(); g.arc(800, 450, 380, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1] })
    await p.locator('#param-logo').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(gros, 'base64') }); await p.waitForTimeout(800)
    T(`${nom} : l'image est réduite et devient le logo, en haut à côté du nom`, (await p.getByTestId('logo-du-bar').count()) === 1 && (await p.getByTestId('nom-du-bar').innerText()).trim() === 'Bar Le Palmier')
    const taille = await p.getByTestId('logo-du-bar').evaluate((i) => ({ src: i.src.length, w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0 }))
    T(`${nom} : le logo est léger (moins de 120 000 caractères) et ne dépasse pas 320 pixels`, taille.ok && taille.src <= 120000 && Math.max(taille.w, taille.h) <= 320 && taille.w > taille.h, JSON.stringify(taille))
    T(`${nom} : le logo ne fait pas déborder l'écran`, (await debord()) <= 0)
    await p.locator('#param-logo').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('pas une image') }); await p.waitForTimeout(500)
    T(`${nom} : un fichier qui n'est pas une image est refusé avec un message, le logo reste`, /Choisis une image/.test(await corps()) && (await p.getByTestId('logo-du-bar').count()) === 1)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(700)
    const pasL = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pasL.count()) { await pasL.click(); await p.waitForTimeout(300) }
    T(`${nom} : le logo est gardé après rechargement`, (await p.getByTestId('logo-du-bar').count()) === 1)
    if (pc) await p.getByRole('navigation', { name: 'Menu latéral' }).getByRole('button', { name: /Paramètres/ }).click()
    else { await versMenu(); await p.getByText('Paramètres', { exact: true }).first().click() }
    await p.waitForTimeout(300)
    await p.getByRole('button', { name: 'Retirer le logo' }).click(); await p.waitForTimeout(400)
    T(`${nom} : « Retirer le logo » : plus de logo en haut`, (await p.getByTestId('logo-du-bar').count()) === 0 && (await p.getByText('Choisir une image').count()) === 1)
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(700)
    const pas2 = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas2.count()) { await pas2.click(); await p.waitForTimeout(300) }
    T(`${nom} : le nom est gardé après rechargement`, (await p.getByTestId('nom-du-bar').innerText()).trim() === 'Bar Le Palmier')
    await p.getByRole('button', { name: 'Bar Le Palmier, accueil' }).click(); await p.waitForTimeout(300)
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-parametres : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
