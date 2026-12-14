import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store.jsx'
import Braises from '../components/Braises.jsx'
import { LogoHorizontal } from '../components/ui.jsx'
import { useCompteur } from '../hooks.js'
import { entrerDemoVisite } from '../deconnexion.js'
import { fcfa } from '../utils'

// Page d'accueil : ce que BarPoint fait vraiment, en mouvement. Tout est dessiné ici (pas d'image, pas de script externe).
// Les chiffres des maquettes sont des exemples, c'est écrit sous la première.

// Apparaît en douceur quand on arrive dessus en défilant
function Revele({ children, delai = 0, className = '', as: Balise = 'div', ...p }) {
  const ref = useRef(null)
  const [vu, setVu] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setVu(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVu(true); io.disconnect() } }, { threshold: 0.18 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return <Balise ref={ref} className={`revele ${vu ? 'vu' : ''} ${className}`} style={{ '--d': `${delai}s` }} {...p}>{children}</Balise>
}

const Badge = ({ children }) => (
  <span className="inline-flex items-center gap-2 rounded-full border border-braise/40 bg-braise/10 px-3 py-1 text-base font-bold text-braise">
    <span className="h-1.5 w-1.5 rounded-full bg-braise tictac" aria-hidden="true" />{children}
  </span>
)

function Numero({ n, titre, texte, children }) {
  return (
    <Revele className="mb-12">
      <div className="mb-3 flex items-center gap-3">
        <span className="chiffres flex h-9 w-9 items-center justify-center rounded-full border border-braise/50 bg-braise/10 text-xl font-bold text-braise">{n}</span>
        <h3 className="text-[19px] font-bold leading-tight tracking-tight">{titre}</h3>
      </div>
      <p className="mb-4 text-xl text-white/70">{texte}</p>
      {children}
    </Revele>
  )
}

// ---------- maquette du téléphone, en haut ----------
function Telephone() {
  const total = useCompteur(184500, { depart: 0, duree: 1600 })
  const barres = [38, 52, 44, 68, 60, 86, 100]
  return (
    <div className="relative mx-auto mt-8 w-[236px]" aria-hidden="true">
      <div className="pointer-events-none absolute -inset-8 rounded-full bg-braise/20 blur-3xl" />
      <div className="flotte relative rounded-[34px] border border-white/15 bg-[#141416] p-2 shadow-[0_30px_80px_-20px_rgba(255,106,0,0.45)]">
        <div className="rounded-[26px] bg-[#0c0c0e] p-3">
          <div className="mx-auto mb-3 h-1 w-14 rounded-full bg-white/15" />
          <div className="text-sm font-bold uppercase tracking-widest text-white/45">Aujourd’hui</div>
          <div className="chiffres degrade-braise text-[27px] font-bold leading-none">{fcfa(total)}</div>
          <div className="mt-1 text-sm text-argent">Tout est encaissé</div>
          <div className="mt-3 flex h-14 items-end gap-1.5">
            {barres.map((h, i) => (
              <div key={i} className="barre-l w-full rounded-t-md bg-gradient-to-t from-braise/60 to-braise" style={{ height: `${h}%`, animation: 'barre-monte 1s cubic-bezier(0.2,0.7,0.2,1) both', animationDelay: `${0.4 + i * 0.08}s` }} />
            ))}
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            {[['Kokou', '3 casiers', '+ 18 500'], ['Afi', '2 casiers', '+ 12 000'], ['Séna', '1 casier', 'à voir']].map(([n, c, m], i) => (
              <div key={n} className="entre flex items-center justify-between rounded-xl bg-white/5 px-2.5 py-1.5 text-sm" style={{ animationDelay: `${0.9 + i * 0.15}s` }}>
                <span className="font-bold">{n}</span><span className="text-white/50">{c}</span>
                <span className={`chiffres font-bold ${m === 'à voir' ? 'text-braise' : 'text-argent'}`}>{m}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="toast-landing absolute -right-5 top-24 z-10 rounded-2xl border border-argent/40 bg-[#0f1a13] px-3 py-2 text-sm font-bold text-argent shadow-xl">
        MTN MoMo reçu : 7 500 FCFA
      </div>
    </div>
  )
}

// ---------- les 4 gros morceaux ----------
function MaquettePrises() {
  const lignes = [['Kokou', 'Castel x 2 casiers', 'noté'], ['Afi', 'Flag x 1 casier', 'noté'], ['Séna', 'Coca x 1 casier', 'noté']]
  return (
    <div className="carte !p-3">
      {lignes.map(([n, d, e], i) => (
        <Revele key={n} delai={0.1 + i * 0.15} className="flex items-center justify-between border-b border-white/8 py-2 last:border-0">
          <div><div className="text-xl font-bold">{n}</div><div className="text-base text-white/55">{d}</div></div>
          <span className="rounded-full bg-argent/15 px-2.5 py-0.5 text-base font-bold text-argent">{e}</span>
        </Revele>
      ))}
    </div>
  )
}

function MaquetteMomo() {
  return (
    <div className="carte !p-3">
      <div className="flex items-center justify-between">
        <div><div className="text-xl font-bold">Paiement MTN MoMo</div><div className="chiffres text-base text-white/55">Table 4 · 7 500 FCFA</div></div>
        <span className="rounded-full border border-braise/40 bg-braise/10 px-2.5 py-0.5 text-base font-bold text-braise">À vérifier</span>
      </div>
      <Revele delai={0.2} className="mt-3 rounded-xl bg-white/5 p-2.5 text-base text-white/70">Tu regardes ton téléphone : le SMS est bien arrivé ? Tu confirmes, et c'est compté.</Revele>
      <Revele delai={0.4} className="mt-2 rounded-xl bg-argent/15 py-2 text-center text-xl font-bold text-argent">Confirmé : compté dans la caisse</Revele>
    </div>
  )
}

function MaquetteStock() {
  const l = [['Castel', 72, 'text-argent'], ['Flag', 38, 'text-argent'], ['Coca', 14, 'text-braise'], ['Eau', 6, 'text-[#ff7b7b]']]
  return (
    <div className="carte !p-3">
      {l.map(([n, w, c], i) => (
        <div key={n} className="mb-2.5 last:mb-0">
          <div className="mb-1 flex justify-between text-base"><span className="font-bold">{n}</span><span className={`font-bold ${c}`}>{w <= 15 ? 'Bientôt fini' : 'Ça va'}</span></div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
            <div className="jauge-l h-full rounded-full bg-gradient-to-r from-braise/70 to-braise" style={{ '--w': `${w}%`, '--d': `${0.2 + i * 0.12}s`, width: `${w}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function MaquetteSoir() {
  return (
    <div className="carte-braise !p-4">
      <div className="text-base font-bold uppercase tracking-widest text-white/60">Le Point</div>
      <div className="mt-2 flex justify-between text-xl"><span className="text-white/70">Ventes</span><span className="chiffres font-bold">184 500</span></div>
      <div className="flex justify-between text-xl"><span className="text-white/70">Glace, gaz, poisson</span><span className="chiffres font-bold text-[#ff7b7b]">- 9 000</span></div>
      <div className="flex justify-between text-xl"><span className="text-white/70">Achat des boissons</span><span className="chiffres font-bold text-[#ff7b7b]">- 112 000</span></div>
      <div className="my-2 h-px bg-white/20" />
      <div className="flex items-baseline justify-between"><span className="text-xl font-bold">Ton vrai bénéfice</span><span className="chiffres degrade-argent text-[22px] font-bold">63 500</span></div>
    </div>
  )
}

const AUSSI = [
  ['Ardoise', 'Qui te doit quoi, et depuis quand.'],
  ['Équipe', 'Tes serveurs, leurs droits, leur journée.'],
  ['Fournisseurs', 'Ce que tu commandes et ce que tu dois.'],
  ['Charges du mois', 'Loyer, électricité, internet : payé ou pas, même en plusieurs fois.'],
  ['Promotions', 'Un prix du jour, un lot, c\'est vite posé.'],
  ['Rapports', 'Ta semaine, ton mois, tes meilleurs jours.'],
]

const MOTS = ['Prises des serveurs', 'MTN MoMo', 'Moov Money', 'Celtiis Cash', 'Casiers et vides', 'Le Point', 'Ardoise', 'Charges du mois', 'Vrai bénéfice', 'Sans internet']

// sortie = la personne vient de se déconnecter : même page, mais sans la démo (son bar est resté sur le téléphone)
export default function Landing({ allerA, onConnexion, sortie = false, onQuitter = () => {}, onSansCompte = null }) {
  const { etat, dispatch, nuage } = useStore()
  const entrer = (vers, mode) => { onQuitter(); if (etat.intro) dispatch({ type: 'FIN_INTRO' }); if (vers) allerA(vers, mode) }
  const demo = () => entrer(null)
  const seConnecter = () => { if (etat.intro) dispatch({ type: 'FIN_INTRO' }); onConnexion('connexion') }
  const creer = () => { if (!nuage.disponible) return entrer('sauvegarde'); if (etat.intro) dispatch({ type: 'FIN_INTRO' }); onConnexion('creer') }
  const [haut, setHaut] = useState(true)
  // les deux boutons principaux : (Créer mon bar, Essayer la démo), ou (Se connecter, Créer mon bar) après une déconnexion
  const portes = (barre) => {
    const g = barre ? 'min-h-12 flex-1 text-[14px]' : 'min-h-[52px] w-full text-[15px] tracking-tight'
    const base = 'flex items-center justify-center rounded-2xl font-bold active:scale-[0.97]'
    const [A, B] = sortie ? [['Se connecter', seConnecter], ['Créer mon bar', creer]] : [['Créer mon bar', creer], ['Essayer la démo', demo]]
    return (
      <>
        <button onClick={A[1]} className={`btn-braise ${barre ? '' : 'brille'} ${base} ${g}`}>{A[0]}</button>
        <button onClick={B[1]} className={`btn-verre ${base} ${g}`}>{B[0]}</button>
        {sortie && nuage.disponible && !barre && <button onClick={entrerDemoVisite} data-testid="voir-demo" className="mt-2 min-h-11 w-full rounded-2xl text-[15px] font-semibold text-white/70 underline underline-offset-4 active:scale-[0.97]">Voir la démo</button>}
      </>
    )
  }

  return (
    <div
      className="absolute inset-0 z-[60] overflow-y-auto overflow-x-hidden bg-[#0a0a0b] sans-barre"
      onScroll={(e) => setHaut(e.currentTarget.scrollTop < 24)}
      data-testid="landing"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[640px]" style={{ background: 'radial-gradient(90% 55% at 50% 0%, rgba(255,122,0,.2), transparent 70%)' }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] overflow-hidden"><Braises densite={30} /></div>

      {/* haut de page, qui reste visible */}
      <header className={`sticky top-0 z-20 flex items-center justify-between px-5 py-3 transition-colors ${haut ? '' : 'border-b border-white/10 bg-[#0a0a0b]/90 backdrop-blur'}`}>
        <LogoHorizontal hauteur={36} />
        {!sortie && <button onClick={seConnecter} className="min-h-11 rounded-xl border border-white/20 px-4 text-xl font-bold text-white active:scale-[0.97]">Se connecter</button>}
      </header>

      <main className="relative z-10 mx-auto w-full max-w-xl px-5 pb-32">
        {/* 1. l'accroche */}
        <section className="pt-6 text-center">
          {sortie && (
            <div className="entre mb-5 rounded-2xl border border-white/15 bg-white/5 p-3 text-left text-lg text-white/80" data-testid="mot-deconnecte">
              <b>Tu es déconnecté.</b> Ton bar{nuage.bar?.nom || etat.nomBar ? ` « ${nuage.bar?.nom || etat.nomBar} »` : ''} reste sur ce téléphone. Connecte-toi pour le retrouver.
              {onSansCompte && <button onClick={onSansCompte} className="mt-2 block min-h-11 font-bold text-braise underline underline-offset-4">Ouvrir mon bar sans me connecter</button>}
            </div>
          )}
          <div className="entre"><Badge>Pour les bars du Bénin</Badge></div>
          <h1 className="entre mt-4 text-[27px] font-bold leading-[1.08] tracking-tight" style={{ animationDelay: '0.1s' }}>
            Chaque jour, tu sais
            <br /><span className="degrade-braise">combien on te doit.</span>
          </h1>
          <p className="entre mx-auto mt-4 max-w-sm text-xl text-white/75" style={{ animationDelay: '0.2s' }}>
            Ce que prend chaque serveur, l'argent reçu en espèces ou en Mobile Money, les casiers, ton vrai bénéfice. Sur ton téléphone, même sans internet.
          </p>
          <div className="entre mt-6 flex flex-col gap-3" style={{ animationDelay: '0.3s' }}>
            {portes(false)}
          </div>
          <ul className="entre mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-base text-white/60" style={{ animationDelay: '0.4s' }}>
            {['Marche sans internet', 'Espèces et Mobile Money', 'Démo sans inscription'].map((t) => <li key={t}><span className="text-argent" aria-hidden="true">✓ </span>{t}</li>)}
          </ul>
          <Telephone />
          <p className="mt-6 text-base text-white/40">Aperçu illustratif : les noms et les chiffres sont des exemples.</p>
        </section>

        {/* 2. les mots, qui défilent */}
        <div className="-mx-5 mt-10 -rotate-2 overflow-hidden border-y border-braise/30 bg-braise/10 py-3" aria-hidden="true">
          <div className="defile gap-8 whitespace-nowrap text-xl font-bold text-braise/90">
            {[...MOTS, ...MOTS].map((m, i) => <span key={i} className="flex items-center gap-8">{m}<span className="text-white/25">●</span></span>)}
          </div>
        </div>

        {/* 3. avant, après */}
        <section className="mt-14">
          <Revele><h2 className="text-center text-[21px] font-bold leading-tight tracking-tight">Fini les comptes <span className="degrade-braise">au hasard</span></h2></Revele>
          <div className="mt-6 flex flex-col gap-3">
            <Revele className="carte !p-4">
              <div className="mb-2 text-base font-bold uppercase tracking-widest text-white/45">Avant</div>
              {['Le cahier qui se perd', 'Un serveur qui dit « j\'ai tout rendu »', 'Le stock compté de mémoire', 'Le bénéfice deviné'].map((t, i) => (
                <div key={t} className="py-1 text-xl text-white/60"><span className="raye" style={{ '--d': `${0.3 + i * 0.25}s` }}>{t}</span></div>
              ))}
            </Revele>
            <Revele delai={0.15} className="carte-braise !p-4">
              <div className="mb-2 text-base font-bold uppercase tracking-widest text-braise">Avec BarPoint</div>
              {['Chaque prise est notée, avec le nom du serveur', 'À la fermeture, tu vois ce que chacun doit te remettre', 'Les casiers et les vides sont comptés', 'Tu connais ton vrai bénéfice du jour'].map((t) => (
                <div key={t} className="flex gap-2 py-1 text-xl"><span className="font-bold text-argent" aria-hidden="true">✓</span><span>{t}</span></div>
              ))}
            </Revele>
          </div>
        </section>

        {/* 4. ce que l'app fait, bloc par bloc */}
        <section className="mt-16">
          <Revele><h2 className="mb-8 text-center text-[21px] font-bold leading-tight tracking-tight">Ce que BarPoint fait <span className="degrade-argent">pour de vrai</span></h2></Revele>
          <Numero n="1" titre="Tu notes ce que chaque serveur prend" texte="Un serveur vient chercher des boissons : tu notes en deux touches. Tu sais à tout moment ce qu'il te doit.">
            <MaquettePrises />
          </Numero>
          <Numero n="2" titre="L'argent reçu, en espèces ou en MoMo" texte="MTN MoMo, Moov Money, Celtiis Cash. Un paiement Mobile Money reste « à vérifier » tant que tu n'as pas confirmé le SMS.">
            <MaquetteMomo />
          </Numero>
          <Numero n="3" titre="Le stock, sans le compter à la main" texte="Tes casiers, tes vides à rendre, ce qui va manquer. L'app te prévient avant la rupture.">
            <MaquetteStock />
          </Numero>
          <Numero n="4" titre="Le point et ton vrai bénéfice" texte="Les ventes, moins la glace, le gaz, le poisson et ce que tu as acheté. Ce qui reste est à toi.">
            <MaquetteSoir />
          </Numero>
        </section>

        {/* 5. et aussi */}
        <section className="mt-4">
          <Revele><h2 className="mb-5 text-center text-[21px] font-bold leading-tight tracking-tight">Et aussi</h2></Revele>
          <div className="grid grid-cols-2 gap-3">
            {AUSSI.map(([t, d], i) => (
              <Revele key={t} delai={(i % 2) * 0.1} className="carte !p-3">
                <div className="text-xl font-bold">{t}</div>
                <div className="mt-1 text-base text-white/60">{d}</div>
              </Revele>
            ))}
          </div>
        </section>

        {/* 6. pensé pour le terrain */}
        <section className="mt-16">
          <Revele><h2 className="mb-5 text-center text-[21px] font-bold leading-tight tracking-tight">Pensé pour le <span className="degrade-braise">terrain</span></h2></Revele>
          <div className="flex flex-col gap-3">
            {[
              ['Sur ton téléphone', 'Pas d\'ordinateur ni de caisse. Tu l\'installes comme une application.'],
              ['Il tient quand le réseau coupe', 'Tout continue sans internet. Ça part en ligne dès que ça revient.'],
              ['Tes données restent à toi', 'Seul ton compte relit ton bar. Rien ne s\'efface : une erreur se corrige en laissant une trace.'],
              ['En FCFA, en français', 'Tes prix, ton Mobile Money, tes mots.'],
            ].map(([t, d], i) => (
              <Revele key={t} delai={i * 0.08} className="carte flex gap-3 !p-4">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-argent/15 text-xl font-bold text-argent" aria-hidden="true">✓</div>
                <div><div className="text-2xl font-bold leading-tight">{t}</div><div className="mt-1 text-lg text-white/65">{d}</div></div>
              </Revele>
            ))}
          </div>
        </section>

        {/* 7. démarrer */}
        <section className="mt-16">
          <Revele><h2 className="mb-5 text-center text-[21px] font-bold leading-tight tracking-tight">Prêt en 3 étapes</h2></Revele>
          <ol className="flex flex-col gap-3">
            {[
              ['Crée ton bar', 'Le nom du bar, une adresse e-mail, un mot de passe.'],
              ['Ajoute ton équipe et ta carte', 'Tes serveurs, tes boissons, tes prix.'],
              ['Ouvre ta première journée', 'Tu notes. Quand tu veux, tu fais le point.'],
            ].map(([t, d], i) => (
              <Revele as="li" key={t} delai={i * 0.12} className="carte flex items-center gap-4 !p-4">
                <span className="chiffres degrade-braise text-[30px] font-bold leading-none">{i + 1}</span>
                <div><div className="text-2xl font-bold leading-tight">{t}</div><div className="mt-0.5 text-lg text-white/65">{d}</div></div>
              </Revele>
            ))}
          </ol>
        </section>

        {/* 8. dernier appel */}
        <Revele className="carte-braise mt-14 !p-5 text-center">
          <h2 className="text-[21px] font-bold leading-tight tracking-tight">Aujourd’hui, sache combien on te doit.</h2>
          <p className="mt-2 text-xl text-white/75">Regarde d'abord la démo, avec de fausses données. Ou crée ton bar tout de suite.</p>
          <div className="mt-5 flex flex-col gap-3">
            {portes(false)}
            {!sortie && <button onClick={seConnecter} className="min-h-11 text-xl font-bold text-white/70 underline underline-offset-4">J'ai déjà un compte</button>}
          </div>
        </Revele>
      </main>

      {/* barre du bas, toujours à portée du pouce */}
      {!haut && <div className="sticky bottom-0 z-20 border-t border-white/10 bg-[#0a0a0b]/92 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-xl gap-3">
          {portes(true)}
        </div>
      </div>}
    </div>
  )
}
