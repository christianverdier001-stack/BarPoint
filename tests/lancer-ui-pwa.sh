#!/bin/bash
# Test de l'installation et de l'ouverture sans réseau, avec une mise à jour entre deux. Construit deux versions (A, puis B avec un texte changé).
P="${1:-$(cd "$(dirname "$0")/.." && pwd)}"; HERE="$(cd "$(dirname "$0")" && pwd)"
W="$(mktemp -d)"; PORT=8768
(cd "$P" && npx vite build --outDir "$W/A" --emptyOutDir >/dev/null 2>&1) || { echo "ARRÊT : construction A impossible"; exit 2; }
mkdir -p "$W/src2" && cp -r "$P/src" "$P/public" "$P/index.html" "$P/vite.config.js" "$P/package.json" "$W/src2/" && ln -s "$P/node_modules" "$W/src2/node_modules"
sed -i 's/BarPoint · version démo/BarPoint · version B/' "$W/src2/src/screens/Menu.jsx"
(cd "$W/src2" && npx vite build --outDir "$W/B" --emptyOutDir >/dev/null 2>&1) || { echo "ARRÊT : construction B impossible"; exit 2; }
cp -r "$W/A" "$W/serve"
# petit serveur : sert le dossier « serve » ; un POST sur /__basculer le remplace par la version B
cat > "$W/serveur.py" <<PY
import http.server, os, shutil
os.chdir("$W/serve")
class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        if self.path == "/__basculer":
            os.chdir("$W"); shutil.rmtree("$W/serve"); shutil.copytree("$W/B", "$W/serve"); os.chdir("$W/serve")
            self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
        elif self.path == "/__revenir":
            os.chdir("$W"); shutil.rmtree("$W/serve"); shutil.copytree("$W/A", "$W/serve"); os.chdir("$W/serve")
            self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
        else: self.send_response(404); self.end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", $PORT), H).serve_forever()
PY
python3 "$W/serveur.py" &
echo $! > "$W/pid"
trap 'kill $(cat "$W/pid") 2>/dev/null; rm -rf "$W"' EXIT
sleep 1
cp "$HERE/ui-pwa.js" "$W/ui-pwa.cjs"
export NODE_PATH="$(npm root -g)"
(cd "$W" && timeout 120 node ui-pwa.cjs 2>&1)
