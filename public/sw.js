// BarPoint : service worker. Rôle : ouvrir l'app même sans réseau, après une première ouverture avec réseau.
// Règles simples (un service worker qui se trompe peut bloquer une app, donc on reste prudent) :
//   - on ne touche QUE les pages et fichiers de BarPoint lui-même. Jamais Supabase, jamais un autre site : leurs requêtes passent telles quelles ;
//   - les fichiers « assets/xxxx » ont un nom qui change à chaque version : on les garde sans limite, on ne les redemande jamais ;
//   - la page d'accueil : on montre tout de suite la copie du téléphone, et on va chercher la nouvelle version en arrière-plan
//     (elle sert à l'ouverture suivante). On garde aussi les fichiers de cette nouvelle version, pour que l'ouverture suivante marche sans réseau.
const CACHE = 'barpoint-v1'
const BASE = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png', '/favicon-32.png', '/logo-splash.png']

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE)
    await Promise.allSettled(BASE.map((u) => c.add(new Request(u, { cache: 'reload' }))))
    await garderLesFichiers(c, await (await c.match('/'))?.text())
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

// Les fichiers de la page (assets/...) cités dans son HTML : tous gardés
async function garderLesFichiers(cache, html) {
  if (!html) return
  const urls = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]))]
  await Promise.allSettled(urls.map(async (u) => { if (!(await cache.match(u))) await cache.add(new Request(u, { cache: 'reload' })) }))
  // les polices sont citées dans le fichier de styles, pas dans la page : on les garde aussi
  for (const u of urls.filter((x) => x.endsWith('.css'))) {
    const css = await (await cache.match(u))?.text()
    const polices = [...new Set([...(css || '').matchAll(/url\((\/assets\/[^)]+)\)/g)].map((m) => m[1]))]
    await Promise.allSettled(polices.map(async (f) => { if (!(await cache.match(f))) await cache.add(new Request(f, { cache: 'reload' })) }))
  }
}

self.addEventListener('fetch', (e) => {
  const r = e.request
  if (r.method !== 'GET') return
  const u = new URL(r.url)
  if (u.origin !== self.location.origin) return          // Supabase et le reste : hors de notre contrôle
  if (u.pathname === '/sw.js' || u.pathname === '/version.json') return   // jamais une copie : sert justement à savoir s'il y a du nouveau
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      const copie = await c.match('/')
      const frais = fetch('/', { cache: 'no-store' }).then(async (rep) => {
        if (rep.ok) { const html = await rep.clone().text(); await garderLesFichiers(c, html); await c.put('/', rep.clone()) }
        return rep
      }).catch(() => null)
      if (copie) { e.waitUntil(frais); return copie }       // copie du téléphone tout de suite, mise à jour derrière
      return (await frais) || new Response('BarPoint : ouvre l’app une première fois avec du réseau.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
    })())
    return
  }
  if (u.pathname.startsWith('/assets/')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      const deja = await c.match(r)
      if (deja) return deja
      const rep = await fetch(r)
      if (rep.ok) await c.put(r, rep.clone())
      return rep
    })())
    return
  }
  // le reste de nos fichiers (icônes, manifeste) : réseau d'abord, copie si pas de réseau
  e.respondWith(fetch(r).then(async (rep) => { if (rep.ok) (await caches.open(CACHE)).put(r, rep.clone()); return rep }).catch(async () => (await caches.match(r)) || Response.error()))
})

// L'app a vu qu'une nouvelle version est en ligne et l'annonce à la personne. Au clic sur « Mettre à jour », elle nous demande de
// rapporter la nouvelle page ET tous ses fichiers AVANT de se recharger (sinon on lui rendrait encore l'ancienne copie).
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'RAFRAICHIR') return
  const port = e.ports && e.ports[0]
  e.waitUntil((async () => {
    let ok = false
    try {
      const c = await caches.open(CACHE)
      const rep = await fetch('/', { cache: 'reload' })
      if (rep.ok) { await garderLesFichiers(c, await rep.clone().text()); await c.put('/', rep); ok = true }
    } catch { /* pas de réseau : on garde l'ancienne copie, rien n'est cassé */ }
    if (port) port.postMessage({ ok })
  })())
})

// ---- Notifications push ----
// Le serveur envoie { titre, detail, vers, cle }. On l'affiche toujours (les navigateurs l'exigent : un push sans notification visible finit par être coupé).
// « tag » : deux messages de la même nouvelle se remplacent au lieu de s'empiler.
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = {} }
  // iOS écrit « from BarPoint » entre le titre et le texte. Pour qu'il soit toujours tout en bas, tout le message va dans le titre et le texte reste vide.
  const t = typeof d.titre === 'string' && d.titre ? d.titre : 'BarPoint'
  const suite = typeof d.detail === 'string' ? d.detail : ''
  const titre = (suite ? `${t}${/[.!?:]$/.test(t) ? '' : '.'} ${suite}` : t).slice(0, 240)
  e.waitUntil(self.registration.showNotification(titre, {
    body: '',
    icon: '/icon-192.png',
    badge: '/favicon-32.png',
    tag: typeof d.cle === 'string' ? d.cle.slice(0, 120) : undefined,
    data: { vers: Array.isArray(d.vers) ? d.vers.filter((x) => typeof x === 'string').slice(0, 2) : [] },
  }))
})
// Un toucher sur la notification : on ramène BarPoint devant (ou on l'ouvre) et on va à l'écran concerné
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const vers = (e.notification.data && e.notification.data.vers) || []
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const f = fenetres.find((c) => 'focus' in c)
    if (f) { await f.focus(); f.postMessage({ type: 'OUVRIR', vers }); return }
    await self.clients.openWindow(vers.length ? `/?aller=${encodeURIComponent(vers.join('.'))}` : '/')
  })())
})
