#!/bin/bash
# Test navigateur du mode nuage, contre le VRAI projet Supabase. Crée un compte et un bar de test à chaque lancement, supprimés à la fin si FOND_MDP est défini (voir nettoyer-reel.mjs).
# Il faut : SUPABASE_KEY (clé publishable) dans l'environnement. FOND_MDP (mot de passe du fondateur, jamais écrit dans un fichier) pour le nettoyage final. Usage : ./lancer-ui-nuage.sh [chemin du projet] [test : ui-nuage (défaut) ou ui-nuage-comptes]
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"; HERE="$(cd "$(dirname "$0")" && pwd)"
[ -n "$SUPABASE_KEY" ] || { echo "ARRÊT : SUPABASE_KEY n'est pas défini."; exit 2; }
URL="${SUPABASE_URL:-https://pjugenjfdrsdnwdflcch.supabase.co}"
TEST="${2:-ui-nuage}"
W="$(mktemp -d)"; PORT=8766
(cd "$P" && VITE_SUPABASE_URL="$URL" VITE_SUPABASE_KEY="$SUPABASE_KEY" npx vite build --outDir "$W/dist" --emptyOutDir >/dev/null 2>&1) || { echo "ARRÊT : la construction a échoué"; exit 2; }
python3 "$HERE/serveur.py" "$W/dist" $PORT &
echo $! > "$W/pid"
trap 'kill $(cat "$W/pid") 2>/dev/null; rm -rf "$W"' EXIT
sleep 1
# Ouvrir un bar demande un code d'ouverture du fondateur : on en crée quelques-uns de TEST pour ce lancement (supprimés au nettoyage). Il faut donc FOND_MDP.
[ -n "$FOND_MDP" ] || { echo "ARRÊT : FOND_MDP n'est pas défini (il faut des codes d'ouverture de test pour ouvrir un bar)."; exit 2; }
export CODES_OUVERTURE="$(cd "$HERE" && NODE_USE_ENV_PROXY=1 timeout 60 node codes-reel.mjs 6)" || { echo "ARRÊT : $CODES_OUVERTURE"; exit 2; }
cp "$HERE/$TEST.js" "$W/$TEST.cjs"; cp "$HERE/seed-navigateur.json" "$W/"
export NODE_PATH="$(npm root -g)"; export SUPABASE_JS="$HERE/node_modules/@supabase/supabase-js"; export NODE_USE_ENV_PROXY=1
(cd "$W" && timeout 400 node $TEST.cjs 2>&1); CODE=$?
# on ne laisse rien derrière soi : les bars et comptes de test de ce lancement sont supprimés de la vraie base
(cd "$HERE" && timeout 60 node nettoyer-reel.mjs 2>&1)
exit $CODE
