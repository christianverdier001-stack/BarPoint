#!/bin/bash
# Prouve que les tests de la base savent échouer : chaque sabotage d'une copie des migrations doit être détecté.
HERE="$(cd "$(dirname "$0")" && pwd)"; P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
essai() { # nom, fichier, motif sed
  local F; F="$(mktemp -d)"; cp -r "$P" "$F/p" 2>/dev/null; rm -rf "$F/p/node_modules"; ln -s "$P/node_modules" "$F/p/node_modules"
  sed -i "$3" "$F/p/supabase/migrations/$2"
  if cmp -s "$P/supabase/migrations/$2" "$F/p/supabase/migrations/$2"; then echo "SABOTAGE SANS EFFET (motif introuvable) : $1"; rm -rf "$F"; return; fi
  local S; S=$(TESTS=base-droits bash "$HERE/lancer-base.sh" "$F/p" 2>&1 | grep -E "^ECHEC|RÉSUMÉ" | head -4 | tr '\n' ' ')
  case "$S" in *ECHEC*|*"migration"*) echo "DÉTECTÉ   : $1  =>  $(echo "$S" | cut -c1-110)";; *) echo "NON DÉTECTÉ : $1  =>  $S";; esac
  rm -rf "$F"
}
essai "RLS : le gérant A lit tous les bars"            20261203000000_base.sql 's/using ((select public.role_dans(etablissement_id)) = .gerant.)/using (true)/'
essai "RLS : n'importe quel compte écrit dans un bar"  20261203000000_base.sql 's/with check ((select public.role_dans(etablissement_id)) is not null)/with check (true)/'
essai "gardien : plus de contrôle de membre"           20261203000000_base.sql 's/if mon_role is null then/if false then/'
essai "gardien : le serveur peut tout faire"           20261203000000_base.sql 's/if mon_role <> .gerant. and not t.serveur_autorise then/if false then/'
essai "gardien : la clôture ne gèle plus rien"         20261203000000_base.sql 's/if s.cloture and t.gel <> .aucun. then/if false then/'
essai "gardien : la correction ne rouvre pas"          20261203000000_base.sql 's/if gele and t.gel = .sauf_correction. and s.correction then gele := false; end if;/gele := gele;/'
essai "gardien : doublons acceptés (PK seule)"         20261203000000_base.sql 's/if exists (select 1 from public.operation where id = new.id) then/if false then/'
essai "gardien : pas de verrou par bar"                20261203000000_base.sql 's/ for update;/;/'
essai "journal modifiable (triggers d'immuabilité retirés)" 20261203000000_base.sql '/^create trigger operation_immuable/,/refuser_modification();/d;/^create trigger operation_sans_vidage/,/refuser_modification();/d'
essai "RLS ET gardien sabotés ensemble : n'importe qui écrit partout" 20261203000000_base.sql 's/with check ((select public.role_dans(etablissement_id)) is not null)/with check (true)/;s/if mon_role is null then/if false then/'
essai "droits : le client garde DELETE (revoke retiré)" 20261203000000_base.sql 's/^revoke all on public.etablissement, public.adhesion, public.type_operation, public.etat_soiree, public.operation from public, anon, authenticated;$//'
essai "droits : le client choisit cree_par et seq"     20261203000000_base.sql 's/grant insert (id, etablissement_id, type, charge, saisi_le) on public.operation to authenticated;/grant insert on public.operation to authenticated;/'
essai "droits : le serveur peut clôturer (table de droits)" 20261203000100_droits.sql "s/('CLOTURER', false,/('CLOTURER', true,/"
essai "droits : prise non gelée après clôture"         20261203000100_droits.sql "s/('PRISE', true, 'cloture'/('PRISE', true, 'aucun'/"
essai "droits : le tiroir n'est plus gelé"             20261203000100_droits.sql "s/('PERSONNEL_MVT', false, 'sauf_correction', 'source', 'tiroir')/('PERSONNEL_MVT', false, 'aucun', null, null)/"
