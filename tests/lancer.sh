#!/bin/bash
# Lance les tests de logique sur une COPIE du code de l'app. Le projet n'est jamais modifié.
# Usage : ./lancer.sh [chemin du projet BarPoint]   (par défaut : le dossier au-dessus de tests/)
set -e
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
HERE="$(cd "$(dirname "$0")" && pwd)"
W="$(mktemp -d)"
mkdir -p "$W/src"
# le domaine seul : pas de store.jsx, pas de React, pas de node_modules (si le domaine en dépendait, la construction échouerait)
cp -r "$P"/src/domaine "$P"/src/data.js "$P"/src/utils.js "$P"/src/droitsEcrans.js "$P"/src/appInstallee.js "$W/src"/
cp "$HERE"/*.mjs "$W"/
cd "$W"
cat > build.mjs <<JS
import { rolldown } from '$P/node_modules/rolldown/dist/index.mjs'
const b = await rolldown({ input: 'src/domaine/index.js', platform: 'node' })
await b.write({ file: 'store.bundle.mjs', format: 'esm' })
JS
node build.mjs || { echo 'ÉCHEC : le domaine n’a pas pu être construit seul'; exit 1; }
echo "=== Scénarios métier ==="; node tests.mjs
echo; echo "=== Cohérence aléatoire (5 tirages x 400 actions) ==="; for s in 1 2 3 4 5; do node fuzz.mjs $s; done
echo; echo "=== Cas particuliers ==="; node repro.mjs; node stale.mjs
echo; echo "=== App déjà installée ==="; node app-installee.mjs
cp tests-result.json "$HERE"/resultat-tests.json
