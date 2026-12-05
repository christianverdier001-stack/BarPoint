// L'app installable et ouvrable sans réseau, y compris APRÈS une mise à jour (le cas où un service worker mal écrit casse tout).
const { chromium } = require('playwright')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const URL = 'http://localhost:8768/'
const attendre = async (f, ms = 8000) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* encore */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, 150)) } }
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
  const page = await ctx.newPage()
  const erreurs = []
  page.on('pageerror', (e) => erreurs.push(e.message))
  const passer = async () => { const bt = page.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await bt.count()) await bt.click().catch(() => {}) }
  const versionMenu = async () => { await passer(); await page.getByRole('button', { name: 'Menu', exact: true }).click(); await page.waitForTimeout(250); const t = await page.locator('body').innerText(); await page.getByRole('button', { name: 'Accueil' }).first().click().catch(() => {}); return (t.match(/BarPoint · version (\S+)/) || [])[1] }

  await page.goto(URL)
  const actif = await attendre(async () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active))
  T('P1 Le service worker s’installe', !!actif)
  const m = await page.evaluate(async () => { const r = await fetch('/manifest.webmanifest'); const j = await r.json(); const ic = await Promise.all(j.icons.map(async (i) => (await fetch(i.src)).status)); return { nom: j.name, display: j.display, icones: ic, lien: document.querySelector('link[rel=manifest]')?.getAttribute('href') } })
  T('P2 Manifeste valide, mode application, icônes présentes', m.nom === 'BarPoint' && m.display === 'standalone' && m.icones.every((s) => s === 200) && m.lien === '/manifest.webmanifest', JSON.stringify(m))
  await page.reload(); await page.waitForTimeout(800)
  const vA = await versionMenu()
  T('P3 Version A affichée en ligne', vA === 'démo', String(vA))

  await ctx.setOffline(true)
  await page.reload(); await page.waitForTimeout(900)
  const hors = await page.locator('body').innerText()
  const logoHors = await page.evaluate(() => { const i = document.querySelector('img[alt="BarPoint"]'); return !!i && i.complete && i.naturalWidth > 0 })
  T('P4 SANS RÉSEAU : l’app s’ouvre après rechargement, logo compris', logoHors && /Encaissé|Bonsoir|Essayer la démo/.test(hors), hors.slice(0, 60).replace(/\n/g, ' | '))
  T('P5 SANS RÉSEAU : les polices et styles sont là (page stylée)', await page.evaluate(() => getComputedStyle(document.body).fontFamily.includes('Inter') || document.fonts.size > 0))
  await ctx.setOffline(false)

  // mise à jour : le serveur sert maintenant la version B
  await page.evaluate(() => fetch('/__basculer', { method: 'POST' }).catch(() => {}))
  await page.reload(); await page.waitForTimeout(3000)      // cette ouverture montre encore A (copie du téléphone) et va chercher B derrière
  const vA2 = await versionMenu()
  T('P6 Ouverture juste après la mise en ligne : l’ancienne version s’affiche tout de suite (pas d’attente du réseau)', vA2 === 'démo', String(vA2))
  // B n'a JAMAIS été ouverte : seulement téléchargée en arrière-plan. On coupe le réseau : elle doit s'ouvrir quand même.
  await ctx.setOffline(true)
  await page.reload(); await page.waitForTimeout(1200)
  const horsB = await versionMenu().catch(() => 'plantage')
  T('P7 SANS RÉSEAU, version B jamais ouverte avant : elle s’ouvre (ses fichiers ont été gardés d’avance)', horsB === 'B', String(horsB))
  const req = await page.evaluate(async () => { try { await fetch('https://exemple.invalid/x'); return 'ok' } catch { return 'echec-reseau' } })
  T('P8 Une requête vers un autre site n’est pas avalée par le service worker (erreur réseau normale)', req === 'echec-reseau', req)
  await ctx.setOffline(false)
  T('P9 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join(' | '))
  // ---- Mise à jour EN DIRECT : A est ouverte, B vient d'être publiée → bandeau évident → un clic → B s'affiche, et elle marche sans réseau
  await page.evaluate(() => fetch('/__revenir', { method: 'POST' }).catch(() => {}))
  const ctx2 = await b.newContext({ viewport: { width: 390, height: 844 } })
  const p2 = await ctx2.newPage(); const err2 = []; p2.on('pageerror', (e) => err2.push(e.message))
  const version2 = async () => { const bt = p2.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await bt.count()) await bt.click().catch(() => {}); await p2.getByRole('button', { name: 'Menu', exact: true }).click(); await p2.waitForTimeout(250); const t = await p2.locator('body').innerText(); await p2.getByRole('button', { name: 'Accueil' }).first().click().catch(() => {}); return (t.match(/BarPoint · version (\S+)/) || [])[1] }
  await p2.goto(URL)
  await attendre(async () => p2.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.active))
  await p2.reload(); await p2.waitForTimeout(900)
  T('P10 Version A ouverte (nouveau téléphone)', (await version2()) === 'démo')
  const banniere = p2.getByRole('alert').filter({ hasText: 'Nouvelle version disponible' })
  T('P11 Tant que rien n’est publié : pas de bandeau', (await banniere.count()) === 0)
  await p2.evaluate(() => fetch('/__basculer', { method: 'POST' }).catch(() => {}))      // on publie B pendant que A est ouverte
  await p2.evaluate(() => window.dispatchEvent(new Event('focus')))                      // la personne revient dans l'app
  T('P12 B publiée : le bandeau « Nouvelle version disponible » apparaît sans recharger', !!(await attendre(async () => (await banniere.count()) === 1, 6000)))
  await p2.getByRole('button', { name: 'Mettre à jour maintenant' }).click()
  await p2.waitForLoadState('load'); await p2.waitForTimeout(1500)
  T('P13 Après « Mettre à jour » : la version B s’affiche (pas l’ancienne copie)', (await version2()) === 'B')
  T('P14 Le bandeau a disparu', (await banniere.count()) === 0)
  await ctx2.setOffline(true)
  await p2.reload(); await p2.waitForTimeout(1200)
  T('P15 Après la mise à jour, B s’ouvre aussi SANS réseau', (await version2().catch(() => 'plantage')) === 'B')
  await ctx2.setOffline(false)
  T('P16 Aucune erreur JavaScript pendant la mise à jour', err2.length === 0, err2.join(' | '))
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-pwa : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
