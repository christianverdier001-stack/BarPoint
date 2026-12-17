import { useState } from 'react'
import { useStore, useDroits, joursArchive, rappelFichierDu, chargesUrgentes } from '../store.jsx'
import { lireReglage } from '../donnees/copiesAuto.js'
import { HIER } from '../data'
import { salutation, serieVentesParHeure } from '../domaine/outils.js'
import { libelleAcces } from '../domaine/abonnement.js'
import { Barres, Section, Bouton, Puce, Fleche, Courbe, IconeCaisse, IconePrises, IconeSoir } from '../components/ui.jsx'
import { Art } from '../components/Art.jsx'
import { useCompteur } from '../hooks.js'
import { fcfa, nombre, casiersEtBouteilles, dateLongue, motsDe } from '../utils'

// Une carte chiffrée qu'on peut toucher : pastille de couleur, chiffre, flèche
function Tuile({ label, valeur, ton = '', sous, pastille = 'bg-braise', onClick, retard = 0 }) {
  return (
    <button onClick={onClick} className="carte cliquable group entre-doux relative overflow-hidden p-3.5 text-left" style={{ animationDelay: `${retard}s` }}>
      <span aria-hidden="true" className={`absolute inset-y-3 left-0 w-1 rounded-r-full ${pastille}`} />
      <div className="flex items-start justify-between gap-2 pl-1.5">
        <div className="min-w-0">
          <div className="text-base font-medium leading-tight text-white/60">{label}</div>
          <div className={`chiffres mt-1 text-[21px] font-bold leading-tight ${ton}`}>{valeur}</div>
          {sous && <div className="mt-0.5 text-base text-white/50">{sous}</div>}
        </div>
        <Fleche />
      </div>
    </button>
  )
}

const teinte = { alerte: ['border-alerte/45 bg-alerte/[0.09]', 'bg-alerte'], braise: ['border-braise/40 bg-braise/[0.09]', 'bg-braise'], neutre: ['border-white/10 bg-white/[0.04]', 'bg-white/40'] }

export default function Accueil({ allerA }) {
  const { etat, calc, sauvegarde, nuage } = useStore()
  const { peut, titre, prenom, promoteur } = useDroits()
  // Le promoteur d'un bar en ligne voit où en est son accès : « Essai · 12 jours restants », « Actif · 3 mois », « Actif · à vie »
  const accesBar = promoteur && nuage?.actif ? libelleAcces({ statut: nuage.statutBar, essaiFin: nuage.essaiFin, abonnementMois: nuage.abonnementMois }) : null
  const [toutStock, setToutStock] = useState(false)
  const total = useCompteur(calc.totalVendu)
  const hier = etat.reel ? joursArchive(etat.archive).slice(-1)[0]?.vendu : HIER
  const evolution = hier > 0 && !(etat.reel && calc.totalVendu === 0) ? Math.round(((calc.totalVendu - hier) / hier) * 100) : null
  const courbe = serieVentesParHeure(etat)
  const maxCa = Math.max(1, ...calc.top.map((t) => t.ca))

  // Ce qu'il y a à traiter, par ordre d'importance
  const alertes = []
  calc.stocks.filter((s) => s.alerte).forEach((s) => alertes.push(s.enCommande > 0
    ? { ton: 'neutre', titre: `${s.nom} : commande en attente`, detail: `Il reste ${casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}. ${s.casiersEnCommande} ${motsDe(s).gros}${s.casiersEnCommande > 1 ? 's' : ''} attendu${s.casiersEnCommande > 1 ? 's' : ''}.`, vers: ['stock'] }
    : { ton: 'alerte', titre: `${s.nom} bientôt épuisée`, detail: `Il reste ${casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}. Commande demain.`, vers: ['stock'] }))
  calc.stocks.filter((s) => s.trop).forEach((s) => alertes.push({ ton: 'braise', titre: `${s.nom} : trop de stock`, detail: `Plus de ${s.maxCasiers} ${motsDe(s).gros}s. Évite de commander, ou lance une promo.`, vers: ['stock'] }))
  // les charges du mois (loyer, électricité...) : à partir de 3 jours avant l'échéance, ou en retard
  const urgentes = chargesUrgentes(etat, Date.now())
  if (urgentes.length === 1) {
    const u = urgentes[0]
    alertes.push({ ton: u.enRetard ? 'alerte' : 'braise', titre: `${u.charge.nom} : ${fcfa(u.reste)} ${u.enRetard ? 'en retard' : u.aujourdhui ? 'à payer aujourd’hui' : `à payer avant le ${u.echeance.getDate()}`}`, detail: 'Charge du mois. Touche pour la marquer payée.', vers: ['charges'] })
  } else if (urgentes.length > 1) {
    alertes.push({ ton: urgentes.some((u) => u.enRetard) ? 'alerte' : 'braise', titre: `${urgentes.length} charges du mois à payer`, detail: `${urgentes.map((u) => u.charge.nom).join(', ')} : ${fcfa(urgentes.reduce((t, u) => t + u.reste, 0))}.`, vers: ['charges'] })
  }
  if (etat.reel && etat.archive.length > 0 && rappelFichierDu(lireReglage().frequence, etat.derniereCopie, Date.now())) alertes.push({ ton: 'neutre', titre: 'Fais une copie de sauvegarde', detail: etat.derniereCopie ? `Ta dernière copie date de plus ${{ jour: 'd’un jour', semaine: 'd’une semaine', mois: 'd’un mois' }[lireReglage().frequence]}.` : 'Tu n’as pas encore de copie de tes données.', vers: ['sauvegarde'] })
  if (etat.reel && sauvegarde && sauvegarde.ok === false) alertes.unshift({ ton: 'alerte', titre: 'Le téléphone ne garde plus tes données', detail: 'Espace plein ou stockage refusé. Fais une copie de sauvegarde tout de suite.', vers: ['sauvegarde'] })
  if (etat.correction) alertes.push({ ton: 'alerte', titre: 'Une correction de journée est ouverte', detail: etat.correction.motif + ' : termine-la dans Le Point.', vers: ['point'] })
  if (calc.ecartsStock.length) alertes.push({ ton: 'alerte', titre: `${calc.ecartsStock.length} écart${calc.ecartsStock.length > 1 ? 's' : ''} de stock à régler`, detail: 'Tu as compté autre chose que ce que l’app notait. À toi de décider.', vers: ['stock'] })
  if (calc.avoirTotal > 0) alertes.push({ ton: 'alerte', titre: `Tu dois ${fcfa(calc.avoirTotal)} en avoirs à des clients`, detail: 'Une vente sur ardoise a été annulée après un paiement partiel.', vers: ['ardoise'] })
  if (calc.ardoiseTotal > 0) alertes.push({ ton: 'braise', titre: `Les clients te doivent ${fcfa(calc.ardoiseTotal)}`, detail: 'Sur leur ardoise.', vers: ['ardoise'] })
  if (calc.dettesFournisseurs > 0) alertes.push({ ton: 'neutre', titre: `Tu dois ${fcfa(calc.dettesFournisseurs)} aux fournisseurs`, detail: 'Livraisons pas encore payées.', vers: ['fournisseurs'] })
  if (calc.nbOuvertes > 0) alertes.push({ ton: 'braise', titre: `${calc.nbOuvertes} commande${calc.nbOuvertes > 1 ? 's' : ''} à encaisser`, detail: `${fcfa(calc.totalAEncaisser)} : les clients n'ont pas encore payé.`, vers: ['caisse', 'encaisser'] })
  const apayer = calc.lignesVente.filter((l) => l.doit > 0)
  if (apayer.length) alertes.push({ ton: 'braise', titre: `${fcfa(calc.especesARecevoir)} à récupérer`, detail: `${apayer.map((l) => l.nom).join(', ')} n'ont pas encore remis leur argent.`, vers: ['equipe'] })
  const sansFin = calc.lignesVente.filter((l) => !l.fin && l.vendu > 0)
  if (sansFin.length && !etat.cloture) alertes.push({ ton: 'neutre', titre: `${sansFin.length} service(s) à terminer`, detail: sansFin.map((l) => l.nom).join(', '), vers: ['equipe'] })

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <div className="entre mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base font-semibold uppercase tracking-[0.16em] text-braise">{dateLongue()}</div>
          <h1 className="mt-0.5 truncate text-[26px] font-bold leading-tight tracking-tight">{prenom ? `${salutation()} ${prenom}` : salutation()}</h1>
          {(accesBar || titre) && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {accesBar && <span data-testid="statut-bar" className={`inline-block max-w-full truncate rounded-full border px-3 py-0.5 text-base font-bold ${accesBar.startsWith('Actif') ? 'border-argent/40 bg-argent/10 text-argent' : 'border-white/20 bg-white/5 text-white/75'}`}>{accesBar}</span>}
              {titre && <span data-testid="titre-connecte" className="inline-block max-w-full truncate rounded-full border border-braise/40 bg-braise/10 px-3 py-0.5 text-base font-bold text-braise">{titre}</span>}
            </div>
          )}
        </div>
        {/* rien à dire tant que la journée est ouverte ; on ne signale que la journée clôturée */}
        {etat.cloture && (
          <button onClick={() => allerA('point')} aria-label="Journée clôturée, ouvrir le Point" className="cliquable mt-1 flex shrink-0 items-center gap-2 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-base font-semibold text-white/70">
            Journée clôturée
          </button>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
      <div>
      {calc.promosEnCours.length > 0 && (
        <button onClick={() => allerA('promotions')} className="cliquable group mb-3 flex w-full items-center gap-2 rounded-2xl border border-braise/40 bg-braise/10 px-3.5 py-2.5 text-left text-lg">
          <span aria-hidden="true">🔥</span><b className="text-braise">Promo en cours :</b> <span className="min-w-0 flex-1 truncate">{calc.promosEnCours.map((p) => p.nom).join(', ')}</span> <Fleche />
        </button>
      )}
      {/* Mettre le bar en route (serveurs, prix, stock, tiroir) : c'est le travail du promoteur. Un gérant ou un caissier ne voit pas ce bloc. */}
      {promoteur && etat.reel && !(calc.lignesVente.length > 0 && Object.values(etat.stock).some((s) => s.recu > 0)) && (
        <div className="mb-3 rounded-2xl border border-braise/40 bg-gradient-to-br from-braise/15 to-braise/[0.04] p-3.5">
          <div className="text-xl font-bold text-braise">Pour bien démarrer</div>
          {[
            [calc.lignesVente.length > 0, 'Ajouter tes serveurs', 'equipe'],
            [false, 'Vérifier tes prix et tes prix d’achat', 'produits'],
            [Object.values(etat.stock).some((s) => s.recu > 0), 'Noter le stock que tu as', 'stock'],
            [etat.caisse.fond > 0, 'Noter l’argent du tiroir', 'caissegerant'],
          ].map(([fait, l, v]) => (
            <button key={l} onClick={() => allerA(v)} className="group flex min-h-11 w-full items-center gap-2 text-left text-lg active:scale-[0.98]">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-base font-bold ${fait ? 'border-argent bg-argent/20 text-argent' : 'border-white/30 text-white/40'}`}>{fait ? '✓' : ''}</span>
              <span className={`min-w-0 flex-1 ${fait ? 'text-white/50 line-through' : 'font-semibold'}`}>{l}</span>
              <Fleche />
            </button>
          ))}
        </div>
      )}

      {/* La grosse carte : l'argent encaissé dans la journée */}
      <button onClick={() => allerA('caisse', 'tickets')} aria-label="Encaissé, voir tous les tickets" className="carte-braise cliquable group entre-doux relative block w-full overflow-hidden p-5 pb-6 text-left" style={{ animationDelay: '.04s' }}>
        <span aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-argent/15 blur-3xl" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-base font-semibold uppercase tracking-[0.16em] text-white/60">Encaissé</div>
            <div className="chiffres degrade-argent mt-1 text-[38px] font-bold leading-[1.02]">{nombre(total)} <span className="text-2xl font-semibold">FCFA</span></div>
            {evolution !== null && (
              <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-base font-bold ${evolution >= 0 ? 'bg-argent/15 text-argent' : 'bg-alerte/15 text-[#ff7b7b]'}`}>
                {evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} % <span className="font-medium text-white/55">vs dernière journée</span>
              </span>
            )}
          </div>
          <Fleche />
        </div>
        <div className="relative"><Courbe donnees={courbe} /></div>
        <div className={`relative mt-7 grid gap-2 border-t border-white/10 pt-3 ${peut('benefice') ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {[['Espèces', calc.totalVendu - calc.momoRecu, 'text-white'], ['Mobile Money', calc.momoRecu, 'text-white'], ...(peut('benefice') ? [['Bénéfice estimé', calc.benefice, calc.benefice >= 0 ? 'text-argent' : 'text-[#ff7b7b]']] : [])].map(([l, v, c]) => (
            <div key={l} className="min-w-0">
              <div className="truncate text-sm text-white/50">{l}</div>
              <div className={`chiffres truncate text-lg font-bold ${c}`}>{fcfa(v)}</div>
            </div>
          ))}
        </div>
      </button>

      {/* Les 3 gestes du jour */}
      <div className="mt-3 grid grid-cols-3 gap-2.5">
        {[
          ['Nouvelle prise', () => allerA('caisse'), IconeCaisse, true, 0],
          ['À encaisser', () => allerA('caisse', 'encaisser'), IconePrises, false, calc.nbOuvertes],
          ['Faire le point', () => allerA('point'), IconeSoir, false, 0],
        ].map(([l, f, Icone, fort, n], i) => (
          <button key={l} onClick={f} className={`cliquable entre-doux relative flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-center text-base font-bold leading-tight ${fort ? 'btn-braise' : 'btn-verre'}`} style={{ animationDelay: `${0.1 + i * 0.05}s` }}>
            <Icone />
            {l}
            {n > 0 && <span className="absolute right-2 top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-braise px-1 text-xs font-bold text-fond">{n}</span>}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tuile retard={0.16} label="Les serveurs te doivent" sous="Les clients ont payé" valeur={fcfa(calc.especesARecevoir)} ton="text-braise" pastille="bg-braise" onClick={() => allerA('equipe')} />
        <Tuile retard={0.2} label="Clients qui n'ont pas payé" sous="À encaisser" valeur={fcfa(calc.totalAEncaisser)} ton="text-braise" pastille="bg-braise" onClick={() => allerA('caisse', 'encaisser')} />
        <Tuile retard={0.24} label="MoMo déclaré" sous={calc.momoDetail.nbAVerifier ? `${fcfa(calc.momoDetail.aVerifier)} à vérifier` : 'Tout est vérifié ✓'} valeur={fcfa(calc.momoRecu)} ton="text-argent" pastille="bg-argent" onClick={() => allerA('momo', null, 'accueil')} />
        {peut('benefice') && <Tuile retard={0.28} label="Dépenses" sous="Notées aujourd'hui" valeur={fcfa(calc.totalDepenses)} ton="text-[#ff7b7b]" pastille="bg-alerte" onClick={() => allerA('depenses', null, 'accueil')} />}
      </div>

      <Section titre={alertes.length ? `À traiter (${alertes.length})` : 'À traiter'}>
        {alertes.length === 0 ? (
          <div className="carte flex items-center gap-3 p-4 text-xl font-semibold text-argent"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-argent/15">✓</span> Rien à signaler. Tout est en ordre.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {alertes.map((a) => (
              <button key={a.titre} onClick={() => allerA(...a.vers)} className={`cliquable group relative flex items-center gap-3 overflow-hidden rounded-2xl border p-3.5 pl-4 text-left ${teinte[a.ton][0]}`}>
                <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${teinte[a.ton][1]}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-xl font-bold leading-snug">{a.titre}</div>
                  <div className="text-lg text-white/70">{a.detail}</div>
                </div>
                <Fleche />
              </button>
            ))}
          </div>
        )}
      </Section>

      </div>
      <div>
      <Section className="lg:!mt-0" titre="Stock des boissons" action="Gérer" onAction={() => allerA('stock')}>
        <div className="carte flex flex-col gap-3.5 p-4">
          {calc.stocks.length === 0 && <p className="text-lg text-white/55">Aucun produit dont tu suis le stock.</p>}
          {[...calc.stocks].sort((x, y) => ({ bas: 0, trop: 1, normal: 2 }[x.niveau] - { bas: 0, trop: 1, normal: 2 }[y.niveau])).slice(0, toutStock ? 99 : 6).map((s) => {
            const sommet = Math.max(s.maxUnites * 1.25, s.reste * 1.05, 1)
            const pct = (v) => `${Math.min(100, Math.max(0, (v / sommet) * 100))}%`
            const ton = { bas: ['alerte', 'Bas', 'bg-alerte'], trop: ['braise', 'Trop', 'bg-braise'], normal: ['argent', 'Normal', 'bg-argent'] }[s.niveau]
            return (
              <button key={s.id} onClick={() => allerA('stock')} className="-mx-2 block rounded-xl px-2 py-1 text-left transition hover:bg-white/[0.04] active:bg-white/[0.07]">
                <div className="flex items-center gap-2">
                  <div className={`flex shrink-0 items-center justify-center ${s.art === 'bouteille' ? 'h-8 w-5' : 'h-6 w-8'}`}><Art produit={s} /></div>
                  <span className="min-w-0 flex-1 truncate text-xl font-semibold">{s.nom}</span>
                  <Puce ton={ton[0]}>{ton[1]}</Puce>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${s.nom} : ${casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}, niveau ${ton[1].toLowerCase()}`}>
                  <div className={`h-full rounded-full ${ton[2]}`} style={{ width: pct(Math.max(0, s.reste)) }} />
                  <span className="absolute top-0 h-full w-0.5 bg-white/50" style={{ left: pct(s.seuilCasiers * s.taille) }} />
                  <span className="absolute top-0 h-full w-0.5 bg-white/50" style={{ left: pct(s.maxUnites) }} />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2 text-base text-white/60">
                  <span className="chiffres font-semibold text-white/85">{casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}</span>
                  <span>{s.niveau === 'bas' ? (s.enCommande > 0 ? 'Commande en attente' : 'À commander') : s.niveau === 'trop' ? 'Évite de commander' : 'Rien à faire'}</span>
                </div>
              </button>
            )
          })}
          {calc.stocks.length > 6 && (
            <button onClick={() => setToutStock(!toutStock)} className="btn-verre cliquable min-h-10 rounded-xl text-lg font-semibold text-braise">{toutStock ? 'Réduire' : `Voir les ${calc.stocks.length - 6} autres`}</button>
          )}
          {calc.stocks.length > 0 && <p className="text-sm text-white/40">Les deux traits marquent l'alerte « bas » et l'alerte « trop de stock ».</p>}
        </div>
      </Section>

      <Section titre="Ventes par heure" action="Rapports" onAction={() => allerA('rapports', null, 'accueil')}>
        <button onClick={() => allerA('rapports', null, 'accueil')} aria-label="Ventes par heure, ouvrir les rapports" className="carte cliquable block w-full p-4 text-left">
          <Barres donnees={courbe} formater={(v) => `${Math.round(v / 1000)}k`} />
        </button>
      </Section>

      <Section titre="Ce qui se vend le mieux" action="Voir les produits" onAction={() => allerA('produits', null, 'accueil')}>
        <div className="carte flex flex-col gap-1 p-2">
          {calc.top.slice(0, 4).map((t, i) => (
            <button key={t.id} onClick={() => allerA('produits', null, 'accueil')} className="group flex items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/[0.04] active:bg-white/[0.07]">
              <span className="chiffres w-4 text-center text-base font-bold text-white/35">{i + 1}</span>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                <div className={t.etiquette ? 'h-9 w-5' : 'h-7 w-9'}><Art produit={t} /></div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xl font-semibold">{t.nom}</span>
                  <span className="chiffres text-lg text-white/70">{fcfa(t.ca)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-[#ff9a3d] to-braise" style={{ width: `${(t.ca / maxCa) * 100}%` }} />
                </div>
                <div className="text-base text-white/50">{t.qte} vendus</div>
              </div>
            </button>
          ))}
        </div>
      </Section>

      <Section titre="Dernières ventes" action="Tous les tickets" onAction={() => allerA('caisse', 'tickets')}>
        <div className="flex flex-col gap-2">
          {etat.journal.filter((j) => j.statut === 'payee').slice(0, 3).map((j) => (
            <button key={j.id} onClick={() => allerA('caisse', 'tickets')} className="carte cliquable group flex items-center gap-3 !rounded-xl !p-3 text-left">
              <span className="chiffres text-lg text-white/55">{j.heure}</span>
              <span className="min-w-0 flex-1 truncate text-xl">{j.table ? `${j.table} · ` : ''}{j.serveur} · {j.paiement}</span>
              <span className="chiffres text-xl font-bold">{fcfa(j.total)}</span>
              <Fleche />
            </button>
          ))}
        </div>
      </Section>
      </div>
      </div>
      <Bouton variante="neutre" className="mt-4 text-braise lg:max-w-sm" onClick={() => allerA('point')}>Faire le point</Bouton>
    </div>
  )
}
