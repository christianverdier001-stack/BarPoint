#!/bin/bash
# Test RÉEL contre un vrai projet Supabase (vraie bibliothèque, vraie authentification). Crée des comptes et des bars de TEST.
# Prérequis : « Confirm email » désactivé ; la clé PUBLIQUE (jamais la clé secrète) dans la variable SUPABASE_KEY.
# Ne pas passer la clé par un proxy qui réécrit les en-têtes : l'en-tête Authorization du compte connecté serait perdu (voir docs/reprise.md).
# Usage : SUPABASE_URL=https://xxxx.supabase.co ./lancer-reel.sh [chemin du projet]
set -e
export NODE_USE_ENV_PROXY=1   # le fetch de Node ne lit pas HTTPS_PROXY sans ça (Node 22.21 ou plus)
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"; HERE="$(cd "$(dirname "$0")" && pwd)"
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT
mkdir -p "$W/src"; cp -r "$P"/src/domaine "$P"/src/donnees "$P"/src/data.js "$P"/src/utils.js "$W/src"/
printf "export * from './domaine/index.js'\nexport * from './donnees/depotSupabase.js'\nexport * from './donnees/synchro.js'\n" > "$W/src/entree.js"
cp "$HERE"/*.mjs "$W"/; ln -s "$HERE/node_modules" "$W/node_modules"
cat > "$W/build.mjs" <<JS
import { rolldown } from '$P/node_modules/rolldown/dist/index.mjs'
const b = await rolldown({ input: 'src/entree.js', platform: 'node' })
await b.write({ file: 'store.bundle.mjs', format: 'esm' })
JS
(cd "$W" && node build.mjs && node reel-supabase.mjs); c=$?
cp "$W"/resultat-reel-supabase.json "$HERE"/ 2>/dev/null || true
exit $c
