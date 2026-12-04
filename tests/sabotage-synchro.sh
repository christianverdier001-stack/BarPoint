#!/bin/bash
# Prouve que les tests de la file d'attente (synchro.js) savent échouer : chaque sabotage d'une copie doit être détecté.
HERE="$(cd "$(dirname "$0")" && pwd)"; P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
essai() { # nom, motif sed (sur src/donnees/synchro.js)
  local F; F="$(mktemp -d)"; mkdir "$F/p"; cp -r "$P/src" "$P/supabase" "$F/p/"; ln -s "$P/node_modules" "$F/p/node_modules"
  sed -i "$2" "$F/p/src/donnees/synchro.js"
  if cmp -s "$P/src/donnees/synchro.js" "$F/p/src/donnees/synchro.js"; then echo "SABOTAGE SANS EFFET (motif introuvable) : $1"; rm -rf "$F"; return; fi
  local S; S=$(TESTS=base-synchro timeout 200 bash "$HERE/lancer-base.sh" "$F/p" 2>&1 | grep -E "^ECHEC|RÉSUMÉ|Error|ne se calme" | head -4 | cut -c1-70 | tr '\n' ' ')
  case "$S" in *"14 conformes / 14"*) echo "NON DÉTECTÉ : $1  =>  $S";; *) echo "DÉTECTÉ   : $1  =>  $S";; esac
  rm -rf "$F"
}
essai "écriture dans le téléphone retirée (perte à la fermeture)" 's/file.push(op); ecrire() }/file.push(op) }/'
essai "un doublon connu de la base est traité comme un échec"      "s/if (r.statut === 'enregistree' || r.statut === 'deja_enregistree') {/if (r.statut === 'enregistree') {/"
essai "une coupure de réseau jette l'opération"                    's/horsLigne = true$/horsLigne = true; file.shift()/'
essai "un refus de la base ne sort jamais l'opération"             "s/} else if (r.statut === 'refusee' \&\& !transitoire(r.code)) {/} else if (false) {/"
essai "une connexion expirée est traitée comme un refus"           "s/} else if (r.statut === 'refusee' \&\& connexionPerdue(r)) {/} else if (false) {/"
essai "une erreur passagère est traitée comme un refus définitif"  's/^export const transitoire = (code) => .*/export const transitoire = () => false/'
essai "les nouveaux essais gardent toujours le même délai"         's/Math.min(DELAI_MAX, DELAI_MIN \* 2 \*\* Math.min(essais, 10))/DELAI_MIN/'
essai "la clôture est toujours autorisée"                          's/peutCloturer() { return file.length === 0 ? { ok: true } :/peutCloturer() { return true ? { ok: true } :/'
essai "une opération ajoutée deux fois reste deux fois dans la file" 's/if (!file.some((x) => x.id === op.id)) {/if (true) {/'
essai "les opérations passent dans le désordre"                    's/file.push(op); ecrire()/file.unshift(op); ecrire()/'
