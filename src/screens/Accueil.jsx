import { useState } from 'react'
import { useStore, joursArchive } from '../store.jsx'
import { HIER } from '../data'
import { Barres, Section, Bouton, Puce } from '../components/ui.jsx'
import { Art } from '../components/Art.jsx'
import { useCompteur } from '../hooks.js'
import { fcfa, nombre, casiersEtBouteilles, dateLongue } from '../utils'

function Tuile({ label, valeur, ton = '', sous }) {
  return (
    <div className="carte p-3">
      <div className="text-lg text-white/65">{label}</div>
      <div className={`chiffres text-[19px] font-bold leading-tight ${ton}`}>{valeur}</div>
      {sous && <div className="text-base text-white/50">{sous}</div>}
    </div>
  )
}

export default function Accueil({ allerA }) {
  const { etat, calc, sauvegarde } = useStore()
  const [toutStock, setToutStock] = useState(false)
  const total = useCompteur(calc.totalVendu)
  const hier = etat.reel ? joursArchive(etat.archive).slice(-1)[0]?.vendu : HIER
  const evolution = hier > 0 && !(etat.reel && calc.totalVendu === 0) ? Math.round(((calc.totalVendu - hier) / hier) * 100) : null
  const courbe = etat.courbe
  const maxCa = Math.max(1, ...calc.top.map((t) => t.ca))

  // Ce qu'il y a à traiter, par ordre d'importance
  const alertes = []
  calc.stocks.filter((s) => s.alerte).forEach((s) => alertes.push(s.enCommande > 0
    ? { ton: 'neutre', titre: `${s.nom} : commande en attente`, detail: `Il reste ${casiersEtBouteilles(Math.max(0, s.reste), s.taille)}. ${s.casiersEnCommande} ${s.taille > 1 ? 'casier' : 'unité'}${s.casiersEnCommande > 1 ? 's' : ''} attendu${s.casiersEnCommande > 1 ? 's' : ''}.`, vers: ['stock'] }
    : { ton: 'alerte', titre: `${s.nom} bientôt épuisée`, detail: `Il reste ${casiersEtBouteilles(Math.max(0, s.reste), s.taille)}. Commande demain.`, vers: ['stock'] }))
  calc.stocks.filter((s) => s.trop).forEach((s) => alertes.push({ ton: 'braise', titre: `${s.nom} : trop de stock`, detail: `Plus de ${s.maxCasiers} ${s.taille > 1 ? 'casier' : 'unité'}s. Évite de commander, ou lance une promo.`, vers: ['stock'] }))
  if (etat.reel && etat.archive.length > 0 && (!etat.derniereCopie || Date.now() - etat.derniereCopie > 7 * 86400000)) alertes.push({ ton: 'neutre', titre: 'Fais une copie de sauvegarde', detail: etat.derniereCopie ? 'Ta dernière copie date de plus d’une semaine.' : 'Tu n’as pas encore de copie de tes données.', vers: ['sauvegarde'] })
  if (etat.reel && sauvegarde && sauvegarde.ok === false) alertes.unshift({ ton: 'alerte', titre: 'Le téléphone ne garde plus tes données', detail: 'Espace plein ou stockage refusé. Fais une copie de sauvegarde tout de suite.', vers: ['sauvegarde'] })
  if (etat.correction) alertes.push({ ton: 'alerte', titre: 'Une correction de soirée est ouverte', detail: etat.correction.motif + ' : termine-la dans Point du Soir.', vers: ['point'] })
  if (calc.ecartsStock.length) alertes.push({ ton: 'alerte', titre: `${calc.ecartsStock.length} écart${calc.ecartsStock.length > 1 ? 's' : ''} de stock à régler`, detail: 'Tu as compté autre chose que ce que l’app notait. À toi de décider.', vers: ['stock'] })
  if (calc.avoirTotal > 0) alertes.push({ ton: 'alerte', titre: `Tu dois ${fcfa(calc.avoirTotal)} en avoirs à des clients`, detail: 'Une vente sur ardoise a été annulée après un paiement partiel.', vers: ['ardoise'] })
  if (calc.ardoiseTotal > 0) alertes.push({ ton: 'braise', titre: `Les clients te doivent ${fcfa(calc.ardoiseTotal)}`, detail: 'Sur leur ardoise.', vers: ['ardoise'] })
  if (calc.dettesFournisseurs > 0) alertes.push({ ton: 'neutre', titre: `Tu dois ${fcfa(calc.dettesFournisseurs)} aux fournisseurs`, detail: 'Livraisons pas encore payées.', vers: ['fournisseurs'] })
  if (calc.nbOuvertes > 0) alertes.push({ ton: 'braise', titre: `${calc.nbOuvertes} commande${calc.nbOuvertes > 1 ? 's' : ''} à encaisser`, detail: `${fcfa(calc.totalAEncaisser)} : les clients n'ont pas encore payé.`, vers: ['caisse', 'encaisser'] })
  const apayer = calc.lignesVente.filter((l) => l.doit > 0)
  if (apayer.length) alertes.push({ ton: 'braise', titre: `${fcfa(calc.especesARecevoir)} à récupérer`, detail: `${apayer.map((l) => l.nom).join(', ')} n'ont pas encore remis leur argent.`, vers: ['equipe'] })
  const sansFin = calc.lignesVente.filter((l) => !l.fin && l.vendu > 0)
  if (sansFin.length && !etat.cloture) alertes.push({ ton: 'neutre', titre: `${sansFin.length} service(s) à terminer`, detail: sansFin.map((l) => l.nom).join(', '), vers: ['equipe'] })
  const point = { alerte: 'border-alerte/50 bg-alerte/10', braise: 'border-braise/40 bg-braise/10', neutre: 'border-white/10 bg-white/5' }

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h1 className="text-[19px] font-bold leading-tight tracking-tight">Bonsoir</h1>
          <div className="text-lg text-white/60">{etat.reel ? dateLongue() : 'Mardi 1 Décembre'}</div>
        </div>
        <span className={`rounded-full border px-3 py-1 text-base font-semibold ${etat.cloture ? 'border-white/20 text-white/70' : 'border-argent/40 bg-argent/10 text-argent'}`}>
          {etat.cloture ? 'Soirée clôturée' : '● Soirée en cours'}
        </span>
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
      <div>
      {calc.promosEnCours.length > 0 && (
        <button onClick={() => allerA('promotions')} className="mb-3 flex w-full items-center gap-2 rounded-xl border border-braise/40 bg-braise/10 px-3 py-2 text-left text-lg active:scale-[0.98]">
          <b className="text-braise">Promo en cours :</b> <span className="min-w-0 flex-1 truncate">{calc.promosEnCours.map((p) => p.nom).join(', ')}</span> <span className="text-white/40">›</span>
        </button>
      )}
      {etat.reel && !(calc.lignesVente.length > 0 && Object.values(etat.stock).some((s) => s.recu > 0)) && (
        <div className="mb-3 rounded-2xl border border-braise/40 bg-braise/10 p-3">
          <div className="text-xl font-bold text-braise">Pour bien démarrer</div>
          {[
            [calc.lignesVente.length > 0, 'Ajouter tes serveurs', 'equipe'],
            [false, 'Vérifier tes prix et tes prix d’achat', 'produits'],
            [Object.values(etat.stock).some((s) => s.recu > 0), 'Noter le stock que tu as', 'stock'],
            [etat.caisse.fond > 0, 'Noter l’argent du tiroir', 'caissegerant'],
          ].map(([fait, l, v]) => (
            <button key={l} onClick={() => allerA(v)} className="flex min-h-11 w-full items-center gap-2 text-left text-lg active:scale-[0.98]">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-base font-bold ${fait ? 'border-argent bg-argent/20 text-argent' : 'border-white/30 text-white/40'}`}>{fait ? '✓' : ''}</span>
              <span className={`min-w-0 flex-1 ${fait ? 'text-white/50 line-through' : 'font-semibold'}`}>{l}</span>
              <span className="text-2xl text-white/40">›</span>
            </button>
          ))}
        </div>
      )}
      <div className="carte-braise p-4">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="text-xl font-semibold text-white/70">Encaissé ce soir</div>
            <div className="chiffres degrade-argent text-[29px] font-bold leading-[1.05]">{nombre(total)} <span className="text-xl">FCFA</span></div>
            {evolution !== null && (
              <div className={`mt-1 text-lg font-semibold ${evolution >= 0 ? 'text-argent' : 'text-[#ff7b7b]'}`}>
                {evolution >= 0 ? '▲' : '▼'} {Math.abs(evolution)} % par rapport à la dernière soirée
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Tuile label="Les serveurs te doivent" sous="Les clients ont payé" valeur={fcfa(calc.especesARecevoir)} ton="text-braise" />
        <Tuile label="Les clients n'ont pas payé" sous="À encaisser" valeur={fcfa(calc.totalAEncaisser)} ton="text-braise" />
        <button onClick={() => allerA('momo')} className="text-left active:scale-[0.98]"><Tuile label="MoMo déclaré" sous={calc.momoDetail.nbAVerifier ? `${fcfa(calc.momoDetail.aVerifier)} à vérifier` : 'Tout est vérifié ✓'} valeur={fcfa(calc.momoRecu)} ton="text-argent" /></button>
        <Tuile label="Dépenses" valeur={fcfa(calc.totalDepenses)} ton="text-[#ff7b7b]" />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[['Nouvelle prise', 'caisse'], ['À encaisser', 'caisse', 'encaisser'], ['Faire le point', 'point']].map(([l, v, id]) => (
          <button key={l} onClick={() => allerA(v, id)} className="btn-verre flex min-h-[52px] items-center justify-center rounded-xl px-1 text-center text-lg font-semibold leading-tight active:scale-95">
            {l}
          </button>
        ))}
      </div>

      <Section titre={alertes.length ? `À traiter (${alertes.length})` : 'À traiter'}>
        {alertes.length === 0 ? (
          <div className="carte p-4 text-xl font-semibold text-argent">✓ Rien à signaler. Tout est en ordre.</div>
        ) : (
          <div className="flex flex-col gap-2">
            {alertes.map((a) => (
              <button key={a.titre} onClick={() => allerA(...a.vers)} className={`flex items-center gap-3 rounded-2xl border p-3 text-left active:scale-[0.98] ${point[a.ton]}`}>
                <div className="min-w-0 flex-1">
                  <div className="text-xl font-bold">{a.titre}</div>
                  <div className="text-lg text-white/70">{a.detail}</div>
                </div>
                <span className="text-2xl text-white/50">›</span>
              </button>
            ))}
          </div>
        )}
      </Section>

      </div>
      <div>
      <Section titre="Stock des boissons" action="Gérer" onAction={() => allerA('stock')}>
        <div className="carte flex flex-col gap-3.5 p-4">
          {calc.stocks.length === 0 && <p className="text-lg text-white/55">Aucun produit dont tu suis le stock.</p>}
          {[...calc.stocks].sort((x, y) => ({ bas: 0, trop: 1, normal: 2 }[x.niveau] - { bas: 0, trop: 1, normal: 2 }[y.niveau])).slice(0, toutStock ? 99 : 6).map((s) => {
            const sommet = Math.max(s.maxUnites * 1.25, s.reste * 1.05, 1)
            const pct = (v) => `${Math.min(100, Math.max(0, (v / sommet) * 100))}%`
            const ton = { bas: ['alerte', 'Bas', 'bg-alerte'], trop: ['braise', 'Trop', 'bg-braise'], normal: ['argent', 'Normal', 'bg-argent'] }[s.niveau]
            return (
              <button key={s.id} onClick={() => allerA('stock')} className="block w-full text-left active:opacity-80">
                <div className="flex items-center gap-2">
                  <div className={`flex shrink-0 items-center justify-center ${s.art === 'bouteille' ? 'h-8 w-5' : 'h-6 w-8'}`}><Art produit={s} /></div>
                  <span className="min-w-0 flex-1 truncate text-xl font-semibold">{s.nom}</span>
                  <Puce ton={ton[0]}>{ton[1]}</Puce>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${s.nom} : ${casiersEtBouteilles(Math.max(0, s.reste), s.taille)}, niveau ${ton[1].toLowerCase()}`}>
                  <div className={`h-full rounded-full ${ton[2]}`} style={{ width: pct(Math.max(0, s.reste)) }} />
                  <span className="absolute top-0 h-full w-0.5 bg-white/50" style={{ left: pct(s.seuilCasiers * s.taille) }} />
                  <span className="absolute top-0 h-full w-0.5 bg-white/50" style={{ left: pct(s.maxUnites) }} />
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-2 text-base text-white/60">
                  <span className="chiffres font-semibold text-white/85">{casiersEtBouteilles(Math.max(0, s.reste), s.taille)}</span>
                  <span>{s.niveau === 'bas' ? (s.enCommande > 0 ? 'Commande en attente' : 'À commander') : s.niveau === 'trop' ? 'Évite de commander' : 'Rien à faire'}</span>
                </div>
              </button>
            )
          })}
          {calc.stocks.length > 6 && (
            <button onClick={() => setToutStock(!toutStock)} className="btn-verre min-h-10 rounded-xl text-lg font-semibold text-braise active:scale-[0.98]">{toutStock ? 'Réduire' : `Voir les ${calc.stocks.length - 6} autres`}</button>
          )}
          {calc.stocks.length > 0 && <p className="text-sm text-white/40">Les deux traits marquent l'alerte « bas » et l'alerte « trop de stock ».</p>}
        </div>
      </Section>

      <Section titre="Ventes par heure">
        <div className="carte p-4">
          <Barres donnees={courbe} formater={(v) => `${Math.round(v / 1000)}k`} />
        </div>
      </Section>

      <Section titre="Ce qui se vend le mieux" action="Voir les produits" onAction={() => allerA('produits')}>
        <div className="carte flex flex-col gap-3 p-4">
          {calc.top.slice(0, 4).map((t) => (
            <div key={t.id} className="flex items-center gap-3">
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
            </div>
          ))}
        </div>
      </Section>

      <Section titre="Dernières ventes" action="Tous les tickets" onAction={() => allerA('caisse', 'tickets')}>
        <div className="flex flex-col gap-2">
          {etat.journal.filter((j) => j.statut === 'payee').slice(0, 3).map((j) => (
            <div key={j.id} className="carte flex items-center gap-3 !rounded-xl !p-3">
              <span className="chiffres text-lg text-white/55">{j.heure}</span>
              <span className="min-w-0 flex-1 truncate text-xl">{j.table ? `${j.table} · ` : ''}{j.serveur} · {j.paiement}</span>
              <span className="chiffres text-xl font-bold">{fcfa(j.total)}</span>
            </div>
          ))}
        </div>
      </Section>
      </div>
      </div>
      <Bouton variante="neutre" className="mt-4 text-braise lg:max-w-sm" onClick={() => allerA('point')}>Faire le point du soir</Bouton>
    </div>
  )
}
