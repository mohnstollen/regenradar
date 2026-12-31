#!/usr/bin/env python3
"""Schneekarte: Schneehöhe aus DWD ICON-D2 (2,2 km, Mitteleuropa) und ICON-EU (6,5 km, Europa) als Kartenbilder,
jetzt und als Vorhersage bis etwa 5 Tage.

Lädt den neuesten ICON-D2-Lauf (bis +48 h) und den neuesten langen ICON-EU-Lauf (00/06/12/18 UTC, bis +120 h) von
opendata.dwd.de, rechnet die Schneehöhe vom ICON-Dreiecksgitter auf ein regelmäßiges Längen-/Breitengitter um (nächste
Gitterzelle) und schreibt je Zeitpunkt („Frame“) und Modell zwei Bilder:
  - <modell>_<JJJJMMTTHH>.png     Anzeige: Stufen mit Farbpalette, Web-Mercator (passt direkt als Leaflet-imageOverlay)
  - <modell>_<JJJJMMTTHH>_cm.png  Daten: Graustufen auf dem Längen-/Breitengitter (oben = Norden), Kodierung siehe enc_cm();
                                  die App liest daraus die Schneehöhe für viele Orte auf einmal (Regionssuche)
dazu je Modell hoehe-<modell>.png (Modellhöhe, Graustufen, 20 m je Stufe) und schnee.json mit Zeitpunkten, Gittern und Stufen.

Zeitpunkte: der Analysezeitpunkt des ICON-D2-Laufs („jetzt“), danach alle 6 Stunden zu den vollen UTC-Stunden 0/6/12/18
(in Deutschland 1/7/13/19 Uhr MEZ) bis zum Ende des ICON-EU-Laufs. Wo ICON-D2 für einen Zeitpunkt gilt, ist das ICON-EU-Bild
dort durchsichtig, damit sich nichts widerspricht.

Seit Anfang Dezember 2026 stellt der DWD ICON-D2/-EU nur noch im neuen Verzeichnisaufbau (weather/nwp/v1/…) und nur auf
dem Modellgitter (unstructured grid) bereit; die Zellmitten stehen in CLAT/CLON.

Aufruf: python3 tools/schneekarte.py <Ausgabeordner>      braucht: eccodes numpy pillow scipy
Läuft regelmäßig in .github/workflows/schneekarte.yml und landet auf dem Branch „schneekarte“.
"""
import datetime as dt, http.client, json, math, os, sys, time, urllib.error, urllib.request

import eccodes
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

DWD = 'https://opendata.dwd.de/weather/nwp/v1/m'
# Zielgitter wie bei den früheren regular-lat-lon-Dateien des DWD: erster Gitterpunkt (Süd, West), Schrittweite, Ni, Nj;
# dazu die Modellauflösung in km (weiter weg von jeder Modellzelle = außerhalb des Modellgebiets), Reichweite in Stunden
# und welche Läufe so weit reichen
MODELS = {
    'd2': {'name': 'icon-d2', 'label': 'ICON-D2', 'lat0': 43.18, 'lon0': -3.94, 'd': 0.02, 'ni': 1215, 'nj': 746, 'km': 2.2,
           'maxh': 48, 'runs': 3},
    'eu': {'name': 'icon-eu', 'label': 'ICON-EU', 'lat0': 29.5, 'lon0': -23.5, 'd': 0.0625, 'ni': 1377, 'nj': 657, 'km': 6.5,
           'maxh': 120, 'runs': 6},
}
# Stufen in cm: unter 1 cm durchsichtig
STEPS = [1, 5, 10, 20, 50, 100, 200]
COLORS = ['#c6ecff', '#7fcdf5', '#2f9be0', '#1f5fbf', '#5b2fb0', '#a12aa8', '#5a0f5e']
MISSING = 9000   # ICON-D2: 9999 außerhalb des Modellgebiets
FRAME_H = 6      # Abstand der Vorhersage-Zeitpunkte


def url(model, var, run, step=0):
    return f"{DWD}/{MODELS[model]['name']}/p/{var}/r/{run:%Y-%m-%dT%H}%3A00/s/PT{step:03d}H00M.grib2"


def fetch(u, method='GET', timeout=60, tries=4):
    """Datei laden; bei Verbindungsabbruch, Zeitüberschreitung oder Serverfehler (5xx, 429) nach 5, 10, 20 s erneut versuchen"""
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, method=method), timeout=timeout) as r:
                return r.read()
        except (OSError, http.client.HTTPException) as e:
            if isinstance(e, urllib.error.HTTPError) and e.code < 500 and e.code != 429:
                raise   # z. B. 404: Datei gibt es (noch) nicht
            if k == tries - 1:
                raise
            print(f'Versuch {k + 1} von {tries} fehlgeschlagen ({e!r}): {u}', file=sys.stderr)
            time.sleep(5 * 2 ** k)


def exists(u):
    try:
        fetch(u, method='HEAD', timeout=30, tries=2)
        return True
    except Exception:
        return False


def latest(model):
    """Neuester Lauf, dessen Dateien bis zur vollen Reichweite schon da sind (Bereitstellung ca. 1–4 h nach dem Lauf)"""
    g = MODELS[model]
    t = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    t -= dt.timedelta(hours=t.hour % g['runs'])
    for _ in range(8):
        if all(exists(url(model, var, t, step)) for var, step in (('CLAT', 0), ('CLON', 0), ('HSURF', 0), ('H_SNOW', 0), ('H_SNOW', g['maxh']))):
            return t
        t -= dt.timedelta(hours=g['runs'])
    raise SystemExit(f'{model}: kein vollständiger Lauf gefunden')


def values(u):
    g = eccodes.codes_new_from_message(fetch(u))
    try:
        return eccodes.codes_get_values(g)
    finally:
        eccodes.codes_release(g)


def unit(lat, lon):
    la, lo = np.radians(lat), np.radians(lon)
    return np.column_stack([np.cos(la) * np.cos(lo), np.cos(la) * np.sin(lo), np.sin(la)])


class Grid:
    """Zuordnung Zielgitter → nächste Modellzelle; einmal je Modell berechnet, gilt für alle Zeitpunkte"""

    def __init__(self, model, run):
        g = MODELS[model]
        self.model, self.run, self.g = model, run, g
        self.lat0, self.lon0, self.d, self.ni, self.nj = g['lat0'], g['lon0'], g['d'], g['ni'], g['nj']
        clat, clon = values(url(model, 'CLAT', run)), values(url(model, 'CLON', run))
        lat = self.lat0 + np.arange(self.nj) * self.d
        lon = self.lon0 + np.arange(self.ni) * self.d
        LON, LAT = np.meshgrid(lon, lat)
        dist, self.idx = cKDTree(unit(clat, clon)).query(unit(LAT.ravel(), LON.ravel()))
        self.outside = dist * 6371 > 1.5 * g['km']   # Sehnenlänge auf der Einheitskugel → km

    def field(self, var, step):
        """Wert auf dem Zielgitter (Zeile 0 = Süden); außerhalb des Modells 9999"""
        out = values(url(self.model, var, self.run, step))[self.idx]
        out[self.outside] = 9999
        return out.reshape(self.nj, self.ni)


def merc(lat):
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def project(f):
    """Zeilen des Breitengrad-Gitters auf Web-Mercator verteilen; Spalten bleiben (gleiche Längenauflösung)"""
    s, n = f.lat0 - f.d / 2, f.lat0 + (f.nj - 0.5) * f.d
    ms, mn = merc(s), merc(n)
    h = round((mn - ms) / math.radians(f.d))
    m = mn - (np.arange(h) + 0.5) * (mn - ms) / h
    lat = np.degrees(np.arctan(np.sinh(m)))
    rows = np.clip(np.round((lat - f.lat0) / f.d).astype(int), 0, f.nj - 1)
    west, east = f.lon0 - f.d / 2, f.lon0 + (f.ni - 0.5) * f.d
    return rows, lat, [[round(s, 4), round(west, 4)], [round(n, 4), round(east, 4)]]


def classes(v):
    cm = v * 100
    c = np.zeros(v.shape, np.uint8)
    for i, t in enumerate(STEPS):
        c[cm >= t] = i + 1
    c[v >= MISSING] = 0
    return c


def enc_cm(v):
    """Schneehöhe (m) → Graustufe: 0 = kein Modellwert; 1–200 = 0–199 cm (Wert − 1); 201–240 = 200–980 cm in 20-cm-Stufen;
    255 = 10 m und mehr (Gletscher/Eisschild: ICON setzt dort pauschal mehrere Meter)"""
    cm = np.round(np.clip(v, 0, None) * 100)
    out = np.where(cm < 200, cm + 1, 201 + np.floor((cm - 200) / 20))
    out = np.where(cm >= 1000, 255, out)
    out = np.where(v >= MISSING, 0, out)
    return out.astype(np.uint8)


def enc_h(h):
    """Modellhöhe (m) → Graustufe: 0 = kein Modellwert, sonst 1 + Höhe / 20 m (bis 5060 m)"""
    out = np.clip(np.round(np.clip(h, 0, None) / 20) + 1, 1, 254)
    return np.where(h >= MISSING, 0, out).astype(np.uint8)


def save_classes(c, path):
    img = Image.fromarray(c, 'P')
    pal = [0, 0, 0]
    for h in COLORS:
        pal += [int(h[i:i + 2], 16) for i in (1, 3, 5)]
    img.putpalette(pal + [0] * (768 - len(pal)))
    img.save(path, optimize=True, transparency=0)


def save_gray(a, path):
    Image.fromarray(np.ascontiguousarray(a[::-1]), 'L').save(path, optimize=True)   # Zeile 0 = Norden


def d2_mask(eu, d2, lat):
    """Für jedes Pixel des (projizierten) ICON-EU-Bilds: liegt es im ICON-D2-Gebiet?"""
    lon = eu.lon0 + np.arange(eu.ni) * eu.d
    jj = np.round((lat - d2.lat0) / d2.d).astype(int)
    ii = np.round((lon - d2.lon0) / d2.d).astype(int)
    okj, oki = (jj >= 0) & (jj < d2.nj), (ii >= 0) & (ii < d2.ni)
    inside = np.zeros((len(lat), eu.ni), bool)
    sub = ~d2.outside.reshape(d2.nj, d2.ni)[np.clip(jj, 0, d2.nj - 1)][:, np.clip(ii, 0, d2.ni - 1)]
    inside[np.ix_(okj, oki)] = sub[np.ix_(okj, oki)]
    return inside


def iso(t):
    return t.isoformat(timespec='minutes')


def main(out):
    os.makedirs(out, exist_ok=True)
    runs = {m: latest(m) for m in MODELS}
    for m, r in runs.items():
        print(m, iso(r), file=sys.stderr)
    grids = {m: Grid(m, runs[m]) for m in MODELS}
    d2, eu = grids['d2'], grids['eu']

    # Zeitpunkte: ICON-D2-Analyse, dann alle 6 h (UTC 0/6/12/18) bis zum Ende von ICON-EU
    t0 = runs['d2']
    end = runs['eu'] + dt.timedelta(hours=MODELS['eu']['maxh'])
    times = [t0]
    t = t0.replace(hour=t0.hour - t0.hour % FRAME_H) + dt.timedelta(hours=FRAME_H)
    while t <= end:
        times.append(t)
        t += dt.timedelta(hours=FRAME_H)

    meta = {'made': iso(dt.datetime.now(dt.timezone.utc)), 'steps': STEPS, 'colors': COLORS,
            'enc': {'cm': 'Graustufe g: 0 = kein Wert, 1–200 → g−1 cm, 201–240 → 200 + (g−201)·20 cm, 255 → Gletscher (≥ 10 m)',
                    'h': 'Graustufe g: 0 = kein Wert, sonst (g−1)·20 m'},
            'runs': {MODELS[m]['label']: iso(r) for m, r in runs.items()}, 'grids': {}, 'frames': [], 'layers': []}
    proj = {}
    for m, g in grids.items():
        hname = f'hoehe-{m}.png'
        save_gray(enc_h(g.field('HSURF', 0)), os.path.join(out, hname))
        proj[m] = project(g)
        meta['grids'][m] = {'model': MODELS[m]['label'], 'lat0': g.lat0, 'lon0': g.lon0, 'd': g.d, 'ni': g.ni, 'nj': g.nj,
                            'bounds': proj[m][2], 'height': hname}
    eu_mask = d2_mask(eu, d2, proj['eu'][1])

    for k, t in enumerate(times):
        frame = {'t': iso(t), 'layers': []}
        steps = {m: round((t - runs[m]).total_seconds() / 3600) for m in MODELS}
        has_d2 = 0 <= steps['d2'] <= MODELS['d2']['maxh']
        for m in ('eu', 'd2'):
            s = steps[m]
            if m == 'd2' and not has_d2:
                continue
            if m == 'eu' and s < 0:
                s = 0   # ICON-EU-Lauf jünger als ICON-D2 (selten): Analyse nehmen
            if m == 'eu' and s > 78 and s % 3:
                s -= s % 3   # ICON-EU nach +78 h nur dreistündlich
            g = grids[m]
            v = g.field('H_SNOW', s)
            rows, _, bounds = proj[m]
            c = classes(v)[rows]   # rows läuft von Nord nach Süd: Bild oben = Norden
            if m == 'eu' and has_d2:
                c[eu_mask] = 0
            stamp = f'{t:%Y%m%d%H}'
            img, data = f'{m}_{stamp}.png', f'{m}_{stamp}_cm.png'
            save_classes(c, os.path.join(out, img))
            save_gray(enc_cm(v), os.path.join(out, data))
            layer = {'model': MODELS[m]['label'], 'grid': m, 'run': iso(runs[m]), 'step': s, 'image': img, 'data': data,
                     'bounds': bounds}
            frame['layers'].append(layer)
            if k == 0:
                # wie bis 3.27: aktuelle Schneehöhe unter festen Namen (ältere App-Versionen)
                old = f'schnee-{m}.png'
                save_classes(c, os.path.join(out, old))
                meta['layers'].append({'model': layer['model'], 'run': layer['run'], 'image': old, 'bounds': bounds})
            print(img, s, os.path.getsize(os.path.join(out, img)) // 1024, 'kB +',
                  os.path.getsize(os.path.join(out, data)) // 1024, 'kB', file=sys.stderr)
        meta['frames'].append(frame)
    with open(os.path.join(out, 'schnee.json'), 'w') as fh:
        json.dump(meta, fh, indent=1)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'schneekarte')
