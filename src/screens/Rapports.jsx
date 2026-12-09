import { useMemo, useState } from 'react'
import { useEcranLarge } from '../ecranLarge.js'
import { useStore, joursArchive, chargesDuMois, moisDe } from '../store.jsx'
import { HISTORIQUE } from '../data'
import { Retour, Barres, Segment, Bouton, Feuille, Courbe } from '../components/ui.jsx'
import { fcfa, nombre, isoJour, libelleJour } from '../utils'
import { proposerFichier } from '../fichier.js'
import { CaissiersPeriode } from '../components/ParCaisse.jsx'

const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const MOIS_LONG = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const moisAvant = (cle) => { const [a, m] = cle.split('-').map(Number); const d = new Date(a, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

const somme = (l, k) => l.reduce((t, j) => t + j[k], 0)
const moy = (l, k) => (l.length ? Math.round(somme(l, k) / l.length) : 0)
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null)

// Un fichier que le comptable ouvre dans Excel (séparateur point-virgule, accents gardés)
function fabriquerCsv(jours, charges) {
  const lignes = [['Date', 'Ventes', 'Especes', 'Mobile Money', 'Cout des boissons', 'Depenses', 'Benefice', "Manque d'argent"]]
  for (const j of jours) lignes.push([j.date, j.vendu, j.vendu - j.momo, j.momo, j.cout, j.depenses, j.benefice, j.manque])
  lignes.push(['TOTAL', somme(jours, 'vendu'), somme(jours, 'vendu') - somme(jours, 'momo'), somme(jours, 'momo'), somme(jours, 'cout'), somme(jours, 'depenses'), somme(jours, 'benefice'), somme(jours, 'manque')])
  if (charges) {
    lignes.push([], ['CHARGES DU MOIS', 'Montant', 'Etat'])
    for (const l of charges.lignes) lignes.push([l.charge.nom, l.montant, l.paye ? 'paye' : l.partiel ? `partiel (reste ${l.reste})` : 'a payer'])
    lignes.push(['TOTAL CHARGES', charges.total])
    if (charges.imprevus.length) {
      lignes.push([], ['IMPREVUS DU MOIS', 'Montant'])
      for (const i of charges.imprevus) lignes.push([i.label, i.montant])
      lignes.push(['TOTAL IMPREVUS', charges.totalImprevus])
    }
    lignes.push(['RESULTAT APRES CHARGES', somme(jours, 'benefice') - charges.tout])
  }
  return '﻿' + lignes.map((l) => l.join(';')).join('\r\n')
}

function Exporter({ jours, nom, charges, onFermer }) {
  const { dispatch } = useStore()
  const total = (k) => somme(jours, k)
  const resume = [
    `BarPoint · Rapport : ${nom}`,
    `${jours.length} journée${jours.length > 1 ? 's' : ''}`,
    `Ventes : ${fcfa(total('vendu'))}`,
    `Coût des boissons : ${fcfa(total('cout'))}`,
    `Dépenses : ${fcfa(total('depenses'))}`,
    `Bénéfice : ${fcfa(total('benefice'))}`,
    `Manques d'argent : ${fcfa(total('manque'))}`,
    ...(charges ? [`Charges du mois : ${fcfa(charges.total)}${charges.reste > 0 ? ` (dont ${fcfa(charges.reste)} pas encore payés)` : ''}`, ...(charges.totalImprevus > 0 ? [`Imprévus du mois : ${fcfa(charges.totalImprevus)}`] : []), `Résultat après charges : ${fcfa(total('benefice') - charges.tout)}`] : []),
  ].join('\n')

  const telecharger = async () => {
    try {
      const r = await proposerFichier(`BarPoint-rapport-${nom.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, fabriquerCsv(jours, charges), 'text/csv;charset=utf-8')
      if (r === 'ok') dispatch({ type: 'TOAST', texte: 'Fichier prêt : ouvre-le avec Excel.', ton: 'ok' })
    } catch {
      dispatch({ type: 'TOAST', texte: "Le téléchargement n'a pas marché ici. Copie le résumé.", ton: 'erreur' })
    }
  }
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(resume)
      dispatch({ type: 'TOAST', texte: 'Résumé copié. Colle-le dans un message.', ton: 'ok' })
    } catch {
      dispatch({ type: 'TOAST', texte: 'Copie impossible ici. Recopie le texte ci-dessus.', ton: 'erreur' })
    }
  }
  return (
    <Feuille titre="Envoyer au comptable" onFermer={onFermer}>
      <pre className="whitespace-pre-wrap rounded-xl bg-black/25 p-3 text-lg leading-snug text-white/85">{resume}</pre>
      <Bouton brille className="mt-4" onClick={telecharger}>Télécharger le détail (Excel)</Bouton>
      <p className="mt-1 text-base text-white/55">Un tableau, une ligne par journée, avec les totaux en bas{charges ? ', puis les charges du mois et le résultat' : ''}.</p>
      <Bouton variante="neutre" className="mt-3" onClick={copier}>Copier le résumé</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

export default function Rapports({ allerA, retour }) {
  const { calc, etat } = useStore()
  const [periode, setPeriode] = useState('7j')
  const [tout, setTout] = useState(false)
  const [export_, setExport] = useState(false)
  const large = useEcranLarge()

  // toutes les journées, ce soir compris : la démo a un faux historique, le vrai bar a ses journées clôturées
  const aujourdhui = isoJour()
  const jours = useMemo(() => {
    const passees = etat.reel ? joursArchive(etat.archive) : HISTORIQUE
    // une fois clôturée, la journée est déjà dans l'archive : on ne la compte pas deux fois
    const ceSoir = etat.reel && etat.cloture ? [] : [
      { iso: aujourdhui, date: libelleJour(), vendu: calc.totalVendu, momo: calc.momoRecu, cout: calc.coutMarchandises, depenses: calc.totalDepenses, benefice: calc.benefice, manque: 0, enCours: !etat.cloture },
    ]
    return [
      ...passees.map((h) => ({ ...h, benefice: h.benefice ?? h.vendu - h.cout - h.depenses })),
      ...ceSoir,
    ]
  }, [etat.reel, etat.archive, etat.cloture, aujourdhui, calc.totalVendu, calc.momoRecu, calc.coutMarchandises, calc.totalDepenses, calc.benefice])

  // les deux derniers mois qui ont au moins 3 journées (sinon le dernier mois qu'on a)
  const mois = useMemo(() => {
    const nb = {}
    for (const j of jours) nb[j.iso.slice(0, 7)] = (nb[j.iso.slice(0, 7)] || 0) + 1
    const cles = Object.keys(nb).sort()
    const bons = cles.filter((c) => nb[c] >= 3)
    return (bons.length ? bons : cles.slice(-1)).slice(-2).reverse()
  }, [jours])
  const periodes = [['7j', '7 jours'], ['30j', '30 jours'], ...mois.map((c) => [`m:${c}`, cap(MOIS_LONG(c + '-01'))]), ['tout', 'Tout']]
  if (!periodes.some(([id]) => id === periode)) setPeriode('7j')

  const n = jours.length
  const duMois = (cle) => jours.filter((j) => j.iso.startsWith(cle))
  const cleMois = periode.startsWith('m:') ? periode.slice(2) : null
  const choisie = cleMois ? duMois(cleMois) : { '7j': jours.slice(Math.max(0, n - 7)), '30j': jours.slice(Math.max(0, n - 30)), tout: jours }[periode] || jours
  const avant = cleMois ? duMois(moisAvant(cleMois)) : { '7j': jours.slice(Math.max(0, n - 14), Math.max(0, n - 7)), '30j': jours.slice(Math.max(0, n - 60), Math.max(0, n - 30)), tout: [] }[periode] || []
  const nomPeriode = cleMois ? MOIS_LONG(cleMois + '-01') : { '7j': 'les 7 derniers jours', '30j': 'les 30 derniers jours', tout: 'tout ce que BarPoint a gardé' }[periode]

  const ventes = somme(choisie, 'vendu')
  const benefice = somme(choisie, 'benefice')
  const moyenne = moy(choisie, 'vendu')
  const evolution = avant.length ? pct(moyenne, moy(avant, 'vendu')) : null
  const meilleure = choisie.reduce((m, j) => (j.vendu > m.vendu ? j : m), choisie[0])
  const manques = somme(choisie, 'manque')
  const nbManques = choisie.filter((j) => j.manque > 0).length
  const momo = somme(choisie, 'momo')
  const pctMomo = ventes > 0 ? Math.round((momo / ventes) * 100) : 0
  const marge = ventes > 0 ? Math.round((benefice / ventes) * 100) : 0
  // le résultat d'un MOIS : les journées moins les charges du mois (loyer, électricité...). Pas pour 7 ou 30 jours.
  const chargesMois = cleMois ? chargesDuMois(etat, cleMois) : null
  const avecCharges = chargesMois && (chargesMois.lignes.length > 0 || chargesMois.imprevus.length > 0) ? chargesMois : null

  // graphique : une barre par journée jusqu'à 8 journées, sinon une barre par semaine
  const donnees = useMemo(() => {
    if (choisie.length <= 8) return choisie.map((j) => ({ l: j.date.slice(0, 3), v: j.vendu }))
    const semaines = []
    for (const j of choisie) {
      const [a, m, d] = j.iso.split('-').map(Number)
      const dt = new Date(a, m - 1, d)
      const lundi = new Date(a, m - 1, d - ((dt.getDay() + 6) % 7))
      const cle = `${lundi.getDate()}/${lundi.getMonth() + 1}`
      const s = semaines.find((x) => x.l === cle)
      if (s) { s.v += j.vendu; s.nb += 1 }
      else semaines.push({ l: cle, v: j.vendu, nb: 1 })
    }
    return semaines
  }, [choisie])
  const parSemaine = choisie.length > 8
  const derniereIncomplete = parSemaine && donnees[donnees.length - 1].nb < 7

  // quel jour de la semaine rapporte le plus
  const parJour = JOURS_SEMAINE.map((nom, i) => {
    const jj = choisie.filter((j) => { const [a, m, d] = j.iso.split('-').map(Number); return (new Date(a, m - 1, d).getDay() + 6) % 7 === i })
    return { l: nom, v: moy(jj, 'vendu'), nb: jj.length }
  })
  const meilleurJour = parJour.reduce((m, j) => (j.v > m.v ? j : m), parJour[0])
  const afficherJours = choisie.length >= 14

  const liste = [...choisie].reverse()
  const visibles = tout ? liste : liste.slice(0, 10)

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre lg:px-8 lg:pt-0">
      <div className="lg:pt-1"><Retour onClick={() => allerA(retour || 'menu')} label={retour === 'accueil' ? 'Accueil' : 'Menu'} /></div>
      <div className="entre-doux text-base font-semibold uppercase tracking-[0.16em] text-braise">Ton bar en chiffres</div>
      <h1 className="entre-doux text-[26px] font-bold leading-tight tracking-tight">Rapports</h1>
      <p className="mb-4 mt-1.5 text-lg text-white/65">{etat.reel ? 'Tes journées clôturées, et la journée en cours.' : 'Tes ventes et ton bénéfice sur plusieurs journées (fausses données).'}</p>

      {etat.reel && etat.archive.length === 0 && <p className="mb-3 rounded-xl border border-braise/40 bg-braise/10 p-3 text-lg">Ton historique se remplit à chaque point, quand tu clôtures dans Le Point. Pour l'instant, il n'y a que la journée en cours.</p>}
      <div className="lg:max-w-xl"><Segment options={periodes} valeur={periode} onChange={(p) => { setPeriode(p); setTout(false) }} /></div>

      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-5">
      <div>

      <div className="carte-argent entre-doux relative overflow-hidden p-5">
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-argent/20 blur-3xl" />
        <div className="relative text-base font-semibold uppercase tracking-[0.14em] text-white/65">Bénéfice sur {nomPeriode}</div>
        <div className="chiffres degrade-argent relative text-[40px] font-bold leading-[1.02]">{fcfa(benefice)}</div>
        {evolution !== null && (
          <span className={`relative mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-base font-bold ${evolution >= 0 ? 'bg-argent/15 text-argent' : 'bg-alerte/15 text-[#ff7b7b]'}`}>
            {evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} % <span className="font-medium text-white/55">ventes moyennes {cleMois ? 'vs mois d’avant' : 'vs avant'}</span>
          </span>
        )}
        <div className="relative"><Courbe donnees={donnees} /></div>
        <div className="relative mt-7 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-lg">
          <div><div className="text-base text-white/60">Ventes</div><div className="chiffres text-xl font-bold">{fcfa(ventes)}</div></div>
          <div><div className="text-base text-white/60">Il te reste sur 100 FCFA vendus</div><div className="chiffres text-xl font-bold text-argent">{marge} FCFA</div></div>
        </div>
      </div>

      <div className="cascade mt-3 grid grid-cols-2 gap-2.5">
        <div className="carte bord !rounded-2xl p-3.5 pl-4" style={{ '--bord': '#ff7a00' }}>
          <div className="text-base text-white/60">Moyenne par journée</div>
          <div className="chiffres text-xl font-bold leading-tight">{fcfa(moyenne)}</div>
          {evolution !== null ? (
            <div className={`text-base font-semibold ${evolution >= 0 ? 'text-argent' : 'text-[#ff7b7b]'}`}>{evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} % {cleMois ? 'par rapport au mois d’avant' : 'par rapport à avant'}</div>
          ) : (
            <div className="text-base text-white/45">{avant.length === 0 && periode !== '7j' && periode !== '30j' ? 'Rien à comparer avant' : ' '}</div>
          )}
        </div>
        <div className="carte bord !rounded-2xl p-3.5 pl-4" style={{ '--bord': '#22c55e' }}>
          <div className="text-base text-white/60">Meilleure journée</div>
          <div className="chiffres text-xl font-bold leading-tight text-argent">{fcfa(meilleure.vendu)}</div>
          <div className="text-base text-white/55">{meilleure.date}</div>
        </div>
        <div className="carte bord !rounded-2xl p-3.5 pl-4" style={{ '--bord': manques > 0 ? '#ef4444' : '#22c55e' }}>
          <div className="text-base text-white/60">Manques d'argent</div>
          <div className={`chiffres text-xl font-bold leading-tight ${manques > 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{fcfa(manques)}</div>
          <div className="text-base text-white/55">{nbManques === 0 ? 'Aucun' : `Sur ${nbManques} journée${nbManques > 1 ? 's' : ''}`}</div>
        </div>
        <div className="carte bord !rounded-2xl p-3.5 pl-4" style={{ '--bord': '#4ade80' }}>
          <div className="text-base text-white/60">Mobile Money</div>
          <div className="chiffres text-xl font-bold leading-tight">{pctMomo} %</div>
          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-braise/70" role="img" aria-label={`${pctMomo} % en Mobile Money, ${100 - pctMomo} % en espèces`}><div className="h-full rounded-full bg-argent" style={{ width: `${pctMomo}%` }} /></div>
          <div className="mt-1 text-base text-white/55">{fcfa(momo)} · le reste en espèces</div>
        </div>
      </div>

      {cleMois && (
        <div className="carte entre-doux mt-3 p-4" data-testid="resultat-mois">
          <div className="mb-2 flex items-center gap-2 text-lg font-semibold text-white/80"><span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />Résultat de {MOIS_LONG(cleMois + '-01')} après charges</div>
          {avecCharges ? (
            <>
              <div className="flex items-baseline justify-between gap-2 py-1 text-lg"><span className="text-white/70">Bénéfice des journées</span><span className="chiffres font-bold">{fcfa(benefice)}</span></div>
              {avecCharges.lignes.length > 0 && <div className="flex items-baseline justify-between gap-2 py-1 text-lg"><span className="text-white/70">Charges du mois</span><span className="chiffres font-bold text-[#ff7b7b]">− {fcfa(avecCharges.total)}</span></div>}
              {avecCharges.reste > 0 && <div className="text-base text-white/55">dont {fcfa(avecCharges.reste)} pas encore payés (montant habituel ou estimé)</div>}
              {avecCharges.totalImprevus > 0 && <div className="flex items-baseline justify-between gap-2 py-1 text-lg"><span className="text-white/70">Imprévus du mois</span><span className="chiffres font-bold text-[#ff7b7b]">− {fcfa(avecCharges.totalImprevus)}</span></div>}
              <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-white/15 pt-2">
                <span className="text-lg font-semibold">Résultat</span>
                <span className={`chiffres text-2xl font-bold ${benefice - avecCharges.tout >= 0 ? 'text-argent' : 'text-[#ff7b7b]'}`} data-testid="resultat-chiffre">{fcfa(benefice - avecCharges.tout)}</span>
              </div>
              {cleMois === moisDe(Date.now()) && <div className="mt-1 text-base text-white/55">Le mois n'est pas fini : le résultat bouge encore.</div>}
              <button onClick={() => allerA('charges')} className="mt-2 text-lg font-semibold text-braise">Voir les charges et imprévus ›</button>
            </>
          ) : (
            <>
              <p className="text-lg text-white/70">Ajoute ton loyer, l'électricité, l'eau, internet et tes imprévus : tu verras ici ce qu'il te reste vraiment à la fin du mois.</p>
              <button onClick={() => allerA('charges')} className="mt-2 text-lg font-semibold text-braise">Ajouter mes charges ›</button>
            </>
          )}
        </div>
      )}

      </div>
      <div className="lg:-mt-3">
      <div className="carte mt-3 p-4">
        <div className="mb-1 flex items-center gap-2 text-lg font-semibold text-white/80"><span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />{parSemaine ? 'Ventes par semaine (début de semaine)' : 'Ventes par journée'}</div>
        <Barres donnees={donnees} formater={(v) => `${Math.round(v / 1000)}k`} />
        {derniereIncomplete && <div className="mt-1 text-base text-white/55">La dernière semaine n'est pas finie : sa barre est plus courte.</div>}
      </div>

      {afficherJours && (
        <div className="carte mt-3 p-4">
          <div className="mb-1 flex items-center gap-2 text-lg font-semibold text-white/80"><span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />Quel jour rapporte le plus ? <b className="text-braise">{meilleurJour.l}</b></div>
          <Barres donnees={parJour} formater={(v) => `${Math.round(v / 1000)}k`} dernierMisEnAvant={false} />
          <div className="mt-1 text-base text-white/55">Moyenne par journée, selon le jour de la semaine.</div>
        </div>
      )}

      </div>
      </div>

      {etat.reel && <CaissiersPeriode nomPeriode={nomPeriode} soirees={(etat.soirees || []).filter((x) => choisie.some((j) => j.iso === x.iso))} />}

      <Bouton brille className="mt-4 lg:max-w-xs" onClick={() => setExport(true)}>Envoyer au comptable</Bouton>

      <h2 className="mb-2 mt-6 flex items-center gap-2 text-2xl font-bold tracking-tight"><span aria-hidden="true" className="h-5 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />Journée par journée</h2>
      {large ? (
        <div className="carte !rounded-2xl" data-testid="tableau-soirees">
          <table className="w-full text-lg">
            <thead>
              <tr className="border-b border-white/10 text-left text-sm uppercase tracking-wider text-white/55">
                <th className="sticky top-0 z-10 rounded-tl-2xl bg-[#1d1d1d] px-3 py-2 font-semibold">Journée</th>
                {['Ventes', 'Espèces', 'Mobile Money', 'Boissons', 'Dépenses', 'Bénéfice', 'Manque'].map((t) => <th key={t} className="sticky top-0 z-10 bg-[#1d1d1d] px-3 py-2 text-right font-semibold last:rounded-tr-2xl">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {liste.map((j) => (
                <tr key={`${j.iso}-${j.enCours ? 'ce-soir' : 'passee'}`} className={`border-b border-white/5 transition hover:bg-white/[0.04] ${j.enCours ? 'bg-braise/10' : ''}`}>
                  <td className="px-3 py-2 font-semibold">{j.date}{j.enCours ? ' (en cours)' : ''}{j.corrigee && <span className="ml-2 rounded-md border border-braise/50 bg-braise/10 px-1.5 py-0.5 align-middle text-sm font-bold uppercase tracking-wider text-braise">Corrigé</span>}</td>
                  <td className="chiffres px-3 py-2 text-right font-bold">{nombre(j.vendu)}</td>
                  <td className="chiffres px-3 py-2 text-right">{nombre(j.vendu - j.momo)}</td>
                  <td className="chiffres px-3 py-2 text-right">{nombre(j.momo)}</td>
                  <td className="chiffres px-3 py-2 text-right text-white/75">{nombre(j.cout)}</td>
                  <td className="chiffres px-3 py-2 text-right text-white/75">{nombre(j.depenses)}</td>
                  <td className="chiffres px-3 py-2 text-right font-bold text-argent">{nombre(j.benefice)}</td>
                  <td className={`chiffres px-3 py-2 text-right ${j.enCours ? 'text-white/45' : j.manque > 0 ? 'font-semibold text-[#ff7b7b]' : 'text-argent'}`}>{j.enCours ? 'à la clôture' : j.manque > 0 ? nombre(j.manque) : '✓'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold [&>td]:sticky [&>td]:bottom-0 [&>td]:bg-[#262626]">
                <td className="px-3 py-2">Total ({choisie.length})</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(ventes)}</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(ventes - momo)}</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(momo)}</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(somme(choisie, 'cout'))}</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(somme(choisie, 'depenses'))}</td>
                <td className="chiffres px-3 py-2 text-right text-argent">{nombre(benefice)}</td>
                <td className="chiffres px-3 py-2 text-right">{nombre(manques)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <>
      <div className="cascade flex flex-col gap-2.5">
        {visibles.map((j) => (
          <div key={`${j.iso}-${j.enCours ? 'ce-soir' : 'passee'}`} className={`carte bord !rounded-2xl p-3 pl-4 ${j.enCours ? '!border-braise/60' : ''}`} style={{ '--bord': j.enCours ? '#ff7a00' : j.manque > 0 ? '#ef4444' : '#22c55e' }}>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold">{j.date}{j.enCours ? ' (en cours)' : ''}{j.corrigee && <span className="ml-2 rounded-md border border-braise/50 bg-braise/10 px-1.5 py-0.5 align-middle text-sm font-bold uppercase tracking-wider text-braise">Corrigé après clôture</span>}</span>
              <span className="chiffres text-xl font-bold">{fcfa(j.vendu)}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 text-lg text-white/65">
              <span>Boissons : {nombre(j.cout)}</span>
              <span>Dépenses : {nombre(j.depenses)}</span>
              <span>Bénéfice : <b className="text-argent">{nombre(j.benefice)}</b></span>
            </div>
            {j.enCours ? (
              <div className="text-lg text-white/65">Journée en cours : le manque d'argent se calcule à la clôture.</div>
            ) : (
              <div className={`text-lg ${j.manque > 0 ? 'font-semibold text-[#ff7b7b]' : 'text-argent'}`}>{j.manque > 0 ? `Manque d'argent : ${fcfa(j.manque)}` : '✓ Aucun manque'}</div>
            )}
          </div>
        ))}
      </div>
      {liste.length > 10 && (
        <button onClick={() => setTout(!tout)} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">{tout ? 'Voir moins' : `Voir les ${liste.length} journées`}</button>
      )}
        </>
      )}
      {etat.reel && <button onClick={() => allerA('historique')} className="mt-3 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Voir le détail de chaque journée et les corrections ›</button>}
      <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg text-white/65">Le bénéfice ici = ventes − coût des boissons − dépenses. Les salaires du personnel ne sont pas retirés.</p>

      {export_ && <Exporter jours={choisie} charges={chargesMois} nom={nomPeriode.replace('les ', '').replace('tout ce que BarPoint a gardé', 'tout')} onFermer={() => setExport(false)} />}
    </div>
  )
}
