import { useEffect, useMemo, useState } from 'react'
import { useStore, joursArchive } from '../store.jsx'
import { HISTORIQUE } from '../data'
import { Retour, Barres, Segment, Bouton, Feuille } from '../components/ui.jsx'
import { fcfa, nombre, isoJour, libelleJour } from '../utils'
import { proposerFichier } from '../fichier.js'

const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const MOIS_LONG = (iso) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString('fr-FR', { month: 'long' })
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const moisAvant = (cle) => { const [a, m] = cle.split('-').map(Number); const d = new Date(a, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

const somme = (l, k) => l.reduce((t, j) => t + j[k], 0)
const moy = (l, k) => (l.length ? Math.round(somme(l, k) / l.length) : 0)
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null)

// Un fichier que le comptable ouvre dans Excel (séparateur point-virgule, accents gardés)
function fabriquerCsv(jours) {
  const lignes = [['Date', 'Ventes', 'Especes', 'Mobile Money', 'Cout des boissons', 'Depenses', 'Benefice', "Manque d'argent"]]
  for (const j of jours) lignes.push([j.date, j.vendu, j.vendu - j.momo, j.momo, j.cout, j.depenses, j.benefice, j.manque])
  lignes.push(['TOTAL', somme(jours, 'vendu'), somme(jours, 'vendu') - somme(jours, 'momo'), somme(jours, 'momo'), somme(jours, 'cout'), somme(jours, 'depenses'), somme(jours, 'benefice'), somme(jours, 'manque')])
  return '﻿' + lignes.map((l) => l.join(';')).join('\r\n')
}

// Écran large (ordinateur) : une vraie mise en page à colonnes et un tableau. Sur téléphone, rien ne change.
const requeteLarge = '(min-width: 1024px)'
function useEcranLarge() {
  const lire = () => typeof matchMedia === 'function' && matchMedia(requeteLarge).matches
  const [large, setLarge] = useState(lire)
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined
    const m = matchMedia(requeteLarge), f = () => setLarge(m.matches)
    m.addEventListener('change', f); f()
    return () => m.removeEventListener('change', f)
  }, [])
  return large
}

function Exporter({ jours, nom, onFermer }) {
  const { dispatch } = useStore()
  const total = (k) => somme(jours, k)
  const resume = [
    `BarPoint · Rapport : ${nom}`,
    `${jours.length} soirée${jours.length > 1 ? 's' : ''}`,
    `Ventes : ${fcfa(total('vendu'))}`,
    `Coût des boissons : ${fcfa(total('cout'))}`,
    `Dépenses : ${fcfa(total('depenses'))}`,
    `Bénéfice : ${fcfa(total('benefice'))}`,
    `Manques d'argent : ${fcfa(total('manque'))}`,
  ].join('\n')

  const telecharger = async () => {
    try {
      const r = await proposerFichier(`BarPoint-rapport-${nom.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, fabriquerCsv(jours), 'text/csv;charset=utf-8')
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
      <p className="mt-1 text-base text-white/55">Un tableau, une ligne par soirée, avec les totaux en bas.</p>
      <Bouton variante="neutre" className="mt-3" onClick={copier}>Copier le résumé</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

export default function Rapports({ allerA }) {
  const { calc, etat } = useStore()
  const [periode, setPeriode] = useState('7j')
  const [tout, setTout] = useState(false)
  const [export_, setExport] = useState(false)
  const large = useEcranLarge()

  // toutes les soirées, ce soir compris : la démo a un faux historique, le vrai bar a ses soirées clôturées
  const aujourdhui = etat.reel ? isoJour() : '2026-12-01'
  const jours = useMemo(() => {
    const passees = etat.reel ? joursArchive(etat.archive) : HISTORIQUE
    // une fois clôturée, la soirée est déjà dans l'archive : on ne la compte pas deux fois
    const ceSoir = etat.reel && etat.cloture ? [] : [
      { iso: aujourdhui, date: etat.reel ? libelleJour() : 'Mar 1 Déc', vendu: calc.totalVendu, momo: calc.momoRecu, cout: calc.coutMarchandises, depenses: calc.totalDepenses, benefice: calc.benefice, manque: 0, enCours: !etat.cloture },
    ]
    return [
      ...passees.map((h) => ({ ...h, benefice: h.benefice ?? h.vendu - h.cout - h.depenses })),
      ...ceSoir,
    ]
  }, [etat.reel, etat.archive, etat.cloture, aujourdhui, calc.totalVendu, calc.momoRecu, calc.coutMarchandises, calc.totalDepenses, calc.benefice])

  // les deux derniers mois qui ont au moins 3 soirées (sinon le dernier mois qu'on a)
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

  // graphique : une barre par soirée jusqu'à 8 soirées, sinon une barre par semaine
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
      <div className="lg:pt-1"><Retour onClick={() => allerA('menu')} label="Menu" /></div>
      <h1 className="text-[24px] font-bold leading-none tracking-tight">Rapports</h1>
      <p className="mb-3 mt-2 text-lg text-white/65">{etat.reel ? 'Tes soirées clôturées, et ce soir.' : 'Tes ventes et ton bénéfice sur plusieurs soirées (fausses données).'}</p>

      {etat.reel && etat.archive.length === 0 && <p className="mb-3 rounded-xl border border-braise/40 bg-braise/10 p-3 text-lg">Ton historique se remplit chaque soir, quand tu clôtures dans Point du Soir. Pour l'instant, il n'y a que ce soir.</p>}
      <div className="lg:max-w-xl"><Segment options={periodes} valeur={periode} onChange={(p) => { setPeriode(p); setTout(false) }} /></div>

      <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-5">
      <div>

      <div className="carte-argent p-4">
        <div className="text-lg text-white/70">Bénéfice sur {nomPeriode}</div>
        <div className="chiffres degrade-argent text-[30px] font-bold leading-tight">{fcfa(benefice)}</div>
        <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/15 pt-2 text-lg">
          <div><div className="text-base text-white/60">Ventes</div><div className="chiffres font-bold">{fcfa(ventes)}</div></div>
          <div><div className="text-base text-white/60">Il te reste sur 100 FCFA vendus</div><div className="chiffres font-bold">{marge} FCFA</div></div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="carte !rounded-xl p-3">
          <div className="text-base text-white/60">Moyenne par soirée</div>
          <div className="chiffres text-xl font-bold leading-tight">{fcfa(moyenne)}</div>
          {evolution !== null ? (
            <div className={`text-base font-semibold ${evolution >= 0 ? 'text-argent' : 'text-[#ff7b7b]'}`}>{evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} % {cleMois ? 'par rapport au mois d’avant' : 'par rapport à avant'}</div>
          ) : (
            <div className="text-base text-white/45">{avant.length === 0 && periode !== '7j' && periode !== '30j' ? 'Rien à comparer avant' : ' '}</div>
          )}
        </div>
        <div className="carte !rounded-xl p-3">
          <div className="text-base text-white/60">Meilleure soirée</div>
          <div className="chiffres text-xl font-bold leading-tight text-argent">{fcfa(meilleure.vendu)}</div>
          <div className="text-base text-white/55">{meilleure.date}</div>
        </div>
        <div className="carte !rounded-xl p-3">
          <div className="text-base text-white/60">Manques d'argent</div>
          <div className={`chiffres text-xl font-bold leading-tight ${manques > 0 ? 'text-[#ff7b7b]' : 'text-argent'}`}>{fcfa(manques)}</div>
          <div className="text-base text-white/55">{nbManques === 0 ? 'Aucun' : `Sur ${nbManques} soirée${nbManques > 1 ? 's' : ''}`}</div>
        </div>
        <div className="carte !rounded-xl p-3">
          <div className="text-base text-white/60">Mobile Money</div>
          <div className="chiffres text-xl font-bold leading-tight">{pctMomo} %</div>
          <div className="text-base text-white/55">{fcfa(momo)} · le reste en espèces</div>
        </div>
      </div>

      </div>
      <div className="lg:-mt-3">
      <div className="carte mt-3 p-4">
        <div className="mb-1 text-lg text-white/65">{parSemaine ? 'Ventes par semaine (début de semaine)' : 'Ventes par soirée'}</div>
        <Barres donnees={donnees} formater={(v) => `${Math.round(v / 1000)}k`} />
        {derniereIncomplete && <div className="mt-1 text-base text-white/55">La dernière semaine n'est pas finie : sa barre est plus courte.</div>}
      </div>

      {afficherJours && (
        <div className="carte mt-3 p-4">
          <div className="mb-1 text-lg text-white/65">Quel jour rapporte le plus ? <b className="text-braise">{meilleurJour.l}</b></div>
          <Barres donnees={parJour} formater={(v) => `${Math.round(v / 1000)}k`} dernierMisEnAvant={false} />
          <div className="mt-1 text-base text-white/55">Moyenne par soirée, selon le jour de la semaine.</div>
        </div>
      )}

      </div>
      </div>

      <Bouton brille className="mt-4 lg:max-w-xs" onClick={() => setExport(true)}>Envoyer au comptable</Bouton>

      <h2 className="mb-2 mt-6 text-2xl font-bold tracking-tight">Soirée par soirée</h2>
      {large ? (
        <div className="carte !rounded-2xl" data-testid="tableau-soirees">
          <table className="w-full text-lg">
            <thead>
              <tr className="border-b border-white/10 text-left text-base text-white/60">
                <th className="sticky top-0 z-10 rounded-tl-2xl bg-[#1d1d1d] px-3 py-2 font-semibold">Soirée</th>
                {['Ventes', 'Espèces', 'Mobile Money', 'Boissons', 'Dépenses', 'Bénéfice', 'Manque'].map((t) => <th key={t} className="sticky top-0 z-10 bg-[#1d1d1d] px-3 py-2 text-right font-semibold last:rounded-tr-2xl">{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {liste.map((j) => (
                <tr key={`${j.iso}-${j.enCours ? 'ce-soir' : 'passee'}`} className={`border-b border-white/5 ${j.enCours ? 'bg-braise/10' : ''}`}>
                  <td className="px-3 py-2 font-semibold">{j.date}{j.enCours ? ' (ce soir)' : ''}{j.corrigee && <span className="ml-2 rounded-md border border-braise/50 bg-braise/10 px-1.5 py-0.5 align-middle text-sm font-bold uppercase tracking-wider text-braise">Corrigé</span>}</td>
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
      <div className="flex flex-col gap-2">
        {visibles.map((j) => (
          <div key={`${j.iso}-${j.enCours ? 'ce-soir' : 'passee'}`} className={`carte !rounded-2xl p-3 ${j.enCours ? '!border-braise/60' : ''}`}>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold">{j.date}{j.enCours ? ' (ce soir)' : ''}{j.corrigee && <span className="ml-2 rounded-md border border-braise/50 bg-braise/10 px-1.5 py-0.5 align-middle text-sm font-bold uppercase tracking-wider text-braise">Corrigé après clôture</span>}</span>
              <span className="chiffres text-xl font-bold">{fcfa(j.vendu)}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 text-lg text-white/65">
              <span>Boissons : {nombre(j.cout)}</span>
              <span>Dépenses : {nombre(j.depenses)}</span>
              <span>Bénéfice : <b className="text-argent">{nombre(j.benefice)}</b></span>
            </div>
            {j.enCours ? (
              <div className="text-lg text-white/65">Soirée en cours : le manque d'argent se calcule à la clôture.</div>
            ) : (
              <div className={`text-lg ${j.manque > 0 ? 'font-semibold text-[#ff7b7b]' : 'text-argent'}`}>{j.manque > 0 ? `Manque d'argent : ${fcfa(j.manque)}` : '✓ Aucun manque'}</div>
            )}
          </div>
        ))}
      </div>
      {liste.length > 10 && (
        <button onClick={() => setTout(!tout)} className="mt-2 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">{tout ? 'Voir moins' : `Voir les ${liste.length} soirées`}</button>
      )}
        </>
      )}
      {etat.reel && <button onClick={() => allerA('historique')} className="mt-3 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Voir le détail de chaque soirée et les corrections ›</button>}
      <p className="mt-3 rounded-xl bg-white/5 p-3 text-lg text-white/65">Le bénéfice ici = ventes − coût des boissons − dépenses. Les salaires du personnel ne sont pas retirés.</p>

      {export_ && <Exporter jours={choisie} nom={nomPeriode.replace('les ', '').replace('tout ce que BarPoint a gardé', 'tout')} onFermer={() => setExport(false)} />}
    </div>
  )
}
