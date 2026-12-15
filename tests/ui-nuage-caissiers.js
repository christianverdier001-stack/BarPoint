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
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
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
  T('M6 Caissier 2 a « sa caisse » et le tiroir d\'office ; Caissier 1 (le premier) ne l\'a pas encore', droitsK.includes('sa_caisse') && droitsK.includes('tiroir') && !droitsA0.includes('sa_caisse'), `K=${droitsK} A=${droitsA0}`)

  // Le promoteur coche « sa caisse » pour Awa dans sa fiche
  await p.reload(); await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(1200)
  await p.getByTestId('comptes-liste').getByText('Awa').first().click(); await p.waitForTimeout(500)
  await p.getByLabel('Ne voit que ses propres prises et sa propre caisse').check(); await clic(p, 'Enregistrer'); await p.waitForTimeout(1500)
  const droitsA = (await verifP.rpc('liste_comptes', { p_etablissement: barId })).data?.find((c) => c.nom === 'Awa')?.droits || []
  T('M7 Le promoteur donne « sa caisse » à Awa depuis sa fiche (le tiroir vient avec)', droitsA.includes('sa_caisse') && droitsA.includes('tiroir'), String(droitsA))

  // ---------- Les serveurs sont à tous les caissiers : plus de choix de caissier à l'ajout ----------
  await p.reload(); await p.waitForTimeout(1800)
  await onglet(p, 'Équipe')
  await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill('Zita')
  await photo(p, 'ajout-serveur')
  T('M10a Ajouter un serveur ne demande plus de caissier : les serveurs sont à tous les caissiers', (await p.getByRole('switch', { name: 'Attribuer à un caissier' }).count()) === 0 && (await p.locator('#caissier-serveur').count()) === 0)
  await clic(p, 'Ajouter', { exact: true }); await p.waitForTimeout(700)
  await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill('Libre'); await clic(p, 'Ajouter', { exact: true }); await p.waitForTimeout(700)
  T('M11 Zita et Libre sont ajoutés sans caissier, et Équipe n\'a pas de choix de caissier sous eux', /Zita/.test(await txt(p)) && /Libre/.test(await txt(p)) && (await p.locator('select[aria-label="Caissier de Zita"]').count()) === 0 && (await p.locator('select[aria-label="Caissier de Libre"]').count()) === 0)
  // d'anciennes attributions (Fatou à Awa, Moussa à Kofi) : elles continuent de compter pour les prises déjà faites avant ce changement
  const idAttr = (await cA.auth.getUser()).data.user.id, idAttrK = (await cK.auth.getUser()).data.user.id
  const opAttr = async (type, charge) => { const r = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type, charge: { heure: '21:00', ...charge }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error(type + ' : ' + r.error.message) }
  await opAttr('AFFECTER_CAISSIER', { id: ids.fatou, caissier: idAttr, caissierNom: 'Caissier 1 · Awa' })
  await opAttr('AFFECTER_CAISSIER', { id: ids.moussa, caissier: idAttrK, caissierNom: 'Caissier 2 · Kofi' })
  T('M9 Les deux anciennes attributions sont dans la base', !!(await attendre(async () => ((await verifP.from('operation').select('charge').eq('etablissement_id', barId).eq('type', 'AFFECTER_CAISSIER')).data || []).length === 2)))

  // ---------- De l'argent côté serveurs : 5 casiers en stock, Fatou 3 bières payées en espèces (Awa), Moussa 2 bières en MoMo (Kofi) + 1 prise ouverte ----------
  const op = async (type, charge) => { const r = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type, charge: { heure: '21:00', ...charge }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error(type + ' : ' + r.error.message) }
  const idDe = async (type, test) => (((await verifP.from('operation').select('id, charge').eq('etablissement_id', barId).eq('type', type)).data || []).find(test) || {}).id
  // la carte d'un bar neuf est vide : on y met d'abord une bière suivie en stock (son identifiant est celui du geste + « .p »)
  const opProd = crypto.randomUUID(); const PB = `${opProd}.p`
  { const r = await verifP.from('operation').insert({ id: opProd, etablissement_id: barId, type: 'PRODUIT_SAUVER', charge: { heure: '21:00', produit: { nom: 'Béninoise', prix: 700, categorie: 'Bières', suivi: true, taille: 12, seuil: 2, recu: 0 } }, saisi_le: new Date().toISOString() }); if (r.error) throw new Error('produit : ' + r.error.message) }
  await op('AJOUTER_CASIERS', { id: PB, casiers: 5 })
  const pf = crypto.randomUUID(), pm = crypto.randomUUID(), po = crypto.randomUUID()
  const idA = ((await cA.auth.getUser()).data.user || {}).id
  await verifP.from('operation').insert({ id: pf, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:01', panier: { [PB]: 3 }, serveurId: ids.fatou, table: 'T1' }, saisi_le: new Date().toISOString() })
  await verifP.from('operation').insert({ id: pm, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:02', panier: { [PB]: 2 }, serveurId: ids.moussa, table: 'T2' }, saisi_le: new Date().toISOString() })
  await verifP.from('operation').insert({ id: po, etablissement_id: barId, type: 'PRISE', charge: { heure: '21:03', panier: { [PB]: 1 }, serveurId: ids.moussa, table: 'T3' }, saisi_le: new Date().toISOString() })
  await op('ENCAISSER_COMMANDE', { id: pf, paiementId: 'especes', tiroir: true })
  await op('ENCAISSER_COMMANDE', { id: pm, paiementId: 'mtn', reference: 'REF123' })

  // Le promoteur voit tout : 3 500 vendus (2 100 + 1 400)
  await p.reload(); await p.waitForTimeout(2000)
  await onglet(p, 'Accueil')
  await attendre(async () => /3[\s\u00a0\u202f]?500/.test(await txt(p)), 15000) // (après un rechargement, le chiffre arrive quand la lecture est finie)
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
  T('M15 Équipe d\'Awa : tous les serveurs du bar (Fatou, Zita, Moussa)', /Fatou/.test(eqA) && /Zita/.test(eqA) && /Moussa/.test(eqA), eqA.replace(/\n+/g, ' | ').slice(0, 220))
  T('M15b Libre est à la disposition d\'Awa : un caissier ne ressaisit pas les serveurs du bar', /Libre/.test(eqA), eqA.replace(/\n+/g, ' | ').slice(0, 220))
  T('M16 Awa n\'a pas le choix de caissier (réservé au promoteur)', (await a.locator('select[id^="caissier-"]').count()) === 0)
  await photo(a, 'equipe-awa')
  await onglet(a, 'Caisse')
  const caiA = await txt(a)
  T('M17b Dans la caisse d\'Awa, pour une prise : Libre est proposé, comme Fatou et Zita', /Libre/.test(caiA) && /Fatou/.test(caiA), caiA.replace(/\n+/g, ' | ').slice(0, 200))
  T('M17 Caisse d\'Awa : tous les serveurs sont proposés, mais aucune trace de Kofi ni de l\'argent des autres', /Moussa/.test(caiA) && !/Kofi|1[\s  ]?400/.test(caiA), caiA.replace(/\n+/g, ' | ').slice(0, 200))
  await onglet(a, 'Le Point')
  const ptA = await txt(a)
  T('M18 Le Point d\'Awa : l\'argent de Fatou oui, rien de Kofi ni du MoMo de Moussa', /Fatou/.test(ptA) && !/Kofi|1[\s  ]?400/.test(ptA), ptA.replace(/\n+/g, ' | ').slice(0, 260))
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
  T('M21 Équipe de Kofi : tous les serveurs aussi', /Moussa/.test(eqK) && /Libre/.test(eqK) && /Fatou/.test(eqK), eqK.replace(/\n+/g, ' | ').slice(0, 220))
  await photo(k, 'equipe-kofi')
  T('M22 Aucune erreur de script côté Kofi', k.erreurs.length === 0, k.erreurs.join(' | '))


  // ====================== ÉTAPE 2 : chaque caissier clôture SA caisse ======================
  const versMenu = async (x, ligne) => { await x.getByRole('button', { name: 'Menu', exact: true }).click(); await x.waitForTimeout(300); await x.getByText(ligne, { exact: true }).first().click(); await x.waitForTimeout(700) }
  const feuille = (x, nom) => x.getByRole('dialog', { name: nom })
  const recharger = async (x) => { await x.reload(); await x.waitForTimeout(2500) }
  const opsDe = async (type) => (((await verifP.from('operation').select('charge').eq('etablissement_id', barId).eq('type', type)).data) || []).map((o) => o.charge)

  await versMenu(a, 'Ma caisse')
  const maCaisse = await txt(a)
  T('N1 Awa : « Ma caisse » = 2 100 FCFA, sans dépenses, sans trace de Moussa ni de Kofi', /Ma caisse/.test(maCaisse) && /2[\s  ]?100/.test(maCaisse) && !/Noter une dépense|Dépenses payées|Moussa|Kofi/.test(maCaisse), maCaisse.replace(/\n+/g, ' | ').slice(0, 240))
  await photo(a, 'ma-caisse-awa')
  await clic(a, 'Clôturer ma caisse')
  await a.locator('#cloture-compte').fill('2000'); await a.waitForTimeout(200)
  T('N2 La feuille de clôture annonce l\'écart avant de valider : il manque 100', /Il manque 100/.test(await feuille(a, 'Clôturer ma caisse').innerText()))
  await photo(a, 'cloture-feuille-awa')
  await feuille(a, 'Clôturer ma caisse').getByRole('button', { name: 'Clôturer ma caisse' }).click(); await a.waitForTimeout(800)
  T('N3 Awa a clôturé : bandeau « Caisse clôturée », plus de bouton pour compter, sortir ou ajouter', (await a.getByTestId('caisse-cloturee').count()) === 1 && !/Compter ma caisse|Sortir de l.argent|Ajouter de l.argent/.test(await txt(a)))
  await photo(a, 'caisse-cloturee-awa')
  const clots = await attendre(async () => { const l = await opsDe('CAISSE_CLOTURER'); return l.length === 1 ? l : null })
  T('N4 La clôture est dans la base, à la caisse d\'Awa, avec le montant compté', !!clots && clots[0].caisse === idA && clots[0].compte === 2000, JSON.stringify(clots))

  // Une vente sur Fatou ARRIVE APRÈS la clôture (écrite directement dans la base) : la caisse est figée, elle est refusée au rejeu
  const pf2 = crypto.randomUUID()
  await verifP.from('operation').insert({ id: pf2, etablissement_id: barId, type: 'PRISE', charge: { heure: '23:00', panier: { [PB]: 1 }, serveurId: ids.fatou, table: 'T9' }, saisi_le: new Date().toISOString() })
  await op('ENCAISSER_COMMANDE', { id: pf2, paiementId: 'especes', tiroir: true })
  await recharger(a); await versMenu(a, 'Ma caisse')
  const figee = await txt(a)
  T('N5 Caisse figée : la vente arrivée après la clôture ne change rien (toujours 2 100, pas 2 800)', /2[\s  ]?100/.test(figee) && !/2[\s  ]?800/.test(figee) && (await a.getByTestId('caisse-cloturee').count()) === 1, figee.replace(/\n+/g, ' | ').slice(0, 220))

  // Le promoteur voit les caisses
  await recharger(p); await versMenu(p, 'Les caisses')
  const toutes = await txt(p)
  T('N6 Le promoteur : sélecteur à 4 choix (Toutes, Gérant, Caissier 1, Caissier 2)', (await p.getByRole('tab').count()) === 4 && /Toutes les caisses/.test(toutes) && /Gérant/.test(toutes), toutes.replace(/\n+/g, ' | ').slice(0, 220))
  T('N7 « Toutes les caisses » : total 2 100, Awa clôturée avec 100 de moins, Kofi pas encore clôturée', /2[\s  ]?100/.test(await p.getByTestId('caisse-total').innerText()) && /clôturée à/i.test(toutes) && /il manque 100/.test(toutes) && /Pas encore clôturée/.test(toutes), toutes.replace(/\n+/g, ' | ').slice(0, 300))
  await photo(p, 'caisses-toutes')
  await p.getByRole('tab', { name: /Awa/ }).click(); await p.waitForTimeout(500)
  const unAwa = await txt(p)
  T('N8 Onglet d\'Awa : le détail de sa caisse, la clôture, rien de Kofi', (await p.getByTestId('caisse-cloturee').count()) === 1 && /Rouvrir cette caisse/.test(unAwa) && /2[\s  ]?000/.test(unAwa) && !/Moussa/.test(unAwa), unAwa.replace(/\n+/g, ' | ').slice(0, 260))
  await photo(p, 'caisse-awa-promoteur')

  // Le promoteur veut clôturer la journée alors que Kofi n'a pas clôturé : avertissement + « quand même »
  await onglet(p, 'Le Point')
  await clic(p, 'CLÔTURER LA JOURNÉE')
  const avert = await p.getByTestId('caisses-pas-cloturees').innerText().catch(() => '')
  T('N9 Journée : avertissement « caisse pas encore clôturée : Kofi » et bouton « CLÔTURER QUAND MÊME »', /Kofi/.test(avert) && !/Awa/.test(avert) && (await p.getByRole('button', { name: 'CLÔTURER QUAND MÊME' }).count()) === 1, avert.replace(/\n+/g, ' | '))
  await photo(p, 'cloture-journee-avertissement')
  await feuille(p, 'Faire le point maintenant ?').getByRole('button', { name: 'Pas encore' }).click(); await p.waitForTimeout(300)

  // Le promoteur rouvre la caisse d'Awa (elle s'est trompée de comptage)
  await versMenu(p, 'Les caisses'); await p.getByRole('tab', { name: /Awa/ }).click(); await p.waitForTimeout(400)
  await clic(p, 'Rouvrir cette caisse')
  await feuille(p, /Rouvrir la caisse/).getByRole('button', { name: 'Erreur de comptage' }).click()
  await feuille(p, /Rouvrir la caisse/).getByRole('button', { name: 'Oui, rouvrir' }).click(); await p.waitForTimeout(800)
  const rouv = await attendre(async () => { const l = await opsDe('CAISSE_ROUVRIR'); return l.length === 1 ? l : null })
  T('N10 Le promoteur rouvre la caisse d\'Awa : écrit dans la base, bandeau disparu', !!rouv && rouv[0].caisse === idA && (await p.getByTestId('caisse-cloturee').count()) === 0, JSON.stringify(rouv))
  await recharger(a); await versMenu(a, 'Ma caisse')
  T('N11 Awa voit sa caisse rouverte : elle peut de nouveau compter et clôturer', (await a.getByTestId('caisse-cloturee').count()) === 0 && (await a.getByRole('button', { name: 'Clôturer ma caisse' }).count()) >= 1)
  await clic(a, 'Clôturer ma caisse')
  await a.locator('#cloture-compte').fill('2100'); await a.waitForTimeout(200)
  await feuille(a, 'Clôturer ma caisse').getByRole('button', { name: 'Clôturer ma caisse' }).click(); await a.waitForTimeout(800)
  T('N12 Awa clôture à nouveau avec le bon compte : « le compte était bon »', /le compte était bon/i.test(await a.getByTestId('caisse-cloturee').innerText().catch(() => '')))

  // Kofi clôture sa caisse (0 : son seul encaissement était en MoMo)
  await versMenu(k, 'Ma caisse')
  const maK = await txt(k)
  T('N13 Kofi : « Ma caisse » = 0 (son encaissement était en MoMo), pas d\'argent d\'Awa', /Dans ma caisse/.test(maK) && !/2[\s  ]?100|Fatou|Zita/.test(maK), maK.replace(/\n+/g, ' | ').slice(0, 220))
  await clic(k, 'Clôturer ma caisse')
  await k.locator('#cloture-compte').fill('0'); await k.waitForTimeout(200)
  await feuille(k, 'Clôturer ma caisse').getByRole('button', { name: 'Clôturer ma caisse' }).click(); await k.waitForTimeout(800)
  T('N14 Kofi a clôturé sa caisse', (await k.getByTestId('caisse-cloturee').count()) === 1)
  T('N15 Aucune erreur de script côté Awa et Kofi', a.erreurs.length === 0 && k.erreurs.length === 0, a.erreurs.concat(k.erreurs).join(' | '))

  // Toutes les caisses sont clôturées : le promoteur clôture la journée sans avertissement
  await recharger(p); await onglet(p, 'Le Point')
  await clic(p, 'CLÔTURER LA JOURNÉE')
  T('N16 Journée : toutes les caisses sont clôturées, plus d\'avertissement, bouton normal', (await p.getByTestId('caisses-pas-cloturees').count()) === 0 && (await p.getByRole('button', { name: 'OUI, CLÔTURER' }).count()) === 1)
  await p.getByRole('button', { name: 'OUI, CLÔTURER' }).click(); await p.waitForTimeout(1000)
  const jour = await attendre(async () => (await opsDe('CLOTURER')).length >= 1)
  T('N17 La journée est clôturée et écrite dans la base', !!jour)

  // ---------- Après coup : l'historique et les rapports par caisse ----------
  await recharger(p); await versMenu(p, 'Journées passées')
  await p.locator('button[aria-expanded]', { hasText: 'FCFA' }).first().click(); await p.waitForTimeout(500)
  const parCaisse = await p.getByTestId('par-caisse').innerText().catch(() => '')
  T('N18 Journées passées : le détail « Par caisse » (Gérant, Awa 2 100 compte bon, Kofi 1 400 compte bon)', /Gérant/.test(parCaisse) && /Awa/.test(parCaisse) && /2\s?100\sFCFA encaissés/.test(parCaisse) && /Kofi/.test(parCaisse) && /1\s?400\sFCFA encaissés/.test(parCaisse) && /compte bon/.test(parCaisse), parCaisse.replace(/\n+/g, ' | '))
  await photo(p, 'historique-par-caisse')
  await p.getByRole('button', { name: /Menu|Retour/ }).first().click().catch(() => {})
  await recharger(p); await versMenu(p, 'Rapports')
  const rapC = await p.getByTestId('rapport-caissiers').innerText().catch(() => '')
  T('N19 Rapports : la carte « Les caissiers » avec Awa et Kofi, ce que leurs serveurs ont encaissé', /Awa/.test(rapC) && /Kofi/.test(rapC) && /2[\s  ]?100/.test(rapC) && /1[\s  ]?400/.test(rapC) && /aucun écart/.test(rapC), rapC.replace(/\n+/g, ' | '))
  await photo(p, 'rapports-caissiers')
  // Awa n'a plus accès aux journées passées du bar : sa vue n'en garde rien
  T('N20 Aucune erreur de script côté promoteur (étape 3)', p.erreurs.length === 0, p.erreurs.join(' | '))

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
