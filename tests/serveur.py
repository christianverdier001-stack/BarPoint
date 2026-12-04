#!/usr/bin/env python3
"""Sert un dossier construit (dist) EN APPLIQUANT le fichier _headers, comme le fera l'hébergeur : mêmes en-têtes de sécurité et de cache.
Usage : serveur.py DOSSIER PORT"""
import http.server, os, sys

dossier, port = sys.argv[1], int(sys.argv[2])
regles = []   # [(motif, {en-tête: valeur})]
chemin = os.path.join(dossier, '_headers')
if os.path.exists(chemin):
    courant = None
    for ligne in open(chemin, encoding='utf-8'):
        brut = ligne.rstrip('\n')
        if not brut.strip() or brut.lstrip().startswith('#'): continue
        if not brut.startswith((' ', '\t')): courant = (brut.strip(), {}); regles.append(courant)
        elif courant and ':' in brut: k, v = brut.strip().split(':', 1); courant[1][k.strip()] = v.strip()

def correspond(motif, chemin):
    if motif.endswith('*'): return chemin.startswith(motif[:-1])
    return chemin == motif

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=dossier, **k)
    def end_headers(self):
        p = self.path.split('?')[0]
        for motif, ent in regles:
            if correspond(motif, p):
                for k, v in ent.items():
                    if k.lower() == 'content-type': continue
                    self.send_header(k, v)
        super().end_headers()
    def guess_type(self, path):
        if path.endswith('.webmanifest'): return 'application/manifest+json'
        return super().guess_type(path)
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
