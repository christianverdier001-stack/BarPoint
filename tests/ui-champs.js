// Champs de saisie sur téléphone : pas de zoom au toucher, rien qui déborde, et le clavier ne pousse pas l'app.
// Ce qu'on peut vérifier ici (Chromium, écran de téléphone simulé) : la taille des polices (sous 16 px l'iPhone zoome tout seul), la consigne
// « pas de zoom » dans la page, la largeur de chaque champ par rapport à son conteneur et à l'écran, et la réaction de l'app à un clavier ouvert (simulé).
// NON vérifié ici : le vrai clavier d'un iPhone.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const W of [320, 390]) {
    const profond = W === 390   // parcours complet (chaque bouton de chaque écran) à 390 px; à 320 px, les écrans seulement (assez pour voir un débordement sur le plus petit téléphone)
    const ctx = await b.newContext({ viewport: { width: W, height: 740 }, hasTouch: true, isMobile: true }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    const demarrer = async () => { await p.goto(URL_APP, { waitUntil: 'load' }); await p.waitForTimeout(250); const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(300) } }
    await demarrer()
    if (W === 320) {
      const meta = await p.evaluate(() => document.querySelector('meta[name=viewport]')?.content || '')
      T('Le navigateur reçoit la consigne « pas de zoom » (maximum-scale=1) et « le clavier réduit la page »', /maximum-scale=1/.test(meta) && /interactive-widget=resizes-content/.test(meta), meta)
    }
    const mesure = () => p.evaluate(() => {
      const out = { doc: document.documentElement.scrollWidth - innerWidth, champs: [] }
      for (const e of document.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]), textarea, select')) {
        const r = e.getBoundingClientRect(); if (!r.width) continue
        let a = e.parentElement; while (a && a !== document.body && !/(auto|scroll|hidden)/.test(getComputedStyle(a).overflowX)) a = a.parentElement
        const ar = a.getBoundingClientRect()
        out.champs.push({ id: e.id || e.getAttribute('aria-label') || e.placeholder || e.type, fs: parseFloat(getComputedStyle(e).fontSize), droite: Math.round(r.right), gauche: Math.round(r.left), W: innerWidth, hors: r.right > ar.right + 0.5 || r.left < ar.left - 0.5 })
      }
      return out
    })
    const nav = () => p.getByRole('navigation', { name: 'Menu principal' })
    const cibles = [...(await nav().getByRole('button').allInnerTexts()).map((t) => t.trim().split('\n')[0]), '__menu']
    const problemes = []; let nbChamps = 0; let feuille = null
    for (const o of cibles) {
      const ouvrir = async () => { await demarrer(); if (o === '__menu') await p.getByLabel('Menu', { exact: true }).first().click(); else await nav().getByRole('button', { name: o }).first().click(); await p.waitForTimeout(250) }
      await ouvrir()
      const noms = !profond ? [] : [...new Set((await p.locator('button:visible').allInnerTexts()).map((t) => t.trim().replace(/\s+/g, ' ')).filter((t) => t && t.length < 60))]
      for (const n of noms) {
        await ouvrir()
        try { await p.locator('button:visible').filter({ hasText: n }).first().click({ timeout: 700 }); await p.waitForTimeout(200) } catch { continue }
        const m = await mesure()
        for (const c of m.champs) { nbChamps++; if (c.droite > c.W + .5 || c.gauche < -.5 || c.fs < 16 || c.hors || m.doc > 0) problemes.push(`${o} / ${n} / ${c.id} : ${JSON.stringify({ ...c, doc: m.doc })}`) }
        // toucher chaque champ : la page ne doit pas glisser de côté
        const champs = p.locator('[role=dialog] input:visible, [role=dialog] textarea:visible')
        if (!feuille && (await champs.count()) > 0) feuille = { o, n }
      }
    }
    if (!profond) { for (const o of cibles) { await demarrer(); if (o === '__menu') await p.getByLabel('Menu', { exact: true }).first().click(); else await nav().getByRole('button', { name: o }).first().click(); await p.waitForTimeout(200); const m = await mesure(); for (const c of m.champs) { nbChamps++; if (c.droite > c.W + .5 || c.gauche < -.5 || c.fs < 16 || c.hors || m.doc > 0) problemes.push(`${o} / ${c.id}`) } } }
    T(`${W} px : ${nbChamps} champs mesurés sur ${profond ? 'tous les écrans de la démo et chacun de leurs boutons' : 'tous les écrans de la démo'}, aucun ne dépasse son conteneur ou l'écran, aucune police sous 16 px`, nbChamps > (profond ? 20 : 0) && problemes.length === 0, problemes.slice(0, 3).join(' | '))
    // ---- un clavier ouvert (simulé) : l'app tient dans la zone qui reste, une fenêtre ne passe pas derrière ----
    if (feuille) {
      await demarrer()
      if (feuille.o === '__menu') await p.getByLabel('Menu', { exact: true }).first().click(); else await nav().getByRole('button', { name: feuille.o }).first().click()
      await p.waitForTimeout(250); await p.locator('button:visible').filter({ hasText: feuille.n }).first().click(); await p.waitForTimeout(300)
      const champ = p.locator('[role=dialog] input:visible, [role=dialog] textarea:visible').first()
      await champ.focus(); await p.waitForTimeout(100)
      const sx = await p.evaluate(() => window.scrollX)
      T(`${W} px : toucher un champ ne fait pas glisser la page de côté`, sx === 0, `scrollX=${sx}`)
      await p.evaluate(() => { Object.defineProperty(window.visualViewport, 'height', { get: () => 380, configurable: true }); window.visualViewport.dispatchEvent(new Event('resize')) })
      await p.waitForTimeout(150)
      const k = await p.evaluate(() => { const d = document.querySelector('[role=dialog]'); const r = d?.getBoundingClientRect(); return { classe: document.documentElement.classList.contains('clavier'), racine: Math.round(document.getElementById('root').getBoundingClientRect().height), bas: r ? Math.round(r.bottom) : null, haut: r ? Math.round(r.top) : null } })
      T(`${W} px : clavier ouvert (zone visible de 380 px) : l'app se réduit à cette zone`, k.classe && k.racine === 380, JSON.stringify(k))
      T(`${W} px : … et la fenêtre de saisie reste entièrement au-dessus du clavier`, k.bas !== null && k.bas <= 381 && k.haut >= 0, JSON.stringify(k))
      await p.evaluate(() => { delete window.visualViewport.height; window.visualViewport.dispatchEvent(new Event('resize')) })
      await p.waitForTimeout(150)
      const k2 = await p.evaluate(() => ({ classe: document.documentElement.classList.contains('clavier'), racine: Math.round(document.getElementById('root').getBoundingClientRect().height), H: innerHeight }))
      T(`${W} px : clavier refermé : l'app reprend toute la hauteur`, !k2.classe && k2.racine === k2.H, JSON.stringify(k2))
    } else if (profond) T(`${W} px : une fenêtre de saisie a pu être ouverte pour le test du clavier`, false, 'aucune trouvée')
    T(`${W} px : aucune erreur JavaScript`, erreurs.length === 0, erreurs.slice(0, 2).join(' | '))
    await ctx.close()
  }
  await b.close()
  console.log(`RÉSUMÉ ui-champs : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})().catch((e) => { console.log('ECHEC (plantage du test)', e.message); process.exit(1) })
