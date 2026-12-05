#!/usr/bin/env python3
"""Schneekarte: Schneehöhe aus DWD ICON-D2 (2,2 km, Mitteleuropa) und ICON-EU (6,5 km, Europa) als Kartenbilder.

Lädt den neuesten verfügbaren Lauf (Analyse, +0 h) von opendata.dwd.de, rechnet ihn vom ICON-Dreiecksgitter auf ein
regelmäßiges Längen-/Breitengitter um (nächste Gitterzelle), teilt die Schneehöhe in Stufen ein und
schreibt je Modell ein PNG mit Farbpalette in Web-Mercator (passt direkt als Leaflet-imageOverlay) sowie schnee.json
mit Lauf, Bildgrenzen und Stufen. Im ICON-D2-Gebiet ist das ICON-EU-Bild durchsichtig, damit sich nichts widerspricht.

Seit Anfang Dezember 2026 stellt der DWD ICON-D2/-EU nur noch im neuen Verzeichnisaufbau (weather/nwp/v1/…) und nur auf
dem Modellgitter (unstructured grid) bereit; die Zellmitten stehen in CLAT/CLON.

Aufruf: python3 tools/schneekarte.py <Ausgabeordner>      braucht: eccodes numpy pillow scipy
Läuft regelmäßig in .github/workflows/schneekarte.yml und landet auf dem Branch „schneekarte“.
"""
import datetime as dt, json, math, os, sys, urllib.request

import eccodes
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

DWD = 'https://opendata.dwd.de/weather/nwp/v1/m'
# Zielgitter wie bei den früheren regular-lat-lon-Dateien des DWD: erster Gitterpunkt (Süd, West), Schrittweite, Ni, Nj;
# dazu die Modellauflösung in km (weiter weg von jeder Modellzelle = außerhalb des Modellgebiets)
MODELS = {
    'd2': {'name': 'icon-d2', 'lat0': 43.18, 'lon0': -3.94, 'd': 0.02, 'ni': 1215, 'nj': 746, 'km': 2.2},
    'eu': {'name': 'icon-eu', 'lat0': 29.5, 'lon0': -23.5, 'd': 0.0625, 'ni': 1377, 'nj': 657, 'km': 6.5},
}
# Stufen in cm: unter 1 cm durchsichtig
STEPS = [1, 5, 10, 20, 50, 100, 200]
COLORS = ['#c6ecff', '#7fcdf5', '#2f9be0', '#1f5fbf', '#5b2fb0', '#a12aa8', '#5a0f5e']
MISSING = 9000   # ICON-D2: 9999 außerhalb des Modellgebiets


def url(model, var, t):
    return f"{DWD}/{MODELS[model]['name']}/p/{var}/r/{t:%Y-%m-%dT%H}%3A00/s/PT000H00M.grib2"


def latest(model):
    """Neuester Lauf, dessen Dateien schon da sind (Läufe alle 3 h, Bereitstellung ca. 1–4 h später)"""
    t = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    t -= dt.timedelta(hours=t.hour % 3)
    for _ in range(12):
        try:
            for var in ('H_SNOW', 'CLAT', 'CLON'):
                with urllib.request.urlopen(urllib.request.Request(url(model, var, t), method='HEAD'), timeout=30):
                    pass
            return t
        except Exception:
            t -= dt.timedelta(hours=3)
    raise SystemExit(f'{model}: kein Lauf gefunden')


def values(u):
    with urllib.request.urlopen(u, timeout=120) as r:
        g = eccodes.codes_new_from_message(r.read())
    try:
        return eccodes.codes_get_values(g)
    finally:
        eccodes.codes_release(g)


def unit(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.column_stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])


def read(model, t):
    """Schneehöhe vom Dreiecksgitter auf das regelmäßige Zielgitter (nächste Zelle); außerhalb des Modells MISSING"""
    g = MODELS[model]
    v, clat, clon = (values(url(model, var, t)) for var in ('H_SNOW', 'CLAT', 'CLON'))
    lat = g['lat0'] + np.arange(g['nj']) * g['d']
    lon = g['lon0'] + np.arange(g['ni']) * g['d']
    LON, LAT = np.meshgrid(lon, lat)
    dist, idx = cKDTree(unit(clat, clon)).query(unit(LAT.ravel(), LON.ravel()))
    out = v[idx]
    out[dist * 6371 > 1.5 * g['km']] = 9999   # Sehnenlänge auf der Einheitskugel → km
    return {'v': out.reshape(g['nj'], g['ni']), 'lat0': g['lat0'], 'lon0': g['lon0'], 'd': g['d'], 'ni': g['ni'], 'nj': g['nj']}


def merc(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def project(f):
    """Zeilen des Breitengrad-Gitters auf Web-Mercator verteilen; Spalten bleiben (gleiche Längenauflösung)"""
    s, n = f['lat0'] - f['d'] / 2, f['lat0'] + (f['nj'] - 0.5) * f['d']
    ms, mn = merc(s), merc(n)
    h = round((mn - ms) / math.radians(f['d']))
    m = mn - (np.arange(h) + 0.5) * (mn - ms) / h
    lat = np.degrees(np.arctan(np.sinh(m)))
    rows = np.clip(np.round((lat - f['lat0']) / f['d']).astype(int), 0, f['nj'] - 1)
    west, east = f['lon0'] - f['d'] / 2, f['lon0'] + (f['ni'] - 0.5) * f['d']
    return rows, lat, [[round(s, 4), round(west, 4)], [round(n, 4), round(east, 4)]]


def classes(v):
    cm = v * 100
    c = np.zeros(v.shape, np.uint8)
    for i, t in enumerate(STEPS):
        c[cm >= t] = i + 1
    c[v >= MISSING] = 0
    return c


def save(c, path):
    img = Image.fromarray(c, 'P')
    pal = [0, 0, 0]
    for h in COLORS:
        pal += [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    img.putpalette(pal + [0] * (768 - len(pal)))
    img.save(path, optimize=True, transparency=0)


def main(out):
    os.makedirs(out, exist_ok=True)
    runs, fields = {}, {}
    for m in MODELS:
        runs[m] = latest(m)
        print(m, runs[m].isoformat(), url(m, 'H_SNOW', runs[m]), file=sys.stderr)
        fields[m] = read(m, runs[m])
    meta = {'made': dt.datetime.now(dt.timezone.utc).isoformat(timespec='minutes'), 'steps': STEPS, 'colors': COLORS, 'layers': []}
    d2 = fields['d2']
    for m in ('eu', 'd2'):
        f = fields[m]
        rows, lat, bounds = project(f)
        c = classes(f['v'])[rows]   # rows läuft von Nord nach Süd: Bild oben = Norden
        if m == 'eu':
            # Wo ICON-D2 gilt, ICON-EU ausblenden
            lon = f['lon0'] + np.arange(f['ni']) * f['d']
            jj = np.round((lat - d2['lat0']) / d2['d']).astype(int)
            ii = np.round((lon - d2['lon0']) / d2['d']).astype(int)
            okj, oki = (jj >= 0) & (jj < d2['nj']), (ii >= 0) & (ii < d2['ni'])
            inside = np.zeros(c.shape, bool)
            sub = d2['v'][np.clip(jj, 0, d2['nj'] - 1)][:, np.clip(ii, 0, d2['ni'] - 1)] < MISSING
            inside[np.ix_(okj, oki)] = sub[np.ix_(okj, oki)]
            c[inside] = 0
        name = f'schnee-{m}.png'
        save(c, os.path.join(out, name))
        meta['layers'].append({'model': 'ICON-D2' if m == 'd2' else 'ICON-EU', 'run': runs[m].isoformat(timespec='minutes'),
                               'image': name, 'bounds': bounds})
        print(name, c.shape, os.path.getsize(os.path.join(out, name)) // 1024, 'kB', file=sys.stderr)
    with open(os.path.join(out, 'schnee.json'), 'w') as fh:
        json.dump(meta, fh, indent=1)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'schneekarte')
