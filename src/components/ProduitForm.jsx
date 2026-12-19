import { useState } from 'react'
import Motif from '../components/Motif.jsx'
import { useStore } from '../store.jsx'
import { Carte, Bouton, Titre, Feuille, Segment, Puce } from '../components/ui.jsx'
import { Art } from '../components/Art.jsx'
import ProduitForm from '../components/ProduitForm.jsx'
import { casiersEtBouteilles, casiersCourt, heureMaintenant, nombre, fcfa, motsDe } from '../utils'

// mots adaptés au conditionnement du produit
const mot = (s) => motsDe(s).gros
const motBout = (s) => motsDe(s).petit
const chiffres = (v, n = 4) => v.replace(/\D/g, '').slice(0, n)
const entier = (v) => parseInt(v, 10) || 0

function Ligne({ label, valeur, fort }) {
  return (
    <div className="py-1.5">
      <div className="text-lg text-white/65">{label}</div>
      <div className={`chiffres font-bold leading-tight ${fort ? 'text-[19px] text-braise' : 'text-xl'}`}>{valeur}</div>
    </div>
  )
}

// Un casier. Les bouteilles pleines brillent, les vendues s'éteignent. "fantome" = casier attendu (commandé, pas reçu).
function Casier({ pleines, alerte, taille, fantome }) {
  return (
    <div className={`grid ${taille > 12 ? 'grid-cols-6' : 'grid-cols-4'} gap-[3px] rounded-lg border p-1.5 ${fantome ? 'border-dashed border-white/25 opacity-45' : pleines === 0 ? 'border-white/5' : 'border-white/15'} bg-black/30`}>
      {Array.from({ length: taille }, (_, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < pleines ? (alerte ? 'bg-alerte shadow-[0_0_6px_rgba(239,68,68,.9)]' : 'bg-braise shadow-[0_0_6px_rgba(255,122,0,.9)]') : 'bg-white/10'}`} />
      ))}
    </div>
  )
}

// Une case où l'on écrit un nombre
function Champ({ id, label, valeur, set, suffixe, placeholder = '0', max = 4 }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-lg font-semibold text-white/75">{label}</label>
      <div className="flex items-center rounded-xl border-2 border-white/15 bg-white/5 pr-3 champ-cadre">
        <input id={id} inputMode="numeric" autoComplete="off" value={valeur} onChange={(e) => set(chiffres(e.target.value, max))} placeholder={placeholder} className="h-12 min-w-0 flex-1 bg-transparent px-3 text-[22px] font-bold text-white placeholder:text-white/30 focus:outline-none" />
        {suffixe && <span className="text-lg text-white/55">{suffixe}</span>}
      </div>
    </div>
  )
}

// ================== Ce qu'on peut faire avec UN produit (une seule fenêtre) ==================
function GererProduit({ stockId, onFermer, onFiche }) {
  const { etat, calc, dispatch } = useStore()
  const s = calc.stocks.find((x) => x.id === stockId)
  const produit = etat.produits.find((p) => p.id === stockId)
  const [ouvert, setOuvert] = useState(null) // 'recu' | 'compte' | 'alertes'
  const [nbRecu, setNbRecu] = useState('')
  const [plusRecu, setPlusRecu] = useState('') // bouteilles seules en plus des casiers
  const [cc, setCc] = useState('') // casiers comptés
  const [cb, setCb] = useState('') // bouteilles en plus
  const [bas, setBas] = useState(String(s.seuilCasiers))
  const [haut, setHaut] = useState(String(s.maxCasiers))
  const [taille, setTaille] = useState(s.taille)

  const casier = s.taille > 1
  const compteUnites = casier ? entier(cc) * s.taille + entier(cb) : entier(cc)
  const aCompte = cc !== '' || cb !== ''
  const ecart = compteUnites - Math.max(0, s.reste)
  const choix = [
    ['recu', '📦', "J'ai reçu des " + (casier ? `${mot(s)}s` : 'unités'), 'Une livraison est arrivée'],
    ['compte', '🔢', 'Je compte ce qu\'il reste', 'Pour vérifier le stock'],
    ['alertes', '🔔', 'Alertes', 'Quand prévenir ?'],
  ]

  return (
    <Feuille titre={s.nom} onFermer={onFermer}>
      <div className="flex items-center gap-3 rounded-xl bg-black/25 p-3">
        <div className={`shrink-0 ${s.art === 'bouteille' ? 'h-12 w-7' : 'h-9 w-12'}`}><Art produit={s} /></div>
        <div className="min-w-0">
          <div className="text-lg text-white/60">Il reste</div>
          <div className="chiffres text-[22px] font-bold leading-tight text-braise">{casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}</div>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        {choix.map(([id, ico, titre, sous]) => (
          <div key={id} className={`rounded-2xl border ${ouvert === id ? 'border-braise/50 bg-braise/[0.06]' : 'border-white/10 bg-white/[0.03]'}`}>
            <button onClick={() => setOuvert(ouvert === id ? null : id)} aria-expanded={ouvert === id} className="flex min-h-[60px] w-full items-center gap-3 px-3 text-left">
              <span className="text-2xl" aria-hidden="true">{ico}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold leading-tight">{titre}</span>
                <span className="block text-base text-white/55">{sous}</span>
              </span>
              <span className={`text-xl text-white/40 transition-transform ${ouvert === id ? 'rotate-90' : ''}`}>›</span>
            </button>

            {ouvert === 'recu' && id === 'recu' && (
              <div className="px-3 pb-3">
                <div className={casier ? 'grid grid-cols-2 gap-2' : ''}>
                  <Champ id="gs-recu" label={`Combien de ${casier ? `${mot(s)}s` : 'unités'} ?`} valeur={nbRecu} set={setNbRecu} suffixe={casier ? undefined : 'unités'} />
                  {casier && <Champ id="gs-recu-plus" label={`${motBout(s)[0].toUpperCase()}${motBout(s).slice(1)}s en plus`} valeur={plusRecu} set={setPlusRecu} />}
                </div>
                {casier && entier(nbRecu) + entier(plusRecu) > 0 && <div className="mt-1 text-base text-white/55">= {entier(nbRecu) * s.taille + entier(plusRecu)} {motBout(s)}s au total</div>}
                <Bouton brille={entier(nbRecu) + (casier ? entier(plusRecu) : 0) > 0} className={`mt-3 ${entier(nbRecu) + (casier ? entier(plusRecu) : 0) > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
                  if (entier(nbRecu) + (casier ? entier(plusRecu) : 0) <= 0) return dispatch({ type: 'TOAST', texte: 'Écris combien tu as reçu.', ton: 'erreur' })
                  dispatch({ type: 'AJOUTER_CASIERS', id: s.id, casiers: entier(nbRecu), plus: casier ? entier(plusRecu) : 0, heure: heureMaintenant() })
                  onFermer()
                }}>Ajouter au stock</Bouton>
                <p className="mt-2 text-base text-white/50">Tu avais passé une commande ? Va plutôt dans « À commander » et touche « Elle est arrivée ».</p>
              </div>
            )}

            {ouvert === 'compte' && id === 'compte' && (
              <div className="px-3 pb-3">
                <p className="mb-2 text-lg text-white/65">Compte ce qu'il y a vraiment au comptoir, puis écris-le.</p>
                {casier ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Champ id="gs-cc" label={s.unite === 'litre' ? 'Litres pleins' : s.unite === 'bouteille' ? 'Bouteilles pleines' : 'Casiers pleins'} valeur={cc} set={setCc} max={3} />
                    <Champ id="gs-cb" label={s.unite === 'litre' ? 'Verres en plus' : s.unite === 'bouteille' ? 'Doses en plus' : 'Bouteilles en plus'} valeur={cb} set={setCb} max={3} />
                  </div>
                ) : (
                  <Champ id="gs-cc" label="Combien il y en a ?" valeur={cc} set={setCc} suffixe="unités" />
                )}
                {aCompte && (
                  <div className={`mt-2 rounded-xl p-3 text-lg font-semibold ${ecart === 0 ? 'bg-argent/12 text-argent' : ecart < 0 ? 'bg-alerte/15 text-[#ff7b7b]' : 'bg-braise/12 text-braise'}`}>
                    <div className="text-white/70">L'app pensait : {Math.max(0, s.reste)} · Tu comptes : {compteUnites}</div>
                    {ecart === 0 ? '✓ Le compte est bon' : ecart < 0 ? `Il en manque ${-ecart}` : `Il y en a ${ecart} de plus`}
                  </div>
                )}
                <Bouton brille={aCompte} className={`mt-3 ${aCompte ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`} onClick={() => {
                  if (!aCompte) return dispatch({ type: 'TOAST', texte: 'Écris ce que tu as compté.', ton: 'erreur' })
                  dispatch({ type: 'STOCK_COMPTER', id: s.id, compte: compteUnites, heure: heureMaintenant() })
                  onFermer()
                }}>Corriger le stock</Bouton>
              </div>
            )}

            {ouvert === 'alertes' && id === 'alertes' && (
              <div className="px-3 pb-3">
                {s.unite ? <p className="mb-2 text-lg text-white/70">{s.unite === 'litre' ? `Tu le reçois au litre : 1 litre = ${s.taille} verres.` : `Tu le reçois à la bouteille : 1 bouteille = ${s.taille} doses.`}</p> : <div className="mb-2 text-lg font-semibold text-white/75">Comment tu le reçois ?</div>}
                <div className={s.unite ? 'hidden' : 'grid grid-cols-2 gap-2'}>
                  {[[12, 'Casier de 12'], [24, 'Casier de 24'], [6, 'Pack de 6'], [1, "À l'unité"]].map(([n, l]) => (
                    <button key={n} type="button" onClick={() => setTaille(n)} aria-pressed={taille === n} className={`min-h-11 rounded-xl border-2 px-1 text-lg font-semibold ${taille === n ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>{l}</button>
                  ))}
                </div>
                <div className="mt-3 grid gap-3">
                  <Champ id="gs-bas" label="Prévenir quand il en reste peu" valeur={bas} set={setBas} suffixe={taille > 1 ? `${mot(s)}s` : 'unités'} max={3} />
                  <Champ id="gs-trop" label="Prévenir quand il y en a trop" valeur={haut} set={setHaut} suffixe={taille > 1 ? `${mot(s)}s` : 'unités'} max={3} />
                </div>
                <Bouton brille className="mt-3" onClick={() => {
                  const b = Math.max(1, entier(bas))
                  dispatch({ type: 'PRODUIT_SAUVER', heure: heureMaintenant(), produit: { id: produit.id, nom: produit.nom, categorie: produit.categorie, prix: produit.prix, art: produit.art, etiquette: produit.etiquette, suivi: true, taille, recu: etat.stock[produit.id]?.recu ?? 0, seuil: b, max: Math.max(entier(haut), b + 1) } })
                  onFermer()
                }}>Enregistrer</Bouton>
              </div>
            )}
          </div>
        ))}
      </div>

      <button onClick={() => { onFermer(); onFiche(produit) }} className="mt-3 min-h-11 w-full rounded-xl text-lg font-semibold text-braise">Changer le nom ou le prix ›</button>
      <Bouton variante="fantome" className="mt-1" onClick={onFermer}>Fermer</Bouton>
    </Feuille>
  )
}

// ================== À commander : on écrit le nombre ==================
function ElleEstArrivee({ commande, onFermer }) {
  const { etat, dispatch } = useStore()
  const [vals, setVals] = useState(Object.fromEntries(Object.entries(commande.lignes).map(([k, q]) => [k, String(q)])))
  const [paiement, setPaiement] = useState('plustard')
  const fo = etat.fournisseurs.find((f) => f.id === commande.fournisseurId)
  const valeur = Object.entries(vals).reduce((t, [pid, v]) => t + entier(v) * (etat.produits.find((p) => p.id === pid)?.achat || 0), 0)
  const nom = (id) => etat.produits.find((p) => p.id === id)?.nom
  const mt = (id) => motsDe(etat.produits.find((p) => p.id === id)).gros
  return (
    <Feuille titre="La commande est arrivée" onFermer={onFermer}>
      <p className="mb-3 text-lg text-white/70">Écris ce que tu as vraiment reçu. Si tout est là, touche « Ajouter au stock ».</p>
      <div className="flex flex-col gap-2">
        {Object.entries(commande.lignes).map(([pid, q]) => (
          <div key={pid} className="flex items-center gap-3 rounded-xl bg-black/25 p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate text-xl font-bold">{nom(pid)}</div>
              <div className="text-base text-white/60">Tu avais commandé : {q} {mt(pid)}{q > 1 ? 's' : ''}</div>
            </div>
            <input id={`recu-${pid}`} aria-label={`Quantité reçue de ${nom(pid)}`} inputMode="numeric" autoComplete="off" value={vals[pid]} onChange={(e) => setVals({ ...vals, [pid]: chiffres(e.target.value, 3) })} className="h-12 w-20 rounded-xl border-2 border-white/15 bg-white/5 px-2 text-center text-[22px] font-bold text-white" />
          </div>
        ))}
      </div>
      {fo && valeur > 0 && (
        <>
          <div className="mt-4 rounded-xl bg-black/25 p-3">
            <div className="text-lg text-white/65">Cette livraison coûte</div>
            <div className="chiffres text-[24px] font-bold text-braise">{fcfa(valeur)}</div>
            <div className="text-base text-white/55">à payer à {fo.nom}</div>
          </div>
          <div className="mb-1 mt-3 text-lg font-semibold text-white/75">Tu paies comment ?</div>
          <div className="grid gap-2">
            {[['tiroir', "Avec l'argent du tiroir", 'La caisse du gérant baisse.'], ['ailleurs', 'Autrement (MoMo, banque, poche)', 'La caisse ne bouge pas.'], ['plustard', 'Plus tard', 'Ça devient une dette envers lui.']].map(([id, l, sous]) => (
              <button key={id} type="button" onClick={() => setPaiement(id)} aria-pressed={paiement === id} className={`rounded-xl border-2 p-3 text-left ${paiement === id ? 'border-braise bg-braise/15' : 'border-white/10 bg-white/5'}`}>
                <span className="block text-xl font-bold">{l}</span>
                <span className="block text-base text-white/55">{sous}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <Bouton variante="argent" brille className="mt-4" onClick={() => {
        dispatch({ type: 'COMMANDE_RECUE', id: commande.id, recus: Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, entier(v)])), paiement, heure: heureMaintenant() })
        onFermer()
      }}>Ajouter au stock</Bouton>
      <Bouton variante="fantome" className="mt-2" onClick={onFermer}>Pas encore</Bouton>
    </Feuille>
  )
}

function Commander() {
  const { etat, calc, dispatch } = useStore()
  // les produits presque finis ont déjà un chiffre proposé (sauf s'ils sont déjà commandés)
  const suggere = Object.fromEntries(calc.stocks.map((s) => [s.id, s.alerte && s.enCommande === 0 ? String(Math.max(1, Math.ceil((s.seuilCasiers * 3 * s.taille - s.reste) / s.taille))) : '']))
  const [q, setQ] = useState(suggere)
  const [arrivee, setArrivee] = useState(null)
  const lignes = calc.stocks.filter((s) => entier(q[s.id] || '') > 0)
  const attendues = etat.commandesF.filter((c) => c.statut === 'attendue')
  const nom = (id) => etat.produits.find((p) => p.id === id)?.nom
  const mt = (id) => motsDe(etat.produits.find((p) => p.id === id)).gros

  return (
    <div>
      <p className="mb-3 text-lg text-white/70">Écris combien de {[...new Set(calc.stocks.filter((s) => s.taille > 1).map((s) => `${motsDe(s).gros}s`))].join(' ou ') || 'unités'} tu veux commander. Laisse vide pour ne rien commander.</p>
      <div className="flex flex-col gap-2 grille-pc">
        {calc.stocks.map((s) => (
          <Carte key={s.id} className={`!rounded-2xl !p-3 ${s.alerte ? '!border-alerte/60' : ''}`}>
            <div className="flex items-center gap-3">
              <div className={`shrink-0 ${s.art === 'bouteille' ? 'h-11 w-6' : 'h-8 w-10'}`}><Art produit={s} /></div>
              <div className="min-w-0 flex-1">
                <div className="text-xl font-bold">{s.nom}</div>
                <div className={`text-base ${s.alerte ? 'font-semibold text-[#ff7b7b]' : 'text-white/60'}`}>{s.alerte ? 'Presque fini : ' : 'Il reste : '}{casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}</div>
                <div className="text-base text-white/45">{etat.fournisseurs.find((f) => f.id === s.fournisseurId)?.nom ?? 'Sans fournisseur'}</div>
              </div>
              <div className="text-right">
                <input
                  id={`cmd-f-${s.id}`}
                  aria-label={`Nombre de ${mot(s)}s de ${s.nom} à commander`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={q[s.id] || ''}
                  onChange={(e) => setQ({ ...q, [s.id]: chiffres(e.target.value, 3) })}
                  placeholder="0"
                  className={`h-12 w-[72px] rounded-xl border-2 bg-white/5 px-2 text-center text-[22px] font-bold text-white placeholder:text-white/30 ${entier(q[s.id] || '') > 0 ? 'border-braise' : 'border-white/15'}`}
                />
                <div className="mt-0.5 text-sm text-white/50">{mot(s)}s</div>
              </div>
            </div>
            {s.trop && <div className="mt-1 text-base font-semibold text-braise">Tu en as déjà beaucoup : pas besoin de commander.</div>}
            {s.enCommande > 0 && <div className="mt-1 text-base text-white/45">Déjà commandé : {s.casiersEnCommande} {mot(s)}{s.casiersEnCommande > 1 ? 's' : ''}, pas encore arrivé{s.casiersEnCommande > 1 ? 's' : ''}.</div>}
          </Carte>
        ))}
      </div>

      <Bouton
        brille={lignes.length > 0}
        className={`mt-4 ${lignes.length > 0 ? '' : '!bg-none !bg-white/10 !text-white/45 !shadow-none'}`}
        onClick={() => {
          if (lignes.length === 0) return dispatch({ type: 'TOAST', texte: 'Écris un nombre pour au moins un produit.', ton: 'erreur' })
          dispatch({ type: 'COMMANDE_ENREGISTRER', lignes: Object.fromEntries(lignes.map((s) => [s.id, entier(q[s.id])])), heure: heureMaintenant() })
          setQ({})
        }}
      >
        Enregistrer la commande
      </Bouton>
      {lignes.length > 0 && (() => {
        const cout = lignes.reduce((t, s) => t + entier(q[s.id]) * (s.achat || 0), 0)
        const sans = lignes.filter((s) => !(s.achat > 0))
        return (
          <div className="mt-2 rounded-xl bg-white/5 p-3 text-lg">
            {cout > 0 && <div>Cette commande coûtera environ <b className="chiffres text-braise">{nombre(cout)} FCFA</b>.</div>}
            {sans.length > 0 && <div className="text-base text-[#ffb36b]">Prix d'achat non noté pour : {sans.map((s) => s.nom).join(', ')}.</div>}
          </div>
        )
      })()}
      {lignes.length > 0 && (() => {
        const groupes = {}
        for (const s of lignes) { const fid = s.fournisseurId || ''; groupes[fid] = [...(groupes[fid] || []), s] }
        return (
          <div className="mt-2 rounded-xl bg-white/5 p-3 text-lg">
            <div className="mb-1 font-semibold text-white/80">{Object.keys(groupes).length > 1 ? `${Object.keys(groupes).length} commandes seront créées :` : 'Cette commande ira chez :'}</div>
            {Object.entries(groupes).map(([fid, l]) => {
              const fo = etat.fournisseurs.find((f) => f.id === fid)
              return <div key={fid || 'aucun'} className="text-white/70"><b className="text-white">{fo?.nom ?? 'Sans fournisseur'}</b>{fo?.tel ? <span className="chiffres"> · {fo.tel}</span> : ''} : {l.map((s) => s.nom).join(', ')}</div>
            })}
          </div>
        )
      })()}
      <p className="mt-2 text-center text-base text-white/50">Le stock ne monte que quand la commande arrive.</p>

      {attendues.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 text-xl font-bold text-white/60">Commandes qui n'ont pas encore été livrées ({attendues.length})</h3>
          <div className="flex flex-col gap-2">
            {attendues.map((c) => (
              <div key={c.id} className="rounded-2xl border border-dashed border-white/25 bg-white/[0.03] p-3 opacity-80">
                <div className="text-base font-semibold uppercase tracking-[0.12em] text-white/45">Commande de {c.heure}{c.fournisseurId ? ` · ${etat.fournisseurs.find((f) => f.id === c.fournisseurId)?.nom ?? ''}` : ''}</div>
                <div className="mt-1 text-lg text-white/65">{Object.entries(c.lignes).map(([pid, n]) => `${n} ${mt(pid)}${n > 1 ? 's' : ''} de ${nom(pid)}`).join(', ')}</div>
                <div className="mt-2 grid grid-cols-[1fr_auto] gap-2">
                  <Bouton variante="neutre" className="min-h-11 text-braise" onClick={() => setArrivee(c)}>Elle est arrivée</Bouton>
                  <button onClick={() => dispatch({ type: 'COMMANDE_ANNULER', id: c.id })} className="min-h-11 rounded-xl px-3 text-lg font-semibold text-[#ff7b7b]">Annuler</button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {arrivee && <ElleEstArrivee commande={arrivee} onFermer={() => setArrivee(null)} />}
    </div>
  )
}

// ================== Écarts de comptage : c'est toi qui tranches ==================
function EcartsStock() {
  const { etat, dispatch } = useStore()
  const [garder, setGarder] = useState(null)
  if (!etat.inventaire) return null
  const nom = (id) => etat.produits.find((p) => p.id === id)?.nom || id
  const lignes = Object.entries(etat.inventaire.lignes)
  const ouverts = lignes.filter(([, l]) => l.statut === 'ouvert')
  const mot = (l) => (l.ecart === 0 ? 'OK' : l.ecart < 0 ? `manque ${-l.ecart}` : `+${l.ecart}`)
  const suite = { ok: '', ouvert: '', corrige: ' (stock corrigé)', garde: ' (stock noté gardé)' }
  return (
    <div className="mb-3">
      {ouverts.map(([id, l]) => (
        <div key={id} className="mb-2 rounded-2xl border border-braise/50 bg-braise/10 p-3">
          <div className="text-xl font-bold text-braise">Écart à régler : {nom(id)}</div>
          <p className="text-lg text-white/75">À {l.heure}, tu as compté {l.compte}. L'app notait {l.theorique}, soit {l.ecart < 0 ? `${-l.ecart} en moins` : `${l.ecart} en plus`}. Le stock n'a pas bougé : c'est toi qui décides.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Bouton variante="neutre" className="!border-braise/60 text-braise" onClick={() => dispatch({ type: 'STOCK_ECART_REGLER', id, decision: 'corriger', heure: heureMaintenant() })}>Corriger le stock</Bouton>
            <Bouton variante="fantome" onClick={() => setGarder(id)}>Garder le stock noté</Bouton>
          </div>
        </div>
      ))}
      <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-lg text-white/75">
        <b className="text-white">Dernier comptage à {etat.inventaire.heure} :</b>{' '}
        {lignes.map(([id, l]) => `${nom(id)} ${mot(l)}${suite[l.statut] || ''}`).join(' · ')}
      </div>
      {garder && (
        <Motif
          titre={`Garder le stock noté de ${nom(garder)} ?`}
          intro={<p className="text-lg text-white/70">Le stock reste comme l'app le notait. L'écart de comptage reste écrit, avec ta raison.</p>}
          choix={['J’ai mal compté', 'Bouteilles retrouvées', 'Offert ou cassé, déjà noté ailleurs']}
          bouton="Garder le stock noté"
          ton="braise"
          onConfirmer={(motif) => { dispatch({ type: 'STOCK_ECART_REGLER', id: garder, decision: 'garder', motif, heure: heureMaintenant() }); setGarder(null) }}
          onFermer={() => setGarder(null)}
        />
      )}
    </div>
  )
}

// ================== Historique ==================
function Historique() {
  const { etat } = useStore()
  const nom = (id) => etat.produits.find((p) => p.id === id)?.nom
  const serveur = (id) => etat.serveurs.find((x) => x.id === id)?.nom
  const annulee = (ticketId) => etat.journal.find((j) => j.id === ticketId)?.statut === 'annulee'
  const statutCmd = (id) => etat.commandesF.find((c) => c.id === id)?.statut
  const liste = (l) => Object.entries(l).map(([id, q]) => `${q} ${nom(id)}`).join(', ')
  return (
    <ul className="flex flex-col gap-2 grille-pc">
      {etat.mouvements.map((m) => (
        <li key={m.id} className={`carte flex items-center gap-3 !rounded-xl !p-3 text-lg ${(m.type === 'sortie' && annulee(m.ticketId)) || m.type === 'commande' ? 'opacity-60' : ''}`}>
          <span className="chiffres text-white/55">{m.heure}</span>
          <span className="min-w-0 flex-1">
            {m.type === 'sortie' && <>{serveur(m.serveurId)} a pris <b>{liste(m.lignes)}</b>{annulee(m.ticketId) && <span className="text-[#ff7b7b]"> (annulée)</span>}</>}
            {m.type === 'retour' && <>{serveur(m.serveurId)} a retourné <b>{liste(m.lignes)}</b></>}
            {m.type === 'commande' && <span className="text-white/50">Commande : <b>{liste(m.lignes)}</b> ({statutCmd(m.commandeId) === 'recue' ? 'arrivée' : statutCmd(m.commandeId) === 'annulee' ? 'annulée' : 'pas encore arrivée'})</span>}
            {m.type === 'reception' && <>{m.correction ? 'Stock corrigé' : 'Livraison reçue'} : <b>{m.n > 0 ? '+' : ''}{m.n} {nom(m.produitId)}</b></>}
            {m.type === 'comptage' && <>Comptage de {nom(m.produitId)} : <b>{m.n === 0 ? 'aucun écart' : m.n < 0 ? `il manquait ${-m.n}` : `${m.n} en plus`}</b></>}
            {m.type === 'ajustement' && <>Stock corrigé après comptage : <b>{m.n > 0 ? '+' : ''}{m.n} {nom(m.produitId)}</b></>}
          </span>
          <span className={`text-xl font-bold ${m.type === 'sortie' ? 'text-braise' : m.type === 'commande' ? 'text-white/40' : m.type === 'comptage' ? 'text-white/60' : 'text-argent'}`}>{m.type === 'sortie' ? '↑' : m.type === 'commande' ? '…' : m.type === 'comptage' ? '≈' : m.type === 'ajustement' && m.n < 0 ? '↑' : '↓'}</span>
        </li>
      ))}
    </ul>
  )
}

// ================== Page Stock ==================
export default function Stock({ allerA }) {
  const { etat, calc } = useStore()
  const [vue, setVue] = useState('stock')
  const [gere, setGere] = useState(null)
  const [fiche, setFiche] = useState(null)
  const [ouverts, setOuverts] = useState({})
  const basculer = (id) => setOuverts((o) => ({ ...o, [id]: !o[id] }))

  return (
    <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 sans-barre">
      <Titre eyebrow="Tes boissons" sous="Touche un produit pour ajouter, compter ou régler son stock.">Stock</Titre>
      <Segment options={[['stock', 'Stocks', calc.nbAlertes], ['commande', 'À commander'], ['mouvements', 'Historique']]} valeur={vue} onChange={setVue} />

      {vue === 'commande' && <Commander />}
      {vue === 'mouvements' && <Historique />}

      {vue === 'stock' && (
        <>
          <EcartsStock />
          {calc.stocks.length === 0 && (
            <div className="carte p-4">
              <div className="text-xl font-bold">Aucun produit dont tu suis le stock</div>
              <p className="mt-1 text-lg text-white/65">Dans la carte, active « Suivre le stock » sur un produit pour qu'il apparaisse ici.</p>
              <Bouton variante="neutre" className="mt-3 text-braise" onClick={() => allerA('produits')}>Ouvrir la carte</Bouton>
            </div>
          )}
          <div className="cascade flex flex-col gap-4 grille-pc grille-pc-3 pc:gap-4">
            {calc.stocks.map((s) => {
              const pct = s.recu > 0 ? Math.max(0, Math.round((s.reste / s.recu) * 100)) : 0
              const nb = s.taille > 1 ? Math.ceil(s.recu / s.taille) : 0
              const ton = { bas: ['alerte', 'Bas'], trop: ['braise', 'Trop'], normal: ['argent', 'Normal'] }[s.niveau]
              const ouv = !!ouverts[s.id]
              return (
                <Carte key={s.id} className={`p-4 ${s.alerte ? '!border-alerte shadow-[0_0_40px_-12px_rgba(239,68,68,0.7)]' : ''}`}>
                  <button
                    type="button"
                    onClick={() => basculer(s.id)}
                    aria-expanded={ouv}
                    aria-controls={`stock-details-${s.id}`}
                    aria-label={`${ouv ? 'Replier' : 'Déplier'} le stock de ${s.nom}`}
                    className="flex w-full items-center gap-3 text-left active:opacity-80"
                  >
                    <div className={`shrink-0 ${s.art === 'bouteille' ? 'h-12 w-7' : 'h-9 w-12'}`}><Art produit={s} /></div>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-[19px] font-bold leading-tight tracking-tight">{s.nom}</h2>
                      <div className={`chiffres text-base font-bold leading-tight ${s.alerte ? 'text-[#ff7b7b]' : 'text-white/75'}`}>
                        {casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)}
                      </div>
                    </div>
                    <Puce ton={ton[0]}>{ton[1]}</Puce>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-white/50 transition-transform ${ouv ? 'rotate-180' : ''}`} aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>

                  {ouv && (
                    <div id={`stock-details-${s.id}`} className="mt-3">
                      <Bouton variante="neutre" className="mb-3 !border-braise/60 text-braise" onClick={() => setGere(s.id)}>
                        Gérer ce produit (stock, comptage, alertes)
                      </Bouton>

                      {s.alerte && (
                        <div className="mb-3 rounded-xl bg-alerte p-3 text-white shadow-[0_0_30px_-6px_rgba(239,68,68,0.8)]">
                          <div className="text-xl font-bold">⚠ Commande demain !</div>
                          <div className="text-lg font-semibold">Il te reste moins de {s.seuilCasiers} {mot(s)}{s.seuilCasiers > 1 ? 's' : ''} de {s.nom}.</div>
                        </div>
                      )}
                      {s.trop && (
                        <div className="mb-3 rounded-xl border border-braise/50 bg-braise/10 p-3">
                          <div className="text-xl font-bold text-braise">Trop de stock</div>
                          <div className="text-lg text-white/80">Tu as plus de {s.maxCasiers} {mot(s)}s de {s.nom}. Ne commande pas, et pense à une promo pour en vendre plus.</div>
                          <Bouton variante="neutre" className="mt-2 !border-braise/60 text-braise" onClick={() => allerA('promotions', 'nouveau:' + s.id)}>Faire une promo</Bouton>
                        </div>
                      )}
                      {nb > 0 && (
                        <div className="mb-3 flex flex-wrap gap-1.5" aria-hidden="true">
                          {Array.from({ length: nb }, (_, i) => (
                            <Casier key={i} taille={s.taille} pleines={Math.max(0, Math.min(s.taille, s.reste - i * s.taille))} alerte={s.alerte} />
                          ))}
                          {s.taille > 1 && Array.from({ length: Math.min(s.casiersEnCommande, 12) }, (_, i) => (
                            <Casier key={`f${i}`} fantome taille={s.taille} pleines={0} />
                          ))}
                        </div>
                      )}

                      <Ligne label="Reçu ce matin :" valeur={casiersEtBouteilles(s.recu, s.taille, s.unite)} />
                      <Ligne label="Vendu :" valeur={s.taille > 1 ? `${s.vendu} ${motBout(s)}s (${casiersCourt(s.vendu, s.taille, s.unite)})` : `${s.vendu} unité${s.vendu > 1 ? 's' : ''}`} />
                      <Ligne label="Il reste :" valeur={casiersEtBouteilles(Math.max(0, s.reste), s.taille, s.unite)} fort />
                      {s.enCommande > 0 && (
                        <div className="my-1 rounded-xl border border-dashed border-white/25 bg-white/[0.03] p-2.5 text-lg text-white/50">
                          Commandé : +{casiersEtBouteilles(s.enCommande, s.taille, s.unite)} <span className="text-white/35">(pas encore arrivé, pas dans le stock)</span>
                        </div>
                      )}
                      {s.taille > 1 && !s.unite && <Ligne label="Vides à retourner :" valeur={`${s.vendu} bouteilles`} />}

                      <div className="mt-2 h-4 w-full overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                        <div className={`h-full rounded-full transition-all duration-700 ${s.alerte ? 'bg-alerte' : 'bg-gradient-to-r from-[#ff9a3d] to-braise'}`} style={{ width: `${pct}%`, boxShadow: `0 0 16px ${s.alerte ? 'rgba(239,68,68,.8)' : 'rgba(255,122,0,.8)'}` }} />
                      </div>
                      <div className="mt-1 text-lg text-white/65">{pct} % du stock restant</div>
                    </div>
                  )}
                </Carte>
              )
            })}
          </div>
        </>
      )}

      {gere && <GererProduit key={gere} stockId={gere} onFermer={() => setGere(null)} onFiche={setFiche} />}
      {fiche && <ProduitForm key={fiche.id} produit={fiche} onFermer={() => setFiche(null)} />}
    </div>
  )
}
