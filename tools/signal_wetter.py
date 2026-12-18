#!/usr/bin/env python3
"""Vorhersage für morgen als Text für die Signal-Gruppe „Wetter“ (Abendmeldung wie in der Android-App).

Die Texte entstehen genau wie DailyForecast.dayText()/winter()/warnings() in wetter-android (und buildDayText()/
buildWinter() in wetter/app.js) – Änderungen dort bitte hier nachziehen. Daten: DWD ICON-D2 über Open-Meteo
(außerhalb des ICON-D2-Gebiets ICON kombiniert), Warnungen des DWD über Bright Sky.

Ort aus Umgebungsvariablen: WETTER_LAT und WETTER_LON (Dezimalgrad), WETTER_ORT (Name in der Überschrift). Fehlen
Breite/Länge, wird WETTER_ORT über die Ortssuche von Open-Meteo nachgeschlagen.

Aufruf:
  python3 tools/signal_wetter.py               Text ausgeben (Überschrift in der ersten Zeile)
  python3 tools/signal_wetter.py --json        {"titel": …, "text": …, "titel_laenge": …} für den Versand
  python3 tools/signal_wetter.py --bild morgen.png          dazu das Diagramm für morgen zeichnen (braucht Pillow)
  python3 tools/signal_wetter.py --jetzt 2026-12-14T19:00   so tun, als wäre es dieser Zeitpunkt (Ortszeit Berlin)
Läuft täglich in .github/workflows/signal-wetter.yml, Einrichtung siehe tools/SIGNAL.md.
"""
import datetime as dt, json, math, os, sys, time, urllib.error, urllib.parse, urllib.request
from zoneinfo import ZoneInfo

TZ = ZoneInfo('Europe/Berlin')
OM = 'https://api.open-meteo.com/v1/forecast'
BS = 'https://api.brightsky.dev'
HOUR = 3600000
VARS = ('temperature_2m,dew_point_2m,precipitation,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_gusts_10m,snowfall_height,'
        'freezing_level_height,sunshine_duration,wind_direction_10m')   # die letzten beiden nur für das Diagramm
WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']   # Python: Montag = 0
WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
NAN = float('nan')
isnan = math.isnan


def get_json(url, tries=4):
    """mit Wiederholung bei Netzfehlern, 429 und 5xx (GitHub-Runner teilen sich IP-Adressen)"""
    req = urllib.request.Request(url, headers={'User-Agent': 'regenradar-signal-wetter'})
    for n in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if n == tries - 1 or (e.code != 429 and e.code < 500):
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if n == tries - 1:
                raise
        time.sleep(15 * (n + 1))


# ---------- Zeit wie Calendar in Java (Ortszeit Berlin), alles in ms ----------

def local(ms):
    return dt.datetime.fromtimestamp(ms / 1000, TZ)


def day_start(ms):
    d = local(ms)
    return int(dt.datetime(d.year, d.month, d.day, tzinfo=TZ).timestamp() * 1000)


def add_days(ms, n):
    d = local(ms) + dt.timedelta(days=n)   # Wanduhr-Arithmetik wie Calendar.add(DAY_OF_MONTH)
    return int(dt.datetime(d.year, d.month, d.day, d.hour, d.minute, d.second, d.microsecond, tzinfo=TZ).timestamp() * 1000)


def hhmm(ms):
    return local(ms).strftime('%H:%M')


def fmt0(v):
    """wie fmt(v, 0) in app.js: kaufmännisch gerundet, „-0“ bleibt erhalten"""
    if isnan(v):
        return '–'
    r = math.floor(abs(v) + 0.5)
    s = ('-' if v < 0 else '') + str(r)
    return s[:-3] + '.' + s[-3:] if r >= 1000 else s


def nz(v):
    return 0.0 if isnan(v) else v


def fsum(vals):
    """Summe der Reihe nach wie in Java/JS (sum() rechnet seit Python 3.12 genauer und kippt sonst Grenzfälle)"""
    s = 0.0
    for v in vals:
        s += v
    return s


# ---------- Daten ----------

class Row:
    __slots__ = ('t', 'temp', 'dew', 'mm', 'snow', 'cloud', 'wind', 'gust', 'snowH', 'frzH', 'code', 'sun', 'wdir')


def fetch(lat, lon, model):
    q = urllib.parse.urlencode({'latitude': f'{lat:.4f}', 'longitude': f'{lon:.4f}', 'hourly': VARS, 'models': model,
                                'timezone': 'auto', 'timeformat': 'unixtime', 'forecast_days': 3})
    j = get_json(f'{OM}?{q}')
    h = j['hourly']

    def num(name, i):
        a = h.get(name)
        if a is None:
            a = h.get(f'{name}_{model}')
        v = None if a is None or i >= len(a) else a[i]
        return NAN if v is None else float(v)

    rows = []
    for i, t in enumerate(h['time']):
        r = Row()
        r.t = int(t) * 1000
        r.temp = num('temperature_2m', i)
        if isnan(r.temp):
            continue
        r.dew = num('dew_point_2m', i)
        r.mm = nz(num('precipitation', i))
        r.snow = nz(num('snowfall', i))
        c = num('weather_code', i)
        r.code = None if isnan(c) else int(c)
        r.cloud = num('cloud_cover', i)
        r.wind = num('wind_speed_10m', i)
        r.gust = num('wind_gusts_10m', i)
        r.snowH = num('snowfall_height', i)
        r.frzH = num('freezing_level_height', i)
        r.sun = num('sunshine_duration', i) / 60   # Sekunden → Minuten
        r.wdir = num('wind_direction_10m', i)
        rows.append(r)
    if len(rows) < 12:
        raise RuntimeError('keine Daten')
    e = j.get('elevation')
    return rows, NAN if e is None else float(e)


# ---------- wie buildDayText() in app.js ----------

class Period:
    pass


def day_text(rows, now, tomorrow):
    base = add_days(day_start(now), 1 if tomorrow else 0)
    word = 'Morgen' if tomorrow else 'Heute'
    periods = []
    for k, (a, b) in zip('VNA', ((6, 12), (12, 18), (18, 24))):
        frm, to = max(base + a * HOUR, 0 if tomorrow else now), base + b * HOUR
        p = Period()
        p.k = k
        p.list = [r for r in rows if frm < r.t <= to]
        if len(p.list) < 2:
            continue
        p.mm = fsum(r.mm for r in p.list)
        cl = [r.cloud for r in p.list if not isnan(r.cloud)]
        wl = [r.wind for r in p.list if not isnan(r.wind)]
        p.cloud = fsum(cl) / len(cl) if cl else NAN
        p.wind = fsum(wl) / len(wl) if wl else NAN
        p.gust = max([0.0] + [0.0 if isnan(r.gust) else r.gust for r in p.list])
        p.codes = [r.code for r in p.list if r.code is not None]
        p.tmax = max(r.temp for r in p.list)
        p.tmin = min(r.temp for r in p.list)
        p.fog = sum(1 for c in p.codes if c in (45, 48)) >= len(p.list) / 2
        periods.append(p)
    if not periods:
        return None
    for p in periods:
        p.wet = wet_type(p)
    any_wet = any(p.wet is not None for p in periods)
    for p in periods:
        p.key = f'{sky_cls(p)}|{p.wet}'
    seg_k, seg_p = [], []
    for p in periods:
        if seg_p and seg_p[-1].key == p.key:
            seg_k[-1] += p.k
        else:
            seg_k.append(p.k)
            seg_p.append(p)
    SKY_DAY = ['sonnig', 'heiter', 'wolkig', 'bedeckt', 'neblig']
    SKY_NIGHT = ['klar', 'überwiegend klar', 'wolkig', 'bedeckt', 'neblig']
    seg_desc = []
    for k, p in zip(seg_k, seg_p):
        w = (SKY_NIGHT if k == 'A' else SKY_DAY)[sky_cls(p)]
        seg_desc.append(f'{w} {WET_TEXT[p.wet]}' if p.wet is not None else f'{w} und trocken' if any_wet else w)
    if len(seg_k) == 1:
        text = f'{word} {seg_desc[0]}'
    else:
        text = f'{word}{FIRST.get(seg_k[0], "")} {seg_desc[0]}'
        for k, d in zip(seg_k[1:], seg_desc[1:]):
            text += f', {NEXT.get(k, "")} {d}'
    f, l = periods[0], periods[-1]
    fw, lw = nz(f.wind), nz(l.wind)
    max_wind = max([0.0] + [nz(p.wind) for p in periods])
    if len(periods) > 1 and lw - fw >= 8 and lw >= 15:
        text += ' bei auffrischendem Wind'
    elif len(periods) > 1 and fw - lw >= 8 and fw >= 15:
        text += ' bei nachlassendem Wind'
    elif max_wind >= 30:
        text += ' bei kräftigem Wind'
    text += '.'
    if not any_wet:
        text += ' Es bleibt trocken.'
    gmax = max(p.gust for p in periods)
    if gmax >= 75:
        text += f' Sturmböen bis {fmt0(gmax)} km/h.'
    elif gmax >= 60:
        text += f' Stürmische Böen bis {fmt0(gmax)} km/h.'
    elif gmax >= 45:
        text += f' Windböen bis {fmt0(gmax)} km/h.'
    day = [p.tmax for p in periods if p.k != 'A']
    text += f' Höchstwert {fmt0(max(day))} °C' if day else f' Temperaturen um {fmt0((l.tmax + l.tmin) / 2)} °C'
    n0 = add_days(base, 1)
    night = [r.temp for r in rows if n0 < r.t <= n0 + 7 * HOUR]
    if len(night) >= 3:
        text += f', in der Nacht {fmt0(min(night))} °C'
    text += '.'
    return ' '.join(text.split())


WET_TEXT = {'thunder': 'mit Gewittern', 'snow': 'mit Schneefall', 'freezing': 'mit gefrierendem Regen (Glättegefahr)',
            'shower': 'mit Schauern', 'heavy': 'mit kräftigem Regen', 'drizzle': 'mit Nieselregen', 'rain': 'mit Regen'}
FIRST = {'V': ' Vormittag', 'N': ' Nachmittag', 'A': ' Abend', 'VN': ' tagsüber', 'NA': ' ab dem Nachmittag'}
NEXT = {'N': 'am Nachmittag', 'A': 'am Abend', 'NA': 'ab dem Nachmittag'}


def wet_type(p):
    c = p.codes
    if any(x >= 95 for x in c):
        return 'thunder'
    if p.mm < 0.2:
        return None
    if any(71 <= x <= 77 or x in (85, 86) for x in c):
        return 'snow'
    if any(x in (56, 57, 66, 67) for x in c):
        return 'freezing'
    if any(80 <= x <= 82 for x in c):
        return 'shower'
    if any(61 <= x <= 65 for x in c):
        return 'heavy' if p.mm / len(p.list) >= 0.8 else 'rain'
    if any(51 <= x <= 55 for x in c):
        return 'drizzle'
    return 'rain'


def sky_cls(p):
    c = 50 if isnan(p.cloud) else p.cloud
    return 4 if p.fog else 0 if c < 20 else 1 if c < 45 else 2 if c < 75 else 3


# ---------- wie buildWinter() in app.js ----------

def hour_txt(ms, now):
    today, d, h = day_start(now), day_start(ms), local(ms).hour
    if d == today:
        return f'{h} Uhr'
    if d == add_days(today, 1):
        return f'{h} Uhr in der Nacht' if h < 6 else f'morgen {h} Uhr'
    return f'{WD[local(ms).weekday()]} {h} Uhr'


def round100(v):
    return max(0, math.floor(v / 100 + 0.5) * 100)


def winter(rows, elev, now):
    win = [r for r in rows if now < r.t <= now + 30 * HOUR]
    out = []
    if not win:
        return out
    has_elev = not isnan(elev)
    elev_r = math.floor(elev / 10 + 0.5) * 10 if has_elev else 0
    # Schneefallgrenze – nur wenn Niederschlag erwartet wird
    wet = [r for r in win if r.mm >= 0.1]
    sh = [r.snowH if not isnan(r.snowH) else r.frzH - 300 for r in wet if not (isnan(r.snowH) and isnan(r.frzH))]
    if wet and sh and min(sh) < 1500:
        lo, hi = round100(min(sh)), round100(max(sh))
        t = 'Schneefallgrenze ' + (f'um {lo}' if lo == hi else f'zwischen {lo} und {hi}') + ' m'
        if has_elev:
            t += f' (Standort {elev_r} m)'
            t += (' – Schnee bzw. Schneeregen bis in den Ort' if lo <= elev_r else
                  ' – Schnee knapp oberhalb des Ortes, im Ort Regen oder Schneeregen' if lo <= elev_r + 300 else ' – im Ort Regen')
        out.append(t + '.')
    # Glätte
    WHY = ['gefrierenden Regen (Glatteis)', 'Schnee', 'überfrierende Nässe', 'Reif']
    ts = [None, None, None, None]
    for r in win:
        code = r.code if r.code is not None else -10**9
        if ts[0] is None and code in (56, 57, 66, 67):
            ts[0] = r.t
        if ts[1] is None and (r.snow > 0 or 71 <= code <= 77 or code in (85, 86)) and r.temp <= 1.5:
            ts[1] = r.t
        if ts[2] is None and r.temp <= 0 and any(now - 6 * HOUR < q.t <= now + 30 * HOUR and r.t - 6 * HOUR <= q.t < r.t
                                                 and q.mm >= 0.1 and q.temp > 0 for q in rows):
            ts[2] = r.t
        if ts[3] is None and r.temp <= 0 and not isnan(r.dew) and r.temp - r.dew <= 1.5 and r.mm < 0.1:
            ts[3] = r.t
    hz = sorted([(t, i) for i, t in enumerate(ts) if t is not None], key=lambda x: x[0])   # stabil wie sort() in JS
    if hz:
        why = []
        for _, i in hz:
            if WHY[i] not in why:
                why.append(WHY[i])
        out.append(f'Glättegefahr ab {hour_txt(hz[0][0], now)} durch {", ".join(why)}.')
    # Frost
    tmin = min(r.temp for r in win)
    if tmin <= 0:
        tm = next(r.t for r in win if r.temp == tmin)
        t0f = next(r.t for r in win if r.temp <= 0)
        out.append(f'Frost ab {hour_txt(t0f, now)}, Tiefstwert {fmt0(tmin)} °C gegen {hour_txt(tm, now)}.')
    elif tmin <= 3:
        out.append(f'Bodenfrost möglich – Tiefstwert in 2 m Höhe {fmt0(tmin)} °C.')
    return out


# ---------- DWD-Warnungen für den Tag ----------

def parse_iso(s):
    return int(dt.datetime.fromisoformat(s).timestamp() * 1000)


def when_txt(ms):
    return f'{WD[local(ms).weekday()]} {hhmm(ms)}'


def warnings(alerts, day):
    end = add_days(day, 1)
    sev = ['minor', 'moderate', 'severe', 'extreme']
    hits = []
    for a in alerts:
        if not isinstance(a, dict):
            continue
        try:
            on = 0 if a.get('onset') is None else parse_iso(a['onset'])
            off = None if a.get('expires') is None else parse_iso(a['expires'])
        except Exception:
            continue
        if on >= end or (off is not None and off <= day):
            continue
        head = a.get('headline_de') or a.get('event_de') or 'Warnung'
        same_day = on > 0 and off is not None and day_start(on) == day_start(off - 1)
        if on > 0:
            when = when_txt(on) + (f' – {hhmm(off) if same_day else when_txt(off)}' if off is not None else '')
        else:
            when = f'bis {when_txt(off)}' if off is not None else ''
        hits.append((sev.index(a['severity']) if a.get('severity') in sev else -1, head + (f' ({when} Uhr)' if when else '')))
    hits.sort(key=lambda h: -h[0])
    out = []
    for _, h in hits:
        if h not in out:
            out.append(h)
    return out


# ---------- Meldung ----------

def place():
    name = os.environ.get('WETTER_ORT', '').strip()
    lat, lon = os.environ.get('WETTER_LAT', '').strip(), os.environ.get('WETTER_LON', '').strip()
    if lat and lon:
        return float(lat.replace(',', '.')), float(lon.replace(',', '.')), name
    if not name:
        raise SystemExit('Kein Ort: WETTER_ORT oder WETTER_LAT/WETTER_LON setzen')
    q = urllib.parse.urlencode({'name': name, 'count': 1, 'language': 'de', 'format': 'json'})
    res = get_json(f'https://geocoding-api.open-meteo.com/v1/search?{q}').get('results') or []
    if not res:
        raise SystemExit('Ort nicht gefunden – bitte WETTER_LAT und WETTER_LON setzen')
    return res[0]['latitude'], res[0]['longitude'], name


def rain_prob(lat, lon, t0, t1):
    """Regenwahrscheinlichkeit je Stunde {t: %} wie in der App aus DWD MOSMIX (Bright Sky), sonst von Open-Meteo"""
    iso = lambda ms: local(ms).isoformat()
    try:
        q = urllib.parse.urlencode({'lat': f'{lat:.4f}', 'lon': f'{lon:.4f}', 'date': iso(t0), 'last_date': iso(t1), 'tz': 'Europe/Berlin'})
        out = {parse_iso(w['timestamp']): w['precipitation_probability'] for w in get_json(f'{BS}/weather?{q}', tries=2).get('weather') or []
               if w.get('precipitation_probability') is not None}
        if out:
            return out
    except Exception as e:
        print(f'Regenwahrscheinlichkeit von Bright Sky nicht abrufbar: {e}', file=sys.stderr)
    q = urllib.parse.urlencode({'latitude': f'{lat:.4f}', 'longitude': f'{lon:.4f}', 'hourly': 'precipitation_probability',
                                'timezone': 'auto', 'timeformat': 'unixtime', 'forecast_days': 3})
    h = get_json(f'{OM}?{q}')['hourly']
    return {int(t) * 1000: p for t, p in zip(h['time'], h['precipitation_probability']) if p is not None}


def message(now, bild=None):
    """(Überschrift, Text, Bild oder None); bild = Pfad für das Diagramm, None = ohne"""
    lat, lon, name = place()
    try:
        rows, elev = fetch(lat, lon, 'dwd_icon_d2_native')
        model = 'DWD ICON-D2'
    except Exception:
        rows, elev = fetch(lat, lon, 'icon_seamless')   # außerhalb des ICON-D2-Gebiets
        model = 'DWD ICON'
    text = day_text(rows, now, True)
    if text is None:
        raise SystemExit('keine Vorhersagedaten')
    lines = [text] + winter(rows, elev, now)
    try:
        alerts = get_json(f'{BS}/alerts?lat={lat:.4f}&lon={lon:.4f}&tz=Europe/Berlin', tries=2).get('alerts') or []
        lines += ['⚠ ' + w for w in warnings(alerts, add_days(day_start(now), 1))]
    except Exception as e:
        print(f'Warnungen nicht abrufbar: {e}', file=sys.stderr)
    t0 = add_days(day_start(now), 1)
    day = local(t0)
    title = f'Morgen, {WD_LONG[day.weekday()]}' + (f' – {name}' if name else '')
    if bild:
        # Ohne Bild trotzdem senden: Fehler beim Diagramm nur melden
        try:
            import signal_diagramm
            try:
                prob = rain_prob(lat, lon, t0, add_days(t0, 1))
            except Exception as e:
                print(f'Regenwahrscheinlichkeit nicht abrufbar: {e}', file=sys.stderr)
                prob = {}
            signal_diagramm.draw(rows, prob, t0, local, name or 'Morgen',
                                 f'{WD_LONG[day.weekday()]}, {day.day}.{day.month}. · {model}', bild)
        except Exception as e:
            print(f'Diagramm nicht erstellt: {e!r}', file=sys.stderr)
            bild = None
    return title, '\n'.join(lines), bild


def main():
    args = sys.argv[1:]
    now = int(dt.datetime.now(TZ).timestamp() * 1000)
    if '--jetzt' in args:
        now = int(dt.datetime.fromisoformat(args[args.index('--jetzt') + 1]).replace(tzinfo=TZ).timestamp() * 1000)
    bild = args[args.index('--bild') + 1] if '--bild' in args else None
    title, text, bild = message(now, bild)
    if '--json' in args:
        # Länge in UTF-16-Einheiten, wie Signal Textstile (fett) zählt
        print(json.dumps({'titel': title, 'text': text, 'titel_laenge': len(title.encode('utf-16-le')) // 2, 'bild': bild},
                         ensure_ascii=False))
    else:
        print(title)
        print(text)
        if bild:
            print(f'Diagramm: {bild}')


if __name__ == '__main__':
    main()
