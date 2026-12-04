import { useRef, useState } from 'react'
import { useStore } from '../store.jsx'
import Braises from '../components/Braises.jsx'
import { Logo } from '../components/ui.jsx'
import { useCompteur } from '../hooks.js'
import { fcfa } from '../utils'

function Marque() {
  return (
    <div className="flex items-center gap-2 text-2xl font-bold tracking-tight">
      <Logo taille={30} /> BarPoint
    </div>
  )
}

function Slide1() {
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div className="entre text-xl font-bold uppercase tracking-[0.22em] text-braise">Fermeture du bar</div>
      <div className="entre degrade-braise chiffres my-2 text-[58px] font-bold leading-none" style={{ animationDelay: '0.1s', filter: 'drop-shadow(0 0 30px rgba(255,122,0,.45))' }}>
        01:30
      </div>
      <h1 className="entre text-[22px] font-bold leading-[1.05] tracking-tight" style={{ animationDelay: '0.25s' }}>
        Le dernier client est parti.
        <br />
        <span className="text-white/60">Qui te doit combien ?</span>
      </h1>
      <p className="entre mt-5 text-xl text-white/75" style={{ animationDelay: '0.4s' }}>
        Plusieurs serveurs, des dizaines de bouteilles sorties. Et tu fais les comptes au hasard.
      </p>
    </div>
  )
}

function Slide2() {
  const [perte, setPerte] = useState(5000)
  const mois = useCompteur(perte * 30, { depart: 0, duree: 600 })
  const an = useCompteur(perte * 360, { depart: 0, duree: 900 })
  return (
    <div className="flex flex-1 flex-col justify-center">
      <h1 className="entre text-[19px] font-bold leading-[1.05] tracking-tight">
        Combien tu perds
        <br />
        <span className="degrade-braise">sans le savoir ?</span>
      </h1>
      <p className="entre mt-3 text-xl text-white/70 [@media(max-height:720px)]:hidden" style={{ animationDelay: '0.1s' }}>
        Une bouteille offerte, 1 000 FCFA gardé. Bouge le curseur.
      </p>

      <div className="entre mt-5" style={{ animationDelay: '0.2s' }}>
        <div className="flex items-baseline justify-between">
          <label htmlFor="perte" className="text-xl font-bold text-white/80">Perdu par soir</label>
          <span className="chiffres text-3xl font-bold text-braise">{fcfa(perte)}</span>
        </div>
        <input
          id="perte"
          type="range"
          min="1000"
          max="30000"
          step="1000"
          value={perte}
          onChange={(e) => setPerte(+e.target.value)}
          className="curseur mt-4"
          aria-valuetext={fcfa(perte)}
        />
        <div className="mt-2 flex justify-between text-base text-white/50">
          <span>1 000</span>
          <span>30 000</span>
        </div>
      </div>

      <div className="entre carte-braise mt-5 p-4" style={{ animationDelay: '0.3s' }}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold text-white/70">Par mois (30 soirs)</span>
          <span className="chiffres text-[16px] font-bold">{fcfa(mois)}</span>
        </div>
        <div className="my-2 h-px bg-white/15" />
        <div className="text-lg font-bold text-white/70">Par an</div>
        <div className="chiffres text-[clamp(18px,6vw,22px)] font-bold leading-tight text-[#ff6b6b]" style={{ textShadow: '0 0 30px rgba(239,68,68,.5)' }}>{fcfa(an)}</div>
      </div>
    </div>
  )
}

function Slide3() {
  const lignes = [
    ['Ce que chaque serveur prend', 'Quand un serveur vient demander des boissons, tu notes. Le soir, tu sais ce qu\'il te doit.'],
    ['Un clic à la fermeture', 'Tu vois ce que chaque serveur doit te remettre, avant qu\'il parte.'],
    ['Casiers et vrai bénéfice', 'Casiers comptés, vides à rendre, ventes moins glace, poisson et gaz.'],
  ]
  return (
    <div className="flex flex-1 flex-col justify-center">
      <h1 className="entre text-[21px] font-bold leading-[1.05] tracking-tight">
        Chaque soir,
        <br />
        <span className="degrade-argent">tu sais combien on te doit.</span>
      </h1>
      <div className="mt-7 flex flex-col gap-3">
        {lignes.map(([t, d], i) => (
          <div key={t} className="entre carte flex gap-4 p-4" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-argent/15 text-2xl font-bold text-argent">✓</div>
            <div>
              <div className="text-2xl font-bold leading-tight">{t}</div>
              <div className="mt-1 text-lg text-white/70">{d}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Pitch() {
  const { dispatch } = useStore()
  const [i, setI] = useState(0)
  const x0 = useRef(null)
  const fin = () => dispatch({ type: 'FIN_INTRO' })
  const suivant = () => (i < 2 ? setI(i + 1) : fin())

  return (
    <div
      className="absolute inset-0 z-[60] flex flex-col overflow-hidden bg-[#0a0a0b]"
      onTouchStart={(e) => (x0.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (x0.current == null) return
        const dx = e.changedTouches[0].clientX - x0.current
        if (dx < -60 && i < 2) setI(i + 1)
        if (dx > 60 && i > 0) setI(i - 1)
        x0.current = null
      }}
    >
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(90% 50% at 50% 105%, rgba(255,106,0,.45), transparent 65%), radial-gradient(70% 30% at 50% -5%, rgba(255,122,0,.14), transparent 70%)' }} />
      <Braises densite={44} />

      <div className="relative z-10 flex items-center justify-between px-5 pt-5">
        <Marque />
        <button onClick={fin} className="min-h-11 rounded-xl px-3 text-lg font-bold text-white/60 active:text-white">
          Passer
        </button>
      </div>

      <div key={i} className="relative z-10 flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-6 py-2 lg:mx-auto lg:max-w-xl">
        {i === 0 && <Slide1 />}
        {i === 1 && <Slide2 />}
        {i === 2 && <Slide3 />}
      </div>

      <div className="relative z-10 w-full px-5 pb-6 pt-2 lg:mx-auto lg:max-w-xl">
        <div className="mb-4 flex justify-center gap-2" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <span key={n} className={`h-2 rounded-full transition-all ${n === i ? 'w-8 bg-braise' : 'w-2 bg-white/25'}`} />
          ))}
        </div>
        <button
          onClick={suivant}
          className="btn-braise brille flex min-h-[48px] w-full items-center justify-center rounded-2xl text-[14px] font-bold tracking-tight active:scale-[0.97]"
        >
          {i === 2 ? 'VOIR LA DÉMO' : 'Continuer'}
        </button>
        <p className="mt-3 text-center text-base text-white/50">Démo avec de fausses données</p>
      </div>
    </div>
  )
}
