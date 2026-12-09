import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore, useDroits } from '../store.jsx'
import { Carte, Bouton, Feuille, Titre } from '../components/ui.jsx'
import Braises from '../components/Braises.jsx'
import Remise from '../components/Remise.jsx'
import { ReleveSheet, ListeReleves } from '../components/Releve.jsx'
import { useCompteur } from '../hooks.js'
import { ClotureSheet, BandeauCloture } from '../components/ClotureCaisse.jsx'
import { plusieursCaisses } from '../domaine'
import { fcfa, nombre, heureMaintenant } from '../utils'

function Bilan({ onFermer }) {
  const { calc, etat, dispatch } = useStore()
  const { peut } = useDroits()
  const voirB = peut('benefice') // sans ce droit : on voit l'encaissé, jamais le bénéfice ni les coûts
  const benef = useCompteur(voirB ? calc.benefice : calc.totalVendu, { depart: 0, duree: 1400 })
  const reste = calc.especesARecevoir
  return (
    <div className="absolute inset-0 z-50 flex flex-col overflow-hidden bg-[#08100b]">
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(90% 55% at 50% 0%, rgba(34,197,94,.35), transparent 65%), radial-gradient(80% 40% at 50% 110%, rgba(255,122,0,.3), transparent 65%)' }} />
      <Braises densite={30} />
      <div className="relative z-10 flex flex-1 flex-col justify-center overflow-y-auto px-6 py-6 text-center">
        <div className="entre mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-argent/50 bg-argent/15 px-4 py-1.5 text-lg font-bold text-argent">
          ✓ Journée clôturée · {new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
        </div>
        <div className="entre text-xl font-bold uppercase tracking-[0.18em] text-white/70" style={{ animationDelay: '0.1s' }}>
          {voirB ? 'Bénéfice réel' : 'Total encaissé'}
        </div>
        <div className="entre chiffres degrade-argent my-1 text-[35px] font-bold leading-none" style={{ animationDelay: '0.2s', filter: 'drop-shadow(0 0 28px rgba(34,197,94,.5))' }}>
          {nombre(benef)}
        </div>
        <div className="entre text-3xl font-bold text-argent" style={{ animationDelay: '0.25s' }}>FCFA</div>

        <div className="entre carte mt-6 p-4 text-left" style={{ animationDelay: '0.35s' }}>
          {[
            ['Total encaissé', fcfa(calc.totalVendu), 'text-white'],
            ...(voirB ? [['Coût des boissons', `− ${fcfa(calc.coutMarchandises)}`, 'text-[#ff7b7b]'], ['Dépenses', `− ${fcfa(calc.totalDepenses)}`, 'text-[#ff7b7b]']] : []),
            ...(calc.momoDetail.aVerifier > 0 ? [['MoMo à vérifier', fcfa(calc.momoDetail.aVerifier), 'text-braise']] : []),
            ...(calc.momoDetail.introuvable > 0 ? [['MoMo pas reçu', fcfa(calc.momoDetail.introuvable), 'text-[#ff7b7b]']] : []),
            ...(calc.caisse.comptage ? [['Tiroir', calc.caisse.comptage.ecart === 0 ? 'Compte bon ✓' : calc.caisse.comptage.ecart < 0 ? `Manque ${fcfa(-calc.caisse.comptage.ecart)}` : `${fcfa(calc.caisse.comptage.ecart)} en plus`, calc.caisse.comptage.ecart === 0 ? 'text-argent' : 'text-[#ff7b7b]']] : [['Tiroir', 'Pas compté', 'text-white/60']]),
            ...(calc.totalImpayes > 0 ? [['Impayés (clients partis)', fcfa(calc.totalImpayes), 'text-[#ff7b7b]']] : []),
            [reste > 0 ? 'Reste à récupérer' : 'Serveurs', reste > 0 ? fcfa(reste) : 'Tous payés ✓', reste > 0 ? 'text-braise' : 'text-argent'],
          ].map(([l, v, c]) => (
            <div key={l} className="flex items-baseline justify-between gap-2 py-1.5">
              <span className="text-xl text-white/70">{l}</span>
              <span className={`chiffres text-xl font-bold ${c}`}>{v}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 flex flex-col gap-2 px-4 pb-6">
        {!etat.reel && <Bouton onClick={() => { onFermer(); dispatch({ type: 'OUVRIR_OFFRE' }) }}>Je veux ça dans mon bar</Bouton>}
        <Bouton variante={etat.reel ? undefined : 'fantome'} onClick={onFermer}>Fermer</Bouton>
      </div>
    </div>
  )
}

export default function PointDuSoir({ allerA }) {
  const { etat, calc, dispatch } = useStore()
  const { peut, restreint } = useDroits()
  const voirB = peut('benefice')
  const dateJour = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
  const [confirmer, setConfirmer] = useState(false)
  const [bilan, setBilan] = useState(false)
  const [corriger, setCorriger] = useState(false)
  const [releve, setReleve] = useState(false)
  const [clotureCaisse, setClotureCaisse] = useState(false)
  const multi = !restreint && plusieursCaisses(etat)
  const ouvertes = multi ? calc.caisses.filter((x) => x.cle && !x.d.cloture) : [] // caisses de caissiers pas encore clôturées
  const soiree = etat.soirees.find((s) => s.id === etat.soireeId)
  const [remise, setRemise] = useState(null)
  const debiteurs = calc.lignesVente.filter((l) => l.doit > 0)
  const benef = useCompteur(voirB ? calc.benefice : calc.totalVendu)
  const vendu = useCompteur(calc.totalVendu)
  const parts = [
    { l: 'Espèces', v: calc.lignesVente.reduce((s, x) => s + x.espece, 0), c: 'bg-braise' },
    { l: 'MoMo', v: calc.momoRecu, c: 'bg-argent' },
  ]

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Titre eyebrow="Fin de journée" sous="À chaque point, tu sais combien on te doit.">Le Point - {dateJour}</Titre>

      {etat.correction && (
        <div className="mb-4 rounded-2xl border border-braise/60 bg-braise/10 p-4">
          <div className="text-xl font-bold text-braise">Correction en cours</div>
          <p className="text-lg text-white/75">Raison : {etat.correction.motif}. Tu peux maintenant ajouter une dépense, une remise, annuler une vente... Quand tu as fini, termine la correction : l'avant et l'après sont gardés.</p>
          <Bouton brille className="mt-3" onClick={() => dispatch({ type: 'CORRECTION_FERMER', heure: heureMaintenant() })}>Terminer la correction</Bouton>
        </div>
      )}
      {etat.cloture && (
        <button onClick={() => setBilan(true)} className="mb-4 flex min-h-11 w-full items-center justify-between rounded-2xl border border-argent/40 bg-argent/10 px-4 text-xl font-bold text-argent">
          <span>✓ Journée clôturée{soiree?.corrigee ? ' · corrigée après clôture' : ''}</span>
          <span className="text-braise">Voir le bilan ›</span>
        </button>
      )}

      <div className="cascade flex flex-col gap-3 grille-pc">
        <Carte className="carte-braise relative overflow-hidden !p-5">
          <span aria-hidden="true" className="pointer-events-none absolute -right-14 -top-16 h-48 w-48 rounded-full bg-argent/15 blur-3xl" />
          <div className="relative text-base font-semibold uppercase tracking-[0.16em] text-white/65">Total vendu</div>
          <div className="chiffres degrade-argent relative text-[34px] font-bold leading-tight">{fcfa(vendu)}</div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-white/10">
            {parts.map((p) => (
              <div key={p.l} className={`${p.c} transition-all duration-700`} style={{ width: `${(p.v / Math.max(1, calc.totalVendu)) * 100}%` }} />
            ))}
          </div>
          <div className="mt-2 flex gap-4 text-base text-white/70">
            {parts.map((p) => (
              <span key={p.l} className="flex items-center gap-1.5">
                <span className={`h-3 w-3 rounded-full ${p.c}`} />
                {p.l}
              </span>
            ))}
          </div>
        </Carte>

        <Carte className="carte-braise bord !p-4 pl-5">
          <div className="text-xl text-white/75">Espèces à recevoir</div>
          <div className="chiffres degrade-braise text-[24px] font-bold leading-tight">{fcfa(calc.especesARecevoir)}</div>
        </Carte>

        {calc.nbOuvertes > 0 && (
          <button onClick={() => allerA('caisse', 'encaisser')} className="carte cliquable group bord p-4 pl-5 text-left" style={{ "--bord": "#ff7a00" }}>
            <div className="flex items-center justify-between">
              <span className="text-xl text-white/70">Chez les clients (pas encore payé)</span>
              <span className="text-xl font-bold text-braise">Encaisser ›</span>
            </div>
            <div className="chiffres text-[24px] font-bold leading-tight text-braise">{fcfa(calc.totalAEncaisser)}</div>
            <div className="text-lg text-white/60">{calc.nbOuvertes} commande{calc.nbOuvertes > 1 ? 's' : ''} ouverte{calc.nbOuvertes > 1 ? 's' : ''}</div>
          </button>
        )}

        <button onClick={() => allerA('momo', null, 'point')} className="carte cliquable group bord p-4 pl-5 text-left" style={{ "--bord": "#22c55e" }}>
          <div className="flex items-center justify-between">
            <span className="text-xl text-white/70">MoMo déclaré</span>
            <span className="text-xl font-bold text-braise">Vérifier ›</span>
          </div>
          <div className="chiffres text-[24px] font-bold leading-tight text-argent">{fcfa(calc.momoRecu)}</div>
          <div className={`text-lg ${calc.momoDetail.nbAVerifier ? 'font-semibold text-braise' : 'text-argent'}`}>
            {calc.momoDetail.nbAVerifier ? `${fcfa(calc.momoDetail.aVerifier)} pas encore vérifiés (${calc.momoDetail.nbAVerifier} paiements)` : '✓ Tout est vérifié sur ton téléphone'}
          </div>
        </button>

        <button onClick={() => allerA('caissegerant', null, 'point')} className="carte cliquable group bord p-4 pl-5 text-left" style={{ "--bord": "#ffffff66" }}>
          <div className="flex items-center justify-between">
            <span className="text-xl text-white/70">{restreint ? 'Dans ma caisse' : multi ? 'Dans le tiroir du gérant' : 'Dans le tiroir (caisse du gérant)'}</span>
            <span className="text-xl font-bold text-braise">{calc.caisse.cloture ? 'Voir' : calc.caisse.comptage ? 'Voir' : 'Compter'} ›</span>
          </div>
          <div className="chiffres text-[24px] font-bold leading-tight">{fcfa(calc.caisse.attendu)}</div>
          <div className={`text-lg ${calc.caisse.comptage ? (calc.caisse.comptage.ecart === 0 ? 'text-argent' : 'text-[#ff7b7b]') : 'text-white/55'}`}>
            {calc.caisse.comptage ? (calc.caisse.comptage.ecart === 0 ? `✓ Compté à ${calc.caisse.comptage.heure} : le compte est bon` : `Compté à ${calc.caisse.comptage.heure} : ${calc.caisse.comptage.ecart < 0 ? 'il manque' : 'il y a en plus'} ${fcfa(Math.abs(calc.caisse.comptage.ecart))}`) : 'Pas encore compté'}
          </div>
        </button>

        {multi && (
          <button data-testid="point-caisses" onClick={() => allerA('caissegerant', null, 'point')} className="carte cliquable group bord p-4 pl-5 text-left" style={{ "--bord": "#ffffff66" }}>
            <div className="flex items-center justify-between">
              <span className="text-xl text-white/70">Caisses des caissiers</span>
              <span className="text-xl font-bold text-braise">Voir ›</span>
            </div>
            <div className="chiffres text-[24px] font-bold leading-tight">{fcfa(calc.caisseTotale)} <span className="text-lg font-semibold text-white/55">en tout</span></div>
            {calc.caisses.filter((x) => x.cle).map((x) => (
              <div key={x.cle} className={`text-lg ${x.d.cloture ? (x.d.cloture.ecart === 0 ? 'text-argent' : 'text-[#ff7b7b]') : 'font-semibold text-braise'}`}>
                {x.nom} : {x.d.cloture ? `✓ clôturée à ${x.d.cloture.heure}${x.d.cloture.ecart === 0 ? '' : x.d.cloture.ecart < 0 ? `, il manque ${fcfa(-x.d.cloture.ecart)}` : `, ${fcfa(x.d.cloture.ecart)} de plus`}` : 'pas encore clôturée'}
              </div>
            ))}
          </button>
        )}

        {!restreint && <button onClick={() => allerA('depenses')} className="carte cliquable group bord p-4 pl-5 text-left" style={{ "--bord": "#ef4444" }}>
          <div className="flex items-center justify-between">
            <span className="text-xl text-white/70">Dépenses du jour</span>
            <span className="text-xl font-bold text-braise">Ajouter ›</span>
          </div>
          <div className="chiffres text-[24px] font-bold leading-tight text-[#ff7b7b]">{fcfa(calc.totalDepenses)}</div>
          <div className="mt-1 text-lg text-white/65">
            {calc.depenses.length === 0 ? 'Aucune dépense' : `(${calc.depenses.map((d) => `${d.label} ${nombre(d.montant)}`).join(' + ')})`}
          </div>
        </button>}
      </div>

      <div className="carte-argent relative mt-5 overflow-hidden p-6 text-center">
        <div className="text-xl font-bold uppercase tracking-[0.12em] text-white/85">{voirB ? 'Bénéfice réel du jour' : 'Total encaissé du jour'}</div>
        <div className="chiffres degrade-argent mt-1 text-[27px] font-bold leading-[1.05]" style={{ filter: 'drop-shadow(0 0 22px rgba(34,197,94,.45))' }}>
          {fcfa(benef)}
        </div>
        <div className="mx-auto mt-3 max-w-[300px] border-t border-white/15 pt-3 text-left text-lg">
          <div className="flex justify-between gap-2"><span className="text-white/70">Encaissé</span><span className="chiffres font-semibold">{fcfa(calc.totalVendu)}</span></div>
          {calc.ardoiseRecue > 0 && <div className="flex justify-between gap-2"><span className="text-white/70">Ardoises payées</span><span className="chiffres font-semibold text-argent">+ {fcfa(calc.ardoiseRecue)}</span></div>}
          {voirB && <div className="flex justify-between gap-2"><span className="text-white/70">Coût des boissons</span><span className="chiffres font-semibold text-[#ff7b7b]">− {fcfa(calc.coutMarchandises)}</span></div>}
          {voirB && <div className="flex justify-between gap-2"><span className="text-white/70">Dépenses</span><span className="chiffres font-semibold text-[#ff7b7b]">− {fcfa(calc.totalDepenses)}</span></div>}
        </div>
        {calc.ardoiseVendue > 0 && (
          <button onClick={() => allerA('ardoise')} className="mt-3 w-full rounded-xl border border-braise/40 bg-braise/10 p-2.5 text-left text-lg active:scale-[0.98]">
            <b className="text-braise">{fcfa(calc.ardoiseVendue)}</b> ont été mis sur l'ardoise pendant cette journée : ce n'est pas de l'argent encaissé. Ils reviendront dans le bénéfice quand les clients paieront. <span className="font-semibold text-braise">Voir l'ardoise ›</span>
          </button>
        )}
        {voirB && calc.sansAchat.length > 0 && (
          <button onClick={() => allerA('produits')} className="mt-3 w-full rounded-xl border border-braise/40 bg-braise/10 p-2.5 text-left text-lg active:scale-[0.98]">
            <b className="text-braise">Attention :</b> le prix d'achat de {calc.sansAchat.map((p) => p.nom).join(', ')} n'est pas noté. Le bénéfice est trop haut. <span className="font-semibold text-braise">Le noter ›</span>
          </button>
        )}
      </div>

      <h2 className="mb-2 mt-7 text-2xl font-bold tracking-tight">Qui doit te remettre ?</h2>
      <div className="flex flex-col gap-2 grille-pc">
        {/* un serveur qui n'a pris aucune commande n'apparaît pas */}
        {calc.lignesVente.filter((l) => l.sorties > 0).map((l) =>
          l.doit > 0 ? (
            <Carte key={l.id} className="flex items-center gap-3 !rounded-2xl !p-3 pl-4">
              <div className="min-w-0 flex-1">
                <div className="text-xl font-bold">{l.nom} doit te remettre</div>
                <div className="chiffres text-[19px] font-bold leading-tight text-braise">{nombre(l.doit)} FCFA</div>
                {l.aEncaisser > 0 && <div className="mt-0.5 text-base text-white/60">Reste : {nombre(l.aEncaisser)} FCFA</div>}
              </div>
              <button onClick={() => setRemise(l.id)} className="btn-argent min-h-11 shrink-0 rounded-2xl px-5 text-xl font-bold active:scale-95">
                A payé
              </button>
            </Carte>
          ) : (
            <Carte key={l.id} className="flex items-center gap-3 !rounded-2xl !p-4">
              {l.aEncaisser > 0 || l.impayes > 0 ? (
                <>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-braise/20 text-2xl font-bold text-braise">…</span>
                  <div className="min-w-0">
                    <div className="text-xl font-bold">{l.nom}</div>
                    <div className="text-lg text-white/75">Payé : {nombre(l.vendu)} FCFA</div>
                    {l.aEncaisser > 0 && <div className="text-lg font-semibold text-braise">Reste : {nombre(l.aEncaisser)} FCFA</div>}
                    {l.impayes > 0 && <div className="text-lg text-[#ff7b7b]">Laissé impayé : {nombre(l.impayes)} FCFA</div>}
                  </div>
                </>
              ) : (
                <>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-argent/20 text-2xl font-bold text-argent">✓</span>
                  <div className="min-w-0">
                    <div className="text-xl font-bold">{l.nom} a déjà payé</div>
                    <div className="chiffres text-lg text-white/75">Payé : {nombre(l.vendu)} FCFA</div>
                  </div>
                </>
              )}
            </Carte>
          ),
        )}
      </div>

      <ListeReleves />

      {restreint ? (
        // Plusieurs caissiers : le caissier clôture SA caisse, c'est le promoteur qui clôture la journée du bar
        <div className="mt-7">
          {calc.caisse.cloture ? <BandeauCloture cloture={calc.caisse.cloture} /> : <Bouton brille data-testid="cloturer-ma-caisse" className="min-h-[50px] rounded-2xl text-[16px] font-bold" onClick={() => setClotureCaisse(true)}>CLÔTURER MA CAISSE</Bouton>}
          <p data-testid="point-promoteur" className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-center text-lg text-white/70">Ici, ce sont tes serveurs et ta caisse. C’est le promoteur qui clôture la journée du bar.</p>
        </div>
      ) : (
      <div className="mt-7">
        {!etat.cloture && (
          <>
            <p className="mb-2 text-center text-lg text-white/60">Si une autre équipe prend le relais, change d’équipe : tu comptes le tiroir et la journée continue. Sinon, fais le point quand tu veux.</p>
            <Bouton variante="neutre" className="mb-2" data-testid="changer-equipe" onClick={() => setReleve(true)}>Changer d’équipe</Bouton>
          </>
        )}
        {etat.cloture && etat.reel && !etat.correction && (
          <Bouton variante="neutre" className="mb-2" onClick={() => setCorriger(true)}>Corriger cette journée</Bouton>
        )}
        {etat.cloture ? (
          <Bouton brille className="min-h-[50px] rounded-2xl text-2xl" onClick={() => dispatch({ type: 'NOUVELLE_JOURNEE', fond: calc.caisse.comptage?.compte ?? calc.caisse.attendu, jours: Object.fromEntries(Object.entries(calc.personnel).map(([id, p]) => [id, p.jours])) })}>
            NOUVELLE JOURNÉE
          </Bouton>
        ) : (
          <Bouton brille className="min-h-[50px] rounded-2xl text-[16px] font-bold" onClick={() => setConfirmer(true)}>
            CLÔTURER LA JOURNÉE
          </Bouton>
        )}
      </div>
      )}

      {clotureCaisse && <ClotureSheet onFermer={() => setClotureCaisse(false)} />}
      {releve && <ReleveSheet onFermer={() => setReleve(false)} />}

      {confirmer && (
        <Feuille titre="Faire le point maintenant ?" onFermer={() => setConfirmer(false)}>
          <div className="carte-argent !rounded-2xl p-4">
            <div className="text-lg text-white/80">{voirB ? 'Bénéfice réel du jour' : 'Total encaissé du jour'}</div>
            <div className="chiffres degrade-argent text-[24px] font-bold leading-tight">{fcfa(voirB ? calc.benefice : calc.totalVendu)}</div>
          </div>
          {debiteurs.length > 0 ? (
            <div className="mt-3 rounded-2xl border border-alerte/40 bg-alerte/15 p-4 text-xl font-bold">
              ⚠ Pas encore payé :
              {debiteurs.map((d) => (
                <div key={d.id} className="text-white">
                  {d.nom} : {fcfa(d.doit)}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-3 text-xl font-bold text-argent">✓ Tout le monde a payé.</div>
          )}
          {calc.momoDetail.nbAVerifier > 0 && (
            <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-lg text-white/75">Mobile Money pas encore vérifié : {fcfa(calc.momoDetail.aVerifier)} ({calc.momoDetail.nbAVerifier} paiements).</div>
          )}
          {ouvertes.length > 0 && (
            <div data-testid="caisses-pas-cloturees" className="mt-3 rounded-2xl border border-alerte/40 bg-alerte/15 p-4 text-xl font-bold">
              ⚠ Caisse{ouvertes.length > 1 ? 's' : ''} pas encore clôturée{ouvertes.length > 1 ? 's' : ''} : {ouvertes.map((x) => x.nom).join(', ')}
              <div className="mt-1 text-lg font-semibold text-white/75">Demande {ouvertes.length > 1 ? 'à ces caissiers' : 'à ce caissier'} de compter et clôturer. Si tu clôtures quand même, {ouvertes.length > 1 ? 'leurs caisses restent non comptées' : 'sa caisse reste non comptée'}.</div>
            </div>
          )}
          {!multi && !calc.caisse.comptage && (
            <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-lg text-white/75">Le tiroir n'a pas encore été compté.</div>
          )}
          {calc.nbOuvertes > 0 && (
            <div className="mt-3 rounded-2xl border border-alerte/40 bg-alerte/15 p-4 text-xl font-bold">
              ⚠ {calc.nbOuvertes} commande{calc.nbOuvertes > 1 ? 's' : ''} pas encore payée{calc.nbOuvertes > 1 ? 's' : ''} : {fcfa(calc.totalAEncaisser)}
              <div className="mt-1 text-lg font-semibold text-white/75">Si tu clôtures maintenant, elles seront notées impayées.</div>
            </div>
          )}
          {calc.lignesVente.some((l) => !l.fin && l.vendu > 0) && (
            <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-3 text-lg text-white/75">
              Fin de service pas faite : {calc.lignesVente.filter((l) => !l.fin && l.vendu > 0).map((l) => l.nom).join(', ')}
            </div>
          )}
          <Bouton
            brille
            className="mt-4 min-h-[48px] text-2xl"
            onClick={() => {
              const ok = dispatch({ type: 'CLOTURER' })
              setConfirmer(false)
              if (ok !== false) setBilan(true) // refusé (des lignes attendent d'être envoyées) : pas de bilan, le message explique
            }}
          >
            {ouvertes.length > 0 ? 'CLÔTURER QUAND MÊME' : 'OUI, CLÔTURER'}
          </Bouton>
          <Bouton variante="fantome" className="mt-2" onClick={() => setConfirmer(false)}>
            Pas encore
          </Bouton>
        </Feuille>
      )}

      {etat.reel && (
        <button onClick={() => allerA('historique')} className="mt-4 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Voir les journées passées et les corrections ›</button>
      )}
      {corriger && (
        <Motif
          titre="Corriger cette journée ?"
          intro={<p className="text-lg text-white/70">La journée est clôturée : elle ne bouge plus. Si tu as oublié une dépense ou qu'une remise est arrivée en retard, ouvre une correction. La version d'avant reste gardée, et le rapport sera marqué « corrigé après clôture ».</p>}
          choix={['Dépense oubliée', 'Remise reçue en retard', 'Erreur de saisie', 'Client qui a fini par payer']}
          bouton="Ouvrir la correction"
          ton="braise"
          onConfirmer={(motif) => { dispatch({ type: 'CORRECTION_OUVRIR', motif, heure: heureMaintenant() }); setCorriger(false) }}
          onFermer={() => setCorriger(false)}
        />
      )}
      {remise && <Remise serveurId={remise} onFermer={() => setRemise(null)} />}
      {bilan && <Bilan onFermer={() => setBilan(false)} />}
    </div>
  )
}
