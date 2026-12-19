#!/bin/bash
# Prouve que les tests de la facture savent ÉCHOUER (méthode du dépôt : sabotage volontaire).
set -e
cd "$(dirname "$0")/.."
F="src/domaine/facture.js"
cp "$F" "$F.orig"
trap 'cp "$F.orig" "$F"; rm -f "$F.orig"' EXIT

saboter() {
  local nom="$1" avant="$2" apres="$3"
  cp "$F.orig" "$F"
  python3 - "$F" "$avant" "$apres" <<'PY'
import sys
f, a, b = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(f).read()
if a not in s: sys.exit(f"motif introuvable : {a!r}")
open(f, 'w').write(s.replace(a, b, 1))
PY
  if node tests/facture.mjs > /dev/null 2>&1; then
    echo "ÉCHEC : sabotage « $nom » NON détecté"
    exit 1
  fi
  echo "OK : sabotage « $nom » détecté"
}

saboter "numéro toujours F-0001" "return numeroFacture(numero)" "return 'F-0001'"
saboter "total toujours 0" "const total = prises.reduce((t, c) => t + (c.total || 0), 0)" "const total = 0"
saboter "retours jamais listés" "const retours = [...retoursParProduit.entries()].map" "const retours = [].map"
saboter "regroupement table cassé" "prises.filter((c) => c.lePaiement === lePaiement && c.statut === 'payee')" "prises.filter((c) => c.id === lePaiement && c.statut === 'payee')"

echo "Tous les sabotages ont été détectés."
