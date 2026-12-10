// Un bar que BarPoint a suspendu ou résilié : l'app s'ouvre quand même (lecture), un bandeau le dit, avec un lien WhatsApp,
// et il disparaît tout seul à la réactivation (touche « Vérifier »). La base est SIMULÉE (toutes les requêtes vers Supabase sont interceptées).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')

;(async () => {
  const b = await chromium.launch()
  const erreurs = []
  const ouvrir = async (statut) => {
    const ctx = await b.newContext({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 1 })
    const sim = { statut, panne: false, appels: [] }
    const exp = Math.floor(Date.now() / 1000) + 3600
    const session = { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp, role: 'authenticated' })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'promoteur@x.test', app_metadata: {}, user_metadata: { prenom: 'Awa' }, created_at: new Date().toISOString() } }
    await ctx.addInitScript(([s]) => { try { localStorage.setItem('barpoint-compte', JSON.stringify(s)); localStorage.setItem('barpoint-nuage', JSON.stringify({ etablissementId: 'bar1', nom: 'Le Palmier' })) } catch { /* rien */ } }, [session])
    await ctx.route(/supabase\.co\//, async (route) => {
      const req = route.request(), u = req.url(), h = { 'access-control-allow-origin': '*' }
      const json = (corps, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: h, body: JSON.stringify(corps) })
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...h, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      const unique = /vnd\.pgrst\.object/.test(req.headers().accept || '')
      if (/rpc\/est_fondateur/.test(u)) return json(false)
      if (/\/rest\/v1\/etablissement\?/.test(u)) {
        if (/select=statut/.test(decodeURIComponent(u))) { sim.appels.push('statut'); return sim.panne ? json({ message: 'boom' }, 500) : json({ statut: sim.statut }) }
        return json(unique ? { id: 'bar1', nom: 'Le Palmier', type: 'Bar' } : [{ id: 'bar1', nom: 'Le Palmier', type: 'Bar' }])
      }
      if (/\/rest\/v1\/etat_soiree/.test(u)) return json(unique ? { cloture: false } : [{ cloture: false }])
      if (/\/rest\/v1\/adhesion/.test(u)) return json(unique ? { role: 'gerant', nom: 'Awa', libelle: '', droits: [], actif: true } : [{ role: 'gerant', nom: 'Awa', libelle: '', droits: [], actif: true }])
      return json([])
    })
    const p = await ctx.newPage(); p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP); await p.waitForTimeout(2600)
    return { ctx, p, sim }
  }
  const txt = (p) => p.locator('body').innerText()

  { // bar actif : rien de spécial
    const { ctx, p } = await ouvrir('actif')
    T('S0 L’app s’ouvre sur le bar (pas la page d’accueil du site)', /Le Palmier|Bon(jour|soir| après-midi)|Caisse|Accueil/.test(await txt(p)) && await p.getByTestId('landing').count() === 0, (await txt(p)).slice(0, 60).replace(/\n/g, ' '))
    T('S1 Bar actif : aucun bandeau', await p.getByTestId('bar-suspendu').count() === 0)
    await ctx.close()
  }
  { // bar suspendu
    const { ctx, p, sim } = await ouvrir('suspendu')
    T('S2 Bar suspendu : le bandeau le dit', await p.getByTestId('bar-suspendu').count() === 1 && /Ton bar est suspendu/.test(await p.getByTestId('bar-suspendu').innerText()))
    const href = (await p.getByRole('link', { name: 'Écrire sur WhatsApp' }).getAttribute('href')) || ''
    T('S3 Il explique que rien n’est perdu et propose WhatsApp avec le nom du bar', /reste sur ce téléphone/.test(await p.getByTestId('bar-suspendu').innerText()) && /^https:\/\/wa\.me\/\d+\?text=/.test(href) && decodeURIComponent(href).includes('Le Palmier'), href.slice(0, 60))
    T('S4 Le reste de l’app reste lisible (navigation présente)', await p.getByRole('navigation', { name: 'Menu principal' }).count() === 1)
    await p.screenshot({ path: process.env.CAPTURE || 'bar-suspendu.png' })
    sim.statut = 'actif'
    await p.getByTestId('bar-suspendu').getByRole('button', { name: 'Vérifier' }).click(); await p.waitForTimeout(1500)
    T('S5 Réactivé : « Vérifier » fait disparaître le bandeau', await p.getByTestId('bar-suspendu').count() === 0)
    await ctx.close()
  }
  { // bar résilié
    const { ctx, p } = await ouvrir('resilie')
    T('S6 Bar résilié : « Ton abonnement est terminé »', /Ton abonnement est terminé/.test(await p.getByTestId('bar-suspendu').innerText().catch(() => '')))
    await ctx.close()
  }
  { // la lecture du statut tombe en panne : le bar reste utilisable, sans bandeau
    const { ctx, p } = await ouvrir('suspendu').then(async (o) => { o.sim.panne = true; return o })
    await p.getByTestId('bar-suspendu').getByRole('button', { name: 'Vérifier' }).click().catch(() => {})
    // en panne dès la 2e lecture : le bandeau déjà affiché reste (on ne sait pas), mais rien ne casse
    T('S7 Une panne de lecture du statut ne casse pas l’app', erreurs.length === 0 && await p.getByRole('navigation', { name: 'Menu principal' }).count() === 1)
    await ctx.close()
  }
  { // essai et actif : jamais de bandeau
    const { ctx, p } = await ouvrir('essai')
    T('S8 Bar en essai : aucun bandeau', await p.getByTestId('bar-suspendu').count() === 0)
    await ctx.close()
  }
  T('C1 Aucune erreur JavaScript pendant tout le test', erreurs.length === 0, erreurs.slice(0, 2).join(' | '))
  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ${res.length - ko} conformes / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC test planté :', e.message); process.exit(1) })
