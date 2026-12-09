// Plusieurs caissiers CONTRE LE VRAI SUPABASE : le promoteur attribue ses serveurs à Caissier 1 et Caissier 2,
// chaque caissier ne voit QUE ses serveurs et leur argent, le promoteur garde tout.
// Chaque lancement crée 3 comptes et 1 bar de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
// CAPTURES=/dossier : enregistre des captures d'écran pour les montrer.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const s = Date.now().toString(36)
const mdp = `Tst-${s}-Zx9`
const emailP = `test-barpoint-mc-p-${s}@gmail.com`, emailA = `test-barpoint-mc-a-${s}@gmail.com`, emailK = `test-barpoint-mc-k-${s}@gmail.com`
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
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#compte-prenom').fill('Promo'); await p.locator('#compte-email').fill(emailP); await p.locator('#compte-mdp').fill(mdp)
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
  T('M4 Le premier caissier : « Caissier 1 », sans note (il n\'est pas encore question de plusieurs caisses)', invA.poste === 'Caissier 1' && invA.note === 0 && invA.code.length === 12, `${invA.poste} note=${invA.note}`)
  // Awa rejoint tout de suite (par la base) : la liste des caissiers ne compte que les comptes acceptés
  const rejoindre = async (email, code, prenom) => {
    const c = cree(); const r = await c.auth.signUp({ email, password: mdp, options: { data: { prenom } } })
    if (r.error || !r.data.session) throw new Error('compte test non créé : ' + (r.error?.message || 'pas de session'))
    const ac = await c.rpc('accepter_invitation', { p_code: code }); if (ac.error) throw new Error('acceptation : ' + ac.error.message)
    return c
  }
  const cA = await rejoindre(emailA, invA.code, 'Awa')
  const invK = await inviter('Kofi')
  T('M5 Le deuxième caissier : « Caissier 2 », avec la note « il y a déjà un caissier »', invK.poste === 'Caissier 2' && invK.note === 1, `${invK.poste} note=${invK.note}`)
  const cK = await rejoindre(emailK, invK.code, 'Kofi')
  const droitsK = (await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Kofi')?.droits || []
  const droitsA0 = (await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Awa')?.droits || []
  T('M6 Caissier 2 a « sa caisse » d\'office ; Caissier 1 (le premier) ne l\'a pas encore', droitsK.includes('sa_caisse') && !droitsA0.includes('sa_caisse'), `K=${droitsK} A=${droitsA0}`)

  // Le promoteur coche « sa caisse » pour Awa dans sa fiche
  await p.reload(); await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(1200)
  await p.getByTestId('comptes-liste').getByText('Awa').first().click(); await p.waitForTimeout(500)
  await p.getByLabel('Ne voit que ses serveurs et sa propre caisse').check(); await clic(p, 'Enregistrer'); await p.waitForTimeout(1500)
  const droitsA = (await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Awa')?.droits || []
  T('M7 Le promoteur donne « sa caisse » à Awa depuis sa fiche', droitsA.includes('sa_caisse'), String(droitsA))

  // ---------- Le promoteur attribue ses serveurs dans Équipe ----------
  await p.reload(); await p.waitForTimeout(1800)
  await onglet(p, 'Équipe')
  const selF = p.locator('select[aria-label="Caissier de Fatou"]'), selM = p.locator('select[aria-label="Caissier de Moussa"]')
  const choixF = await attendre(async () => (await selF.locator('option').allInnerTexts()).join('|'))
  T('M8 Chaque serveur a son choix de caissier : « À attribuer » puis Caissier 1 · Awa, Caissier 2 · Kofi', /À attribuer/.test(choixF) && /Caissier 1 · Awa/.test(choixF) && /Caissier 2 · Kofi/.test(choixF), choixF)
  await photo(p, 'equipe-avant')
  await selF.selectOption({ label: 'Caissier 1 · Awa' }); await p.waitForTimeout(500)
  await selM.selectOption({ label: 'Caissier 2 · Kofi' }); await p.waitForTimeout(800)
  await photo(p, 'equipe-apres')
  const attrib = await attendre(async () => ((await verifP.from('operation').select('charge').eq('etablissement_id', barId).eq('type', 'AFFECTER_CAISSIER')).data || []).length === 2)
  T('M9 Les deux attributions sont dans la base', !!attrib)
  // un nouveau serveur : le choix du caissier est demandé
  await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill('Zita')
  await photo(p, 'ajout-serveur')
  await clic(p, 'Ajouter', { exact: true }); await p.waitForTimeout(300)
  T('M10 Sans caissier choisi, le nouveau serveur n\'est pas ajouté', /Choisis son caissier/.test(await txt(p)) && !(await p.locator('select[aria-label="Caissier de Zita"]').count()))
  await p.locator('#caissier-serveur').selectOption({ label: 'Caissier 1 · Awa' }); await clic(p, 'Ajouter', { exact: true }); await p.waitForTimeout(700)
  T('M11 Avec Caissier 1 choisi, Zita est ajoutée à sa caisse', await p.locator('select[aria-label="Caissier de Zita"]').inputValue().then((v) => v.length > 10).catch(() => false))

  // ---------- De l'argent côté serveurs : 5 casiers en stock, Fatou 3 bières payées en espèces (Awa), Moussa 2 bières en MoMo (Kofi) + 1 prise ouverte ----------
  const op = async (type, charge) => { const r = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type, charge: { heure: '21:00', ...charge }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error(type + ' : ' + r.error.message) }
  const idDe = async (type, test) => (((await verifP.from('operation').select('id, charge').eq('etablissement_id', barId).eq('type', type)).data || []).find(test) || {}).id
  await op('AJOUTER_CASIERS', { id: 'beninoise', casiers: 5 })
  const pf = crypto.randomUUID(), pm = crypto.randomUUID(), po = crypto.randomUUID()
  const idA = ((await cA.auth.getUser()).data.user || {}).id
  await verifP.from('operation').insert({ id: pf, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:01', panier: { beninoise: 3 }, serveurId: ids.fatou, table: 'T1' }, saisi_le: new Date().toISOString() })
  await verifP.from('operation').insert({ id: pm, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:02', panier: { beninoise: 2 }, serveurId: ids.moussa, table: 'T2' }, saisi_le: new Date().toISOString() })
  await verifP.from('operation').insert({ id: po, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:03', panier: { beninoise: 1 }, serveurId: ids.moussa, table: 'T3' }, saisi_le: new Date().toISOString() })
  await op('ENCAISSER_COMMANDE', { id: pf, paiementId: 'especes', tiroir: true })
  await op('ENCAISSER_COMMANDE', { id: pm, paiementId: 'mtn', reference: 'REF123' })

  // Le promoteur voit tout : 3 500 vendus (2 100 + 1 400)
  await p.reload(); await p.waitForTimeout(2000)
  await onglet(p, 'Accueil')
  const accP = await txt(p)
  T('M12 Le promoteur voit le total global : 2 100 + 1 400 = 3 500 FCFA', /3[\s  ]?500/.test(accP), accP.replace(/\n+/g, ' | ').slice(0, 200))
  await photo(p, 'accueil-promoteur')

  // ---------- Awa (Caissier 1) se connecte : elle ne voit que Fatou et Zita ----------
  const connecter = async (email) => {
    const X = await nouveau(); const x = X.page
    await x.goto(URL_APP); await x.waitForTimeout(600)
    await x.getByTestId('landing').getByRole('button', { name: /^Se connecter$/ }).first().click(); await x.waitForTimeout(400)
    await x.locator('#compte-email').fill(email); await x.locator('#compte-mdp').fill(mdp); await clic(x, 'Continuer')
    await attendre(async () => (await x.getByRole('navigation', { name: 'Menu principal' }).count()) === 1, 20000)
    await x.waitForTimeout(2500)
    return X
  }
  const XA = await connecter(emailA); const a = XA.page
  const bien = await attendre(async () => /Caissier 1/.test(await a.getByTestId('titre-connecte').innerText().catch(() => '')), 15000)
  T('M13 Awa est connectée comme « Caissier 1 »', bien)
  await attendre(async () => /2[\s  ]?100/.test(await txt(a)), 15000)
  const accA = await txt(a)
  T('M14 Awa voit SON total (2 100 FCFA) et pas celui du bar', /2[\s  ]?100/.test(accA) && !/3[\s  ]?500/.test(accA), accA.replace(/\n+/g, ' | ').slice(0, 220))
  await photo(a, 'accueil-awa')
  await onglet(a, 'Équipe')
  const eqA = await txt(a)
  T('M15 Équipe d\'Awa : Fatou et Zita, pas Moussa', /Fatou/.test(eqA) && /Zita/.test(eqA) && !/Moussa/.test(eqA), eqA.replace(/\n+/g, ' | ').slice(0, 220))
  T('M16 Awa n\'a pas le choix de caissier (réservé au promoteur)', (await a.locator('select[id^="caissier-"]').count()) === 0)
  await photo(a, 'equipe-awa')
  await onglet(a, 'Caisse')
  const caiA = await txt(a)
  T('M17 Caisse d\'Awa : aucune trace de Moussa ni de Kofi', !/Moussa|Kofi/.test(caiA), caiA.replace(/\n+/g, ' | ').slice(0, 200))
  await onglet(a, 'Le Point')
  const ptA = await txt(a)
  T('M18 Le Point d\'Awa : Fatou oui, Moussa non', /Fatou/.test(ptA) && !/Moussa|Kofi/.test(ptA), ptA.replace(/\n+/g, ' | ').slice(0, 260))
  T('M18b Awa n\'a pas le bouton « Clôturer la journée » (c\'est le promoteur qui clôture)', !/CLÔTURER LA JOURNÉE|NOUVELLE JOURNÉE|Changer d’équipe/.test(ptA) && (await a.getByTestId('point-promoteur').count()) === 1)
  await photo(a, 'point-awa')
  // le stock est celui du bar entier : 60 bouteilles reçues, 6 sorties -> 54 (pas 57 !)
  await onglet(a, 'Caisse')
  T('M19 Aucune erreur de script côté Awa', a.erreurs.length === 0, a.erreurs.join(' | '))

  // ---------- Kofi (Caissier 2) : il ne voit que Moussa ----------
  const XK = await connecter(emailK); const k = XK.page
  await attendre(async () => /1[\s  ]?400/.test(await txt(k)), 15000)
  await k.waitForTimeout(1500) // le chiffre « monte » jusqu'à sa valeur
  const accK = await txt(k)
  T('M20 Kofi voit SON total (1 400 FCFA, en MoMo), rien de Fatou ni de Zita, pas le total du bar', /ENCAISSÉ\s*\n?\s*1\s?400/.test(accK.replace(/[\u202f\u00a0]/g, ' ')) && !/Fatou|Zita|Awa/.test(accK) && !/3\s?500/.test(accK.replace(/[\u202f\u00a0]/g, ' ')), accK.replace(/\n+/g, ' | ').slice(0, 260))
  await photo(k, 'accueil-kofi')
  await onglet(k, 'Équipe')
  const eqK = await txt(k)
  T('M21 Équipe de Kofi : Moussa seulement', /Moussa/.test(eqK) && !/Fatou|Zita/.test(eqK), eqK.replace(/\n+/g, ' | ').slice(0, 220))
  await photo(k, 'equipe-kofi')
  T('M22 Aucune erreur de script côté Kofi', k.erreurs.length === 0, k.erreurs.join(' | '))

  // ---------- Un caissier qui n'a pas « sa caisse » voit tout, comme avant ----------
  const cA2 = cree(); await cA2.auth.signInWithPassword({ email: emailA, password: mdp })
  const lignes = (await cA2.from('operation').select('type').eq('etablissement_id', barId)).data || []
  T('M23 Côté base, un caissier lit toujours le journal normal (la restriction est une vue de l\'app, assumée)', lignes.some((x) => x.type === 'PRISE'))
  T('M24 Aucune erreur de script côté promoteur', p.erreurs.length === 0, p.erreurs.join(' | '))

  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ui-nuage-caissiers : ${res.length - ko} OK / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error('ERREUR', e); process.exit(2) })
