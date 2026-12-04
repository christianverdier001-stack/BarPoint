import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Deux constructions :
//   npm run build  : plusieurs fichiers, pour l'hébergement (installable, s'ouvre sans réseau grâce au service worker)
//   npm run html   : UN seul fichier HTML (SINGLE_FILE=1), facile à envoyer sur WhatsApp ou à ouvrir directement
const unSeulFichier = !!process.env.SINGLE_FILE
export default defineConfig({
  plugins: [react(), tailwindcss(), ...(unSeulFichier ? [viteSingleFile()] : [])],
  server: { host: true, port: 5173 },
})
