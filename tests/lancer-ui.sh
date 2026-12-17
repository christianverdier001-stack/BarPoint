#!/bin/bash
# Tests du navigateur (Chromium, écran de téléphone). L'application est servie en HTTP local, comme sur Vercel ou Netlify.
# Pourquoi pas file:// : en mode fichier local, Chromium perd parfois le localStorage au rechargement (vu : environ 1 fois sur 3,
# avec une sauvegarde bien écrite juste avant). Ce n'est pas un défaut des tests : voir docs/phase2-rapport.md.
# Usage : ./lancer-ui.sh [chemin du projet BarPoint]   (le projet doit avoir été construit : npm run html)
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"; HERE="$(cd "$(dirname "$0")" && pwd)"
W="$(mktemp -d)"; PORT=8765
python3 "$HERE/serveur.py" "$P/dist" $PORT &
echo $! > "$W/pid"
trap 'kill $(cat "$W/pid") 2>/dev/null; rm -rf "$W"' EXIT
# Une 2e version de l'app construite SANS connexion Supabase (l'ancien mode hors ligne) : c'est la seule où l'on peut encore
# créer un bar sans compte. Quatre suites s'en servent pour tester les copies, la sauvegarde et les écrans d'un bar du téléphone.
(cd "$P" && VITE_SUPABASE_URL= VITE_SUPABASE_KEY= npx vite build --outDir "$W/dist-local" --emptyOutDir >/dev/null 2>&1) || { echo "ARRÊT : la construction hors ligne a échoué"; exit 2; }
python3 "$HERE/serveur.py" "$W/dist-local" 8767 &
echo $! >> "$W/pid"
SANS_COMPTE=" ui-copie-auto ui-whatsapp ui-charges ui-parametres ui-notifications "
trap 'kill $(cat "$W/pid") 2>/dev/null; rm -rf "$W"' EXIT
sleep 1
cp "$HERE"/ui-*.js "$HERE/seed-navigateur.json" "$W"/
for f in "$W"/ui-*.js; do mv "$f" "${f%.js}.cjs"; done
export NODE_PATH="$(npm root -g)"
for t in ui-navigateur ui-demo ui-demo-gardee ui-voir-demo ui-connexion-telephone ui-stock-bloque ui-stockage-plein ui-offre ui-journee ui-csp ui-rapports-pc ui-pc ui-personnel ui-depenses ui-installer ui-accueil ui-miseajour ui-produit-fournisseur ui-copie-auto ui-whatsapp ui-logos ui-splash ui-charges ui-parametres ui-notifications ui-landing ui-champs ui-admin ui-bar-suspendu ui-choix-serveur ui-jus ui-vins ui-plats ui-ajouter-stock ui-app-installee; do
  (cd "$W" && if [[ "$SANS_COMPTE" == *" $t "* ]]; then export URL_APP=http://localhost:8767/index.html; fi; timeout $([ "$t" = ui-champs ] && echo 550 || echo 250) node $t.cjs > $t.log 2>&1); c=$?
  echo "$t : OK=$(grep -c "^OK" "$W/$t.log") ECHEC=$(grep -c "^ECHEC" "$W/$t.log") sortie=$c"; [ "$t" = ui-stockage-plein ] && tail -2 "$W/$t.log"
  grep -E "^ECHEC|Error" "$W/$t.log" | head -3
done
