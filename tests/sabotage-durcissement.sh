#!/bin/bash
# Prouve que base-durcissement sait échouer : chaque sabotage de la migration doit être détecté.
HERE="$(cd "$(dirname "$0")" && pwd)"; P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
essai() {
  local F; F="$(mktemp -d)"; mkdir "$F/p"; cp -r "$P/src" "$P/supabase" "$F/p/"; ln -s "$P/node_modules" "$F/p/node_modules"
  local M="$F/p/supabase/migrations/20261204000000_durcissement.sql"
  python3 - "$M" "$2" "$3" <<'PY'
import sys
p,a,b=sys.argv[1:4]; s=open(p).read()
assert a in s, "motif introuvable"
open(p,'w').write(s.replace(a,b,1))
PY
  [ $? -eq 0 ] || { echo "SABOTAGE SANS EFFET : $1"; rm -rf "$F"; return; }
  local S; S=$(TESTS=base-durcissement timeout 200 bash "$HERE/lancer-base.sh" "$F/p" 2>&1 | grep -E "^ECHEC|RÉSUMÉ|ERROR" | cut -c1-60 | head -4 | tr '\n' ' ')
  case "$S" in *"13 conformes / 13"*) echo "NON DÉTECTÉ : $1 => $S";; *) echo "DÉTECTÉ   : $1 => $S";; esac
  rm -rf "$F"
}
essai "un bar qui a un vrai membre est supprimé quand même" "where a.etablissement_id = e.id and u.email not like motif);" "where a.etablissement_id = e.id and false);"
essai "les verrous ne sont pas remis après le nettoyage" "alter table public.operation     enable trigger operation_immuable;" "-- oublié"
essai "la limite de bars est retirée" "if n >= 5 then" "if n >= 5000 then"
essai "le nettoyage est offert à tout utilisateur connecté" "revoke all on function public.nettoyer_donnees_de_test() from public, anon, authenticated;" "grant execute on function public.nettoyer_donnees_de_test() to authenticated;"
essai "le nom d'un bar n'est plus contrôlé" "if char_length(nom) < 2 or char_length(nom) > 80 then" "if false then"
