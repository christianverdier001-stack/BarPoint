// vercel.json (ce que Vercel applique) et public/_headers (ce que mes tests appliquent) doivent dire exactement la même chose.
import { readFileSync } from 'node:fs'
const v = JSON.parse(readFileSync('vercel.json', 'utf8'))
const attendu = new Map(); let cur = null
for (const l of readFileSync('public/_headers', 'utf8').split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue
  if (!l.startsWith(' ')) { cur = { '/*': '/(.*)', '/assets/*': '/assets/(.*)' }[l.trim()] || l.trim(); attendu.set(cur, {}) }
  else { const i = l.indexOf(': '); attendu.get(cur)[l.slice(0, i).trim()] = l.slice(i + 2).trim() }
}
const reel = new Map(v.headers.map(b => [b.source, Object.fromEntries(b.headers.map(h => [h.key, h.value]))]))
const a = JSON.stringify([...attendu].sort()), b = JSON.stringify([...reel].sort())
if (a !== b) { console.error('✗ vercel.json et public/_headers ne disent pas la même chose'); process.exit(1) }
console.log(`✓ vercel.json = public/_headers (${attendu.size} règles)`)
