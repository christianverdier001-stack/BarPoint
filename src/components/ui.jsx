import { useEffect } from 'react'
import logoIcone from '../assets/logo-icone.png?inline'
import logoHorizontal from '../assets/logo-horizontal.png?inline'

export function Carte({ className = '', children, ...p }) {
  return (
    <div className={`carte p-4 ${className}`} {...p}>
      {children}
    </div>
  )
}

const VARIANTES = {
  braise: 'btn-braise',
  argent: 'btn-argent',
  alerte: 'bg-alerte text-white',
  neutre: 'btn-verre text-white',
  fantome: 'bg-transparent text-white/90 border border-white/20',
}

export function Bouton({ variante = 'braise', brille = false, className = '', children, ...p }) {
  return (
    <button
      className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl px-4 text-[15px] font-semibold transition active:scale-[0.97] ${VARIANTES[variante]} ${brille ? 'brille' : ''} ${className}`}
      {...p}
    >
      {children}
    </button>
  )
}

// Petite flèche ronde : dit « tu peux toucher cette carte » (se colore quand le parent a la classe « group »)
export const Fleche = () => (
  <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-xl leading-none text-white/55 transition group-hover:bg-braise/20 group-hover:text-braise">›</span>
)

// Courbe lisse des ventes de la journée, avec dégradé sous la ligne
export function Courbe({ donnees }) {
  const l = 300, h = 64, m = 6
  const max = Math.max(1, ...donnees.map((d) => d.v))
  const pts = donnees.map((d, i) => [(i / Math.max(1, donnees.length - 1)) * l, h - m - (d.v / max) * (h - 2 * m)])
  const ligne = pts.reduce((p, [x, y], i) => {
    if (i === 0) return `M${x},${y}`
    const [px, py] = pts[i - 1], cx = (px + x) / 2
    return `${p} C${cx},${py} ${cx},${y} ${x},${y}`
  }, '')
  const dernier = pts[pts.length - 1] || [0, h]
  const vide = donnees.every((d) => d.v === 0)
  return (
    <div className="relative mt-3 h-16" aria-hidden="true">
      <svg viewBox={`0 0 ${l} ${h}`} preserveAspectRatio="none" className="h-full w-full overflow-visible">
        <defs>
          <linearGradient id="aire-ventes" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#4ade80" stopOpacity="0.38" /><stop offset="1" stopColor="#4ade80" stopOpacity="0" /></linearGradient>
        </defs>
        {!vide && <path d={`${ligne} L${l},${h} L0,${h} Z`} fill="url(#aire-ventes)" />}
        <path d={ligne} fill="none" stroke={vide ? 'rgba(255,255,255,.18)' : '#4ade80'} strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeDasharray={vide ? '4 5' : undefined} />
      </svg>
      {!vide && <span className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-argent shadow-[0_0_14px_3px_rgba(74,222,128,.75)]" style={{ left: `${(dernier[0] / l) * 100}%`, top: `${(dernier[1] / h) * 100}%` }} />}
      <div className="absolute inset-x-0 -bottom-4 flex justify-between text-sm text-white/40"><span>{donnees[0]?.l}</span><span>{donnees[donnees.length - 1]?.l}</span></div>
    </div>
  )
}

// Titre de page : petite ligne orange au-dessus (le contexte), grand titre, phrase d'aide
export function Titre({ children, sous, eyebrow }) {
  return (
    <div className="entre-doux mb-5 mt-1">
      {eyebrow && <div className="text-base font-semibold uppercase tracking-[0.16em] text-braise">{eyebrow}</div>}
      <h1 className="text-[26px] font-bold leading-tight tracking-tight">{children}</h1>
      {sous && <p className="mt-1.5 text-lg text-white/65">{sous}</p>}
    </div>
  )
}

export function Puce({ ton = 'braise', children }) {
  const t = {
    braise: 'bg-braise/15 text-braise border-braise/40',
    argent: 'bg-argent/15 text-argent border-argent/40',
    alerte: 'bg-alerte/15 text-[#ff7b7b] border-alerte/50',
    neutre: 'bg-white/10 text-white/80 border-white/15',
  }[ton]
  return <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-base font-bold ${t}`}>{children}</span>
}

// Anneau de progression
export function Anneau({ pct, taille = 92, epaisseur = 10, couleur = '#22c55e', children }) {
  const r = (taille - epaisseur) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="relative shrink-0" style={{ width: taille, height: taille }}>
      <svg width={taille} height={taille} className="-rotate-90">
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="rgba(255,255,255,.1)" strokeWidth={epaisseur} />
        <circle
          cx={taille / 2}
          cy={taille / 2}
          r={r}
          fill="none"
          stroke={couleur}
          strokeWidth={epaisseur}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, pct)))}
          style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(.2,.7,.2,1)', filter: `drop-shadow(0 0 6px ${couleur}88)` }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  )
}

// Fenêtre qui monte du bas (reste dans le cadre du téléphone)
export function Feuille({ titre, onFermer, children }) {
  useEffect(() => {
    const f = (e) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onFermer])
  return (
    <div className="absolute inset-0 z-40 flex items-end bg-black/80 pc:items-center pc:justify-center" style={{ backdropFilter: 'blur(4px)' }} onClick={onFermer}>
      <div
        className="apparait carte max-h-[92%] w-full overflow-y-auto !rounded-b-none !rounded-t-[28px] p-4 pb-8 pc:max-h-[88%] pc:max-w-xl pc:!rounded-[28px] pc:p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={titre}
      >
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-white/20" />
        <h2 className="mb-4 text-[16px] font-bold leading-tight tracking-tight">{titre}</h2>
        {children}
      </div>
    </div>
  )
}

const ic = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
export const IconeCaisse = () => (
  <svg {...ic}><rect x="2" y="6" width="20" height="12" rx="2.5" /><circle cx="12" cy="12" r="3" /><path d="M6 12h.01M18 12h.01" /></svg>
)
export const IconeServeurs = () => (
  <svg {...ic}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><circle cx="17.5" cy="9" r="2.5" /><path d="M17.5 14.2c2.3.2 4 1.9 4 4.8" /></svg>
)
export const IconeCasiers = () => (
  <svg {...ic}><rect x="3" y="8" width="18" height="12" rx="2" /><path d="M7 8V4M12 8V4M17 8V4M3 14h18M9 8v12M15 8v12" /></svg>
)
export const IconePrises = () => (
  <svg {...ic}><path d="M12 3v12m0 0-4-4m4 4 4-4" /><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
)
export const IconeSoir = () => (
  <svg {...ic}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4h6v3H9zM9 14l2 2 4-4" /></svg>
)
// Les logos BarPoint (fond transparent, intégrés au code : ils s'affichent même sans réseau). Sources et fabrication : design/ et scripts/logos.py
export const Logo = ({ taille = 26 }) => (
  <img src={logoIcone} width={taille} height={taille} alt="" aria-hidden="true" draggable={false} className="shrink-0 select-none" />
)
// Le logo complet : le B et « BarPoint » (le texte du nom est dans l'image, d'où l'alt)
export const LogoHorizontal = ({ hauteur = 28 }) => (
  <img src={logoHorizontal} alt="BarPoint" draggable={false} className="block shrink-0 select-none" style={{ height: hauteur, width: 'auto', aspectRatio: '440 / 131' }} />
)

// Bouton retour des sous-pages
export function Retour({ onClick, label = 'Retour' }) {
  return (
    <button onClick={onClick} className="group mb-2 inline-flex min-h-11 items-center gap-2 rounded-full pr-4 text-lg font-semibold text-braise transition active:scale-95">
      <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-braise/15 text-2xl leading-none transition group-hover:bg-braise/25">‹</span> {label}
    </button>
  )
}

// Onglets internes à une page (comme dans Toast ou Square)
export function Segment({ options, valeur, onChange }) {
  return (
    <div className="verre mb-3 flex gap-1 rounded-xl p-1" role="tablist">
      {options.map(([id, label, badge]) => (
        <button
          key={id}
          role="tab"
          aria-selected={valeur === id}
          onClick={() => onChange(id)}
          className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-lg font-semibold transition ${valeur === id ? 'btn-braise' : 'text-white/60'}`}
        >
          {label}
          {badge ? <span className={`rounded-full px-1.5 text-sm font-bold ${valeur === id ? 'bg-black/20' : 'bg-alerte text-white'}`}>{badge}</span> : null}
        </button>
      ))}
    </div>
  )
}

// Titre de section avec lien optionnel
export function Section({ titre, action, onAction, children, className = '' }) {
  return (
    <section className={`mt-5 ${className}`}>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><span aria-hidden="true" className="h-5 w-1 rounded-full bg-gradient-to-b from-[#ffa24a] to-braise" />{titre}</h2>
        {action && (
          <button onClick={onAction} className="min-h-10 rounded-lg px-1 text-lg font-semibold text-braise">
            {action} ›
          </button>
        )}
      </div>
      {children}
    </section>
  )
}

// Histogramme simple : une barre par valeur, la dernière est mise en avant
export function Barres({ donnees, hauteur = 110, formater = (v) => v, dernierMisEnAvant = true }) {
  const max = Math.max(1, ...donnees.map((d) => d.v))
  return (
    <div className="flex items-end gap-2" style={{ height: hauteur + 40 }} role="img" aria-label="Graphique des ventes">
      {donnees.map((d, i) => {
        const h = Math.max(4, (d.v / max) * hauteur)
        const dernier = dernierMisEnAvant && i === donnees.length - 1
        return (
          <div key={d.l} className="flex flex-1 flex-col items-center justify-end gap-1">
            <div className="chiffres text-sm font-semibold text-white/60">{formater(d.v)}</div>
            <div
              className="w-full rounded-t-md transition-all duration-700"
              style={{
                height: h,
                background: dernier ? 'linear-gradient(180deg,#ffa24a,#ff7a00)' : 'linear-gradient(180deg,rgba(255,122,0,.55),rgba(255,122,0,.2))',
                boxShadow: dernier ? '0 0 18px rgba(255,122,0,.6)' : 'none',
              }}
            />
            <div className="text-sm text-white/55">{d.l}</div>
          </div>
        )
      })}
    </div>
  )
}

export const IconeAccueil = () => (
  <svg {...ic}><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" /></svg>
)
export const IconeMenu = () => (
  <svg {...ic}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
)
export const IconeSortie = () => (
  <svg {...ic}><path d="M10 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10" /><path d="M16 8l4 4-4 4M20 12H9" /></svg>
)
// Le bouton du menu, dessiné d'après le modèle : un carré arrondi gris, avec dedans une pastille pleine (menu fermé)
// qui devient un trait fin (menu ouvert). 36 x 33, orange (la couleur BarPoint), sans fond.
export function BoutonMenu({ ouvert, onClick, point = 0 }) {
  return (
    <button type="button" aria-label="Menu" aria-expanded={ouvert} onClick={onClick} data-testid="bouton-menu"  className="relative flex h-9 w-10 shrink-0 items-center justify-center text-braise active:scale-95">
      {point > 0 && <span data-testid="point-notifs" aria-label={`${point} notification${point > 1 ? 's' : ''} non lue${point > 1 ? 's' : ''}`} className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-alerte px-1 text-[11px] font-bold leading-none text-white">{point > 9 ? '9+' : point}</span>}
      <svg width="36" height="33" viewBox="0 0 44 40" fill="none" aria-hidden="true" style={{ overflow: "visible" }}>
        <rect x="1.4" y="1.4" width="41.2" height="37.2" rx="8" stroke="currentColor" strokeWidth="2.8" />
        <rect x="9.5" y="10" width={ouvert ? 3.2 : 14} height="20" rx={ouvert ? 1.6 : 3.6} fill="currentColor" style={{ transition: 'width .18s ease, rx .18s ease' }} />
      </svg>
    </button>
  )
}
export const IconeStock = () => (
  <svg {...ic}><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></svg>
)
