import { useEffect, useRef, useState } from 'react'
import { Logo, Bouton } from './ui.jsx'
import { useEcranPC } from '../ecranLarge.js'
import { derniereDemande, ecouter, installer, modeInstallation, peutProposer, plusTard } from '../installer.js'

const Partager = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="inline-block align-[-5px] text-[#4aa3ff]" aria-hidden="true">
    <path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1" />
  </svg>
)
const Etape = ({ n, children }) => (
  <li className="flex items-start gap-3">
    <span className="btn-braise flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg font-bold">{n}</span>
    <span className="pt-0.5 text-xl leading-snug">{children}</span>
  </li>
)

// Première visite : une fenêtre bien visible qui dit d'installer BarPoint (téléphone iPhone / Android, ou ordinateur).
export default function InstallerApp() {
  const [, maj] = useState(0)
  const [ferme, setFerme] = useState(false)
  const [delaiAndroid, setDelaiAndroid] = useState(false)
  const pc = useEcranPC()
  const vue = useRef(derniereDemande())
  useEffect(() => ecouter(() => {
    if (derniereDemande() !== vue.current) { vue.current = derniereDemande(); setFerme(false) } // demandé depuis Paramètres
    maj((n) => n + 1)
  }), [])
  // Android sans bouton natif (le navigateur n'a pas encore proposé) : au bout de quelques secondes, on explique le menu
  useEffect(() => { const t = setTimeout(() => setDelaiAndroid(true), 4000); return () => clearTimeout(t) }, [])

  if (ferme || !peutProposer()) return null
  const mode = modeInstallation()
  if (!mode || ((mode === 'android') && !delaiAndroid)) return null

  const fermer = () => { plusTard(); setFerme(true) }
  const appareil = mode === 'natif' ? (pc ? 'ton ordinateur' : 'ton téléphone') : mode.startsWith('ios') || mode.startsWith('android') ? 'ton téléphone' : 'ton ordinateur'

  return (
    <div className="absolute inset-0 z-[90] flex items-end bg-black/85 pc:items-center pc:justify-center" style={{ backdropFilter: 'blur(5px)' }}>
      <div role="dialog" aria-modal="true" aria-label="Installer BarPoint" className="apparait carte max-h-[94%] w-full overflow-y-auto !rounded-b-none !rounded-t-[28px] border-braise/50 p-5 pb-8 pc:max-w-lg pc:!rounded-[28px] pc:p-7">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10"><Logo taille={34} /></div>
          <div>
            <div className="text-lg font-bold uppercase tracking-[0.18em] text-braise">Avant de commencer</div>
            <h2 className="text-[22px] font-bold leading-tight tracking-tight">Installe BarPoint sur {appareil}</h2>
          </div>
        </div>
        <p className="mb-4 text-xl text-white/75">Une icône sur ton écran, comme n'importe quelle application. Elle s'ouvre en plein écran, sans barre d'adresse, et elle marche même quand le réseau coupe.</p>

        {mode === 'natif' && (
          <Bouton brille onClick={async () => { const r = await installer(); if (r) setFerme(true) }}>Installer BarPoint</Bouton>
        )}

        {mode === 'ios' && (
          <>
            <ol className="mb-4 flex flex-col gap-3">
              <Etape n="1">Touche le bouton <b>Partager</b> <Partager /> (le carré avec une flèche vers le haut, en bas ou en haut de l'écran).</Etape>
              <Etape n="2">Descends dans la liste et touche <b>« Sur l'écran d'accueil »</b>.</Etape>
              <Etape n="3">Touche <b>« Ajouter »</b>. L'icône BarPoint apparaît.</Etape>
            </ol>
            <Bouton brille onClick={fermer}>J'ai compris, je l'installe</Bouton>
          </>
        )}

        {(mode === 'ios-appli' || mode === 'android-appli') && (
          <>
            <p className="mb-4 rounded-2xl bg-white/5 p-3 text-xl">Tu as ouvert BarPoint depuis une autre application (WhatsApp, Facebook...). Pour l'installer, ouvre ce lien dans <b>{mode === 'ios-appli' ? 'Safari' : 'Chrome'}</b> : touche les trois points ou l'icône « ouvrir dans le navigateur ».</p>
            <Bouton brille onClick={fermer}>OK</Bouton>
          </>
        )}

        {mode === 'android' && (
          <>
            <ol className="mb-4 flex flex-col gap-3">
              <Etape n="1">Touche les <b>trois points ⋮</b> en haut à droite du navigateur.</Etape>
              <Etape n="2">Touche <b>« Installer l'application »</b> (ou « Ajouter à l'écran d'accueil »).</Etape>
              <Etape n="3">Confirme avec <b>« Installer »</b>.</Etape>
            </ol>
            <Bouton brille onClick={fermer}>J'ai compris, je l'installe</Bouton>
          </>
        )}

        {mode === 'mac-safari' && (
          <>
            <ol className="mb-4 flex flex-col gap-3">
              <Etape n="1">Dans la barre du haut de ton Mac, ouvre le menu <b>Fichier</b>.</Etape>
              <Etape n="2">Choisis <b>« Ajouter au Dock »</b>, puis confirme.</Etape>
            </ol>
            <Bouton brille onClick={fermer}>J'ai compris</Bouton>
          </>
        )}

        <button onClick={fermer} className="mt-2 min-h-11 w-full rounded-2xl text-lg font-bold text-white/60 active:text-white">Plus tard</button>
      </div>
    </div>
  )
}
