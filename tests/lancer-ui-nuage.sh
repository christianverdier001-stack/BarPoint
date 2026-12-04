#!/bin/bash
# Test navigateur du mode nuage, contre le VRAI projet Supabase. Crée un compte et un bar de test à chaque lancement (à supprimer à la main ensuite).
# Il faut : SUPABASE_KEY (clé publishable) dans l'environnement. Usage : ./lancer-ui-nuage.sh [chemin du projet]
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"; HERE="$(cd "$(dirname "$0")" && pwd)"
[ -n "$SUPABASE_KEY" ] || { echo "ARRÊT : SUPABASE_KEY n'est pas défini."; exit 2; }
URL="${SUPABASE_URL:-https://pjugenjfdrsdnwdflcch.supabase.co}"
W="$(mktemp -d)"; PORT=8766
(cd "$P" && VITE_SUPABASE_URL="$URL" VITE_SUPABASE_KEY="$SUPABASE_KEY" npx vite build --outDir "$W/dist" --emptyOutDir >/dev/null 2>&1) || { echo "ARRÊT : la construction a échoué"; exit 2; }
python3 -m http.server --directory "$W/dist" $PORT >/dev/null 2>&1 &
echo $! > "$W/pid"
trap 'kill $(cat "$W/pid") 2>/dev/null; rm -rf "$W"' EXIT
sleep 1
cp "$HERE/ui-nuage.js" "$W/ui-nuage.cjs"
export NODE_PATH="$(npm root -g)"; export SUPABASE_JS="$HERE/node_modules/@supabase/supabase-js"; export NODE_USE_ENV_PROXY=1
(cd "$W" && timeout 400 node ui-nuage.cjs 2>&1)
