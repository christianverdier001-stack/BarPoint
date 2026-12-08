// Tirage aléatoire : 400 gestes variés (ventes, annulations, caisse, personnel, stock, clôtures, corrections, nouvelles journées)
// et, après CHAQUE geste, on vérifie des règles qui ne doivent jamais être cassées.
import * as M from './store.bundle.mjs'
const { reducteur: R, etatVide, calculer } = M
import { createHash } from 'node:crypto'
export function jouer(seedDepart, { trace = null, nom = 'Fuzz' } = {}) {
  let seed = seedDepart
  // en mode base, les identifiants des gestes sont de vrais UUID (stables : seed + numéro), comme dans l'application
  const idOp = (n) => { if (!trace) return `f${n}`; const h = createHash('sha1').update(`${seedDepart}-${n}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const pick = (a) => a[Math.floor(rnd() * a.length)]
  const PAY = ['especes', 'mtn', 'moov', 'ardoise']
  let N = 0
  const LE0 = Date.UTC(2026, 11, 1, 20, 0)
  const note = (avant, act, apres) => {
    if (!trace) return
    const op = M.versOperation(avant, apres, act)
    if (op) return trace.push({ op, attendu: 'accepte', cloture: !!apres.cloture, correction: !!apres.correction, type: act.type })
    // refus dû au gel : la base doit refuser aussi, avec la même raison
    const gelAttendu = avant.cloture && M.estGarde(act.type) && (M.GEL_TOTAL.has(act.type) || ((M.GELEES.has(act.type) || M.toucheLeTiroir(act)) && !avant.correction))
    if (gelAttendu && !(apres !== avant && M.achange(avant, apres))) trace.push({ op: M.versOperation(avant, apres, act, { forcer: true }), attendu: 'soiree_cloturee', cloture: !!apres.cloture, correction: !!apres.correction, type: act.type })
  }
  const go = (e, a) => { N++; const act = { heure: '2' + (N % 4) + ':00', opId: idOp(N), le: LE0 + N * 60000, ...a }; const ap = R(e, act); note(e, act, ap); return ap }
  const jeu = (e) => JSON.stringify({ ...e, toast: null, seqToast: 0, succes: null, attention: 0 })

  const FIGE = (e) => JSON.stringify([e.journal, e.ventes, e.depenses, e.momo, e.caisse, e.ardoise.filter((l) => l.ceSoir), e.momoControle])
  function inv(e, ctx) {
    const errs = []
    const c = calculer(e)
    // I12 : pas de stock, pas de vente. Le stock d'un produit suivi ne passe jamais sous zéro.
    for (const p of e.produits.filter((x) => x.stockId)) { const r = M.resteDe(e, p.id); if (r < 0) errs.push(`I12 stock négatif : ${p.nom} = ${r}`) }
    for (const s of e.serveurs) {
      const v = e.ventes[s.id]
      const tks = e.journal.filter((j) => j.serveurId === s.id)
      const payees = tks.filter((j) => j.statut === 'payee').reduce((t, j) => t + j.total, 0)
      const somme = v.espece + v.momo + (v.ardoise || 0)
      if (somme !== payees) errs.push(`I1 ${s.nom}: espece+momo+ardoise=${somme} ≠ tickets payés=${payees}`)
      for (const pid of Object.keys({ ...v.qte })) {
        const att = tks.filter((j) => j.statut !== 'annulee').reduce((t, j) => t + (j.lignes[pid] || 0), 0)
        if ((v.qte[pid] || 0) !== att) errs.push(`I2 ${s.nom}/${pid}: qte=${v.qte[pid]} ≠ lignes des tickets=${att}`)
      }
      if (v.espece < 0 || v.momo < 0 || (v.ardoise || 0) < 0) errs.push(`I3 ${s.nom}: compteur négatif (${v.espece}/${v.momo}/${v.ardoise})`)
      const rem = v.remises.filter((r) => !r.annulee).reduce((t, r) => t + r.montant, 0)
      if (rem !== v.remis) errs.push(`I3b ${s.nom}: remis=${v.remis} ≠ somme des remises non annulées=${rem}`)
    }
    // une dette négative = un avoir, et il n'existe que si une vente d'ardoise a été annulée
    for (const cl of e.clients) { const du = M.duClient(e, cl.id); if (du < 0 && !e.ardoise.some((l) => l.clientId === cl.id && l.type === 'annulation')) errs.push(`I4 client ${cl.nom}: dette négative ${du} sans vente annulée`) }
    const unique = (nom, liste) => { const ids = liste.map((x) => x.id); if (new Set(ids).size !== ids.length) errs.push(`I5 ${nom}: identifiants en double`) }
    unique('journal', e.journal); unique('dépenses', e.depenses); unique('caisse', e.caisse.mouvements); unique('ardoise', e.ardoise); unique('momo', e.momo); unique('mouvements', e.mouvements); unique('traces', e.traces)
    // aucune suppression : ce qui a été vu dans la journée est toujours là
    for (const [k, liste] of [['journal', e.journal], ['dépenses', e.depenses], ['caisse', e.caisse.mouvements], ['momo', e.momo], ['mouvements', e.mouvements]]) {
      const ids = new Set(liste.map((x) => x.id))
      for (const id of ctx.vus[k] || []) if (!ids.has(id)) errs.push(`I6 ${k}: « ${id} » a disparu`)
      ctx.vus[k] = new Set([...(ctx.vus[k] || []), ...ids])
    }
    const ardIds = new Set(e.ardoise.map((x) => x.id)); for (const id of ctx.vus.ardoise || []) if (!ardIds.has(id)) errs.push(`I6 ardoise: « ${id} » a disparu`); ctx.vus.ardoise = new Set([...(ctx.vus.ardoise || []), ...ardIds])
    const nbTraces = e.traces.length; if (nbTraces < ctx.nbTraces) errs.push('I6 traces: le journal des traces a rétréci'); ctx.nbTraces = nbTraces
    // liens avec la caisse : aucune moitié orpheline
    for (const m of e.caisse.mouvements) {
      if (!m.lien) continue
      const l = m.lien
      if (l.kind === 'personnel') { const x = e.personnel[l.id]?.mouvements.find((p) => p.id === l.mvtId); if (!x || !!x.annulee !== !!m.annulee) errs.push(`I7 sortie de caisse ${m.id} et avance ${l.mvtId} ne sont pas dans le même état`) }
      if (l.kind === 'ardoise') { const x = e.ardoise.find((p) => p.id === l.id); if (!x || !!x.annulee !== !!m.annulee) errs.push(`I7 mouvement ${m.id} et ligne d'ardoise ${l.id} ne sont pas dans le même état`) }
      if (l.kind === 'facture') { const x = e.factures.find((f) => f.id === l.id)?.paiements.find((p) => p.id === l.payId); if (!x || !!x.annulee !== !!m.annulee) errs.push(`I7 mouvement ${m.id} et paiement de facture ${l.payId} ne sont pas dans le même état`) }
    }
    // le calcul : un seul endroit, cohérent
    const dep = e.depenses.filter((d) => !d.annulee).reduce((t, d) => t + d.montant, 0)
    if (c.totalDepenses !== dep) errs.push(`I13 totalDépenses=${c.totalDepenses} ≠ somme=${dep}`)
    // journée clôturée : les chiffres en direct = la journée gardée = l'archive
    if (e.reel && e.cloture && !e.correction && e.soireeId) {
      const s = e.soirees.find((x) => x.id === e.soireeId)
      if (!s) errs.push('I11 journée clôturée introuvable')
      else {
        if (s.bilan.benefice !== c.benefice || s.bilan.vendu !== c.totalVendu || s.bilan.depenses !== c.totalDepenses) errs.push(`I11 journée gardée (bénéfice ${s.bilan.benefice}) ≠ chiffres en direct (${c.benefice})`)
        const l = e.archive.find((x) => x.soireeId === s.id)
        if (!l || l.benefice !== s.bilan.benefice || l.depenses !== s.bilan.depenses || l.manque !== s.bilan.manque) errs.push('I11 archive ≠ journée gardée')
      }
    }
    return errs
  }
  let e = etatVide(nom)
  for (const n of ['Jean', 'Mariam', 'Koffi']) e = go(e, { type: 'AJOUTER_SERVEUR', nom: n, role: 'serveur' })
  e = go(e, { type: 'CAISSE_FOND', montant: 100000 })
  e = go(e, { type: 'AJOUTER_CASIERS', id: 'beninoise', casiers: 6 })
  e = go(e, { type: 'AJOUTER_CASIERS', id: 'castel', casiers: 6 })
  e = go(e, { type: 'FOURNISSEUR_SAUVER', fournisseur: { nom: 'Brasserie', tel: '' } })
  e = go(e, { type: 'FACTURE_AJOUTER', fournisseurId: e.fournisseurs[0].id, montant: 50000 })
  const log = []
  const first = {}
  const ctx = { vus: {}, nbTraces: 0 }
  const MOTIFS = ['Erreur de saisie', 'Client parti', 'Doublon']
  let nbRefus = 0, nbCloture = 0, nbCorr = 0, nbAvoir = 0, nbCascade = 0
  for (let i = 0; i < 400; i++) {
    const r = rnd(); let a
    const ouvertes = e.journal.filter((j) => j.statut === 'ouverte'), payees = e.journal.filter((j) => j.statut === 'payee')
    const cl = e.clients.filter((c) => !c.supprime)
    const caisseVive = e.caisse.mouvements.filter((m) => !m.annulee)
    if (e.cloture && !e.correction) {
      // la journée est figée : on essaie tout ce qui devrait être refusé, puis on ouvre une correction ou on repart
      const q = rnd()
      if (q < .35) a = [{ type: 'CORRECTION_OUVRIR', motif: pick(MOTIFS) }]
      else if (q < .6) a = [{ type: 'NOUVELLE_JOURNEE', fond: 20000 + Math.floor(rnd() * 5) * 1000 }]
      else a = [pick([{ type: 'AJOUTER_DEPENSE', label: 'x', montant: 700 }, { type: 'REMISE', id: pick(e.serveurs).id, montant: 500 }, { type: 'CAISSE_MOUVEMENT', sens: 'sortie', montant: 900, motif: 'x' }, { type: 'PERSONNEL_MVT', id: pick(e.serveurs).id, mvt: 'avance', montant: 800, motif: 'Avance', source: 'tiroir' }, { type: 'ARDOISE_PAYER', clientId: cl[0]?.id, montant: 300, moyen: 'especes' }, { type: 'MOMO_STATUT', id: e.momo[0]?.id, statut: 'recu' }, { type: 'FIN_SERVICE', id: pick(e.serveurs).id }])]
    } else if (e.correction) {
      const q = rnd()
      if (q < .45) a = [{ type: 'CORRECTION_FERMER' }]
      else if (q < .7) a = [{ type: 'AJOUTER_DEPENSE', label: 'Oubli', montant: 500 * (1 + Math.floor(rnd() * 5)) }]
      else if (q < .85) a = [{ type: 'REMISE', id: pick(e.serveurs).id, montant: 500 }]
      else a = [{ type: 'ANNULER_VENTE', id: payees.length ? pick(payees).id : 'x', motif: pick(MOTIFS) }]
    } else if (r < .24) { const s = pick(e.serveurs); const lignes = {}; for (const p of ['beninoise', 'castel', 'poisson']) if (rnd() < .6) lignes[p] = 1 + Math.floor(rnd() * 4)
      a = [{ type: 'CHOISIR_SERVEUR', id: s.id }, ...Object.entries(lignes).map(([id, qte]) => ({ type: 'SET_QTE', id, qte })), { type: 'PRISE' }] }
    else if (r < .42 && ouvertes.length) { const t = pick(ouvertes); const ret = rnd() < .3 ? { [Object.keys(t.lignes)[0]]: 1 } : {}
      a = [{ type: 'ENCAISSER_COMMANDE', id: t.id, paiementId: pick(PAY), retours: ret, nouveauClient: 'Client' + Math.floor(rnd() * 3), reference: rnd() < .5 ? 'R' + i : '' }] }
    else if (r < .47 && ouvertes.length) a = [{ type: 'ANNULER_COMMANDE', id: pick(ouvertes).id }]
    else if (r < .51 && ouvertes.length) { const t = pick(ouvertes); a = [{ type: 'RETOUR_COMMANDE', id: t.id, retours: { [Object.keys(t.lignes)[0]]: 1 } }] }
    else if (r < .58 && payees.length) a = [{ type: 'ANNULER_VENTE', id: pick(payees).id, motif: rnd() < .9 ? pick(MOTIFS) : '' }]
    else if (r < .63 && e.momo.length) a = [{ type: 'MOMO_STATUT', id: pick(e.momo).id, statut: pick(['recu', 'introuvable', 'attendu']) }]
    else if (r < .67) a = [{ type: 'REMISE', id: pick(e.serveurs).id, montant: 500 * (1 + Math.floor(rnd() * 8)) }]
    else if (r < .70) a = [{ type: 'ANNULER_REMISE', id: pick(e.serveurs).id, motif: pick(MOTIFS) }]
    else if (r < .73 && cl.length) a = [{ type: 'ARDOISE_PAYER', clientId: pick(cl).id, montant: 500 * (1 + Math.floor(rnd() * 6)), moyen: pick(['especes', 'mtn']) }]
    else if (r < .75 && cl.some((c) => M.duClient(e, c.id) < 0)) a = [{ type: 'ARDOISE_AVOIR_SOLDER', clientId: cl.find((c) => M.duClient(e, c.id) < 0).id, mode: pick(['rembourse', 'consomme']) }]
    else if (r < .77) a = [{ type: 'FIN_SERVICE', id: pick(e.serveurs).id }]
    else if (r < .78) a = [{ type: 'ROUVRIR_SERVICE', id: pick(e.serveurs).id }]
    else if (r < .81) a = [{ type: 'AJOUTER_DEPENSE', label: 'Dépense ' + i, montant: 500 * (1 + Math.floor(rnd() * 8)), caisse: rnd() < .7 }]
    else if (r < .83 && e.depenses.length) a = [{ type: 'SUPPRIMER_DEPENSE', id: pick(e.depenses).id, motif: pick(MOTIFS) }]
    else if (r < .86) a = [{ type: 'CAISSE_MOUVEMENT', sens: pick(['sortie', 'apport']), montant: 500 * (1 + Math.floor(rnd() * 6)), motif: 'Divers' }]
    else if (r < .88 && caisseVive.length) a = [{ type: 'CAISSE_ANNULER', id: pick(caisseVive).id, motif: pick(MOTIFS) }]
    else if (r < .91) a = [{ type: 'PERSONNEL_MVT', id: pick(e.serveurs).id, mvt: pick(['avance', 'retenue', 'paiement']), montant: 500 * (1 + Math.floor(rnd() * 6)), motif: 'Avance', source: pick(['tiroir', 'autre']) }]
    else if (r < .93) { const s = pick(e.serveurs); const m = e.personnel[s.id].mouvements.filter((x) => !x.annulee); if (m.length) a = [{ type: 'PERSONNEL_ANNULER', id: s.id, mvtId: pick(m).id, motif: pick(MOTIFS) }] }
    else if (r < .94 && e.factures.length) a = [{ type: 'FACTURE_PAYER', id: e.factures[0].id, montant: 1000 * (1 + Math.floor(rnd() * 5)), source: pick(['tiroir', 'autre']) }]
    else if (r < .96) a = [{ type: 'STOCK_COMPTER', id: pick(['beninoise', 'castel']), compte: Math.floor(rnd() * 40) }]
    else if (r < .975) { const o = Object.entries(e.inventaire?.lignes || {}).find(([, l]) => l.statut === 'ouvert'); if (o) a = [{ type: 'STOCK_ECART_REGLER', id: o[0], decision: pick(['corriger', 'garder']), motif: rnd() < .7 ? 'Vérifié' : '' }] }
    else if (r < .99) a = [{ type: 'AJOUTER_CASIERS', id: pick(['beninoise', 'castel']), casiers: 1 + Math.floor(rnd() * 3) }]
    else a = [{ type: 'CLOTURER' }]
    if (!a) continue
    for (const x of a) {
      const avant = e
      const act = { heure: '2' + (N % 4) + ':00', opId: idOp(++N), le: LE0 + N * 60000, ...x }
      if (x.type === 'AJOUTER_SERVEUR') continue
      const apres = R(avant, act)
      note(avant, act, apres)
      // déterminisme : le même geste sur le même état donne exactement le même résultat
      if (jeu(R(avant, act)) !== jeu(apres)) { const k = 'I9'; if (!first[k]) first[k] = { msg: `I9 ${x.type} n’est pas déterministe`, etape: i, apres: log.slice(-6).join(' > ') } }
      // rejeu : le même geste (même identifiant) reçu une 2e fois ne change rien
      if (!['SET_QTE', 'CHOISIR_SERVEUR', 'TOAST', 'MOMO_CONTROLE'].includes(x.type) && jeu(R(apres, act)) !== jeu(apres)) { const k = 'I8'; if (!first[k]) first[k] = { msg: `I8 ${x.type} rejoué avec le même identifiant a changé l’état`, etape: i, apres: log.slice(-6).join(' > ') } }
      // journée figée : aucun chiffre de la journée ne bouge, sauf par une correction ouverte
      if (avant.cloture && !avant.correction && !['CORRECTION_OUVRIR', 'NOUVELLE_JOURNEE'].includes(x.type) && FIGE(avant) !== FIGE(apres)) { const k = 'I10'; if (!first[k]) first[k] = { msg: `I10 ${x.type} a modifié une journée clôturée`, etape: i, apres: log.slice(-6).join(' > ') } }
      if (apres.toast?.ton === 'erreur' && apres.toast !== avant.toast) nbRefus++
      if (x.type === 'CLOTURER' && apres.cloture && !avant.cloture) nbCloture++
      if (x.type === 'CORRECTION_FERMER' && apres.soirees.some((s) => s.corrigee)) nbCorr++
      if (x.type === 'ANNULER_VENTE' && apres.ardoise.some((l) => l.type === 'annulation') && !avant.ardoise.some((l) => l.type === 'annulation')) nbAvoir++
      if (x.type === 'CAISSE_ANNULER' && apres.caisse.mouvements.some((m) => m.lien && m.annulee) && !avant.caisse.mouvements.some((m) => m.lien && m.annulee)) nbCascade++
      if (x.type === 'NOUVELLE_JOURNEE') ctx.vus = {}
      e = apres; log.push(x.type)
    }
    for (const m of inv(e, ctx)) { const k = m.split(' ')[0]; if (!first[k]) first[k] = { msg: m, etape: i, apres: log.slice(-6).join(' > ') } }
  }
  console.log('seed', seedDepart, '| gestes', log.length, '| refus', nbRefus, '| clôtures', nbCloture, '| corrections', nbCorr, '| ventes d’ardoise annulées', nbAvoir, '| annulations liées à la caisse', nbCascade, '| journées gardées', e.soirees.length, '| traces', e.traces.length, '| violations distinctes:', Object.keys(first).length)
  for (const [k, v] of Object.entries(first)) console.log(' ', k, 'à l’étape', v.etape, '|', v.msg, '| derniers gestes:', v.apres)
  if (process.env.HASH) console.log('HASH', createHash('sha256').update(jeu(e)).digest('hex').slice(0, 16))
  return { e, trace }
}
if (process.argv[1] && /(^|\/)fuzz\.mjs$/.test(process.argv[1])) jouer(+process.argv[2] || 1)
