// La console du fondateur dans le navigateur. La base est SIMULÉE (toutes les requêtes vers Supabase sont interceptées) :
// ce test vérifie l'écran et ce qu'il envoie, pas la base (la base a ses tests : tests/base-admin.mjs).
// Les mots de passe de ce fichier sont faux et ne servent qu'à remplir le formulaire.
const { chromium } = require('playwright')
const URL_APP = process.env.URL_APP || 'http://localhost:8765/index.html'
const res = []
const T = (nom, ok, info = '') => { res.push({ nom, ok }); console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}${info ? ' : ' + info : ''}`) }
const J = 86400000, il = (j) => new Date(Date.now() - j * J).toISOString(), dans = (j) => new Date(Date.now() + j * J).toISOString()
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')

function baseSimulee({ fondateur }) {
  const etat = {
    bars: [
      { id: 'b1', nom: 'Chez Maman Adèle', type: 'Bar', cree_le: il(60), statut: 'actif', plan: 'premium', essai_fin: null, statut_le: il(60), promoteur_email: 'adele@x.test', nb_comptes: 4, nb_invitations: 1, derniere_activite: il(0), gestes_7j: 120 },
      { id: 'b2', nom: 'Le Palmier', type: 'Bar', cree_le: il(5), statut: 'essai', plan: 'essentiel', essai_fin: dans(2), statut_le: il(5), promoteur_email: 'palmier@x.test', nb_comptes: 2, nb_invitations: 0, derniere_activite: il(1), gestes_7j: 30 },
      { id: 'b3', nom: 'Étoile du Nord', type: 'Bar', cree_le: il(40), statut: 'actif', plan: 'essentiel', essai_fin: null, statut_le: il(40), promoteur_email: 'etoile@x.test', nb_comptes: 1, nb_invitations: 0, derniere_activite: il(12), gestes_7j: 0 },
      { id: 'b4', nom: 'Vieux Port', type: 'Bar', cree_le: il(90), statut: 'resilie', plan: 'essentiel', essai_fin: null, statut_le: il(10), promoteur_email: 'port@x.test', nb_comptes: 2, nb_invitations: 0, derniere_activite: il(30), gestes_7j: 0 },
    ],
    invitations: [
      { id: 'i1', bar_id: 'b1', bar: 'Chez Maman Adèle', nom: 'Awa', libelle: 'Serveuse', cree_le: il(1), expire_le: dans(6), etat: 'en_attente' },
      { id: 'i2', bar_id: 'b2', bar: 'Le Palmier', nom: 'Koffi', libelle: 'Caissier', cree_le: il(4), expire_le: dans(3), etat: 'utilisee' },
    ],
    codes: [],
    journal: [{ le: il(0), action: 'bar_cree', nom_bar: 'Le Palmier', detail: '' }],
    appels: [], estFondateurAppels: 0, coupure: false, refuserSuppression: false, doublons: [], doublonsEnPanne: false, versionEnLigne: null,
  }
  const reponse = (route, corps, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(corps) })
  const installer = async (ctx) => {
    await ctx.route(/\/version\.json/, (route) => (etat.versionEnLigne ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: etat.versionEnLigne }) }) : route.fallback()))
    await ctx.route(/supabase\.co\//, async (route) => {
      const req = route.request(), u = req.url()
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } })
      if (/\/auth\/v1\/token/.test(u)) {
        const uid = fondateur ? 'uid-fondateur' : 'uid-bar'
        return reponse(route, { access_token: `${b64({ alg: 'HS256' })}.${b64({ sub: uid, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated' })}.sig`, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: { id: uid, aud: 'authenticated', role: 'authenticated', email: fondateur ? 'fondateur@x.test' : 'promoteur@x.test', app_metadata: {}, user_metadata: {}, created_at: il(100) } })
      }
      if (/\/auth\/v1\/logout/.test(u)) return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
      const m = u.match(/\/rest\/v1\/rpc\/(\w+)/)
      if (m) {
        const nom = m[1]; let corps = {}; try { corps = JSON.parse(req.postData() || '{}') } catch { /* sans corps */ }
        if (nom === 'est_fondateur') { etat.estFondateurAppels++; return reponse(route, fondateur) }
        if (nom.startsWith('admin_')) {
          if (etat.coupure) return route.abort('internetdisconnected')
          if (!fondateur) return reponse(route, { message: 'pas_fondateur', code: '42501' }, 403)
          etat.appels.push({ nom, corps })
          if (nom === 'admin_bars') return reponse(route, etat.bars)
          if (nom === 'admin_invitations') return reponse(route, etat.invitations)
          if (nom === 'admin_journal') return reponse(route, etat.journal)
          if (nom === 'admin_codes_ouverture') return reponse(route, etat.codes)
          if (nom === 'admin_creer_code_ouverture') { const c = (corps.p_note ? 'A1B2C3D4E5F' : '9F8E7D6C5B4') + String(etat.codes.length); etat.codes.unshift({ code: c, note: corps.p_note || '', cree_le: new Date().toISOString(), expire_le: dans(30), etat: 'libre', utilise_par: '', utilise_le: null, bar: '' }); return reponse(route, c) }
          if (nom === 'admin_annuler_code_ouverture') { const c = etat.codes.find((x) => x.code === corps.p_code); if (c) c.etat = 'annule'; return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }) }
          if (nom === 'admin_doublons') return etat.doublonsEnPanne ? reponse(route, { message: 'function not found', code: 'PGRST202' }, 404) : reponse(route, etat.doublons)
          const b = etat.bars.find((x) => x.id === corps.p_bar)
          if (nom === 'admin_changer_statut' && b) { etat.journal.unshift({ le: new Date().toISOString(), action: 'statut', nom_bar: b.nom, detail: `${b.statut} → ${corps.p_statut}${corps.p_motif ? ' : ' + corps.p_motif : ''}` }); b.statut = corps.p_statut }
          if (nom === 'admin_supprimer_bar') {
            if (etat.refuserSuppression) return reponse(route, { message: 'bar_non_suspendu', code: 'P0001' }, 400)
            if (!b) return reponse(route, { message: 'bar_inconnu', code: 'P0001' }, 400)
            if (b.statut !== 'suspendu') return reponse(route, { message: 'bar_non_suspendu', code: 'P0001' }, 400)
            etat.journal.unshift({ le: new Date().toISOString(), action: 'supprime', nom_bar: b.nom, detail: '0 gestes, 1 comptes' })
            etat.bars.splice(etat.bars.indexOf(b), 1)
          }
          if (nom === 'admin_changer_plan' && b) b.plan = corps.p_plan
          if (nom === 'admin_activer_abonnement' && b) { b.statut = 'actif'; b.abonnement_fin = corps.p_mois ? dans(30 * corps.p_mois) : null; b.abonnement_mois = corps.p_mois; etat.journal.unshift({ le: new Date().toISOString(), action: 'abonnement', nom_bar: b.nom, detail: `+${corps.p_mois} mois : ${corps.p_note}` }) }
          if (nom === 'admin_prolonger_essai' && b) b.essai_fin = new Date(Math.max(Date.now(), new Date(b.essai_fin || 0).getTime()) + corps.p_jours * J).toISOString()
          return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } })
        }
        return reponse(route, [])
      }
      return reponse(route, [])
    })
  }
  return { etat, installer }
}

;(async () => {
  const b = await chromium.launch()
  const erreurs = []
  const nouvelle = async (fondateur, viewport = { width: 1100, height: 900 }) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true })
    const base = baseSimulee({ fondateur }); await base.installer(ctx)
    const p = await ctx.newPage(); p.on('pageerror', (e) => erreurs.push(e.message))
    return { ctx, p, base }
  }
  const txt = (p) => p.locator('body').innerText()
  const seConnecter = async (p) => {
    await p.goto(URL_APP); await p.waitForTimeout(700)
    await p.getByTestId('landing').getByRole('button', { name: 'Se connecter' }).first().click()
    await p.locator('#compte-email').fill('quelquun@x.test'); await p.locator('#compte-mdp').fill('mot-de-passe-bidon')
    await p.getByRole('button', { name: 'Continuer' }).click()
  }

  // ---------- Le fondateur ----------
  const F = await nouvelle(true); const p = F.p
  await seConnecter(p)
  await p.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
  T('A1 Le fondateur se connecte et tombe directement sur la console', await p.getByRole('heading', { name: 'Administration' }).count() === 1)
  T('A2 Aucun écran de bar (choix, création, accueil) n’est affiché', !/Créer mon bar|Choisis ton bar|Bon(jour|soir| après-midi)/.test(await txt(p)))
  const kpi = async (nom) => (await p.locator(`[data-kpi="${nom}"]`).innerText()).trim()
  T('A3 Les chiffres du haut : 3 bars en service, 7 comptes, 1 essai, 2 à surveiller',
    (await kpi('Bars en service')) === '3' && (await kpi('Comptes')) === '7' && (await kpi('En essai')) === '1' && (await kpi('À surveiller')) === '2', `${await kpi('Bars en service')}/${await kpi('Comptes')}/${await kpi('En essai')}/${await kpi('À surveiller')}`)
  T('A4 Les 4 bars sont listés avec leur statut, sans plan (un seul abonnement)', (await p.locator('[data-bar]').count()) === 4 && !/Premium|Essentiel/.test(await p.locator('[data-bar="Chez Maman Adèle"]').innerText()) && /Résilié/.test(await p.locator('[data-bar="Vieux Port"]').innerText()))
  T('A5 « Étoile du Nord » (12 jours sans activité) et « Le Palmier » (essai bientôt fini) sont à surveiller', /Aucune activité/.test(await p.locator('[data-bar="Étoile du Nord"]').innerText()) && /Essai bientôt fini/.test(await p.locator('[data-bar="Le Palmier"]').innerText()))
  // les cinq chiffres du haut sont des boutons : chacun ouvre la liste des bars qui le composent
  const carte = (nom) => p.locator(`[data-carte="${nom}"]`)
  const nbListe = async () => p.locator('[data-bar]').count()
  T('A5b Les cinq chiffres du haut sont de vrais boutons', (await p.locator('button[data-carte]').count()) === 5)
  await carte('Comptes').click(); await p.waitForTimeout(200)
  const lignesComptes = await p.locator('[data-bar]').evaluateAll((l) => l.map((e) => Number((e.innerText.match(/(\d+) compte/) || [])[1] || 0)))
  T('A5c « Comptes » : la liste des 3 bars en service, celui qui a le plus de comptes en premier', (await nbListe()) === 3 && lignesComptes.every((x, k) => k === 0 || lignesComptes[k - 1] >= x) && lignesComptes.reduce((a, b) => a + b, 0) === 7 && (await p.getByLabel('Trier').inputValue()) === 'comptes', JSON.stringify(lignesComptes))
  await carte('Bars en service').click(); await p.waitForTimeout(200)
  T('A5d « Bars en service » : 3 bars (le résilié n’y est pas), tri remis à « Plus récents »', (await nbListe()) === 3 && (await p.locator('[data-bar="Vieux Port"]').count()) === 0 && (await p.getByLabel('Trier').inputValue()) === 'recentes' && (await p.getByTestId('filtre-carte').count()) === 1)
  await carte('En essai').click(); await p.waitForTimeout(200)
  T('A5e « En essai » : la liste des bars en essai, la pastille « En essai » est allumée', (await nbListe()) === Number(await kpi('En essai')) && (await p.getByRole('button', { name: /^En essai ·/ }).getAttribute('aria-pressed')) === 'true')
  await carte('À surveiller').click(); await p.waitForTimeout(200)
  T('A5f « À surveiller » : la liste des 2 bars à surveiller', (await nbListe()) === 2 && (await p.locator('[data-bar="Étoile du Nord"]').count()) === 1 && (await p.locator('[data-bar="Le Palmier"]').count()) === 1)
  await carte('Nouveaux ce mois').click(); await p.waitForTimeout(200)
  T('A5g « Nouveaux ce mois » : autant de bars que le chiffre, et « Voir tous » rend les 4 bars', (await nbListe()) === Number(await kpi('Nouveaux ce mois')) && await p.getByTestId('filtre-carte').count() === 1 && await (async () => { await p.getByRole('button', { name: 'Voir tous' }).click(); await p.waitForTimeout(200); return (await nbListe()) === 4 && (await p.getByTestId('filtre-carte').count()) === 0 })())
  await p.screenshot({ path: process.env.CAPTURE || 'admin-console.png' })

  // filtres, recherche, tri
  await p.getByRole('button', { name: /^En essai ·/ }).click()
  T('A6 Le filtre « En essai » ne garde que Le Palmier', (await p.locator('[data-bar]').count()) === 1 && (await p.locator('[data-bar]').first().getAttribute('data-bar')) === 'Le Palmier')
  await p.getByRole('button', { name: /^Tous ·/ }).click()
  T('A7 Plus de filtre « Plan » dans la liste', (await p.getByLabel('Plan').count()) === 0 && !/Premium|Essentiel/.test(await p.locator('body').innerText()))
  await p.getByLabel('Chercher un bar').fill('etoile')
  T('A8 La recherche « etoile » (sans accent) trouve « Étoile du Nord »', (await p.locator('[data-bar]').count()) === 1 && (await p.locator('[data-bar]').first().getAttribute('data-bar')) === 'Étoile du Nord')
  await p.getByLabel('Chercher un bar').fill('')
  await p.getByLabel('Trier').selectOption('nom')
  T('A9 Tri A à Z : « Chez Maman Adèle » en premier', (await p.locator('[data-bar]').first().getAttribute('data-bar')) === 'Chez Maman Adèle')
  await p.getByLabel('Trier').selectOption('recentes')

  // suspendre / réactiver
  F.base.etat.appels.length = 0
  await p.getByRole('switch', { name: 'Suspendre Le Palmier' }).click()
  T('A10 Suspendre demande une confirmation et un motif', await p.getByRole('dialog', { name: /Suspendre « Le Palmier »/ }).count() === 1 && await p.locator('#adm-motif').count() === 1)
  T('A11 Rien n’est envoyé avant la confirmation', F.base.etat.appels.filter((a) => a.nom === 'admin_changer_statut').length === 0)
  await p.locator('#adm-motif').fill('abonnement non payé')
  await p.getByRole('dialog').getByRole('button', { name: 'Suspendre' }).click(); await p.waitForTimeout(500)
  const sus = F.base.etat.appels.find((a) => a.nom === 'admin_changer_statut')
  T('A12 La suspension part avec le bon bar, le bon statut et le motif', !!sus && sus.corps.p_bar === 'b2' && sus.corps.p_statut === 'suspendu' && sus.corps.p_motif === 'abonnement non payé', JSON.stringify(sus?.corps))
  T('A13 La liste se met à jour : « Suspendu », l’interrupteur propose « Réactiver »', /Suspendu/.test(await p.locator('[data-bar="Le Palmier"]').innerText()) && await p.getByRole('switch', { name: 'Réactiver Le Palmier' }).count() === 1)
  await p.getByRole('switch', { name: 'Réactiver Le Palmier' }).click()
  await p.getByRole('dialog').getByRole('button', { name: 'Réactiver' }).click(); await p.waitForTimeout(500)
  T('A14 Réactiver remet le bar comme il était : « En essai » pour Le Palmier (sa période gratuite n’est pas finie), pas un accès sans fin', /En essai/.test(await p.locator('[data-bar="Le Palmier"]').innerText()) && F.base.etat.bars[1].statut === 'essai')
  T('A15 Un bar résilié ne se bascule pas d’un clic (interrupteur bloqué)', await p.getByRole('switch', { name: /Vieux Port/ }).isDisabled())

  // fiche d'un bar : plan, essai
  await p.getByRole('button', { name: 'Ouvrir Étoile du Nord' }).click()
  const fiche = p.getByRole('dialog', { name: 'Étoile du Nord' })
  T('A16 La fiche montre promoteur, comptes, activité… et jamais d’argent', /etoile@x\.test/.test(await fiche.innerText()) && !/FCFA|ventes|caisse/i.test((await fiche.innerText()).replace(/Les chiffres d’argent[^.]*\./, '')))
  F.base.etat.appels.length = 0
  T('A17 La fiche ne propose plus de plan (ni Essentiel ni Premium)', (await fiche.getByRole('button', { name: /Premium|Essentiel/ }).count()) === 0 && !/Premium|Essentiel/.test(await fiche.innerText()))
  await fiche.getByRole('button', { name: '+ 14 jours' }).click(); await p.waitForTimeout(500)
  T('A18 Prolonger l’essai envoie 14 jours', F.base.etat.appels.some((a) => a.nom === 'admin_prolonger_essai' && a.corps.p_jours === 14))
  await p.keyboard.press('Escape'); await p.waitForTimeout(200)
  T('A19 Échap ferme la fiche', await p.getByRole('dialog').count() === 0)

  // export CSV
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), p.getByRole('button', { name: 'Exporter CSV' }).click()])
  let csv = ''
  if (dl) { const flux = await dl.createReadStream(); for await (const m of flux) csv += m }
  T('A20 L’export CSV contient les bars et aucune colonne d’argent', !!dl && /Chez Maman Adèle/.test(csv) && /^﻿Bar;Type;Statut/.test(csv) && !/FCFA|ventes|caisse/i.test(csv.split('\r\n')[0]), dl?.suggestedFilename())

  // invitations, journal
  await p.getByRole('tab', { name: 'Invitations' }).click()
  T('A21 Onglet Invitations : bar, nom et état, sans aucun code', /Chez Maman Adèle/.test(await txt(p)) && /En attente/.test(await txt(p)) && /Utilisée/.test(await txt(p)) && !/[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}/.test(await txt(p)))
  await p.getByRole('tab', { name: 'Journal' }).click()
  T('A22 Onglet Journal : la suspension et la réactivation y sont, avec le motif', /Statut changé · Le Palmier/.test(await txt(p)) && /abonnement non payé/.test(await txt(p)))
  await p.getByRole('tab', { name: 'Bars' }).click()

  // ---------- supprimer : seulement un bar suspendu ----------
  const grise = async (nom) => p.getByRole('button', { name: `Supprimer ${nom}` }).isDisabled()
  T('D1 Tant qu’un bar n’est pas suspendu (actif, essai, résilié), son bouton « Supprimer » est grisé', (await grise('Le Palmier')) && (await grise('Étoile du Nord')) && (await grise('Chez Maman Adèle')) && (await grise('Vieux Port')))
  const suspendre = async (nom) => { await p.getByRole('switch', { name: `Suspendre ${nom}` }).click(); await p.getByRole('dialog').getByRole('button', { name: 'Suspendre' }).click(); await p.waitForTimeout(400) }
  await suspendre('Le Palmier')
  T('D2 Dès qu’un bar est suspendu, son « Supprimer » s’active ; les autres restent grisés', !(await grise('Le Palmier')) && (await grise('Étoile du Nord')) && (await grise('Chez Maman Adèle')) && (await grise('Vieux Port')))
  await p.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('console', 'suppression') })

  // un seul bar, par son bouton
  await p.getByRole('button', { name: 'Supprimer Le Palmier' }).click()
  const dlg = p.getByRole('dialog', { name: /Supprimer « Le Palmier »/ })
  const confirmer = dlg.getByRole('button', { name: 'Supprimer définitivement' })
  T('D3 La suppression demande de taper SUPPRIMER : le bouton reste inactif sinon', await dlg.count() === 1 && await confirmer.isDisabled())
  await p.locator('#adm-suppr').fill('supprim'); const incomplet = await confirmer.isDisabled()
  F.base.etat.appels.length = 0
  await p.locator('#adm-suppr').fill('supprimer'); const pret = await confirmer.isEnabled()
  T('D4 Mot incomplet : refusé ; « supprimer » complet : accepté (casse sans importance)', incomplet && pret)
  T('D5 Rien n’est envoyé avant la confirmation finale', F.base.etat.appels.filter((a) => a.nom === 'admin_supprimer_bar').length === 0)
  await confirmer.click(); await p.waitForTimeout(600)
  const sup = F.base.etat.appels.filter((a) => a.nom === 'admin_supprimer_bar')
  T('D6 La suppression part pour le bon bar, il disparaît de la liste, un message le dit', sup.length === 1 && sup[0].corps.p_bar === 'b2' && await p.locator('[data-bar="Le Palmier"]').count() === 0 && /Un bar supprimé/.test(await txt(p)))

  // le mode Sélectionner
  await p.getByRole('button', { name: 'Sélectionner' }).click()
  const barre = p.getByTestId('barre-selection')
  const bt = (nom) => barre.getByRole('button', { name: nom })
  const nb = async () => (await p.getByTestId('nb-selection').innerText()).trim()
  T('D7 « Sélectionner » fait apparaître des cases et une barre flottante : Annuler, Tout, compteur, Suspendre, Supprimer (pas de Favoris)',
    await barre.count() === 1 && await bt('Annuler').count() === 1 && await bt('Tout').count() === 1 && await bt(/^Suspendre/).count() === 1 && await bt(/Supprimer/).count() === 1 && !/Favoris/i.test(await barre.innerText()) && (await p.getByRole('checkbox').count()) === 3)
  T('D8 En mode sélection les lignes perdent interrupteur et bouton Supprimer ; un bar résilié n’est pas cochable, un bar actif l’est', await p.getByRole('switch').count() === 0 && await p.getByRole('checkbox', { name: 'Sélectionner Vieux Port' }).isDisabled() && await p.getByRole('checkbox', { name: 'Sélectionner Étoile du Nord' }).isEnabled())
  await p.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('console', 'selection') })
  T('D9 Rien de coché : compteur à 0, Suspendre et Supprimer inactifs', (await nb()) === '0' && await bt(/^Suspendre/).isDisabled() && await bt(/Supprimer/).isDisabled())
  await bt('Tout').click()
  T('D10 « Tout » coche les bars cochables (2 : Étoile du Nord et Chez Maman Adèle), jamais le résilié', (await nb()) === '2' && !(await p.getByRole('checkbox', { name: 'Sélectionner Vieux Port' }).isChecked()))
  await bt('Tout').click()
  T('D11 « Tout » une deuxième fois décoche tout', (await nb()) === '0')
  await p.getByRole('checkbox', { name: 'Sélectionner Étoile du Nord' }).check()
  T('D12 Un bar actif coché : compteur 1, on peut le suspendre mais pas le supprimer', (await nb()) === '1' && await bt(/^Suspendre/).isEnabled() && await bt(/Supprimer/).isDisabled())

  // suspendre en groupe (ici un seul bar : le titre s'accorde)
  F.base.etat.appels.length = 0
  await bt(/^Suspendre/).click()
  T('D13 La suspension groupée demande une confirmation avec le nom des bars et un motif', await p.getByRole('dialog', { name: 'Suspendre 1 bar ?' }).count() === 1 && /Étoile du Nord/.test(await p.getByRole('dialog').innerText()) && await p.locator('#adm-motif-groupe').count() === 1)
  T('D13b Rien n’est envoyé avant la confirmation', F.base.etat.appels.filter((a) => a.nom === 'admin_changer_statut').length === 0)
  await p.locator('#adm-motif-groupe').fill('impayé'); await p.getByRole('dialog').getByRole('button', { name: 'Suspendre' }).click(); await p.waitForTimeout(600)
  const gs = F.base.etat.appels.filter((a) => a.nom === 'admin_changer_statut')
  T('D14 Le bon bar est suspendu avec le motif ; la sélection reste cochée pour enchaîner ; Supprimer s’active', gs.length === 1 && gs[0].corps.p_bar === 'b3' && gs[0].corps.p_statut === 'suspendu' && gs[0].corps.p_motif === 'impayé' && /Un bar suspendu/.test(await txt(p)) && (await nb()) === '1' && await bt(/Supprimer/).isEnabled() && await bt(/^Suspendre/).isDisabled())
  // sélection mixte : un bar suspendu et un bar actif
  await p.locator('[data-bar="Chez Maman Adèle"]').getByRole('button').first().click()
  T('D15 Sélection mixte : 2 cochés, « Suspendre 1 » (l’actif) et « Supprimer 1 » (le suspendu)', (await nb()) === '2' && await bt('Suspendre 1').count() === 1 && await bt('Supprimer 1').count() === 1)
  F.base.etat.refuserSuppression = true
  await bt('Supprimer 1').click()
  T('D16 Supprimer ne concerne que le bar suspendu : la confirmation ne cite pas le bar actif', await p.getByRole('dialog', { name: /Supprimer « Étoile du Nord »/ }).count() === 1 && !/Chez Maman/.test(await p.getByRole('dialog').innerText()))
  await p.locator('#adm-suppr').fill('SUPPRIMER'); await p.getByRole('dialog').getByRole('button', { name: 'Supprimer définitivement' }).click(); await p.waitForTimeout(600)
  T('D17 Si la base refuse, le message est clair et rien ne disparaît', /pas suspendu/.test(await txt(p)) && await p.locator('[data-bar="Étoile du Nord"]').count() === 1)
  F.base.etat.refuserSuppression = false
  await bt('Supprimer 1').click()
  await p.locator('#adm-suppr').fill('SUPPRIMER'); await p.getByRole('dialog').getByRole('button', { name: 'Supprimer définitivement' }).click(); await p.waitForTimeout(800)
  T('D18 Le bar suspendu est supprimé, le bar actif reste, on sort du mode sélection', await p.locator('[data-bar="Étoile du Nord"]').count() === 0 && await p.locator('[data-bar="Chez Maman Adèle"]').count() === 1 && await p.getByTestId('barre-selection').count() === 0 && /Un bar supprimé/.test(await txt(p)))
  // suspendre puis supprimer plusieurs d'un coup : on remet un 2e bar actif dans la base simulée
  F.base.etat.bars.push({ id: 'b6', nom: 'Bar Deux', type: 'Bar', cree_le: il(3), statut: 'actif', plan: 'essentiel', essai_fin: null, statut_le: il(3), promoteur_email: 'deux@x.test', nb_comptes: 1, nb_invitations: 0, derniere_activite: il(0), gestes_7j: 5 })
  await p.getByRole('button', { name: 'Actualiser' }).click(); await p.waitForTimeout(500)
  await p.getByRole('button', { name: 'Sélectionner' }).click(); await bt('Tout').click()
  F.base.etat.appels.length = 0
  await bt('Suspendre 2').click()
  T('D19 Suspension de 2 bars d’un coup : le titre est au pluriel et les 2 noms sont listés', await p.getByRole('dialog', { name: 'Suspendre 2 bars ?' }).count() === 1 && /Bar Deux/.test(await p.getByRole('dialog').innerText()) && /Chez Maman/.test(await p.getByRole('dialog').innerText()))
  await p.getByRole('dialog').getByRole('button', { name: 'Suspendre' }).click(); await p.waitForTimeout(800)
  const g2 = F.base.etat.appels.filter((a) => a.nom === 'admin_changer_statut').map((a) => a.corps.p_bar).sort().join()
  T('D20 Les 2 bars sont suspendus, message « 2 bars suspendus », ils restent cochés', g2 === 'b1,b6' && /2 bars suspendus/.test(await txt(p)) && (await nb()) === '2' && await bt('Supprimer 2').count() === 1)
  await bt('Supprimer 2').click()
  T('D21 Suppression de 2 bars : confirmation au pluriel avec les noms', await p.getByRole('dialog', { name: 'Supprimer 2 bars ?' }).count() === 1)
  await p.locator('#adm-suppr').fill('SUPPRIMER'); await p.getByRole('dialog').getByRole('button', { name: 'Supprimer définitivement' }).click(); await p.waitForTimeout(800)
  T('D22 Les 2 bars partent ; il ne reste que le bar résilié, jamais supprimé par accident', /2 bars supprimés/.test(await txt(p)) && await p.locator('[data-bar]').count() === 1 && await p.locator('[data-bar="Vieux Port"]').count() === 1)
  await p.getByRole('button', { name: 'Sélectionner' }).click()
  await bt('Annuler').click()
  T('D23 « Annuler » quitte le mode sélection', await p.getByTestId('barre-selection').count() === 0 && await p.getByRole('checkbox').count() === 0)
  await p.getByRole('tab', { name: 'Journal' }).click()
  T('D24 Les suspensions et suppressions apparaissent dans le journal', /Bar supprimé · Étoile du Nord/.test(await txt(p)))
  await p.getByRole('tab', { name: 'Bars' }).click()
  // promoteur qui s'est inscrit avec un numéro de téléphone : numéro lisible, et « Mot de passe perdu » pour lui remettre un mot de passe provisoire
  F.base.etat.bars.push({ id: 'b7', nom: 'Bar du Port', type: 'Bar', cree_le: il(2), statut: 'essai', plan: 'essentiel', essai_fin: dans(20), statut_le: il(2), promoteur_email: '2290197201909@tel.barpoint.invalid', nb_comptes: 1, nb_invitations: 0, derniere_activite: il(0), gestes_7j: 3 })
  await p.getByRole('button', { name: 'Actualiser' }).click(); await p.waitForTimeout(500)
  await p.locator('[data-bar="Vieux Port"]').click(); await p.waitForTimeout(300)
  T('D25 Un bar créé avec une adresse e-mail a aussi « Mot de passe perdu » (plus d\'e-mail de récupération : le fondateur remet un mot de passe provisoire)', (await p.getByTestId('remise-mdp').count()) === 1)
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  await p.locator('[data-bar="Bar du Port"]').click(); await p.waitForTimeout(300)
  const dt = await p.locator('body').innerText()
  const rm = p.getByTestId('remise-mdp'); const bouton = rm.getByRole('button', { name: 'Remettre' })
  T('D26 Un bar créé avec un numéro montre le numéro lisible (+229 01 97 20 19 09) et « Mot de passe perdu »', /\+229 01 97 20 19 09/.test(dt) && !/tel\.barpoint\.invalid/.test(dt) && (await rm.count()) === 1)
  await rm.locator('#adm-mdp').fill('abc'); const court = await bouton.isDisabled()
  F.base.etat.appels.length = 0
  await rm.locator('#adm-mdp').fill('Provisoire-2026'); const pretMdp = await bouton.isEnabled()
  T('D27 Moins de 6 caractères : bouton grisé ; 6 ou plus : actif, et rien n\'est envoyé avant le clic', court && pretMdp && F.base.etat.appels.filter((a) => a.nom === 'admin_remettre_mot_de_passe').length === 0)
  await bouton.click(); await p.waitForTimeout(700)
  const rr = F.base.etat.appels.filter((a) => a.nom === 'admin_remettre_mot_de_passe')
  T('D28 Le mot de passe part pour le bon bar, un message dit de le donner au promoteur, le champ se vide', rr.length === 1 && rr[0].corps.p_bar === 'b7' && rr[0].corps.p_mdp === 'Provisoire-2026' && /Donne-le au promoteur/.test(await txt(p)) && (await p.locator('#adm-mdp').inputValue()) === '', JSON.stringify(rr[0]?.corps))
  await p.keyboard.press('Escape'); await p.waitForTimeout(200)
  // codes de création : le fondateur en crée un par personne
  await p.getByRole('tab', { name: 'Codes' }).click(); await p.waitForTimeout(300)
  T('D29 L\'onglet « Codes » existe et dit « Aucun code » au départ', /Aucun code pour l’instant/.test(await txt(p)) && (await p.getByTestId('codes-ouverture').count()) === 1)
  await p.locator('#adm-code-note').fill('Awa, Chez Maman'); F.base.etat.appels.length = 0
  await p.getByRole('button', { name: 'Créer un code' }).click(); await p.waitForTimeout(800)
  const crea = F.base.etat.appels.filter((a) => a.nom === 'admin_creer_code_ouverture')
  T('D30 « Créer un code » envoie la note, montre le code en gros (XXXX-XXXX-XXXX) et le champ se vide', crea.length === 1 && crea[0].corps.p_note === 'Awa, Chez Maman' && /A1B2-C3D4-E5F0/.test(await p.getByTestId('code-cree').innerText()) && (await p.locator('#adm-code-note').inputValue()) === '', JSON.stringify(crea[0]?.corps))
  const carteCode = p.locator('[data-code="A1B2C3D4E5F0"]')
  T('D31 Le code est dans la liste : « Libre », avec la note et la date limite', (await carteCode.count()) === 1 && /Libre/.test(await carteCode.innerText()) && /Awa, Chez Maman/.test(await carteCode.innerText()) && /valable jusqu’au/.test(await carteCode.innerText()), (await carteCode.innerText().catch(() => '')).replace(/\n+/g, ' | '))
  const wa = carteCode.getByRole('link', { name: 'Envoyer sur WhatsApp' }); const href = decodeURIComponent((await wa.getAttribute('href')) || '')
  T('D32 « Envoyer sur WhatsApp » prépare un message avec le code, le site et la durée', /wa\.me/.test(href) && /A1B2-C3D4-E5F0/.test(href) && /Créer mon bar/.test(href) && /30 jours/.test(href), href.slice(0, 160))
  await carteCode.getByRole('button', { name: 'Annuler' }).click(); await p.waitForTimeout(800)
  T('D33 « Annuler » annule le code libre (état « Annulé », plus de boutons)', /Annulé/.test(await carteCode.innerText()) && (await carteCode.getByRole('button', { name: 'Annuler' }).count()) === 0)
  F.base.etat.codes.unshift({ code: 'FFFF00001111', note: 'Kofi', cree_le: new Date().toISOString(), expire_le: dans(30), etat: 'bar_cree', utilise_par: '2290197201909@tel.barpoint.invalid', utilise_le: new Date().toISOString(), bar: 'Bar du Port' })
  await p.getByRole('tab', { name: 'Bars' }).click(); await p.getByRole('tab', { name: 'Codes' }).click(); await p.getByRole('button', { name: 'Actualiser' }).click().catch(() => {}); await p.waitForTimeout(500)
  const pris = p.locator('[data-code="FFFF00001111"]')
  T('D34 Un code utilisé dit qui l\'a pris (numéro lisible) et pour quel bar', (await pris.count()) === 1 && /Bar créé/.test(await pris.innerText()) && /\+229 01 97 20 19 09/.test(await pris.innerText()) && /Bar du Port/.test(await pris.innerText()), (await pris.innerText().catch(() => '')).replace(/\n+/g, ' | '))
  await p.getByRole('tab', { name: 'Bars' }).click()

  // rechargement : on reste sur la console, sans écran de bar
  await p.reload(); await p.waitForTimeout(1200)
  T('A23 Après rechargement, la console s’ouvre directement', await p.getByRole('heading', { name: 'Administration' }).count() === 1 && !/Créer mon bar/.test(await txt(p)))
  // réseau coupé : (la console demande ses données, elle affiche une erreur claire plutôt qu’un écran vide)
  F.base.etat.coupure = true; await p.getByRole('button', { name: 'Actualiser' }).click(); await p.waitForTimeout(800)
  T('A24 Hors ligne : un message clair, pas d’écran vide', /connexion|marché/i.test(await txt(p)) && await p.getByRole('heading', { name: 'Administration' }).count() === 1)
  F.base.etat.coupure = false
  // déconnexion
  await p.getByRole('button', { name: 'Se déconnecter' }).click(); await p.waitForTimeout(1200)
  T('A25 Se déconnecter ramène à la page d’accueil de BarPoint', await p.getByRole('heading', { name: 'Administration' }).count() === 0 && await p.getByTestId('landing').count() === 1)
  await p.reload(); await p.waitForTimeout(1200)
  T('A26 Après déconnexion et rechargement, la console ne revient pas', await p.getByRole('heading', { name: 'Administration' }).count() === 0)
  await F.ctx.close()

  // ---------- La console sur un téléphone ----------
  {
    const M = await nouvelle(true, { width: 390, height: 844 }); const t = M.p
    await seConnecter(t)
    await t.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    const boite = async (loc) => loc.boundingBox()
    const titre = await boite(t.getByRole('heading', { name: 'Administration' })), sous = t.getByTestId('sous-titre')
    const sb = await boite(sous), bAct = await boite(t.getByRole('button', { name: 'Actualiser' })), bSor = await boite(t.getByRole('button', { name: 'Se déconnecter' }))
    const lignes = await sous.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))
    const coupe = await sous.evaluate((e) => e.scrollWidth > e.clientWidth)
    T('E1 Téléphone : « Console plateforme · date » tient sur UNE ligne, sans être coupé', lignes === 1 && !coupe, `lignes=${lignes} coupé=${coupe} : ${(await sous.innerText()).trim()}`)
    T('E2 Téléphone : Actualiser et Se déconnecter sont sur la ligne du dessous, côte à côte', bAct.y > sb.y + sb.height - 1 && Math.abs(bAct.y - bSor.y) < 2 && bSor.x > bAct.x && titre.y < sb.y)
    const debord = await t.evaluate(() => { const r = document.querySelector('.fixed.inset-0'); return r.scrollWidth - r.clientWidth })
    T('E3 Téléphone : rien ne dépasse sur les côtés (liste, boutons Supprimer et interrupteurs compris)', debord <= 0, `débordement=${debord}px`)
    await t.screenshot({ path: process.env.CAPTURE_TEL || 'admin-telephone.png' })
    await t.getByRole('button', { name: 'Sélectionner' }).click()
    const debord2 = await t.evaluate(() => { const r = document.querySelector('.fixed.inset-0'); return r.scrollWidth - r.clientWidth })
    T('E4 Téléphone : le mode sélection et sa barre flottante ne débordent pas non plus', debord2 <= 0 && await t.getByTestId('barre-selection').isVisible())
    await t.getByTestId('barre-selection').getByRole('button', { name: 'Tout' }).click()
    const largeurBarre = await t.getByTestId('barre-selection').evaluate((e) => { const r = e.firstElementChild; return { dedans: r.scrollWidth - r.clientWidth, dehors: r.getBoundingClientRect().right - innerWidth } })
    T('E5 Téléphone : la barre flottante avec ses compteurs (Suspendre 2 …) tient dans l’écran', largeurBarre.dedans <= 0 && largeurBarre.dehors <= 0, JSON.stringify(largeurBarre))
    await t.screenshot({ path: (process.env.CAPTURE_TEL || 'admin-telephone.png').replace('.png', '-selection.png') })
    const ligne = await t.getByTestId('barre-selection').evaluate((e) => { const bs = [...e.querySelectorAll('button')].map((b) => ({ n: b.getAttribute('aria-label') || b.textContent.trim(), y: Math.round(b.getBoundingClientRect().top), l: b.getBoundingClientRect().width })); const h = e.firstElementChild.getBoundingClientRect().height; return { bs, h: Math.round(h), texte: e.innerText } })
    T('E6 Téléphone : la barre flottante tient sur UNE seule ligne, Suspendre et Supprimer sont des icônes (sans le mot)', ligne.bs.length === 4 && new Set(ligne.bs.map((x) => x.y)).size === 1 && ligne.h < 64 && !/Suspendre|Supprimer/i.test(ligne.texte), JSON.stringify(ligne))
    await M.ctx.close()
  }

  // ---------- Une nouvelle version est en ligne : la console doit le dire (sinon elle reste sur sa vieille copie) ----------
  {
    const V = await nouvelle(true, { width: 414, height: 896 }); const v = V.p
    V.base.etat.versionEnLigne = 'une-autre-version'
    await seConnecter(v)
    await v.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    await v.getByText('Nouvelle version disponible').waitFor({ timeout: 6000 }).catch(() => {})
    const ban = v.getByRole('alert').filter({ hasText: 'Nouvelle version disponible' })
    T('I1 Quand une nouvelle version est en ligne, la console affiche « Nouvelle version disponible » avec « Mettre à jour maintenant »', (await ban.count()) === 1 && (await ban.getByRole('button', { name: 'Mettre à jour maintenant' }).count()) === 1)
    const bb = await ban.boundingBox().catch(() => null)
    T('I2 Le bandeau est entièrement visible en haut de l’écran du téléphone', !!bb && bb.y >= 0 && bb.x >= 0 && bb.x + bb.width <= 414, JSON.stringify(bb))
    await v.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('.png', '-maj.png') })
    await ban.getByRole('button', { name: 'Plus tard' }).click(); await v.waitForTimeout(300)
    T('I3 « Plus tard » le range', (await v.getByText('Nouvelle version disponible').count()) === 0)
    await V.ctx.close()
    const M = await nouvelle(true); await seConnecter(M.p)
    await M.p.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {}); await M.p.waitForTimeout(2500)
    T('I4 À jour : aucun bandeau', (await M.p.getByText('Nouvelle version disponible').count()) === 0)
    await M.ctx.close()
  }

  // ---------- Le bouton « Actualiser » : il doit se voir ----------
  {
    const H = await nouvelle(true); const h = H.p
    await seConnecter(h)
    await h.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    const appelsBars = () => H.base.etat.appels.filter((a) => a.nom === 'admin_bars').length
    const avant = appelsBars()
    await h.getByRole('button', { name: 'Actualiser' }).click(); await h.waitForTimeout(600)
    T('H1 Un clic sur « Actualiser » relit vraiment la base (un nouvel appel) et le dit : « Liste à jour à HH:MM : 4 bars. »', appelsBars() === avant + 1 && /Liste à jour à \d\d:\d\d : 4 bars\./.test(await h.getByRole('status').innerText().catch(() => '')), await h.getByRole('status').innerText().catch(() => 'aucun message'))
    H.base.etat.bars.push({ id: 'b9', nom: 'Nouveau Bar', type: 'Bar', cree_le: il(0), statut: 'essai', plan: 'essentiel', essai_fin: dans(30), statut_le: il(0), promoteur_email: 'nouveau@x.test', nb_comptes: 1, nb_invitations: 0, derniere_activite: null, gestes_7j: 0 })
    await h.getByRole('button', { name: 'Actualiser' }).click(); await h.waitForTimeout(600)
    T('H2 Un bar créé entre-temps apparaît, et le message annonce 5 bars', (await h.locator('[data-bar="Nouveau Bar"]').count()) === 1 && /: 5 bars\./.test(await h.getByRole('status').innerText().catch(() => '')))
    // pendant la lecture : le bouton le dit et ne se laisse pas cliquer deux fois
    await h.route(/rpc\/admin_bars/, async (route) => { await new Promise((ok) => setTimeout(ok, 1200)); await route.fallback() })
    await h.getByRole('button', { name: 'Actualiser' }).click(); await h.waitForTimeout(300)
    const bouton = h.getByRole('button', { name: /Actualisation…/ })
    T('H3 Pendant la lecture : « Actualisation… », bouton bloqué', (await bouton.count()) === 1 && await bouton.isDisabled())
    await h.waitForTimeout(1500)
    T('H4 Ensuite le bouton redevient « Actualiser »', (await h.getByRole('button', { name: 'Actualiser', exact: true }).count()) === 1)
    await h.unroute(/rpc\/admin_bars/)
    H.base.etat.coupure = true
    await h.getByRole('button', { name: 'Actualiser' }).click(); await h.waitForTimeout(800)
    T('H5 Hors ligne : un message d’erreur clair, jamais « Liste à jour »', await h.getByRole('alert').count() === 1 && !/Liste à jour/.test(await txt(h)))
    await H.ctx.close()
  }

  // ---------- Abonnement payé : 1, 3, 6, 12 mois ----------
  {
    const G = await nouvelle(true); const g = G.p
    G.base.etat.bars[2].abonnement_fin = dans(4) // Étoile du Nord : abonné, finit dans 4 jours
    await seConnecter(g)
    await g.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    T('G1 Un abonné qui finit dans 4 jours porte « Abonnement bientôt fini »', /Abonnement bientôt fini/.test(await g.locator('[data-bar="Étoile du Nord"]').innerText()))
    await g.getByRole('button', { name: 'Ouvrir Le Palmier' }).click()
    const f = g.getByRole('dialog', { name: 'Le Palmier' })
    const nomsDuree = ['1 mois', '3 mois', '6 mois', '12 mois', 'Offrir sans fin']
    T('G2 La fiche ne montre plus 1, 3, 6, 12 mois ni « Offrir sans fin » : ils sont dans la fenêtre « Actif »', (await Promise.all(nomsDuree.map((n) => f.getByRole('button', { name: n, exact: true }).count()))).every((n) => n === 0) && !/Abonnement payé/.test(await f.innerText()))
    G.base.etat.appels.length = 0
    await f.getByRole('button', { name: 'Actif', exact: true }).click()
    const conf = g.getByRole('dialog', { name: /Activer « Le Palmier »/ })
    T('G2b Cliquer sur « Actif » ouvre une fenêtre avec 1, 3, 6, 12 mois et « Offrir sans fin », et rien n’est choisi d’avance', (await Promise.all(nomsDuree.map((n) => conf.getByRole('button', { name: n, exact: true }).count()))).every((n) => n === 1) && await conf.getByRole('button', { name: 'Activer', exact: true }).isDisabled())
    await conf.getByRole('button', { name: '3 mois', exact: true }).click()
    const tc = await conf.innerText()
    await g.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('.png', '-fenetre-actif.png') })
    T('G3 Avant d’activer : la date de fin est montrée, et on dit que les jours d’essai restants ne sont pas perdus', /jusqu’au/.test(tc) && /ne sont pas perdus/.test(tc) && /7 jours puis 3 jours/.test(tc), tc.replace(/\n+/g, ' | ').slice(0, 200))
    T('G4 Rien n’est envoyé avant la confirmation', G.base.etat.appels.filter((a) => a.nom === 'admin_activer_abonnement' || a.nom === 'admin_changer_statut').length === 0)
    await conf.getByRole('button', { name: 'Annuler' }).click()
    T('G5 Annuler ne change rien', G.base.etat.appels.filter((a) => a.nom === 'admin_activer_abonnement' || a.nom === 'admin_changer_statut').length === 0 && G.base.etat.bars[1].statut === 'essai')
    await f.getByRole('button', { name: 'Actif', exact: true }).click()
    await g.getByRole('dialog', { name: /Activer « Le Palmier »/ }).getByRole('button', { name: '3 mois', exact: true }).click()
    await g.locator('#adm-note').fill('15 000 FCFA, MoMo')
    await g.getByRole('dialog', { name: /Activer « Le Palmier »/ }).getByRole('button', { name: 'Activer', exact: true }).click(); await g.waitForTimeout(600)
    const act = G.base.etat.appels.find((a) => a.nom === 'admin_activer_abonnement')
    T('G6 La confirmation envoie le bar, 3 mois et la note', !!act && act.corps.p_bar === 'b2' && act.corps.p_mois === 3 && act.corps.p_note === '15 000 FCFA, MoMo', JSON.stringify(act?.corps))
    T('G7a Le statut porte la durée : « Actif · 3 mois » dans la liste et dans la fiche ; un bar actif sans durée connue reste « Actif »', /Actif · 3 mois/.test(await g.locator('[data-bar="Le Palmier"]').innerText()) && /Actif · 3 mois/.test(await f.innerText()) && !/Actif ·/.test(await g.locator('[data-bar="Chez Maman Adèle"]').innerText()))
    T('G7 La liste se met à jour : le bar est « Actif », la fiche montre « Abonnement jusqu’au … »', /Actif/.test(await g.locator('[data-bar="Le Palmier"]').innerText()) && /Abonnement/.test(await f.innerText()) && /jusqu’au/.test(await f.innerText()))
    // un bar déjà actif : « Actif » rouvre la fenêtre, pour renouveler
    await f.getByRole('button', { name: 'Actif', exact: true }).click()
    const renouv = g.getByRole('dialog', { name: /Activer « Le Palmier »/ })
    T('G7b Sur un bar déjà actif, « Actif » rouvre la fenêtre pour renouveler', await renouv.count() === 1)
    await renouv.getByRole('button', { name: 'Offrir sans fin' }).click()
    await renouv.getByRole('button', { name: 'Activer', exact: true }).click(); await g.waitForTimeout(600)
    T('G8a Offert sans fin : « Actif · à vie » dans la liste', /Actif · à vie/.test(await g.locator('[data-bar="Le Palmier"]').innerText()))
    T('G8 « Offrir sans fin » envoie 0 mois ; la fiche dit « sans date de fin »', G.base.etat.appels.some((a) => a.nom === 'admin_activer_abonnement' && a.corps.p_mois === 0) && /sans date de fin/.test(await f.innerText()))
    await g.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('.png', '-abonnement.png') })
    await G.ctx.close()
  }

  // ---------- Les doublons : un seul mois gratuit par personne ----------
  {
    const D = await nouvelle(true); const d = D.p
    D.base.etat.doublons = [
      { etablissement_id: 'b2', raisons: ['email', 'reseau'], lies: 1 },
      { etablissement_id: 'b3', raisons: ['nom'], lies: 1 },
    ]
    await seConnecter(d)
    await d.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    const ligne = (nom) => d.locator(`[data-bar="${nom}"]`)
    const pastilles = async (nom) => (await ligne(nom).locator('[data-doublon]').allInnerTexts()).join(' + ')
    T('F1 « Le Palmier » porte « Même e-mail » et « Même réseau » ; « Étoile du Nord » seulement « Même nom » ; « Chez Maman Adèle » rien',
      (await pastilles('Le Palmier')) === 'Même e-mail + Même réseau' && (await pastilles('Étoile du Nord')) === 'Même nom' && (await pastilles('Chez Maman Adèle')) === '', `${await pastilles('Le Palmier')} | ${await pastilles('Étoile du Nord')}`)
    T('F2 Le bouton « Doublons » ne compte que les signaux forts (e-mail, téléphone) : 1, pas 2', await d.getByRole('button', { name: /^Doublons · 1$/ }).count() === 1)
    await d.getByRole('button', { name: /^Doublons ·/ }).click()
    T('F3 Le filtre « Doublons » ne garde que Le Palmier', (await d.locator('[data-bar]').count()) === 1 && (await d.locator('[data-bar]').first().getAttribute('data-bar')) === 'Le Palmier')
    await d.getByRole('button', { name: 'Ouvrir Le Palmier' }).click()
    const f = d.getByRole('dialog', { name: 'Le Palmier' })
    T('F4 La fiche du bar montre aussi les ressemblances', (await f.locator('[data-doublon]').count()) === 2 && /Même e-mail/.test(await f.innerText()))
    T('F5 Aucune donnée personnelle des autres bars n’est affichée (juste la raison)', !/@x\.test.*@x\.test/.test(await f.innerText().then((x) => x.replace(/palmier@x\.test/, ''))))
    await d.screenshot({ path: (process.env.CAPTURE || 'admin-console.png').replace('.png', '-doublons.png') })
    await D.ctx.close()

    // si la base n'a pas (encore) la fonction, la console marche comme avant
    const P = await nouvelle(true); const e = P.p
    P.base.etat.doublonsEnPanne = true
    await seConnecter(e)
    await e.getByRole('heading', { name: 'Administration' }).waitFor({ timeout: 8000 }).catch(() => {})
    T('F6 Sans la fonction « admin_doublons », les 4 bars s’affichent quand même, sans erreur ni pastille', (await e.locator('[data-bar]').count()) === 4 && (await e.locator('[data-doublon]').count()) === 0 && await e.getByRole('alert').count() === 0)
    await P.ctx.close()
  }

  // ---------- Un promoteur de bar ----------
  const N = await nouvelle(false, { width: 414, height: 896 }); const q = N.p
  await seConnecter(q)
  await q.waitForTimeout(2500)
  T('B1 Un promoteur ne voit jamais la console', await q.getByRole('heading', { name: 'Administration' }).count() === 0 && !/Console plateforme/.test(await txt(q)))
  T('B2 Il reste dans l’app d’un bar (écran de compte ou de choix)', /Créer|Compte|bar/i.test(await txt(q)))
  const avant = N.base.etat.estFondateurAppels
  await q.reload(); await q.waitForTimeout(1500)
  T('B3 La vérification n’est faite qu’une fois par compte et par téléphone (pas de question à chaque ouverture)', avant === 1 && N.base.etat.estFondateurAppels === 1, `${avant}/${N.base.etat.estFondateurAppels}`)
  T('B4 Aucune fonction admin_ n’est appelée par un promoteur', N.base.etat.appels.length === 0)
  await N.ctx.close()

  T('C1 Aucune erreur JavaScript pendant tout le test', erreurs.length === 0, erreurs.slice(0, 2).join(' | '))
  await b.close()
  const ko = res.filter((r) => !r.ok).length
  console.log(`\nRÉSUMÉ ${res.length - ko} conformes / ${res.length}`)
  process.exit(ko ? 1 : 0)
})().catch((e) => { console.log('ECHEC test planté :', e.message); process.exit(1) })
