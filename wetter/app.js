/* Wetter-App (PWA) – Version 3.4
 * Startseite:  Abschnitte ein-/ausblenden und sortieren (Assistent beim Erststart bzw. nach Update, Einstellungen)
 * Warnungen:   Bright Sky /alerts (DWD), Hochwasser (Länder, über NINA), im Ausland MeteoAlarm – nur sichtbar, wenn es Warnungen gibt
 * Aktuell:     Bright Sky /current_weather – nächste oder gewählte DWD-Station
 * Nowcast:     Bright Sky /radar (DWD RV inkl. 2-h-Vorhersage) – Regenhinweis + 5-Minuten-Diagramm
 * Text:        Tagesprognose in Worten + Winterhinweise (Schneefallgrenze, Glätte) aus DWD ICON-D2
 * Verlauf:     6 h … 15 Tage per Schieberegler, Modell automatisch oder fest; Modelle DWD (ICON-D2, ICON-EU, ICON, MOSMIX) und ECMWF (IFS, AIFS)
 *              Temperatur, gefühlte Temperatur, Taupunkt, Niederschlag, Regenwahrscheinlichkeit, Wind, Sonne
 * Tage:        10-Tage-Übersicht aus DWD MOSMIX
 * Karte:       DWD-Radar als Animation (−1 h bis +2 h), EUMETSAT-Satellit, Windy, DWD-Warnungen,
 *              Schneehöhe (ICON) jetzt und bis +5 Tage mit Schnee-Suche nach Region (Orte aus OpenStreetMap)
 * Pollen:      DWD Pollenflug-Gefahrenindex, außerhalb DE Open-Meteo/CAMS
 */
'use strict';
const APP_VERSION = '3.29.2';
const WIZARD_VERSION = '3.11';

// ---------- Endpunkte ----------
const BS = 'https://api.brightsky.dev';
const OM = 'https://api.open-meteo.com/v1/forecast';
const OM_META = 'https://api.open-meteo.com/data';
const OM_AQ = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const DWD_POLLEN = 'https://opendata.dwd.de/climate_environment/health/alerts/s31fg.json';
const DWD_WMS = 'https://maps.dwd.de/geoserver/dwd/wms';
const DWD_RADAR = 'dwd:Niederschlagsradar';
const DWD_RADAR_CAPS = 'https://maps.dwd.de/geoserver/dwd/Niederschlagsradar/ows?service=WMS&version=1.3.0&request=GetCapabilities';
const SAT_WMS = 'https://view.eumetsat.int/geoserver/wms';
const SAT_DEFAULT = { day: 'mtg_fd:rgb_truecolour', night: 'mtg_fd:ir105_hrfi' };
const BKG_WMS = 'https://sgx.geodatenzentrum.de/wms_basemapde';
const YEAR = new Date().getFullYear();
const BKG_ATTR = `© GeoBasis-DE / <a href="https://www.bkg.bund.de" target="_blank" rel="noopener">BKG</a> (${YEAR}) <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>`;
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const LS = 'wetterapp.settings.v3', LS_RAIN = 'wetterapp.rainNotified', LS_WARN = 'wetterapp.warnNotified', LS_SAT = 'wetterapp.satLayers';

// ---------- Abschnitte der Startseite ----------
const SECTIONS = [
  { id: 'warnings', name: 'Wetterwarnungen', sub: 'nur sichtbar bei Warnungen – DWD, Hochwasser, im Ausland MeteoAlarm', icon: 'warn' },
  { id: 'now', name: 'Aktuelle Werte', sub: 'Station, Sonne, Mond, Luftqualität', icon: 'thermo' },
  { id: 'nowcast', name: 'Regen in 2 Stunden', sub: '5-Minuten-Vorhersage aus dem DWD-Radar', icon: 'bars' },
  { id: 'daytext', name: 'Textprognose', sub: 'Tagesvorhersage in Worten, im Winter Glätte', icon: 'text' },
  { id: 'chart', name: 'Vorhersagediagramm', sub: '6 h bis 15 Tage, Modell passt sich an', icon: 'chart' },
  { id: 'days', name: '10-Tage-Übersicht', sub: 'Tageswerte als Liste', icon: 'calendar' },
  { id: 'map', name: 'Karte', sub: 'Radar-Animation, Satellit, Wind, Warnungen, Schnee', icon: 'map' },
  { id: 'pollen', name: 'Pollenflug', sub: 'DWD-Gefahrenindex', icon: 'flower' }
];
const NEW_IN_VERSION = ['nowcast', 'days'];

// ---------- Zeiträume (Stufen des Schiebereglers) ----------
const RANGE_STEPS = [6, 12, 18, 24, 36, 48, 72, 96, 120, 144, 168, 192, 240, 288, 360];
const rangeLabel = (h) => h < 48 ? `${h} h` : `${h / 24} Tage`;
const rangeShort = (h) => h < 48 ? `${h} h` : `${h / 24} T`;
const rangeTitle = (h) => h < 48 ? `Die nächsten ${h} Stunden` : `Die nächsten ${h / 24} Tage`;

// ---------- Modelle (nur DWD und ECMWF) ----------
const MODELS = [
  // Open-Meteo stellt die umgerechneten ICON-Modelle (icon_d2, icon_eu, icon_global) am 30.11.2026 ein – daher die „Native“-Varianten
  { key: 'dwd_icon_d2_ruc_native', src: 'om', group: 'DWD', name: 'DWD ICON-D2-RUC (2 km, stündlich)', maxH: 24, longer: 'dwd_icon_d2_native', meta: 'dwd_icon_d2_ruc_native', info: 'DWD-Kurzfristmodell (Rapid Update Cycle), 2,2 km · jede Stunde neu · bis ca. +27 h · ohne Regenwahrscheinlichkeit' },
  { key: 'dwd_icon_d2_native', src: 'om', group: 'DWD', name: 'DWD ICON-D2 (2 km)', maxH: 48, meta: 'dwd_icon_d2_native', info: 'DWD-Regionalmodell, 2,2 km · alle 3 h neu · bis +48 h' },
  { key: 'dwd_icon_eu_native', src: 'om', group: 'DWD', name: 'DWD ICON-EU (7 km)', maxH: 120, meta: 'dwd_icon_eu_native', info: 'DWD-Europamodell, ca. 7 km · alle 3 h neu · bis +5 Tage' },
  { key: 'icon_seamless', src: 'om', group: 'DWD', name: 'DWD ICON kombiniert', maxH: 180, meta: 'dwd_icon_d2_native', info: 'DWD · ICON-D2 → ICON-EU → ICON global · bis ca. 7 Tage' },
  { key: 'mosmix', src: 'bs', group: 'DWD', name: 'DWD MOSMIX', maxH: 240, info: 'DWD · an Messstationen statistisch korrigierte Punktvorhersage · bis 10 Tage' },
  { key: 'ecmwf_ifs025', src: 'om', group: 'ECMWF', name: 'ECMWF IFS', maxH: 360, meta: 'ecmwf_ifs025', info: 'ECMWF · globales Referenzmodell · bis 15 Tage' },
  { key: 'ecmwf_aifs025', src: 'om', group: 'ECMWF', name: 'ECMWF AIFS (KI-Modell)', maxH: 360, meta: 'ecmwf_aifs025_single', info: 'ECMWF · KI-basiertes Modell · bis 15 Tage' }
];
const MOSMIX = MODELS.find(m => m.key === 'mosmix');
// „Automatisch“: für jeden Zeitraum das feinste Modell, das ihn abdeckt (Reihenfolge = Vorrang)
const AUTO_CHAIN = ['dwd_icon_d2_ruc_native', 'dwd_icon_d2_native', 'dwd_icon_eu_native', 'mosmix', 'ecmwf_ifs025'].map(k => MODELS.find(m => m.key === k));
const AUTO_SHORT = { dwd_icon_d2_ruc_native: 'RUC', dwd_icon_d2_native: 'D2', dwd_icon_eu_native: 'EU', mosmix: 'MOSMIX', ecmwf_ifs025: 'IFS' };
const autoCandidates = (h) => AUTO_CHAIN.filter(m => m.maxH >= h);

// ---------- Pollen ----------
const POLLEN = [
  { k: 'Hasel', name: 'Hasel' }, { k: 'Erle', name: 'Erle', om: 'alder_pollen' }, { k: 'Esche', name: 'Esche' },
  { k: 'Birke', name: 'Birke', om: 'birch_pollen' }, { k: 'Graeser', name: 'Gräser', om: 'grass_pollen' },
  { k: 'Roggen', name: 'Roggen' }, { k: 'Beifuss', name: 'Beifuß', om: 'mugwort_pollen' }, { k: 'Ambrosia', name: 'Ambrosia', om: 'ragweed_pollen' }
];
const POLLEN_REGIONS = [
  [11, 'Inseln und Marschen', 54.4, 8.8], [12, 'Geest, Schleswig-Holstein und Hamburg', 54.1, 9.8], [20, 'Mecklenburg-Vorpommern', 53.8, 12.6],
  [31, 'Westl. Niedersachsen/Bremen', 52.8, 7.8], [32, 'Östl. Niedersachsen', 52.6, 10.3], [41, 'Rhein.-Westfäl. Tiefland', 51.6, 7.0],
  [42, 'Ostwestfalen', 51.9, 8.8], [43, 'Mittelgebirge NRW', 51.0, 7.9], [50, 'Brandenburg und Berlin', 52.4, 13.4],
  [61, 'Tiefland Sachsen-Anhalt', 52.2, 11.8], [62, 'Harz', 51.7, 10.8], [71, 'Tiefland Thüringen', 51.2, 11.0],
  [72, 'Mittelgebirge Thüringen', 50.6, 10.9], [81, 'Tiefland Sachsen', 51.3, 13.3], [82, 'Mittelgebirge Sachsen', 50.6, 13.0],
  [91, 'Nordhessen und hess. Mittelgebirge', 50.9, 9.4], [92, 'Rhein-Main', 50.0, 8.6], [101, 'Rhein, Pfalz, Nahe und Mosel', 49.8, 7.6],
  [102, 'Mittelgebirgsbereich Rheinland-Pfalz', 50.4, 7.4], [103, 'Saarland', 49.4, 6.95], [111, 'Oberrhein und unteres Neckartal', 48.7, 8.1],
  [112, 'Hohenlohe/mittlerer Neckar/Oberschwaben', 48.6, 9.6], [113, 'Mittelgebirge Baden-Württemberg', 48.1, 8.4],
  [121, 'Allgäu/Oberbayern/Bay. Wald', 47.8, 11.6], [122, 'Donauniederungen', 48.6, 11.9],
  [123, 'Bayern nördl. der Donau, o. Bayr. Wald, o. Mainfranken', 49.65, 11.55], [124, 'Mainfranken', 49.85, 9.75]
];
const PSTEP = { '-1': null, '0': 0, '0-1': 0.5, '1': 1, '1-2': 1.5, '2': 2, '2-3': 2.5, '3': 3 };
const PTXT = ['keine', 'keine bis gering', 'gering', 'gering bis mittel', 'mittel', 'mittel bis hoch', 'hoch'];
const PCOL = ['#c8e6c9', '#e6ee9c', '#fff176', '#ffd54f', '#ffb74d', '#ff8a65', '#e53935'];

const DEFAULTS = {
  loc: null, station: null, favs: [], basemap: 'bm_grau', sat: 'auto', satDay: '', satNight: '', intervalMin: 10,
  notify: false, warnNotify: true, autoLocate: true, mapMode: 'radar', model: 'auto', rangeH: 12,
  pollen: POLLEN.map(p => p.k), pollenRegion: 'auto', pollenHideZero: false,
  showFeels: true, showDew: true, layout: null, layoutSeen: [], wizardFor: null, theme: 'system', scene: true, glass: 84,
  rainRadius: 10, rainMin: 'all', stormNotify: false, stormRadius: 50,
  dailyEve: false, dailyEveTime: '20:00', dailyMorn: false, dailyMornTime: '06:30', dailyPlace: 'gps', gpsLoc: null,
  frostNotify: false, frostTime: '20:00'
};
let S = (() => {
  try { const s = Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(LS) || '{}')); s.favs = Array.isArray(s.favs) ? s.favs : []; return s; }
  catch { return { ...DEFAULTS, favs: [] }; }
})();
const isUpgrade = !!localStorage.getItem(LS) && S.wizardFor !== WIZARD_VERSION;
S.model = { icon_d2: 'dwd_icon_d2_native', icon_eu: 'dwd_icon_eu_native' }[S.model] || S.model;   // alte Modellnamen (bis 3.18)
if (!S.autoModelSeen) { S.model = 'auto'; S.autoModelSeen = true; }   // 3.26: Modell folgt dem Zeitraum (einmalig umstellen)
if (S.model !== 'auto' && !MODELS.some(m => m.key === S.model)) S.model = 'auto';   // entfernte Modelle → Automatisch
if (!RANGE_STEPS.includes(S.rangeH)) S.rangeH = RANGE_STEPS.reduce((a, h) => Math.abs(h - S.rangeH) < Math.abs(a - S.rangeH) ? h : a);
delete S.keys;
const save = () => { localStorage.setItem(LS, JSON.stringify(S)); syncNative(); };

// ---------- Android-App (wetter-android) ----------
// Aufrufe an die App laufen über prompt() – die App nimmt sie nur von der eigenen Herkunft an.
const NATIVE = / WetterApp-Android\//.test(navigator.userAgent);
const native = (cmd, ...args) => { try { return JSON.parse(prompt('wetterapp:' + JSON.stringify([cmd, ...args])) ?? 'null'); } catch { return null; } };
// Standort und Schalter für die Hintergrundprüfung (Warnungen, Regen) der App
function syncNative() {
  if (NATIVE) native('sync', { lat: S.loc?.lat ?? null, lon: S.loc?.lon ?? null, name: S.loc?.name ?? '', notify: S.notify, warnNotify: S.warnNotify, theme: S.theme,
    rainRadius: S.rainRadius, rainMin: S.rainMin, stormNotify: S.stormNotify, stormRadius: S.stormRadius,
    dailyEve: S.dailyEve, dailyEveTime: S.dailyEveTime, dailyMorn: S.dailyMorn, dailyMornTime: S.dailyMornTime, dailyPlace: dailyPlace(),
    frostNotify: S.frostNotify, frostTime: S.frostTime,
    // Widgets können einzeln auf „Mein Standort“ oder einen Favoriten eingestellt werden
    favs: S.favs.map(f => ({ id: String(f.id), name: f.name, lat: f.lat, lon: f.lon })), gpsLoc: S.gpsLoc });
}
// Ort der Tagesvorhersage: zuletzt per GPS ermittelter Standort (sonst der angezeigte Ort) oder ein Favorit
function dailyPlace() {
  const fav = S.favs.find(f => f.id === S.dailyPlace);
  const p = fav || S.gpsLoc || S.loc;
  return p ? { lat: p.lat, lon: p.lon, name: p.name || '' } : null;
}
const notifyPermission = () => NATIVE ? native('permission') : ('Notification' in window ? Notification.permission : 'denied');
function requestNotifyPermission() {
  if (NATIVE) return new Promise(res => { window.__wetterPerm = res; native('requestPermission'); });
  return 'Notification' in window ? Notification.requestPermission() : Promise.resolve('denied');
}

// ---------- Darstellung ----------
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = S.theme === 'light' || S.theme === 'dark' ? S.theme : (darkMq.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = t;
  document.querySelectorAll('#themeSeg button').forEach(b => { b.classList.toggle('active', b.dataset.theme === S.theme); b.setAttribute('aria-checked', String(b.dataset.theme === S.theme)); });
  const sel = $('#setTheme'); if (sel) sel.value = S.theme;
}
darkMq.addEventListener?.('change', () => { if (S.theme === 'system') applyTheme(); });

// ---------- Helpers ----------
const $ = (s) => document.querySelector(s);
const I = (k) => window.ICONS.ui(k);
const fmt = (v, d = 1) => (v == null || isNaN(v)) ? '–' : Number(v).toLocaleString('de-DE', { maximumFractionDigits: d });
const hhmm = (ms) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const DIRS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
const dirName = (deg) => deg == null ? '' : DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const HOUR = 3600000, MIN = 60000;
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
// Kalendertage addieren – nicht n * 24 h, sonst stimmt der Tag bei der Zeitumstellung (23-/25-Stunden-Tag) nicht
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const isoZ = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
function distKm(a, b, c, d) { const x = rad(c - a), y = rad(d - b); const h = Math.sin(x / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(y / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); }
function whenTxt(ms) {
  const d = new Date(ms), today = dayStart(Date.now());
  const day = dayStart(ms) === today ? 'heute ' : dayStart(ms) === addDays(today, -1) ? 'gestern ' : `${WD[d.getDay()]} `;
  return `${day}${hhmm(ms)} Uhr`;
}
function hourTxt(ms) {
  const today = dayStart(Date.now()), d = dayStart(ms), h = new Date(ms).getHours();
  if (d === today) return `${h} Uhr`;
  if (d === addDays(today, 1)) return h < 6 ? `${h} Uhr in der Nacht` : `morgen ${h} Uhr`;
  return `${WD[new Date(ms).getDay()]} ${h} Uhr`;
}
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;

let toastT;
function toast(msg, ms = 4000, action) {
  const t = $('#toast'); t.innerHTML = ''; const sp = document.createElement('span'); sp.textContent = msg; t.appendChild(sp);
  if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = () => { t.hidden = true; action.fn(); }; t.appendChild(b); }
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, ms);
}
let offlineHits = 0;
async function fetchJSON(url, opts = {}) {
  let r;
  try { r = await fetch(url, { cache: 'no-store', ...opts }); }
  catch { throw new Error('keine Verbindung oder vom Anbieter blockiert (CORS)'); }
  if (r.headers.get('x-sw-cache') === '1') offlineHits++;
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    if (r.status === 429) msg += ' – Abrufgrenze erreicht';
    try { const j = await r.json(); const reason = j.reason || j.message || j.error; if (reason && typeof reason === 'string') msg += ` (${reason})`; } catch { }
    throw new Error(msg);
  }
  const at = Number(r.headers.get('x-sw-time')) || Date.now();
  return { data: await r.json(), at };
}
const getJSON = async (url, opts) => (await fetchJSON(url, opts)).data;

// Gefühlte Temperatur (Australian Apparent Temperature, Steadman) – Wind in km/h
function apparentTemp(t, rh, windKmh) {
  if (t == null || rh == null) return null;
  const e = rh / 100 * 6.105 * Math.exp(17.27 * t / (237.7 + t));
  return t + 0.33 * e - 0.70 * ((windKmh ?? 0) / 3.6) - 4.00;
}
function rhFromDew(t, td) {
  if (t == null || td == null) return null;
  const f = (x) => Math.exp(17.625 * x / (243.04 + x));
  return Math.min(100, 100 * f(td) / f(t));
}

// ---------- Startseiten-Layout ----------
function normLayout() {
  const def = SECTIONS.map(s => ({ id: s.id, on: true }));
  if (!Array.isArray(S.layout)) return def;
  const known = S.layout.filter(l => SECTIONS.some(s => s.id === l.id));
  for (const s of SECTIONS) if (!known.some(l => l.id === s.id)) {
    const i = SECTIONS.findIndex(x => x.id === s.id), before = SECTIONS.slice(i + 1).map(x => x.id);
    const pos = known.findIndex(l => before.includes(l.id));
    known.splice(pos < 0 ? known.length : pos, 0, { id: s.id, on: true });
  }
  return known;
}
const isOn = (id) => (S.layout || []).find(l => l.id === id)?.on !== false;
function applyLayout() {
  const main = $('#content'), credits = $('#credits');
  for (const l of S.layout) {
    const el = main.querySelector(`[data-sec="${l.id}"]`); if (!el) continue;
    main.insertBefore(el, credits);
    el.toggleAttribute('data-off', !l.on);
  }
  if (map && isOn('map')) setTimeout(() => map.invalidateSize(), 60);
}
let layoutDraft = null, layoutWasOff = [], afterLayout = null;
function openLayout(first = false) {
  layoutDraft = S.layout.map(l => ({ ...l }));
  layoutWasOff = S.layout.filter(l => !l.on).map(l => l.id);
  $('#layoutTitle').textContent = first ? (isUpgrade ? `Neu in Version ${WIZARD_VERSION}: Benachrichtigungen einrichten` : 'Willkommen! App einrichten') : 'Startseite anpassen';
  $('#themePick').hidden = !first;
  $('#wizNotify').hidden = !first;
  $('#layoutHead').hidden = !first;
  syncNotifyControls();
  $('#gripHint').innerHTML = I('grip');
  renderLayoutList();
  $('#dlgLayout').showModal();
}
function renderLayoutList() {
  const ul = $('#layoutList'); ul.innerHTML = '';
  layoutDraft.forEach((l, i) => {
    const s = SECTIONS.find(x => x.id === l.id), isNew = S.layoutSeen.length > 0 && !S.layoutSeen.includes(l.id);
    const li = document.createElement('li'); li.dataset.id = l.id; li.classList.toggle('off', !l.on);
    li.innerHTML = `<span class="grip" title="Ziehen zum Verschieben">${I('grip')}</span>`
      + `<label class="lname">${I(s.icon)}<span>${esc(s.name)}${isNew ? ' <span class="new">neu</span>' : ''}<small>${esc(s.sub)}</small></span></label>`
      + `<button type="button" class="mv" data-mv="-1" title="Nach oben" ${i === 0 ? 'disabled style="opacity:.35"' : ''}>${I('up')}</button>`
      + `<button type="button" class="mv" data-mv="1" title="Nach unten" ${i === layoutDraft.length - 1 ? 'disabled style="opacity:.35"' : ''}>${I('down')}</button>`
      + `<input type="checkbox" ${l.on ? 'checked' : ''} aria-label="${esc(s.name)} anzeigen">`;
    li.querySelector('input').onchange = (e) => { l.on = e.target.checked; li.classList.toggle('off', !l.on); commitLayout(); };
    li.querySelector('.lname').onclick = () => { const c = li.querySelector('input'); c.checked = !c.checked; c.onchange({ target: c }); };
    li.querySelectorAll('.mv').forEach(b => b.onclick = () => {
      const j = i + Number(b.dataset.mv); if (j < 0 || j >= layoutDraft.length) return;
      [layoutDraft[i], layoutDraft[j]] = [layoutDraft[j], layoutDraft[i]]; renderLayoutList(); commitLayout();
    });
    initDrag(li, li.querySelector('.grip'));
    ul.appendChild(li);
  });
}
function initDrag(li, handle) {
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const ul = li.parentElement; li.classList.add('dragging');
    const move = (ev) => {
      ev.preventDefault();
      const sibs = [...ul.children].filter(x => x !== li);
      const after = sibs.find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      if (after) { if (li.nextElementSibling !== after) ul.insertBefore(li, after); } else if (ul.lastElementChild !== li) ul.appendChild(li);
    };
    const up = () => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      li.classList.remove('dragging');
      const order = [...ul.children].map(x => x.dataset.id);
      layoutDraft.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      renderLayoutList(); commitLayout();
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  });
}
function commitLayout() { S.layout = layoutDraft.map(l => ({ ...l })); save(); applyLayout(); }
function closeLayout() {
  S.layoutSeen = SECTIONS.map(s => s.id); S.wizardFor = WIZARD_VERSION; save();
  $('#dlgLayout').close();
  if (afterLayout) { const f = afterLayout; afterLayout = null; f(); }
  if (S.layout.some(l => l.on && layoutWasOff.includes(l.id))) refresh();
  if (!isOn('map')) stopAnim();
}

// ---------- Sonne ----------
function sunElevation(lat, lon, date = new Date()) {
  const d = (date - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const g = rad((357.529 + 0.98560028 * d) % 360), q = (280.459 + 0.98564736 * d) % 360;
  const L = rad(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)), e = rad(23.439 - 0.00000036 * d);
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24, ha = rad((gmst * 15 + lon) % 360) - ra;
  return deg(Math.asin(Math.sin(rad(lat)) * Math.sin(dec) + Math.cos(rad(lat)) * Math.cos(dec) * Math.cos(ha)));
}
function sunTimes(dayMs, lat, lon) {
  const noon = new Date(dayMs); noon.setHours(12, 0, 0, 0);
  const jd = noon.getTime() / 86400000 + 2440587.5;
  const n = Math.round(jd - 2451545.0 + 0.0008), Js = n - lon / 360;
  const M = (357.5291 + 0.98560028 * Js) % 360;
  const C = 1.9148 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 0.0003 * Math.sin(rad(3 * M));
  const lam = (M + C + 180 + 102.9372) % 360;
  const Jt = 2451545.0 + Js + 0.0053 * Math.sin(rad(M)) - 0.0069 * Math.sin(rad(2 * lam));
  const dec = Math.asin(Math.sin(rad(lam)) * Math.sin(rad(23.44)));
  const cw = (Math.sin(rad(-0.833)) - Math.sin(rad(lat)) * Math.sin(dec)) / (Math.cos(rad(lat)) * Math.cos(dec));
  const toMs = (j) => (j - 2440587.5) * 86400000;
  if (cw > 1) return { polar: 'night' };
  if (cw < -1) return { polar: 'day' };
  const w = deg(Math.acos(cw)) / 360;
  return { rise: toMs(Jt - w), set: toMs(Jt + w) };
}
// ---------- Mond (Formeln nach astronomyanswers.com / SunCalc, Genauigkeit wenige Minuten) ----------
const J2000_MS = Date.UTC(2000, 0, 1, 12), ECL = rad(23.4397);
const astroDays = (ms) => (ms - J2000_MS) / 86400000;
const raOf = (l, b) => Math.atan2(Math.sin(l) * Math.cos(ECL) - Math.tan(b) * Math.sin(ECL), Math.cos(l));
const decOf = (l, b) => Math.asin(Math.sin(b) * Math.cos(ECL) + Math.cos(b) * Math.sin(ECL) * Math.sin(l));
function moonCoords(d) {
  const L = rad(218.316 + 13.176396 * d), M = rad(134.963 + 13.064993 * d), F = rad(93.272 + 13.229350 * d);
  const l = L + rad(6.289) * Math.sin(M), b = rad(5.128) * Math.sin(F);
  return { ra: raOf(l, b), dec: decOf(l, b), dist: 385001 - 20905 * Math.cos(M) };
}
function moonAltitude(ms, lat, lon) {
  const d = astroDays(ms), c = moonCoords(d), phi = rad(lat);
  const H = rad(280.16 + 360.9856235 * d) + rad(lon) - c.ra;
  return Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
}
// Phase 0 = Neumond, 0,25 = erstes Viertel, 0,5 = Vollmond, 0,75 = letztes Viertel; frac = beleuchteter Anteil
function moonPhase(ms) {
  const d = astroDays(ms), M = rad(357.5291 + 0.98560028 * d);
  const Ls = M + rad(1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + rad(102.9372) + Math.PI;
  const s = { ra: raOf(Ls, 0), dec: decOf(Ls, 0), dist: 149598000 }, m = moonCoords(d);
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(s.dist * Math.sin(phi), m.dist - s.dist * Math.cos(phi));
  const ang = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { frac: (1 + Math.cos(inc)) / 2, phase: 0.5 + 0.5 * inc * (ang < 0 ? -1 : 1) / Math.PI };
}
// Auf- und Untergänge im Zeitraum [from, from + hours] (Horizont inkl. Refraktion/Mondradius)
function moonEvents(from, hours, lat, lon) {
  const ev = [], alt = (h) => moonAltitude(from + h * HOUR, lat, lon) - rad(0.133);
  let h0 = alt(0);
  for (let i = 1; i <= hours; i += 2) {
    // Parabel durch drei Stunden-Werte; Nullstellen im Intervall = Horizontdurchgang, steigend = Aufgang
    const h1 = alt(i), h2 = alt(i + 1), a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2, xe = -b / (2 * a), disc = b * b - 4 * a * h1;
    if (disc >= 0 && a !== 0) {
      const dx = Math.sqrt(disc) / (Math.abs(a) * 2);
      for (const x of [xe - dx, xe + dx]) if (Math.abs(x) <= 1) ev.push({ t: from + (i + x) * HOUR, rise: 2 * a * x + b > 0 });
    } else if (a === 0 && b !== 0 && Math.abs(-h1 / b) <= 1) ev.push({ t: from + (i - h1 / b) * HOUR, rise: b > 0 });
    h0 = h2;
  }
  return ev.sort((p, q) => p.t - q.t);
}
const MOON_NAMES = [[0.03, 'Neumond'], [0.22, 'zunehmende Sichel'], [0.28, 'zunehmender Halbmond'], [0.47, 'zunehmender Mond'], [0.53, 'Vollmond'], [0.72, 'abnehmender Mond'], [0.78, 'abnehmender Halbmond'], [0.97, 'abnehmende Sichel'], [1.01, 'Neumond']];
const moonName = (p) => MOON_NAMES.find(([lim]) => p < lim)[1];
function nextFullNew(ms) {   // nächster Voll- bzw. Neumond (Suche in 1-h-Schritten, auf die Stunde genau)
  const out = {}; let prev = moonPhase(ms).phase;
  for (let t = ms + HOUR; t < ms + 31 * 86400000 && !(out.full && out.new); t += HOUR) {
    const p = moonPhase(t).phase;
    if (!out.full && prev < 0.5 && p >= 0.5) out.full = t;
    if (!out.new && p < prev - 0.5) out.new = t;
    prev = p;
  }
  return out;
}

function renderSun() {
  const p = S.station?.lat != null ? { lat: S.station.lat, lon: S.station.lon, name: `Station ${S.station.name}` } : S.loc ? { ...S.loc } : null;
  const el = $('#sunRow'); if (!p) { el.innerHTML = ''; return; }
  const now = Date.now(); let st = sunTimes(now, p.lat, p.lon), label = '';
  if (st.set && now > st.set) { st = sunTimes(now + 24 * HOUR, p.lat, p.lon); label = ' (morgen)'; }
  if (st.polar) { el.innerHTML = `<div class="tl">Sonne &amp; Mond</div>${st.polar === 'day' ? 'Polartag – die Sonne geht nicht unter' : 'Polarnacht – die Sonne geht nicht auf'}`; return; }
  const len = Math.round((st.set - st.rise) / MIN);
  // Sonnenbogen: tagsüber über dem Horizont (Aufgang → Untergang), nachts darunter (Untergang → nächster Aufgang)
  const today = sunTimes(now, p.lat, p.lon), day = !today.polar && now >= today.rise && now < today.set;
  // Bogen in einem 300 × 84 großen Feld, Horizont bei y = 52; Höchststand y = 8, tiefster Nachtpunkt y = 80
  const X0 = 30, X1 = 270, HZ = 52;
  let f, cy;
  if (day) { f = (now - today.rise) / (today.set - today.rise); cy = 2 * 8 - HZ; }
  else {
    const prevSet = now < today.rise ? sunTimes(now - 24 * HOUR, p.lat, p.lon).set : today.set, nextRise = now < today.rise ? today.rise : st.rise;
    f = Math.min(1, Math.max(0, (now - prevSet) / (nextRise - prevSet))); cy = 2 * 80 - HZ;
  }
  const u = 1 - f, sx = u * u * X0 + 2 * u * f * 150 + f * f * X1, sy = u * u * HZ + 2 * u * f * cy + f * f * HZ;
  const arc = `<svg class="sunarc ${day ? 'day' : 'night'}" viewBox="0 0 300 84" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<path class="arc" d="M${X0} ${HZ} Q150 ${2 * 8 - HZ} ${X1} ${HZ}"/><path class="arc nightarc" d="M${X0} ${HZ} Q150 ${2 * 80 - HZ} ${X1} ${HZ}"/>`
    + `<path class="hz" d="M0 ${HZ} H300"/><circle class="sun" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="8"/></svg>`;
  el.innerHTML = `<div class="tl">Sonne &amp; Mond</div>${arc}`
    + `<div class="sunlbl"><span title="Sonnenaufgang${label} · ${esc(p.name)}">${I('sunrise')}<b>${hhmm(st.rise)}</b></span>`
    + `<span class="muted" title="Tageslänge">${Math.floor(len / 60)} h ${String(len % 60).padStart(2, '0')} min${label}</span>`
    + `<span title="Sonnenuntergang${label} · ${esc(p.name)}"><b>${hhmm(st.set)}</b>${I('sunset')}</span></div>`
    + `<div class="sunrow">${moonRow(now, p)}</div>`;
}
function moonRow(now, p) {
  const mp = moonPhase(now), ev = moonEvents(now, 48, p.lat, p.lon), today = dayStart(now);
  const when = (t) => `${dayStart(t) === today ? '' : dayStart(t) === addDays(today, 1) ? 'morgen ' : `${WD[new Date(t).getDay()]} `}${hhmm(t)}`;
  const rise = ev.find(e => e.rise), set = ev.find(e => !e.rise), nx = nextFullNew(now);
  const items = [rise && [rise.t, `<span title="Mondaufgang · ${esc(p.name)}">${I('moonrise')}<b>${when(rise.t)}</b></span>`],
    set && [set.t, `<span title="Monduntergang · ${esc(p.name)}">${I('moonset')}<b>${when(set.t)}</b></span>`]].filter(Boolean).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  if (!rise && !set) items.push(`<span class="muted">${moonAltitude(now, p.lat, p.lon) > 0 ? 'Mond geht nicht unter' : 'Mond geht nicht auf'}</span>`);
  const nextTxt = [[nx.full, 'Vollmond'], [nx.new, 'Neumond']].filter(x => x[0]).sort((a, b) => a[0] - b[0]).map(([t, n]) => `${n} ${whenDay(t)}`).join(' · ');
  return `<span class="moonbreak"></span>` + items.join('')
    + `<span title="${esc(nextTxt)}">${window.SCENE.moonIcon(mp.phase)}<b>${moonName(mp.phase)}</b><span class="muted">${fmt(mp.frac * 100, 0)} %</span></span>`;
}
const whenDay = (t) => `${WD[new Date(t).getDay()]} ${new Date(t).getDate()}.${new Date(t).getMonth() + 1}.`;

// ---------- Hintergrundszene (scene.js) ----------
let sceneWx = null, sceneRainNow = false, sceneKey = '';
const SEASON_OF_MONTH = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
const PRECIP_OF = { rain: 'rain', sleet: 'sleet', snow: 'snow', hail: 'hail', thunderstorm: 'rain' };
// Vorschau über die Adresse, z. B. ?szene=herbst,tag,klar oder ?szene=winter,nacht,schnee,wind
const SCENE_WORDS = {
  season: { fruehling: 'spring', frühling: 'spring', sommer: 'summer', herbst: 'autumn', winter: 'winter' },
  phase: { morgen: 'dawn', tag: 'day', abend: 'dusk', nacht: 'night' },
  sky: { klar: 'clear', heiter: 'partly', bewoelkt: 'cloudy', bewölkt: 'cloudy', nebel: 'fog' },
  precip: { regen: 'rain', schneeregen: 'sleet', schnee: 'snow', hagel: 'hail' },
  flag: { gewitter: 'storm', heiss: 'hot', heiß: 'hot', wind: 'windy', schneedecke: 'snowCover', frost: 'frost' },
  moon: { sichel: 0.15, halbmond: 0.25, vollmond: 0.5, abnehmend: 0.8, neumond: null }
};
function scenePreview() {
  const q = new URLSearchParams(location.search).get('szene'); if (!q) return null;
  const st = { season: 'summer', phase: 'day', sky: 'clear', precip: null, storm: false, hot: false, windy: false, snowCover: false, frost: false, moon: 0.35 };
  for (const w of q.toLowerCase().split(',').map(x => x.trim())) {
    for (const k of ['season', 'phase', 'sky', 'precip']) if (SCENE_WORDS[k][w]) st[k] = SCENE_WORDS[k][w];
    if (SCENE_WORDS.flag[w]) st[SCENE_WORDS.flag[w]] = true;
    if (w in SCENE_WORDS.moon) st.moon = SCENE_WORDS.moon[w];
  }
  if (st.precip === 'snow') st.snowCover = true;
  if (st.precip && st.sky === 'clear') st.sky = 'cloudy';
  return st;
}
function sceneState() {
  const now = Date.now(), season = SEASON_OF_MONTH[new Date(now).getMonth()];
  let phase;
  if (S.loc) {
    const st = sunTimes(now, S.loc.lat, S.loc.lon), D = 40 * MIN;
    phase = st.polar ? (st.polar === 'day' ? 'day' : 'night')
      : now < st.rise - D || now > st.set + D ? 'night' : now < st.rise + D ? 'dawn' : now > st.set - D ? 'dusk' : 'day';
  } else { const h = new Date(now).getHours(); phase = h < 6 || h >= 20 ? 'night' : h < 8 ? 'dawn' : h >= 18 ? 'dusk' : 'day'; }
  const c = sceneWx || {}, icon = c.icon || '', cond = c.condition || '', temp = c.temperature;
  let precip = PRECIP_OF[cond] || PRECIP_OF[icon] || null;
  if (!precip && sceneRainNow) precip = temp != null && temp <= 0 ? 'snow' : 'rain';   // Radar: regnet gerade am Standort
  let sky = cond === 'fog' || icon === 'fog' ? 'fog' : icon.startsWith('clear') ? 'clear' : icon.startsWith('partly') || icon === 'wind' ? 'partly' : icon === 'cloudy' ? 'cloudy' : null;
  if (!sky) sky = precip ? 'cloudy' : c.cloud_cover == null ? 'partly' : c.cloud_cover < 25 ? 'clear' : c.cloud_cover < 75 ? 'partly' : 'cloudy';
  if (precip && sky === 'clear') sky = 'partly';
  const gust = c.wind_gust_speed_10 ?? c.wind_gust_speed_30 ?? c.wind_gust_speed_60;
  return {
    season, phase, sky, precip, storm: cond === 'thunderstorm' || icon === 'thunderstorm',
    hot: temp != null && temp >= 27, windy: icon === 'wind' || (gust != null && gust >= 50),
    snowCover: precip === 'snow' || (precip === 'sleet' && temp != null && temp <= 1), frost: temp != null && temp <= 0,
    // Mond nachts nur, wenn er über dem Horizont steht; Phase gerundet, damit die Szene nicht ständig neu gezeichnet wird
    moon: phase === 'night' && S.loc && moonAltitude(now, S.loc.lat, S.loc.lon) > 0 ? Math.round(moonPhase(now).phase * 40) / 40 : null
  };
}
function applyGlass() {
  document.documentElement.style.setProperty('--ga', String(S.glass / 100));
  $('#glassVal').textContent = `${S.glass} %`;
  $('#glassRow').hidden = !S.scene;
}
function renderScene() {
  document.body.classList.toggle('scene', !!S.scene);
  applyGlass();
  const box = $('#scene');
  if (!S.scene) { box.innerHTML = ''; sceneKey = ''; return; }
  const st = scenePreview() || sceneState(), key = JSON.stringify(st);
  if (key === sceneKey) return;
  sceneKey = key;
  const layer = document.createElement('div');
  layer.innerHTML = window.SCENE.svg(st);
  box.appendChild(layer);
  requestAnimationFrame(() => requestAnimationFrame(() => { layer.style.opacity = '1'; }));   // sanft überblenden
  setTimeout(() => { while (box.children.length > 1) box.firstElementChild.remove(); }, 1400);
}

// ---------- Aktuelles Wetter ----------
const ICON_TXT = { 'clear-day': 'Sonnig', 'clear-night': 'Klar', 'partly-cloudy-day': 'Teilweise bewölkt', 'partly-cloudy-night': 'Teilweise bewölkt', cloudy: 'Bewölkt', fog: 'Nebel', wind: 'Windig', rain: 'Regen', sleet: 'Schneeregen', snow: 'Schnee', hail: 'Hagel', thunderstorm: 'Gewitter' };
const COND = { fog: 'Nebel', rain: 'Regen', sleet: 'Schneeregen', snow: 'Schnee', hail: 'Hagel', thunderstorm: 'Gewitter' };
// ---------- Kacheln der aktuellen Werte ----------
const DIR_LONG = ['Nord', 'Nordost', 'Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest'];
const dirLong = (deg) => deg == null ? '' : DIR_LONG[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const BFT = [[2, 'still'], [6, 'leiser Zug'], [12, 'leichte Brise'], [20, 'schwache Brise'], [29, 'mäßig'], [39, 'frisch'], [50, 'stark'], [62, 'steif'], [75, 'stürmisch'], [89, 'Sturm'], [Infinity, 'schwerer Sturm']];
const step = (list, v) => list.find(s => v < s[0])[1];
const tile = (label, value, sub, gfx = '') => `<div class="tl">${label}</div><div class="tbody"><div><div class="tv">${value}</div>${sub}</div>${gfx}</div>`;
// senkrechter oder waagrechter Balken mit Markierung (0…1)
const vbar = (f, fill = true) => `<div class="vbar"><i style="height:${fill ? (f * 100).toFixed(0) : 0}%"></i><b style="bottom:calc(${(f * 100).toFixed(0)}% - 4px)"></b></div>`;
function renderTiles(v) {
  const set = (id, html) => { const el = $(id); el.hidden = html == null; if (html != null) el.innerHTML = html; };
  // Wind: Kompass mit Pfeil in Zugrichtung (wie im Diagramm)
  set('#tWind', v.wind == null ? null : tile('Wind', `${fmt(v.wind, 0)}<small> km/h</small>`,
    `<div class="tsub"><b>${step(BFT, v.wind)}</b></div><div class="tsub muted">${v.wdir != null ? `aus ${dirLong(v.wdir)}` : ''}${v.gust != null ? `${v.wdir != null ? ', ' : ''}Böen ${fmt(v.gust, 0)}` : ''}</div>`,
    v.wdir == null ? '' : `<svg class="compass" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26"/><text x="30" y="12">N</text>`
      + `<g transform="rotate(${(v.wdir + 180) % 360} 30 30)"><path d="M30 14 L39 40 L30 34 L21 40 Z"/></g></svg>`));
  // Luftfeuchte mit Taupunkt
  set('#tHum', v.hum == null ? null : tile('Luftfeuchte', `${fmt(v.hum, 0)}<small> %</small>`,
    `<div class="tsub"><b>${step([[30, 'sehr trocken'], [45, 'trocken'], [70, 'angenehm'], [90, 'feucht'], [Infinity, 'sehr feucht']], v.hum)}</b></div>${v.dew != null ? `<div class="tsub muted">Taupunkt ${fmt(v.dew, 0)} °C</div>` : ''}`,
    vbar(v.hum / 100)));
  // Luftdruck (auf Meereshöhe) mit Skala 970–1050 hPa
  if (v.press == null) set('#tPress', null);
  else {
    const f = Math.min(1, Math.max(0, (v.press - 970) / 80));
    set('#tPress', tile('Luftdruck', `${fmt(v.press, 0)}<small> hPa</small>`,
      `<div class="tsub"><b>${step([[995, 'tief'], [1008, 'eher tief'], [1020, 'normal'], [1030, 'eher hoch'], [Infinity, 'hoch']], v.press)}</b></div>`
      + `<div class="pscale2"><span>${Array.from({ length: 21 }, (_, i) => `<i class="${i % 5 ? '' : 'big'}"></i>`).join('')}</span><b style="left:${(f * 100).toFixed(1)}%"></b></div>`
      + `<div class="ends muted"><span>tief</span><span>hoch</span></div>`));
  }
  // Wolken, Niederschlag, Sicht
  set('#tCloud', v.cloud == null && v.precip == null ? null : tile('Wolken', v.cloud != null ? `${fmt(v.cloud, 0)}<small> %</small>` : '–',
    `<div class="tsub"><b>${v.cloud != null ? step([[13, 'klar'], [38, 'heiter'], [63, 'wolkig'], [88, 'stark bewölkt'], [Infinity, 'bedeckt']], v.cloud) : ''}</b></div>`
    + `<div class="tsub muted">${v.precip != null ? `${fmt(v.precip)} mm/h` : ''}${v.vis != null ? `${v.precip != null ? ' · ' : ''}Sicht ${v.vis >= 10000 ? fmt(v.vis / 1000, 0) : fmt(v.vis / 1000, 1)} km` : ''}</div>`,
    v.cloud != null ? vbar(v.cloud / 100) : ''));
}

// ---------- Hinweis-Zeile: das Wichtigste bis Sonnenuntergang bzw. bis zum Morgen ----------
// Regeln nach Vorrang; Daten: ICON-D2-RUC (sonst ICON-D2 / ICON kombiniert) und die Radarvorhersage für die nächsten 2 h
let insightFc = null, nowFeels = null;
async function loadInsight(lat, lon) {
  const vars = ['temperature_2m', 'precipitation', 'snowfall', 'weather_code', 'wind_gusts_10m', 'snow_depth'];
  let rows = null;
  for (const m of ['dwd_icon_d2_ruc_native', 'dwd_icon_d2_native', 'icon_seamless']) {
    try {
      const r = await omHourly(lat, lon, m, vars, 2), c = Object.fromEntries(vars.map(v => [v, r.col(v)]));
      rows = r.time.map((t, i) => ({ t: t * 1000, temp: c.temperature_2m[i], mm: c.precipitation[i] ?? 0, snow: c.snowfall[i] ?? 0, code: c.weather_code[i], gust: c.wind_gusts_10m[i], sd: c.snow_depth[i] ?? null }))
        .filter(x => x.temp != null);
      if (rows.filter(x => x.t > Date.now()).length >= 12) break;
    } catch (e) { rows = null; }
  }
  insightFc = rows && rows.length ? { rows, lat, lon } : null;
  renderNowSub(); renderInsight(); renderSnow();
}
// Schnee-Kachel: Schneehöhe (Modell) jetzt und morgen früh, Neuschnee in den nächsten 24 h – nur wenn Schnee liegt oder kommt
function renderSnow() {
  const el = $('#tSnow'), rows = insightFc?.rows || [], now = Date.now();
  const cur = rows.filter(r => r.sd != null && r.t <= now + HOUR).pop() || rows.find(r => r.sd != null);
  const depth = cur ? cur.sd * 100 : 0;   // m → cm
  const next = rows.filter(r => r.t > now && r.t <= now + 24 * HOUR), fresh = next.reduce((a, r) => a + (r.snow || 0), 0);
  if (depth < 0.5 && fresh < 0.5) { el.hidden = true; return; }
  const morning = new Date(now); morning.setHours(7, 0, 0, 0); if (morning.getTime() <= now) morning.setDate(morning.getDate() + 1);
  const m = rows.find(r => r.t === morning.getTime() && r.sd != null), mDepth = m ? m.sd * 100 : null;
  const cm = (v) => `${fmt(v, v < 10 ? 1 : 0)} cm`;
  // Gletscher und Eisschilde: ICON setzt dort pauschal eine Schneehöhe von mehreren Metern (z. B. 40 m) – keine echte Messgröße
  if (depth >= 1000) {
    el.innerHTML = tile('Schnee', `<small>Gletscher / Eisschild</small>`,
      `<div class="tsub">${fresh >= 0.5 ? `Neuschnee in 24 h: <b>${cm(fresh)}</b>` : 'kein Neuschnee in den nächsten 24 h'}</div>`
      + `<div class="tsub muted">dauerhaft schnee- und eisbedeckt · das Modell setzt hier pauschal ${fmt(depth / 100, 0)} m</div>`, `<span class="snowico">${I('snowflake')}</span>`);
    el.hidden = false; return;
  }
  el.innerHTML = tile('Schnee', depth >= 0.5 ? `${fmt(depth, depth < 10 ? 1 : 0)}<small> cm Schneehöhe</small>` : `<small>keine Schneedecke</small>`,
    `<div class="tsub">${fresh >= 0.5 ? `Neuschnee in 24 h: <b>${cm(fresh)}</b>` : 'kein Neuschnee in den nächsten 24 h'}</div>`
    + (mDepth != null && Math.abs(mDepth - depth) >= 0.5 ? `<div class="tsub muted">${dayStart(morning.getTime()) === dayStart(now) ? 'heute' : 'morgen'} früh ${mDepth >= 0.5 ? cm(mDepth) : 'schneefrei'}</div>` : '')
    + `<div class="tsub muted">Modellwert für den Ort</div>`, `<span class="snowico">${I('snowflake')}</span>`);
  el.hidden = false;
}
function renderNowSub() {
  const today = dayStart(Date.now()), d = insightFc?.rows.filter(r => dayStart(r.t - 1) === today) || [];
  const parts = [];
  if (d.length >= 12) parts.push(`↑ ${fmt(Math.max(...d.map(r => r.temp)), 0)}° ↓ ${fmt(Math.min(...d.map(r => r.temp)), 0)}°`);
  if (nowFeels != null) parts.push(`gefühlt ${fmt(nowFeels, 0)}°`);
  $('#nowSub').textContent = parts.join(' · ');
}
const atHour = (t) => `${new Date(t).getHours()} Uhr`;
function insightWindow(now) {
  const p = S.loc; if (!p) return null;
  let st = sunTimes(now, p.lat, p.lon);
  if (st.polar) return { end: now + 12 * HOUR, head: st.polar === 'day' ? 'Heute' : 'Heute Nacht', day: st.polar === 'day' };
  if (now >= st.rise && now < st.set) return { end: Math.max(st.set, now + 3 * HOUR), head: 'Heute', day: true };
  if (now >= st.set) st = sunTimes(now + 24 * HOUR, p.lat, p.lon);
  return { end: st.rise, head: new Date(now).getHours() >= 12 ? 'Heute Nacht' : 'Bis zum Morgen', day: false };
}
function buildInsight(now = Date.now()) {
  const w = insightWindow(now), fc = insightFc?.rows;
  if (!w) return null;
  const nc = lastNowcast && now - lastNowcastAt < 20 * MIN ? lastNowcast : null;
  const hourStart = now - now % HOUR;
  const win = (fc || []).filter(r => r.t > hourStart && r.t <= w.end + HOUR);   // Stundenwerte gelten für die Stunde davor
  const say = (cls, icon, text) => ({ head: w.head, cls, icon, text });
  const first = (f) => win.find(f), max = (k) => Math.max(...win.map(r => r[k] ?? -Infinity)), min = (k) => Math.min(...win.map(r => r[k] ?? Infinity));
  // 1. Gewitter
  const storm = first(r => r.code >= 95);
  if (storm) return say('warn', 'warn', `Gewitter möglich, am ehesten gegen ${atHour(storm.t)}.`);
  // 2. Orkanartige/stürmische Böen
  const gmax = win.length ? max('gust') : -Infinity;
  if (gmax >= 75) return say('warn', 'wind', `Sturmböen bis ${fmt(gmax, 0)} km/h, am stärksten gegen ${atHour(win.find(r => r.gust === gmax).t)}.`);
  // 3. Radar: regnet gerade bzw. Regen kommt
  if (nc?.atLoc) return say('rain', 'rainIco', nc.until != null ? `Es regnet – laut Radar vorbei gegen ${hhmm(now + nc.until * MIN)}.` : 'Es regnet und hört laut Radar in den nächsten 2 Stunden nicht auf. Schirm mitnehmen.');
  if (nc?.eta != null) return say('rain', 'rainIco', `Regen ab etwa ${hhmm(now + nc.eta * MIN)} – Schirm mitnehmen.`);
  // 4. Schnee
  const snowSum = win.reduce((a, r) => a + (r.snow || 0), 0);
  if (snowSum >= 0.3) return say('rain', 'snowflake', `Schneefall ab etwa ${atHour(first(r => r.snow > 0).t - HOUR)}, zusammen etwa ${fmt(snowSum, snowSum < 3 ? 1 : 0)} cm.`);
  // 5. Regen laut Modell (die nächsten 2 h deckt das Radar ab, wenn vorhanden)
  const rainRows = win.filter(r => r.mm >= 0.1 && (!nc || r.t > now + 2 * HOUR)), rainSum = rainRows.reduce((a, r) => a + r.mm, 0);
  if (rainSum >= 0.3) {
    const from = rainRows[0].t - HOUR, to = rainRows[rainRows.length - 1].t;
    const many = rainRows.length >= Math.max(3, win.filter(r => r.t > from).length * 0.6);
    return say('rain', 'umbrella', many ? `Ab etwa ${atHour(from)} nass bis ${to >= w.end ? (w.day ? 'zum Abend' : 'zum Morgen') : `etwa ${atHour(to)}`} – zusammen ca. ${fmt(rainSum)} mm.`
      : `Zeitweise Regen ab etwa ${atHour(from)}, zusammen ca. ${fmt(rainSum)} mm.`);
  }
  // 6. Stürmische Böen
  if (gmax >= 55) return say('warn', 'wind', `Böen bis ${fmt(gmax, 0)} km/h, am stärksten gegen ${atHour(win.find(r => r.gust === gmax).t)}.`);
  // 7. Glätte und Frost
  const tmin = win.length ? min('temp') : null, tmax = win.length ? max('temp') : null;
  const wetBefore = (fc || []).some(r => r.t > now - 6 * HOUR && r.t <= w.end && r.mm >= 0.1);
  if (tmin != null && tmin <= 0.5 && wetBefore) return say('warn', 'ice', `Glättegefahr – nasse Straßen können bei ${fmt(tmin, 0)} °C überfrieren.`);
  if (tmin != null && tmin <= 0 && !w.day) return say('info', 'snowflake', `Frost bis ${fmt(tmin, 0)} °C – morgen früh Scheiben kratzen.`);
  if (tmax != null && tmax < 0 && w.day) return say('info', 'snowflake', `Dauerfrost, höchstens ${fmt(tmax, 0)} °C.`);
  // 8. Nebel (jetzt laut Station oder in den nächsten 3 Stunden laut Modell)
  if (sceneWx?.condition === 'fog' || sceneWx?.icon === 'fog' || win.some(r => r.t <= now + 3 * HOUR && (r.code === 45 || r.code === 48)))
    return say('info', 'cloud', 'Nebel – Sicht eingeschränkt, vorsichtig fahren.');
  // 9. Hitze
  if (tmax != null && tmax >= 30) return say('warn', 'thermo', `Heiß bis ${fmt(tmax, 0)} °C – viel trinken, Mittagssonne meiden.`);
  // 10. ruhig
  if (!win.length) return null;
  return say('ok', 'check', w.day ? `Bis zum Abend trocken, höchstens ${fmt(tmax, 0)} °C.` : `${w.head === 'Heute Nacht' ? 'Die Nacht bleibt' : 'Bleibt bis zum Morgen'} trocken, tiefstens ${fmt(tmin, 0)} °C.`);
}
function renderInsight() {
  const el = $('#insight'), x = buildInsight();
  el.hidden = !x; if (!x) return;
  el.className = `insight small ${x.cls}`;
  el.innerHTML = `<span class="ihead">${esc(x.head.toUpperCase())}</span><span class="itext">${I(x.icon)}<span>${esc(x.text)}</span></span>`;
}

// Luftqualität am Ort: Europäischer Luftqualitätsindex (EAQI) aus dem CAMS-Modell über Open-Meteo – Modellwerte, keine Messung
const AQI_STEPS = [[20, 'gut', '#50c8a0'], [40, 'ausreichend', '#a0d050'], [60, 'mäßig', '#f0c020'], [80, 'schlecht', '#f07830'], [100, 'sehr schlecht', '#d02040'], [Infinity, 'extrem schlecht', '#801860']];
const aqiStep = (v) => AQI_STEPS.findIndex(s => v <= s[0]);
// Open-Meteo nimmt innerhalb des Europa-Gebiets CAMS Europa (ca. 11 km), sonst CAMS global (ca. 45 km) – grobe Abschätzung über die Gebietsgrenzen
const aqRes = (lat, lon) => lat >= 30 && lat <= 72 && lon >= -25 && lon <= 45 ? { global: false, txt: 'Europa (ca. 11 km)' } : { global: true, txt: 'global (ca. 45 km)' };
// Detailfenster: Verlauf der letzten 3 und nächsten 3 Tage, Schadstoffe mit WHO-Richtwerten (2021), Empfehlung
const AQI_ADVICE = ['Gute Luft – ideal für Aktivitäten im Freien.', 'Ausreichende Luftqualität – Aktivitäten im Freien ohne Einschränkung.',
  'Empfindliche Personen sollten lange oder anstrengende Aktivitäten im Freien eher verkürzen.', 'Anstrengende Aktivitäten im Freien reduzieren, besonders bei Asthma oder Herz-Kreislauf-Beschwerden.',
  'Anstrengung im Freien meiden; empfindliche Personen bleiben besser drinnen.', 'Aktivitäten im Freien möglichst vermeiden.'];
// key, Name, Teilindex, WHO-Richtwert in µg/m³, Mittelungszeit in Stunden
const POLLUTANTS = [['pm2_5', 'Feinstaub PM2,5', 'european_aqi_pm2_5', 15, 24], ['pm10', 'Feinstaub PM10', 'european_aqi_pm10', 45, 24],
  ['nitrogen_dioxide', 'Stickstoffdioxid NO₂', 'european_aqi_nitrogen_dioxide', 25, 24], ['ozone', 'Ozon O₃', 'european_aqi_ozone', 100, 8],
  ['sulphur_dioxide', 'Schwefeldioxid SO₂', 'european_aqi_sulphur_dioxide', 40, 24], ['carbon_monoxide', 'Kohlenmonoxid CO', null, 4000, 24]];
async function openAirDialog() {
  if (!S.loc) return;
  const dlg = $('#dlgAir'), body = $('#airBody');
  $('#airPlace').textContent = S.loc.name; body.className = 'small muted'; body.textContent = 'Lade Luftqualität …';
  if (!dlg.open) dlg.showModal();
  try {
    const vars = ['european_aqi', ...POLLUTANTS.flatMap(p => p[2] ? [p[0], p[2]] : [p[0]])];
    const q = new URLSearchParams({ latitude: S.loc.lat.toFixed(4), longitude: S.loc.lon.toFixed(4), hourly: vars.join(','), current: vars.join(','), past_days: '3', forecast_days: '4', timezone: 'auto', timeformat: 'unixtime' });
    const { data: d } = await fetchJSON(`${OM_AQ}?${q}`);
    const c = d.current || {}, h = d.hourly || {}, t = (h.time || []).map(x => x * 1000), now = Date.now();
    if (c.european_aqi == null) throw new Error('keine Daten');
    const i = aqiStep(c.european_aqi), [, name, col] = AQI_STEPS[i];
    const main = POLLUTANTS.filter(p => p[2] && c[p[2]] != null).sort((a, b) => c[b[2]] - c[a[2]])[0];
    // Mittelwert der letzten n Stunden (WHO-Richtwerte gelten für 24- bzw. 8-Stunden-Mittel)
    const mean = (k, n) => { const v = t.map((x, j) => [x, h[k]?.[j]]).filter(([x, y]) => x <= now && x > now - n * HOUR && y != null).map(([, y]) => y); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const rows = POLLUTANTS.filter(p => c[p[0]] != null).map(([k, label, , lim, n]) => {
      const m = mean(k, n) ?? c[k], r = m / lim, co = k === 'carbon_monoxide';
      const [cls, txt] = r <= 1 ? ['good', 'unter Richtwert'] : r <= 2 ? ['mid', 'über Richtwert'] : ['bad', 'deutlich darüber'];
      const v = (x) => co ? `${fmt(x / 1000, 2)} mg/m³` : `${fmt(x, x < 10 ? 1 : 0)} µg/m³`;
      return `<div class="prow"><div><b>${label}</b><div class="muted">WHO-Richtwert ${v(lim)} (${n}-h-Mittel)</div></div>`
        + `<div class="pval"><b>${v(c[k])}</b><div class="muted">Ø ${n} h ${v(m)}</div><div class="${cls}">${txt}</div></div></div>`;
    }).join('');
    body.className = 'airdlg';
    body.innerHTML = `<div class="airhead"><span class="big" style="color:${col}">${fmt(c.european_aqi, 0)}</span><div><b style="color:${col}">${name}</b>`
      + `<div class="muted">Europäischer Luftqualitätsindex${main ? ` · Hauptschadstoff: ${main[1].replace(/^\S+ /, '')}` : ''}</div></div></div>`
      + `<p>${AQI_ADVICE[i]}</p><h4>Verlauf</h4><div class="muted">letzte 3 und nächste 3 Tage</div>${airTrend(t, h.european_aqi || [], now)}`
      + `<h4>Schadstoffe</h4>${rows}`
      + `<p class="muted">Modellwerte aus dem Copernicus-Dienst CAMS ${aqRes(S.loc.lat, S.loc.lon).txt} über Open-Meteo, keine Messung – für diesen Ort berechnet, aber über eine Gitterzelle gemittelt. Richtwerte: WHO-Leitlinien 2021.</p>`;
  } catch (e) { body.className = 'small muted'; body.textContent = `Luftqualität nicht abrufbar (${e.message}).`; }
}
function airTrend(t, v, now) {
  const pts = t.map((x, j) => [x, v[j]]).filter(([x, y]) => y != null && x >= now - 3 * 24 * HOUR && x <= now + 3 * 24 * HOUR);
  if (pts.length < 2) return '';
  const W = 400, HG = 150, L = 26, R = 6, TOP = 8, B = 20, ymax = Math.max(60, Math.ceil(Math.max(...pts.map(p => p[1])) / 20) * 20);
  const x0 = pts[0][0], x1 = pts[pts.length - 1][0], X = (x) => L + (x - x0) / (x1 - x0) * (W - L - R), Y = (y) => TOP + (1 - Math.min(y, ymax) / ymax) * (HG - TOP - B);
  let s = '';
  for (const [lim, , c] of AQI_STEPS) { const lo = AQI_STEPS[AQI_STEPS.findIndex(q => q[0] === lim) - 1]?.[0] ?? 0; if (lo >= ymax) break; s += `<rect x="${L}" width="${W - L - R}" y="${Y(Math.min(lim, ymax))}" height="${Y(lo) - Y(Math.min(lim, ymax))}" fill="${c}" opacity=".12"/>`; }
  for (let y = 20; y <= ymax; y += 20) s += `<text class="lbl" x="${L - 4}" y="${Y(y) + 3}" text-anchor="end">${y}</text>`;
  for (let d = dayStart(x0 + 24 * HOUR); d < x1; d = addDays(d, 1)) s += `<line class="grid" x1="${X(d)}" x2="${X(d)}" y1="${TOP}" y2="${HG - B}"/><text class="lbl" x="${X(d) + 3}" y="${HG - 6}">${WD[new Date(d).getDay()]}</text>`;
  const line = (list) => list.map(([x, y], k) => `${k ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  const past = pts.filter(p => p[0] <= now), fut = pts.filter(p => p[0] >= (past[past.length - 1]?.[0] ?? now));
  s += `<path class="aqline" d="${line(past)}"/><path class="aqline fut" d="${line(fut)}"/>`;
  const cur = past[past.length - 1];
  if (cur) s += `<line class="nowl" x1="${X(cur[0])}" x2="${X(cur[0])}" y1="${TOP}" y2="${HG - B}"/><circle class="aqdotc" cx="${X(cur[0])}" cy="${Y(cur[1])}" r="4.5"/>`;
  const hi = Math.max(...pts.map(p => p[1])), lo = Math.min(...pts.map(p => p[1]));
  return `<svg class="aqtrend" viewBox="0 0 ${W} ${HG}" role="img" aria-label="Verlauf des Luftqualitätsindex">${s}</svg><div class="muted">Höchstwert ${fmt(hi, 0)} · Tiefstwert ${fmt(lo, 0)} · gestrichelt: Vorhersage</div>`;
}
async function loadAir(lat, lon) {
  const q = new URLSearchParams({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), current: 'european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone', hourly: 'european_aqi', timezone: 'auto', timeformat: 'unixtime', forecast_days: '2' });
  const { data: d } = await fetchJSON(`${OM_AQ}?${q}`);
  const c = d.current || {}, el = $('#airRow');
  if (c.european_aqi == null) { el.hidden = true; return; }
  const i = aqiStep(c.european_aqi), [, name, col] = AQI_STEPS[i];
  // Verlauf bis Mitternacht: wird es später deutlich schlechter, steht das dabei
  const now = Date.now(), end = addDays(dayStart(now), 1), h = d.hourly || {};
  const rest = (h.time || []).map((t, k) => [t * 1000, h.european_aqi?.[k]]).filter(([t, v]) => t > now && t < end && v != null).map(([, v]) => v);
  const worst = rest.length ? aqiStep(Math.max(...rest)) : i;
  const val = (k, label) => c[k] != null ? `${label} ${fmt(c[k], 0)}` : '';
  const parts = [val('pm2_5', 'PM2,5'), val('pm10', 'PM10'), val('nitrogen_dioxide', 'NO₂'), val('ozone', 'O₃')].filter(Boolean);
  const res = aqRes(lat, lon);
  el.innerHTML = tile('Luftqualität', `${fmt(c.european_aqi, 0)} <small style="color:${col}">${name}</small>`,
    `<div class="aqbar"><b style="left:${Math.min(100, c.european_aqi).toFixed(1)}%;background:${col}"></b></div>`
    + `<div class="tsub muted">${worst > i ? `später bis <b>${AQI_STEPS[worst][1]}</b> · ` : ''}${parts.length ? `${parts.join(' · ')} µg/m³` : ''}</div>`
    + (res.global ? `<div class="tsub muted">Modellwert ${res.txt}</div>` : ''));
  el.innerHTML += `<span class="tmore">Details ›</span>`;
  el.title = `Antippen für Verlauf und Schadstoffe – Europäischer Luftqualitätsindex aus dem Copernicus-Modell CAMS ${res.txt} (Modellwerte, keine Messung)`;
  el.setAttribute('role', 'button'); el.tabIndex = 0;
  el.onclick = openAirDialog; el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAirDialog(); } };
  el.hidden = false;
}
// WMO-Wettercode (Open-Meteo) → Symbol und Zustand wie bei Bright Sky
function wmoIcon(code, day = true) {
  if (code == null) return null;
  if (code >= 95) return 'thunderstorm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code === 56 || code === 57 || code === 66 || code === 67) return 'sleet';
  if (code >= 51 && code <= 82) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 2) return day ? 'partly-cloudy-day' : 'partly-cloudy-night';
  return day ? 'clear-day' : 'clear-night';
}
const wmoCond = (code) => { const i = wmoIcon(code); return ['thunderstorm', 'snow', 'sleet', 'rain', 'fog'].includes(i) ? i : 'dry'; };
// Aktuelle Werte aus dem Modell (Open-Meteo, weltweit) – wenn keine Bright-Sky-/DWD-Station erreichbar ist
async function omCurrent(lat, lon) {
  const vars = ['temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation', 'visibility', 'is_day'];
  const q = new URLSearchParams({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), current: vars.join(','), timezone: 'auto', timeformat: 'unixtime' });
  const d = await getJSON(`${OM}?${q}`), c = d.current || {};
  if (c.temperature_2m == null) throw new Error('keine Modellwerte');
  return {
    weather: {
      timestamp: c.time * 1000, temperature: c.temperature_2m, relative_humidity: c.relative_humidity_2m, dew_point: c.dew_point_2m,
      icon: wmoIcon(c.weather_code, c.is_day !== 0), condition: wmoCond(c.weather_code), cloud_cover: c.cloud_cover, pressure_msl: c.pressure_msl,
      wind_speed_10: c.wind_speed_10m, wind_direction_10: c.wind_direction_10m, wind_gust_speed_10: c.wind_gusts_10m,
      precipitation_60: c.precipitation, visibility: c.visibility
    },
    model: true, elevation: d.elevation
  };
}
// Alte Werte des vorigen Orts nicht stehen lassen, wenn für den neuen keine abrufbar sind
function clearCurrent() {
  sceneWx = null; renderScene(); nowFeels = null; renderNowSub();
  $('#nowIcon').innerHTML = window.ICONS.weather('unknown');
  $('#nowTemp').textContent = '– °C'; $('#nowDesc').textContent = '';
  renderTiles({});
}
async function loadCurrent(lat, lon) {
  let d, fallback = false;
  if (S.station?.wmo) {
    try { d = await getJSON(`${BS}/current_weather?wmo_station_id=${encodeURIComponent(S.station.wmo)}&tz=Europe/Berlin`); }
    catch { fallback = true; }
  }
  if (!d) {
    try { d = await getJSON(`${BS}/current_weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&tz=Europe/Berlin`); }
    catch (e) {   // keine Station im Umkreis (z. B. außerhalb Europas): Modellwerte
      try { d = await omCurrent(lat, lon); }
      catch (e2) { if (S.loc?.lat === lat && S.loc?.lon === lon) clearCurrent(); throw new Error(`${e.message}; Modell: ${e2.message}`); }
    }
  }
  if (S.loc?.lat !== lat || S.loc?.lon !== lon) return;   // inzwischen anderer Ort gewählt
  const c = d.weather, src = d.model ? null : (d.sources || []).find(s => s.id === c.source_id) || d.sources?.[0];
  sceneWx = c; renderScene();
  $('#nowIcon').innerHTML = window.ICONS.weather(c.icon);
  $('#nowTemp').textContent = `${fmt(c.temperature)} °C`;
  $('#nowDesc').textContent = COND[c.condition] || ICON_TXT[c.icon] || 'trocken';
  const wind = c.wind_speed_10 ?? c.wind_speed_30 ?? c.wind_speed_60;
  const wdir = c.wind_direction_10 ?? c.wind_direction_30 ?? c.wind_direction_60;
  const gust = c.wind_gust_speed_10 ?? c.wind_gust_speed_30 ?? c.wind_gust_speed_60;
  const precip = c.precipitation_60 ?? c.precipitation_30 ?? c.precipitation_10;
  const feels = apparentTemp(c.temperature, c.relative_humidity, wind);
  nowFeels = feels != null && Math.abs(feels - c.temperature) >= 1 ? feels : null; renderNowSub();
  renderTiles({ wind, wdir, gust, precip, hum: c.relative_humidity, dew: c.dew_point, press: c.pressure_msl, cloud: c.cloud_cover, vis: c.visibility });
  renderInsight();
  const dist = src && S.loc ? distKm(S.loc.lat, S.loc.lon, src.lat, src.lon) : null;
  $('#nowStation').textContent = d.model ? `Modellwerte (Open-Meteo) · keine Messstation in der Nähe · ${hhmm(new Date(c.timestamp))} Uhr`
    : `Station ${src?.station_name ?? '–'}${dist != null ? ` · ${fmt(dist, 0)} km` : ''} · ${hhmm(new Date(c.timestamp))} Uhr`;
  $('#btnStation').title = d.model ? 'Keine Messstation in der Nähe – Werte aus dem Wettermodell' : `DWD-Station ${src?.station_name ?? ''} (${S.station ? 'gewählt' : 'nächste'}) – antippen zum Wechseln`;
  $('#btnStation').classList.toggle('chosen', !!S.station);
  if (fallback) toast(`Station ${S.station.name} liefert gerade keine Werte – zeige nächstgelegene.`);
}
async function openStationDialog() {
  if (!S.loc) { openSearch(); return; }
  const ul = $('#stationList'); ul.innerHTML = '<li class="muted small">Lade Stationen …</li>';
  $('#dlgStation').showModal();
  try {
    const d = await getJSON(`${BS}/sources?lat=${S.loc.lat.toFixed(4)}&lon=${S.loc.lon.toFixed(4)}&max_dist=60000`);
    const seen = new Set(), list = [];
    for (const s of (d.sources || []).filter(s => s.observation_type === 'synop' && s.wmo_station_id)) {
      if (seen.has(s.wmo_station_id)) continue; seen.add(s.wmo_station_id);
      list.push({ ...s, km: distKm(S.loc.lat, S.loc.lon, s.lat, s.lon) });
    }
    list.sort((a, b) => a.km - b.km);
    ul.innerHTML = '';
    const add = (label, sub, sel, fn) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
      if (sel) b.className = 'sel';
      b.innerHTML = `<b>${esc(label)}</b><br><span class="small muted">${esc(sub)}</span>`;
      b.onclick = () => { fn(); syncFavStation(); $('#dlgStation').close(); renderSun(); refresh(); };
      li.appendChild(b); ul.appendChild(li);
    };
    add('Automatisch', 'immer die nächstgelegene Station mit aktuellen Werten', !S.station, () => { S.station = null; save(); drawStationMarker(); });
    for (const s of list) add(s.station_name, `${fmt(s.km, 0)} km · ${fmt(s.height, 0)} m ü. NN · WMO ${s.wmo_station_id}`, S.station?.wmo === s.wmo_station_id,
      () => { S.station = { wmo: s.wmo_station_id, name: s.station_name, lat: s.lat, lon: s.lon }; save(); drawStationMarker(); });
    if (!list.length) ul.insertAdjacentHTML('beforeend', '<li class="muted small">Keine weiteren Stationen im Umkreis gefunden.</li>');
  } catch (e) { ul.innerHTML = `<li class="muted small">Stationen nicht abrufbar (${esc(e.message)})</li>`; }
}

// ---------- Modellstatus ----------
const metaCache = {};
async function modelRun(m) {
  if (!m.meta) return null;
  const c = metaCache[m.meta]; if (c && Date.now() - c.ts < 10 * MIN) return c.run;
  try {
    const d = await getJSON(`${OM_META}/${m.meta}/static/meta.json`);
    const run = d.last_run_initialisation_time ? d.last_run_initialisation_time * 1000 : null;
    metaCache[m.meta] = { ts: Date.now(), run }; return run;
  } catch { metaCache[m.meta] = { ts: Date.now(), run: null }; return null; }
}
const runTxt = (run, at) => run ? `Modelllauf ${whenTxt(run)}` : `Datenstand ${whenTxt(at)}`;

// ---------- Vorhersage-Abruf ----------
// Zeile: { t, temp, feels, dew, mm, pEnd, prob, sun, wind, wdir, gust, icon, cloud, code }
let mosmixCache = null;
async function getMosmix(lat, lon) {
  const key = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (mosmixCache && mosmixCache.key === key && Date.now() - mosmixCache.ts < 15 * MIN) return mosmixCache;
  const from = new Date(dayStart(Date.now())), to = new Date(addDays(from.getTime(), 11));
  const { data: d, at } = await fetchJSON(`${BS}/weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&date=${from.toISOString()}&last_date=${to.toISOString()}&tz=Europe/Berlin`);
  const rows = (d.weather || []).map(w => {
    const t = new Date(w.timestamp).getTime();
    const rh = w.relative_humidity ?? rhFromDew(w.temperature, w.dew_point);
    return {
      t, temp: w.temperature, dew: w.dew_point ?? null, feels: apparentTemp(w.temperature, rh, w.wind_speed),
      mm: w.precipitation ?? 0, pEnd: t, prob: w.precipitation_probability ?? null, sun: w.sunshine ?? null,
      wind: w.wind_speed, wdir: w.wind_direction, gust: w.wind_gust_speed, icon: w.icon, cloud: w.cloud_cover
    };
  }).filter(r => r.temp != null).sort((a, b) => a.t - b.t);
  mosmixCache = { key, ts: Date.now(), at, rows };
  return mosmixCache;
}
async function omHourly(lat, lon, model, vars, days) {
  const q = new URLSearchParams({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), hourly: vars.join(','), models: model, timezone: 'auto', timeformat: 'unixtime', forecast_days: String(days) });
  const { data: d, at } = await fetchJSON(`${OM}?${q}`);
  const h = d.hourly || {};
  const col = (n) => h[n] ?? h[`${n}_${model}`] ?? [];
  return { time: h.time || [], col, at, elevation: d.elevation };
}
async function fcOpenMeteo(lat, lon, H, m) {
  const vars = ['temperature_2m', 'apparent_temperature', 'dew_point_2m', 'precipitation', 'precipitation_probability', 'sunshine_duration', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'];
  const [res, run] = await Promise.all([omHourly(lat, lon, m.key, vars, Math.min(16, Math.ceil(H / 24) + 1)), modelRun(m)]);
  const c = Object.fromEntries(vars.map(v => [v, res.col(v)]));
  const rows = res.time.map((t, i) => ({
    t: t * 1000, temp: c.temperature_2m[i], feels: c.apparent_temperature[i] ?? null, dew: c.dew_point_2m[i] ?? null,
    mm: c.precipitation[i] ?? 0, pEnd: t * 1000, prob: c.precipitation_probability[i] ?? null,
    sun: c.sunshine_duration[i] == null ? null : c.sunshine_duration[i] / 60,
    wind: c.wind_speed_10m[i], wdir: c.wind_direction_10m[i], gust: c.wind_gusts_10m[i]
  }));
  return { rows, at: res.at, run };
}
async function fetchModel(m, lat, lon, H) {
  if (m.src === 'bs') { const r = await getMosmix(lat, lon); return { rows: r.rows, at: r.at, run: null }; }
  return fcOpenMeteo(lat, lon, H, m);
}

// ---------- Verlauf ----------
const currentModel = () => S.model === 'auto' ? null : MODELS.find(m => m.key === S.model) || null;
let fcSeq = 0;
async function loadForecast(lat, lon) {
  const seq = ++fcSeq;
  const m = currentModel(), RH = S.rangeH;
  $('#chartTitle').textContent = rangeTitle(RH);
  $('#chartInfo').textContent = 'Lade Vorhersage …';
  // Reihenfolge der Versuche: Automatisch → feinstes passendes Modell, bei Fehler/fehlenden Daten das nächste
  let tries;
  if (!m) tries = autoCandidates(RH);
  else {
    const longer = m.longer && MODELS.find(x => x.key === m.longer);   // RUC reicht nur ~1 Tag: für längere Zeiträume ICON-D2
    const first = m.maxH >= RH ? m : longer && longer.maxH >= RH ? longer : autoCandidates(RH)[0] || m;
    tries = [first, ...autoCandidates(RH).filter(c => c !== first && (c.maxH > first.maxH || c === MOSMIX))];   // Rückfall auf gröbere Modelle
  }
  const start = new Date(); start.setMinutes(0, 0, 0);
  const t0 = start.getTime(), t1 = t0 + RH * HOUR;
  let used, res, rows, err;
  for (const cand of tries) {
    try {
      res = await fetchModel(cand, lat, lon, RH);
      rows = res.rows.filter(r => r.temp != null && r.t >= t0 - 3 * HOUR && r.t <= t1 + 3 * HOUR).map(r => ({ ...r })).sort((a, b) => a.t - b.t);
      if (rows.filter(r => r.t >= t0 && r.t <= t1).length < 2) throw new Error(`${cand.name} liefert für diesen Ort keine Daten`);
      used = cand; break;
    } catch (e) { err = e; console.warn(`${cand.name}: ${e.message}`); }
  }
  if (!used) throw err;
  // Regenwahrscheinlichkeit: liefert das Modell keine, aus DWD MOSMIX ergänzen
  let probSrc = used.name;
  if (!rows.some(r => r.prob != null && r.t >= t0 && r.t <= t1)) {
    try {
      const mm = await getMosmix(lat, lon), pm = new Map(mm.rows.map(r => [r.t, r.prob]));
      rows.forEach(r => { r.prob = pm.get(r.t) ?? null; });
      probSrc = 'DWD MOSMIX';
    } catch { probSrc = null; }
  }
  if (seq !== fcSeq) return;
  $('#modelInfo').innerHTML = `${I('clock')} <span>${m ? '' : 'Automatisch: '}<b>${esc(used.name)}</b> · ${runTxt(res.run, res.at)}</span>`;
  $('#modelInfo').title = used.info;
  drawChart(rows, t0, t1, used, probSrc);
}

function renderLegend(hasF, hasD) {
  const box = $('#chartLegend');
  const item = (key, cls, label, has, color, style) => `<button type="button" data-k="${key}" class="${S[key] && has ? '' : 'off'}" ${has ? '' : 'disabled title="vom Modell nicht geliefert"'}><i style="border-top-color:${color};border-top-style:${style}"></i>${label}</button>`;
  box.innerHTML = `<button type="button" disabled style="opacity:1"><i style="border-top-color:var(--temp)"></i>Temperatur</button>`
    + item('showFeels', 'f', 'gefühlt', hasF, 'var(--feels)', 'dashed')
    + item('showDew', 'd', 'Taupunkt', hasD, 'var(--dew)', 'dotted');
  box.querySelectorAll('button[data-k]').forEach(b => b.onclick = () => { S[b.dataset.k] = !S[b.dataset.k]; save(); if (lastChart) drawChart(...lastChart); });
}

let lastChart = null;
function drawChart(rows, t0, t1, model, probSrc) {
  lastChart = [rows, t0, t1, model, probSrc];
  const H = (t1 - t0) / HOUR;
  const W = Math.max(300, Math.round($('#chart').clientWidth || 680)), PADL = 34, PADR = 16;
  const plotW = W - PADL - PADR, pph = plotW / H;
  const TOP = 22, TH = W < 500 ? 130 : 150;
  const XL = TOP + TH + 15;
  const hourStep = H <= 12 ? null : [3, 6, 12].find(s => s * pph >= 24);
  const XD = H > 12 && hourStep ? XL + 15 : XL;
  const RAIN_Y = XD + 32, RAIN_H = 34;
  const PROB_Y = RAIN_Y + RAIN_H + 26, PROB_H = 16;
  const WIND_Y = PROB_Y + PROB_H + 26, WIND_H = 34;
  const SUN_Y = WIND_Y + WIND_H + 30, SUN_H = 22;
  const HGT = SUN_Y + SUN_H + 18;
  const x = (t) => PADL + (t - t0) / (t1 - t0) * plotW;

  const tp = rows.filter(r => r.t >= t0 && r.t <= t1);
  const hasF = rows.some(r => r.feels != null), hasD = rows.some(r => r.dew != null);
  const showF = S.showFeels && hasF, showD = S.showDew && hasD;
  renderLegend(hasF, hasD);
  const temps = tp.map(r => r.temp);
  const all = tp.flatMap(r => [r.temp, showF ? r.feels : null, showD ? r.dew : null]).filter(v => v != null);
  let tmin = Math.floor(Math.min(...all) - 1), tmax = Math.ceil(Math.max(...all) + 1);
  if (tmax - tmin < 6) { const mid = (tmax + tmin) / 2; tmin = Math.floor(mid - 3); tmax = Math.ceil(mid + 3); }
  const y = (v) => TOP + TH - (v - tmin) / (tmax - tmin) * TH;
  let svg = '';
  const tickStep = (tmax - tmin) > 20 ? 5 : (tmax - tmin) > 9 ? 2 : 1;
  for (let v = Math.ceil(tmin / tickStep) * tickStep; v <= tmax; v += tickStep)
    svg += `<line class="grid" x1="${PADL}" x2="${W - PADR}" y1="${y(v)}" y2="${y(v)}"/><text class="rowlbl" x="${PADL - 5}" y="${y(v) + 3}" text-anchor="end">${v}°</text>`;
  if (tmin < 0 && tmax > 0) svg += `<line x1="${PADL}" x2="${W - PADR}" y1="${y(0)}" y2="${y(0)}" stroke="#4dabf7" stroke-width="1" stroke-dasharray="4 3"/>`;

  // Zeitachse
  if (H <= 12) {
    const step = 3 * pph >= 48 ? 3 : 6;
    for (let t = t0; t <= t1; t += step * HOUR) {
      const anchor = t === t0 ? 'start' : x(t) > W - PADR - 20 ? 'end' : 'middle';
      svg += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${TOP}" y2="${TOP + TH}"/><text class="xlbl" x="${anchor === 'start' ? x(t) - 4 : x(t)}" y="${XL}" style="text-anchor:${anchor}">${t === t0 ? 'jetzt' : new Date(t).getHours() + ' Uhr'}</text>`;
    }
  } else {
    for (let t = addDays(dayStart(t0), 1); t < t1; t = addDays(t, 1)) svg += `<line class="daysep" x1="${x(t)}" x2="${x(t)}" y1="${TOP}" y2="${XD + 4}"/>`;
    if (hourStep) {
      svg += `<text class="rowlbl" x="${PADL - 5}" y="${XL}" text-anchor="end">Uhr</text>`;
      for (let t = Math.ceil(t0 / HOUR) * HOUR; t <= t1; t += HOUR) {
        const hr = new Date(t).getHours();
        if (hr === 0 || hr % hourStep) continue;
        if (x(t) < PADL + 6 || x(t) > W - PADR - 6) continue;
        svg += `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="${TOP}" y2="${TOP + TH}"/><text class="xlbl" x="${x(t)}" y="${XL}">${hr}</text>`;
      }
    }
    for (let t = dayStart(t0); t < t1; t = addDays(t, 1)) {
      const a = Math.max(t, t0), b = Math.min(addDays(t, 1), t1), span = x(b) - x(a);
      if (span < 14) continue;
      const d = new Date(t), today = dayStart(Date.now());
      const name = t === today ? 'Heute' : t === addDays(today, 1) ? 'Morgen' : WD[d.getDay()];
      const txt = span >= 70 ? `${name} ${t > addDays(today, 1) ? d.getDate() + '.' : ''}`.trim() : span >= 44 ? name : WD[d.getDay()];
      svg += `<text class="xlbl day" x="${(x(a) + x(b)) / 2}" y="${XD}">${txt}</text>`;
    }
  }

  // Kurven
  const curve = (key) => {
    const pts = rows.filter(r => r[key] != null).map(r => [x(r.t), y(r[key])]);
    if (pts.length < 2) return { d: '', pts };
    return { pts, d: pts.map((p, i) => { if (!i) return `M${p[0]},${p[1]}`; const p0 = pts[i - 1], cx = (p0[0] + p[0]) / 2; return `C${cx},${p0[1]} ${cx},${p[1]} ${p[0]},${p[1]}`; }).join(' ') };
  };
  const T = curve('temp');
  svg += `<defs><clipPath id="clipT"><rect x="${PADL}" y="0" width="${plotW}" height="${TOP + TH}"/></clipPath></defs><g clip-path="url(#clipT)">`;
  svg += `<path class="tarea" d="${T.d} L${T.pts[T.pts.length - 1][0]},${TOP + TH} L${T.pts[0][0]},${TOP + TH} Z"/>`;
  if (showD) svg += `<path class="dline" d="${curve('dew').d}"/>`;
  if (showF) svg += `<path class="fline" d="${curve('feels').d}"/>`;
  svg += `<path class="tline" d="${T.d}"/></g>`;
  const label = (r, cls = '') => `<circle class="tdot" cx="${x(r.t)}" cy="${y(r.temp)}" r="3.5"/><text class="tlbl ${cls}" x="${Math.min(Math.max(x(r.t), PADL + 10), W - PADR - 8)}" y="${cls === 'min' ? y(r.temp) + 16 : y(r.temp) - 9}">${fmt(r.temp, 0)}°</text>`;
  if (H <= 12) {
    const iMin = temps.indexOf(Math.min(...temps)), iMax = temps.indexOf(Math.max(...temps));
    const lstep = 3 * pph >= 48 ? 3 : 6;
    tp.forEach((r, i) => { if (((r.t - t0) / HOUR) % lstep === 0 || i === iMin || i === iMax) svg += label(r); });
  } else {
    const days = {};
    tp.forEach(r => { (days[dayStart(r.t)] ||= []).push(r); });
    for (const list of Object.values(days)) {
      const hr = (r) => new Date(r.t).getHours();
      const aft = list.filter(r => hr(r) >= 11 && hr(r) <= 17), morn = list.filter(r => hr(r) >= 2 && hr(r) <= 8);
      if (aft.length >= 2) svg += label(aft.reduce((a, b) => b.temp > a.temp ? b : a));
      if (morn.length >= 2) svg += label(morn.reduce((a, b) => b.temp < a.temp ? b : a), 'min');
    }
  }

  // Zeitblöcke
  const B = H <= 12 ? (pph >= 22 ? 1 : 2) : [3, 6, 12, 24].find(b => b * pph >= 22) || 24;
  const buckets = [];
  if (B === 24) { for (let t = dayStart(t0); t < t1; t = addDays(t, 1)) buckets.push([Math.max(t, t0), Math.min(addDays(t, 1), t1)]); }
  else {
    let t = t0; const h0 = new Date(t0).getHours(), first = (B - (h0 % B)) % B;
    if (first) { buckets.push([t0, t0 + first * HOUR]); t = t0 + first * HOUR; }
    for (; t < t1; t += B * HOUR) buckets.push([t, Math.min(t + B * HOUR, t1)]);
  }
  const stat = buckets.map(([a, b]) => {
    let mm = 0, sun = 0, sunN = 0, u = 0, v = 0, ws = 0, wn = 0, gust = null, prob = null;
    for (const r of rows) {
      const e = r.pEnd - 1;
      if (e >= a && e < b) { mm += r.mm || 0; if (r.sun != null) { sun += r.sun; sunN++; } if (r.prob != null) prob = Math.max(prob ?? 0, r.prob); }
      if (r.t > a && r.t <= b && r.wind != null) {
        ws += r.wind; wn++;
        if (r.wdir != null) { u += r.wind * Math.sin(rad(r.wdir)); v += r.wind * Math.cos(rad(r.wdir)); }
        if (r.gust != null) gust = Math.max(gust ?? 0, r.gust);
      }
    }
    const wdir = (u || v) ? (deg(Math.atan2(u, v)) + 360) % 360 : null;
    return { a, b, mm, prob, sun: sunN ? sun : null, hrs: (b - a) / HOUR, wind: wn ? ws / wn : null, wdir, gust };
  });
  const blk = B === 24 ? 'je Tag' : B > 1 ? `je ${B} h` : '';
  const hasSun = stat.some(s => s.sun != null), hasWind = stat.some(s => s.wind != null), hasProb = stat.some(s => s.prob != null);
  const sunHrs = B >= 6;
  svg += `<text class="rowlbl" x="0" y="${RAIN_Y - 16}">Niederschlag (mm${blk ? ' ' + blk : ''})</text>`;
  svg += `<text class="rowlbl" x="0" y="${PROB_Y - 7}">Regenwahrscheinlichkeit (%${blk ? ', höchster Wert ' + blk : ''})${!hasProb ? ' – nicht verfügbar' : probSrc && probSrc !== model.name ? ` · aus ${probSrc}` : ''}</text>`;
  svg += `<text class="rowlbl" x="0" y="${WIND_Y - 8}">Wind (km/h${blk ? ', Mittel ' + blk : ''}) · Pfeil zeigt Zugrichtung${hasWind ? '' : ' – nicht geliefert'}</text>`;
  svg += `<text class="rowlbl" x="0" y="${SUN_Y - 8}">Sonnenschein (${sunHrs ? 'h' : 'min'}${blk ? ' ' + blk : ''})${hasSun ? '' : ' – vom Modell nicht geliefert'}</text>`;
  const rmax = Math.max(1, ...stat.map(s => s.mm));
  const windCol = (k) => k < 12 ? '#7a8a9c' : k < 29 ? '#1c7ed6' : k < 50 ? '#e67700' : k < 75 ? '#e03131' : '#9c36b5';
  for (const s of stat) {
    const cx = (x(s.a) + x(s.b)) / 2, cw = x(s.b) - x(s.a), bw = Math.min(cw * 0.72, 34);
    const showTxt = cw >= 17;
    const rh = s.mm > 0 ? Math.max(2, s.mm / rmax * RAIN_H) : 0;
    svg += `<line class="grid" x1="${cx - bw / 2}" x2="${cx + bw / 2}" y1="${RAIN_Y + RAIN_H}" y2="${RAIN_Y + RAIN_H}"/>`;
    if (rh) { svg += `<rect class="rbar" x="${cx - bw / 2}" y="${RAIN_Y + RAIN_H - rh}" width="${bw}" height="${rh}" rx="2"/>`; if (showTxt && s.mm >= 0.05) svg += `<text class="rval" x="${cx}" y="${RAIN_Y + RAIN_H - rh - 3}">${fmt(s.mm, s.mm >= 10 ? 0 : 1)}</text>`; }
    if (s.prob != null) {
      const p = Math.round(s.prob), op = 0.08 + 0.8 * p / 100, dark = p >= 55;
      svg += `<rect x="${cx - Math.min(cw - 2, 30) / 2}" y="${PROB_Y}" width="${Math.min(cw - 2, 30)}" height="${PROB_H}" rx="3" fill="#3d8bfd" fill-opacity="${op.toFixed(2)}"><title>Regenwahrscheinlichkeit ${p} %</title></rect>`;
      if (showTxt) svg += `<text class="pval" x="${cx}" y="${PROB_Y + 11.5}" fill="${dark ? '#fff' : 'currentColor'}">${p}</text>`;
    }
    if (s.wind != null) {
      const col = windCol(s.wind), sc = Math.min(1.25, 0.8 + s.wind / 60);
      if (s.wdir != null) svg += `<g transform="translate(${cx} ${WIND_Y + 8}) rotate(${(s.wdir + 180) % 360}) scale(${sc})"><title>${fmt(s.wind, 0)} km/h aus ${dirName(s.wdir)}${s.gust != null ? `, Böen ${fmt(s.gust, 0)} km/h` : ''}</title><path d="M0,-8 L5.5,6 L0,3 L-5.5,6 Z" fill="${col}"/></g>`;
      if (showTxt) svg += `<text class="wval" x="${cx}" y="${WIND_Y + 28}">${fmt(s.wind, 0)}</text>`;
      if (showTxt && s.gust != null && s.gust >= 60) svg += `<text class="gval" x="${cx}" y="${WIND_Y + 39}">B ${fmt(s.gust, 0)}</text>`;
    }
    const maxSun = s.hrs * 60, sv = Math.min(s.sun ?? 0, maxSun), sh = sv > 0 ? Math.max(2, sv / maxSun * SUN_H) : 0;
    svg += `<line class="grid" x1="${cx - bw / 2}" x2="${cx + bw / 2}" y1="${SUN_Y + SUN_H}" y2="${SUN_Y + SUN_H}"/>`;
    if (sh) svg += `<rect class="sbar" x="${cx - bw / 2}" y="${SUN_Y + SUN_H - sh}" width="${bw}" height="${sh}" rx="2"/>`;
    if (sv >= 1 && showTxt) svg += `<text class="sval" x="${cx}" y="${SUN_Y + SUN_H + 12}">${sunHrs ? fmt(sv / 60, 1) : fmt(sv, 0)}</text>`;
  }
  $('#chart').innerHTML = `<svg viewBox="0 0 ${W} ${HGT}" width="${W}" height="${HGT}" role="img" style="color:var(--text)">${svg}</svg>`;
  const rain = stat.reduce((a, s) => a + s.mm, 0), sun = stat.reduce((a, s) => a + (s.sun || 0), 0);
  const gmax = Math.max(0, ...stat.map(s => s.gust ?? 0)), pmax = Math.max(-1, ...stat.map(s => s.prob ?? -1));
  const sunTxt = !hasSun ? '–' : sun >= 60 ? `${fmt(sun / 60, 1)} h` : `${fmt(sun, 0)} min`;
  $('#chartInfo').textContent = `Summe: ${fmt(rain)} mm Niederschlag${pmax >= 0 ? ` (Risiko bis ${fmt(pmax, 0)} %)` : ''} · ${sunTxt} Sonne · Min ${fmt(Math.min(...temps), 0)}° / Max ${fmt(Math.max(...temps), 0)}°${gmax ? ` · Böen bis ${fmt(gmax, 0)} km/h` : ''}`;
}
function initForecastControls() {
  const sel = $('#modelSelect'), groups = {};
  for (const m of MODELS) (groups[m.group] ||= []).push(m);
  sel.innerHTML = `<option value="auto" title="Wählt je nach Zeitraum das feinste passende Modell">Automatisch (passend zum Zeitraum)</option>`
    + Object.entries(groups).map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(m => `<option value="${m.key}" title="${esc(m.info)}">${esc(m.name)}</option>`).join('')}</optgroup>`).join('');
  sel.value = currentModel()?.key || 'auto';
  sel.onchange = () => { S.model = sel.value; save(); updateRangeUI(); reloadForecast(); };
  const sl = $('#rangeSlider');
  sl.max = String(RANGE_STEPS.length - 1);
  sl.value = String(RANGE_STEPS.indexOf(S.rangeH));
  // Modellband unter dem Regler: welcher Abschnitt mit welchem Modell gerechnet wird
  const bands = [];
  RANGE_STEPS.forEach((h, i) => { const k = autoCandidates(h)[0]?.key; if (bands.length && bands[bands.length - 1].k === k) bands[bands.length - 1].n++; else bands.push({ k, n: 1, i }); });
  const N = RANGE_STEPS.length - 1;
  $('#rangeBand').innerHTML = bands.map((b, j) => {
    const a = Math.max(0, b.i - 0.5) / N * 100, e = Math.min(N, b.i + b.n - 0.5) / N * 100;
    return `<span data-k="${b.k}" class="b${j % 2}" style="left:${a}%;width:${e - a}%" title="${esc(MODELS.find(m => m.key === b.k).name)}">${AUTO_SHORT[b.k]}</span>`;
  }).join('');
  let tmr = 0;
  sl.oninput = () => {
    S.rangeH = RANGE_STEPS[Number(sl.value)]; updateRangeUI();
    clearTimeout(tmr); tmr = setTimeout(() => { save(); reloadForecast(); }, 350);   // beim Ziehen erst nach kurzer Pause laden
  };
  sl.onchange = () => { clearTimeout(tmr); save(); reloadForecast(); };
  updateRangeUI();
}
// Anzeige von Zeitraum und (bei „Automatisch“) gewähltem Modell, live beim Ziehen
function updateRangeUI() {
  const h = S.rangeH, auto = !currentModel(), m = auto ? autoCandidates(h)[0] : null;
  $('#chartTitle').textContent = rangeTitle(h);
  $('#rangeVal').textContent = rangeLabel(h);
  $('#rangeSlider').setAttribute('aria-valuetext', rangeTitle(h));
  const opt = $('#modelSelect option[value="auto"]');
  if (opt) opt.textContent = `Automatisch – ${m ? m.name : 'passend zum Zeitraum'}`;
  const band = $('#rangeBand');
  band.hidden = !auto;
  band.querySelectorAll('span').forEach(s => s.classList.toggle('on', !!m && s.dataset.k === m.key));
}
function reloadForecast() { if (S.loc) loadForecast(S.loc.lat, S.loc.lon).catch(showForecastError); }
function showForecastError(e) { $('#chart').innerHTML = ''; $('#modelInfo').textContent = ''; $('#chartInfo').textContent = `Vorhersage nicht abrufbar (${e.message}).`; }

// ---------- 10-Tage-Übersicht (DWD MOSMIX) ----------
function dayIcon(list) {
  const day = list.filter(r => { const h = new Date(r.t).getHours(); return h >= 7 && h <= 19; });
  const L = day.length ? day : list;
  const cnt = (k) => L.filter(r => r.icon === k).length;
  const mm = list.reduce((a, r) => a + (r.mm || 0), 0);
  if (cnt('thunderstorm') >= 1) return 'thunderstorm';
  if (mm >= 0.5) {
    if (cnt('snow') >= 3) return 'snow';
    if (cnt('sleet') >= 3) return 'sleet';
    return L.filter(r => (r.mm || 0) >= 0.1).length >= 5 ? 'rain' : 'showers';
  }
  if (cnt('fog') >= 4) return 'fog';
  const cl = avg(L.map(r => r.cloud).filter(v => v != null));
  if (cl == null) { const c = { 'clear-day': cnt('clear-day'), 'partly-cloudy-day': cnt('partly-cloudy-day'), cloudy: cnt('cloudy') }; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
  return cl < 25 ? 'clear-day' : cl < 70 ? 'partly-cloudy-day' : 'cloudy';
}
// Rückfall für die Tagesübersicht: ECMWF IFS über Open-Meteo, weltweit, stündlich
async function daysOpenMeteo(lat, lon) {
  const vars = ['temperature_2m', 'precipitation', 'weather_code', 'cloud_cover', 'sunshine_duration', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'is_day'];
  const r = await omHourly(lat, lon, 'ecmwf_ifs025', vars, 11), c = Object.fromEntries(vars.map(v => [v, r.col(v)]));
  const rows = r.time.map((t, i) => ({
    t: t * 1000, temp: c.temperature_2m[i], mm: c.precipitation[i] ?? 0, pEnd: t * 1000, prob: null,
    sun: c.sunshine_duration[i] == null ? null : c.sunshine_duration[i] / 60, wind: c.wind_speed_10m[i], wdir: c.wind_direction_10m[i], gust: c.wind_gusts_10m[i],
    icon: wmoIcon(c.weather_code[i], c.is_day[i] !== 0), cloud: c.cloud_cover[i] ?? null
  })).filter(x => x.temp != null);
  return { rows, at: r.at, src: 'ECMWF IFS (Open-Meteo, weltweit)' };
}
function groupDays(rows) {
  const today = dayStart(Date.now()), groups = new Map();
  for (const r of rows) { const d = dayStart(r.t - 1); if (d >= today) (groups.get(d) || groups.set(d, []).get(d)).push(r); }
  return [...groups.entries()].filter(([, l]) => l.length >= 12);
}
async function loadDays(lat, lon) {
  let src;
  try { src = { ...(await getMosmix(lat, lon)), src: 'DWD MOSMIX' }; if (groupDays(src.rows).length < 3) throw new Error('zu wenige Tage'); }
  catch (e) {
    try { src = await daysOpenMeteo(lat, lon); }
    catch (e2) { throw new Error(`MOSMIX: ${e.message}; ECMWF: ${e2.message}`); }
  }
  const { rows, at } = src, today = dayStart(Date.now());
  const days = groupDays(rows).slice(0, 10).map(([d, l]) => ({
    d, tmin: Math.min(...l.map(r => r.temp)), tmax: Math.max(...l.map(r => r.temp)),
    mm: l.reduce((a, r) => a + (r.mm || 0), 0), prob: l.some(r => r.prob != null) ? Math.max(...l.map(r => r.prob ?? 0)) : null,
    sun: l.some(r => r.sun != null) ? l.reduce((a, r) => a + (r.sun || 0), 0) : null,
    gust: Math.max(0, ...l.map(r => r.gust ?? 0)), icon: dayIcon(l)
  }));
  if (!days.length) throw new Error('keine Tageswerte');
  const gmin = Math.min(...days.map(d => d.tmin)), gmax = Math.max(...days.map(d => d.tmax)), span = Math.max(1, gmax - gmin);
  const box = $('#daysList'); box.className = 'days';
  daysRows = rows;
  box.innerHTML = days.map(x => {
    const dt = new Date(x.d), name = x.d === today ? 'Heute' : x.d === addDays(today, 1) ? 'Morgen' : WD[dt.getDay()];
    const rain = x.mm >= 0.1 ? `<b>${fmt(x.mm, x.mm >= 10 ? 0 : 1)} mm</b>` : 'trocken';
    const extra = [x.prob != null && x.prob >= 10 ? `${fmt(x.prob, 0)} %` : '', x.sun != null ? `${fmt(x.sun / 60, 1)} h Sonne` : '', x.gust >= 50 ? `Böen ${fmt(x.gust, 0)}` : ''].filter(Boolean).join(' · ');
    const l = (x.tmin - gmin) / span * 100, w = Math.max(4, (x.tmax - x.tmin) / span * 100);
    return `<div class="day" role="button" tabindex="0" aria-expanded="false" data-d="${x.d}" title="Stundenwerte anzeigen"><div class="dname">${name}<small>${dt.getDate()}.${dt.getMonth() + 1}.</small></div>`
      + `<div class="dico" title="${esc(ICON_TXT[x.icon] || '')}">${window.ICONS.weather(x.icon)}</div>`
      + `<div class="drain">${rain}${extra ? `<br>${extra}` : ''}</div>`
      + `<div class="dtemp"><span class="mn">${fmt(x.tmin, 0)}°</span><div class="tbar"><i style="left:${l.toFixed(1)}%;width:${w.toFixed(1)}%"></i></div><span class="mx">${fmt(x.tmax, 0)}°</span></div></div>`
      + `<div class="dhours" hidden></div>`;
  }).join('');
  if (openDay != null) toggleDay(box.querySelector(`.day[data-d="${openDay}"]`), true);
  $('#daysInfo').textContent = `${src.src} · Datenstand ${whenTxt(at)} · Tag antippen für Stundenwerte${days.some(x => x.prob != null) ? ' · Prozent = höchste stündliche Regenwahrscheinlichkeit' : ''}`;
}
// Stundenwerte eines Tages (00–23 Uhr) unter der Tageszeile auf- und zuklappen; immer nur ein Tag offen
let daysRows = [], openDay = null;
function toggleDay(el, open = el && el.getAttribute('aria-expanded') !== 'true') {
  if (!el) { openDay = null; return; }
  document.querySelectorAll('#daysList .day[aria-expanded="true"]').forEach(o => { o.setAttribute('aria-expanded', 'false'); o.nextElementSibling.hidden = true; });
  openDay = open ? Number(el.dataset.d) : null;
  if (!open) return;
  const d = openDay, box = el.nextElementSibling, now = Date.now();
  const hrs = daysRows.filter(r => dayStart(r.t) === d);
  box.innerHTML = `<div class="hstrip">${hrs.map(r => {
    const dt = new Date(r.t), past = r.t + HOUR <= now;
    const rain = r.mm >= 0.1 ? fmt(r.mm, r.mm >= 10 ? 0 : 1) : '';
    const prob = r.prob != null && r.prob >= 10 ? `${fmt(r.prob, 0)} %` : '';
    return `<div class="hcell${past ? ' past' : ''}"><span class="hh">${String(dt.getHours()).padStart(2, '0')}</span>`
      + `<span class="hico" title="${esc(ICON_TXT[r.icon] || '')}">${window.ICONS.weather(r.icon || 'unknown')}</span>`
      + `<b class="ht">${fmt(r.temp, 0)}°</b><span class="hmm">${rain}</span><span class="hp">${prob}</span></div>`;
  }).join('')}</div>`
    + `<div class="hlegend small muted">Niederschlag in mm je Stunde · Regenwahrscheinlichkeit</div>`;
  box.hidden = false; el.setAttribute('aria-expanded', 'true');
  const cur = box.querySelector('.hcell:not(.past)'), strip = box.firstChild;   // heute: bei der aktuellen Stunde beginnen
  if (cur && cur.previousElementSibling) strip.scrollLeft = cur.offsetLeft - strip.offsetLeft;
}
function initDays() {
  const box = $('#daysList');
  box.onclick = (e) => { const el = e.target.closest('.day'); if (el) toggleDay(el); };
  box.onkeydown = (e) => { const el = e.target.closest('.day'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleDay(el); } };
}

// ---------- Textprognose + Winterhinweise (ICON-D2) ----------
async function loadDayText(lat, lon) {
  const vars = ['temperature_2m', 'dew_point_2m', 'precipitation', 'snowfall', 'weather_code', 'cloud_cover', 'wind_speed_10m', 'wind_gusts_10m', 'snowfall_height', 'freezing_level_height'];
  let model = MODELS.find(m => m.key === 'dwd_icon_d2_native'), res;
  const get = async (m) => {
    const r = await omHourly(lat, lon, m.key, vars, 3);
    const c = Object.fromEntries(vars.map(v => [v, r.col(v)]));
    const rows = r.time.map((t, i) => ({
      t: t * 1000, temp: c.temperature_2m[i], dew: c.dew_point_2m[i], mm: c.precipitation[i] ?? 0, snow: c.snowfall[i] ?? 0,
      code: c.weather_code[i], cloud: c.cloud_cover[i], wind: c.wind_speed_10m[i], gust: c.wind_gusts_10m[i],
      snowH: c.snowfall_height[i] ?? null, frzH: c.freezing_level_height[i] ?? null
    })).filter(x => x.temp != null);
    if (rows.length < 12) throw new Error('keine Daten');
    return { rows, at: r.at, elevation: r.elevation };
  };
  try { res = await get(model); }
  catch { model = MODELS.find(m => m.key === 'icon_seamless'); res = await get(model); }
  let run = await modelRun(model), src = model.name.replace(/ \(.*\)$/, '');
  // Für heute: die Stunden, die ICON-D2-RUC abdeckt (jede Stunde neu gerechnet), daraus – der Rest bleibt ICON-D2
  if (model.key === 'dwd_icon_d2_native' && new Date().getHours() < 20) {
    try {
      const ruc = MODELS.find(m => m.key === 'dwd_icon_d2_ruc_native'), r = await get(ruc), by = new Map(r.rows.map(x => [x.t, x]));
      const last = Math.max(...r.rows.map(x => x.t));
      res = { ...res, rows: res.rows.map(x => x.t <= last && by.has(x.t) ? by.get(x.t) : x) };
      run = await modelRun(ruc) || run; src = 'DWD ICON-D2-RUC';
    } catch (e) { console.warn('ICON-D2-RUC:', e.message); }
  }
  const out = buildDayText(res.rows, Date.now());
  if (!out) { $('#dayText').textContent = 'Keine Textprognose verfügbar.'; $('#dayIcon').innerHTML = ''; $('#daySource').textContent = ''; }
  else {
    $('#dayIcon').innerHTML = window.ICONS.weather(out.icon);
    $('#dayText').textContent = out.text;
    $('#daySource').textContent = `${src} · ${runTxt(run, res.at)}`;
  }
  renderWinter(buildWinter(res.rows, res.elevation, Date.now()));
}
// tomorrow: true = nächster Tag (Standard ab 20 Uhr). Gleiche Logik in wetter-android DailyForecast.dayText() – dort nachziehen.
function buildDayText(rows, now, tomorrow = new Date(now).getHours() >= 20) {
  const base = addDays(dayStart(now), tomorrow ? 1 : 0);
  const word = tomorrow ? 'Morgen' : 'Heute';
  const PER = [{ k: 'V', a: 6, b: 12 }, { k: 'N', a: 12, b: 18 }, { k: 'A', a: 18, b: 24 }];
  const periods = [];
  for (const p of PER) {
    const from = Math.max(base + p.a * HOUR, tomorrow ? 0 : now), to = base + p.b * HOUR;
    const list = rows.filter(r => r.t > from && r.t <= to);
    if (list.length < 2) continue;
    const av = (f) => avg(list.map(f).filter(x => x != null));
    const codes = list.map(r => r.code).filter(c => c != null);
    periods.push({
      k: p.k, list, mm: list.reduce((a, r) => a + (r.mm || 0), 0), cloud: av(r => r.cloud), wind: av(r => r.wind),
      gust: Math.max(0, ...list.map(r => r.gust ?? 0)), codes,
      fog: codes.filter(c => c === 45 || c === 48).length >= list.length / 2,
      tmax: Math.max(...list.map(r => r.temp)), tmin: Math.min(...list.map(r => r.temp))
    });
  }
  if (!periods.length) return null;
  const wetType = (p) => {
    const has = (f) => p.codes.some(f);
    if (has(c => c >= 95)) return 'thunder';
    if (p.mm < 0.2) return null;
    if (has(c => (c >= 71 && c <= 77) || c === 85 || c === 86)) return 'snow';
    if (has(c => [56, 57, 66, 67].includes(c))) return 'freezing';
    if (has(c => c >= 80 && c <= 82)) return 'shower';
    if (has(c => c >= 61 && c <= 65)) return p.mm / p.list.length >= 0.8 ? 'heavy' : 'rain';
    if (has(c => c >= 51 && c <= 55)) return 'drizzle';
    return 'rain';
  };
  const WET = { thunder: 'mit Gewittern', snow: 'mit Schneefall', freezing: 'mit gefrierendem Regen (Glättegefahr)', shower: 'mit Schauern', heavy: 'mit kräftigem Regen', rain: 'mit Regen', drizzle: 'mit Nieselregen' };
  const skyCls = (p) => p.fog ? 4 : (p.cloud ?? 50) < 20 ? 0 : (p.cloud ?? 50) < 45 ? 1 : (p.cloud ?? 50) < 75 ? 2 : 3;
  const SKY_DAY = ['sonnig', 'heiter', 'wolkig', 'bedeckt', 'neblig'], SKY_NIGHT = ['klar', 'überwiegend klar', 'wolkig', 'bedeckt', 'neblig'];
  for (const p of periods) p.wet = wetType(p);
  const anyWet = periods.some(p => p.wet);
  for (const p of periods) p.key = `${skyCls(p)}|${p.wet}`;
  const segs = [];
  for (const p of periods) { const last = segs[segs.length - 1]; if (last && last.key === p.key) last.k += p.k; else segs.push({ k: p.k, key: p.key, p }); }
  for (const sg of segs) {
    const c = skyCls(sg.p), w = sg.k === 'A' ? SKY_NIGHT[c] : SKY_DAY[c];
    sg.desc = sg.p.wet ? `${w} ${WET[sg.p.wet]}` : anyWet ? `${w} und trocken` : w;
  }
  const FIRST = { V: ' Vormittag', N: ' Nachmittag', A: ' Abend', VN: ' tagsüber', NA: ' ab dem Nachmittag', VNA: '' };
  const NEXT = { N: 'am Nachmittag', A: 'am Abend', NA: 'ab dem Nachmittag' };
  let text = segs.length === 1 ? `${word} ${segs[0].desc}` : `${word}${FIRST[segs[0].k] ?? ''} ${segs[0].desc}` + segs.slice(1).map(s => `, ${NEXT[s.k] ?? ''} ${s.desc}`).join('');
  const f = periods[0], l = periods[periods.length - 1];
  if (periods.length > 1 && l.wind - f.wind >= 8 && l.wind >= 15) text += ' bei auffrischendem Wind';
  else if (periods.length > 1 && f.wind - l.wind >= 8 && f.wind >= 15) text += ' bei nachlassendem Wind';
  else if (Math.max(...periods.map(p => p.wind ?? 0)) >= 30) text += ' bei kräftigem Wind';
  text += '.';
  if (!anyWet) text += ' Es bleibt trocken.';
  const gmax = Math.max(...periods.map(p => p.gust));
  if (gmax >= 75) text += ` Sturmböen bis ${fmt(gmax, 0)} km/h.`;
  else if (gmax >= 60) text += ` Stürmische Böen bis ${fmt(gmax, 0)} km/h.`;
  else if (gmax >= 45) text += ` Windböen bis ${fmt(gmax, 0)} km/h.`;
  const dayP = periods.filter(p => p.k !== 'A');
  if (dayP.length) text += ` Höchstwert ${fmt(Math.max(...dayP.map(p => p.tmax)), 0)} °C`;
  else text += ` Temperaturen um ${fmt((l.tmax + l.tmin) / 2, 0)} °C`;
  const night = rows.filter(r => r.t > addDays(base, 1) && r.t <= addDays(base, 1) + 7 * HOUR);
  if (night.length >= 3) text += `, in der Nacht ${fmt(Math.min(...night.map(r => r.temp)), 0)} °C`;
  text += '.';
  const wetP = periods.filter(p => p.wet).sort((a, b) => b.mm - a.mm)[0];
  const main = wetP || periods.find(p => p.k === 'N') || periods[0];
  const ICON_OF = { thunder: 'thunderstorm', snow: 'snow', freezing: 'sleet', shower: 'showers', heavy: 'rain', rain: 'rain', drizzle: 'rain' };
  const icon = main.wet ? ICON_OF[main.wet] : main.fog ? 'fog' : (main.cloud ?? 50) < 20 ? (main.k === 'A' ? 'clear-night' : 'clear-day') : (main.cloud ?? 50) < 75 ? (main.k === 'A' ? 'partly-cloudy-night' : 'partly-cloudy-day') : 'cloudy';
  return { text: text.replace(/\s+/g, ' ').trim(), icon };
}
// Winterhinweise für die nächsten 30 Stunden
function buildWinter(rows, elev, now) {
  const win = rows.filter(r => r.t > now && r.t <= now + 30 * HOUR);
  if (!win.length) return [];
  const out = [];
  const elevR = elev != null ? Math.round(elev / 10) * 10 : null;
  const round100 = (v) => Math.max(0, Math.round(v / 100) * 100);
  // Schneefallgrenze – nur wenn Niederschlag erwartet wird
  const wet = win.filter(r => (r.mm || 0) >= 0.1);
  const sh = wet.map(r => r.snowH ?? (r.frzH != null ? r.frzH - 300 : null)).filter(v => v != null);
  if (wet.length && sh.length && Math.min(...sh) < 1500) {
    const lo = round100(Math.min(...sh)), hi = round100(Math.max(...sh));
    let t = `Schneefallgrenze ${lo === hi ? `um ${lo}` : `zwischen ${lo} und ${hi}`} m`;
    if (elevR != null) {
      t += ` (Standort ${elevR} m)`;
      t += lo <= elevR ? ' – Schnee bzw. Schneeregen bis in den Ort' : lo <= elevR + 300 ? ' – Schnee knapp oberhalb des Ortes, im Ort Regen oder Schneeregen' : ' – im Ort Regen';
    }
    out.push({ icon: 'snowflake', text: t + '.' });
  }
  // Glätte
  const firstOf = (pred) => { for (let i = 0; i < win.length; i++) if (pred(win[i], i)) return win[i].t; return null; };
  const isSnowCode = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
  const all = rows.filter(r => r.t > now - 6 * HOUR && r.t <= now + 30 * HOUR);
  const hz = [];
  const tFrz = firstOf(r => [56, 57, 66, 67].includes(r.code));
  if (tFrz) hz.push({ t: tFrz, why: 'gefrierenden Regen (Glatteis)' });
  const tSnow = firstOf(r => ((r.snow || 0) > 0 || isSnowCode(r.code)) && r.temp <= 1.5);
  if (tSnow) hz.push({ t: tSnow, why: 'Schnee' });
  const tWet = firstOf(r => r.temp <= 0 && all.some(p => p.t < r.t && p.t >= r.t - 6 * HOUR && (p.mm || 0) >= 0.1 && p.temp > 0));
  if (tWet) hz.push({ t: tWet, why: 'überfrierende Nässe' });
  const tRime = firstOf(r => r.temp <= 0 && r.dew != null && r.temp - r.dew <= 1.5 && (r.mm || 0) < 0.1);
  if (tRime) hz.push({ t: tRime, why: 'Reif' });
  if (hz.length) {
    hz.sort((a, b) => a.t - b.t);
    out.push({ icon: 'ice', cls: 'ice', text: `Glättegefahr ab ${hourTxt(hz[0].t)} durch ${hz.map(h => h.why).filter((v, i, a) => a.indexOf(v) === i).join(', ')}.` });
  }
  // Frost
  const tmin = Math.min(...win.map(r => r.temp));
  if (tmin <= 0) {
    const tm = win.find(r => r.temp === tmin).t, t0f = firstOf(r => r.temp <= 0);
    out.push({ icon: 'thermo', text: `Frost ab ${hourTxt(t0f)}, Tiefstwert ${fmt(tmin, 0)} °C gegen ${hourTxt(tm)}.` });
  } else if (tmin <= 3) {
    out.push({ icon: 'thermo', text: `Bodenfrost möglich – Tiefstwert in 2 m Höhe ${fmt(tmin, 0)} °C.` });
  }
  return out;
}
function renderWinter(items) {
  const box = $('#winterHint');
  if (!items.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  box.innerHTML = items.map(i => `<div class="${i.cls || ''}">${I(i.icon)}<span>${esc(i.text)}</span></div>`).join('');
}

// ---------- Warnungen ----------
const sevRank = (s) => ({ minor: 1, moderate: 2, severe: 3, extreme: 4 }[s] || 0);
async function loadWarnings(lat, lon) {
  // Deutschland: DWD über Bright Sky; im Ausland die amtlichen Warnungen des Landes über MeteoAlarm
  // Hochwasser: Warnungen der Bundesländer, nicht vom DWD (nur Android-App)
  const dwdP = getJSON(`${BS}/alerts?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&tz=Europe/Berlin`);
  const [dwd, ma, fl] = await Promise.allSettled([dwdP, loadMeteoAlarm(lat, lon), dwdP.then(d => loadFlood(d.location, lat, lon), () => [])]);
  if (fl.status === 'rejected') console.warn('Hochwasser:', fl.reason?.message || fl.reason);
  if (ma.status === 'rejected') console.warn('MeteoAlarm:', ma.reason?.message || ma.reason);
  if (dwd.status === 'rejected' && ma.status === 'rejected') throw dwd.reason;
  const d = dwd.status === 'fulfilled' ? dwd.value : {};
  const place = d.location?.name ? ` für ${d.location.name}` : '';
  const list = [
    ...(d.alerts || []).map(a => ({ ...a, src: 'DWD', where: place })),
    ...(fl.status === 'fulfilled' ? fl.value : []),
    ...(ma.status === 'fulfilled' ? ma.value : [])
  ].sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || !!b.flood - !!a.flood || new Date(a.onset) - new Date(b.onset));
  const box = $('#warnings'); box.innerHTML = '';
  if (!list.length) return;
  const dt = (s) => s ? new Date(s).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '';
  for (const a of list) {
    const heat = /HITZE/i.test(`${a.event_de} ${a.headline_de}`);
    const el = document.createElement('div');
    el.className = `warn ${heat ? 'heat' : a.flood && !a.rated ? 'flood' : (a.severity || 'minor')}`;
    el.innerHTML = `<div class="w-title">${I(heat ? 'thermo' : a.flood ? 'drop' : 'warn')}${esc(a.headline_de || a.event_de)}</div>`
      + `<div class="w-time">${esc(dt(a.onset))}${a.expires ? ' – ' + esc(dt(a.expires)) : ''}${esc(a.where || '')} · antippen für Details</div>`
      + `<div class="w-det">${esc(a.description_de)}${a.instruction_de ? '\n\n' + esc(a.instruction_de) : ''}`
      + `${a.credit ? `<div class="w-src">${esc(a.credit)}${a.web ? ` · <a href="${esc(a.web)}" target="_blank" rel="noopener">Quelle</a>` : ''}</div>` : ''}</div>`;
    el.onclick = (e) => { if (!e.target.closest('a')) el.classList.toggle('open'); };
    box.appendChild(el);
  }
  if (S.warnNotify) {
    let seen; try { seen = JSON.parse(localStorage.getItem(LS_WARN) || '[]'); } catch { seen = []; }
    for (const a of list) {
      const id = a.alert_id || a.id; if (!id || seen.includes(id)) continue;
      const title = a.src === 'DWD' ? `DWD-Warnung: ${a.headline_de || a.event_de}` : a.sender ? `${a.headline_de} (${a.sender})` : a.headline_de;
      if (await notify(title, a.description_de || '', `warn-${id}`, 'warn')) seen.push(id);
    }
    localStorage.setItem(LS_WARN, JSON.stringify(seen.slice(-50)));
  }
}

// ---------- Hochwasserwarnungen der Bundesländer ----------
// Herausgeber sind die Länder (Länderübergreifendes Hochwasserportal), nicht der DWD. Die Schnittstelle der Warn-App NINA
// erlaubt keinen Abruf aus dem Browser (CORS); die Android-App holt und filtert sie (Flood.java) unter ./hochwasser/<kreis>.
async function loadFlood(place, lat, lon) {
  const cell = String(place?.warn_cell_id ?? '');   // Warnzelle 809572132 → Kreisschlüssel 09572
  if (!NATIVE || !/^\d{9}$/.test(cell)) return [];
  let timer;
  const list = await Promise.race([   // die übrigen Warnungen nicht lange aufhalten
    getJSON(`./hochwasser/${cell.slice(1, 6)}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`),
    new Promise((_, no) => { timer = setTimeout(() => no(new Error('Zeitüberschreitung')), 10000); })
  ]).finally(() => clearTimeout(timer));
  return list.map(a => ({
    ...a, src: 'LHP', where: a.area ? ` · ${a.area}` : '', web: /^https?:\/\//.test(a.web || '') ? a.web : '',
    credit: `${a.sender || 'Hochwasserzentrale'} über Hochwasserportal der Länder (LHP) und NINA (BBK)`
  }));
}

// ---------- Warnungen im Ausland (MeteoAlarm) ----------
// MeteoAlarm sammelt die amtlichen Warnungen der europäischen Wetterdienste (CAP). Die Länder geben das Gebiet unterschiedlich
// an: als Polygon, als MeteoAlarm-Gebietscode (EMMA_ID), als NUTS-Region oder – Tschechien – als ORP-Bezirk (CISORP).
// warngebiete/ enthält dazu vereinfachte Umrisse (erzeugt von tools/warngebiete.py). Der Feed erlaubt keinen Abruf aus dem
// Browser (CORS); die Android-App reicht ihn unter ./meteoalarm/<land> durch.
const MA_FEED = 'https://feeds.meteoalarm.org/api/v1/warnings/feeds-';
const MA_LEVEL = { 2: ['minor', 'Gelbe'], 3: ['moderate', 'Orange'], 4: ['severe', 'Rote'] };
const MA_TYPE = { 1: 'Wind', 2: 'Schnee und Glätte', 3: 'Gewitter', 4: 'Nebel', 5: 'Hitze', 6: 'Kälte', 7: 'Küstenereignis',
  8: 'Waldbrandgefahr', 9: 'Lawinengefahr', 10: 'Regen', 12: 'Hochwasser', 13: 'Regen und Hochwasser' };
const maCache = new Map();
function maData(name) {
  if (!maCache.has(name)) maCache.set(name, getJSON(`./warngebiete/${name}.json`).catch(e => { maCache.delete(name); throw e; }));
  return maCache.get(name);
}
// Punkt in Ring (flach [x, y, x, y, …] in Tausendstel Grad), gerade/ungerade-Regel über alle Ringe eines Polygons
function inRing(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const inArea = (g, x, y) => g.some(poly => poly.reduce((c, ring) => c !== inRing(ring, x, y), false));
// CAP-Polygon: "lat,lon lat,lon …"
function inCapPolygon(s, lat, lon) {
  const r = []; for (const p of String(s).trim().split(/\s+/)) { const [a, b] = p.split(',').map(Number); if (isFinite(a) && isFinite(b)) r.push(b * 1000, a * 1000); }
  return r.length >= 6 && inRing(r, lon * 1000, lat * 1000);
}
// Land(er) und Gebietscodes am Ort
async function maPlaces(lat, lon) {
  const idx = await maData('index'), x = lon * 1000, y = lat * 1000, out = [];
  for (const [cc, c] of Object.entries(idx.countries)) {
    const b = c.bbox; if (!b || x < b[0] - 30 || x > b[2] + 30 || y < b[1] - 30 || y > b[3] + 30) continue;
    if (c.outline.length && !inArea(c.outline, x, y)) continue;
    const data = await maData(cc), areas = Object.entries(data.areas || {});
    const codes = new Set(areas.filter(([, g]) => inArea(g, x, y)).map(([k]) => k));
    // Gibt es Gebiete, muss der Ort in einem davon liegen – sonst liegt er nur im groben Landesumriss (Grenze)
    if (areas.length && !codes.size) continue;
    if (data.orp) {   // Tschechien: nächste Gemeinde → ORP-Bezirk (Prag: 1000 bei ČSÚ, 1100 im CHMI-Feed)
      let best = null, bd = Infinity; const k = Math.cos(lat * Math.PI / 180);
      for (let i = 0; i < data.orp.length; i += 3) { const dy = data.orp[i] - y, dx = (data.orp[i + 1] - x) * k, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = data.orp[i + 2]; } }
      if (best != null) for (const o of best === 1000 ? [1000, 1100] : [best]) { codes.add(String(o)); codes.add(`CZ0${o}`); }
    }
    out.push({ cc, feed: c.feed, codes });
  }
  return out;
}
const capParam = (info, name) => (info.parameter || []).find(p => p.valueName === name)?.value || '';
function maPick(infos) {
  const lang = (i) => String(i.language || '').toLowerCase();
  return infos.find(i => lang(i).startsWith('de')) || infos.find(i => lang(i).startsWith('en')) || infos[0];
}
async function loadMeteoAlarm(lat, lon) {
  const places = await maPlaces(lat, lon); if (!places.length) return [];
  const now = Date.now(), out = [], seen = new Set();
  for (const pl of places) {
    const j = await getJSON(NATIVE ? `./meteoalarm/${pl.feed}` : MA_FEED + pl.feed);
    for (const w of j.warnings || []) {
      const al = w.alert || {}; if (al.status !== 'Actual' || al.msgType === 'Cancel' || !al.info?.length) continue;
      const hit = (info) => (info.area || []).some(a => (a.geocode || []).some(g => pl.codes.has(String(g.value)))
        || [].concat(a.polygon || []).some(p => inCapPolygon(p, lat, lon)));
      if (!al.info.some(hit)) continue;
      const info = maPick(al.info), exp = Date.parse(info.expires);
      if (exp && exp < now) continue;
      const level = parseInt(capParam(info, 'awareness_level'), 10), type = parseInt(capParam(info, 'awareness_type'), 10);
      if (!MA_LEVEL[level]) continue;   // Stufe grün = keine Warnung
      const key = `${type}|${level}|${info.onset}|${info.expires}`; if (seen.has(key)) continue; seen.add(key);
      const sender = String(info.senderName || al.sender || '').split(',')[0].trim();
      const area = (al.info.find(hit)?.area || []).find(a => (a.geocode || []).some(g => pl.codes.has(String(g.value))))?.areaDesc;
      out.push({
        src: 'MeteoAlarm', alert_id: `ma-${al.identifier}`, severity: MA_LEVEL[level][0], sender,
        headline_de: `${MA_LEVEL[level][1]} Warnung: ${MA_TYPE[type] || info.event || 'Unwetter'}`,
        event_de: info.event, description_de: [info.event, info.description].filter(Boolean).join('\n\n'), instruction_de: info.instruction || '',
        onset: info.onset || info.effective, expires: info.expires, web: /^https?:\/\//.test(info.web || '') ? info.web : '',
        where: area ? ` · ${area.replace(/\s*\(.*\)\s*$/, '')}` : '',
        credit: `${sender || 'Nationaler Wetterdienst'} über MeteoAlarm${/^de/i.test(info.language || 'de') ? '' : /^en/i.test(info.language) ? ' · Originaltext englisch' : ` · Originaltext (${info.language})`}`
      });
    }
  }
  return out;
}

// ---------- Pollen ----------
let dwdPollen = null;
const isGermany = () => !S.loc || (S.loc.lat > 47.2 && S.loc.lat < 55.1 && S.loc.lon > 5.8 && S.loc.lon < 15.1 && (!S.loc.sub || /deutschland|germany/i.test(S.loc.sub)));
function autoPollenRegion(lat, lon) { let best = null, bd = Infinity; for (const r of POLLEN_REGIONS) { const d = distKm(lat, lon, r[2], r[3]); if (d < bd) { bd = d; best = r; } } return best; }
const regionOf = (id) => POLLEN_REGIONS.find(r => r[0] === Number(id));
async function getDwdPollen() {
  if (dwdPollen && Date.now() - dwdPollen.ts < 60 * MIN) return dwdPollen;
  const { data, at } = await fetchJSON(DWD_POLLEN);
  dwdPollen = { ts: Date.now(), at, data }; return dwdPollen;
}
const parseDwdTime = (s) => { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/); return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null; };
const dayLabel = (t) => { const today = dayStart(Date.now()); return t === today ? 'Heute' : t === addDays(today, 1) ? 'Morgen' : `${WD[new Date(t).getDay()]} ${new Date(t).getDate()}.`; };
async function loadPollen(lat, lon) {
  const sel = POLLEN.filter(p => S.pollen.includes(p.k));
  if (!sel.length) { renderPollen(null, [], 'Keine Pollenart gewählt – über „Pollenarten wählen“ festlegen.'); return; }
  if (isGermany()) {
    try {
      const { data } = await getDwdPollen();
      const reg = S.pollenRegion !== 'auto' && regionOf(S.pollenRegion) ? regionOf(S.pollenRegion) : autoPollenRegion(lat, lon);
      const entry = (data.content || []).find(c => (c.partregion_id > 0 ? c.partregion_id : c.region_id) === reg[0]);
      if (!entry) throw new Error('Gebiet nicht im DWD-Datensatz');
      const upd = parseDwdTime(data.last_update);
      const shift = upd ? Math.max(0, Math.round((dayStart(Date.now()) - dayStart(upd)) / 86400000)) : 0;
      const keys = ['today', 'tomorrow', 'dayafter_to'].slice(shift);
      const days = keys.map((_, i) => dayLabel(addDays(dayStart(Date.now()), i)));
      const rows = sel.map(p => ({ name: p.name, vals: keys.map(k => PSTEP[entry.Pollen?.[p.k]?.[k]] ?? null) }));
      renderPollen(days, rows, `DWD Pollenflug-Gefahrenindex · Gebiet ${reg[1]}${S.pollenRegion === 'auto' ? ' (automatisch)' : ''} · Stand ${upd ? whenTxt(upd) : data.last_update}`);
      return;
    } catch (e) { console.warn('DWD-Pollen:', e.message); }
  }
  const om = sel.filter(p => p.om);
  const q = new URLSearchParams({ latitude: lat.toFixed(4), longitude: lon.toFixed(4), hourly: (om.length ? om : POLLEN.filter(p => p.om)).map(p => p.om).join(','), timezone: 'auto', timeformat: 'unixtime', forecast_days: '3' });
  const { data: d, at } = await fetchJSON(`${OM_AQ}?${q}`);
  const h = d.hourly || {}, t = (h.time || []).map(x => x * 1000);
  const base = dayStart(Date.now());
  const days = [0, 1, 2].map(i => dayLabel(addDays(base, i)));
  const level = (k, v) => {
    if (v == null) return null;
    const th = k === 'grass_pollen' ? [1, 5, 15, 30, 50, 100] : k === 'ragweed_pollen' || k === 'mugwort_pollen' ? [1, 3, 6, 10, 20, 40] : [1, 10, 30, 50, 100, 200];
    let s = 0; for (const x of th) if (v >= x) s += 0.5; return s;
  };
  const rows = sel.map(p => ({ name: p.name, vals: [0, 1, 2].map(i => {
    if (!p.om) return null;
    const vs = t.map((x, j) => x >= addDays(base, i) && x < addDays(base, i + 1) ? h[p.om]?.[j] : null).filter(v => v != null);
    return vs.length ? level(p.om, Math.max(...vs)) : null;
  }) }));
  renderPollen(days, rows, `Open-Meteo / CAMS (Modell, 11 km) · Stufen aus Pollenkonzentration abgeleitet · Datenstand ${whenTxt(at)}${isGermany() ? ' · DWD-Daten derzeit nicht abrufbar' : ''}`);
}
function renderPollen(days, rows, info) {
  const body = $('#pollenBody');
  $('#pollenScale').innerHTML = PTXT.map((t, i) => i % 2 === 0 ? `<span><i style="background:${PCOL[i]}"></i>${t}</span>` : '').join('') + '<span class="muted">(Zwischenstufen möglich)</span>';
  $('#pollenInfo').textContent = days ? info : '';
  if (!days) { body.className = 'small muted'; body.textContent = info; return; }
  let list = rows;
  if (S.pollenHideZero) list = rows.filter(r => r.vals.some(v => v != null && v > 0));
  const allZero = rows.every(r => r.vals.every(v => v == null || v === 0));
  if (!list.length) { body.className = 'small muted'; body.textContent = 'Für die gewählten Pollenarten wird keine Belastung erwartet.'; return; }
  const cell = (v) => {
    if (v == null) return '<td><div class="pna" title="keine Vorhersage">–</div></td>';
    const i = Math.round(v * 2);
    const bar = [1, 2, 3, 4, 5, 6].map(k => `<i style="${k <= i ? `background:${PCOL[i]}` : ''}"></i>`).join('');
    return `<td><div class="pcell" title="${PTXT[i]}"><div class="pbar">${bar}</div><div class="plabel">${PTXT[i]}</div></div></td>`;
  };
  body.className = '';
  body.innerHTML = `<table class="ptable"><thead><tr><th></th>${days.map(d => `<th>${esc(d)}</th>`).join('')}</tr></thead><tbody>`
    + list.map(r => `<tr><td class="pname">${esc(r.name)}</td>${r.vals.map(cell).join('')}</tr>`).join('') + '</tbody></table>'
    + (allZero ? '<div class="small muted">Derzeit keine Belastung – außerhalb der Blütezeit der gewählten Pollenarten.</div>' : '');
}
function initPollenDialog() {
  $('#pollenIco').innerHTML = I('flower');
  $('#pollenChecks').innerHTML = POLLEN.map(p => `<label class="check"><input type="checkbox" value="${p.k}"> ${esc(p.name)}</label>`).join('');
  const sync = () => $('#pollenChecks').querySelectorAll('input').forEach(c => c.checked = S.pollen.includes(c.value));
  const changed = () => { S.pollen = [...$('#pollenChecks').querySelectorAll('input:checked')].map(c => c.value); save(); reloadPollen(); };
  $('#pollenChecks').onchange = changed;
  $('#btnPollenAll').onclick = () => { S.pollen = POLLEN.map(p => p.k); sync(); changed(); };
  $('#btnPollenNone').onclick = () => { S.pollen = []; sync(); changed(); };
  const rs = $('#setPollenRegion');
  const fillRegions = () => {
    const auto = S.loc ? autoPollenRegion(S.loc.lat, S.loc.lon) : null;
    rs.innerHTML = `<option value="auto">automatisch${auto ? ` (${esc(auto[1])})` : ''}</option>` + POLLEN_REGIONS.map(r => `<option value="${r[0]}">${esc(r[1])}</option>`).join('');
    rs.value = String(S.pollenRegion);
  };
  rs.onchange = () => { S.pollenRegion = rs.value === 'auto' ? 'auto' : Number(rs.value); save(); reloadPollen(); };
  $('#setPollenHideZero').checked = S.pollenHideZero;
  $('#setPollenHideZero').onchange = (e) => { S.pollenHideZero = e.target.checked; save(); reloadPollen(); };
  $('#btnPollenCfg').onclick = () => { sync(); fillRegions(); $('#dlgPollen').showModal(); };
}
function reloadPollen() { if (S.loc) loadPollen(S.loc.lat, S.loc.lon).catch(e => renderPollen(null, [], `Pollenvorhersage nicht abrufbar (${e.message}).`)); }

// ---------- Favoriten ----------
const sameLoc = (a, b) => a && b && distKm(a.lat, a.lon, b.lat, b.lon) < 1;
const currentFav = () => S.favs.find(f => sameLoc(f, S.loc));
function renderFavBtn() {
  const f = currentFav();
  $('#btnFav').innerHTML = I(f ? 'starFill' : 'star');
  $('#btnFav').title = f ? `Favorit „${f.name}“ – antippen zum Entfernen` : 'Als Favorit speichern';
}
function toggleFav() {
  if (!S.loc) { openSearch(); return; }
  const f = currentFav();
  if (f) {
    const idx = S.favs.indexOf(f); S.favs.splice(idx, 1); save(); renderFavBtn();
    toast(`„${f.name}“ aus den Favoriten entfernt.`, 6000, { label: 'Rückgängig', fn: () => { S.favs.splice(idx, 0, f); save(); renderFavBtn(); } });
  } else {
    S.favs.push({ id: Date.now().toString(36), name: S.loc.name, sub: S.loc.sub || '', lat: S.loc.lat, lon: S.loc.lon, station: S.station || null });
    save(); renderFavBtn(); toast(`„${S.loc.name}“ als Favorit gespeichert.`);
  }
}
function syncFavStation() { const f = currentFav(); if (f) { f.station = S.station || null; save(); } }
function openPlaces() { renderFavList(); $('#dlgPlaces').showModal(); }
function renderFavList(editId = null) {
  const ul = $('#favList'); ul.innerHTML = '';
  $('#favHint').hidden = S.favs.length > 0;
  S.favs.forEach((f, i) => {
    const li = document.createElement('li');
    if (editId === f.id) {
      const inp = document.createElement('input'); inp.type = 'text'; inp.value = f.name; inp.setAttribute('aria-label', 'Name');
      const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ficon'; ok.innerHTML = I('ok'); ok.title = 'Speichern';
      const done = () => { const v = inp.value.trim(); if (v) { f.name = v; save(); if (sameLoc(f, S.loc)) { S.loc.name = v; save(); renderLoc(); } } renderFavList(); };
      ok.onclick = done; inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } if (e.key === 'Escape') { e.preventDefault(); renderFavList(); } };
      li.append(inp, ok); ul.appendChild(li); setTimeout(() => { inp.focus(); inp.select(); }, 0); return;
    }
    const main = document.createElement('button'); main.type = 'button'; main.className = 'fmain' + (sameLoc(f, S.loc) ? ' sel' : '');
    main.innerHTML = `<span class="fname">${esc(f.name)}</span><span class="fsub">${esc(f.sub || `${fmt(f.lat, 3)}, ${fmt(f.lon, 3)}`)}${f.station ? ` · Station ${esc(f.station.name)}` : ''}</span>`;
    main.onclick = () => { $('#dlgPlaces').close(); loadFav(f); };
    const up = document.createElement('button'); up.type = 'button'; up.className = 'ficon'; up.innerHTML = I('up'); up.title = 'Nach oben'; up.disabled = i === 0; up.style.opacity = i === 0 ? .35 : 1;
    up.onclick = () => { if (i > 0) { [S.favs[i - 1], S.favs[i]] = [S.favs[i], S.favs[i - 1]]; save(); renderFavList(); } };
    const ed = document.createElement('button'); ed.type = 'button'; ed.className = 'ficon'; ed.innerHTML = I('edit'); ed.title = 'Umbenennen';
    ed.onclick = () => renderFavList(f.id);
    const del = document.createElement('button'); del.type = 'button'; del.className = 'ficon del'; del.innerHTML = I('trash'); del.title = 'Löschen';
    del.onclick = () => {
      S.favs.splice(i, 1); save(); renderFavList(); renderFavBtn();
      toast(`„${f.name}“ gelöscht.`, 6000, { label: 'Rückgängig', fn: () => { S.favs.splice(i, 0, f); save(); renderFavList(); renderFavBtn(); } });
    };
    li.append(main, up, ed, del); ul.appendChild(li);
  });
}
function loadFav(f) { S.station = f.station || null; setLocation(f.lat, f.lon, { name: f.name, sub: f.sub }, true); }

// ---------- Karte ----------
let map = null, marker, stMarker, satLayer, activeBase = null;
const baseLayers = {};
const hasLeaflet = () => typeof window.L !== 'undefined';
function bkg(layer) {
  const l = L.tileLayer.wms(BKG_WMS, { layers: layer, format: 'image/png', version: '1.3.0', tileSize: 512, maxZoom: 19, attribution: BKG_ATTR });
  let err = 0;
  l.on('tileerror', () => { if (++err === 6 && activeBase !== 'osm') { toast('basemap.de nicht erreichbar – zeige OpenStreetMap.'); setBase('osm', false); } });
  l.on('tileload', () => { err = 0; });
  return l;
}
const BASES = {
  bm_grau: () => bkg('de_basemapde_web_raster_grau'),
  bm_farbe: () => bkg('de_basemapde_web_raster_farbe'),
  osm: () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM_ATTR })
};
function setBase(key, persist = true) {
  if (!map) return;
  if (!BASES[key]) key = 'bm_grau';
  if (activeBase === key) return;
  if (activeBase) map.removeLayer(baseLayers[activeBase]);
  (baseLayers[key] ||= BASES[key]()).addTo(map);
  baseLayers[key].bringToBack();
  activeBase = key;
  if (persist) { S.basemap = key; save(); }
}
let SAT = { ...SAT_DEFAULT, source: 'Standard' };
async function discoverSatLayers() {
  try { const c = JSON.parse(localStorage.getItem(LS_SAT) || 'null'); if (c && Date.now() - c.ts < 7 * 86400000) { SAT = c.layers; return; } } catch { }
  try {
    const r = await fetch(`${SAT_WMS}?service=WMS&request=GetCapabilities&version=1.3.0`);
    if (!r.ok) throw new Error();
    const xml = await r.text();
    const names = [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map(m => m[1]).filter(n => n.includes(':'));
    const pick = (cands, re) => cands.find(c => names.includes(c)) || names.find(n => re.test(n));
    const day = pick(['mtg_fd:rgb_geocolour', 'mtg_fd:rgb_truecolour', 'mtg_fd:rgb_naturalcolour'], /^mtg_fd:rgb_(true|natural)/i);
    const night = pick(['mtg_fd:ir105_hrfi', 'mtg_fd:ir105'], /^mtg_fd:.*ir_?105/i) || pick([], /^mtg_fd:.*ir/i);
    if (day || night) { SAT = { day: day || SAT_DEFAULT.day, night: night || day || SAT_DEFAULT.night, source: 'EUMETSAT-Katalog' }; localStorage.setItem(LS_SAT, JSON.stringify({ ts: Date.now(), layers: SAT })); }
  } catch { }
}
function satLayerName() {
  const day = S.satDay.trim() || SAT.day, night = S.satNight.trim() || SAT.night;
  if (S.sat === 'day') return day;
  if (S.sat === 'night') return night;
  const p = S.loc || { lat: 50, lon: 10 };
  return sunElevation(p.lat, p.lon) > 3 ? day : night;
}
const isDayLayer = () => satLayerName() === (S.satDay.trim() || SAT.day);
function initMap() {
  if (!hasLeaflet()) { $('#map').innerHTML = '<div class="nomap">Karte konnte nicht geladen werden (keine Verbindung zum Kartendienst). Bitte später erneut öffnen.</div>'; return; }
  map = L.map('map', { maxZoom: 14 }).setView([49.6, 11.0], 8);
  setBase(S.basemap, false);
  map.attributionControl.addAttribution('Radar: <a href="https://www.dwd.de/" target="_blank" rel="noopener">DWD</a>');
  satLayer = L.tileLayer.wms(SAT_WMS, { layers: satLayerName(), format: 'image/png', transparent: true, version: '1.3.0', tileSize: 512, opacity: 0.85, zIndex: 10, attribution: 'Satellit © <a href="https://www.eumetsat.int/" target="_blank" rel="noopener">EUMETSAT</a>' });
  let satErr = 0;
  satLayer.on('tileerror', () => { if (++satErr === 4) toast(`Satellitenebene „${satLayerName()}“ nicht abrufbar – in den Einstellungen andere Ebene wählen.`, 6000); });
  satLayer.on('tileload', () => { satErr = 0; });
  // DWD-Warnungen auf Gemeindeebene (Warngebiete zusammengefasst); Antippen zeigt die Warnungen an diesem Punkt
  warnLayer = L.tileLayer.wms(DWD_WMS, { layers: DWD_WARN, format: 'image/png', transparent: true, version: '1.3.0', tileSize: 512, opacity: 0.7, zIndex: 15,
    attribution: 'Warnungen: <a href="https://www.dwd.de/warnungen" target="_blank" rel="noopener">DWD</a>' });
  map.on('click', (e) => { if (S.mapMode === 'warn') showWarnAt(e.latlng); else if (S.mapMode === 'snow') showSnowAt(e.latlng); });
  map.on('contextmenu', (e) => {
    const div = document.createElement('div'), b = document.createElement('button');
    div.innerHTML = `<div style="margin-bottom:.4rem">${fmt(e.latlng.lat, 4)}, ${fmt(e.latlng.lng, 4)}</div>`;
    b.textContent = 'Als Standort setzen';
    b.onclick = async () => { map.closePopup(); setLocation(e.latlng.lat, e.latlng.lng, await reverseGeocode(e.latlng.lat, e.latlng.lng)); };
    div.appendChild(b); L.popup().setLatLng(e.latlng).setContent(div).openOn(map);
  });
}

// ---- Radar-Animation (DWD-WMS mit TIME-Parameter, 10-Minuten-Schritte, −1 h bis +2 h) ----
const anim = { times: [], idx: 0, nowIdx: 0, layers: new Map(), timer: null, hold: 0 };
let radarTimes = [];        // Zeitpunkte aus dem Bright-Sky-Radar (gleiches DWD-RV-Produkt)
let capCache = null;
const radarVisible = () => isOn('map') && (S.mapMode === 'radar' || S.mapMode === 'both');
async function capTimes() {
  if (capCache && Date.now() - capCache.ts < 5 * MIN) return capCache.times;
  const r = await fetch(DWD_RADAR_CAPS); if (!r.ok) throw new Error();
  const xml = await r.text();
  const m = xml.match(/<Dimension[^>]*name="time"[^>]*>([^<]+)<\/Dimension>/i); if (!m) throw new Error();
  const times = [];
  for (const part of m[1].trim().split(',')) {
    const iv = part.split('/');
    if (iv.length === 3) {
      const a = Date.parse(iv[0]), b = Date.parse(iv[1]), st = (iv[2].match(/PT(\d+)M/) || [0, 5])[1] * MIN;
      for (let t = Math.max(a, Date.now() - 3 * HOUR); t <= b; t += st) times.push(t);
    } else { const t = Date.parse(part); if (isFinite(t)) times.push(t); }
  }
  capCache = { ts: Date.now(), times }; return times;
}
async function updateAnimFrames() {
  if (!map) return;
  const now = Date.now();
  let times = radarTimes.length ? radarTimes.slice() : null;
  if (!times) { try { times = await capTimes(); } catch { times = null; } }
  if (!times || !times.length) {   // Zeitpunkte schätzen: 5-Minuten-Raster, letztes Bild ca. 5 min alt
    const base = Math.floor(now / (5 * MIN)) * 5 * MIN - 5 * MIN; times = [];
    for (let k = -12; k <= 24; k++) times.push(base + k * 5 * MIN);
  }
  times = [...new Set(times)].filter(t => t >= now - 62 * MIN && t <= now + 125 * MIN).sort((a, b) => a - b);
  if (!times.length) return;
  let ni = 0; times.forEach((t, i) => { if (t <= now + MIN) ni = i; });
  const sel = times.filter((t, i) => (((i - ni) % 2) + 2) % 2 === 0);
  const keep = new Set(sel);
  for (const [t, l] of anim.layers) if (!keep.has(t)) { map.removeLayer(l); anim.layers.delete(t); }
  const curT = anim.times[anim.idx];
  anim.times = sel; anim.nowIdx = sel.indexOf(times[ni]);
  $('#animSlider').max = String(sel.length - 1);
  showFrame(anim.timer && sel.includes(curT) ? sel.indexOf(curT) : anim.nowIdx);
}
function animLayer(t) {
  if (!anim.layers.has(t)) {
    const l = L.tileLayer.wms(DWD_WMS, { layers: DWD_RADAR, format: 'image/png', transparent: true, version: '1.3.0', tileSize: 512, opacity: 0, zIndex: 20, time: isoZ(t) });
    anim.layers.set(t, l);
    if (radarVisible()) l.addTo(map);
  }
  return anim.layers.get(t);
}
function showFrame(i) {
  if (!map || !anim.times.length) return;
  anim.idx = Math.max(0, Math.min(anim.times.length - 1, i));
  const t = anim.times[anim.idx];
  if (radarVisible()) {
    const cur = animLayer(t);
    for (let k = 1; k <= 2; k++) if (anim.times[anim.idx + k]) animLayer(anim.times[anim.idx + k]);   // vorladen
    for (const l of anim.layers.values()) l.setOpacity(l === cur ? 0.8 : 0);
  }
  $('#animSlider').value = String(anim.idx);
  const diff = Math.round((t - anim.times[anim.nowIdx]) / MIN), el = $('#animTime');
  el.textContent = diff > 0 ? `${hhmm(t)} · Prognose +${diff} min` : diff < 0 ? `${hhmm(t)} · vor ${-diff} min` : `${hhmm(t)} · aktuell`;
  el.classList.toggle('fc', diff > 0);
}
function playAnim() {
  if (anim.timer) { stopAnim(); return; }
  if (!anim.times.length) return;
  if (anim.idx >= anim.times.length - 1) showFrame(0);
  $('#btnPlay').innerHTML = I('pause'); $('#btnPlay').title = 'Animation anhalten';
  anim.timer = setInterval(() => {
    if (anim.hold > 0) { anim.hold--; return; }
    if (anim.idx >= anim.times.length - 1) { anim.hold = 2; showFrame(0); return; }
    showFrame(anim.idx + 1);
    if (anim.idx === anim.times.length - 1) anim.hold = 2;
  }, 650);
}
function stopAnim() {
  clearInterval(anim.timer); anim.timer = null; anim.hold = 0;
  $('#btnPlay').innerHTML = I('play'); $('#btnPlay').title = 'Animation abspielen';
}
function windyUrl() {
  const p = S.loc || { lat: 49.6, lon: 11 };
  const q = new URLSearchParams({ lat: p.lat.toFixed(3), lon: p.lon.toFixed(3), detailLat: p.lat.toFixed(3), detailLon: p.lon.toFixed(3), zoom: '7', level: 'surface', overlay: 'wind', product: 'ecmwf', menu: '', message: 'true', marker: 'true', calendar: 'now', pressure: 'true', type: 'map', location: 'coordinates', detail: '', metricWind: 'km/h', metricTemp: '°C', radarRange: '-1' });
  return `https://embed.windy.com/embed2.html?${q}`;
}
const DWD_WARN = 'dwd:Warnungen_Gemeinden_vereinigt';
let warnLayer;
const SEV_DE = { Minor: 'Warnung', Moderate: 'markantes Wetter', Severe: 'Unwetter', Extreme: 'extremes Unwetter' };
async function showWarnAt(ll) {
  const d = 0.001, q = new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo', layers: DWD_WARN, query_layers: DWD_WARN, styles: '', crs: 'EPSG:4326',
    bbox: [ll.lat - d, ll.lng - d, ll.lat + d, ll.lng + d].map(v => v.toFixed(5)).join(','), width: '3', height: '3', i: '1', j: '1',
    info_format: 'application/json', feature_count: '10', propertyName: 'EVENT,SEVERITY,HEADLINE,ONSET,EXPIRES,EC_AREA_COLOR' });
  const pop = L.popup({ maxWidth: 280 }).setLatLng(ll).setContent('Lade Warnungen …').openOn(map);
  try {
    const j = await getJSON(`${DWD_WMS}?${q}`), list = (j.features || []).map(f => f.properties).sort((a, b) => new Date(a.ONSET) - new Date(b.ONSET));
    const when = (s) => { const t = new Date(s).getTime(); return `${dayStart(t) === dayStart(Date.now()) ? '' : `${WD[new Date(t).getDay()]} `}${hhmm(t)}`; };
    pop.setContent(list.length ? list.map(w => `<div class="wpop"><i style="background:rgb(${(w.EC_AREA_COLOR || '200 200 200').split(' ').join(',')})"></i><div><b>${esc(w.HEADLINE || w.EVENT)}</b>`
      + `<div class="small">${esc(SEV_DE[w.SEVERITY] || '')} · ${when(w.ONSET)} – ${when(w.EXPIRES)}</div></div></div>`).join('') : 'Keine Warnung für diesen Ort.');
  } catch (e) { pop.setContent(`Warnungen nicht abrufbar (${esc(e.message)}).`); }
}
// ---------- Schneekarte ----------
// Schneehöhe aus DWD ICON-D2 (Mitteleuropa, 2,2 km, bis +48 h) und ICON-EU (Europa, 6,5 km, bis +5 Tage) als Bilder in
// Web-Mercator – jetzt und alle 6 Stunden –, alle 3 h neu von der GitHub Action „Schneekarte“ (tools/schneekarte.py) auf den
// Branch „schneekarte“ gelegt. Zu jedem Bild gibt es ein Graustufenbild mit der Schneehöhe in cm auf dem Längen-/Breitengitter;
// daraus liest die App die Werte für viele Orte auf einmal (Schnee-Suche nach Region). Fehlt der Branch, eine mitgelieferte Kopie.
const SNOW_SRC = ['https://raw.githubusercontent.com/mohnstollen/regenradar/schneekarte/', './schneekarte/'];
const SNOW_ATTR = 'Schneehöhe: <a href="https://www.dwd.de/" target="_blank" rel="noopener">DWD</a> ICON (Modell)';
let snowMeta = null, snowBase = '', snowLoaded = 0, snowIdx = 0, snowShown = null, snowPlayT = null;
const snowLayers = new Map();   // Zeitpunkt (Index) → Ebenengruppe der Bilder
const snowData = new Map();     // Datei → Promise mit den Graustufen (Uint8Array, Zeile 0 = Norden)
const snowFrames = () => snowMeta?.frames || [];
const snowT = (k) => new Date(snowFrames()[k]?.t).getTime();
async function loadSnowLayers() {
  if (snowMeta && Date.now() - snowLoaded < 30 * MIN) return;
  let pick = null, err = null;
  for (const b of SNOW_SRC) {
    try {
      const m = await getJSON(`${b}schnee.json?_t=${Math.floor(Date.now() / (15 * MIN))}`);
      if (!pick || m.frames?.length) pick = { m, b };
      if (m.frames?.length) break;   // Format ab 3.28 (mit Vorhersage) bevorzugen
    } catch (e) { err = e; }
  }
  if (!pick) throw err || new Error('Schneekarte nicht verfügbar');
  snowLoaded = Date.now();
  if (snowMeta && snowMeta.made === pick.m.made && snowBase === pick.b) return;
  const keep = snowMeta && snowIdx > 0 ? snowT(snowIdx) : null;
  clearSnowLayers(); snowLayers.clear(); snowData.clear(); snowShown = null;
  const m = pick.m;
  if (!m.frames?.length) m.frames = [{ t: m.layers?.[m.layers.length - 1]?.run, layers: m.layers || [] }];   // altes Format: nur „jetzt“
  snowMeta = m; snowBase = pick.b;
  $('#snowSlider').max = String(m.frames.length - 1);
  $('#snowBar').hidden = S.mapMode !== 'snow' || m.frames.length < 2;
  renderSnowLegend();
  // gewählten Zeitpunkt behalten, wenn es ihn im neuen Lauf noch gibt
  const k = keep ? m.frames.findIndex(f => new Date(f.t).getTime() === keep) : 0;
  showSnowFrame(Math.max(0, k), false);
  if (snowCur) { snowCur.places.forEach(placeIx); snowListSoon(); }
}
function renderSnowLegend() {
  const m = snowMeta; if (!m) return;
  $('#snowLegend').innerHTML = m.steps.map((v, i) => `<i style="background:${m.colors[i]}"></i>${i === m.steps.length - 1 ? `über ${v}` : v}`).join('') + ' cm';
}
function clearSnowLayers() { if (map) for (const g of snowLayers.values()) if (map.hasLayer(g)) map.removeLayer(g); snowShown = null; }
const snowImgUrl = (l) => `${snowBase}${l.image}?v=${encodeURIComponent(l.run)}`;
function snowFrameGroup(k) {
  let g = snowLayers.get(k);
  if (!g) {
    g = L.layerGroup(snowFrames()[k].layers.map(l => L.imageOverlay(snowImgUrl(l), l.bounds, { opacity: 0.8, zIndex: 12, className: 'snowimg', attribution: SNOW_ATTR })));
    snowLayers.set(k, g);
  }
  return g;
}
// Zeitpunkt k zeigen: neues Bild darüberlegen, das alte erst entfernen, wenn das neue geladen ist (kein Flackern)
function showSnowFrame(k, list = true) {
  const fr = snowFrames(); if (!fr.length) return;
  snowIdx = Math.max(0, Math.min(fr.length - 1, k));
  $('#snowSlider').value = String(snowIdx);
  const lt = $('#snowTime'); lt.textContent = snowLabel(snowIdx, true); lt.classList.toggle('fc', snowIdx > 0);
  if (map && S.mapMode === 'snow') {
    const g = snowFrameGroup(snowIdx);
    if (g !== snowShown) {
      snowShown = g; g.addTo(map);
      const drop = () => { if (snowShown === g) for (const x of snowLayers.values()) if (x !== g && map.hasLayer(x)) map.removeLayer(x); };
      const imgs = g.getLayers().map(o => o.getElement()).filter(i => i && !i.complete);
      let left = imgs.length;
      if (!left) drop();
      else { imgs.forEach(i => ['load', 'error'].forEach(ev => i.addEventListener(ev, () => { if (--left <= 0) drop(); }, { once: true }))); setTimeout(drop, 2500); }
      fr[snowIdx + 1]?.layers.forEach(l => { new Image().src = snowImgUrl(l); });   // nächsten Zeitpunkt vorladen
    }
  }
  updateMapTime();
  if (list) snowListSoon();
}
function stopSnowPlay() { if (snowPlayT) { clearInterval(snowPlayT); snowPlayT = null; } $('#btnSnowPlay').innerHTML = I('play'); }
function toggleSnowPlay() {
  if (snowPlayT) { stopSnowPlay(); snowListSoon(); return; }
  if (snowIdx >= snowFrames().length - 1) showSnowFrame(0, false);
  $('#btnSnowPlay').innerHTML = I('pause');
  snowPlayT = setInterval(() => {
    if (snowIdx >= snowFrames().length - 1) { stopSnowPlay(); snowListSoon(); return; }
    showSnowFrame(snowIdx + 1, false);
  }, 1100);
}
function snowDay(t) {
  const d = new Date(t), today = dayStart(Date.now()), day = dayStart(t);
  return day === today ? 'heute' : day === addDays(today, 1) ? 'morgen' : day === addDays(today, -1) ? 'gestern' : `${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`;
}
function snowLabel(k, bar) {
  const t = snowT(k); if (!t) return '–';
  const h = new Date(t).getHours();
  return k === 0 ? (bar ? `jetzt · Stand ${h} Uhr` : 'jetzt') : `${snowDay(t)} ${h} Uhr`;
}
// Spaltenkopf kurz: „morgen / 7 Uhr“, „So / 7 Uhr“ (alle Zeitpunkte liegen innerhalb einer Woche)
function snowHead(k) {
  if (k === 0) return 'jetzt';
  const t = snowT(k), d = snowDay(t);
  return `${/^\D+ \d/.test(d) ? WD[new Date(t).getDay()] : d}<br>${new Date(t).getHours()} Uhr`;
}
// Spalten der Ortsliste: jetzt und die nächsten drei Morgen (6 UTC = 7 Uhr MEZ)
function snowCols() {
  const fr = snowFrames(), out = [0];
  for (let k = 1; k < fr.length && out.length < 4; k++) if (new Date(fr[k].t).getUTCHours() === 6) out.push(k);
  return out;
}
// Graustufenbild laden und in ein Byte je Gitterpunkt umwandeln
function snowGray(file) {
  if (!snowData.has(file)) {
    const p = new Promise((res, rej) => {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
          const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8Array(c.width * c.height);
          for (let i = 0; i < a.length; i++) a[i] = d[i * 4];
          res(a);
        } catch (e) { rej(new Error('Schneedaten nicht lesbar')); }
      };
      img.onerror = () => rej(new Error('Schneedaten nicht abrufbar'));
      img.src = `${snowBase}${file}?v=${encodeURIComponent(snowMeta.made)}`;
    });
    p.catch(() => snowData.delete(file));
    snowData.set(file, p);
  }
  return snowData.get(file);
}
// Kodierung siehe tools/schneekarte.py (enc_cm): 0 = kein Wert, bis 200 → Wert − 1 cm, darüber 20-cm-Stufen, 255 = Gletscher
const decCm = (c) => c === 0 ? null : c <= 200 ? c - 1 : c === 255 ? Infinity : 200 + (c - 201) * 20;
function gridIdx(g, lat, lon) {
  const j = Math.round((lat - g.lat0) / g.d), i = Math.round((lon - g.lon0) / g.d);
  return j < 0 || i < 0 || j >= g.nj || i >= g.ni ? -1 : (g.nj - 1 - j) * g.ni + i;
}
function placeIx(p) {
  const G = snowMeta?.grids || {};
  p.ix = { d2: G.d2 ? gridIdx(G.d2, p.lat, p.lon) : -1, eu: G.eu ? gridIdx(G.eu, p.lat, p.lon) : -1 };
  return p;
}
// Schneehöhe zum Zeitpunkt k für alle Orte: ICON-D2, wo es gilt, sonst ICON-EU
async function snowValues(k, places) {
  const ls = (snowFrames()[k]?.layers || []).filter(l => l.data && l.grid);
  if (!ls.length) return null;
  const arrs = await Promise.all(ls.map(l => snowGray(l.data)));
  return places.map(p => {
    for (let i = ls.length - 1; i >= 0; i--) {
      const ix = p.ix?.[ls[i].grid] ?? -1, c = ix >= 0 ? arrs[i][ix] : 0;
      if (c) return { cm: decCm(c), model: ls[i].model };
    }
    return null;
  });
}
async function snowHeights(places) {
  const G = snowMeta?.grids; if (!G) return;
  const keys = ['d2', 'eu'].filter(k => G[k]?.height), arrs = await Promise.all(keys.map(k => snowGray(G[k].height)));
  for (const p of places) {
    p.mh = null;
    for (let i = 0; i < keys.length; i++) { const ix = p.ix[keys[i]], c = ix >= 0 ? arrs[i][ix] : 0; if (c) { p.mh = (c - 1) * 20; break; } }
  }
}
const cmTxt = (v) => v == null ? '–' : v === Infinity ? 'Gletscher' : v < 1 ? 'kein Schnee' : `${fmt(v, 0)} cm`;
function snowColor(v) {
  const m = snowMeta; if (v == null || v < m.steps[0]) return null;
  let i = 0; while (i + 1 < m.steps.length && v >= m.steps[i + 1]) i++;
  return { bg: m.colors[i], fg: i >= 3 ? '#fff' : '#10324d' };
}
async function showSnowAt(ll) {
  const pop = L.popup({ maxWidth: 300 }).setLatLng(ll).setContent('Lade Schneehöhe …').openOn(map);
  if (snowMeta?.grids) {
    try {
      const p = placeIx({ lat: ll.lat, lon: ll.lng }), cols = snowCols();
      if (!cols.includes(snowIdx)) cols.push(snowIdx);
      const [vals] = await Promise.all([Promise.all(cols.map(k => snowValues(k, [p]))), snowHeights([p])]);
      const v = vals[cols.indexOf(snowIdx)]?.[0];
      if (!v) { pop.setContent('Für diesen Ort liefert das Modell keine Schneehöhe.'); return; }
      pop.setContent(`<b>${snowIdx ? snowLabel(snowIdx) : 'Jetzt'}: ${v.cm === Infinity ? 'Gletscher / Eisschild' : v.cm < 1 ? 'kein Schnee' : `${fmt(v.cm, 0)} cm Schneehöhe`}</b>`
        + `<div class="snowpop">${cols.slice().sort((a, b) => a - b).map(k => `<span${k === snowIdx ? ' class="sel"' : ''}><small>${snowHead(k).replace('<br>', ' ')}</small>${(w => w === Infinity ? 'Gl.' : fmt(w, 0))(vals[cols.indexOf(k)]?.[0]?.cm)}</span>`).join('')}</div>`
        + `<div class="small">DWD ${v.model}, Modellwert in cm${p.mh != null ? ` · Modellhöhe ${fmt(p.mh, 0)} m` : ''}</div>`);
      return;
    } catch { /* weiter mit Open-Meteo */ }
  }
  for (const [model, name] of [['dwd_icon_d2_native', 'ICON-D2'], ['dwd_icon_eu_native', 'ICON-EU']]) {
    try {
      const r = await omHourly(ll.lat, ll.lng, model, ['snow_depth'], 1), col = r.col('snow_depth'), now = Date.now() / 1000;
      let i = r.time.findIndex(t => t > now) - 1; if (i < 0) i = r.time.length - 1;
      const sd = col[i]; if (sd == null) continue;
      const cm = sd * 100, elev = r.elevation != null ? ` · Modellhöhe ${fmt(r.elevation, 0)} m` : '';
      pop.setContent(`<b>${cm < 0.5 ? 'Kein Schnee' : `Schneehöhe ${cm < 10 ? fmt(cm, 1) : fmt(cm, 0)} cm`}</b>`
        + `<div class="small">DWD ${name}, Modellwert${elev}</div>`);
      return;
    } catch (e) { pop.setContent(`Schneehöhe nicht abrufbar (${esc(e.message)}).`); return; }
  }
  pop.setContent('Für diesen Ort liefert das Modell keine Schneehöhe.');
}

// ---- Schnee-Suche: Orte einer Region oder Gegend mit Schneehöhe jetzt und in den nächsten Tagen ----
// Bekannte Mittelgebirge und Wintersportgegenden als grobe Umrisse [Breite, Länge]; alles andere (Bundesländer,
// Regierungsbezirke, Landkreise, Orte) sucht Nominatim. Die Orte selbst (Städte, Dörfer, Weiler) kommen aus OpenStreetMap.
const SNOW_REGIONS = [
  { name: 'Harz', alias: ['Oberharz', 'Unterharz', 'Brocken', 'Hochharz'], poly: [[51.90, 10.17], [51.93, 10.45], [51.87, 10.80], [51.80, 11.00], [51.73, 11.25], [51.66, 11.48], [51.57, 11.35], [51.57, 10.95], [51.59, 10.60], [51.65, 10.40], [51.73, 10.22]] },
  { name: 'Thüringer Wald', alias: ['Rennsteig', 'Thüringer Schiefergebirge', 'Schiefergebirge', 'Thüringer Wald und Schiefergebirge'], poly: [[50.98, 10.22], [50.90, 10.52], [50.83, 10.68], [50.72, 10.90], [50.66, 11.05], [50.67, 11.30], [50.56, 11.48], [50.46, 11.50], [50.38, 11.40], [50.35, 11.20], [50.41, 10.95], [50.49, 10.72], [50.59, 10.57], [50.71, 10.41], [50.84, 10.24], [50.94, 10.13]] },
  { name: 'Frankenwald', alias: [], poly: [[50.50, 11.35], [50.50, 11.62], [50.40, 11.78], [50.28, 11.80], [50.20, 11.55], [50.22, 11.32], [50.35, 11.28]] },
  { name: 'Rhön', alias: ['Wasserkuppe', 'Hohe Rhön'], poly: [[50.75, 9.95], [50.70, 10.25], [50.50, 10.30], [50.28, 10.10], [50.25, 9.85], [50.45, 9.75], [50.62, 9.80]] },
  { name: 'Erzgebirge', alias: ['Fichtelberg', 'Oberwiesenthal', 'Krušné hory', 'Krusne hory'], poly: [[50.40, 12.40], [50.62, 12.55], [50.75, 13.00], [50.90, 13.35], [50.90, 13.75], [50.80, 14.00], [50.72, 13.95], [50.62, 13.65], [50.52, 13.40], [50.42, 13.10], [50.33, 12.75], [50.30, 12.50]] },
  { name: 'Vogtland', alias: [], poly: [[50.62, 12.00], [50.62, 12.45], [50.45, 12.55], [50.30, 12.45], [50.25, 12.15], [50.40, 11.95]] },
  { name: 'Zittauer Gebirge', alias: ['Lausitzer Bergland', 'Oberlausitz'], poly: [[51.10, 14.10], [51.05, 14.80], [50.80, 14.85], [50.78, 14.50], [50.88, 14.20]] },
  { name: 'Riesengebirge', alias: ['Krkonoše', 'Krkonose', 'Karkonosze'], poly: [[50.88, 15.35], [50.85, 15.95], [50.62, 15.90], [50.62, 15.40]] },
  { name: 'Fichtelgebirge', alias: ['Ochsenkopf', 'Schneeberg'], poly: [[50.16, 11.75], [50.15, 12.05], [50.02, 12.15], [49.92, 12.00], [49.92, 11.72], [50.05, 11.65]] },
  { name: 'Fränkische Schweiz', alias: ['Frankenjura'], poly: [[49.95, 11.05], [49.90, 11.45], [49.60, 11.50], [49.60, 11.15], [49.75, 11.00]] },
  { name: 'Oberpfälzer Wald', alias: ['Steinwald'], poly: [[50.00, 12.20], [49.95, 12.50], [49.65, 12.55], [49.45, 12.70], [49.30, 12.90], [49.22, 12.70], [49.45, 12.35], [49.75, 12.15]] },
  { name: 'Bayerischer Wald', alias: ['Arber', 'Großer Arber', 'Nationalpark Bayerischer Wald'], poly: [[49.35, 12.65], [49.30, 12.95], [49.15, 13.25], [48.98, 13.55], [48.80, 13.85], [48.65, 13.80], [48.60, 13.45], [48.80, 13.00], [49.05, 12.75], [49.20, 12.55]] },
  { name: 'Böhmerwald', alias: ['Šumava', 'Sumava'], poly: [[49.30, 13.00], [49.15, 13.45], [48.95, 13.85], [48.75, 14.15], [48.60, 14.05], [48.75, 13.75], [48.95, 13.45], [49.12, 13.10]] },
  { name: 'Allgäu', alias: ['Allgäuer Alpen', 'Oberallgäu'], poly: [[48.05, 10.00], [48.00, 10.80], [47.55, 10.90], [47.40, 10.50], [47.27, 10.20], [47.50, 9.85], [47.70, 9.85]] },
  { name: 'Bayerische Alpen', alias: ['Oberbayern Alpen', 'Werdenfelser Land', 'Chiemgau', 'Berchtesgadener Land', 'Zugspitze'], poly: [[47.80, 10.85], [47.72, 11.50], [47.75, 12.20], [47.82, 12.80], [47.75, 13.10], [47.53, 13.05], [47.60, 12.70], [47.65, 12.20], [47.55, 11.70], [47.40, 11.25], [47.40, 10.95], [47.55, 10.75]] },
  { name: 'Schwarzwald', alias: ['Feldberg', 'Hochschwarzwald', 'Nordschwarzwald', 'Südschwarzwald'], poly: [[48.95, 8.35], [48.90, 8.75], [48.55, 8.75], [48.20, 8.55], [47.95, 8.55], [47.62, 8.25], [47.58, 7.75], [47.80, 7.65], [48.10, 7.90], [48.45, 8.00], [48.75, 8.20]] },
  { name: 'Schwäbische Alb', alias: ['Alb'], poly: [[48.05, 8.70], [48.30, 8.85], [48.50, 9.20], [48.65, 9.75], [48.88, 10.10], [48.85, 10.45], [48.62, 10.35], [48.42, 10.00], [48.25, 9.60], [48.08, 9.20], [47.95, 8.85]] },
  { name: 'Sauerland', alias: ['Rothaargebirge', 'Hochsauerland', 'Winterberg'], poly: [[51.45, 7.60], [51.45, 8.70], [51.30, 8.75], [51.05, 8.55], [50.90, 8.30], [50.95, 7.85], [51.15, 7.55]] },
  { name: 'Eifel', alias: ['Hohe Eifel', 'Vulkaneifel'], poly: [[50.70, 6.10], [50.60, 7.20], [50.30, 7.30], [50.00, 6.90], [50.05, 6.20], [50.35, 6.05]] },
  { name: 'Hunsrück', alias: [], poly: [[50.15, 6.95], [50.05, 7.65], [49.85, 7.70], [49.55, 6.95], [49.65, 6.75]] },
  { name: 'Westerwald', alias: [], poly: [[50.80, 7.60], [50.75, 8.20], [50.45, 8.15], [50.40, 7.70], [50.60, 7.50]] },
  { name: 'Taunus', alias: ['Feldberg im Taunus'], poly: [[50.40, 7.90], [50.35, 8.65], [50.15, 8.70], [50.10, 7.95]] },
  { name: 'Vogelsberg', alias: [], poly: [[50.72, 9.10], [50.65, 9.45], [50.40, 9.45], [50.33, 9.15], [50.45, 8.95]] },
  { name: 'Spessart', alias: [], poly: [[50.25, 9.20], [50.20, 9.70], [49.85, 9.65], [49.85, 9.20]] },
  { name: 'Odenwald', alias: [], poly: [[49.85, 8.65], [49.80, 9.20], [49.40, 9.30], [49.40, 8.70]] }
];
const normTxt = (s) => String(s || '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SNOW_DIRS = [['nord', 'Norden'], ['sud', 'Süden'], ['ost', 'Osten'], ['west', 'Westen']];
// „südlicher Thüringer Wald“, „Osterzgebirge“, „Süd-Harz“ → Richtung + Rest
function parseSnowDir(n) {
  for (const [d, name] of SNOW_DIRS) {
    if (!n.startsWith(d)) continue;
    const rest = n.slice(d.length).replace(/^(lich(e[rsnm]?)?)?\s*/, '');
    if (rest) return { dir: d, name, rest };
  }
  return null;
}
function curatedRegion(n, loose) {
  let best = null, len = 0;
  for (const r of SNOW_REGIONS) for (const a of [r.name, ...r.alias]) {
    const k = normTxt(a);
    if (k === n) return r;
    if (loose && k.length >= 4 && n.includes(k) && k.length > len) { best = r; len = k.length; }
  }
  return best;
}
const polyBbox = (pts) => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
const bboxKm2 = (b) => (b[2] - b[0]) * 111 * (b[3] - b[1]) * 111 * Math.cos(rad((b[0] + b[2]) / 2));
function withDir(reg, d) {
  if (!d) return reg;
  const [s, w, n, e] = reg.bbox, mlat = (s + n) / 2, mlon = (w + e) / 2;
  return { ...reg, name: `${reg.name} (${d.name})`, half: { dir: d.dir, mlat, mlon } };
}
async function nominatimRegion(q) {
  const d = await getJSON(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=5&accept-language=de&polygon_geojson=1&polygon_threshold=0.003`);
  const r = d?.[0]; if (!r) return null;
  const [s, n, w, e] = r.boundingbox.map(Number), bbox = [s, w, n, e], name = r.name || r.display_name.split(',')[0];
  const key = `n:${r.osm_type}${r.osm_id}`, area = /Polygon/.test(r.geojson?.type);
  if (area && bboxKm2(bbox) >= 100) return { name, key, geo: r.geojson, bbox };
  if (!area && bboxKm2(bbox) >= 300) return { name, key, bbox };   // z. B. Gebirgszug als Linie
  // Ort oder kleines Gebiet: Umkreis von 15 km
  const lat = Number(r.lat), lon = Number(r.lon), dl = 15 / 111, dn = 15 / (111 * Math.cos(rad(lat)));
  return { name: `${name} und Umgebung`, key, center: [lat, lon], radius: 15000, bbox: [lat - dl, lon - dn, lat + dl, lon + dn] };
}
async function findSnowRegion(text) {
  const n = normTxt(text); if (!n) return null;
  let r = curatedRegion(n, false), d = null;
  if (!r) { d = parseSnowDir(n); r = d && curatedRegion(d.rest, true); if (!r) d = null; }
  if (!r) r = curatedRegion(n, true);
  if (r) return withDir({ name: r.name, key: `c:${r.name}`, poly: r.poly, bbox: polyBbox(r.poly) }, d);
  let reg = await nominatimRegion(text);
  if (!reg && (d = parseSnowDir(n))) {
    const rest = text.trim().replace(/^(nord|süd|sued|ost|west)(lich(e[rsnm]?)?)?[\s-]*/i, '');
    reg = rest && await nominatimRegion(rest); if (reg) return withDir(reg, d);
  }
  return reg;
}
function inPoly(pts, lat, lon) {   // pts: [[Breite, Länge], …], gerade-ungerade-Regel
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ai, oi] = pts[i], [aj, oj] = pts[j];
    if ((ai > lat) !== (aj > lat) && lon < (oj - oi) * (lat - ai) / (aj - ai) + oi) c = !c;
  }
  return c;
}
function inGeo(g, lat, lon) {   // GeoJSON [Länge, Breite]; Löcher über die gerade-ungerade-Regel aller Ringe
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  return polys.some(rings => rings.reduce((c, ring) => inPoly(ring.map(([x, y]) => [y, x]), lat, lon) ? !c : c, false));
}
function inSnowRegion(reg, p) {
  if (reg.half) {
    const { dir, mlat, mlon } = reg.half;
    if ((dir === 'nord' && p.lat < mlat) || (dir === 'sud' && p.lat >= mlat) || (dir === 'ost' && p.lon < mlon) || (dir === 'west' && p.lon >= mlon)) return false;
  }
  if (reg.poly) return inPoly(reg.poly, p.lat, p.lon);
  if (reg.geo) return inGeo(reg.geo, p.lat, p.lon);
  if (reg.center) return distKm(reg.center[0], reg.center[1], p.lat, p.lon) <= reg.radius / 1000;
  const [s, w, n, e] = reg.bbox; return p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e;
}
// Orte aus OpenStreetMap (Overpass); in großen Gebieten ohne Weiler bzw. nur Städte
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const LS_SNOWPL = 'wetterapp.snowPlaces';
async function overpassPlaces(filter, kinds) {
  const q = `[out:csv(::lat,::lon,name,ele;false)][timeout:60];node[place~"^(${kinds.join('|')})$"][name]${filter};out;`;
  let err = null;
  for (const u of OVERPASS) {
    try {
      const r = await fetch(u, { method: 'POST', body: new URLSearchParams({ data: q }) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.text()).split('\n').map(l => l.split('\t')).filter(a => a.length >= 3 && a[2] && isFinite(parseFloat(a[0])))
        .map(([lat, lon, name, ele]) => ({ lat: Number(lat), lon: Number(lon), name, ele: isFinite(parseFloat(ele)) ? Math.round(parseFloat(ele)) : null }));
    } catch (e) { err = e; }
  }
  throw new Error(`Ortsliste nicht abrufbar (${err?.message || 'keine Verbindung'})`);
}
async function snowRegionPlaces(reg) {
  let store = {}; try { store = JSON.parse(localStorage.getItem(LS_SNOWPL) || '{}'); } catch { }
  const c = store[reg.key];
  if (c && Date.now() - c.ts < 30 * 86400000) return c.l.map(([lat, lon, name, ele]) => ({ lat, lon, name, ele }));
  const km2 = bboxKm2(reg.bbox), kinds = km2 < 12000 ? ['city', 'town', 'village', 'hamlet'] : km2 < 40000 ? ['city', 'town', 'village'] : ['city', 'town'];
  const filter = reg.center ? `(around:${reg.radius},${reg.center[0]},${reg.center[1]})`
    : reg.poly ? `(poly:"${reg.poly.map(([a, b]) => `${a} ${b}`).join(' ')}")` : `(${reg.bbox.map(v => v.toFixed(4)).join(',')})`;
  const list = await overpassPlaces(filter, kinds);
  if (list.length && list.length <= 6000) {
    store[reg.key] = { ts: Date.now(), l: list.map(p => [+p.lat.toFixed(4), +p.lon.toFixed(4), p.name, p.ele]) };
    for (const k of Object.keys(store).sort((a, b) => store[b].ts - store[a].ts).slice(6)) delete store[k];   // nur die letzten 6 Gebiete
    try { localStorage.setItem(LS_SNOWPL, JSON.stringify(store)); } catch { }
  }
  return list;
}
let snowCur = null, snowSeq = 0, snowListT = null, snowAll = false, snowGroupReg = null;
const snowListSoon = () => { clearTimeout(snowListT); snowListT = setTimeout(renderSnowList, 150); };
async function snowSearch(text, quiet = false) {
  text = String(text || '').trim(); if (!text) return;
  const box = $('#snowList'), seq = ++snowSeq;
  box.innerHTML = '<div class="muted">Suche Gebiet …</div>';
  try {
    await loadSnowLayers();
    if (!snowMeta.grids) throw new Error('Die Vorhersagedaten zur Schneehöhe sind noch nicht bereit – bitte später erneut versuchen.');
    const reg = await findSnowRegion(text);
    if (seq !== snowSeq) return;
    if (!reg) { box.innerHTML = `<div class="muted">„${esc(text)}“ nicht gefunden. Beispiele: ${SNOW_REGIONS.slice(0, 4).map(r => r.name).join(', ')}, Oberpfalz, Sachsen.</div>`; return; }
    box.innerHTML = `<div class="muted">Lade Orte in ${esc(reg.name)} …</div>`;
    const places = (await snowRegionPlaces(reg)).filter(p => inSnowRegion(reg, p)).map(placeIx).filter(p => p.ix.d2 >= 0 || p.ix.eu >= 0);
    await snowHeights(places);
    if (seq !== snowSeq) return;
    if (!places.length) { box.innerHTML = `<div class="muted">In ${esc(reg.name)} keine Orte gefunden.</div>`; return; }
    S.snowRegion = text; save();
    snowCur = { reg, places }; snowAll = false;
    if (snowIdx === 0 && !quiet) { const c = snowCols(); if (c[1] != null) showSnowFrame(c[1], false); }   // gleich „morgen früh“
    drawSnowRegion(true);
    await renderSnowList();
  } catch (e) { if (seq === snowSeq) box.innerHTML = `<div class="muted">${esc(e.message)}</div>`; }
}
function drawSnowRegion(fit) {
  if (!map) return;
  if (snowGroupReg) map.removeLayer(snowGroupReg);
  snowGroupReg = null;
  if (!snowCur || S.mapMode !== 'snow') return;
  const reg = snowCur.reg, st = { color: '#0b5cab', weight: 2, dashArray: '6 5', fill: false, interactive: false };
  const outline = reg.poly ? L.polygon(reg.poly, st) : reg.geo ? L.geoJSON(reg.geo, { style: () => st, interactive: false })
    : reg.center ? L.circle(reg.center, { ...st, radius: reg.radius }) : L.rectangle([[reg.bbox[0], reg.bbox[1]], [reg.bbox[2], reg.bbox[3]]], st);
  snowGroupReg = L.layerGroup([outline, L.layerGroup()]).addTo(map);
  if (fit) {
    const ps = snowCur.places;
    const b = L.latLngBounds(ps.map(p => [p.lat, p.lon]));
    if (b.isValid()) map.fitBounds(b, { padding: [20, 20], maxZoom: 11 });
  }
}
function drawSnowMarkers(rows) {
  if (!snowGroupReg) return;
  const g = snowGroupReg.getLayers()[1]; g.clearLayers();
  for (const r of rows) {
    const v = r.v[r.sel], c = snowColor(v);
    L.circleMarker([r.p.lat, r.p.lon], { radius: 5, weight: 1.5, color: '#0b3d6e', fillColor: c ? c.bg : '#fff', fillOpacity: 1 })
      .bindTooltip(`${esc(r.p.name)}: ${cmTxt(v)}`).on('click', (e) => { L.DomEvent.stop(e); showSnowAt(L.latLng(r.p.lat, r.p.lon)); }).addTo(g);
  }
}
async function renderSnowList() {
  const cur = snowCur, box = $('#snowList'); if (!cur || !snowMeta?.grids) return;
  const cols = snowCols(); if (!cols.includes(snowIdx)) cols.push(snowIdx);
  let vals;
  try { vals = await Promise.all(cols.map(k => snowValues(k, cur.places))); }
  catch (e) { box.innerHTML = `<div class="muted">${esc(e.message)}</div>`; return; }
  if (cur !== snowCur) return;
  const sel = cols.indexOf(snowIdx), min = S.snowMin || 0, minH = S.snowMinH ?? 600, hgt = (p) => p.ele ?? p.mh ?? 0;
  const all = cur.places.map((p, i) => ({ p, sel, v: vals.map(a => a?.[i]?.cm ?? null) }));
  const high = all.filter(r => hgt(r.p) >= minH);   // Höhe aus OSM, sonst Modellhöhe
  const shown = high.filter(r => (r.v[sel] ?? -1) >= min).sort((a, b) => (b.v[sel] ?? -1) - (a.v[sel] ?? -1) || hgt(b.p) - hgt(a.p));
  const list = snowAll ? shown : shown.slice(0, 30);
  const cell = (v, j) => {
    const c = snowColor(v), txt = v == null ? '–' : v === Infinity ? 'Gl.' : fmt(v, 0);
    return `<td class="${j === sel ? 'sel' : ''}"><span class="sv${c ? '' : ' none'}"${c ? ` style="background:${c.bg};color:${c.fg}"` : ''}>${txt}</span></td>`;
  };
  const fr = snowFrames(); let lastD2 = -1; fr.forEach((f, k) => { if (f.layers.some(l => l.grid === 'd2')) lastD2 = k; });
  const usesEu = cols.some(k => k > lastD2) && lastD2 < fr.length - 1;
  box.innerHTML = `<div class="snowhead"><b>${esc(cur.reg.name)}</b><span class="muted">${shown.length} von ${cur.places.length} Orten</span>`
    + `</div><div class="snowfilt"><span>Höhe ab</span><span class="seg" id="snowHSeg">${[0, 400, 600, 800, 1000].map(v => `<button type="button" data-h="${v}" class="${v === minH ? 'active' : ''}">${v || 'alle'}</button>`).join('')}</span><span>m</span></div>`
    + `<div class="snowfilt"><span>Schnee ab</span><span class="seg" id="snowMinSeg">${[0, 1, 5, 10, 20].map(v => `<button type="button" data-min="${v}" class="${v === min ? 'active' : ''}">${v || 'alle'}</button>`).join('')}</span><span>cm</span></div>`
    + (list.length ? `<div class="snowscroll"><table class="snowtbl"><thead><tr><th>Ort</th><th>Höhe<br>m</th>${cols.map((k, j) => `<th data-k="${k}" class="${j === sel ? 'sel' : ''}" title="Zeitpunkt auf der Karte zeigen">${snowHead(k)}</th>`).join('')}</tr></thead><tbody>`
      + list.map((r, i) => `<tr data-i="${i}"><td class="ort">${esc(r.p.name)}</td><td class="hm">${r.p.ele != null ? fmt(r.p.ele, 0) : r.p.mh != null ? `≈${fmt(r.p.mh, 0)}` : '–'}</td>${r.v.map(cell).join('')}</tr>`).join('')
      + `</tbody></table></div>` : `<div class="muted">Keine Orte${minH ? ` ab ${minH} m` : ''} mit ${min ? `mindestens ${min} cm` : 'Schnee'} ${snowIdx ? snowLabel(snowIdx) : 'jetzt'}${!high.length && minH ? ' – in diesem Gebiet liegt kein Ort so hoch, Höhengrenze senken' : ''}.</div>`)
    + (shown.length > list.length ? `<button type="button" class="linkbtn" id="snowMore">alle ${shown.length} Orte zeigen</button>` : '')
    + `<div class="muted snownote">Schneehöhe in cm, Modellwert des DWD für den Ort (keine Messung). Sortiert nach dem gewählten Zeitpunkt –`
    + ` Spalte antippen, um ihn auf der Karte zu zeigen. Höhe aus OpenStreetMap, ≈ = Höhe im Modell.`
    + (usesEu ? ` ICON-D2 (2,2 km) bis ${snowLabel(lastD2)}, danach ICON-EU (6,5 km): gröber, die Werte können am Übergang springen.` : '') + `</div>`;
  box.querySelectorAll('#snowMinSeg button').forEach(b => b.onclick = () => { S.snowMin = Number(b.dataset.min); save(); renderSnowList(); });
  box.querySelectorAll('#snowHSeg button').forEach(b => b.onclick = () => { S.snowMinH = Number(b.dataset.h); snowAll = false; save(); renderSnowList(); });
  box.querySelectorAll('th[data-k]').forEach(th => th.onclick = () => { stopSnowPlay(); showSnowFrame(Number(th.dataset.k)); });
  box.querySelectorAll('tbody tr').forEach(tr => tr.onclick = () => {
    const p = list[Number(tr.dataset.i)].p; if (!map) return;
    mapCard().scrollIntoView({ behavior: 'smooth', block: 'start' });
    map.setView([p.lat, p.lon], Math.max(map.getZoom(), 11)); showSnowAt(L.latLng(p.lat, p.lon));
  });
  const more = $('#snowMore'); if (more) more.onclick = () => { snowAll = true; renderSnowList(); };
  drawSnowMarkers(list.slice(0, 60));
}
function initSnowSearch() {
  $('#snowRegions').innerHTML = SNOW_REGIONS.map(r => `<option value="${esc(r.name)}">`).join('');
  $('#snowQuery').value = S.snowRegion || '';
  $('#snowForm').onsubmit = (e) => { e.preventDefault(); $('#snowQuery').blur(); snowSearch($('#snowQuery').value); };
  $('#btnSnowPlay').innerHTML = I('play'); $('#btnSnowPlay').onclick = toggleSnowPlay;
  $('#btnSnowNow').onclick = () => { stopSnowPlay(); showSnowFrame(0); };
  $('#snowSlider').oninput = (e) => { stopSnowPlay(); showSnowFrame(Number(e.target.value)); };
}
function setMapMode(mode, persist = true) {
  S.mapMode = mode; if (persist) save();
  const tabs = { radar: '#tabRadar', sat: '#tabSat', both: '#tabBoth', wind: '#tabWind', warn: '#tabWarn', snow: '#tabSnow' };
  Object.entries(tabs).forEach(([k, sel]) => $(sel).classList.toggle('active', k === mode));
  const wind = mode === 'wind', radar = mode === 'radar' || mode === 'both';
  $('#map').hidden = wind; $('#windy').hidden = !wind; $('#animBar').hidden = !radar;
  $('#radarLegend').style.display = radar ? '' : 'none';
  $('#warnLegend').style.display = mode === 'warn' ? '' : 'none';
  $('#snowLegend').style.display = mode === 'snow' ? '' : 'none';
  $('#snowBar').hidden = mode !== 'snow' || snowFrames().length < 2; $('#snowRegion').hidden = mode !== 'snow';
  $('#mapTitle').textContent = { radar: 'Regenradar', sat: 'Satellitenbild', both: 'Radar & Satellit', wind: 'Windströmung', warn: 'Wetterwarnungen', snow: 'Schneehöhe' }[mode];
  if (!radar) stopAnim();
  if (wind) {
    const box = $('#windy'), url = windyUrl();
    if (!box.firstChild || box.dataset.src !== url) { box.innerHTML = `<iframe src="${url}" title="Windkarte von Windy.com" loading="lazy" allowfullscreen></iframe>`; box.dataset.src = url; }
  } else if (map) {
    for (const l of anim.layers.values()) { if (radar) l.addTo(map); else map.removeLayer(l); }
    if (radar) showFrame(anim.idx);
    if (mode === 'sat' || mode === 'both') { satLayer.setParams({ layers: satLayerName() }, true); satLayer.addTo(map); } else map.removeLayer(satLayer);
    if (mode === 'warn') { warnLayer.setParams({ _t: Math.floor(Date.now() / (10 * MIN)) }, true); warnLayer.addTo(map); } else map.removeLayer(warnLayer);
    if (mode === 'snow') loadSnowLayers().then(() => {
      if (S.mapMode !== 'snow') return;
      snowShown = null; showSnowFrame(snowIdx, false); drawSnowRegion(false);
      if (snowCur) snowListSoon(); else if (S.snowRegion) snowSearch(S.snowRegion, true);
    }).catch(e => { toast(`Schneekarte nicht abrufbar (${e.message}).`, 5000); });
    else { clearSnowLayers(); stopSnowPlay(); drawSnowRegion(false); }
    setTimeout(() => map.invalidateSize(), 50);
  }
  updateMapTime();
}
// Karten als Bild teilen (nur Android-App): Teilen-Knopf je Karte; die App zeichnet den sichtbaren Kartenbereich,
// darunter Ort und Uhrzeit, und öffnet das Teilen-Menü
const SHARE_SECS = ['now', 'nowcast', 'daytext', 'chart', 'days', 'map', 'pollen'];
function initShare() {
  if (!NATIVE) return;
  for (const id of SHARE_SECS) {
    const sec = document.querySelector(`section[data-sec="${id}"]`); if (!sec) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sharebtn'; b.title = b.ariaLabel = 'Als Bild teilen'; b.innerHTML = I('share');
    b.onclick = (e) => { e.stopPropagation(); shareCard(sec, id); };
    const h3 = sec.querySelector('h3');
    if (!h3) { b.classList.add('corner'); sec.append(b); }
    else if (h3.parentElement !== sec) { b.classList.add('inhead'); h3.after(b); }   // Kopfzeile mit Auswahl/Reitern; Titel wird neu gesetzt
    else h3.append(b);
  }
  window.__shareFailed = (m) => toast(`Teilen nicht möglich (${m})`);
}
async function shareCard(sec, id) {
  const now = new Date(), cap = document.createElement('div'), wait = (ms) => new Promise(r => setTimeout(r, ms));
  cap.className = 'sharecap small';
  cap.textContent = `${S.loc ? S.loc.name + ' · ' : ''}${WD[now.getDay()]} ${now.getDate()}.${now.getMonth() + 1}., ${hhmm(now)} Uhr · Wetter-App`;
  sec.append(cap); document.body.classList.add('sharing');
  const scrollBack = scrollY, title = (sec.querySelector('h3')?.textContent || '').trim();
  try {
    const r0 = sec.getBoundingClientRect(), total = Math.ceil(r0.height), top0 = r0.top + scrollY;
    if (!native('shareBegin', { w: r0.width, h: total, file: `wetter-${id}`, text: [title, S.loc?.name].filter(Boolean).join(' – ') })) throw new Error('Bild nicht anlegbar');
    // Abschnittsweise: Karte so scrollen, dass der nächste Teil oben im Bild steht, sichtbaren Teil kopieren lassen
    for (let off = 0, n = 0; off < total - 1 && n < 12; n++) {
      window.scrollTo({ top: top0 + off, behavior: 'instant' });
      await wait(n ? 250 : 400);   // Scrollen und Neuzeichnen abwarten
      const r = sec.getBoundingClientRect(), top = Math.max(0, r.top), h = Math.min(r.bottom, innerHeight) - top, dy = top - r.top;
      if (h < 1) break;
      const err = await new Promise(res => { window.__sharePart = res; native('sharePart', { x: r.left, y: top, w: r.width, h, dy }); });
      if (err) throw new Error(err);
      off = dy + h;
    }
    native('shareEnd');
  } catch (e) { toast(`Teilen nicht möglich (${e.message})`); }
  finally {
    window.__sharePart = null;
    setTimeout(() => { cap.remove(); document.body.classList.remove('sharing'); window.scrollTo({ top: scrollBack, behavior: 'instant' }); }, 300);
  }
}
// Karte im Vollbild: Karte füllt den Bildschirm, Knopf oben rechts, Zurück-Taste oder Esc kehren zurück
const mapCard = () => document.querySelector('section[data-sec="map"]');
function setMapFull(on) {
  const card = mapCard();
  if (card.classList.contains('full') === on) return;
  card.classList.toggle('full', on); document.body.classList.toggle('map-open', on);
  document.querySelectorAll('.mapfull').forEach(b => { b.innerHTML = I(on ? 'collapse' : 'expand'); b.title = b.ariaLabel = on ? 'Vollbild beenden' : 'Karte im Vollbild'; });
  if (on) history.pushState({ mapFull: 1 }, '');
  else if (history.state && history.state.mapFull) history.back();
  setTimeout(() => map && map.invalidateSize(), 60);
}
window.appBack = () => { if (!mapCard().classList.contains('full')) return false; setMapFull(false); return true; };   // Android-Zurück-Taste
function initMapFull() {
  // Der Knopf ist ein Bedienelement der Karte wie + und −: Als eigene Ebene über der Karte zeichnete ihn eine Android-WebView
  // nicht. #btnMapFull gibt es nur noch für Windy (eingebettete Seite ohne Leaflet).
  const wire = (b) => { b.innerHTML = I('expand'); b.onclick = (e) => { e.stopPropagation(); setMapFull(!mapCard().classList.contains('full')); }; };   // sonst gilt der Klick auch der Karte
  wire($('#btnMapFull'));
  if (map) {
    const ctl = L.control({ position: 'topright' });
    ctl.onAdd = () => {
      const b = L.DomUtil.create('button', 'leaflet-control mapfull');
      b.type = 'button'; b.title = b.ariaLabel = 'Karte im Vollbild'; L.DomEvent.disableClickPropagation(b); wire(b);
      return b;
    };
    ctl.addTo(map);
  }
  window.addEventListener('popstate', () => { if (!(history.state && history.state.mapFull)) setMapFull(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && window.appBack()) e.preventDefault(); });
}
function updateMapTime() {
  const m = S.mapMode, parts = [];
  if (m === 'wind') parts.push('Windy.com · ECMWF-Modell');
  if (m === 'warn') parts.push('DWD-Warnungen nach Gemeinden · Gebiet antippen für Details');
  if (m === 'snow') {
    const ls = snowFrames()[snowIdx]?.layers || [], d2 = ls.some(l => l.grid === 'd2' || l.model === 'ICON-D2');
    const r = snowMeta?.runs?.['ICON-D2'] || snowMeta?.layers?.[snowMeta.layers.length - 1]?.run;
    parts.push(`DWD ${!ls.length || d2 ? 'ICON-D2/ICON-EU' : 'ICON-EU (gröber)'}${r ? `, Lauf ${new Date(r).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} Uhr` : ''} · Ort antippen für Werte`);
  }
  if (m === 'radar' || m === 'both') parts.push('DWD-Radar, 10-Minuten-Schritte');
  if (m === 'sat' || m === 'both') parts.push(`Satellit ${isDayLayer() ? 'Echtfarben' : 'Infrarot'} (ca. 10–20 min Verzug)`);
  $('#mapTime').textContent = parts.join(' · ');
}
function refreshSat() {
  if (map && satLayer) satLayer.setParams({ _t: Math.floor(Date.now() / (5 * MIN)), layers: satLayerName() });
  if (map && warnLayer && S.mapMode === 'warn') warnLayer.setParams({ _t: Math.floor(Date.now() / (10 * MIN)) });
  if (map && S.mapMode === 'snow') loadSnowLayers().catch(() => { });
}
function drawMarker() {
  if (!S.loc || !map) return;
  const ll = [S.loc.lat, S.loc.lon];
  if (!marker) marker = L.marker(ll, { title: 'Standort' }).addTo(map); else marker.setLatLng(ll);
  drawStationMarker();
}
function drawStationMarker() {
  if (!map) return;
  if (stMarker) { map.removeLayer(stMarker); stMarker = null; }
  if (S.station?.lat != null) stMarker = L.circleMarker([S.station.lat, S.station.lon], { radius: 6, color: '#0b5cab', weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(`Station ${S.station.name}`).addTo(map);
}

// ---------- Regen in 2 Stunden (Bright Sky /radar) ----------
const RAIN_RAW = 5, NEAR_KM = 25, LOC_KM = 1.5;
async function inflate(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function u16(bytes, le) { const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); const o = new Uint16Array(bytes.byteLength / 2); for (let i = 0; i < o.length; i++) o[i] = dv.getUint16(i * 2, le); return o; }
const bad = (a) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] > 2500 && a[i] < 65000) n++; return n; };
async function loadRadar(lat, lon) {
  const now = Date.now();
  const q = new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4), distance: String((NEAR_KM + 2) * 1000), date: new Date(now - 65 * MIN).toISOString(), last_date: new Date(now + 125 * MIN).toISOString(), format: 'DecompressionStream' in window ? 'compressed' : 'plain' });
  const d = await getJSON(`${BS}/radar?${q}`);
  const recs = (d.radar || []).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  if (!recs.length) throw new Error('keine Radardaten');
  let w, h, le = null; const frames = [];
  for (const r of recs) {
    let data; const p = r.precipitation_5;
    if (Array.isArray(p)) { h = p.length; w = p[0].length; data = new Uint16Array(w * h); for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) data[yy * w + xx] = p[yy][xx] ?? 0; }
    else { const b = await inflate(p); if (le === null) le = bad(u16(b, true)) <= bad(u16(b, false)); data = u16(b, le); if (d.bbox) { h = d.bbox[2] - d.bbox[0] + 1; w = d.bbox[3] - d.bbox[1] + 1; } else w = h = Math.round(Math.sqrt(data.length)); }
    if (data.length !== w * h) throw new Error('unerwartetes Radar-Gitter');
    frames.push({ t: new Date(r.timestamp).getTime(), data });
  }
  let px = (w - 1) / 2, py = (h - 1) / 2;
  if (d.latlon_position && typeof d.latlon_position.x === 'number') { px = d.latlon_position.x; py = d.latlon_position.y; if (d.bbox && (px >= w || py >= h)) { px -= d.bbox[1]; py -= d.bbox[0]; } }
  const rot = lon - 10;
  const st = frames.map(f => {
    let loc = 0, locSum = 0, locN = 0, minD = Infinity, minB = null;
    for (let yy = Math.max(0, Math.floor(py - NEAR_KM)); yy <= Math.min(h - 1, Math.ceil(py + NEAR_KM)); yy++)
      for (let xx = Math.max(0, Math.floor(px - NEAR_KM)); xx <= Math.min(w - 1, Math.ceil(px + NEAR_KM)); xx++) {
        const dx = xx - px, dy = py - yy, dist = Math.hypot(dx, dy); if (dist > NEAR_KM) continue;
        const v = f.data[yy * w + xx]; if (v >= 2500) continue;
        if (dist <= LOC_KM) { if (v > loc) loc = v; locSum += v; locN++; }
        if (v >= RAIN_RAW && dist < minD) { minD = dist; minB = (deg(Math.atan2(dx, dy)) + rot + 360) % 360; }
      }
    return { t: f.t, loc, mean: locN ? locSum / locN : 0, minD: isFinite(minD) ? minD : null, minB };
  });
  radarTimes = st.map(s => s.t);
  let ni = 0; st.forEach((s, i) => { if (s.t <= now + MIN) ni = i; });
  const cur = st[ni]; let eta = null, until = null;
  if (cur.loc < RAIN_RAW) { for (let i = ni + 1; i < st.length; i++) if (st[i].loc >= RAIN_RAW) { eta = Math.max(0, Math.round((st[i].t - now) / MIN)); break; } }
  else { for (let i = ni + 1; i < st.length; i++) if (st[i].loc < RAIN_RAW) { until = Math.round((st[i].t - now) / MIN); break; } }
  return { st, ni, t: cur.t, atLoc: cur.loc >= RAIN_RAW, mmh: cur.loc * 0.12, eta, until, minD: cur.minD, minB: cur.minB };
}
const rainCol = (mmh) => mmh < 0.5 ? '#9fd3ff' : mmh < 2 ? '#2f7fff' : mmh < 10 ? '#f5c400' : '#e0282e';
let lastNowcast, lastNowcastAt = 0;
function renderNowcast(r) {
  lastNowcast = r; lastNowcastAt = Date.now();
  if (isOn('now')) renderInsight();
  if (sceneRainNow !== !!r?.atLoc) { sceneRainNow = !!r?.atLoc; renderScene(); }
  const el = $('#rainHint');
  if (!r) { el.className = 'rainhint small'; el.innerHTML = ''; $('#ncChart').innerHTML = ''; $('#ncInfo').textContent = 'Radardaten derzeit nicht abrufbar.'; return; }
  let cls, txt;
  if (r.atLoc) { cls = 'danger'; txt = `Es regnet am Standort (ca. ${fmt(r.mmh)} mm/h)` + (r.until != null ? ` – laut Radarvorhersage vorbei in ~${r.until} min` : ' – hält laut Radarvorhersage über 2 h an'); }
  else if (r.eta != null) {
    cls = 'danger'; txt = `Regen erreicht den Standort in ca. ${r.eta} min (gegen ${hhmm(Date.now() + r.eta * MIN)})`;
    rainNotify(`Regen in ca. ${r.eta} min`, `Laut DWD-Radarvorhersage gegen ${hhmm(Date.now() + r.eta * MIN)}.`);
  } else if (r.minD != null) { cls = 'warn'; txt = `Regen ${fmt(r.minD, 0)} km ${dirName(r.minB)} – laut Radarvorhersage nicht am Standort in den nächsten 2 h`; }
  else { cls = 'ok'; txt = `Kein Regen im Umkreis von ${NEAR_KM} km – auch in den nächsten 2 h nicht erwartet`; }
  el.className = `rainhint small ${cls}`;
  el.innerHTML = `${I(cls === 'ok' ? 'check' : 'rainIco')}<span>${esc(txt)}</span>`;

  // 5-Minuten-Diagramm
  const t0 = r.st[r.ni].t, fr = r.st.slice(r.ni).filter(s => s.t <= t0 + 120 * MIN);
  const W = Math.max(300, Math.round($('#ncChart').clientWidth || 600)), PADL = 30, PADR = 6, TOP = 10, BH = 64, HGT = TOP + BH + 18;
  const bw = (W - PADL - PADR) / Math.max(fr.length, 1);
  const yv = (v) => Math.sqrt(Math.min(v, 10) / 10) * BH;
  let svg = '';
  for (const [v, l] of [[0.5, '0,5'], [2, '2'], [10, '10']]) svg += `<line class="grid" x1="${PADL}" x2="${W - PADR}" y1="${TOP + BH - yv(v)}" y2="${TOP + BH - yv(v)}"/><text class="lbl" x="${PADL - 4}" y="${TOP + BH - yv(v) + 3}" style="text-anchor:end">${l}</text>`;
  svg += `<text class="lbl" x="${PADL + 3}" y="${TOP + 9}" style="text-anchor:start">mm/h</text>`;
  svg += `<line class="grid" x1="${PADL}" x2="${W - PADR}" y1="${TOP + BH}" y2="${TOP + BH}" style="stroke:var(--line2)"/>`;
  let total = 0;
  fr.forEach((s, i) => {
    const v = s.mean * 0.12; total += v * 5 / 60;
    const x = PADL + i * bw;
    if (v >= 0.1) { const hh = Math.max(2, yv(v)); svg += `<rect x="${(x + 0.6).toFixed(1)}" y="${(TOP + BH - hh).toFixed(1)}" width="${Math.max(1, bw - 1.2).toFixed(1)}" height="${hh.toFixed(1)}" rx="1.5" fill="${rainCol(v)}"><title>${hhmm(s.t)} Uhr: ${fmt(v)} mm/h</title></rect>`; }
    const mins = Math.round((s.t - t0) / MIN);
    if (mins % 30 === 0 && (i === 0 || x + bw / 2 < W - PADR - 16)) svg += `<text class="lbl" x="${x + (i === 0 ? 0 : bw / 2)}" y="${TOP + BH + 13}" style="text-anchor:${i === 0 ? 'start' : 'middle'}">${i === 0 ? 'jetzt' : hhmm(s.t)}</text>`;
  });
  $('#ncChart').innerHTML = `<svg viewBox="0 0 ${W} ${HGT}" width="${W}" height="${HGT}" role="img" aria-label="Niederschlag in 5-Minuten-Schritten">${svg}</svg>`;
  $('#ncInfo').textContent = (total >= 0.05 ? `Summe in 2 h ca. ${fmt(total)} mm` : 'Kein nennenswerter Niederschlag am Standort erwartet') + ` · DWD-Radar mit Vorhersage, Bild ${hhmm(r.t)} Uhr`;
}
async function rainNotify(title, body) {
  if (NATIVE) return;   // die Android-App meldet Regen selbst (Umkreis, Stärke, Richtung) – auch im Hintergrund
  const last = Number(localStorage.getItem(LS_RAIN) || 0);
  if (Date.now() - last < 60 * MIN) return;
  if (await notify(title, body, 'rain', 'rain')) localStorage.setItem(LS_RAIN, String(Date.now()));
}
async function notify(title, body, tag, kind) {
  const allowed = kind === 'rain' ? S.notify : kind === 'warn' ? S.warnNotify : true;
  if (!allowed || notifyPermission() !== 'granted') return false;
  if (NATIVE) return !!native('notify', tag, title, body);
  const o = { body, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag, renotify: true };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) { await reg.showNotification(title, o); return true; } } catch { }
  try { new Notification(title, o); return true; } catch { return false; }
}

// ---------- Standort ----------
async function reverseGeocode(lat, lon) {
  try {
    const d = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=12&accept-language=de`);
    const a = d.address || {};
    return { name: a.city || a.town || a.village || a.municipality || a.suburb || d.name || `${fmt(lat, 3)}, ${fmt(lon, 3)}`, sub: [a.state, a.country].filter(Boolean).join(', ') };
  } catch { return { name: `${fmt(lat, 3)}, ${fmt(lon, 3)}`, sub: '' }; }
}
function parseCoords(q) {
  const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/) || q.match(/^\s*(-?\d+(?:,\d+)?)\s*[;\s]\s*(-?\d+(?:,\d+)?)\s*$/);
  if (!m) return null;
  const lat = parseFloat(m[1].replace(',', '.')), lon = parseFloat(m[2].replace(',', '.'));
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
async function doSearch() {
  const q = $('#searchInput').value.trim(), ul = $('#searchResults'); ul.innerHTML = ''; if (!q) return;
  const c = parseCoords(q);
  if (c) { $('#dlgSearch').close(); setLocation(c.lat, c.lon, await reverseGeocode(c.lat, c.lon)); return; }
  try {
    const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=de&format=json`);
    if (!d.results?.length) { ul.innerHTML = '<li class="muted small">Nichts gefunden.</li>'; return; }
    for (const r of d.results) {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button';
      b.innerHTML = `<b>${esc(r.name)}</b><br><span class="small muted">${esc([r.postcodes?.[0], r.admin1, r.country].filter(Boolean).join(', '))}</span>`;
      b.onclick = () => { $('#dlgSearch').close(); setLocation(r.latitude, r.longitude, { name: r.name, sub: [r.admin1, r.country].filter(Boolean).join(', ') }); };
      li.appendChild(b); ul.appendChild(li);
    }
  } catch (e) { ul.innerHTML = `<li class="muted small">Suche fehlgeschlagen: ${esc(e.message)}</li>`; }
}
function openSearch() { $('#searchResults').innerHTML = ''; $('#dlgSearch').showModal(); $('#searchInput').focus(); }
function locate() {
  if (!('geolocation' in navigator)) { openSearch(); return; }
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = p.coords.latitude, lon = p.coords.longitude;
    const fav = S.favs.find(f => sameLoc(f, { lat, lon }));
    if (fav) loadFav(fav); else { S.station = null; setLocation(lat, lon, await reverseGeocode(lat, lon)); }
    S.gpsLoc = { lat, lon, name: S.loc?.name || '' }; save();   // für die Tagesvorhersage „Mein Standort“
  }, () => { if (S.loc) toast(`Standort nicht ermittelbar – verwende „${S.loc.name}“.`); else { toast('Standort nicht ermittelbar – bitte Ort suchen.'); openSearch(); } },
  { timeout: 15000, maximumAge: 5 * MIN });
}
function setLocation(lat, lon, info, keepStation = false) {
  if (!keepStation) {
    const fav = S.favs.find(f => sameLoc(f, { lat, lon }));
    if (fav) { S.station = fav.station || null; info = { name: fav.name, sub: fav.sub }; }
    else if (S.station?.lat != null && distKm(lat, lon, S.station.lat, S.station.lon) > 60) { S.station = null; }
  }
  S.loc = { lat, lon, name: info?.name || `${fmt(lat, 3)}, ${fmt(lon, 3)}`, sub: info?.sub || '' }; save();
  mosmixCache = null; radarTimes = [];
  renderLoc(); drawMarker(); drawStationMarker(); if (map) map.setView([lat, lon], 9);
  if (S.mapMode === 'wind') setMapMode('wind', false);
  refresh();
}
// Vom Android-Widget geöffnet: dessen Ort zeigen (Favorit samt Station, sonst Koordinaten mit Ortsname des Widgets)
window.showPlace = (lat, lon, name) => {
  if (!isFinite(lat) || !isFinite(lon)) return;
  if (S.loc && sameLoc(S.loc, { lat, lon })) return;
  setLocation(lat, lon, { name: name || '', sub: '' });
};
function renderLoc() {
  $('#locName').textContent = S.loc ? S.loc.name : 'Kein Standort';
  $('#locSub').textContent = S.loc ? (S.loc.sub || `${fmt(S.loc.lat, 3)}, ${fmt(S.loc.lon, 3)}`) : 'Standort ermitteln oder suchen';
  renderFavBtn();
}

// ---------- Aktualisierung (nur eingeschaltete Abschnitte) ----------
let busy = false, again = false;
async function refresh() {
  if (!S.loc) return;
  if (busy) { again = true; return; }
  busy = true; $('#btnRefresh').classList.add('spin');
  const { lat, lon } = S.loc; offlineHits = 0;
  const jobs = [];
  if (isOn('warnings')) jobs.push(loadWarnings(lat, lon).catch(() => { $('#warnings').innerHTML = ''; }));
  if (isOn('now')) {
    renderSun(); jobs.push(loadCurrent(lat, lon).catch(e => { $('#nowStation').textContent = `Aktuelle Werte nicht abrufbar (${e.message})`; }));
    jobs.push(loadAir(lat, lon).catch(e => { $('#airRow').hidden = true; console.warn('Luftqualität:', e.message); }));
    jobs.push(loadInsight(lat, lon).catch(e => { console.warn('Hinweis:', e.message); }));
  }
  else if (S.scene) jobs.push(getJSON(`${BS}/current_weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&tz=Europe/Berlin`).catch(() => omCurrent(lat, lon))
    .then(d => { sceneWx = d.weather; renderScene(); }).catch(() => { sceneWx = null; renderScene(); }));
  const radarJob = isOn('nowcast') ? loadRadar(lat, lon).then(renderNowcast).catch(() => renderNowcast(null)) : Promise.resolve();
  jobs.push(radarJob);
  if (isOn('daytext')) jobs.push(loadDayText(lat, lon).catch(e => { $('#dayText').textContent = `Textprognose nicht abrufbar (${e.message}).`; renderWinter([]); }));
  if (isOn('chart')) jobs.push(loadForecast(lat, lon).catch(showForecastError));
  if (isOn('days')) jobs.push(loadDays(lat, lon).catch(e => { $('#daysList').className = 'days small muted'; $('#daysList').textContent = `Tagesübersicht nicht abrufbar (${e.message}).`; $('#daysInfo').textContent = ''; }));
  if (isOn('map')) { refreshSat(); jobs.push(radarJob.then(updateAnimFrames)); }
  if (isOn('pollen')) jobs.push(loadPollen(lat, lon).catch(e => renderPollen(null, [], `Pollenvorhersage nicht abrufbar (${e.message}).`)));
  await Promise.allSettled(jobs);
  $('#offline').hidden = !(offlineHits > 0 || !navigator.onLine);
  busy = false; $('#btnRefresh').classList.remove('spin');
  if (again) { again = false; refresh(); }
}
let timer;
const schedule = () => { clearInterval(timer); timer = setInterval(refresh, S.intervalMin * MIN); };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); else stopAnim(); });
window.addEventListener('online', () => refresh());
window.addEventListener('offline', () => { $('#offline').hidden = false; });

// ---------- Einstellungen ----------
function initSettings() {
  const bind = (sel, key, conv = v => v, after) => {
    const el = $(sel);
    if (el.type === 'checkbox') el.checked = S[key]; else el.value = String(S[key] ?? '');
    el.onchange = async () => {
      S[key] = el.type === 'checkbox' ? el.checked : conv(el.value); save(); after?.();
    };
  };
  bind('#setBasemap', 'basemap', v => v, () => setBase(S.basemap));
  const satChanged = () => { if (S.mapMode !== 'wind') setMapMode(S.mapMode, false); updateMapTime(); };
  bind('#setSat', 'sat', v => v, satChanged);
  bind('#setSatDay', 'satDay', v => v.trim(), satChanged);
  bind('#setSatNight', 'satNight', v => v.trim(), satChanged);
  bind('#setInterval', 'intervalMin', Number, schedule);
  bind('#setAuto', 'autoLocate');
  initNotifyControls();
  bind('#setTheme', 'theme', v => v, applyTheme);
  bind('#setScene', 'scene', v => v, renderScene);
  bind('#setGlass', 'glass', Number, applyGlass);
  $('#setGlass').oninput = (e) => { S.glass = Number(e.target.value); applyGlass(); };   // live beim Ziehen, gespeichert bei onchange
  document.querySelectorAll('#themeSeg button').forEach(b => b.onclick = () => { S.theme = b.dataset.theme; save(); applyTheme(); });
  $('#btnLayout').innerHTML = `${I('layout')} Startseite: Abschnitte auswählen und sortieren`;
  $('#btnLayout').onclick = () => { $('#dlgSettings').close(); openLayout(false); };
  $('#btnTestNotify').onclick = async () => {
    if (notifyPermission() === 'default') await requestNotifyPermission();
    if (!(await notify('Test: Regen in ca. 20 min', 'So sieht ein Regenhinweis aus.', 'test', 'test'))) toast('Benachrichtigungen sind nicht erlaubt.');
  };
}

// Benachrichtigungen: Einstellungen und Einrichtungsassistent teilen sich die Bedienelemente (data-key).
// Umkreis, Stärke und Unwetter im Umkreis gibt es nur in der Android-App (Hintergrundprüfung).
const NOTIFY_KEYS = ['notify', 'warnNotify', 'stormNotify', 'dailyEve', 'dailyMorn', 'frostNotify'];
function initNotifyControls() {
  $('#wizNotify').appendChild($('#notifyBlock').cloneNode(true)).removeAttribute('id');
  document.querySelectorAll('.notify-block [data-key]').forEach(el => el.onchange = async () => {
    const key = el.dataset.key;
    if (el.type === 'checkbox' && el.checked && NOTIFY_KEYS.includes(key) && await requestNotifyPermission() !== 'granted') {
      el.checked = false; toast('Benachrichtigungen nicht erlaubt.'); return;
    }
    S[key] = el.type === 'checkbox' ? el.checked : 'num' in el.dataset ? Number(el.value) : el.value;
    save(); syncNotifyControls();
  });
  document.querySelectorAll('.notify-block [data-daily-test]').forEach(b => b.onclick = () => {
    toast(b.dataset.dailyTest === 'frost' ? 'Frost und Glätte werden geprüft …' : 'Tagesvorhersage wird abgerufen …');
    if (b.dataset.dailyTest === 'frost') native('frostTest'); else native('dailyTest', b.dataset.dailyTest === 'eve');
  });
  document.querySelectorAll('.notify-block [data-open]').forEach(b => b.onclick = () => native('openSettings', b.dataset.open));
  window.__dailyTest = (msg) => { toast(msg, 6000); syncNotifyControls(); };
  syncNotifyControls();
}
// Status der Tagesvorhersage aus der Android-App: nächste und letzte Meldung
function dailyStatusText() {
  const st = NATIVE && native('dailyStatus');
  if (!st) return '';
  const part = (k, label) => {
    if (!S[k]) return '';
    const s = st[k] || {}, bits = [];
    bits.push(s.next ? `nächste ${whenTxt(s.next)}` : 'nicht geplant');
    if (s.lastAt) bits.push(`zuletzt ${whenTxt(s.lastAt)}: ${s.last}`);
    return `${label}: ${bits.join(' · ')}`;
  };
  return [part('dailyEve', 'Abends'), part('dailyMorn', 'Morgens'), part('frostNotify', 'Frost/Glätte'), st.exact ? '' : 'Genaue Wecker sind nicht erlaubt – die Meldung kann sich verspäten.'].filter(Boolean).join('\n');
}
function syncNotifyControls() {
  document.querySelectorAll('.notify-block [data-key=dailyPlace]').forEach(sel => {
    const gps = S.gpsLoc ? ` (zuletzt: ${S.gpsLoc.name || 'GPS'})` : '';
    sel.innerHTML = `<option value="gps">Mein Standort${esc(gps)}</option>` + S.favs.map(f => `<option value="${esc(f.id)}">★ ${esc(f.name)}</option>`).join('');
  });
  if (S.dailyPlace !== 'gps' && !S.favs.some(f => f.id === S.dailyPlace)) S.dailyPlace = 'gps';   // Favorit gelöscht
  document.querySelectorAll('.notify-block [data-key]').forEach(el => { if (el.type === 'checkbox') el.checked = !!S[el.dataset.key]; else el.value = String(S[el.dataset.key]); });
  document.querySelectorAll('.notify-block .native-only').forEach(el => { el.hidden = !NATIVE; });
  document.querySelectorAll('.notify-block .browser-only').forEach(el => { el.hidden = NATIVE; });
  document.querySelectorAll('.notify-block [data-show]').forEach(el => { el.hidden = !NATIVE || !el.dataset.show.split(' ').some(k => S[k]); });
  if (NATIVE && (S.dailyEve || S.dailyMorn || S.frostNotify)) {
    const txt = dailyStatusText(), xiaomi = !!native('dailyStatus')?.xiaomi;
    document.querySelectorAll('.notify-block .daily-status').forEach(el => { el.textContent = txt; });
    document.querySelectorAll('.notify-block .daily-xiaomi').forEach(el => { el.hidden = !xiaomi; });
  }
}

// ---------- Updates der Android-App (GitHub-Release) ----------
// Die Web-App im Browser aktualisiert sich über den Service Worker; die Android-App braucht eine neue APK.
const RELEASE_API = 'https://api.github.com/repos/mohnstollen/regenradar/releases/latest';
const APK_URL = 'https://github.com/mohnstollen/regenradar/releases/latest/download/wetter.apk';
const LS_UPD = 'wetterapp.updateCheck';
const verCmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
function downloadApk() {   // als Link öffnen – die App gibt ihn an den Browser weiter, der die APK lädt
  const a = document.createElement('a'); a.href = APK_URL; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
}
// Release-Notizen ohne Markdown-Zeichen und ohne die Download-Zeile
const releaseNotes = (body) => String(body || '').split('\n').filter(l => l.trim() && !/^Download:/.test(l.trim()))
  .map(l => l.replace(/`/g, '').replace(/\*\*/g, '').replace(/^\s*-\s+/, '• ').replace(/^\s{2,}/, '  ')).join('\n');
function showUpdate(st) {
  const info = $('#updateInfo'), newer = st && st.latest && verCmp(st.latest, APP_VERSION) > 0;
  $('#updateDl').hidden = !newer;
  if (!st) { info.hidden = true; return; }
  info.hidden = false;
  info.textContent = st.error ? `Prüfung nicht möglich (${st.error}).`
    : newer ? `Version ${st.latest} ist verfügbar – installiert sich als Update, Einstellungen bleiben erhalten.${st.notes ? '\n\nNeu:\n' + st.notes : ''}`
    : `Du hast die neueste Version (${APP_VERSION}).`;
}
async function checkUpdate(manual) {
  let st;
  try {
    const r = await fetch(RELEASE_API, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    st = { ts: Date.now(), latest: String(j.tag_name || '').replace(/^v/, ''), notes: releaseNotes(j.body) };
    let old = {}; try { old = JSON.parse(localStorage.getItem(LS_UPD) || '{}'); } catch { }
    localStorage.setItem(LS_UPD, JSON.stringify({ ...st, told: old.told }));
    // automatische Prüfung: auf eine neue Version nur einmal hinweisen
    if (!manual && verCmp(st.latest, APP_VERSION) > 0 && old.told !== st.latest) {
      localStorage.setItem(LS_UPD, JSON.stringify({ ...st, told: st.latest }));
      toast(`Neue App-Version ${st.latest} verfügbar.`, 12000, { label: 'Herunterladen', fn: downloadApk });
    }
  } catch (e) {
    st = { error: /fetch|network/i.test(e.message) ? 'keine Verbindung' : e.message };
  }
  if (manual || !st.error) showUpdate(st);
  return st;
}
function initUpdate() {
  $('#updateBox').hidden = !NATIVE;
  if (!NATIVE) return;
  $('#installedVer').textContent = APP_VERSION;
  $('#btnUpdateDl').onclick = downloadApk;
  $('#btnUpdateCheck').onclick = async () => {
    const b = $('#btnUpdateCheck'); b.disabled = true; b.textContent = 'Suche …';
    await checkUpdate(true);
    b.disabled = false; b.textContent = 'Nach Updates suchen';
  };
  let last = {}; try { last = JSON.parse(localStorage.getItem(LS_UPD) || '{}'); } catch { }
  if (last.latest) showUpdate(last);
  if (!last.ts || Date.now() - last.ts > 24 * HOUR) setTimeout(() => checkUpdate(false), 4000);   // einmal am Tag beim Start
}

// ---------- PWA ----------
let installEvt = null;
function initPwa() {
  const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const hint = $('#installHint');
  // In der Android-App oder als installierte PWA gibt es nichts mehr zu installieren
  $('#installBox').hidden = NATIVE || isStandalone;
  initUpdate();
  if (isStandalone) hint.textContent = 'Die App ist installiert.';
  else if (ios) hint.textContent = 'iPhone/iPad: In Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen.';
  else hint.textContent = 'Falls der Button nichts tut: im Browsermenü „App installieren“ bzw. „Zum Startbildschirm hinzufügen“ wählen.';
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('#btnInstall').hidden = false; });
  window.addEventListener('appinstalled', () => { $('#btnInstall').hidden = true; installEvt = null; toast('App installiert.'); });
  const doInstall = async () => {
    if (!installEvt) { toast(hint.textContent, 6000); return; }
    installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('#btnInstall').hidden = true;
  };
  $('#btnInstall').onclick = doInstall; $('#btnInstall2').onclick = doInstall;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller)
            toast('Neue App-Version verfügbar.', 15000, { label: 'Neu laden', fn: () => location.reload() });
        });
      });
      setInterval(() => reg.update().catch(() => {}), 60 * MIN);
    }).catch(() => {});
  }
}

// ---------- Start ----------
function init() {
  if (isUpgrade && !S.layoutSeen.length) S.layoutSeen = SECTIONS.map(x => x.id).filter(id => !NEW_IN_VERSION.includes(id));
  S.layout = normLayout(); save(); applyLayout(); applyTheme(); renderScene();
  $('#bkgYear').textContent = `(${YEAR})`;
  $('#appVersion').textContent = `Version ${APP_VERSION}`;
  $('#btnLocate').innerHTML = I('gps'); $('#btnSearch').innerHTML = I('search'); $('#btnRefresh').innerHTML = I('refresh');
  $('#btnSettings').innerHTML = I('gear'); $('#btnInstall').innerHTML = I('install'); $('#locChevron').innerHTML = I('chevron');
  $('#stationIco').innerHTML = I('station'); $('#stationChevron').innerHTML = I('chevron');
  $('#btnPlacesGps').innerHTML = `${I('gps')} Mein Standort`; $('#btnPlacesSearch').innerHTML = `${I('search')} Ort suchen`;
  $('#nowIcon').innerHTML = window.ICONS.weather('unknown'); $('#ncIco').innerHTML = I('bars'); $('#daysIco').innerHTML = I('calendar');
  $('#btnPlay').innerHTML = I('play');
  initForecastControls(); initSettings(); initPollenDialog(); initMap(); setMapMode(S.mapMode, false); renderLoc(); initPwa();
  $('#btnFav').onclick = toggleFav; $('#btnPlaces').onclick = openPlaces;
  $('#btnPlacesGps').onclick = () => { $('#dlgPlaces').close(); locate(); };
  $('#btnPlacesSearch').onclick = () => { $('#dlgPlaces').close(); openSearch(); };
  $('#btnClosePlaces').onclick = () => $('#dlgPlaces').close();
  $('#btnLocate').onclick = locate; $('#btnSearch').onclick = openSearch; $('#btnRefresh').onclick = refresh;
  $('#btnSettings').onclick = () => {
    syncNotifyControls(); $('#satFound').textContent = `Gefunden: Tag ${SAT.day}, Nacht ${SAT.night} (${SAT.source})`; $('#dlgSettings').showModal(); };
  $('#btnCloseSearch').onclick = () => $('#dlgSearch').close();
  $('#btnStation').onclick = openStationDialog; $('#btnCloseStation').onclick = () => $('#dlgStation').close();
  $('#btnCloseAir').onclick = () => $('#dlgAir').close();
  $('#searchForm').onsubmit = (e) => { e.preventDefault(); doSearch(); };
  $('#tabRadar').onclick = () => setMapMode('radar'); $('#tabSat').onclick = () => setMapMode('sat');
  $('#tabBoth').onclick = () => setMapMode('both'); $('#tabWind').onclick = () => setMapMode('wind'); $('#tabWarn').onclick = () => setMapMode('warn'); $('#tabSnow').onclick = () => setMapMode('snow');
  initMapFull(); initDays(); initShare(); initSnowSearch();
  $('#btnPlay').onclick = playAnim;
  $('#btnAnimNow').onclick = () => { stopAnim(); showFrame(anim.nowIdx); };
  $('#animSlider').oninput = (e) => { stopAnim(); showFrame(Number(e.target.value)); };
  $('#btnLayoutDone').onclick = closeLayout;
  $('#dlgLayout').addEventListener('cancel', (e) => { e.preventDefault(); closeLayout(); });
  $('#btnLayoutReset').onclick = () => { layoutDraft = SECTIONS.map(s => ({ id: s.id, on: true })); renderLayoutList(); commitLayout(); };
  discoverSatLayers().then(() => { if (S.mapMode === 'sat' || S.mapMode === 'both') setMapMode(S.mapMode, false); });
  if (S.loc) { drawMarker(); renderSun(); if (map) map.setView([S.loc.lat, S.loc.lon], 9); refresh(); }
  const qp = new URLSearchParams(location.search), wp = (qp.get('place') || '').split(',').map(Number);
  if (qp.has('place')) history.replaceState(null, '', location.pathname);   // nur für diesen Start
  const startLocate = wp.length === 2 && wp.every(isFinite)
    ? () => window.showPlace(wp[0], wp[1], qp.get('name'))
    : () => { if (S.autoLocate || !S.loc) locate(); };
  if (S.wizardFor !== WIZARD_VERSION) { afterLayout = startLocate; openLayout(true); } else startLocate();
  schedule();
  setInterval(() => { if (isOn('now')) { renderSun(); renderInsight(); } renderScene(); }, 10 * MIN);
}
let rsT;
window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (lastChart) drawChart(...lastChart); if (lastNowcast) renderNowcast(lastNowcast); }, 150); });
document.addEventListener('DOMContentLoaded', init);
