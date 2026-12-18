"""Diagramm für die Signal-Nachricht: Temperaturverlauf für morgen (0–24 Uhr) mit Sonnenschein, Regenwahrscheinlichkeit
und Wind, gezeichnet wie ChartImage.java in wetter-android (Diagramm-Widgets, 24 h, helles Design).

Wird von tools/signal_wetter.py aufgerufen (Option --bild). Braucht Pillow.
"""
import math
import os

from PIL import Image, ImageDraw, ImageFont

HOUR = 3600000
TEMP, SUN, RAIN = (0xE8, 0x59, 0x0C), (0xF2, 0xB7, 0x05), (0x3D, 0x8B, 0xFD)
TEXT, MUTED, BG = (0x1C, 0x27, 0x33), (0x6B, 0x7A, 0x8C), (0xFF, 0xFF, 0xFF)
GRID = TEXT + (0x26,)
ZERO = (0x4D, 0xAB, 0xF7)
W_DP, H_DP = 360, 250   # Größe in dp wie ein breites Widget
SCALE = 3               # Pixel je dp im fertigen Bild (1080 px breit)
SS = 2                  # intern doppelt so groß zeichnen und verkleinern (Kantenglättung)

FONT_DIRS = ['/usr/share/fonts/truetype/dejavu', '/usr/share/fonts/dejavu', '/usr/share/fonts/TTF']


def _font(size, bold=False):
    name = 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'
    for d in FONT_DIRS:
        p = os.path.join(d, name)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default(size)


def _fmt(v):
    r = math.floor(v + 0.5)
    return '0' if r == 0 else str(r)   # im Diagramm „0°“ statt „-0°“


def _bezier(p0, c1, c2, p1, n=16):
    out = []
    for k in range(1, n + 1):
        t = k / n
        a, b, c, e = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3
        out.append((a * p0[0] + b * c1[0] + c * c2[0] + e * p1[0], a * p0[1] + b * c1[1] + c * c2[1] + e * p1[1]))
    return out


def _dashed(dr, x0, y0, x1, y1, on, off, fill, width):
    length = math.hypot(x1 - x0, y1 - y0)
    if length == 0:
        return
    ux, uy, s = (x1 - x0) / length, (y1 - y0) / length, 0.0
    while s < length:
        e = min(s + on, length)
        dr.line([(x0 + ux * s, y0 + uy * s), (x0 + ux * e, y0 + uy * e)], fill=fill, width=width)
        s = e + off


def draw(rows, prob, t0, local, kopf_links, kopf_rechts, path):
    """rows: Stundenwerte mit t (ms), temp, sun (min), wind, wdir; prob: {t: %}; t0: Beginn des Tages (ms);
    local(ms) → datetime in Ortszeit. Schreibt ein PNG nach path."""
    d = SCALE * SS
    w, h = W_DP * d, H_DP * d
    img = Image.new('RGB', (w, h), BG)
    dr = ImageDraw.Draw(img, 'RGBA')
    hours = 24
    t1 = t0 + hours * HOUR
    pts = [r for r in rows if not math.isnan(r.temp)]
    inside = [r for r in pts if t0 <= r.t <= t1]
    if not inside:
        raise ValueError('keine Werte für den Tag')
    tmin, tmax = min(r.temp for r in inside), max(r.temp for r in inside)

    pad, top = 12 * d, 10 * d
    # Kopf: links Ort bzw. Tag (fett), rechts Datum und Modell
    dr.text((pad, top + 11 * d), kopf_links, font=_font(12 * d, True), fill=TEXT, anchor='ls')
    dr.text((w - pad, top + 11 * d), kopf_rechts, font=_font(10 * d), fill=MUTED, anchor='rs')

    row_h, row_gap, n_rows = 13 * d, 3 * d, 3
    extra_h = n_rows * row_h + (n_rows - 1) * row_gap + 6 * d
    left, right = pad + 20 * d, w - pad - 4 * d
    plot_top, x_label = top + 30 * d, h - 8 * d - extra_h
    plot_bottom = x_label - 14 * d
    lo, hi = math.floor(tmin - 1), math.ceil(tmax + 1)
    if hi - lo < 6:
        mid = (hi + lo) / 2
        lo, hi = math.floor(mid - 3), math.ceil(mid + 3)

    def X(t):
        return left + (t - t0) / (hours * HOUR) * (right - left)

    def Y(v):
        return plot_bottom - (v - lo) / (hi - lo) * (plot_bottom - plot_top)

    lw = max(1, d)
    # Gitter und Temperaturachse: mindestens 14 dp zwischen zwei Linien
    step = 1
    for s in (1, 2, 5, 10):
        step = s
        if (plot_bottom - plot_top) / ((hi - lo) / s) >= 14 * d:
            break
    f_axis = _font(int(9.5 * d))
    v = math.ceil(lo / step) * step
    while v <= hi:
        y = Y(v)
        dr.line([(left, y), (right, y)], fill=GRID, width=lw)
        dr.text((left - 4 * d, y + 3.5 * d), _fmt(v) + '°', font=f_axis, fill=MUTED, anchor='rs')
        v += step
    if lo < 0 < hi:
        _dashed(dr, left, Y(0), right, Y(0), 4 * d, 3 * d, ZERO, lw)
    # Zeitachse alle 6 Stunden: 0, 6, 12, 18, 24 Uhr
    f_x = _font(10 * d)
    tick = hours // 4 * HOUR
    for k in range(5):
        t = t0 + k * tick
        x = X(t)
        dr.line([(x, plot_top), (x, plot_bottom)], fill=GRID, width=lw)
        anchor = 'ls' if k == 0 else 'rs' if k == 4 else 'ms'
        dr.text((x, x_label), f'{6 * k} Uhr', font=f_x, fill=MUTED, anchor=anchor)

    # Kurve geglättet wie curve() in app.js, darunter Fläche mit Verlauf
    line = []
    for r in pts:
        if r.t < t0 - HOUR or r.t > t1 + HOUR:
            continue
        p = (X(r.t), Y(r.temp))
        if not line:
            line.append(p)
        else:
            q = line[-1]
            cx = (q[0] + p[0]) / 2
            line += _bezier(q, (cx, q[1]), (cx, p[1]), p)
    clip = Image.new('L', (w, h), 0)
    ImageDraw.Draw(clip).rectangle([left, 0, right, plot_bottom], fill=255)
    area = Image.new('L', (w, h), 0)
    ImageDraw.Draw(area).polygon(line + [(line[-1][0], plot_bottom), (line[0][0], plot_bottom)], fill=255)
    grad = Image.new('L', (1, h), 0)
    for yy in range(h):   # Deckkraft 0x40 oben → 0x08 unten
        f = min(1, max(0, (yy - plot_top) / (plot_bottom - plot_top)))
        grad.putpixel((0, yy), round(0x40 + (0x08 - 0x40) * f))
    alpha = Image.composite(grad.resize((w, h)), Image.new('L', (w, h), 0), area)
    alpha = Image.composite(alpha, Image.new('L', (w, h), 0), clip)
    img.paste(Image.new('RGB', (w, h), TEMP), (0, 0), alpha)
    curve = Image.new('L', (w, h), 0)
    cd, cw = ImageDraw.Draw(curve), round(2.6 * d)
    cd.line(line, fill=255, width=cw, joint='curve')
    for p in (line[0], line[-1]):
        cd.ellipse([p[0] - cw / 2, p[1] - cw / 2, p[0] + cw / 2, p[1] + cw / 2], fill=255)
    img.paste(Image.new('RGB', (w, h), TEMP), (0, 0), Image.composite(curve, Image.new('L', (w, h), 0), clip))
    dr = ImageDraw.Draw(img, 'RGBA')

    # Werte wie app.js: Höchstwert am Nachmittag (11–17 Uhr), Tiefstwert in der Nacht (2–8 Uhr)
    aft = night = None
    for r in inside:
        hr = local(r.t).hour
        if r.t >= t1:
            continue
        if 11 <= hr <= 17 and (aft is None or r.temp > aft.temp):
            aft = r
        if 2 <= hr <= 8 and (night is None or r.temp < night.temp):
            night = r
    f_val = _font(11 * d, True)
    for r, low in ((night, True), (aft, False)):
        if r is None:
            continue
        x, y, rad = X(r.t), Y(r.temp), 3.5 * d
        dr.ellipse([x - rad, y - rad, x + rad, y + rad], fill=TEXT, outline=TEMP, width=2 * d)
        lx = min(max(x, left + 10 * d), right - 8 * d)
        below = low and y - 20 * d < plot_top
        dr.text((lx, y + 16 * d if below else y - 8 * d), _fmt(r.temp) + '°', font=f_val, fill=TEXT, anchor='ms')

    # Zeilen: 12 Felder zu je 2 Stunden; Werte gelten wie in app.js für die Stunde vor dem Zeitstempel
    bh = hours // 12 * HOUR
    cwid, y = (right - left) / 12, x_label + 6 * d
    f_row = _font(int(8.5 * d))
    for row in ('sun', 'rain', 'wind'):
        _row_icon(dr, row, left - 10 * d, y + row_h / 2, d)
        for k in range(12):
            a, b = t0 + k * bh, t0 + (k + 1) * bh
            sel = [r for r in pts if a < r.t <= b]
            x0, x1 = left + k * cwid + 1.5 * d, left + (k + 1) * cwid - 1.5 * d
            cx = (x0 + x1) / 2
            if row == 'sun':
                dr.line([(x0, y + row_h), (x1, y + row_h)], fill=GRID, width=lw)
                sv = [r.sun for r in sel if not math.isnan(r.sun)]
                s_sum = sum(sv)
                if s_sum >= 1:
                    frac = min(1, s_sum / (bh / 60000))
                    bar = max(2 * d, frac * row_h)
                    dr.rounded_rectangle([x0, y + row_h - bar, x1, y + row_h], radius=2 * d, fill=SUN)
            elif row == 'rain':
                pv = [prob[r.t] for r in sel if prob.get(r.t) is not None]
                if pv:
                    pc = round(max(pv))
                    dr.rounded_rectangle([x0, y, x1, y + row_h], radius=2.5 * d,
                                         fill=RAIN + (round(255 * (0.08 + 0.8 * pc / 100)),))
                    dr.text((cx, y + row_h - 3.5 * d), str(pc), font=f_row, fill=(255, 255, 255) if pc >= 55 else TEXT, anchor='ms')
            else:
                wv = [r for r in sel if not math.isnan(r.wind)]
                if not wv:
                    continue
                spd = sum(r.wind for r in wv) / len(wv)
                u = sum(r.wind * math.sin(math.radians(r.wdir)) for r in wv if not math.isnan(r.wdir))
                v = sum(r.wind * math.cos(math.radians(r.wdir)) for r in wv if not math.isnan(r.wdir))
                col = TEMP if spd >= 50 else TEXT
                num = str(math.floor(spd + 0.5))
                tw = dr.textlength(num, font=f_row)
                aw, gap = 7 * d, 1.5 * d
                arrow, room = (u != 0 or v != 0), cwid >= tw + aw + gap + 2 * d
                start = cx - ((aw + gap if arrow and room else 0) + tw) / 2
                if arrow and room:
                    # Pfeil in Zugrichtung: Windrichtung gibt an, woher der Wind kommt → um 180° gedreht
                    _arrow(dr, start + aw / 2, y + row_h / 2, aw / 2, math.degrees(math.atan2(u, v)) + 180, col)
                    start += aw + gap
                dr.text((start, y + row_h - 3.5 * d), num, font=f_row, fill=col, anchor='ls')
        y += row_h + row_gap

    img.resize((W_DP * SCALE, H_DP * SCALE), Image.LANCZOS).save(path, optimize=True)


def _arrow(dr, cx, cy, r, deg, color):
    """Pfeil um (cx, cy) mit Radius r, zeigt in Richtung deg (0 = Nord/oben, im Uhrzeigersinn)"""
    a = math.radians(deg)
    sx, sy = math.sin(a), -math.cos(a)
    ox, oy = -sy, sx
    dr.polygon([(cx + sx * r, cy + sy * r),
                (cx - sx * r + ox * r * 0.75, cy - sy * r + oy * r * 0.75),
                (cx - sx * r * 0.45, cy - sy * r * 0.45),
                (cx - sx * r - ox * r * 0.75, cy - sy * r - oy * r * 0.75)], fill=color)


def _row_icon(dr, row, ix, iy, d):
    """Kennzeichen links vor der Zeile: Sonne, Regentropfen, Wind"""
    if row == 'sun':
        r = 3.2 * d
        dr.ellipse([ix - r, iy - r, ix + r, iy + r], fill=SUN)
        for k in range(8):
            an = math.pi / 4 * k
            dr.line([(ix + math.cos(an) * 4.6 * d, iy + math.sin(an) * 4.6 * d),
                     (ix + math.cos(an) * 6.2 * d, iy + math.sin(an) * 6.2 * d)], fill=SUN, width=round(1.2 * d))
    elif row == 'rain':
        p = [(ix, iy - 5.5 * d)]
        p += _bezier(p[-1], (ix + 4.5 * d, iy), (ix + 4 * d, iy + 4.5 * d), (ix, iy + 4.5 * d))
        p += _bezier(p[-1], (ix - 4 * d, iy + 4.5 * d), (ix - 4.5 * d, iy), (ix, iy - 5.5 * d))
        dr.polygon(p, fill=RAIN)
    else:   # Wind: drei Linien, die oberste mit Bogen
        lw = round(1.4 * d)
        top = [(ix - 6 * d, iy - 3 * d), (ix + 2 * d, iy - 3 * d)]
        top += _bezier(top[-1], (ix + 6 * d, iy - 3 * d), (ix + 6 * d, iy - 8 * d), (ix + 2.5 * d, iy - 7 * d))
        dr.line(top, fill=MUTED, width=lw, joint='curve')
        dr.line([(ix - 6 * d, iy + 0.5 * d), (ix + 5 * d, iy + 0.5 * d)], fill=MUTED, width=lw)
        dr.line([(ix - 6 * d, iy + 4 * d), (ix + 1 * d, iy + 4 * d)], fill=MUTED, width=lw)
