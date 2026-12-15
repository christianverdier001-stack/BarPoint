// Compte créé avec un NUMÉRO DE TÉLÉPHONE et un CODE DE CRÉATION du fondateur, CONTRE LE VRAI SUPABASE :
// création (le code est demandé avant d'ouvrir le compte), reconnexion, mot de passe provisoire remis par le fondateur, changement de mot de passe.
// Numéro de test : 0100 + 6 chiffres (impossible pour un vrai abonné), nettoyé par admin_nettoyer_tests. Les codes de test viennent du lanceur.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift()
const suffixe = Date.now().toString(36)
const six = String(Math.floor(Math.random() * 900000) + 100000)
const local = `0100${six}`, complet = `2290100${six}`, pseudo = `${complet}@tel.barpoint.invalid`
const mdp = `Tst-${suffixe}-Zx9`, mdpProvisoire = `Prov-${suffixe}-Qw8`, mdpNouveau = `Neuf-${suffixe}-Kj7`
const nomBar = `Bar tel ${suffixe}`
const emailReel = `test-barpoint-tel-${suffixe}@example.com`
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
  const ouvrirCreation = async (p) => { await p.goto(URL_APP); await p.waitForTimeout(700); await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {}); await p.waitForTimeout(400) }
  const f = cree(); const sf = await f.auth.signInWithPassword({ email: process.env.FOND_EMAIL || 'barpoiint@gmail.com', password: process.env.FOND_MDP })
  if (sf.error) { T('T0 Connexion du fondateur', false, sf.error.message); process.exit(1) }

  // ---------- 1) Un code faux ou déjà pris est refusé AVANT d'ouvrir le compte ----------
  const faux = await nouveau(); const q0 = faux.page
  await ouvrirCreation(q0)
  await q0.getByTestId('moyen-tel').click()
  await q0.locator('#creer-nom-bar').fill(`Bar faux ${suffixe}`); await q0.locator('#compte-prenom').fill('Faux'); await q0.locator('#creer-code').fill('ABCD-EF12-3456'); await q0.locator('#compte-tel').fill(`0100${String((Number(six) + 1) % 1000000).padStart(6, '0')}`); await q0.locator('#compte-mdp').fill(mdp)
  await clic(q0, 'Créer mon bar', { exact: true }); await q0.waitForTimeout(1500)
  const pseudoFaux = `2290100${String((Number(six) + 1) % 1000000).padStart(6, '0')}@tel.barpoint.invalid`
  const essaiFaux = await cree().auth.signInWithPassword({ email: pseudoFaux, password: mdp })
  T('T1 Un faux code est refusé avec un message clair, et AUCUN compte n\'est ouvert', /n’est pas valable/.test(await txt(q0)) && !!essaiFaux.error, essaiFaux.error?.message || 'compte ouvert !')
  await faux.ctx.close()

  // ---------- 2) Création avec un vrai code ----------
  const c1 = codeOuv()
  const P = await nouveau(); const p = P.page; await sansMail(p)
  await ouvrirCreation(p)
  await p.getByTestId('moyen-tel').click()
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#compte-prenom').fill('Awa'); await p.locator('#creer-code').fill(c1.toLowerCase().replace(/(.{4})/g, '$1-')); await p.locator('#compte-tel').fill(local); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p, 'Créer mon bar', { exact: true })])
  await p.waitForTimeout(1500)
  T('T2 Un compte créé avec un numéro et un code de création (écrit en minuscules avec des tirets) ouvre le bar', (await txt(p)).includes(nomBar), (await txt(p)).slice(0, 120).replace(/\n+/g, ' | '))
  const verif = cree(); const s0 = await verif.auth.signInWithPassword({ email: pseudo, password: mdp })
  const barId = (await verif.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id
  T('T3 Côté base, le compte est bien « numéro@tel.barpoint.invalid » avec son bar', !s0.error && !!barId, s0.error?.message || '')
  // ---------- 3b) Un bar neuf a une carte VIDE : le promoteur enregistre lui-même ses produits ----------
  const marque = await verif.from('etablissement').select('carte_vide').eq('id', barId).maybeSingle()
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  const menuTxt = await txt(p)
  await p.getByText('Carte, prix et stocks', { exact: true }).first().click(); await p.waitForTimeout(600)
  T('T3b Le bar neuf est marqué « carte vide » dans la base, le Menu dit 0 produit, et la carte affiche « Ta carte est vide » sans aucune boisson ni plat d\'exemple',
    marque.data?.carte_vide === true && /0 produits sur la carte/.test(menuTxt) && (await p.getByTestId('carte-vide').count()) === 1 && !/Béninoise|Poisson Braisé|Brochettes|Jus d'orange/.test(await txt(p)), `${JSON.stringify(marque.data)} | ${menuTxt.match(/\d+ produits sur la carte/)?.[0]}`)
  await p.getByRole('button', { name: '+ Ajouter un produit' }).click(); await p.waitForTimeout(400)
  await p.locator('#p-nom').fill('Flag test'); await p.locator('#p-prix').fill('700')
  await p.getByRole('button', { name: 'Ajouter à la carte' }).click(); await p.waitForTimeout(2500)
  const opsProd = (await verif.from('operation').select('type, charge').eq('etablissement_id', barId).eq('type', 'PRODUIT_SAUVER')).data || []
  await p.reload(); await p.waitForTimeout(3500)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  T('T3c Le promoteur ajoute son premier produit : il est gardé dans la base et, après rechargement, c\'est le seul sur la carte', opsProd.length === 1 && opsProd[0].charge?.produit?.nom === 'Flag test' && /1 produits? sur la carte/.test(await txt(p)), `${opsProd.length} geste(s) | ${(await txt(p)).match(/\d+ produits? sur la carte/)?.[0]}`)
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Accueil' }).click(); await p.waitForTimeout(400) // on revient à l'accueil : la suite repart du Menu comme avant
  const liste = await f.rpc('admin_codes_ouverture')
  const ligne = (liste.data || []).find((x) => x.code === c1)
  T('T4 Le code est noté « bar créé », avec le nom du bar et le compte qui l\'a pris', ligne?.etat === 'bar_cree' && ligne.bar === nomBar && ligne.utilise_par === pseudo, JSON.stringify(ligne || {}))

  // ---------- 3) Un code ne sert qu'une fois ----------
  const R = await nouveau(); const r0 = R.page
  await ouvrirCreation(r0)
  const num2 = `0100${String((Number(six) + 2) % 1000000).padStart(6, '0')}`
  await r0.getByTestId('moyen-tel').click()
  await r0.locator('#creer-nom-bar').fill(`Bar bis ${suffixe}`); await r0.locator('#compte-prenom').fill('Bis'); await r0.locator('#creer-code').fill(c1); await r0.locator('#compte-tel').fill(num2); await r0.locator('#compte-mdp').fill(mdp)
  await clic(r0, 'Créer mon bar', { exact: true }); await r0.waitForTimeout(1500)
  T('T5 Un code déjà utilisé est refusé (un code, une personne) sans ouvrir de compte', /n’est pas valable/.test(await txt(r0)) && !!(await cree().auth.signInWithPassword({ email: `229${num2}@tel.barpoint.invalid`, password: mdp })).error)
  await R.ctx.close()
  // un compte ouvert sans code (par l'API directement) ne peut pas créer de bar
  const sansCode = cree(); const emailSans = `test-barpoint-sans-code-${suffixe}@gmail.com`
  const su = await sansCode.auth.signUp({ email: emailSans, password: mdp })
  const refus = su.data?.session ? await sansCode.rpc('creer_etablissement', { p_nom: 'Bar pirate', p_type: '' }) : { error: { message: 'pas de session' } }
  T('T6 Un compte ouvert sans code ne peut pas créer de bar, même en appelant la base directement', /code_requis/.test(refus.error?.message || ''), refus.error?.message || 'bar créé !')
  const faux2 = await sansCode.rpc('utiliser_code_ouverture', { p_code: 'ABCDEF123456' }); const dejaPris = await sansCode.rpc('utiliser_code_ouverture', { p_code: c1 })
  T('T7 Un code inventé ou déjà pris est refusé par la base', /code_inconnu/.test(faux2.error?.message || '') && /code_utilise/.test(dejaPris.error?.message || ''), `${faux2.error?.message} / ${dejaPris.error?.message}`)

  // ---------- 4) Paramètres : plus d'e-mail, le conseil et le changement de mot de passe ----------
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300); await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(500)
  const t5 = await txt(p)
  T('T8 Paramètres d\'un compte par numéro montre la carte « Ajoute une adresse e-mail » (avec l\'avertissement) et « Changer mon mot de passe » avec le conseil WhatsApp', (await p.getByTestId('ajout-email').count()) === 1 && /récupérer|personne ne pourra/.test(await p.getByTestId('ajout-email').innerText()) && (await p.getByRole('button', { name: 'Changer mon mot de passe' }).count()) === 1 && /Si tu le perds, écris-nous sur WhatsApp/.test(t5))
  await p.getByText('Compte et synchronisation', { exact: true }).first().click(); await p.waitForTimeout(600)
  const t6 = await txt(p)
  T('T9 L\'écran Compte affiche le numéro lisible, pas le pseudo-e-mail', /\+229 01 00/.test(t6) && !/tel\.barpoint\.invalid/.test(t6), t6.slice(0, 200).replace(/\n+/g, ' | '))

  // ---------- 5) Mot de passe perdu : le fondateur remet un mot de passe provisoire ----------
  const court = await f.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: 'abc' })
  T('T10 Un mot de passe trop court est refusé', /mot_de_passe_invalide/.test(court.error?.message || ''), court.error?.message || '')
  const rem = await f.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: mdpProvisoire })
  const ancien = await cree().auth.signInWithPassword({ email: pseudo, password: mdp }); const prov = await cree().auth.signInWithPassword({ email: pseudo, password: mdpProvisoire })
  T('T11 Le fondateur remet un mot de passe provisoire : l\'ancien ne marche plus, le provisoire marche', !rem.error && !!ancien.error && !prov.error, rem.error?.message || '')
  const j = await f.rpc('admin_journal', { p_limite: 20 })
  T('T12 Le journal garde « mot_de_passe » sans le mot de passe', (j.data || []).some((l) => l.action === 'mot_de_passe') && !JSON.stringify(j.data || []).includes(mdpProvisoire))
  const refusMdp = await verif.rpc('admin_remettre_mot_de_passe', { p_bar: barId, p_mdp: 'Pirate-123456' })
  T('T13 Un promoteur ordinaire ne peut pas remettre un mot de passe', !!refusMdp.error)

  // ---------- 6) Reconnexion par numéro sur un autre téléphone ----------
  const Q = await nouveau(); const q = Q.page; await sansMail(q)
  await ouvrirConnexion(q)
  await q.getByTestId('moyen-tel').click(); await q.locator('#compte-tel').fill(local.replace(/(\d{2})(?=\d)/g, '$1 ').trim()); await q.locator('#compte-mdp').fill('mauvais-mdp-1')
  await clic(q, 'Continuer'); await q.waitForTimeout(1500)
  T('T14 Un mauvais mot de passe dit « Numéro ou mot de passe incorrect »', /Numéro ou mot de passe incorrect/.test(await txt(q)), (await txt(q)).slice(-150).replace(/\n+/g, ' | '))
  await q.getByRole('button', { name: /Mot de passe oublié/ }).click(); await q.waitForTimeout(300)
  T('T15 « Mot de passe oublié » propose d\'écrire au fondateur sur WhatsApp', (await q.getByRole('link', { name: /WhatsApp/ }).count()) === 1)
  await q.locator('#compte-mdp').fill(mdpProvisoire)
  await clic(q, 'Continuer'); await q.waitForTimeout(2500)
  T('T16 Avec le mot de passe provisoire, le numéro (écrit avec des espaces) ouvre le bar', (await txt(q)).includes(nomBar), (await txt(q)).slice(0, 100).replace(/\n+/g, ' | '))

  // ---------- 7) Il change son mot de passe depuis Paramètres ----------
  await q.getByRole('button', { name: 'Menu', exact: true }).click(); await q.waitForTimeout(300); await q.getByText('Paramètres', { exact: true }).first().click(); await q.waitForTimeout(500)
  await clic(q, 'Changer mon mot de passe'); await q.locator('#nouveau-mdp-param').fill(mdpNouveau); await q.getByTestId('changer-mdp').getByRole('button', { name: 'Enregistrer' }).click(); await q.waitForTimeout(2000)
  const fin = await cree().auth.signInWithPassword({ email: pseudo, password: mdpNouveau }); const vieux = await cree().auth.signInWithPassword({ email: pseudo, password: mdpProvisoire })
  T('T17 Le mot de passe est changé (le nouveau marche, le provisoire non)', !fin.error && !!vieux.error, `${fin.error?.message || 'nouveau ok'} / ${vieux.error?.message || 'provisoire accepté'}`)

  // ---------- 8) Ajout d'une adresse e-mail à ce compte par numéro (les envois de code sont interceptés) ----------
  const mdpActuel = mdpNouveau // (la page q est déjà sur Paramètres)
  await q.locator('#ajout-email-1').fill(emailReel); await q.locator('#ajout-email-2').fill(emailReel.replace('tel-', 'tex-'))
  await clic(q, 'Ajouter mon adresse e-mail'); await q.waitForTimeout(800)
  T('T19 Deux adresses différentes sont refusées', /pas la même|ne sont pas|identiques/i.test(await txt(q)) && (await verif.rpc('telephone_a_email', { p_telephone: complet })).data === false, (await txt(q)).slice(-200).replace(/\n+/g, ' | '))
  await q.locator('#ajout-email-2').fill(emailReel)
  await clic(q, 'Ajouter mon adresse e-mail'); await q.waitForTimeout(2500)
  T('T20 L\'adresse est ajoutée : un code est demandé, la carte « Vérifie ton adresse e-mail » apparaît et la carte d\'ajout disparaît', !!(await attendre(async () => (await q.getByTestId('verif-email').count()) === 1, 8000)) && (await q.getByTestId('ajout-email').count()) === 0 && q.mails === 1, `mails=${q.mails}`)
  await q.locator('#verif-code').fill('123456'); await clic(q, 'Vérifier mon adresse'); await q.waitForTimeout(1500)
  T('T21 Un faux code est refusé avec un message clair, et la carte reste', /pas bon, ou il n’est plus valable/.test(await txt(q)) && (await q.getByTestId('verif-email').count()) === 1, (await txt(q)).slice(-200).replace(/\n+/g, ' | '))
  await clic(q, 'Renvoyer le code'); await q.waitForTimeout(600)
  T('T22 « Renvoyer le code » redemande un code', q.mails === 2)
  await clic(q, 'Je me suis trompé d’adresse'); await q.waitForTimeout(2500)
  const retour = await cree().auth.signInWithPassword({ email: pseudo, password: mdpActuel })
  T('T23 « Je me suis trompé d\'adresse » : le compte s\'ouvre de nouveau avec le numéro, la carte d\'ajout revient', !retour.error && !!(await attendre(async () => (await q.getByTestId('ajout-email').count()) === 1, 8000)) && (await q.getByTestId('verif-email').count()) === 0, retour.error?.message || '')
  await q.locator('#ajout-email-1').fill(emailReel); await q.locator('#ajout-email-2').fill(emailReel)
  await clic(q, 'Ajouter mon adresse e-mail'); await q.waitForTimeout(2500)
  const anon = cree()
  T('T24 On peut ajouter la bonne adresse, et le serveur répond « oui » (jamais l\'adresse) quand on demande si ce numéro est lié', !!(await attendre(async () => (await q.getByTestId('verif-email').count()) === 1, 8000)) && (await anon.rpc('telephone_a_email', { p_telephone: complet })).data === true)
  const parMail = await cree().auth.signInWithPassword({ email: emailReel, password: mdpActuel })
  const parNum = await cree().auth.signInWithPassword({ email: pseudo, password: mdpActuel })
  T('T25 On se connecte désormais avec l\'adresse e-mail (même mot de passe), plus avec le numéro', !parMail.error && !!parNum.error, `${parMail.error?.message || 'mail ok'} / ${parNum.error?.message || 'numéro accepté'}`)
  const bar2 = (await (async () => { const c = cree(); await c.auth.signInWithPassword({ email: emailReel, password: mdpActuel }); return (await c.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id })())
  T('T26 C\'est bien le même compte et le même bar', bar2 === barId)

  // un numéro déjà lié ne peut pas ouvrir un second compte, et la connexion par numéro renvoie vers l'onglet E-mail
  const S = await nouveau(); const s = S.page; await sansMail(s)
  await ouvrirCreation(s)
  await s.getByTestId('moyen-tel').click(); await s.locator('#creer-nom-bar').fill(`Bar bis ${suffixe}`); await s.locator('#compte-prenom').fill('Bis'); await s.locator('#creer-code').fill('ABCD-EF12-3456'); await s.locator('#compte-tel').fill(local); await s.locator('#compte-mdp').fill('Autre-12345')
  await clic(s, 'Créer mon bar', { exact: true }); await s.waitForTimeout(2000)
  const essai = await cree().auth.signInWithPassword({ email: pseudo, password: 'Autre-12345' })
  T('T27 Un numéro déjà lié à une adresse e-mail ne peut pas servir à ouvrir un second compte', /lié à une adresse e-mail/.test(await txt(s)) && !!essai.error, (await txt(s)).slice(-160).replace(/\n+/g, ' | '))
  await S.ctx.close()
  const R2 = await nouveau(); const r = R2.page; await sansMail(r)
  await ouvrirConnexion(r)
  await r.getByTestId('moyen-tel').click(); await r.locator('#compte-tel').fill(local); await r.locator('#compte-mdp').fill(mdpActuel)
  await clic(r, 'Continuer'); await r.waitForTimeout(2000)
  T('T28 Le numéro lié dit d\'utiliser l\'onglet E-mail', /lié à une adresse e-mail/.test(await txt(r)), (await txt(r)).slice(-200).replace(/\n+/g, ' | '))
  await r.getByTestId('moyen-email').click(); await r.locator('#compte-email').fill(emailReel); await r.locator('#compte-mdp').fill(mdpActuel)
  await clic(r, 'Continuer'); await r.waitForTimeout(2500)
  T('T29 L\'onglet E-mail ouvre le même bar', (await txt(r)).includes(nomBar))
  // « Mot de passe oublié » avec l'adresse : un code est demandé (interceptée), l'écran du code s'ouvre
  const Z = await nouveau(); const z = Z.page; await sansMail(z)
  await ouvrirConnexion(z)
  await z.locator('#compte-email').fill(emailReel)
  await z.getByRole('button', { name: /Mot de passe oublié/ }).click(); await z.waitForTimeout(1200)
  await z.locator('#code-recup').fill('123456'); await clic(z, 'Valider le code'); await z.waitForTimeout(1500)
  T('T30 « Mot de passe oublié » avec l\'adresse : un code est demandé, et un faux code est refusé avec un message clair (vérifié par Supabase)', z.mails === 1 && /pas bon, ou il n’est plus valable/.test(await txt(z)), `mails=${z.mails} | ${(await txt(z)).slice(-160).replace(/\n+/g, ' | ')}`)
  await Z.ctx.close()

  const erreurs = [...P.page.erreurs, ...Q.page.erreurs, ...R2.page.erreurs]
  T('T31 Aucune erreur de script', erreurs.length === 0, erreurs.slice(0, 3).join(' | '))
  const ok = res.filter((x) => x.ok).length
  console.log(`RÉSUMÉ TÉLÉPHONE RÉEL ${ok} / ${res.length}`)
  await b.close()
  process.exit(ok === res.length ? 0 : 1)
})()
