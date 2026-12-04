// Petites illustrations des produits (dessinées en SVG, sans image à charger)

function Bouteille({ etiquette }) {
  const id = `v${etiquette.slice(1)}`
  return (
    <svg viewBox="0 0 40 92" className="h-full max-w-full" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="1">
          <stop offset="0" stopColor="#6e3a0a" />
          <stop offset="0.45" stopColor="#c98220" />
          <stop offset="1" stopColor="#53290a" />
        </linearGradient>
      </defs>
      <rect x="15" y="0" width="10" height="5.5" rx="1.6" fill="#e8b84e" />
      <path d="M16 5h8v8c0 4 2 6 4 9 3 4 4 8 4 13v48a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V35c0-5 1-9 4-13 2-3 4-5 4-9z" fill={`url(#${id})`} />
      <rect x="8" y="46" width="24" height="27" fill={etiquette} />
      <rect x="8" y="46" width="24" height="3.4" fill="rgba(255,255,255,.4)" />
      <circle cx="20" cy="60" r="5.2" fill="rgba(255,255,255,.88)" />
      <path d="M12.5 26v56" stroke="#fff" strokeOpacity=".28" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function Poisson() {
  return (
    <svg viewBox="0 0 96 56" className="h-full max-w-full" aria-hidden="true">
      <defs>
        <linearGradient id="pf" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e6ae68" />
          <stop offset="1" stopColor="#8f5a1f" />
        </linearGradient>
      </defs>
      <path d="M6 28C20 6 52 2 74 20l16-14v44L74 36C52 54 20 50 6 28z" fill="url(#pf)" />
      <path d="M30 13l8 29M44 10l8 34M58 14l8 24" stroke="#3a2008" strokeWidth="3.2" strokeLinecap="round" opacity=".55" />
      <circle cx="20" cy="25" r="3.4" fill="#1a1006" />
      <circle cx="19" cy="24" r="1.1" fill="#fff" />
      <path d="M12 34c3 2 7 3 11 3" stroke="#7a4a14" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  )
}

function Brochettes() {
  const morceaux = [
    [21.6, 42.8, '#8d4a1d'],
    [39.2, 35.6, '#3f9d49'],
    [56.8, 28.4, '#a65a24'],
    [74.4, 21.2, '#e0a23b'],
  ]
  return (
    <svg viewBox="0 0 96 64" className="h-full max-w-full" aria-hidden="true">
      <line x1="2" y1="52" x2="94" y2="12" stroke="#dcc080" strokeWidth="3.2" strokeLinecap="round" />
      {morceaux.map(([x, y, c]) => (
        <g key={x} transform={`rotate(-23 ${x} ${y})`}>
          <rect x={x - 9} y={y - 10} width="18" height="20" rx="6" fill={c} />
          <rect x={x - 9} y={y - 10} width="18" height="5" rx="3" fill="#fff" opacity=".18" />
        </g>
      ))}
    </svg>
  )
}

function Jus() {
  return (
    <svg viewBox="0 0 64 84" className="h-full max-w-full" aria-hidden="true">
      <path d="M10 16h44l-5 58a6 6 0 0 1-6 5H21a6 6 0 0 1-6-5z" fill="rgba(255,255,255,.1)" stroke="rgba(255,255,255,.4)" strokeWidth="1.5" />
      <path d="M12.4 30h39.2l-3.2 43a5 5 0 0 1-5 4.6H20.6a5 5 0 0 1-5-4.6z" fill="#ff9a1f" />
      <path d="M14 34h36" stroke="#fff" strokeOpacity=".3" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="42" y1="4" x2="33" y2="44" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" opacity=".9" />
      <circle cx="53" cy="16" r="10.5" fill="#ffb347" stroke="#ff8a00" strokeWidth="2" />
      <path d="M53 16V6.5M53 16l8.5 5M53 16l-8.5 5" stroke="#ff8a00" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function Plat() {
  return (
    <svg viewBox="0 0 96 64" className="h-full max-w-full" aria-hidden="true">
      <defs>
        <linearGradient id="pl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3efe6" />
          <stop offset="1" stopColor="#c9c2b2" />
        </linearGradient>
      </defs>
      <ellipse cx="48" cy="42" rx="44" ry="16" fill="url(#pl)" />
      <ellipse cx="48" cy="40" rx="32" ry="10" fill="#e5decd" />
      <path d="M26 38c4-14 16-20 22-20s18 6 22 20c-6 5-14 7-22 7s-16-2-22-7z" fill="#c98b3c" />
      <path d="M34 36c3-7 9-11 14-11" stroke="#fff" strokeOpacity=".3" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="58" cy="32" r="4" fill="#3f9d49" />
      <circle cx="40" cy="35" r="3.2" fill="#d8322f" />
    </svg>
  )
}

export function Art({ produit }) {
  const art = produit.art || (produit.etiquette ? 'bouteille' : produit.categorie === 'Cuisine' ? 'plat' : 'jus')
  if (art === 'bouteille') return <Bouteille etiquette={produit.etiquette || '#e0a23b'} />
  if (art === 'poisson') return <Poisson />
  if (art === 'brochettes') return <Brochettes />
  if (art === 'plat') return <Plat />
  return <Jus />
}
