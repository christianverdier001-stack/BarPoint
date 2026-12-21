// Test navigateur du mode « compte et synchronisation » CONTRE LE VRAI PROJET SUPABASE (chaque lancement crée un compte et un bar de test).
// Coupures simulées en refusant les requêtes vers Supabase (le téléphone reste connecté à l'app, seule la base est injoignable).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const suffixe = Date.now().toString(36)
const email = `test-barpoint-ui-${suffixe}@gmail.com`, mdp = `Tst-${suffixe}-Zx9`, nomBar = `Bar test UI ${suffixe}`
const attendre = async (f, ms = 20000, pas = 250) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* on réessaie */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, pas)) } }

;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const nouveau = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    page.erreurs = []
    page.on('pageerror', (e) => page.erreurs.push('pageerror: ' + e.message))
    return { ctx, page }
  }
  const passer = async (p) => { const bt = p.getByRole('button', { name: /^(Passer|Essayer la démo)$/ }).first(); if (await bt.count()) { await bt.click().catch(() => {}); await p.waitForTimeout(250) } }
  const txt = (p) => p.locator('body').innerText()
  const pastille = (p) => p.getByTestId('pastille-synchro').innerText().catch(() => '')
  const clic = async (p, nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  const onglet = async (p, nom) => { await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: nom }).click(); await p.waitForTimeout(300) }
  const coupe = (p) => p.route(`**://${HOTE}/**`, (r) => r.abort('internetdisconnected'))
  const rend = (p) => p.unroute(`**://${HOTE}/**`)
  const ajouterServeur = async (p, nom) => { await onglet(p, 'Équipe'); await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill(nom); await clic(p, 'Ajouter', { exact: true }) }

  // Le contrôle indépendant : un autre client, connecté avec le même compte, relit la base sans passer par l'app
  const verif = createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  let barId = null
  const ops = async (type) => {
    const r = await verif.from('operation').select('id, type').eq('etablissement_id', barId)
    if (r.error) throw new Error(r.error.message)
    return type ? r.data.filter((x) => x.type === type) : r.data
  }

  // ---------- C0 : sans connexion configurée, rien ne change (le bar du téléphone) ----------
  {
    const { ctx, page } = await nouveau(); await page.goto(URL_APP); await page.waitForTimeout(500); await passer(page)
    const t = await txt(page)
    if (!/DÉMO/.test(t)) console.log('   écran:', t.replace(/\n+/g, ' | ').slice(0, 300), ' erreurs:', page.erreurs.join(' | '))
    T('C0 Aucun bar du nuage choisi : l’app reste la démo, sans pastille de synchro', /DÉMO/.test(t) && (await pastille(page)) === '')
    await ctx.close()
  }

  // ---------- C1 : créer un compte depuis l'écran ----------
  const A = await nouveau(); const p = A.page
  await p.goto(URL_APP); await p.waitForTimeout(500); await passer(p)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  T('C1a Le menu ne répète pas « Compte et synchronisation » ; Paramètres le propose', !/Compte et synchronisation/.test(await txt(p)))
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  T('C1a2 Paramètres propose « Compte et synchronisation »', /Compte et synchronisation/.test(await txt(p)))
  await p.getByText('Compte et synchronisation').first().click(); await p.waitForTimeout(300)
  await clic(p, 'Se connecter ou créer un compte')
  T('C1b Un vrai écran de connexion s\'ouvre (e-mail, mot de passe, mot de passe oublié, onglets E-mail et Téléphone, E-mail d\'abord)', (await p.getByTestId('ecran-connexion').count()) === 1 && (await p.locator('#compte-email').count()) === 1 && /Mot de passe oublié/.test(await txt(p)) && (await p.getByTestId('moyen-email').getAttribute('aria-selected')) === 'true' && (await p.getByTestId('moyen-tel').count()) === 1)
  await clic(p, 'Créer un bar')
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#creer-code').fill(codeOuv()); await p.locator('#compte-prenom').fill('Test'); await p.locator('#compte-email').fill(email); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p, 'Créer mon bar')])
  await p.waitForTimeout(800)
  T('C2a Le bar créé est ouvert, avec son nom', (await txt(p)).includes(nomBar))
  T('C2b La pastille passe à « Synchronisé »', await attendre(async () => /Synchronisé/.test(await pastille(p)), 20000), await pastille(p))
  { const s = await verif.auth.signInWithPassword({ email, password: mdp }); const l = await verif.from('adhesion').select('etablissement_id, etablissement(nom)'); barId = l.data?.[0]?.etablissement_id; T('C2c Le bar existe dans la base, au nom du compte', !s.error && l.data?.[0]?.etablissement?.nom === nomBar, barId) }

  // ---------- C3 : un geste est visible tout de suite, puis arrive dans la base ----------
  await ajouterServeur(p, 'Fatou')
  T('C3a Serveur visible immédiatement', /Fatou/.test(await txt(p)))
  T('C3b La ligne arrive dans la base', await attendre(async () => (await ops('AJOUTER_SERVEUR')).length === 1, 15000))
  T('C3c Pastille revenue à « Synchronisé »', await attendre(async () => /Synchronisé/.test(await pastille(p)), 10000), await pastille(p))

  // ---------- C4 (F6) : la base est injoignable : on continue, rien ne se perd ----------
  await coupe(p)
  await ajouterServeur(p, 'Kossi')
  const t4 = await txt(p)
  T('C4a Base injoignable : le serveur est quand même pris et visible', /Kossi/.test(t4))
  T('C4b La pastille dit qu’il y a quelque chose à envoyer ou que l’on est hors ligne', await attendre(async () => /à envoyer|Hors ligne/.test(await pastille(p)), 10000), await pastille(p))
  T('C4c La base n’a rien reçu pendant la coupure', (await ops('AJOUTER_SERVEUR')).length === 1)
  // F6 + rechargement : fermer l'app avec des lignes en attente
  await p.reload(); await p.waitForTimeout(1200)
  await onglet(p, 'Équipe')
  T('C4d Page rechargée pendant la coupure : Kossi est toujours là (copie + file gardées dans le téléphone)', /Kossi/.test(await txt(p)) && /Fatou/.test(await txt(p)))
  T('C4e … et la pastille montre ce qui attend', /à envoyer|Hors ligne/.test(await pastille(p)), await pastille(p))
  // l'écran « Compte et synchronisation » explique la situation, en mots simples
  await p.getByTestId('pastille-synchro').first().click(); await p.waitForTimeout(500)
  const avis = p.getByTestId('avis-hors-ligne')
  const tavis = (await avis.count()) ? await avis.innerText() : ''
  T('C4e2 Hors ligne : « Compte et synchronisation » le dit, rassure (ça reste dans le téléphone) et promet l\'envoi automatique', /Pas de connexion internet/.test(tavis) && /reste dans le téléphone/.test(tavis) && /tout seul/.test(tavis) && /\d+ à envoyer/.test(tavis), tavis.replace(/\n+/g, ' / '))
  // retour du réseau : sans toucher à rien
  await rend(p); await p.evaluate(() => window.dispatchEvent(new Event('online')))
  T('C4f0 Réseau revenu : l\'avis disparaît tout seul et « À envoyer » retombe à 0, sans toucher « Synchroniser »', await attendre(async () => (await p.getByTestId('avis-hors-ligne').count()) === 0 && (await p.getByTestId('nb-attente').innerText().catch(() => 'x')) === '0', 30000), tavis ? await p.getByTestId('nb-attente').innerText().catch(() => '?') : '')
  await onglet(p, 'Équipe')
  T('C4f Réseau revenu : tout part, la pastille repasse à « Synchronisé »', await attendre(async () => /Synchronisé/.test(await pastille(p)), 30000), await pastille(p))
  T('C4g La base a les 2 serveurs, sans doublon', (await ops('AJOUTER_SERVEUR')).length === 2, String((await ops('AJOUTER_SERVEUR')).length))

  // ---------- C5 (F7) : pas de clôture tant que des lignes attendent ----------
  await coupe(p)
  await ajouterServeur(p, 'Yao')
  await onglet(p, 'Le Point')
  await clic(p, 'CLÔTURER LA JOURNÉE'); await clic(p, 'OUI, CLÔTURER')
  const t5 = await txt(p)
  T('C5a Clôture refusée avec une explication', /encore d.être envoyée/.test(t5), (t5.match(/[^\n]*encore d.être[^\n]*/) || [''])[0].slice(0, 80))
  T('C5b Pas de bilan affiché comme si la journée était clôturée', !/Voir le bilan/.test(t5) && !/Bilan de la journée/i.test(t5))
  await rend(p); await p.evaluate(() => window.dispatchEvent(new Event('online')))
  await attendre(async () => /Synchronisé/.test(await pastille(p)), 30000)
  T('C5c Rien n’a clôturé la journée en base', (await ops('CLOTURER')).length === 0)
  await p.waitForTimeout(500)
  await clic(p, 'CLÔTURER LA JOURNÉE'); await clic(p, 'OUI, CLÔTURER')
  T('C5d Une fois tout parti, la clôture passe et arrive dans la base', await attendre(async () => (await ops('CLOTURER')).length === 1, 15000))

  // ---------- C6 : un autre téléphone retrouve le bar (relu depuis la base) ----------
  const B = await nouveau(); const q = B.page
  await q.goto(URL_APP); await q.waitForTimeout(500); await passer(q)
  await q.getByRole('button', { name: 'Menu', exact: true }).click(); await q.waitForTimeout(300)
  await q.getByText('Paramètres', { exact: true }).first().click(); await q.waitForTimeout(300)
  await q.getByText('Compte et synchronisation').first().click(); await q.waitForTimeout(300)
  await clic(q, 'Se connecter ou créer un compte')
  await q.locator('#compte-email').fill(email); await q.locator('#compte-mdp').fill(mdp)
  await clic(q, 'Continuer')
  T('C6a Le 2e téléphone se connecte : son seul bar s\'ouvre tout seul', await attendre(async () => (await q.getByTestId('nom-du-bar').innerText().catch(() => '')).includes(nomBar), 25000))
  await q.waitForTimeout(800)
  await attendre(async () => /Synchronisé/.test(await pastille(q)), 20000)
  await onglet(q, 'Équipe')
  const t6 = await txt(q)
  T('C6b Le 2e téléphone reconstruit le bar depuis la base : Fatou, Kossi, Yao', /Fatou/.test(t6) && /Kossi/.test(t6) && /Yao/.test(t6))
  await onglet(q, 'Le Point')
  T('C6c … et la journée est bien clôturée', /NOUVELLE JOURNÉE|clôtur/i.test(await txt(q)))

  // ---------- C9 : « Me déconnecter » ramène à la page d'accueil, et « Se connecter » retrouve le bar ----------
  const a = A.page
  await a.reload(); await a.waitForTimeout(1500)
  await a.getByRole('button', { name: 'Menu', exact: true }).click(); await a.waitForTimeout(300)
  await a.getByText('Paramètres', { exact: true }).first().click(); await a.waitForTimeout(300)
  await a.getByText('Compte et synchronisation').first().click(); await a.waitForTimeout(300)
  await clic(a, 'Me déconnecter')
  T('C9a Après « Me déconnecter », la page d\'accueil s\'affiche', await attendre(async () => (await a.getByTestId('landing').count()) === 1, 10000))
  T('C9a2 … et derrière la page d\'accueil, le nom du bar n\'est plus en haut', (await a.getByTestId('nom-du-bar').count()) === 0)
  T('C9b … avec le mot « Tu es déconnecté » et le nom du bar', (await a.getByTestId('mot-deconnecte').innerText()).includes(nomBar))
  T('C9c … sans la démo (le bar est resté sur le téléphone)', (await a.getByRole('button', { name: /^Essayer la démo$/ }).count()) === 0 && (await a.getByRole('button', { name: 'Se connecter' }).count()) >= 1)
  await a.reload(); await a.waitForTimeout(1500)
  T('C9d Après un rechargement, la page d\'accueil est toujours là', (await a.getByTestId('landing').count()) === 1)
  await a.getByRole('button', { name: 'Se connecter' }).first().click(); await a.waitForTimeout(500)
  T('C9e « Se connecter » ouvre l\'écran de connexion', (await a.getByTestId('landing').count()) === 0 && (await a.getByTestId('ecran-connexion').count()) === 1 && (await a.locator('#compte-email').count()) === 1)
  T('C9e2 Déconnecté : ni le nom ni le logo du bar en haut, ni menus du bar (logo BarPoint seulement)', (await a.getByTestId('nom-du-bar').count()) === 0 && (await a.getByTestId('logo-du-bar').count()) === 0 && (await a.getByRole('navigation', { name: 'Menu principal' }).count()) === 0 && (await a.getByTestId('entete-deconnecte').count()) === 1)
  await a.locator('#compte-email').fill(email); await a.locator('#compte-mdp').fill(mdp); await clic(a, 'Continuer')
  T('C9f Reconnecté : on retrouve le bar, synchronisé', await attendre(async () => /Synchronisé/.test(await pastille(a)) && (await a.getByTestId('ecran-connexion').count()) === 0, 25000))
  await a.reload(); await a.waitForTimeout(1500)
  T('C9g Après reconnexion et rechargement, plus de page d\'accueil', (await a.getByTestId('landing').count()) === 0)

  // ---------- C12 : renommer le bar met à jour « Compte et synchronisation » (et la base) ----------
  const nomRenomme = `Bar renommé ${suffixe}`
  await a.getByRole('button', { name: 'Menu', exact: true }).click(); await a.waitForTimeout(300)
  await a.getByText('Paramètres', { exact: true }).first().click(); await a.waitForTimeout(300)
  await a.locator('#param-nom-bar').fill(nomRenomme); await a.getByRole('button', { name: 'Enregistrer' }).click(); await a.waitForTimeout(600)
  T('C12a Le nouveau nom du bar est en haut de l’écran', (await a.getByTestId('nom-du-bar').innerText().catch(() => '')).trim() === nomRenomme)
  const lienCompte = await a.getByRole('button', { name: /Compte et synchronisation/ }).first().innerText().catch(() => '')
  T('C12b Paramètres : le lien « Compte et synchronisation » montre le nouveau nom', lienCompte.includes(nomRenomme) && !lienCompte.includes(nomBar), lienCompte.replace(/\n+/g, ' / '))
  await a.getByRole('button', { name: /Compte et synchronisation/ }).first().click(); await a.waitForTimeout(400)
  const blocM = await a.getByTestId('bloc-synchro').innerText().catch(() => '')
  T('C12c « Compte et synchronisation » : le bar ouvert porte le nouveau nom, pas l’ancien', blocM.includes(nomRenomme) && !blocM.includes(nomBar), blocM.replace(/\n+/g, ' / ').slice(0, 140))
  T('C12d La base a reçu le nouveau nom du bar', await attendre(async () => { const r = await verif.from('etablissement').select('nom').eq('id', barId).maybeSingle(); return r.data?.nom === nomRenomme }, 15000))
  T('C12e Aucune erreur JavaScript en renommant', A.page.erreurs.length === 0, A.page.erreurs.slice(0, 2).join(' | '))
  await a.reload(); await a.waitForTimeout(1500)
  await attendre(async () => /Synchronisé/.test(await pastille(a)), 20000)
  await a.getByRole('button', { name: 'Menu', exact: true }).click(); await a.waitForTimeout(300)
  await a.getByText('Paramètres', { exact: true }).first().click(); await a.waitForTimeout(300)
  await a.getByRole('button', { name: /Compte et synchronisation/ }).first().click(); await a.waitForTimeout(400)
  T('C12f Après rechargement, « Compte et synchronisation » garde le nouveau nom', (await a.getByTestId('bloc-synchro').innerText().catch(() => '')).includes(nomRenomme))
  // on remet le nom de départ pour la suite du test
  await a.getByRole('button', { name: /Paramètres/ }).first().click(); await a.waitForTimeout(300)
  await a.locator('#param-nom-bar').fill(nomBar); await a.getByRole('button', { name: 'Enregistrer' }).click(); await a.waitForTimeout(600)
  T('C12g Le nom de départ est remis (la suite du test garde ses repères)', await attendre(async () => { const r = await verif.from('etablissement').select('nom').eq('id', barId).maybeSingle(); return r.data?.nom === nomBar }, 15000))

  // ---------- C10 : « Créer mon bar » depuis la page d'accueil : un seul formulaire, compte + bar ----------
  const C = await nouveau(); const c = C.page
  const email2 = `test-barpoint-ui-b${suffixe}@gmail.com`, nomBar2 = `Bar neuf ${suffixe}`
  await c.goto(URL_APP); await c.waitForTimeout(800)
  await c.getByRole('button', { name: 'Créer mon bar', exact: true }).first().click(); await c.waitForTimeout(500)
  T('C10a « Créer mon bar » ouvre un seul formulaire (nom, e-mail, mot de passe)', (await c.locator('#creer-nom-bar').count()) === 1 && (await c.locator('#compte-email').count()) === 1 && (await c.locator('#compte-mdp').count()) === 1)
  await c.locator('#creer-nom-bar').fill(nomBar2); await c.locator('#creer-code').fill(codeOuv()); await c.locator('#compte-prenom').fill('Test'); await c.locator('#compte-email').fill(email2); await c.locator('#compte-mdp').fill(mdp)
  await c.getByRole('button', { name: 'Créer mon bar', exact: true }).first().click()
  T('C10b Le compte et le bar sont créés d\'un coup : le nom du bar est en haut', await attendre(async () => (await c.getByTestId('nom-du-bar').innerText().catch(() => '')).includes(nomBar2), 30000), (await txt(c)).slice(0, 120).replace(/\n/g, ' '))
  T('C10c Aucune erreur JavaScript pendant la création', C.page.erreurs.length === 0, C.page.erreurs.join('|'))

  // ---------- C11 : bar gardé sur le téléphone + compte connecté (sans bar en ligne choisi) : « Me déconnecter » ramène aussi à la page d'accueil ----------
  // (l'app en ligne ne permet plus de créer un bar sans compte : on pose un ancien bar du téléphone, comme chez quelqu'un qui l'avait déjà)
  // un compte qui n'a aucun bar en ligne (un compte avec un seul bar l'ouvre tout seul à la connexion, c'est testé ailleurs)
  const email3 = `test-barpoint-ui-c${suffixe}@gmail.com`
  const sansBar = createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  const r3 = await sansBar.auth.signUp({ email: email3, password: mdp })
  if (r3.error || !r3.data.session) throw new Error('compte sans bar non créé : ' + (r3.error?.message || 'pas de session'))
  const D = await nouveau(); const d = D.page
  const graine = require('fs').readFileSync(__dirname + '/seed-navigateur.json', 'utf8')
  await d.addInitScript((g) => { try { if (!localStorage.getItem('barpoint-sauvegarde') && !sessionStorage.getItem('seeded')) { localStorage.setItem('barpoint-sauvegarde', g); sessionStorage.setItem('seeded', '1') } } catch { /* rien */ } }, graine)
  await d.goto(URL_APP); await d.waitForTimeout(800); await passer(d)
  await d.getByRole('button', { name: 'Menu', exact: true }).click(); await d.waitForTimeout(300)
  await d.getByText('Paramètres', { exact: true }).first().click(); await d.waitForTimeout(300)
  await d.getByText('Compte et synchronisation').first().click(); await d.waitForTimeout(300)
  await clic(d, 'Se connecter ou créer un compte')
  await d.locator('#compte-email').fill(email3); await d.locator('#compte-mdp').fill(mdp); await clic(d, 'Continuer')
  T('C11a Compte connecté, bar du téléphone gardé (sans bar en ligne)', await attendre(async () => (await d.getByTestId('email-connecte').count()) === 1, 20000))
  await clic(d, 'Me déconnecter')
  T('C11b « Me déconnecter » : la page d\'accueil s\'affiche aussi dans ce cas', await attendre(async () => (await d.getByTestId('landing').count()) === 1, 10000))
  T('C11c … avec « Ouvrir mon bar sans me connecter », sans la démo', (await d.getByTestId('landing').getByRole('button', { name: 'Ouvrir mon bar sans me connecter' }).count()) === 1 && (await d.getByRole('button', { name: /^Essayer la démo$/ }).count()) === 0, `sans=${await d.getByTestId('landing').getByRole('button', { name: 'Ouvrir mon bar sans me connecter' }).count()} demo=${await d.getByRole('button', { name: /^Essayer la démo$/ }).count()}`)
  await d.getByTestId('landing').getByRole('button', { name: 'Se connecter', exact: true }).first().click(); await d.waitForTimeout(500)
  T('C11d « Se connecter » : écran nu, ni nom du bar ni menus, mais la porte « sans me connecter » reste', (await d.getByTestId('nom-du-bar').count()) === 0 && (await d.getByRole('navigation', { name: 'Menu principal' }).count()) === 0 && (await d.getByRole('button', { name: 'Ouvrir mon bar sans me connecter' }).count()) === 1)
  await clic(d, 'Ouvrir mon bar sans me connecter')
  T('C11e Le bar du téléphone s\'ouvre (Chez Maman), menus revenus', (await d.getByTestId('nom-du-bar').innerText().catch(() => '')).trim() === 'Chez Maman' && (await d.getByRole('navigation', { name: 'Menu principal' }).count()) === 1)
  await d.reload(); await d.waitForTimeout(1500)
  T('C11f Après rechargement : le bar, pas de page d\'accueil', (await d.getByTestId('landing').count()) === 0 && (await d.getByTestId('nom-du-bar').count()) === 1)

  // ---------- C8 : les règles durcies de la base, sur le vrai projet ----------
  const court = await verif.rpc('creer_etablissement', { p_nom: 'A', p_type: '' })
  T('C8a Le vrai projet refuse un nom de bar d’une lettre', /nom_invalide/.test(court.error?.message || ''), court.error?.message)
  const deux = await verif.rpc('creer_etablissement', { p_nom: 'Deuxième bar', p_type: '' })
  T('C8b Le vrai projet : un compte = un bar (le compte a déjà le sien, un 2e est refusé)', /un_seul_bar/.test(deux.error?.message || ''), deux.error?.message || 'accepté !')

  const erreurs = [...A.page.erreurs, ...B.page.erreurs]
  T('C7 Aucune erreur JavaScript dans l’app', erreurs.length === 0, erreurs.slice(0, 2).join(' | '))
  console.log(`\nDonnées de test créées (compte ${email}, bar ${nomBar}). Nettoyage : dans l’éditeur SQL de Supabase, « select public.nettoyer_donnees_de_test(); »`)
  const ko = res.filter((x) => !x.ok).length
  console.log(`RÉSUMÉ ui-nuage : ${res.length - ko} conformes / ${res.length}`)
  await b.close(); process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC (plantage du test)', e.stack.split('\n').slice(0, 4).join(' | ')); process.exit(2) })
