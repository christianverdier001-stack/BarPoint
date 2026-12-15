// Deux comptes sur UN MÊME téléphone, CONTRE LE VRAI SUPABASE : se déconnecter d'un compte pour entrer dans l'autre.
// Défaut corrigé : le bar du 1er compte restait ouvert avec « Bar inaccessible » (il n'est pas au 2e compte), sans moyen d'en changer.
// Chaque lancement crée 3 comptes et 4 bars de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const s = Date.now().toString(36)
const mdp = `Tst-${s}-Zx9`
const emailA = `test-barpoint-2c-a-${s}@gmail.com`, emailB = `test-barpoint-2c-b-${s}@gmail.com`, emailC = `test-barpoint-2c-c-${s}@gmail.com`, emailX = `test-barpoint-2c-x-${s}@gmail.com`
const nomA = `Bar A ${s}`, nomB = `Bar B ${s}`, nomC1 = `Bar C un ${s}`, nomC2 = `Bar C deux ${s}`
const attendre = async (f, ms = 20000, pas = 250) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* on réessaie */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, pas)) } }

;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } })
  const p = await ctx.newPage(); const erreurs = []; p.on('pageerror', (e) => erreurs.push(e.message))
  const txt = () => p.locator('body').innerText()
  const clic = async (nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  const cree = () => createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  const nomBar = () => p.getByTestId('nom-du-bar').innerText().catch(() => '')
  const pastille = () => p.getByTestId('pastille-synchro').innerText().catch(() => '')
  const ouvrirCompte = async () => {
    await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
    await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
    await p.getByText('Compte et synchronisation').first().click(); await p.waitForTimeout(400)
  }
  const sortir = async () => { await ouvrirCompte(); await clic('Me déconnecter'); await attendre(async () => (await p.getByTestId('landing').count()) === 1, 10000) }
  const entrer = async (email) => {
    if (!(await p.getByTestId('ecran-connexion').count())) { await p.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p.waitForTimeout(400) }
    await p.locator('#compte-email').fill(email); await p.locator('#compte-mdp').fill(mdp); await clic('Continuer')
  }

  // Les comptes B et C existent déjà côté base (créés en dehors de l'app), chacun avec ses bars
  const prepare = async (email, noms) => {
    const c = cree(); const r = await c.auth.signUp({ email, password: mdp })
    if (r.error || !r.data.session) throw new Error('compte test non créé : ' + (r.error?.message || 'pas de session'))
    const ids = []
    const u = await c.rpc('utiliser_code_ouverture', { p_code: codeOuv() }); if (u.error) throw new Error('code de création refusé : ' + u.error.message)
    for (const n of noms) { const e = await c.rpc('creer_etablissement', { p_nom: n, p_type: '' }); if (e.error) throw new Error(e.error.message); ids.push(e.data) }
    return ids
  }
  const [idB] = await prepare(emailB, [nomB])
  // C : promoteur de SON bar (un compte = un bar) et invité caissier dans le bar d'un autre compte (X) : deux bars à choisir
  await prepare(emailC, [nomC1])
  const [idC2] = await prepare(emailX, [nomC2])
  {
    const x = cree(); await x.auth.signInWithPassword({ email: emailX, password: mdp })
    const inv = await x.rpc('inviter', { p_etablissement: idC2, p_nom: 'C', p_libelle: 'Caissier', p_droits: ['caisse'], p_email: '', p_telephone: '' })
    if (inv.error) throw new Error('invitation : ' + inv.error.message)
    const c = cree(); await c.auth.signInWithPassword({ email: emailC, password: mdp })
    const ac = await c.rpc('accepter_invitation', { p_code: inv.data?.code || inv.data })
    if (ac.error) throw new Error('acceptation : ' + ac.error.message)
  }

  // ---------- Le compte A crée son bar sur ce téléphone ----------
  await p.goto(URL_APP); await p.waitForTimeout(700)
  await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {}); await p.waitForTimeout(400)
  if (!(await p.getByTestId('ecran-connexion').count())) { await p.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p.waitForTimeout(300); await clic('Créer un bar') }
  await p.locator('#creer-nom-bar').fill(nomA); await p.locator('#creer-code').fill(codeOuv()); await p.locator('#compte-prenom').fill('Test'); await p.locator('#compte-email').fill(emailA); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic('Créer mon bar')])
  await p.waitForTimeout(1200)
  T('D1 Le compte A a son bar ouvert sur le téléphone', (await nomBar()).includes(nomA) || (await txt()).includes(nomA))

  // ---------- A se déconnecte, B se connecte : on arrive dans le bar de B ----------
  await sortir()
  // le téléphone garde en plus un ancien bar avec des données (avant les comptes) : ça ne doit pas empêcher d'ouvrir directement le bar du compte
  await p.evaluate((g) => localStorage.setItem('barpoint-sauvegarde', g), require('fs').readFileSync(require('path').join(__dirname, 'seed-navigateur.json'), 'utf8'))
  await p.reload(); await p.waitForTimeout(1500)
  await entrer(emailB)
  T('D2 Le compte B se connecte sur le même téléphone : c\'est SON bar qui s\'ouvre (même si le téléphone garde un ancien bar avec des données)', await attendre(async () => (await nomBar()).includes(nomB), 25000), await nomBar())
  await attendre(async () => /Synchronisé/.test(await pastille()), 20000)
  T('D3 … et il n\'est pas « Bar inaccessible »', !/inaccessible/i.test(await pastille()), await pastille())
  T('D3b … ni le bar de A, ni son nom, nulle part à l\'écran', !(await txt()).includes(nomA))

  // ---------- B se déconnecte, A revient : retrouve son bar ----------
  await sortir()
  await entrer(emailA)
  T('D4 A revient : il retrouve son bar (pas celui de B)', await attendre(async () => (await nomBar()).includes(nomA), 25000), await nomBar())
  await attendre(async () => /Synchronisé/.test(await pastille()), 20000)
  await ouvrirCompte(); await p.waitForTimeout(1500)
  T('D4b A n\'a qu\'un bar, déjà ouvert : ni « Mes bars » ni « Changer de bar », ni formulaire pour en créer un autre (un compte = un bar)', !/Mes bars|Changer de bar|Créer ce bar|Ajouter un autre bar/.test(await txt()) && (await p.locator('#compte-nouveau').count()) === 0 && (await p.getByTestId('bloc-bars').count()) === 0, (await txt()).replace(/\n+/g, ' | ').slice(0, 300))
  T('D4c … son titre est écrit sous son adresse e-mail : « Ton titre : Promoteur »', (await p.getByTestId('titre-compte').innerText().catch(() => '')) === 'Promoteur')

  // ---------- C a DEUX bars : on ne devine pas, on laisse choisir ----------
  await sortir()
  await entrer(emailC)
  T('D5 Le compte C a deux bars : on lui demande lequel ouvrir', await attendre(async () => (await p.getByTestId('choix-bar').count()) === 1, 25000))
  const t5 = await p.getByTestId('choix-bar').innerText()
  T('D5b … avec les deux bars de C, et pas le bar de A', t5.includes(nomC1) && t5.includes(nomC2) && !t5.includes(nomA))
  await p.getByTestId('choix-bar').getByRole('button', { name: new RegExp(nomC2) }).click()
  T('D6 Choisir « deux » ouvre ce bar', await attendre(async () => (await nomBar()).includes(nomC2), 25000), await nomBar())
  await attendre(async () => /Synchronisé/.test(await pastille()), 20000)
  await ouvrirCompte()
  const bt = p.getByTestId('bloc-bars')
  T('D7 C est dans deux bars : « Changer de bar » les liste et marque celui qui est ouvert, sans le mot « Mes bars »', (await bt.count()) === 1 && /Changer de bar/.test(await bt.innerText()) && !/Mes bars/.test(await txt()) && /ouvert ici/.test(await bt.innerText()) && (await bt.getByRole('button', { name: new RegExp(nomC2) }).isDisabled()), (await bt.count() ? await bt.innerText() : 'pas de bloc').replace(/\n+/g, ' | '))
  T('D7b C a son bar ET est invité ailleurs : la liste les montre, mais rien pour en créer un autre (un compte = un bar)', (await p.locator('#compte-nouveau').count()) === 0 && !/Créer ce bar|Ajouter un autre bar/.test(await bt.innerText()))
  await bt.getByRole('button', { name: new RegExp(nomC1) }).click()
  T('D8 On peut passer à l\'autre bar sans se déconnecter', await attendre(async () => (await nomBar()).includes(nomC1), 25000), await nomBar())

  // ---------- L'état coincé d'avant : le bar de A resté ouvert avec la session de quelqu'un d'autre ----------
  const idA = await (async () => { const c = cree(); await c.auth.signInWithPassword({ email: emailA, password: mdp }); return (await c.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id })()
  const coincer = async (email) => {
    await sortir(); await entrer(email)
    await attendre(async () => (await p.getByTestId('landing').count()) === 0 && (await p.getByTestId('ecran-connexion').count()) === 0, 25000)
    await p.waitForTimeout(1500)
    await p.evaluate(([id, nom]) => localStorage.setItem('barpoint-nuage', JSON.stringify({ etablissementId: id, nom })), [idA, nomA])
    await p.reload(); await p.waitForTimeout(2500)
  }
  await coincer(emailB)
  T('D9 Bar de A ouvert avec la session de B (seul bar de B) : il passe tout seul sur son bar', await attendre(async () => (await nomBar()).includes(nomB), 25000), await nomBar())
  T('D9b … sans « Bar inaccessible »', !(await attendre(async () => /inaccessible/i.test(await pastille()), 4000)))
  await coincer(emailC)
  T('D9c Même chose avec le compte C (deux bars) : l\'écran « Quel bar veux-tu ouvrir ? » s\'ouvre tout seul', await attendre(async () => (await p.getByTestId('choix-bar').count()) === 1, 25000))
  await p.getByTestId('choix-bar').getByRole('button', { name: new RegExp(nomC1) }).click()
  T('D9d … un toucher sur son bar et c\'est réparé', await attendre(async () => (await nomBar()).includes(nomC1), 25000), await nomBar())
  T('D10 Aucune erreur JavaScript', erreurs.length === 0, erreurs.join('|'))
  await b.close()
  console.log(`RÉSUMÉ ui-nuage-deuxcomptes : ${res.filter((r) => r.ok).length} conformes / ${res.length}`)
  process.exit(res.every((r) => r.ok) ? 0 : 1)
})().catch((e) => { console.log('ECHEC global', e.message); process.exit(1) })
