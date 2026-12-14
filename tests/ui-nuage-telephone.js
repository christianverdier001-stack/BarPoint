// Compte créé avec un NUMÉRO DE TÉLÉPHONE, CONTRE LE VRAI SUPABASE : création, reconnexion, avertissement dans Paramètres,
// mot de passe provisoire remis par le fondateur (si FOND_MDP est défini), ajout d'une adresse e-mail, changement de mot de passe.
// Numéro de test : 0100 + 6 chiffres (impossible pour un vrai abonné), nettoyé par admin_nettoyer_tests.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const suffixe = Date.now().toString(36)
const six = String(Math.floor(Math.random() * 900000) + 100000)
const local = `0100${six}`, complet = `2290100${six}`, pseudo = `${complet}@tel.barpoint.invalid`
const emailReel = `test-barpoint-tel-${suffixe}@example.com`
const mdp = `Tst-${suffixe}-Zx9`, mdpProvisoire = `Prov-${suffixe}-Qw8`, mdpNouveau = `Neuf-${suffixe}-Kj7`
const nomBar = `Bar tel ${suffixe}`
const attendre = async (f, ms = 20000, pas = 250) => { const t0 = Date.now(); for (;;) { try { const v = await f(); if (v) return v } catch { /* on réessaie */ } if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, pas)) } }

;(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } })
  const nouveau = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
    const page = await ctx.newPage(); page.erreurs = []
    page.on('pageerror', (e) => page.erreurs.push('pageerror: ' + e.message))
    return { ctx, page }
  }
  const txt = (p) => p.locator('body').innerText()
  const clic = async (p, nom, opts = {}) => { await p.getByRole('button', { name: nom, ...opts }).first().click(); await p.waitForTimeout(250) }
  const cree = () => createClient(`https://${HOTE}`, process.env.SUPABASE_KEY, { auth: { persistSession: false } })
  // aucun vrai e-mail n'est envoyé pendant les tests : la demande de code est interceptée (le code lui-même est vérifié pour de vrai par Supabase)
  const sansMail = async (pg) => { await pg.route(/\/auth\/v1\/(otp|recover)/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })); pg.mails = 0; pg.on('request', (q) => { if (/\/auth\/v1\/(otp|recover)/.test(q.url())) pg.mails++ }) }
  const ouvrirConnexion = async (p) => { await p.goto(URL_APP); await p.waitForTimeout(700); await p.getByRole('button', { name: 'Se connecter', exact: true }).first().click(); await p.waitForTimeout(400) }

  // ---------- 1) Création du bar avec un numéro ----------
  const P = await nouveau(); const p = P.page; await sansMail(p)
  await p.goto(URL_APP); await p.waitForTimeout(700)
  await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {})
  await p.waitForTimeout(400)
  await p.getByTestId('moyen-tel').click()
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#compte-prenom').fill('Awa'); await p.locator('#compte-tel').fill(local); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p, 'Créer mon bar', { exact: true })])
  await p.waitForTimeout(1500)
  T('T1 Un compte créé avec un numéro ouvre le bar', (await txt(p)).includes(nomBar), (await txt(p)).slice(0, 120).replace(/\n+/g, ' | '))
  const verif = cree(); const s0 = await verif.auth.signInWithPassword({ email: pseudo, password: mdp })
  const barId = (await verif.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id
  T('T2 Côté base, le compte est bien « numéro@tel.barpoint.invalid » avec son bar', !s0.error && !!barId, s0.error?.message || '')

  // ---------- 2) Paramètres : l'avertissement et l'ajout d'une adresse e-mail ----------
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300); await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(500)
  const carte = p.getByTestId('ajout-email')
  T('T3 Paramètres montre la carte « Ajoute une adresse e-mail » avec l\'avertissement', (await carte.count()) === 1 && /Ajoute une adresse e-mail/.test(await carte.innerText()) && /récupérer ton compte/.test(await carte.innerText()), (await carte.innerText().catch(() => '')).slice(0, 200))
  T('T4 « Connecté : » affiche le numéro lisible, pas le pseudo-e-mail', /\+229 01 00/.test(await txt(p)) && !/tel\.barpoint\.invalid/.test(await txt(p)))

  // ---------- 3) Mot de passe provisoire par le fondateur (si on a son mot de passe) ----------
  let mdpActuel = mdp
  if (process.env.FOND_MDP) {
    const f = cree(); const sf = await f.auth.signInWithPassword({ email: process.env.FOND_EMAIL || 'barpoiint@gmail.com', password: process.env.FOND_MDP })
    if (sf.error) T('T5 Connexion fondateur', false, sf.error.message)
    else {
      const court = await f.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: 'abc' })
      T('T5 Un mot de passe trop court est refusé', /mot_de_passe_invalide/.test(court.error?.message || ''), court.error?.message || '')
      const r = await f.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: mdpProvisoire })
      T('T6 Le fondateur remet un mot de passe provisoire', !r.error, r.error?.message || '')
      const ancien = await cree().auth.signInWithPassword({ email: pseudo, password: mdp })
      const nouveauMdp = await cree().auth.signInWithPassword({ email: pseudo, password: mdpProvisoire })
      T('T7 L\'ancien mot de passe ne marche plus, le provisoire marche', !!ancien.error && !nouveauMdp.error, `${ancien.error?.message || 'ancien accepté'} / ${nouveauMdp.error?.message || 'ok'}`)
      const j = await f.rpc('admin_journal', { p_limite: 20 })
      T('T8 Le journal garde « mot_de_passe » sans le mot de passe', (j.data || []).some((l) => l.action === 'mot_de_passe') && !JSON.stringify(j.data || []).includes(mdpProvisoire))
      const refus = await verif.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: 'Pirate-123456' })
      T('T9 Un promoteur ordinaire ne peut pas remettre un mot de passe', !!refus.error)
      mdpActuel = mdpProvisoire
    }
  } else console.log('INFO  T5 à T9 sautés : FOND_MDP absent')

  // ---------- 4) Reconnexion par numéro sur un autre téléphone ----------
  const Q = await nouveau(); const q = Q.page
  await ouvrirConnexion(q)
  await q.getByTestId('moyen-tel').click(); await q.locator('#compte-tel').fill(local.replace(/(\d{2})(?=\d)/g, '$1 ').trim()); await q.locator('#compte-mdp').fill('mauvais-mdp-1')
  await clic(q, 'Continuer'); await q.waitForTimeout(1500)
  T('T10 Un mauvais mot de passe dit « Numéro ou mot de passe incorrect »', /Numéro ou mot de passe incorrect/.test(await txt(q)), (await txt(q)).slice(-150).replace(/\n+/g, ' | '))
  await q.locator('#compte-mdp').fill(mdpActuel)
  await clic(q, 'Continuer'); await q.waitForTimeout(2500)
  T('T11 Avec le bon mot de passe, le numéro (écrit avec des espaces) ouvre le bar', (await txt(q)).includes(nomBar), (await txt(q)).slice(0, 100).replace(/\n+/g, ' | '))
  await Q.ctx.close()

  // ---------- 5) Ajout d'une adresse e-mail ----------
  await p.locator('#ajout-email-1').fill(emailReel); await p.locator('#ajout-email-2').fill(emailReel.replace('tel-', 'tex-'))
  await clic(p, 'Ajouter mon adresse e-mail'); await p.waitForTimeout(800)
  T('T12 Deux adresses différentes sont refusées', /pas la même|ne sont pas|identiques/i.test(await txt(p)) && (await verif.rpc('telephone_a_email', { p_telephone: complet })).data === false, (await txt(p)).slice(-200).replace(/\n+/g, ' | '))
  await p.locator('#ajout-email-2').fill(emailReel)
  await clic(p, 'Ajouter mon adresse e-mail'); await p.waitForTimeout(2500)
  T('T13 L\'adresse est ajoutée (message de réussite, la carte disparaît)', !!(await attendre(async () => (await p.getByTestId('securite-ok').count()) > 0, 8000)) && (await p.getByTestId('ajout-email').count()) === 0, (await txt(p)).slice(0, 200).replace(/\n+/g, ' | '))
  T('T13b Un code est demandé pour l\'adresse ajoutée, et la carte « Vérifie ton adresse e-mail » apparaît', p.mails === 1 && (await p.getByTestId('verif-email').count()) === 1 && /Un code de 6 chiffres est envoyé à/.test(await p.getByTestId('verif-email').innerText()), `mails=${p.mails}`)
  await p.locator('#verif-code').fill('123456'); await clic(p, 'Vérifier mon adresse'); await p.waitForTimeout(1500)
  T('T13c Un faux code est refusé avec un message clair, et la carte reste', /pas bon, ou il n’est plus valable/.test(await txt(p)) && (await p.getByTestId('verif-email').count()) === 1, (await txt(p)).slice(-200).replace(/\n+/g, ' | '))
  await clic(p, 'Renvoyer le code'); await p.waitForTimeout(600)
  T('T13d « Renvoyer le code » redemande un code', p.mails === 2)
  await clic(p, 'Je me suis trompé d’adresse'); await p.waitForTimeout(2500)
  const retour = await cree().auth.signInWithPassword({ email: pseudo, password: mdpActuel })
  T('T13e « Je me suis trompé d\'adresse » : le compte s\'ouvre de nouveau avec le numéro, la carte d\'ajout revient', !retour.error && !!(await attendre(async () => (await p.getByTestId('ajout-email').count()) === 1, 8000)) && (await p.getByTestId('verif-email').count()) === 0, retour.error?.message || '')
  await p.locator('#ajout-email-1').fill(emailReel); await p.locator('#ajout-email-2').fill(emailReel)
  await clic(p, 'Ajouter mon adresse e-mail'); await p.waitForTimeout(2500)
  T('T13f On peut alors ajouter la bonne adresse', !!(await attendre(async () => (await p.getByTestId('verif-email').count()) === 1, 8000)))
  const anon = cree()
  T('T14 Le serveur répond « oui » (jamais l\'adresse) quand on demande si ce numéro est lié', (await anon.rpc('telephone_a_email', { p_telephone: complet })).data === true)
  const parMail = await cree().auth.signInWithPassword({ email: emailReel, password: mdpActuel })
  const parNum = await cree().auth.signInWithPassword({ email: pseudo, password: mdpActuel })
  T('T15 On se connecte désormais avec l\'adresse e-mail (même mot de passe), plus avec le numéro', !parMail.error && !!parNum.error, `${parMail.error?.message || 'mail ok'} / ${parNum.error?.message || 'numéro accepté'}`)
  const bar2 = (await (async () => { const c = cree(); await c.auth.signInWithPassword({ email: emailReel, password: mdpActuel }); return (await c.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id })())
  T('T16 C\'est bien le même compte et le même bar', bar2 === barId)
  const S = await nouveau(); const s = S.page
  await s.goto(URL_APP); await s.waitForTimeout(700)
  await s.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {}); await s.waitForTimeout(400)
  await s.getByTestId('moyen-tel').click(); await s.locator('#creer-nom-bar').fill(`Bar bis ${suffixe}`); await s.locator('#compte-prenom').fill('Bis'); await s.locator('#compte-tel').fill(local); await s.locator('#compte-mdp').fill('Autre-12345')
  await clic(s, 'Créer mon bar', { exact: true }); await s.waitForTimeout(2000)
  const essai = await cree().auth.signInWithPassword({ email: pseudo, password: 'Autre-12345' })
  T('T17 Un numéro déjà lié à une adresse e-mail ne peut pas servir à ouvrir un second compte', /lié à une adresse e-mail/.test(await txt(s)) && !!essai.error, (await txt(s)).slice(-160).replace(/\n+/g, ' | '))
  await S.ctx.close()

  // ---------- 6) Écran de connexion : numéro lié ----------
  const R = await nouveau(); const r = R.page; await sansMail(r)
  await ouvrirConnexion(r)
  await r.getByTestId('moyen-tel').click(); await r.locator('#compte-tel').fill(local); await r.locator('#compte-mdp').fill(mdpActuel)
  await clic(r, 'Continuer'); await r.waitForTimeout(2000)
  T('T18 Le numéro lié dit d\'utiliser l\'onglet E-mail', /lié à une adresse e-mail/.test(await txt(r)), (await txt(r)).slice(-200).replace(/\n+/g, ' | '))
  await r.getByTestId('moyen-email').click(); await r.locator('#compte-email').fill(emailReel); await r.locator('#compte-mdp').fill(mdpActuel)
  await clic(r, 'Continuer'); await r.waitForTimeout(2500)
  T('T19 L\'onglet E-mail ouvre le même bar', (await txt(r)).includes(nomBar))

  // ---------- 7) Changer son mot de passe depuis Paramètres ----------
  await r.getByRole('button', { name: 'Menu', exact: true }).click(); await r.waitForTimeout(300); await r.getByText('Paramètres', { exact: true }).first().click(); await r.waitForTimeout(500)
  T('T20 Une fois l\'e-mail ajouté, plus d\'avertissement, mais « Changer mon mot de passe » reste', (await r.getByTestId('ajout-email').count()) === 0 && (await r.getByRole('button', { name: 'Changer mon mot de passe' }).count()) === 1)
  await clic(r, 'Changer mon mot de passe'); await r.locator('#nouveau-mdp-param').fill(mdpNouveau); await r.getByTestId('changer-mdp').getByRole('button', { name: 'Enregistrer' }).click(); await r.waitForTimeout(2000)
  const fin = await cree().auth.signInWithPassword({ email: emailReel, password: mdpNouveau })
  const vieux = await cree().auth.signInWithPassword({ email: emailReel, password: mdpActuel })
  T('T21 Le mot de passe est changé (le nouveau marche, l\'ancien non)', !fin.error && !!vieux.error, `${fin.error?.message || 'nouveau ok'} / ${vieux.error?.message || 'ancien accepté'}`)

  const erreurs = [...P.page.erreurs, ...R.page.erreurs]
  T('T22 Aucune erreur de script', erreurs.length === 0, erreurs.slice(0, 3).join(' | '))
  const ok = res.filter((x) => x.ok).length
  console.log(`RÉSUMÉ TÉLÉPHONE RÉEL ${ok} / ${res.length}`)
  await b.close()
  process.exit(ok === res.length ? 0 : 1)
})()
