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
  const passer = async () => { const bt = page.getByRole('button', { name: 'Passer' }).first(); if (await bt.count()) await bt.click().catch(() => {}) }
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
  T('P4 SANS RÉSEAU : l’app s’ouvre après rechargement', /BarPoint/.test(hors) && /Encaissé|Bonsoir|Passer/.test(hors), hors.slice(0, 60).replace(/\n/g, ' | '))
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
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-pwa : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage)', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(2) })
