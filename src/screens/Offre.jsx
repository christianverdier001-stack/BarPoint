import { useState } from 'react'
import { useStore } from '../store.jsx'
import { Feuille, Bouton } from '../components/ui.jsx'
import { WHATSAPP_DEMANDES } from '../config.js'

// Lien WhatsApp avec le message déjà écrit : rien ne part tant que la personne n'appuie pas sur « Envoyer » dans WhatsApp.
export const lienDemande = (bar, tel) =>
  `https://wa.me/${WHATSAPP_DEMANDES}?text=${encodeURIComponent(`Bonjour, je veux BarPoint dans mon bar.\nBar : ${bar}\nMon numéro WhatsApp : ${tel}`)}`

// Un promoteur qui a perdu son mot de passe : il écrit au fondateur, qui vérifie qui il est et remet un mot de passe provisoire (console fondateur).
export const lienMotDePasse = (identifiant, parNumero = false) =>
  `https://wa.me/${WHATSAPP_DEMANDES}?text=${encodeURIComponent(`Bonjour, j'ai perdu mon mot de passe BarPoint.\n${parNumero ? 'Mon compte est créé avec le numéro' : 'Mon compte est créé avec l\'adresse'} : ${identifiant}`)}`
// Quelqu'un qui veut ouvrir un bar demande son code d'ouverture au fondateur
export const lienCodeOuverture = (bar) =>
  `https://wa.me/${WHATSAPP_DEMANDES}?text=${encodeURIComponent(`Bonjour, je veux ouvrir mon bar sur BarPoint. Pouvez-vous me donner un code d'ouverture ?${bar ? `\nNom du bar : ${bar}` : ''}`)}`
// Un gérant qui utilise déjà son vrai bar et veut juste nous écrire (question, souci) : même numéro, autre message
export const lienQuestion = (bar) =>
  `https://wa.me/${WHATSAPP_DEMANDES}?text=${encodeURIComponent(`Bonjour, j'ai une question sur BarPoint.${bar ? `\nBar : ${bar}` : ''}`)}`

// Fin de la période gratuite : le promoteur écrit pour renouveler son accès
export const lienRenouvellement = (bar) =>
  `https://wa.me/${WHATSAPP_DEMANDES}?text=${encodeURIComponent(`Bonjour, je veux renouveler mon accès à BarPoint.${bar ? `\nBar : ${bar}` : ''}`)}`

export default function Offre() {
  const { dispatch } = useStore()
  const [lien, setLien] = useState(null)
  const envoye = lien !== null
  const fermer = () => dispatch({ type: 'FERMER_OFFRE' })

  return (
    <Feuille titre={envoye ? 'Presque fini' : 'BarPoint dans ton bar'} onFermer={fermer}>
      {envoye ? (
        <div>
          <div className="pop mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-argent text-6xl text-fond">✓</div>
          <p className="text-center text-xl text-white/80">WhatsApp s'ouvre avec ton message déjà écrit. <b>Appuie sur « Envoyer » dans WhatsApp</b> : tant que tu ne l'as pas fait, on ne reçoit rien.</p>
          <a href={lien} target="_blank" rel="noopener noreferrer" className="mt-5 block text-center text-lg font-bold text-argent underline">WhatsApp ne s'est pas ouvert ? Appuie ici</a>
          <Bouton className="mt-6" onClick={fermer}>Retour à la démo</Bouton>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const bar = e.currentTarget.elements['nom-maquis'].value.trim()
            const tel = e.currentTarget.elements['tel-whatsapp'].value.trim()
            const l = lienDemande(bar, tel)
            setLien(l)
            window.open(l, '_blank', 'noopener')
          }}
        >
          <ul className="mb-5 flex flex-col gap-3 text-xl">
            {['Tu notes ce que chaque serveur vient prendre au comptoir', 'À la fermeture, tu sais ce que chacun doit te remettre', 'Ça marche sur un petit téléphone Android'].map((t) => (
              <li key={t} className="flex gap-3">
                <span className="font-bold text-argent">✓</span>
                <span className="text-white/90">{t}</span>
              </li>
            ))}
          </ul>

          <label htmlFor="nom-maquis" className="mb-1 block text-lg font-bold text-white/70">Nom de ton bar</label>
          <input id="nom-maquis" required defaultValue="" placeholder="Ex : Chez Maman Adèle" className="mb-3 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />
          <label htmlFor="tel-whatsapp" className="mb-1 block text-lg font-bold text-white/70">Ton numéro WhatsApp</label>
          <input id="tel-whatsapp" required type="tel" inputMode="tel" placeholder="Ex : 01 97 00 00 00" className="mb-5 h-11 w-full rounded-2xl border-2 border-white/15 bg-white/5 px-4 text-xl font-bold text-white placeholder:text-white/35" />

          <Bouton type="submit" brille className="min-h-[48px] text-2xl">Je veux BarPoint</Bouton>
          <p className="mt-3 text-center text-base text-white/50">Ça ouvre WhatsApp avec ton message prêt. Rien n'est envoyé avant que tu appuies sur « Envoyer ».</p>
        </form>
      )}
    </Feuille>
  )
}
