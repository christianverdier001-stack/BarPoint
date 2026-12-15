// Plusieurs caissiers CONTRE LE VRAI SUPABASE, serveurs communs : tous les caissiers voient tous les serveurs,
// mais chacun ne voit que SES prises et SON argent ; le promoteur voit chaque caisse et le total.
// Chaque lancement crée 3 comptes et 1 bar de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
// CAPTURES=/dossier : enregistre des captures d'écran pour les montrer.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const s = Date.now().toString(36)
const mdp = `Tst-${s}-Zx9`
const emailP = `test-barpoint-mc-p-${s}@gmail.com`, emailA = `test-barpoint-mc-a-${s}@gmail.com`, emailK = `test-barpoint-mc-k-${s}@gmail.com`, emailM = `test-barpoint-mc-m-${s}@gmail.com`
const nomBar = `Bar caisses ${s}`
const CAP = process.env.CAPTURES
const attendre = async (f, ms = 20000, pas = 250) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* on réessaie */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, pas)) } }

;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const nouveau = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1 })
    const page = await ctx.newPage(); page.erreurs = []
    page.on('pageerror', (e) => page.erreurs.push('pageerror: ' + e.message))
    return { ctx, page }
  }
  const txt = (p) => p.locator('body').innerText()
  const clic = async (p, nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  const onglet = async (p, nom) => { await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: nom }).click(); await p.waitForTimeout(500) }
  const cree = () => createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  const photo = async (p, nom) => { if (CAP) await p.screenshot({ path: `${CAP}/${nom}.png` }) }

  // ---------- Le promoteur crée son bar ----------
  const P = await nouveau(); const p = P.page
  await p.goto(URL_APP); await p.waitForTimeout(600)
  await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {})
  await p.waitForTimeout(400)
  if (!(await p.getByTestId('ecran-connexion').count())) { await p.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p.waitForTimeout(300); await clic(p, 'Créer un bar') }
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#creer-code').fill(codeOuv()); await p.locator('#compte-prenom').fill('Promo'); await p.locator('#compte-email').fill(emailP); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p, 'Créer mon bar')])
  await p.waitForTimeout(1000)
  T('M1 Le promoteur a son bar', (await txt(p)).includes(nomBar))

  // Deux serveurs, tant qu'il n'y a pas de caissier « avec sa caisse » : l'équipe est comme avant (aucun choix de caissier)
  await onglet(p, 'Équipe')
  for (const n of ['Fatou', 'Moussa']) { await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill(n); await clic(p, 'Ajouter', { exact: true }); await p.waitForTimeout(400) }
  T('M2 Sans caissier à part, aucun choix de caissier n\'apparaît (le bar fonctionne comme avant)', (await p.locator('select[id^="caissier-"]').count()) === 0 && /Fatou/.test(await txt(p)) && /Moussa/.test(await txt(p)))

  const verifP = cree(); await verifP.auth.signInWithPassword({ email: emailP, password: mdp })
  const barId = (await verifP.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id
  const ids = await attendre(async () => {
    const ops = (await verifP.from('operation').select('id, type, charge').eq('etablissement_id', barId).eq('type', 'AJOUTER_SERVEUR')).data || []
    const f = ops.find((o) => o.charge.nom === 'Fatou'), m = ops.find((o) => o.charge.nom === 'Moussa')
    return f && m ? { fatou: f.id, moussa: m.id } : null
  })
  T('M3 Les deux serveurs sont dans la base', !!ids)

  // ---------- Le promoteur invite Caissier 1 puis Caissier 2 (par l'écran) ----------
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(600)
  const inviter = async (prenom, tel) => {
    await clic(p, '+ Nouveau compte'); await p.locator('#cu-nom').fill(prenom)
    const poste = await p.locator('#cu-intitule').inputValue()
    const note = await p.getByText(/Il y a déjà un caissier/).count()
    await photo(p, `comptes-${poste.replace(/\s/g, '')}`)
    await clic(p, "Créer l'invitation"); await p.waitForTimeout(1200)
    const code = (await p.getByTestId('code-invitation').innerText().catch(() => '')).replace(/[^A-Za-z0-9]/g, '')
    await clic(p, 'Terminé'); await p.waitForTimeout(400)
    return { poste, note, code }
  }
  const invA = await inviter('Awa')
  const rejoindre = async (email, code, prenom) => {
    const c = cree(); const r = await c.auth.signUp({ email, password: mdp, options: { data: { prenom } } })
    if (r.error || !r.data.session) throw new Error('compte test non créé : ' + (r.error?.message || 'pas de session'))
    const ac = await c.rpc('accepter_invitation', { p_code: code }); if (ac.error) throw new Error('acceptation : ' + ac.error.message)
    return c
  }
  const cA = await rejoindre(emailA, invA.code, 'Awa')
  const invK = await inviter('Kofi')
  const cK = await rejoindre(emailK, invK.code, 'Kofi')
  const invM = await inviter('Mariama')
  const cM = await rejoindre(emailM, invM.code, 'Mariama')
  // Awa aussi a sa propre caisse (Kofi l'a d'office, comme deuxième caissier)
  await p.reload(); await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(1200)
  await p.getByTestId('comptes-liste').getByText('Awa').first().click(); await p.waitForTimeout(500)
  await p.getByLabel('Ne voit que ses propres prises et sa propre caisse').check(); await clic(p, 'Enregistrer'); await p.waitForTimeout(1500)
  // Mariama : un compte qui fait des prises SANS caisse à lui (comme un gérant) : on décoche « sa propre caisse »
  await p.getByTestId('comptes-liste').getByText('Mariama').first().click(); await p.waitForTimeout(500)
  const caseM = p.getByLabel('Ne voit que ses propres prises et sa propre caisse')
  if (await caseM.isChecked()) await caseM.uncheck()
  await clic(p, 'Enregistrer'); await p.waitForTimeout(1500)
  const droitsA = (await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Awa')?.droits || []
  T('B1 Awa et Kofi ont chacun « sa propre caisse »', droitsA.includes('sa_caisse') && ((await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Kofi')?.droits || []).includes('sa_caisse'))
  // du stock : 5 casiers de Béninoise
  const op = async (type, charge) => { const r = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type, charge: { heure: '21:00', ...charge }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error(type + ' : ' + r.error.message) }
  // la carte d'un bar neuf est vide : on y met d'abord une bière suivie en stock (son identifiant est celui du geste + « .p »)
  const opProd = crypto.randomUUID(); const PB = `${opProd}.p`
  { const r = await verifP.from('operation').insert({ id: opProd, etablissement_id: barId, type: 'PRODUIT_SAUVER', charge: { heure: '21:00', produit: { nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, seuil: 2, recu: 0 } }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error('produit : ' + r.error.message) }
  { const r = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type: 'PRODUIT_SAUVER', charge: { heure: '21:00', produit: { nom: 'Poisson braisé', prix: 5000, categorie: 'Cuisine' } }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error('plat : ' + r.error.message) }
  await op('AJOUTER_CASIERS', { id: PB, casiers: 5 })

  const connecter = async (email) => {
    const X = await nouveau(); const x = X.page
    await x.goto(URL_APP); await x.waitForTimeout(600)
    await x.getByTestId('landing').getByRole('button', { name: /^Se connecter$/ }).first().click(); await x.waitForTimeout(400)
    await x.locator('#compte-email').fill(email); await x.locator('#compte-mdp').fill(mdp); await clic(x, 'Continuer')
    await attendre(async () => (await x.getByRole('navigation', { name: 'Menu principal' }).count()) === 1, 20000)
    await x.waitForTimeout(2500)
    return X
  }
  const XA = await connecter(emailA), XK = await connecter(emailK); const a = XA.page, k = XK.page
  const versMenu = async (x, ligne) => { await x.getByRole('button', { name: 'Menu', exact: true }).click(); await x.waitForTimeout(300); await x.getByText(ligne, { exact: true }).first().click(); await x.waitForTimeout(700) }
  const opsDe = async (type) => (((await verifP.from('operation').select('charge').eq('etablissement_id', barId).eq('type', type)).data) || []).map((o) => o.charge)
  const idA = (await cA.auth.getUser()).data.user.id, idK = (await cK.auth.getUser()).data.user.id
  const nbs = (t) => t.replace(/[\u202f\u00a0]/g, ' ')

  // ---------- Chaque caissier voit TOUS les serveurs au moment d'une prise ----------
  for (const [x, nom] of [[a, 'Awa'], [k, 'Kofi']]) {
    await onglet(x, 'Caisse')
    const t = await txt(x)
    T(`B2 ${nom} peut choisir n'importe quel serveur pour une prise : Fatou et Moussa sont proposés`, /Fatou/.test(t) && /Moussa/.test(t), t.replace(/\n+/g, ' | ').slice(0, 200))
  }
  await photo(a, 'prise-awa')

  // ---------- Awa et Kofi prennent chacun une commande pour LE MÊME serveur (Fatou), à la même table ----------
  const prise = async (x, qte) => {
    await onglet(x, 'Caisse'); await x.locator('[role=tab], button').filter({ hasText: /^Nouvelle prise/ }).first().click(); await x.waitForTimeout(300)
    await x.getByRole('button', { name: /Fatou/ }).first().click(); await x.waitForTimeout(200)
    await x.getByPlaceholder(/Table 4/).fill('T4')
    await x.locator(`[id="cmd-${PB}"]`).fill(String(qte)); await x.waitForTimeout(200)
    await x.getByRole('button', { name: /VALIDER LA PRISE/i }).first().click(); await x.waitForTimeout(1200)
  }
  await prise(a, 3); await prise(k, 2)
  const prisesDb = await attendre(async () => { const l = await opsDe('PRISE'); return l.length === 2 ? l : null })
  T('B3 Les deux prises sont dans la base, chacune marquée au nom de son caissier (proprio)', !!prisesDb && prisesDb.some((c) => c.caisse === idA && c.panier?.[PB] === 3) && prisesDb.some((c) => c.caisse === idK && c.panier?.[PB] === 2), JSON.stringify(prisesDb))

  // ---------- Chacun ne voit que SA prise ----------
  const aEnc = async (x) => { await onglet(x, 'Caisse'); await x.locator('[role=tab], button').filter({ hasText: /^À encaisser/ }).first().click(); await x.waitForTimeout(600); return nbs(await txt(x)) }
  const tA = await aEnc(a), tK = await aEnc(k)
  T('B4 Awa ne voit que sa prise (2 100), Kofi que la sienne (1 400), même table, même serveur', /2 100/.test(tA) && !/1 400/.test(tA) && /1 400/.test(tK) && !/2 100/.test(tK), `A: ${tA.replace(/\n+/g, ' | ').slice(0, 160)} K: ${tK.replace(/\n+/g, ' | ').slice(0, 160)}`)
  await photo(a, 'a-encaisser-awa')

  // ---------- Awa encaisse sa prise en espèces : l'argent entre dans SA caisse, la prise de Kofi (même table) reste ouverte ----------
  await a.getByText('Fatou', { exact: true }).first().click(); await a.waitForTimeout(500)
  await a.getByText(/^Encaisser/).first().click(); await a.waitForTimeout(500)
  await a.getByRole('button', { name: /^Encaisser [\d ]/ }).first().click(); await a.waitForTimeout(1500)
  const enc = await attendre(async () => { const l = [...(await opsDe('ENCAISSER_COMMANDE')), ...(await opsDe('ENCAISSER_TABLE'))]; return l.length >= 1 ? l : null })
  T('B5 L\'encaissement d\'Awa est dans la base, marqué à sa caisse', !!enc && enc.every((c) => c.caisse === idA), JSON.stringify(enc))
  await versMenu(a, 'Ma caisse')
  const mcA = nbs(await txt(a))
  T('B6 « Ma caisse » d\'Awa = 2 100 FCFA', /Ma caisse/.test(mcA) && /2 100/.test(mcA) && !/1 400/.test(mcA), mcA.replace(/\n+/g, ' | ').slice(0, 220))
  await photo(a, 'ma-caisse-awa-b')
  await k.reload(); await k.waitForTimeout(2500)
  await versMenu(k, 'Ma caisse')
  const mcK = nbs(await txt(k))
  T('B7 « Ma caisse » de Kofi = 0 : l\'argent d\'Awa n\'est pas chez lui', /Ma caisse/.test(mcK) && !/2 100/.test(mcK), mcK.replace(/\n+/g, ' | ').slice(0, 220))
  const tK2 = await aEnc(k)
  T('B8 La prise de Kofi (même table) est toujours ouverte chez lui', /1 400/.test(tK2), tK2.replace(/\n+/g, ' | ').slice(0, 160))

  // ---------- Le promoteur voit chaque caisse et le total ----------
  await p.reload(); await p.waitForTimeout(2500)
  await versMenu(p, 'Les caisses')
  const tabs = await p.getByRole('tab').allInnerTexts()
  T('B9 Le promoteur : Menu > Les caisses, avec Toutes les caisses, Gérant, Caissier 1, Caissier 2', tabs.length === 4 && /Toutes/.test(tabs[0]) && tabs.some((t) => /Caissier 1/.test(t)) && tabs.some((t) => /Caissier 2/.test(t)), tabs.join(' | '))
  const totalP = nbs(await p.getByTestId('caisse-total').innerText().catch(() => ''))
  T('B10 « Toutes les caisses » : le total du bar = 2 100 (l\'argent d\'Awa)', /2 100/.test(totalP), totalP)
  await photo(p, 'caisses-promoteur-b')
  // ---------- La carte (boissons, plats) se lit avec le droit de caisse, sans pouvoir la modifier ----------
  await a.reload(); await a.waitForTimeout(2500)
  await versMenu(a, 'Carte, prix et stocks')
  const carteA = nbs(await txt(a))
  T('B11a Awa (caissier, sans le droit « carte ») voit la carte : boissons et plats avec leurs prix', /La carte et les prix/.test(carteA) && /Béninoise/.test(carteA) && /Poisson/i.test(carteA) && /700/.test(carteA), carteA.replace(/\n+/g, ' | ').slice(0, 260))
  T('B11b … mais ne peut rien modifier : pas de « Ajouter un produit », pas de gain, rien à toucher', !/Ajouter un produit/.test(carteA) && !/Tu gagnes|Vendu à perte|Prix d.achat/.test(carteA) && (await a.getByRole('button', { name: /Béninoise/ }).first().isDisabled().catch(() => false)))
  await photo(a, 'carte-awa')
  // ---------- Le promoteur choisit, dans Caisse, le caissier dont il veut voir le point ----------
  await p.reload(); await p.waitForTimeout(2500)
  await onglet(p, 'Caisse')
  const choix = await p.locator('#voir-caissier option').allInnerTexts()
  T('B13 Dans Caisse, le promoteur a un menu déroulant : Les prises du bar, Tous les caissiers (total), puis TOUS les comptes (Caissier 1, Caissier 2, Mariama sans activité)', choix.length === 5 && choix.some((c) => /Mariama/.test(c)) && /prises du bar/.test(choix[0]) && /Tous les caissiers/.test(choix[1]) && choix.some((c) => /Caissier 1 · Awa/.test(c)) && choix.some((c) => /Caissier 2 · Kofi/.test(c)), choix.join(' | '))
  await photo(p, 'caisse-menu-caissiers')
  await p.locator('#voir-caissier').selectOption({ label: 'Caissier 1 · Awa' }); await p.waitForTimeout(500)
  const ptA = nbs(await p.getByTestId('point-un-caissier').innerText().catch(() => ''))
  T('B14 Point d\'Awa : 2 100 encaissés, son encaissement de Fatou, rien de la prise de Kofi (1 400)', /2 100/.test(ptA) && /Fatou/.test(ptA) && !/1 400/.test(ptA), ptA.replace(/\n+/g, ' | ').slice(0, 240))
  await photo(p, 'point-awa-promoteur')
  await p.locator('#voir-caissier').selectOption({ label: 'Caissier 2 · Kofi' }); await p.waitForTimeout(500)
  const ptK = nbs(await p.getByTestId('point-un-caissier').innerText().catch(() => ''))
  T('B15 Point de Kofi : rien encaissé, 1 400 à encaisser, rien d\'Awa', /1 400/.test(ptK) && !/2 100/.test(ptK), ptK.replace(/\n+/g, ' | ').slice(0, 240))
  await p.locator('#voir-caissier').selectOption('tous'); await p.waitForTimeout(500)
  const tous = nbs(await p.getByTestId('point-tous-caissiers').innerText().catch(() => ''))
  T('B16 Tous les caissiers : total encaissé 2 100, avec une ligne par caissier', /2 100/.test(nbs(await p.getByTestId('total-caissiers').innerText().catch(() => ''))) && /Awa/.test(tous) && /Kofi/.test(tous), tous.replace(/\n+/g, ' | ').slice(0, 240))
  await p.locator('#voir-caissier').selectOption('bar'); await p.waitForTimeout(400)
  T('B17 « Les prises du bar » : on retrouve l\'écran normal (Nouvelle prise / À encaisser)', /Nouvelle prise/.test(await txt(p)) && (await p.getByTestId('point-un-caissier').count()) === 0)

  // ---------- Mariama (sans caisse à elle) fait une prise : le promoteur voit son point, son argent reste dans la caisse du gérant ----------
  const XM = await connecter(emailM); const m = XM.page
  await prise(m, 1)
  const prisesM = await attendre(async () => { const l = await opsDe('PRISE'); return l.length === 3 ? l : null })
  const idM = (await cM.auth.getUser()).data.user.id
  T('B19 La prise de Mariama est signée à son nom (par), sans caisse à elle', !!prisesM && prisesM.some((c) => c.par === idM && !c.caisse), JSON.stringify(prisesM))
  await p.reload(); await p.waitForTimeout(2500)
  await onglet(p, 'Caisse')
  await p.locator('#voir-caissier').selectOption({ label: choix.find((c) => /Mariama/.test(c)) }); await p.waitForTimeout(500)
  const ptM = nbs(await p.getByTestId('point-un-caissier').innerText().catch(() => ''))
  T('B20 Point de Mariama : 700 à encaisser, « dans la caisse du gérant », pas de bouton de caisse à elle', /700/.test(ptM) && /caisse du gérant/.test(ptM) && !/Sa caisse en détail/.test(ptM) && !/2 100/.test(ptM), ptM.replace(/\n+/g, ' | ').slice(0, 240))
  await photo(p, 'point-mariama-promoteur')
  T('B18 Aucune erreur de script (promoteur, Awa, Kofi)', p.erreurs.length === 0 && a.erreurs.length === 0 && k.erreurs.length === 0 && m.erreurs.length === 0, p.erreurs.concat(a.erreurs, k.erreurs, m.erreurs).join(' | '))

  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ui-nuage-caissiers-b : ${res.length - ko} OK / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error('ERREUR', e); process.exit(2) })
