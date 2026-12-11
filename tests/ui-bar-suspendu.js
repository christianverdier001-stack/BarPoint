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
  const ouvrir = async (statut, { essaiFin = null, abonnementFin = null, abonnementMois, staff = false, viewport = { width: 414, height: 896 } } = {}) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 1 })
    const sim = { statut, essaiFin, abonnementFin, abonnementMois, panne: false, coupure: false, appels: [] }
    const exp = Math.floor(Date.now() / 1000) + 3600
    const session = { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp, role: 'authenticated' })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r', user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'promoteur@x.test', app_metadata: {}, user_metadata: { prenom: 'Awa' }, created_at: new Date().toISOString() } }
    await ctx.addInitScript(([s]) => { try { localStorage.setItem('barpoint-compte', JSON.stringify(s)); localStorage.setItem('barpoint-nuage', JSON.stringify({ etablissementId: 'bar1', nom: 'Le Palmier' })) } catch { /* rien */ } }, [session])
    await ctx.route(/supabase\.co\//, async (route) => {
      if (sim.coupure) return route.abort('internetdisconnected')
      const req = route.request(), u = req.url(), h = { 'access-control-allow-origin': '*' }
      const json = (corps, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: h, body: JSON.stringify(corps) })
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...h, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      const unique = /vnd\.pgrst\.object/.test(req.headers().accept || '')
      if (/rpc\/est_fondateur/.test(u)) return json(false)
      if (/\/rest\/v1\/etablissement\?/.test(u)) {
        if (/select=statut/.test(decodeURIComponent(u))) { sim.appels.push('statut'); return sim.panne ? json({ message: 'boom' }, 500) : json({ statut: sim.statut, essai_fin: sim.essaiFin, abonnement_fin: sim.abonnementFin ?? null, abonnement_mois: sim.abonnementMois ?? null }) }
        return json(unique ? { id: 'bar1', nom: 'Le Palmier', type: 'Bar' } : [{ id: 'bar1', nom: 'Le Palmier', type: 'Bar' }])
      }
      if (/\/rest\/v1\/etat_soiree/.test(u)) return json(unique ? { cloture: false } : [{ cloture: false }])
      if (/\/rest\/v1\/adhesion/.test(u)) { const m = staff ? { role: 'utilisateur', nom: 'Koffi', libelle: 'Caissier', droits: ['caisse'], actif: true } : { role: 'gerant', nom: 'Awa', libelle: '', droits: [], actif: true }; return json(unique ? m : [m]) }
      return json([])
    })
    const p = await ctx.newPage(); p.on('pageerror', (e) => erreurs.push(e.message))
    await p.goto(URL_APP); await p.waitForTimeout(2600)
    return { ctx, p, sim, charger: async () => { await p.reload(); await p.waitForTimeout(2600) } }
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
  // ---------- Le statut sur l'écran d'accueil du promoteur ----------
  {
    const J0 = 86400000, dans0 = (ms) => new Date(Date.now() + ms).toISOString()
    const stat = (p) => p.getByTestId('statut-bar')
    const a3 = await ouvrir('actif', { abonnementFin: dans0(80 * J0), abonnementMois: 3 })
    T('R1 Abonné 3 mois : l’accueil du promoteur dit « Actif · 3 mois »', await stat(a3.p).count() === 1 && (await stat(a3.p).innerText()) === 'Actif · 3 mois', await stat(a3.p).innerText().catch(() => '-'))
    T('R1b Le promoteur d’un bar vide voit « Pour bien démarrer » (ajouter ses serveurs, ses prix, son stock)', /Pour bien démarrer/.test(await a3.p.locator('body').innerText()) && /Ajouter tes serveurs/.test(await a3.p.locator('body').innerText()))
    await a3.p.screenshot({ path: process.env.CAPTURE_ACCUEIL || 'accueil-statut.png' })
    await a3.ctx.close()
    const a0 = await ouvrir('actif', { abonnementMois: 0 })
    T('R2 Accès offert : « Actif · à vie »', (await stat(a0.p).innerText().catch(() => '')) === 'Actif · à vie')
    await a0.ctx.close()
    const au = await ouvrir('actif')
    T('R3 Bar actif dont la durée n’est pas connue : « Actif » tout court', (await stat(au.p).innerText().catch(() => '')) === 'Actif')
    await au.ctx.close()
    const es = await ouvrir('essai', { essaiFin: dans0(12 * J0 - 3600000) })
    T('R4 En période gratuite : « Essai · 12 jours restants »', (await stat(es.p).innerText().catch(() => '')) === 'Essai · 12 jours restants', await stat(es.p).innerText().catch(() => '-'))
    await es.ctx.close()
    const cs = await ouvrir('actif', { abonnementMois: 3, staff: true })
    T('R5 Un caissier ne voit pas le statut du bar', await stat(cs.p).count() === 0)
    T('R5b Un caissier ne voit pas « Pour bien démarrer » : c’est le promoteur qui ajoute les serveurs, les prix et le stock', !/Pour bien démarrer|Ajouter tes serveurs/.test(await cs.p.locator('body').innerText()))
    await cs.ctx.close()
    const su = await ouvrir('suspendu', { abonnementMois: 3 })
    T('R6 Bar suspendu : pas de pastille (le bandeau en parle)', await stat(su.p).count() === 0 && await su.p.getByTestId('bar-suspendu').count() === 1)
    await su.ctx.close()
  }

  // ---------- La période gratuite ----------
  const J = 86400000, dans = (ms) => new Date(Date.now() + ms).toISOString()
  const mur = (p) => p.getByTestId('mur-fin-essai')
  {
    const { ctx, p, sim } = await ouvrir('essai', { essaiFin: dans(-3600000) })
    const m = mur(p)
    T('P1 Période gratuite finie : un écran plein s’affiche avec le message et le numéro à contacter', await m.count() === 1 && /Ta période gratuite est terminée/.test(await m.innerText()) && /Pour renouveler ton accès, contacte le \+229 01 96 15 99 94\./.test(await m.innerText()))
    const tarifs = m.getByTestId('mur-tarifs'), tt = (await tarifs.innerText().catch(() => '')).replace(/[\u00a0\u202f]/g, ' ')
    T('P1b Le mur montre les prix : 1 mois 5 000, 3 mois 14 000, 6 mois 27 000, 12 mois 50 000 FCFA, avec l’économie', await tarifs.count() === 1 && /1 mois[\s\S]*5\s000 FCFA/.test(tt) && /3 mois[\s\S]*14\s000 FCFA/.test(tt) && /6 mois[\s\S]*27\s000 FCFA/.test(tt) && /12 mois[\s\S]*50\s000 FCFA/.test(tt) && /10\s000 FCFA d’économie/.test(tt) && /Toutes les fonctions/.test(tt), tt.replace(/\n+/g, ' | '))
    const href = (await m.getByRole('link', { name: 'Écrire sur WhatsApp' }).getAttribute('href')) || '', tel = (await m.getByRole('link', { name: /Appeler/ }).getAttribute('href')) || ''
    T('P2 Boutons : WhatsApp prérempli (renouveler + nom du bar) et appel direct', /^https:\/\/wa\.me\/2290196159994\?text=/.test(href) && /renouveler/.test(decodeURIComponent(href)) && decodeURIComponent(href).includes('Le Palmier') && tel === 'tel:+2290196159994', `${href.slice(0, 50)} ${tel}`)
    T('P3 L’écran recouvre tout : l’app derrière n’est pas touchable', await p.evaluate(() => [[200, 450], [200, 880], [200, 20]].every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-testid="mur-fin-essai"]'))))
    await p.screenshot({ path: process.env.CAPTURE_MUR || 'mur-fin-essai.png' })
    await m.getByRole('button', { name: /vérifier mon accès/ }).click(); await p.waitForTimeout(900)
    T('P4 « Vérifier mon accès » avant renouvellement : l’écran reste et le dit', await m.count() === 1 && /Pas encore renouvelé/.test(await m.innerText()))
    sim.essaiFin = dans(20 * J)
    await m.getByRole('button', { name: /vérifier mon accès/ }).click(); await p.waitForTimeout(1200)
    T('P5 Le fondateur a prolongé : « Vérifier mon accès » débloque tout de suite', await mur(p).count() === 0 && await p.getByRole('navigation', { name: 'Menu principal' }).count() === 1)
    await ctx.close()
  }
  { // sans réseau : la date est gardée sur le téléphone, l'écran s'affiche quand même
    const o = await ouvrir('essai', { essaiFin: dans(-3600000) })
    o.sim.coupure = true; await o.charger()
    T('P6 Sans réseau (après une première ouverture) : l’écran de fin de période est quand même là', await mur(o.p).count() === 1)
    await o.ctx.close()
  }
  { // un compte qui n'est pas le promoteur
    const { ctx, p } = await ouvrir('essai', { essaiFin: dans(-3600000), staff: true })
    T('P7 Un caissier voit l’écran, avec « Dis au promoteur de contacter… »', await mur(p).count() === 1 && /Dis au promoteur du bar de contacter le \+229 01 96 15 99 94/.test(await mur(p).innerText()) && await mur(p).getByTestId('mur-tarifs').count() === 0)
    await ctx.close()
  }
  { // abonné, essai loin, suspendu : pas de mur
    const a = await ouvrir('actif', { essaiFin: dans(-9 * J) }), e = await ouvrir('essai', { essaiFin: dans(20 * J) }), s2 = await ouvrir('suspendu')
    T('P8 Bar abonné (même avec une vieille date d’essai), essai à 20 jours : ni écran ni rappel', await mur(a.p).count() === 0 && await mur(e.p).count() === 0 && await a.p.getByTestId('rappel-essai').count() === 0 && await e.p.getByTestId('rappel-essai').count() === 0)
    T('P9 Bar suspendu : le bandeau habituel, pas l’écran de fin de période', await mur(s2.p).count() === 0 && await s2.p.getByTestId('bar-suspendu').count() === 1)
    await a.ctx.close(); await e.ctx.close(); await s2.ctx.close()
  }
  { // les rappels : une fois à 7 jours, une fois à 3 jours
    const o = await ouvrir('essai', { essaiFin: dans(6.5 * J) }), p = o.p
    const rap = p.getByTestId('rappel-essai')
    T('P10 À 7 jours de la fin : un message « Ta période gratuite finit dans 7 jours. » avec le numéro', await rap.count() === 1 && /Ta période gratuite finit dans 7 jours\./.test(await p.getByRole('dialog').innerText()) && /\+229 01 96 15 99 94/.test(await p.getByRole('dialog').innerText()))
    await p.screenshot({ path: process.env.CAPTURE_RAPPEL || 'rappel-essai.png' })
    await p.getByRole('button', { name: 'Plus tard' }).click()
    await o.charger()
    T('P11 Une seule fois : à la réouverture, le rappel de 7 jours ne revient pas', await rap.count() === 0)
    o.sim.essaiFin = dans(5 * J); await o.charger()
    T('P12 À 5 jours : rien de plus (le rappel de 7 jours est déjà passé)', await rap.count() === 0)
    o.sim.essaiFin = dans(2.5 * J); await o.charger()
    T('P13 À 3 jours de la fin : le 2e message, « finit dans 3 jours »', await rap.count() === 1 && /finit dans 3 jours\./.test(await p.getByRole('dialog').innerText()))
    await p.keyboard.press('Escape'); await o.charger()
    T('P14 Une seule fois aussi : il ne revient pas, ni à 3 jours ni à 1 jour', await rap.count() === 0 && (o.sim.essaiFin = dans(0.5 * J), await o.charger(), await rap.count() === 0))
    await o.ctx.close()
    const r2 = await ouvrir('essai', { essaiFin: dans(1.5 * J) })
    T('P15 Un bar qui ne s’ouvre qu’à 2 jours de la fin : le message « 3 jours » une seule fois (pas de message périmé après)', await r2.p.getByTestId('rappel-essai').count() === 1 && /finit dans 2 jours\./.test(await r2.p.getByRole('dialog').innerText()))
    await r2.ctx.close()
    const st = await ouvrir('essai', { essaiFin: dans(2 * J), staff: true })
    T('P16 Le rappel n’est que pour le promoteur : un caissier ne le voit pas', await st.p.getByTestId('rappel-essai').count() === 0)
    await st.ctx.close()
  }
  // ---------- L'abonnement payé (1, 3, 6, 12 mois) ----------
  {
    const { ctx, p } = await ouvrir('actif', { abonnementFin: dans(-3600000) })
    const m = mur(p)
    T('Q1 Abonnement fini : le même écran plein, avec « Ton abonnement est terminé » et le numéro', await m.count() === 1 && /Ton abonnement est terminé/.test(await m.innerText()) && !/période gratuite/.test(await m.innerText()) && /\+229 01 96 15 99 94/.test(await m.innerText()), (await m.innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 160))
    await p.screenshot({ path: process.env.CAPTURE_MUR_ABO || 'mur-abonnement.png' })
    await ctx.close()
    const st = await ouvrir('actif', { abonnementFin: dans(-3600000), staff: true })
    T('Q2 Un caissier voit « Dis au promoteur… » pour un abonnement fini', /Dis au promoteur du bar de contacter/.test(await mur(st.p).innerText().catch(() => '')))
    await st.ctx.close()
  }
  {
    const o = await ouvrir('actif', { abonnementFin: dans(6.5 * J) }); const p = o.p
    const rap = p.getByTestId('rappel-essai')
    T('Q3 Abonnement qui finit dans 7 jours : « Ton abonnement finit dans 7 jours »', await rap.count() === 1 && /Ton abonnement finit dans 7 jours\./.test(await p.getByRole('dialog').innerText()) && !/gratuite/.test(await p.getByRole('dialog').innerText()))
    await p.getByRole('button', { name: 'Plus tard' }).click()
    o.sim.abonnementFin = dans(2.5 * J); await p.reload(); await p.waitForTimeout(2500)
    T('Q4 À 3 jours : le 2e message, une seule fois', await rap.count() === 1 && /Ton abonnement finit dans 3 jours\./.test(await p.getByRole('dialog').innerText()))
    await p.keyboard.press('Escape'); await p.reload(); await p.waitForTimeout(2500)
    T('Q5 Il ne revient pas', await rap.count() === 0)
    await o.ctx.close()
    // renouvelé : la fin avance, donc c'est une nouvelle période : ses propres messages reviennent (7 jours, puis 3 jours avant LA NOUVELLE fin)
    const r = await ouvrir('actif', { abonnementFin: dans(2.5 * J) })
    await r.p.keyboard.press('Escape'); await r.p.reload(); await r.p.waitForTimeout(2500)
    T('Q6a À 3 jours de la fin, le message est montré une fois, et ne revient pas', await r.p.getByTestId('rappel-essai').count() === 0)
    r.sim.abonnementFin = dans(90 * J); await r.p.reload(); await r.p.waitForTimeout(2500)
    T('Q6b Renouvelé de 3 mois : plus de message', await r.p.getByTestId('rappel-essai').count() === 0)
    r.sim.abonnementFin = dans(6.5 * J) // la fin renouvelée (plus tard que l'ancienne), quand elle approche à son tour
    await r.p.reload(); await r.p.waitForTimeout(2500)
    T('Q6c Quand la nouvelle fin approche, les messages reviennent (« dans 7 jours »)', await r.p.getByTestId('rappel-essai').count() === 1 && /dans 7 jours\./.test(await r.p.getByRole('dialog').innerText()), (await r.p.locator('body').innerText()).slice(0, 80))
    await r.ctx.close()
  }
  {
    const a = await ouvrir('actif', { abonnementFin: dans(40 * J) }), b2 = await ouvrir('actif', { abonnementFin: null }), c = await ouvrir('suspendu', { abonnementFin: dans(-J) })
    T('Q7 Abonnement à 40 jours, ou sans date de fin : ni écran ni message ; suspendu : le bandeau, pas l’écran de fin', await mur(a.p).count() === 0 && await a.p.getByTestId('rappel-essai').count() === 0 && await mur(b2.p).count() === 0 && await b2.p.getByTestId('rappel-essai').count() === 0 && await mur(c.p).count() === 0 && await c.p.getByTestId('bar-suspendu').count() === 1)
    await a.ctx.close(); await b2.ctx.close(); await c.ctx.close()
  }
  { // grand écran : l'écran de fin de période recouvre aussi le menu de gauche
    const { ctx, p } = await ouvrir('essai', { essaiFin: dans(-3600000), viewport: { width: 1100, height: 800 } })
    T('P17 Sur ordinateur, l’écran recouvre tout, menu de gauche compris', await mur(p).count() === 1 && await p.evaluate(() => [[30, 300], [550, 400], [1070, 780], [30, 780]].every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-testid="mur-fin-essai"]'))))
    await p.screenshot({ path: process.env.CAPTURE_MUR_PC || 'mur-fin-essai-pc.png' })
    await ctx.close()
  }
  T('C1 Aucune erreur JavaScript pendant tout le test', erreurs.length === 0, erreurs.slice(0, 2).join(' | '))
  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ${res.length - ko} conformes / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC test planté :', e.message); process.exit(1) })
