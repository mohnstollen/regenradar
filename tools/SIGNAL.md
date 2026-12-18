# Wetter per Signal

Jeden Abend um 19 Uhr schickt ein eigenes Signal-Konto „Wetter“ die Vorhersage für morgen in die Signal-Gruppe
**Wetter**: ein Diagramm mit dem Text als Bildunterschrift. Der Text ist derselbe wie bei der Abendmeldung der
Android-App (gleiche Textbausteine, Wort für Wort geprüft). Beispiel:

> **Morgen, Dienstag – Leipzig**
> Morgen Vormittag bedeckt mit Regen, ab dem Nachmittag bedeckt und trocken. Höchstwert 10 °C, in der Nacht 5 °C.
> Schneefallgrenze zwischen 900 und 2600 m (Standort 110 m) – im Ort Regen.
> ⚠ Amtliche WARNUNG vor GLÄTTE (Di 03:00 – 10:00 Uhr)

Das Diagramm sieht aus wie das Diagramm-Widget der App, für morgen von 0 bis 24 Uhr:
- Temperaturverlauf mit Tiefstwert in der Nacht und Höchstwert am Nachmittag,
- darunter in 2-Stunden-Feldern Sonnenschein (gelber Balken), Regenwahrscheinlichkeit in % (blau) und Wind in km/h
  mit Pfeil in Zugrichtung.

Bausteine:
- `tools/signal_wetter.py` erzeugt den Text (DWD ICON-D2 über Open-Meteo, DWD-Warnungen über Bright Sky).
- `tools/signal_diagramm.py` zeichnet das Diagramm wie `wetter-android/.../ChartImage.java`. Die
  Regenwahrscheinlichkeit kommt wie in der App aus DWD MOSMIX über Bright Sky. Misslingt das Diagramm, geht der
  Text allein raus.
- `.github/workflows/signal-wetter.yml` läuft täglich auf GitHub und sendet mit
  [signal-cli](https://github.com/AsamK/signal-cli), einem inoffiziellen Signal-Programm für die Kommandozeile.
  Ein eigener Rechner ist nicht nötig.

## Was du brauchst

- **Eine zweite Telefonnummer** nur für das Wetter-Konto: eine Prepaid-SIM oder eine Festnetznummer, die Anrufe
  annehmen kann. Sie muss nur bei der Einrichtung einmal eine SMS oder einen Anruf mit dem Code empfangen. Die
  Nummer darf danach nicht in einer Signal-App auf einem Handy angemeldet werden, sonst wird das Wetter-Konto
  abgemeldet.
- **Den Ort**, für den die Vorhersage gilt. Die Wetter-App speichert ihren Ort nur auf dem Gerät, deshalb muss er hier
  noch einmal angegeben werden.

## Einrichtung (einmalig, etwa 15 Minuten)

Der Workflow ist erst nach dem Zusammenführen in `main` unter „Actions“ zu sehen und läuft auch erst dann täglich.

### 1. Secrets anlegen

GitHub → Repository → Settings → Secrets and variables → Actions → „New repository secret“:

| Name | Inhalt |
|---|---|
| `SIGNAL_NUMMER` | die zweite Nummer im internationalen Format, z. B. `+4915112345678` |
| `SIGNAL_SCHLUESSEL` | ein langes Zufallspasswort, z. B. von einem Passwortmanager (40+ Zeichen). Damit werden die Signal-Schlüssel des Wetter-Kontos verschlüsselt gespeichert. Nicht mehr ändern, sonst muss neu registriert werden. |
| `WETTER_ORT` | Name in der Überschrift, z. B. `Leipzig` |
| `WETTER_LAT`, `WETTER_LON` | Breite und Länge mit Punkt, z. B. `51.3397` und `12.3731` (in Google/OpenStreetMap: Rechtsklick auf den Ort). Ohne diese beiden sucht der Workflow den Ort über seinen Namen. |

Das Repository ist öffentlich. Alles in Secrets bleibt geheim und erscheint in Protokollen als `***`. Darum stehen dort
auch Ort und Koordinaten.

Den Gruppennamen „Wetter“ kann man unter „Variables“ mit `WETTER_GRUPPE` ändern.

### 2. Nummer bei Signal anmelden

1. Im Browser <https://signalcaptchas.org/registration/generate.html> öffnen und das Captcha lösen.
2. Auf der Seite erscheint ein Link „Open Signal“. Mit Rechtsklick „Link-Adresse kopieren“ (beginnt mit
   `signalcaptcha://`).
3. Gleich danach, denn das Captcha läuft nach wenigen Minuten ab: Actions → „Wetter per Signal“ → „Run workflow“
   - aktion: **registrieren**
   - captcha: den kopierten Link einfügen
   - sprachanruf: anhaken bei einer Festnetznummer
4. Kurz darauf kommt die SMS bzw. der Anruf mit einem 6-stelligen Code.

### 3. Code bestätigen

„Run workflow“ → aktion: **bestaetigen**, code: der Code. Das Konto heißt danach „Wetter“ und hat das Symbol der
Wetter-App als Profilbild.

### 4. Zur Gruppe hinzufügen

1. Die zweite Nummer auf deinem Handy als Kontakt speichern, z. B. „Wetter“.
2. In Signal die Gruppe **Wetter** anlegen (oder die bestehende öffnen) und den Kontakt hinzufügen. Signal zeigt ihn
   eventuell als „eingeladen“ an.
3. „Run workflow“ → aktion: **gruppen**. Der Workflow nimmt die Einladung an und listet die Gruppen auf. Dort soll
   „Wetter – Mitglied“ stehen.
4. Testen: aktion **senden** schickt die Vorhersage sofort in die Gruppe.

Ab jetzt kommt die Nachricht jeden Abend um 19 Uhr.

## Bedienung

Actions → „Wetter per Signal“ → „Run workflow“:
- **vorschau**: zeigt den Text im Protokoll und legt das Diagramm unten auf der Seite des Laufs unter „Artifacts“
  zum Herunterladen ab. Sendet nichts und braucht kein Signal-Konto.
- **senden**: sendet sofort.
- **gruppen**: nimmt Einladungen an und listet die Gruppen auf.

Pausieren: Actions → „Wetter per Signal“ → „…“ → „Disable workflow“.

## Gut zu wissen

- **Uhrzeit**: GitHub startet geplante Läufe oft einige Minuten später. Der Workflow startet deshalb gegen 18:40 Uhr
  und wartet bis 19:00. Bei starkem Andrang bei GitHub kann es trotzdem später werden. Nach 22 Uhr wird für den Tag
  nichts mehr gesendet.
- **Zustand**: signal-cli speichert die Schlüssel des Kontos. Sie liegen mit `SIGNAL_SCHLUESSEL` verschlüsselt im
  Actions-Cache und werden nach jedem Lauf neu abgelegt. Nach 7 Tagen ohne Lauf löscht GitHub den Cache. Dann, oder
  wenn ein Lauf abstürzt, bevor er speichern konnte, muss man Schritt 2 und 3 wiederholen. Die Gruppe bleibt
  bestehen, eventuell muss das Konto neu eingeladen werden.
- **signal-cli** wird bei jedem Lauf in der neuesten Fassung geladen, weil Signal alte Versionen nach einigen Monaten
  ablehnt.
- **Nachrichten an das Wetter-Konto** werden abgeholt, aber weder gelesen noch beantwortet oder protokolliert.
- **Abschaltung nach 60 Tagen**: GitHub schaltet geplante Workflows in Repositories ohne Commits nach 60 Tagen ab.
  Der Workflow schaltet sich bei jedem Lauf selbst wieder ein, um das zu verhindern. Kommt trotzdem nichts mehr, unter
  Actions nachsehen und den Workflow wieder aktivieren.
- **Texte ändern**: Die Textbausteine stammen aus `wetter-android/.../DailyForecast.java` bzw. `wetter/app.js`.
  Ändert sich dort etwas, `tools/signal_wetter.py` nachziehen. Für das Diagramm gilt dasselbe mit
  `ChartImage.java` und `tools/signal_diagramm.py`.
