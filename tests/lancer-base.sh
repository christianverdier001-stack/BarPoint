#!/bin/bash
# Tests de la BASE DE DONNÉES sur un vrai PostgreSQL local jetable (rien n'est envoyé nulle part, aucun compte Supabase).
# Usage : ./lancer-base.sh [chemin du projet BarPoint]
set -e
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PGBIN=/usr/lib/postgresql/16/bin
D="$(mktemp -d)"; chmod 755 "$D"; chown postgres "$D"
cleanup() { runuser -u postgres -- $PGBIN/pg_ctl -D "$D/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$D"; }
trap cleanup EXIT
runuser -u postgres -- $PGBIN/initdb -D "$D/data" -A trust -U postgres -E UTF8 --locale=C.UTF-8 >/dev/null
runuser -u postgres -- $PGBIN/pg_ctl -D "$D/data" -o "-p 54329 -k $D -c listen_addresses='' -c max_connections=60" -l "$D/log" -w start >/dev/null
export PGHOST="$D" PGPORT=54329 PGUSER=postgres
psql -qX -v ON_ERROR_STOP=1 -c "create database barpoint_test" postgres
export PGDATABASE=barpoint_test
psql -qX -v ON_ERROR_STOP=1 -f "$HERE/simulation-supabase.sql"
# les migrations du projet, dans l'ordre, comme le ferait « supabase db push »
for f in $(ls "$P"/supabase/migrations/*.sql | sort); do echo "migration : $(basename $f)"; psql -qX -v ON_ERROR_STOP=1 -f "$f"; done
# le domaine seul, pour les tests qui rejouent des gestes
W="$(mktemp -d)"; mkdir -p "$W/src"; cp -r "$P"/src/domaine "$P"/src/donnees "$P"/src/data.js "$P"/src/utils.js "$W/src"/
printf "export * from './domaine/index.js'\nexport * from './donnees/depotSupabase.js'\nexport * from './donnees/synchro.js'\n" > "$W/src/entree.js"
cp "$HERE"/*.mjs "$W"/; ln -s "$HERE/node_modules" "$W/node_modules"
cat > "$W/build.mjs" <<JS
import { rolldown } from '$P/node_modules/rolldown/dist/index.mjs'
const b = await rolldown({ input: 'src/entree.js', platform: 'node' })
await b.write({ file: 'store.bundle.mjs', format: 'esm' })
JS
(cd "$W" && node build.mjs)
export MIGRATIONS="$P/supabase/migrations"
cd "$W"
for t in ${TESTS:-base-droits base-fuzz base-adapter base-synchro base-durcissement base-comptes base-notifications base-admin base-doublons base-telephone base-codes base-carte-vide base-app-installee}; do [ -f "$t.mjs" ] && { echo; echo "=== $t ==="; node "$t.mjs"; }; done
cp resultat-base.json "$HERE"/ 2>/dev/null || true
rm -rf "$W"
