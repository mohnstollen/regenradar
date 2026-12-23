# Wetter-App (PWA) – Version 3.29.2

## Neu in 3.29
- 3.29.2: Der Vollbild-Knopf der Karte war auf einem Android-Gerät nicht zu sehen. Er ist jetzt ein Bedienelement der Karte
  selbst, wie + und −. Im Reiter „Wind“ bleibt der eigene Knopf unten links.
- 3.29.1: Hochwasserwarnungen für Flussabschnitte (manche Länder warnen nicht für Flächen, sondern für Flüsse) erscheinen für
  Orte bis 5 km Entfernung. Eine unbekannte Gebietsform lässt nicht mehr alle Hochwasserwarnungen am Ort ausfallen; die
  Warnung gilt dann für den ganzen Landkreis.
- Android-App: Hochwasserwarnungen der Bundesländer (z. B. „Vorwarnung Hochwassergefahr“ des Wasserwirtschaftsamts). Der DWD
  gibt sie nicht heraus, deshalb fehlten sie bisher. Sie erscheinen im Abschnitt „Wetterwarnungen“, als Benachrichtigung
  (Schalter wie bei DWD-Warnungen, auch bei geschlossener App), in den Widgets mit Warnzeile und in der Tagesvorhersage.
- Gezeigt werden nur Warnungen, deren Gebiet den Ort enthält. Vorwarnungen haben keine Stufe und erscheinen blau, Warnungen
  in der Farbe ihrer Stufe.
- Quelle: Länderübergreifendes Hochwasserportal über die Schnittstelle der Warn-App NINA (BBK). Sie erlaubt keinen Abruf aus
  dem Browser, in der Web-Version fehlen die Hochwasserwarnungen daher. Auch die Warnkarte zeigt weiterhin nur DWD-Warnungen.

## Neu in 3.28
- 3.28.1: Schnee-Suche mit Höhengrenze – standardmäßig nur Orte ab 600 m, umstellbar auf alle Höhen, ab 400, 800 oder
  1000 m (wird gespeichert). Höhe aus OpenStreetMap, fehlt sie, die Modellhöhe. Die Zahl der Orte steht weiterhin dabei.
- Schneekarte mit Vorhersage: Ein Schieberegler unter der Karte (Reiter „Schnee“) zeigt die Schneehöhe jetzt und alle
  6 Stunden bis etwa 5 Tage voraus (7, 13, 19 und 1 Uhr), mit Abspielknopf. Bis +48 h aus DWD ICON-D2 (2,2 km), danach
  aus ICON-EU (6,5 km, gröber). Antippen eines Ortes zeigt die Schneehöhe zum gewählten Zeitpunkt, jetzt und an den
  nächsten Morgen.
- Schnee-Suche nach Region: Unter der Karte eine Region oder Gegend eingeben, z. B. „Harz“, „Oberpfalz“, „Sachsen“ oder
  „südlicher Thüringer Wald“. Die App listet die Orte dort mit Höhe und Schneehöhe jetzt und an den nächsten drei Morgen,
  sortiert nach dem gewählten Zeitpunkt (Spaltenkopf antippen), mit Filter „ab 1/5/10/20 cm“. Die Orte erscheinen als Punkte
  auf der Karte, Antippen einer Zeile springt dorthin.
  - Bekannte Mittelgebirge und Wintersportgegenden (Harz, Thüringer Wald, Erzgebirge, Rhön, Fichtelgebirge, Bayerischer Wald,
    Schwarzwald, Sauerland, Allgäu, Bayerische Alpen u. a.) sind als grobe Umrisse hinterlegt; „nördlicher/südlicher/östlicher/
    westlicher …“ bzw. „Süd-…“, „Ost…“ nimmt die entsprechende Hälfte. Alles andere (Bundesländer, Regierungsbezirke,
    Landkreise, einzelne Orte mit 15 km Umkreis) sucht Nominatim.
  - Die Orte (Städte, Dörfer, in kleineren Gebieten auch Weiler) kommen aus OpenStreetMap über die Overpass API und werden
    für die letzten 6 Gebiete gespeichert. Die Schneehöhe liest die App aus Datenbildern der GitHub Action, nicht pro Ort
    bei Open-Meteo – auch große Gebiete mit Tausenden Orten kosten also keine Abrufe.
- Die GitHub Action „Schneekarte“ (`../tools/schneekarte.py`) erzeugt dafür je Zeitpunkt ein Kartenbild und ein
  Graustufenbild mit der Schneehöhe in cm sowie die Modellhöhe; `schnee.json` listet die Zeitpunkte (`frames`) und Gitter.
  Die bisherigen Dateien (`schnee-d2.png`, `schnee-eu.png`, `layers`) bleiben für ältere App-Versionen erhalten.

## Neu in 3.27
- Orte außerhalb Europas (z. B. Antarktis): Gibt es keine Messstation in der Nähe (Bright Sky liefert dann 404), zeigt
  „Aktuell“ Modellwerte von Open-Meteo statt der Werte des vorher gewählten Orts. Sind auch die nicht abrufbar, werden die
  Kacheln geleert, statt alte Werte stehen zu lassen. Die Herkunft steht unten im Abschnitt („Modellwerte · keine Messstation“).
- 10-Tage-Übersicht: Liefert DWD MOSMIX für den Ort nichts, springt die App auf ECMWF IFS (weltweit) zurück.
- Schnee-Kachel: Auf Gletschern und Eisschilden setzt ICON pauschal mehrere Meter Schneehöhe (z. B. 40 m); statt
  „4.000 cm“ steht dort jetzt „Gletscher / Eisschild“.
- Luftqualität: Außerhalb Europas nennt die Kachel die gröbere Auflösung (CAMS global, ca. 45 km statt ca. 11 km).

## Neu in 3.26
- Vorhersagediagramm: Statt der festen Knöpfe (12 h … 10 T) wählt ein Schieberegler den Zeitraum in 15 Stufen von 6 Stunden
  bis 15 Tage. Beim Ziehen laden die Daten nach einer kurzen Pause bzw. beim Loslassen.
- Neue Modellwahl „Automatisch“ (Standard, bestehende Einstellungen werden einmalig umgestellt): je nach Zeitraum das feinste
  Modell, das ihn abdeckt – bis 24 h ICON-D2-RUC, bis 2 Tage ICON-D2, bis 5 Tage ICON-EU, bis 10 Tage MOSMIX, darüber ECMWF IFS.
  Ein Band unter dem Regler zeigt die Abschnitte und hebt das aktive Modell hervor. Liefert ein Modell keine Daten (Fehler,
  Ort außerhalb des Modellgebiets), springt die App auf das nächste der Kette.
- Ein fest gewähltes Modell bleibt möglich; reicht es für den Zeitraum nicht, wird wie bisher auf ein längeres ausgewichen.
- **Android-App: neuer Signierschlüssel.** Die APK baut und signiert jetzt GitHub selbst. Der bisherige Schlüssel ist
  verloren, deshalb lässt sich 3.26.0 nicht als Update über 3.23.0 oder älter installieren: alte App einmal deinstallieren,
  dann diese installieren (Einstellungen, Favoriten und Widgets neu einrichten). Spätere Updates laufen wieder normal.

## Neu in 3.25
- Karte: neuer Reiter „Schnee“ – Schneehöhe flächig für Europa, eingefärbt in Stufen (1, 5, 10, 20, 50, 100, 200 cm).
  In Mitteleuropa (Deutschland, Alpen, Tschechien, Benelux) aus DWD ICON-D2 (2,2 km), sonst aus ICON-EU (6,5 km); Analyse
  des jeweils neuesten Laufs, alle 3 Stunden neu. Antippen eines Ortes zeigt die Schneehöhe in cm und die Modellhöhe.
- Die Kartenbilder erzeugt die GitHub Action „Schneekarte“ (`../tools/schneekarte.py`, Daten von opendata.dwd.de) und legt
  sie auf den Branch `schneekarte`; die App lädt sie von dort (raw.githubusercontent.com).

## Neu in 3.24
- Wetterwarnungen im Ausland: Liegt der Ort außerhalb Deutschlands, zeigt der Abschnitt „Wetterwarnungen“ die amtlichen
  Warnungen des jeweiligen Landes über MeteoAlarm (z. B. ČHMÚ in Tschechien, GeoSphere in Österreich, SHMÚ in der Slowakei)
  – mit Stufe (gelb, orange, rot), Art („Orange Warnung: Schnee und Glätte“), Gültigkeit, Region und beim Antippen dem
  Originaltext des Wetterdienstes (meist englisch) samt Verhaltenshinweisen. Neue Warnungen lösen wie DWD-Warnungen eine
  Benachrichtigung aus, solange die App offen ist.
- Die Zuordnung Ort → Warngebiet geschieht in der App anhand vereinfachter Gebietsumrisse (`warngebiete/`, erzeugt von
  `../tools/warngebiete.py`): MeteoAlarm-Gebiete, NUTS-Regionen und für Tschechien die ORP-Bezirke (über die Gemeinden).
- Nur in der Android-App: MeteoAlarm erlaubt keinen Abruf direkt aus dem Browser (CORS); die App holt den Feed selbst.
  Die Hintergrundprüfung bei geschlossener App und die Warnkarte zeigen weiterhin nur DWD-Warnungen.

## Neu in 3.23
- Luftqualität: Antippen der Kachel öffnet ein Detailfenster – Index mit Stufe, Hauptschadstoff und Empfehlung,
  Verlauf der letzten 3 und nächsten 3 Tage (Vorhersage gestrichelt, Stufen farbig hinterlegt) und alle Schadstoffe
  (PM2,5, PM10, NO₂, O₃, SO₂, CO) mit aktuellem Wert, 24- bzw. 8-Stunden-Mittel und Vergleich mit den
  WHO-Richtwerten 2021. Daten: CAMS über Open-Meteo (Modellwerte).

## Neu in 3.22
- 3.22.1: Android-App: Benachrichtigung am Abend bei Frost oder Glätte in der Nacht (Einstellungen →
  Benachrichtigungen, Standard 20 Uhr). Kommt nur, wenn bis 10 Uhr am nächsten Morgen Frost, Glätte (nasse Straßen bei
  höchstens 0,5 °C) oder Schneeglätte zu erwarten ist; Ort wie bei der Tagesvorhersage. Mit Test-Knopf.
- Karte: neuer Reiter „Warnungen“ – amtliche DWD-Warnungen nach Gemeinden, eingefärbt nach Stufe (Warnung, markant,
  Unwetter, extrem). Antippen eines Gebiets zeigt die Warnungen dort mit Stufe und Gültigkeit.
- Aktuelle Werte: Kachel „Schnee“ mit Schneehöhe, Neuschnee in den nächsten 24 Stunden und Schneehöhe am nächsten
  Morgen (ICON-D2-RUC, Modellwert für den Ort). Erscheint nur, wenn Schnee liegt oder Neuschnee erwartet wird.

## Neu in 3.21
- Hinweis-Zeile unter der aktuellen Temperatur: das Wichtigste bis Sonnenuntergang („HEUTE“) bzw. bis zum Morgen
  („HEUTE NACHT“) in einem Satz – z. B. Gewitter, Sturmböen, Regen laut Radar („Regen ab etwa 17:20 – Schirm
  mitnehmen“), Schnee, Regen laut Modell, Böen, Glätte, Frost, Nebel, Hitze, sonst „Bis zum Abend trocken“.
  Daten: Radarvorhersage (nächste 2 h) und ICON-D2-RUC.
- Aktuelle Werte als Kacheln: Wind mit Kompass und Windstärke in Worten, Luftfeuchte mit Balken und Taupunkt,
  Luftdruck mit Skala, Wolken mit Niederschlag und Sicht, Luftqualität mit Farbskala, Sonne & Mond mit Sonnenbogen
  (tagsüber über, nachts unter dem Horizont). Unter der Beschreibung Höchst-/Tiefstwert des Tages und „gefühlt“.

## Neu in 3.20
- 3.20.1: Teilen zeigte falsche Ausschnitte oder leere Bilder. Das Bild entsteht jetzt aus den Bildschirmpixeln
  (PixelCopy), und Karten, die höher als der Bildschirm sind, werden abschnittsweise aufgenommen und ganz geteilt.
- Android-App: Karten als Bild teilen – Teilen-Symbol an Aktuelle Werte, Regen in 2 Stunden, Textprognose,
  Vorhersagediagramm, 10 Tage, Karte und Pollenflug. Die App macht ein Bild der Karte (unten Ort, Datum und Uhrzeit)
  und öffnet das Teilen-Menü, z. B. für Messenger.

## Neu in 3.19
- 3.19.1: ICON-D2-RUC auch in der Textprognose für heute (bis 20 Uhr), im Temperaturverlauf der Diagramm-Widgets
  (12 und 24 Stunden, Kopfzeile „ICON-D2-RUC“) und in der Morgen-Benachrichtigung. Jeweils die Stunden, die RUC
  abdeckt; danach bzw. wenn RUC fehlt ICON-D2.
- Neues Modell im Vorhersagediagramm: DWD ICON-D2-RUC (Rapid Update Cycle) – 2,2 km wie ICON-D2, aber jede Stunde
  neu gerechnet, bis etwa +27 h. Gut für die nächsten Stunden (Schauer, Gewitter). Regenwahrscheinlichkeit liefert
  es nicht, sie wird wie bei anderen Modellen aus MOSMIX ergänzt. Ab „2 Tage“ zeigt das Diagramm ICON-D2.
- Umstellung auf die „Native“-Modelle von Open-Meteo (ICON-D2, ICON-EU): die bisherigen Varianten werden am 30.11.2026
  eingestellt. Betrifft Diagramm, Textprognose, Widgets und Tagesvorhersage; die Auswahl wird automatisch übernommen.

## Neu in 3.18
- 3.18.1: Antippen eines Widgets öffnet die App mit dem Ort, den das Widget zeigt (z. B. ein Favorit), statt des
  aktuellen Standorts.
- Aktuelle Werte: neue Zeile zur Luftqualität am gewählten Ort – Europäischer Luftqualitätsindex (gut bis extrem
  schlecht, farbiger Punkt) mit PM2,5, PM10, NO₂ und O₃ in µg/m³. Wird es im Laufe des Tages deutlich schlechter,
  steht „später bis …“ dabei. Quelle: Copernicus-Modell CAMS über Open-Meteo (Modellwerte, keine Messung).

## Neu in 3.17
- 10-Tage-Übersicht: Tippt man auf einen Tag, klappen darunter die Stundenwerte auf (00–23 Uhr) mit Symbol,
  Temperatur, Niederschlag und Regenwahrscheinlichkeit. Heute beginnt die Leiste bei der aktuellen Stunde.
- Karte im Vollbild: Knopf oben rechts in der Karte. Radar, Satellit, Beides und Wind füllen dann den Bildschirm.
  Zurück über denselben Knopf, die Zurück-Taste (Android) oder Esc.

## Neu in 3.16
- 3.16.1: Im Kombi-Widget wird die Wetterbeschreibung unter der Temperatur bei großer Systemschrift nicht mehr
  abgeschnitten. Kopf und Warnzeile wachsen mit, das Diagramm wird entsprechend niedriger.
- Android-App: Beim Platzieren eines Widgets fragt die App, für welchen Ort es gelten soll – „Mein Standort“
  (zuletzt per GPS ermittelt), der Ort aus der App oder einer der Favoriten. Bei Diagramm-Widgets folgt danach der Zeitraum.
- Alle Widgets lassen sich über „Widget bearbeiten“ (lange antippen) nachträglich auf einen anderen Ort umstellen.
  Bisherige Widgets zeigen weiterhin den Ort aus der App.

## Neu in 3.15
- Android-App: Einstellungen → App (weiter oben) mit installierter Version und Knopf „Nach Updates suchen“. Gibt es
  eine neuere Version, erscheinen ihre Neuerungen und „Jetzt herunterladen“ (fester Release-Link).
- Beim Start prüft die App einmal am Tag auf eine neue Version und weist einmal je Version darauf hin
- Widget „Temperaturverlauf 12 h“ heißt jetzt „Temperaturverlauf“ (Zeitraum wählbar)

## Neu in 3.14
- Android-App: Kombi-Widget „Wetter mit Temperaturverlauf“ (4×3) – aktuelle Temperatur und Beschreibung, DWD-Warnung,
  darunter der Temperaturverlauf mit Sonne, Regenwahrscheinlichkeit und Wind
- Diagramm-Widgets: Zeitraum 12, 24 oder 48 Stunden, Auswahl beim Hinzufügen und über „Widget bearbeiten“

## Neu in 3.13
- Android-App: zwei Diagramm-Widgets mit dem Temperaturverlauf der nächsten 12 Stunden (DWD ICON-D2), gezeichnet wie
  das Diagramm der App: „Temperaturverlauf 12 h“ und „Temperaturverlauf mit Sonne und Regen“ (zusätzlich je Stunde
  Sonnenschein und Regenwahrscheinlichkeit aus DWD MOSMIX)

## Neu in 3.12.1
- Android-App, Tagesvorhersage: genauer Wecker statt eines ungenauen; Wecker werden bei jedem Öffnen der App neu gestellt
- Statusanzeige (nächste und letzte Meldung mit Ergebnis) und Knopf „jetzt testen“ in den Einstellungen
- Hinweis für Xiaomi/Redmi/Poco: Autostart erlauben, Akku „Keine Einschränkungen“ – mit Knöpfen zu den Einstellungen

## Neu in 3.12
- Android-App: Tagesvorhersage als Benachrichtigung – abends für morgen (Standard 20:00 Uhr) und/oder morgens für heute
  (Standard 6:30 Uhr), Uhrzeit frei wählbar. Inhalt: Textprognose aus DWD ICON-D2 mit Winterhinweisen und den
  DWD-Warnungen für den Tag. Ort: zuletzt per GPS ermittelter Standort oder ein Favorit. Auch im Einrichtungsassistenten.

## Neu in 3.11
- Benachrichtigungen lassen sich schon im Einrichtungsassistenten beim ersten Start festlegen, in der Android-App
  mit Regen-Umkreis, Mindeststärke und Unwettern im Umkreis. Wer schon installiert hat, sieht den Assistenten einmal.
- Android-App: fester Download-Link auf die neueste Version (GitHub-Release `wetter.apk`), auch unter Einstellungen → App

## Neu in 3.10
- Android-App: Regen-Benachrichtigung mit Umkreis (5–50 km), Mindeststärke, Zugrichtung und Ankunftszeit,
  aktualisiert bei 30 und 10 Minuten
- Android-App: Unwetter (rot/violett) im Umkreis von 25–100 km mit Entfernung und Richtung, dazu Meldungen, wenn
  Unwetterwarnungen aufgehoben werden (auch am eigenen Ort)

## Neu in 3.9
- Android-App: großes Widget 4×3 mit DWD-Warnung, den nächsten Stunden und den nächsten 5 Tagen

## Neu in 3.8
- Android-App: Startbildschirm-Widgets 2×1 (Symbol, Temperatur, Ort) und 4×2 (zusätzlich Regen in 2 Stunden und
  die nächsten Stunden). Details in `../wetter-android/README.md`.
- Die Web-App übergibt der Android-App zusätzlich die Darstellung (hell/dunkel) für die Widgets.

## Neu in 3.7
- Mond: Auf- und Untergang (die nächsten beiden, mit „morgen“) sowie die aktuelle Mondphase mit beleuchtetem Anteil
  unter den Sonnenzeiten. Beim Antippen bzw. Darüberfahren erscheinen der nächste Voll- und Neumond.
  Die Nachtszene zeigt den Mond in seiner echten Phase, und nur dann, wenn er über dem Horizont steht.
- Einstellungen → Darstellung: Deckkraft der Datenbereiche (20–100 %), damit das Hintergrundbild mehr oder weniger durchscheint
- Einstellungen neu gegliedert: Darstellung, Standort & Aktualisierung, Benachrichtigungen, Karte.
  „App installieren“ erscheint nur noch im Browser, solange die App nicht installiert ist.

## Neu in 3.6
- Hintergrundbild: eine gezeichnete Landschaft (`scene.js`, reines SVG, keine Bilddateien) passend zu
  - Jahreszeit: Frühling mit Blüten und Wiesenblumen, Sommer mit Kornfeld, Herbst mit buntem Laubwald und fallenden
    Blättern, Winter mit kahlen Bäumen. Schnee liegt nur, wenn es gerade schneit.
  - Tageszeit nach Sonnenauf- und -untergang am Ort: Morgenrot, Tag, Abendrot, Nacht mit Mond und Sternen
  - Wetter laut DWD-Station: klar, heiter, bewölkt, Nebel, Regen, Schnee, Gewitter mit Blitzen, Wind, Hitze ab 27 °C.
    Zeigt das Radar Regen am Standort, regnet es auch im Bild.
- Die Karten werden dabei leicht durchscheinend. Abschaltbar unter Einstellungen → Darstellung.
- Vorschau aller Szenen über die Adresse, z. B. `?szene=herbst,tag,klar`, `?szene=winter,nacht,schnee,wind` oder
  `?szene=sommer,abend,heiss`. Mögliche Wörter: frühling/sommer/herbst/winter, morgen/tag/abend/nacht,
  klar/heiter/bewölkt/nebel, regen/schneeregen/schnee/hagel, gewitter/heiß/wind/schneedecke/frost

## Neu in 3.5.1
- Behoben: Am Tag der Zeitumstellung (23 bzw. 25 Stunden) waren Tagesnamen und Tagestrennlinien im Diagramm
  um einen Tag bzw. eine Stunde verschoben, z. B. „Morgen“ und danach nochmals „Mo“. Dasselbe galt für
  „Morgen“ in der 10-Tage-Übersicht und für die Tage beim Pollenflug.

## Neu in 3.5
- Darstellung hell, dunkel oder wie System (Einstellungen → Darstellung). Der Einrichtungsassistent fragt beim ersten Start danach.
- Android-App (`../wetter-android`): native Benachrichtigungen und Hintergrundprüfung auf Warnungen und Regen

## Neu in 3.4
- Entfernt: Luftqualität (UBA), alle Modelle außer DWD und ECMWF, Anbieter mit API-Key
- Neu: Abschnitt „Regen in 2 Stunden“ (Regenhinweis + 5-Minuten-Diagramm aus dem DWD-Radar)
- Neu: Radar-Animation auf der Karte (−1 h bis +2 h, 10-Minuten-Schritte, DWD-WMS mit TIME)
- Neu: 10-Tage-Übersicht (DWD MOSMIX)
- Diagramm: gefühlte Temperatur und Taupunkt (ein-/ausblendbar), Regenwahrscheinlichkeit
  (fehlt sie im Modell, wird sie aus DWD MOSMIX ergänzt)
- Winterhinweise unter der Textprognose: Schneefallgrenze, Glättegefahr, Frost (ICON-D2, nächste 30 h)

## Modelle
DWD ICON-D2-RUC, ICON-D2, ICON-EU, ICON kombiniert, MOSMIX · ECMWF IFS, AIFS (über Open-Meteo bzw. Bright Sky)

ICON-D2 und ICON-EU kommen als „Native“-Modelle (`dwd_icon_d2_native`, `dwd_icon_eu_native`) von Open-Meteo; die
umgerechneten Varianten `icon_d2`/`icon_eu` stellt Open-Meteo am 30.11.2026 ein. ICON-D2-RUC (`dwd_icon_d2_ruc_native`)
wird jede Stunde neu gerechnet und reicht etwa 27 Stunden; für längere Zeiträume nimmt das Diagramm ICON-D2.

Lokal testen: `python -m http.server 8000` → http://localhost:8000
