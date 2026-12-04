#!/usr/bin/env python3
"""Fabrique TOUS les fichiers de logo de BarPoint à partir des deux images d'origine du dossier design/ :
   design/logo-icone.png        (le B avec chope, couverts et caisse)
   design/logo-horizontal.png   (le B + « BarPoint »)
Usage : python3 scripts/logos.py     (puis npm run build)
Sorties :
   public/   logo-splash (écran de lancement), icon-192, icon-512, icon-maskable-512, apple-touch-icon, favicon-32, favicon.ico, og-image (partage réseaux sociaux)
   src/assets/   logo-icone.png, logo-horizontal.png  (fond transparent, utilisés dans l'app ; intégrés au code, donc sans réseau)
Pour changer de logo : remplace les deux images de design/ et relance ce script."""
import numpy as np
from PIL import Image
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
D, PUB, ASS = RACINE / 'design', RACINE / 'public', RACINE / 'src' / 'assets'
NOIR = (0, 0, 0)


def ouvrir(nom):
    return Image.open(D / nom).convert('RGB')


def boite(im, seuil=20):
    m = np.asarray(im).max(axis=2)
    ys, xs = np.where(m > seuil)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def carre(im, cote_en_hauteur_de_dessin, sortie, fond=NOIR):
    """Carré centré sur le dessin, de côté = (hauteur du dessin / part) ; complété de noir si le carré dépasse l'image."""
    x0, y0, x1, y1 = boite(im)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cote = (y1 - y0) / cote_en_hauteur_de_dessin
    toile = Image.new('RGB', (round(cote), round(cote)), fond)
    toile.paste(im, (round(toile.width / 2 - cx), round(toile.height / 2 - cy)))
    return toile.resize((sortie, sortie), Image.LANCZOS)


def sur_zone_sure(im, sortie):
    """Version « maskable » : tout le dessin tient dans le cercle central de 80 % (Android peut rogner le reste)."""
    x0, y0, x1, y1 = boite(im)
    rayon = (((x1 - x0) ** 2 + (y1 - y0) ** 2) ** 0.5) / 2
    cote = round(2 * rayon / 0.80)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    toile = Image.new('RGB', (cote, cote), NOIR)
    toile.paste(im, (round(cote / 2 - cx), round(cote / 2 - cy)))
    return toile.resize((sortie, sortie), Image.LANCZOS)


def transparent(im):
    """Le noir devient transparent (sur l'app sombre, le résultat est identique ; les bords restent doux)."""
    a = np.asarray(im).astype(float)
    m = a.max(axis=2)
    alpha = np.clip((m - 8) / (255 - 8), 0, 1)
    couleur = np.clip(a * 255 / np.maximum(m, 1)[..., None], 0, 255)
    return Image.fromarray(np.dstack([couleur, alpha * 255]).astype('uint8'), 'RGBA')


def rogner(im, marge):
    x0, y0, x1, y1 = boite(im)
    m = round(marge)
    return im.crop((max(0, x0 - m), max(0, y0 - m), min(im.width, x1 + m), min(im.height, y1 + m)))


def leger(rgba):
    """PNG à palette (256 couleurs + transparence) : bien plus léger, sans différence visible à cette taille."""
    return rgba.quantize(colors=256, method=Image.FASTOCTREE, dither=Image.NONE)


icone, horiz = ouvrir('logo-icone.png'), ouvrir('logo-horizontal.png')

# ---- PWA / téléphone ----
carre(icone, 0.84, 512).save(PUB / 'icon-512.png', optimize=True)
carre(icone, 0.84, 192).save(PUB / 'icon-192.png', optimize=True)
carre(icone, 0.84, 180).save(PUB / 'apple-touch-icon.png', optimize=True)
sur_zone_sure(icone, 512).save(PUB / 'icon-maskable-512.png', optimize=True)

# ---- écran de lancement (le logo qui pulse à l'ouverture) : léger, car il doit s'afficher avant tout le reste ----
carre(icone, 0.80, 360).save(PUB / 'logo-splash.png', optimize=True)

# ---- onglet du navigateur ----
carre(icone, 0.94, 32).save(PUB / 'favicon-32.png', optimize=True)
base = carre(icone, 0.94, 256)
base.save(PUB / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])

# ---- partage (WhatsApp, Facebook, X, LinkedIn...) : 1200 x 630, fond noir, logo horizontal centré ----
logo = rogner(horiz, 0)
largeur = 940
logo = logo.resize((largeur, round(logo.height * largeur / logo.width)), Image.LANCZOS)
og = Image.new('RGB', (1200, 630), NOIR)
og.paste(logo, ((1200 - logo.width) // 2, (630 - logo.height) // 2))
og.save(PUB / 'og-image.png', optimize=True)

# ---- dans l'app : fond transparent, déjà à la bonne taille (2x pour les écrans nets) ----
leger(transparent(carre(icone, 0.96, 160))).save(ASS / 'logo-icone.png', optimize=True)
h = transparent(rogner(horiz, 6))
h = h.resize((440, round(h.height * 440 / h.width)), Image.LANCZOS)
leger(h).save(ASS / 'logo-horizontal.png', optimize=True)
print('Logos générés.')
