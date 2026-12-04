#!/bin/bash
# Prouve que les tests de l'adaptateur (depotSupabase.js) savent échouer : chaque sabotage d'une copie doit être détecté.
HERE="$(cd "$(dirname "$0")" && pwd)"; P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
essai() { # nom, fichier (relatif à src), motif sed
  local F; F="$(mktemp -d)"; cp -r "$P" "$F/p" 2>/dev/null; rm -rf "$F/p/node_modules"; ln -s "$P/node_modules" "$F/p/node_modules"
  sed -i "$3" "$F/p/src/$2"
  if cmp -s "$P/src/$2" "$F/p/src/$2"; then echo "SABOTAGE SANS EFFET (motif introuvable) : $1"; rm -rf "$F"; return; fi
  local S; S=$(TESTS=base-adapter bash "$HERE/lancer-base.sh" "$F/p" 2>&1 | grep -E "^ECHEC|RÉSUMÉ" | head -3 | tr '\n' ' ')
  case "$S" in *ECHEC*|*"conformes / 16"*"15 conformes"*|*" 1"[0-5]" conformes"*|*" "[0-9]" conformes"*) echo "DÉTECTÉ   : $1  =>  $(echo "$S" | cut -c1-120)";; *"16 conformes / 16"*) echo "NON DÉTECTÉ : $1  =>  $S";; *) echo "DÉTECTÉ (plantage) : $1  =>  $(echo "$S" | cut -c1-120)";; esac
  rm -rf "$F"
}
essai "lecture : une seule page (pagination cassée)"   donnees/depotSupabase.js 's/if (page.data.length < TAILLE_PAGE) break/break/'
essai "lecture : plus de sonde du rôle (bar vide pour un serveur)" donnees/depotSupabase.js "s/if (!droit.data) throw new Error('lecture_reservee_au_gerant')//"
essai "envoi : un doublon est traité comme un refus"   donnees/depotSupabase.js "s/if (message === 'deja_enregistree' || code === '23505') return { statut: 'deja_enregistree' }//"
essai "envoi : une coupure réseau est traitée comme un succès" donnees/depotSupabase.js "s/return { statut: 'injoignable', raison: String(e?.message || e) }/return { statut: 'enregistree' }/"
essai "tri : le journal n'est plus relu dans l'ordre" donnees/depotSupabase.js "s/.order('seq', { ascending: true })/.order('seq', { ascending: false })/"
essai "domaine : la prise n'emporte plus son panier" domaine/journal.js "s/if (charge.panier === undefined) charge.panier = { ...avant.panier }//"
