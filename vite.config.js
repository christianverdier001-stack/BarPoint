import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Identifiant UNIQUE de chaque construction (commit + heure). Il est écrit dans l'app ET dans /version.json :
// l'app compare les deux ; si le site en ligne annonce un autre identifiant, une nouvelle version est disponible.
const ID_VERSION = `${(process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 7)}-${Date.now().toString(36)}`
const versionJson = () => ({
  name: 'barpoint-version',
  apply: 'build',
  writeBundle(options) { if (options.dir) { mkdirSync(options.dir, { recursive: true }); writeFileSync(join(options.dir, 'version.json'), JSON.stringify({ id: ID_VERSION })) } },
})

// Deux constructions :
//   npm run build  : plusieurs fichiers, pour l'hébergement (installable, s'ouvre sans réseau grâce au service worker)
//   npm run html   : UN seul fichier HTML (SINGLE_FILE=1), facile à envoyer sur WhatsApp ou à ouvrir directement
const unSeulFichier = !!process.env.SINGLE_FILE
export default defineConfig({
  define: { __BUILD_ID__: JSON.stringify(ID_VERSION) },
  plugins: [react(), tailwindcss(), ...(unSeulFichier ? [viteSingleFile()] : [versionJson()])],
  server: { host: true, port: 5173 },
})
