// Transforme dist/index.html (un seul fichier) en page prête à publier :
// sans <html>/<head>/<body>, avec titre, styles et script inline.
import { readFileSync, writeFileSync } from 'node:fs'
let h = readFileSync('dist/index.html', 'utf8')
const styles = [...h.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('\n')
const scripts = [...h.matchAll(/<script[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]).join('\n')
const out = `<title>BarPoint</title>
<meta name="claude:viewport-fit-sides" content="cover">
${styles}
<style>:root{color-scheme:dark;background:#121212}html,body{background:#121212;color:#fff;margin:0;height:100%}</style>
<div id="root"></div>
${scripts}
`
writeFileSync('BarPoint-page.html', out)
console.log('BarPoint-page.html', (out.length / 1024).toFixed(0), 'Ko')
