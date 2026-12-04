import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Un seul fichier HTML à la sortie (facile à envoyer sur WhatsApp ou à ouvrir sur un téléphone)
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  server: { host: true, port: 5173 },
})
