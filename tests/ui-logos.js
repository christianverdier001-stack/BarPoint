// Les logos BarPoint : dans l'app (intro, en-tête, menu PC), dans l'onglet, sur l'écran d'accueil du téléphone (PWA) et au partage.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const RACINE = new URL(URL_APP).origin
const res = []
const T = (nom, ok, info = '') => { res.push(ok); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
;(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined })
  for (const [nom, w, h] of [['téléphone', 390, 844], ['ordinateur', 1366, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage()
    const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP, { waitUntil: 'networkidle' })
    const charge = (sel) => p.evaluate((s) => { const i = document.querySelector(s); return !!i && i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 20 }, sel)
    // intro (première visite)
    T(`${nom} : le logo complet s'affiche sur l'intro`, await charge('img[alt="BarPoint"]'))
    const pas = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await pas.count()) { await pas.click(); await p.waitForTimeout(400) }
    T(`${nom} : le logo complet s'affiche dans l'app (${w >= 1024 ? 'menu latéral' : 'en-tête'})`, await charge('img[alt="BarPoint"]'))
    T(`${nom} : le logo mène à l'accueil`, (await p.getByRole('button', { name: 'BarPoint, accueil' }).count()) === 1)
    T(`${nom} : plus de dessin SVG de chope dans l'en-tête`, (await p.locator('header svg defs, aside svg defs').count()) === 0)
    T(`${nom} : aucune erreur JavaScript`, erreurs.length === 0, erreurs.join('|'))
    await ctx.close()
  }

  // onglet, partage, installation : les balises de la page et les fichiers qu'elles citent
  const ctx = await b.newContext(); const p = await ctx.newPage()
  await p.goto(URL_APP, { waitUntil: 'networkidle' })
  const tete = await p.evaluate(() => {
    const m = (s, a = 'content') => document.querySelector(s)?.getAttribute(a)
    return {
      titre: document.title, description: m('meta[name=description]'),
      og: { type: m('meta[property="og:type"]'), titre: m('meta[property="og:title"]'), image: m('meta[property="og:image"]'), l: m('meta[property="og:image:width"]'), h: m('meta[property="og:image:height"]'), url: m('meta[property="og:url"]') },
      tw: { carte: m('meta[name="twitter:card"]'), image: m('meta[name="twitter:image"]') },
      icones: [...document.querySelectorAll('link[rel~=icon]')].map((l) => ({ href: l.getAttribute('href'), tailles: l.getAttribute('sizes') })),
      apple: m('link[rel=apple-touch-icon]', 'href'),
    }
  })
  T('Le titre et la description de la page sont écrits', /BarPoint/.test(tete.titre) && (tete.description || '').length > 40, tete.titre)
  T('Partage : og:image est une adresse complète (https://…/og-image.png)', /^https:\/\/[^/]+\/og-image\.png$/.test(tete.og.image || ''), tete.og.image)
  T('Partage : même adresse pour l\'image Twitter, carte « grande image »', tete.tw.image === tete.og.image && tete.tw.carte === 'summary_large_image')
  T('Partage : titre, type et adresse du site renseignés', tete.og.type === 'website' && /BarPoint/.test(tete.og.titre) && /^https:\/\//.test(tete.og.url || ''))
  const octets = async (chemin) => p.evaluate(async (c) => { const r = await fetch(c); const blob = await r.blob(); const bmp = await createImageBitmap(blob); return { statut: r.status, type: r.headers.get('content-type'), l: bmp.width, h: bmp.height, taille: blob.size } }, chemin)
  const og = await octets('/og-image.png')
  T('Image de partage : 1200 x 630, moins de 300 Ko (WhatsApp)', og.statut === 200 && og.l === 1200 && og.h === 630 && og.taille < 300000 && String(tete.og.l) === '1200' && String(tete.og.h) === '630', JSON.stringify(og))
  T('Onglet : favicon.ico + png 32 + png 192, tous trouvés', tete.icones.length === 3 && (await Promise.all(tete.icones.map(async (i) => (await octets(i.href)).statut === 200))).every(Boolean), tete.icones.map((i) => i.href).join(' '))
  const ap = await octets(tete.apple)
  T('iPhone : icône d\'écran d\'accueil carrée 180 x 180', ap.statut === 200 && ap.l === 180 && ap.h === 180, JSON.stringify(ap))
  const man = await p.evaluate(async () => (await fetch('/manifest.webmanifest')).json())
  const dims = await Promise.all(man.icons.map(async (i) => ({ i, ...(await octets(i.src)) })))
  T('Android : chaque icône du manifeste a la taille annoncée', dims.every((d) => d.statut === 200 && `${d.l}x${d.h}` === d.i.sizes), dims.map((d) => `${d.i.purpose} ${d.l}x${d.h}`).join(', '))
  T('Android : icône « maskable » présente, fond de démarrage noir comme le logo', dims.some((d) => d.i.purpose === 'maskable') && man.background_color === '#000000', man.background_color)
  await b.close()
  console.log(`RÉSUMÉ ui-logos : ${res.filter(Boolean).length} conformes / ${res.length}`)
  process.exit(res.every(Boolean) ? 0 : 1)
})()
