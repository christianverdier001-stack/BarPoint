// Comptes utilisateurs CONTRE LE VRAI SUPABASE : le promoteur invite, la personne invitée rejoint avec le code,
// ne voit pas ce qui est sensible, ne peut pas écrire ce qui lui est interdit, puis le promoteur suspend l'accès.
// Chaque lancement crée 2 comptes et 1 bar de test (à nettoyer ensuite : select public.nettoyer_donnees_de_test();).
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8766/index.html'
const HOTE = 'pjugenjfdrsdnwdflcch.supabase.co'
const { createClient } = require(process.env.SUPABASE_JS || './node_modules/@supabase/supabase-js')
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const codesOuv = (process.env.CODES_OUVERTURE || '').split(',').filter(Boolean); const codeOuv = () => codesOuv.shift() // codes de création de test donnés par le lanceur (lancer-ui-nuage.sh)
const suffixe = Date.now().toString(36)
const emailP = `test-barpoint-promo-${suffixe}@gmail.com`, emailC = `test-barpoint-caisse-${suffixe}@gmail.com`, mdp = `Tst-${suffixe}-Zx9`
const nomBar = `Bar comptes ${suffixe}`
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

  // ---------- Le promoteur crée son bar par l'écran de connexion ----------
  const P = await nouveau(); const p = P.page
  await p.goto(URL_APP); await p.waitForTimeout(600)
  await p.getByTestId('landing').getByRole('button', { name: 'Créer mon bar' }).first().click().catch(() => {})
  await p.waitForTimeout(400)
  if (!(await p.getByTestId('ecran-connexion').count())) { await p.getByRole('button', { name: /^Se connecter$/ }).first().click(); await p.waitForTimeout(300); await clic(p, 'Créer un bar') }
  await p.locator('#creer-nom-bar').fill(nomBar); await p.locator('#creer-code').fill(codeOuv()); await p.locator('#compte-prenom').fill('Promo'); await p.locator('#compte-email').fill(emailP); await p.locator('#compte-mdp').fill(mdp)
  await Promise.all([p.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(p, 'Créer mon bar')])
  await p.waitForTimeout(1000)
  T('K1 Le promoteur a son bar ouvert', (await txt(p)).includes(nomBar))
  T('K1d Un identifiant d’appareil est gardé dans le navigateur (un seul mois gratuit par personne) et il n’a pas gêné la création du bar', /^app-[A-Za-z0-9-]{16,60}$/.test(await p.evaluate(() => localStorage.getItem('barpoint-appareil') || '')))

  T('K1a Le badge de l\'accueil dit « Promoteur »', await attendre(async () => /^Promoteur$/.test((await p.getByTestId('titre-connecte').innerText().catch(() => '')).trim()), 10000))

  // un geste normal (équipe) et un geste sensible (dépense) côté promoteur
  await p.getByRole('navigation', { name: 'Menu principal' }).getByRole('button', { name: 'Équipe' }).click(); await p.waitForTimeout(300)
  await clic(p, '+ Ajouter un serveur'); await p.locator('#nom-serveur').fill('Fatou'); await clic(p, 'Ajouter', { exact: true })
  const verifP = cree(); const sp = await verifP.auth.signInWithPassword({ email: emailP, password: mdp })
  const barId = (await verifP.from('adhesion').select('etablissement_id')).data?.[0]?.etablissement_id
  T('K1b Le compte promoteur voit son bar côté base', !!barId && !sp.error)
  T('K1c Le serveur ajouté est dans la base', await attendre(async () => ((await verifP.from('operation').select('type').eq('etablissement_id', barId)).data || []).some((x) => x.type === 'AJOUTER_SERVEUR')))
  const dep = await verifP.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type: 'AJOUTER_DEPENSE', charge: { type: 'AJOUTER_DEPENSE', label: 'Glace', montant: 2000, heure: '21:00', le: Date.now(), caisse: true }, saisi_le: new Date().toISOString() })
  T('K1d Le promoteur peut écrire une dépense (droit complet)', !dep.error, dep.error?.message || '')

  // ---------- Paramètres > Comptes utilisateurs > Nouveau compte ----------
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  T('K2a Paramètres propose « Comptes utilisateurs » au promoteur', /Comptes utilisateurs/.test(await txt(p)))
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(600)
  await clic(p, '+ Nouveau compte')
  await p.locator('#cu-nom').fill('Awa Caissière'); await p.locator('#cu-tel').fill('01 97 20 19 09')
  T('K2b0 Le formulaire demande le prénom, pas le nom complet', /Prénom/i.test(await p.locator('label[for="cu-nom"]').innerText()) && !/Nom complet/i.test(await txt(p)))
  T('K2b Le rôle par défaut est Caissier, sans accès au bénéfice', (await p.locator('#cu-role').inputValue()) === 'Caissier')
  T('K2b2 Le poste est proposé avec un numéro : « Caissier 1 »', (await p.locator('#cu-intitule').inputValue()) === 'Caissier 1')
  await clic(p, "Créer l'invitation"); await p.waitForTimeout(1200)
  const code = (await p.getByTestId('code-invitation').innerText().catch(() => '')).replace(/[^A-Za-z0-9]/g, '')
  T('K2c Un code d\'invitation est donné', code.length === 12, code)
  T('K2d Le lien WhatsApp est prêt', (await p.locator('a[href^="https://wa.me/229"]').count()) >= 1 || /WhatsApp/i.test(await txt(p)))
  await clic(p, 'Terminé'); await p.waitForTimeout(500)
  T('K2e L\'invitation apparaît dans la liste en attente', /Awa Caissière/.test(await p.getByTestId('invitations-liste').innerText().catch(() => '')))
  // un deuxième caissier : le numéro suivant est proposé
  await clic(p, '+ Nouveau compte')
  T('K2f Le deuxième caissier se voit proposer « Caissier 2 »', (await p.locator('#cu-intitule').inputValue()) === 'Caissier 2', await p.locator('#cu-intitule').inputValue())
  if (process.env.CAPTURE_CAISSIER) await p.screenshot({ path: process.env.CAPTURE_CAISSIER })
  // « Tout sélectionner » dans les droits personnalisés (et le rôle Gérant ne reçoit pas le droit qui restreint)
  await p.locator('#cu-role').selectOption('Gérant')
  await p.getByRole('switch', { name: "Personnaliser les droits d'accès" }).check(); await p.waitForTimeout(300)
  const droitsL = p.getByTestId('liste-droits'), cochees = () => droitsL.locator('input[type=checkbox]:checked').count()
  const saCaisse = () => droitsL.getByRole('checkbox', { name: /Ne voit que ses propres prises/ }).isChecked()
  T('K2g Rôle Gérant : 10 droits d’accès, et PAS « Ne voit que ses propres prises » (un gérant voit tout le bar)', (await cochees()) === 10 && !(await saCaisse()), String(await cochees()))
  await p.getByTestId('droits-tout').click(); await p.waitForTimeout(200)
  T('K2h « Tout sélectionner » coche les 13 droits d’accès, jamais « Ne voit que ses propres prises » ; le bouton devient « Tout désélectionner »', (await cochees()) === 13 && !(await saCaisse()) && /Tout désélectionner/.test(await p.getByTestId('droits-tout').innerText()), String(await cochees()))
  if (process.env.CAPTURE_DROITS) await p.screenshot({ path: process.env.CAPTURE_DROITS })
  await p.getByTestId('droits-tout').click(); await p.waitForTimeout(200)
  T('K2i « Tout désélectionner » vide la liste, et « Créer l’invitation » est alors grisé', (await cochees()) === 0 && /Tout sélectionner/.test(await p.getByTestId('droits-tout').innerText()) && await p.getByRole('button', { name: "Créer l'invitation" }).isDisabled())
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)

  // ---------- La personne invitée rejoint avec le code ----------
  const C = await nouveau(); const c = C.page
  await c.goto(URL_APP); await c.waitForTimeout(600)
  await c.getByTestId('landing').getByRole('button', { name: /^Se connecter$/ }).first().click(); await c.waitForTimeout(400)
  await c.getByRole('button', { name: "J'ai un code d'invitation" }).click(); await c.waitForTimeout(300)
  await c.locator('#invitation-code').fill(code); await c.locator('#compte-prenom').fill('Caissier'); await c.locator('#compte-email').fill(emailC); await c.locator('#compte-mdp').fill(mdp)
  await Promise.all([c.waitForNavigation({ timeout: 25000 }).catch(() => null), clic(c, 'Rejoindre le bar')])
  await c.waitForTimeout(1500)
  const tc = await txt(c)
  T('K3a Le compte invité ouvre le bar du promoteur', tc.includes(nomBar), tc.replace(/\n+/g, ' | ').slice(0, 160))
  await attendre(async () => /Caisse/.test(await c.getByRole('navigation', { name: 'Menu principal' }).innerText().catch(() => '')), 15000)
  const nav = (await c.getByRole('navigation', { name: 'Menu principal' }).innerText().catch(() => '')).replace(/\n+/g, ' ')
  T('K3a2 Le badge de l\'accueil dit « Caissier 1 »', await attendre(async () => /^Caissier 1$/.test((await c.getByTestId('titre-connecte').innerText().catch(() => '')).trim()), 10000))
  T('K3b Le caissier n\'a pas l\'onglet Stock', !/Stock/.test(nav), nav)
  T('K3c Il garde la caisse', /Caisse/.test(nav), nav)
  T('K3d L\'accueil n\'affiche ni bénéfice ni dépenses', !/Bénéfice/i.test(tc) && !/Dépenses/.test(tc), tc.replace(/\n+/g, ' | ').slice(0, 200))
  await c.getByRole('button', { name: 'Menu', exact: true }).click(); await c.waitForTimeout(400)
  const menu = await txt(c)
  T('K3e Le menu cache Personnel, Charges, Rapports, Fournisseurs, Caisse du gérant', !/Personnel|Charges du mois|Rapports|Fournisseurs|Caisse du gérant/.test(menu), menu.replace(/\n+/g, ' | ').slice(0, 220))
  T('K3e2 Le menu du caissier n\'a pas « Notifications » (réservées au promoteur)', !/Notifications/.test(menu), menu.replace(/\n+/g, ' | ').slice(0, 220))
  await c.getByText('Paramètres', { exact: true }).first().click().catch(() => {}); await c.waitForTimeout(400)
  const par = await txt(c)
  T('K3f Paramètres ne propose ni Comptes utilisateurs ni Sauvegarde', !/Comptes utilisateurs|Sauvegarde/.test(par), par.replace(/\n+/g, ' | ').slice(0, 200))
  await c.getByText('Compte et synchronisation').first().click().catch(() => {}); await c.waitForTimeout(1500)
  const tcompte = await txt(c)
  T('K3f2 Le caissier ouvre « Compte et synchronisation » : il n\'y a aucun formulaire pour créer un bar', /Compte et synchronisation/.test(tcompte) && (await c.locator('#compte-nouveau').count()) === 0 && !/Créer ce bar|Ajouter un autre bar/.test(tcompte), tcompte.replace(/\n+/g, ' | ').slice(0, 200))
  T('K3g Aucune erreur de script côté invité', c.erreurs.length === 0, c.erreurs.join(' | '))

  // ---------- Contrôle indépendant côté base, avec le compte invité ----------
  const verifC = cree(); const sc = await verifC.auth.signInWithPassword({ email: emailC, password: mdp })
  T('K4a Le compte invité se connecte', !sc.error)
  const vus = (await verifC.from('operation').select('type').eq('etablissement_id', barId)).data || []
  T('K4b Il lit le journal normal (serveur)', vus.some((x) => x.type === 'AJOUTER_SERVEUR'), vus.map((x) => x.type).join(','))
  T('K4c Il ne reçoit PAS la ligne dépense (sensible)', !vus.some((x) => x.type === 'AJOUTER_DEPENSE'))
  const ecr = await verifC.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type: 'SALAIRE', charge: {}, saisi_le: new Date().toISOString() })
  T('K4d Écrire un salaire est refusé côté base (droit_manquant)', ecr.error?.message === 'droit_manquant', ecr.error?.message || 'accepté !')
  const ecr2 = await verifC.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type: 'AJOUTER_DEPENSE', charge: {}, saisi_le: new Date().toISOString() })
  T('K4e Écrire une dépense est refusé côté base', ecr2.error?.message === 'droit_manquant', ecr2.error?.message || 'accepté !')
  const inv2 = await verifC.rpc('inviter', { p_etablissement: barId, p_nom: 'X', p_libelle: 'Autre', p_droits: ['caisse'], p_email: '', p_telephone: '' })
  T('K4f Un compte invité ne peut pas inviter (reserve_au_promoteur)', inv2.error?.message === 'reserve_au_promoteur', inv2.error?.message || 'accepté !')
  const reutil = await cree().rpc('accepter_invitation', { p_code: code })
  T('K4g Le code ne sert qu\'une fois (anonyme refusé)', !!reutil.error)

  // ---------- Le promoteur règle puis suspend ----------
  await p.waitForTimeout(500)
  await p.reload(); await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Menu', exact: true }).click(); await p.waitForTimeout(300)
  await p.getByText('Paramètres', { exact: true }).first().click(); await p.waitForTimeout(300)
  await p.getByText('Comptes utilisateurs').first().click(); await p.waitForTimeout(1200)
  const liste = await p.getByTestId('comptes-liste').innerText().catch(() => '')
  T('K5a La liste montre le compte accepté avec son rôle', /Awa Caissière/.test(liste) && /Caissier/.test(liste), liste.replace(/\n+/g, ' | ').slice(0, 160))
  await p.getByTestId('comptes-liste').getByText('Awa Caissière').first().click(); await p.waitForTimeout(500)
  await clic(p, "Suspendre l'accès"); await p.waitForTimeout(1500)
  const apres = await verifC.from('operation').select('type').eq('etablissement_id', barId)
  T('K5b Après suspension le compte ne lit plus rien', (apres.data || []).length === 0, `${(apres.data || []).length} lignes`)
  const ecr3 = await verifC.from('operation').insert({ id: crypto.randomUUID(), etablissement_id: barId, type: 'ARDOISE_DETTE', charge: {}, saisi_le: new Date().toISOString() })
  T('K5c Après suspension le compte n\'écrit plus rien', !!ecr3.error, ecr3.error?.message || 'accepté !')
  const toujours = (await verifP.from('operation').select('type').eq('etablissement_id', barId)).data || []
  T('K5d Rien n\'a été effacé pour le promoteur', toujours.some((x) => x.type === 'AJOUTER_SERVEUR') && toujours.some((x) => x.type === 'AJOUTER_DEPENSE'))
  await p.getByTestId('comptes-liste').getByText('Awa Caissière').first().click(); await p.waitForTimeout(500)
  await clic(p, "Rétablir l'accès"); await p.waitForTimeout(1500)
  const retour = await verifC.from('operation').select('type').eq('etablissement_id', barId)
  T('K5e Rétabli : le compte relit le journal', (retour.data || []).length > 0)
  T('K5f Aucune erreur de script côté promoteur', p.erreurs.length === 0, p.erreurs.join(' | '))

  // ---------- Le bouton menu ouvre, puis referme ----------
  { const m = p.getByRole('button', { name: 'Menu', exact: true })
    await m.click(); await p.waitForTimeout(300)
    const ouvert = /Tout BarPoint/i.test(await txt(p)) || (await m.getAttribute('aria-expanded')) === 'true'
    await m.click(); await p.waitForTimeout(300)
    T('K7 Le bouton menu ouvre le menu, puis le referme au deuxième toucher (retour accueil)', ouvert && (await m.getAttribute('aria-expanded')) === 'false' && /Bon(jour|soir| après-midi| vendredi| week-end)/.test(await txt(p))) }

  // ---------- Bouton « Se déconnecter » à gauche du bouton menu ----------
  await p.reload(); await p.waitForTimeout(1500)
  const sortie = p.getByRole('button', { name: 'Se déconnecter', exact: true })
  T('K6a Le bouton Se déconnecter est dans l\'en-tête quand on est connecté', (await sortie.count()) === 1)
  { const a = await sortie.boundingBox(), m = await p.getByRole('button', { name: 'Menu', exact: true }).boundingBox(); T('K6b Il est juste à gauche du bouton menu', !!a && !!m && a.x < m.x && Math.abs(a.y - m.y) < 4 && m.x - (a.x + a.width) < 20, JSON.stringify({ a: a?.x, m: m?.x })) }
  if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE, clip: { x: 0, y: 0, width: 390, height: 140 } })
  await sortie.click(); await p.waitForTimeout(400)
  T('K6c Une confirmation s\'ouvre avant de déconnecter', /Tu seras déconnecté/.test(await txt(p)) || /pas encore été envoyée/.test(await txt(p)))
  await clic(p, 'Annuler'); await p.waitForTimeout(300)
  T('K6d Annuler garde la session', (await sortie.count()) === 1)
  await sortie.click(); await p.waitForTimeout(300)
  await p.getByRole('dialog').getByRole('button', { name: 'Me déconnecter' }).click(); await p.waitForTimeout(1500)
  T('K6e Après déconnexion on retrouve la page d\'accueil « Tu es déconnecté »', (await p.getByTestId('landing').count()) === 1 && (await p.getByTestId('mot-deconnecte').count()) === 1, `landing=${await p.getByTestId('landing').count()} ${(await txt(p)).replace(/\n+/g, ' | ').slice(0, 140)}`)

  T('K6f Après déconnexion d\'un bar en ligne, plus de porte « Ouvrir mon bar sans me connecter »', (await p.getByRole('button', { name: 'Ouvrir mon bar sans me connecter' }).count()) === 0)
  await p.getByTestId('landing').getByRole('button', { name: 'Se connecter', exact: true }).first().click(); await p.waitForTimeout(500)
  T('K6g Même sur l\'écran de connexion, aucune porte sans compte', (await p.getByRole('button', { name: 'Ouvrir mon bar sans me connecter' }).count()) === 0 && !/sans compte/i.test(await txt(p)))

  // ---------- Plus de bar sans compte, et plus de démo après ----------
  { const E = await nouveau(); const e = E.page
    await e.goto(URL_APP); await e.waitForTimeout(800)
    await e.getByRole('button', { name: /^Essayer la démo$/ }).last().click(); await e.waitForTimeout(500)
    await e.getByRole('button', { name: 'Menu', exact: true }).click(); await e.waitForTimeout(300)
    await e.getByText('Paramètres', { exact: true }).first().click(); await e.waitForTimeout(300)
    await e.getByText('Sauvegarde et copies', { exact: true }).first().click(); await e.waitForTimeout(400)
    const t = await txt(e)
    T('K8a En démo, on ne peut pas créer de bar sans compte : « Créer mon bar » mène au compte', (await e.getByRole('button', { name: 'Créer mon bar sans compte' }).count()) === 0 && (await e.getByRole('button', { name: 'Créer mon bar', exact: true }).count()) === 1 && !/restaurer/i.test(t), t.replace(/\n+/g, ' | ').slice(0, 200))
    await e.getByRole('button', { name: 'Créer mon bar', exact: true }).click(); await e.waitForTimeout(500)
    T('K8b … et ouvre le formulaire de création de bar avec compte', (await e.locator('#creer-nom-bar').count()) === 1 && !/sans compte/i.test(await txt(e)))
    await E.ctx.close() }

  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ui-nuage-comptes : ${res.length - ko} OK / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.error('ERREUR', e); process.exit(2) })
