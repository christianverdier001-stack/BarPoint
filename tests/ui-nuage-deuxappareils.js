// Deux téléphones, UN SEUL compte, UN SEUL bar, CONTRE LE VRAI SUPABASE. Ce qui s'est passé pour de vrai :
//   - un téléphone a envoyé ses encaissements « en visiteur » (session perdue) et la base les a refusés : ils étaient JETÉS ;
//   - « Me déconnecter » sur un téléphone ne doit pas couper l'autre.
// Chaque lancement crée 1 compte et 1 bar de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const s = Date.now().toString(36)
const email = `test-barpoint-2t-${s}@gmail.com`, mdp = `Tst-${s}-Zx9`, nomBar = `Bar deux tel ${s}`
const attendre = async (f, ms = 20000, pas = 250) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* on réessaie */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, pas)) } }

;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const telephone = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }) // un contexte = un téléphone (son propre stockage)
    const page = await ctx.newPage(); page.erreurs = []; page.on('pageerror', (e) => page.erreurs.push(e.message))
    return { ctx, p: page }
  }
  const clic = async (p, nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  const txt = (p) => p.locator('body').innerText()
  const pastille = (p) => p.getByTestId('pastille-synchro').first().innerText().catch(() => '')
  const ajouterServeur = async (p, nom) => {
    await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Équipe' }).click(); await p.waitForTimeout(300)
    await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill(nom); await clic(p, 'Ajouter', { exact: true })
  }
  const ouvrirCompte = async (p) => {
    await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
    await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
    await p.getByText('Compte et synchronisation').first().click(); await p.waitForTimeout(400)
  }
  // le contrôle indépendant : un autre client relit la base sans passer par l'app
  const verif = createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  let barId = null
  const dansLaBase = async (nom) => ((await verif.from('operation').select('type, charge').eq('etablissement_id', barId)).data || []).some((x) => x.type === 'AJOUTER_SERVEUR' && JSON.stringify(x.charge).includes(nom))

  // ---------- Téléphone 1 : crée le bar ----------
  const T1 = await telephone(); const p1 = T1.p
  await p1.goto(URL_APP); await p1.waitForTimeout(700)
  await p1.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {}); await p1.waitForTimeout(400)
  if (!(await p1.getByTestId('ecran-connexion').count())) { await p1.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p1.waitForTimeout(300); await clic(p1, 'Créer un bar') }
  await p1.locator('#creer-nom-bar').fill(nomBar); await p1.locator('#creer-code').fill(codeOuv()); await p1.locator('#compte-prenom').fill('Test'); await p1.locator('#compte-email').fill(email); await p1.locator('#compte-mdp').fill(mdp)
  await Promise.all([p1.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p1, 'Créer mon bar')])
  await p1.waitForTimeout(1200)
  await attendre(async () => /Synchronisé/.test(await pastille(p1)), 25000)
  await verif.auth.signInWithPassword({ email, password: mdp })
  barId = (await verif.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id
  T('E1 Téléphone 1 : le bar est créé et synchronisé', !!barId && /Synchronisé/.test(await pastille(p1)))

  // ---------- Téléphone 2 : le MÊME compte ----------
  const T2 = await telephone(); const p2 = T2.p
  await p2.goto(URL_APP); await p2.waitForTimeout(700)
  await p2.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p2.waitForTimeout(400)
  await p2.locator('#compte-email').fill(email); await p2.locator('#compte-mdp').fill(mdp); await clic(p2, 'Continuer')
  T('E2 Téléphone 2, même compte : le même bar s\'ouvre', await attendre(async () => (await p2.getByTestId('nom-du-bar').innerText().catch(() => '')).includes(nomBar), 25000))
  await attendre(async () => /Synchronisé/.test(await pastille(p2)), 25000)

  await ajouterServeur(p1, 'Fatou')
  T('E3 Un serveur ajouté sur le téléphone 1 arrive dans la base', await attendre(() => dansLaBase('Fatou'), 15000))
  await p2.reload(); await p2.waitForTimeout(2500); await attendre(async () => /Synchronisé/.test(await pastille(p2)), 25000)
  await p2.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Équipe' }).click(); await p2.waitForTimeout(400)
  T('E4 … et le téléphone 2 le voit', await attendre(async () => /Fatou/.test(await txt(p2)), 15000))

  // ---------- Requête partie « en visiteur » (ce qui s'est passé pour de vrai) : rien n'est jeté ----------
  await p2.route(`**://${HOTE}/rest/v1/operation*`, (r) => r.continue({ headers: { ...r.request().headers(), authorization: `Bearer ${process.env.SUPABASE_KEY}` } }))
  await ajouterServeur(p2, 'Yao')
  await p2.waitForTimeout(2500)
  await ouvrirCompte(p2)
  const t5 = await txt(p2)
  T('E5 Envoyé en visiteur : la base répond « permission denied », mais l\'action reste EN ATTENTE (1), jamais jetée', /À envoyer à la base : 1/.test(t5) && !/non enregistrée/.test(t5), t5.replace(/\n+/g, ' / ').slice(0, 400))
  T('E5b … et l\'app dit de se reconnecter, pas « Action refusée »', /Reconnecte-toi/.test(await pastille(p2)), await pastille(p2))
  await p2.unroute(`**://${HOTE}/rest/v1/operation*`)
  await p2.evaluate(() => window.dispatchEvent(new Event('online')))
  T('E6 Dès que la connexion est bonne, l\'action part et arrive dans la base', await attendre(() => dansLaBase('Yao'), 20000))

  // ---------- Session perdue pour de vrai sur le téléphone 2 ----------
  await p2.evaluate(() => localStorage.removeItem('barpoint-compte'))
  await p2.reload(); await p2.waitForTimeout(2500)
  await ajouterServeur(p2, 'Kossi')
  await p2.waitForTimeout(2500)
  await ouvrirCompte(p2)
  const t7 = await txt(p2)
  T('E7 Plus de compte connecté : l\'action de « Kossi » attend (1), rien n\'est refusé ni jeté', /À envoyer à la base : 1/.test(t7) && !/non enregistrée/.test(t7), t7.replace(/\n+/g, ' / ').slice(0, 300))
  T('E7b … rien n\'est parti en visiteur : Kossi n\'est pas dans la base', !(await dansLaBase('Kossi')))
  await clic(p2, 'Se connecter ou créer un compte')
  await p2.locator('#compte-email').fill(email); await p2.locator('#compte-mdp').fill(mdp); await clic(p2, 'Continuer')
  T('E8 Reconnecté : l\'action de « Kossi » part toute seule', await attendre(() => dansLaBase('Kossi'), 25000))


  // ---------- Les 4 refus laissés par l'ancienne version (ce que le téléphone du promoteur affichait) ----------
  await p2.evaluate((id) => {
    const refus = Array.from({ length: 4 }, (_, i) => ({ id: 'ancien' + i, type: 'ENCAISSER_COMMANDE', raison: 'permission denied for table operation', texte: 'La base a refusé : permission denied for table operation', code: '42501', le: Date.now() }))
    localStorage.setItem('barpoint-file-' + id, JSON.stringify({ v: 1, file: [], refus }))
  }, barId)
  await p2.reload(); await p2.waitForTimeout(2500)
  await attendre(async () => /Action refusée/.test(await pastille(p2)), 15000)
  await ouvrirCompte(p2)
  const t9 = await txt(p2)
  T('E8b Les 4 anciens refus : le message est clair (« Refais-la »), plus de « permission denied for table operation »', /4 actions non enregistrées/.test(t9) && /Refais-la/.test(t9) && !/permission denied/.test(t9), t9.replace(/\n+/g, ' / ').slice(0, 300))
  T('E8c … et « Synchroniser » ne les renvoie pas : le texte l\'explique', /ne les renvoie pas/.test(t9))
  await clic(p2, 'J’ai lu, effacer les refus')
  T('E8d « J\'ai lu, effacer les refus » : la pastille repasse à « Synchronisé »', await attendre(async () => /Synchronisé/.test(await pastille(p2)), 15000), await pastille(p2))

  // ---------- L'ancien bar du téléphone (sans compte) : rangé en bas, et seulement s'il contient quelque chose ----------
  const fs = require('fs')
  const ancien = fs.readFileSync(require('path').join(__dirname, 'seed-navigateur.json'), 'utf8')
  const vide = (() => { const g = JSON.parse(ancien); for (const k of ['journal', 'mouvements', 'depenses', 'ardoise', 'clients', 'soirees', 'archive', 'factures']) g.etat[k] = []; g.etat.caisse.mouvements = []; return JSON.stringify(g) })()
  await p2.evaluate((g) => localStorage.setItem('barpoint-sauvegarde', g), ancien)
  await p2.reload(); await p2.waitForTimeout(2500); await ouvrirCompte(p2)
  const bloc = p2.getByTestId('bloc-ancien-bar')
  const tl = (await bloc.count()) ? await bloc.innerText() : ''
  T('F1 Un ancien bar avec des données : la section « Ancien bar de ce téléphone » est là, avec son nom et ce qu\'il contient', /Chez Maman/.test(tl) && /prise/.test(tl) && /dernière activité/.test(tl), tl.replace(/\n+/g, ' / ').slice(0, 250))
  T('F2 … il n\'est plus dans le bloc du haut (plus de bouton « le bar gardé sur ce téléphone »)', (await p2.getByTestId('bloc-synchro').getByRole('button', { name: /sans compte/ }).count()) === 0)
  T('F3 … la section est tout en bas de l\'écran, après « Où sont mes données ? »', await p2.evaluate(() => { const a = document.querySelector('[data-testid=bloc-donnees]'), b = document.querySelector('[data-testid=bloc-ancien-bar]'); return !!a && !!b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 }))
  await bloc.getByRole('button').click(); await p2.waitForTimeout(300)
  const conf = await p2.getByRole('alertdialog').innerText().catch(() => '')
  T('F4 Toucher le bouton demande confirmation, avec ce que contient le bar et « ne part pas en ligne »', /Chez Maman/.test(conf) && /ne part pas en ligne/.test(conf) && /prise/.test(conf), conf.replace(/\n+/g, ' / ').slice(0, 250))
  await clic(p2, 'Annuler')
  await p2.evaluate((g) => localStorage.setItem('barpoint-sauvegarde', g), vide)
  await p2.reload(); await p2.waitForTimeout(2500); await ouvrirCompte(p2)
  T('F5 Un ancien bar sans aucune donnée : rien n\'est proposé', (await p2.getByTestId('bloc-ancien-bar').count()) === 0 && !/Ancien bar/.test(await txt(p2)))
  await p2.evaluate(() => localStorage.removeItem('barpoint-sauvegarde'))

  // ---------- Se déconnecter sur le téléphone 1 ne coupe pas le téléphone 2 ----------
  await ouvrirCompte(p1)
  await clic(p1, 'Me déconnecter')
  await attendre(async () => (await p1.getByTestId('landing').count()) === 1, 10000)
  const brut = await p2.evaluate(() => localStorage.getItem('barpoint-compte'))
  const refresh = JSON.parse(brut || '{}').refresh_token
  const test = createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const r = await test.auth.refreshSession({ refresh_token: refresh })
  T('E9 Après « Me déconnecter » sur le téléphone 1, la connexion du téléphone 2 est toujours valable', !!refresh && !r.error && !!r.data?.session, r.error?.message || '')
  T('D10 Aucune erreur JavaScript', T1.p.erreurs.length + T2.p.erreurs.length === 0, [...T1.p.erreurs, ...T2.p.erreurs].join('|'))
  await b.close()
  console.log(`RÉSUMÉ ui-nuage-deuxappareils : ${res.filter((r) => r.ok).length} conformes / ${res.length}`)
  process.exit(res.every((r) => r.ok) ? 0 : 1)
})().catch((e) => { console.log('ECHEC global', e.message); process.exit(1) })
