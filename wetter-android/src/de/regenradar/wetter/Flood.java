package de.regenradar.wetter;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Amtliche Hochwasserwarnungen der Bundesländer (Länderübergreifendes Hochwasserportal, LHP) – der DWD gibt sie nicht heraus,
 * sie fehlen daher bei Bright Sky. Quelle ist die Schnittstelle der Warn-App NINA (BBK): Übersicht je Landkreis, dazu je
 * Warnung Text und Gebiet. Ausgabe im Format der Bright-Sky-Warnungen, für App (/hochwasser/…), Meldungen und Widgets.
 */
final class Flood {
    private static final String API = "https://warnung.bund.de/api31";
    static final String EVENT = "HOCHWASSER";

    private Flood() { }

    /** Kreisschlüssel (5 Stellen) aus der Antwort von Bright Sky /alerts: Warnzelle 809572132 → 09572; null = unbekannt. */
    static String district(JSONObject alerts) {
        JSONObject loc = alerts.optJSONObject("location");
        String cell = loc != null ? loc.optString("warn_cell_id") : "";
        return cell.matches("\\d{9}") ? cell.substring(1, 6) : null;
    }

    /** DWD-Warnungen und Hochwasser am Ort (Hochwasser zuerst). Ist nur das Hochwasser nicht abrufbar, die DWD-Warnungen allein. */
    static JSONArray withDwd(double lat, double lon) throws Exception {
        JSONObject dwd = BrightSky.alertsWithPlace(lat, lon);
        JSONArray out = new JSONArray();
        try { out = alerts(district(dwd), lat, lon); } catch (Exception ignored) { }
        JSONArray list = dwd.getJSONArray("alerts");
        for (int i = 0; i < list.length(); i++) out.put(list.get(i));
        return out;
    }

    /** Gültige Hochwasserwarnungen, deren Gebiet den Ort enthält. */
    static JSONArray alerts(String district, double lat, double lon) throws Exception {
        JSONArray out = new JSONArray();
        if (district == null) return out;
        JSONArray list = new JSONArray(BrightSky.getText(API + "/dashboard/" + district + "0000000.json"));
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length(); i++) {
            JSONObject w = list.getJSONObject(i);
            String id = w.optString("id");
            if (!id.matches("lhp\\.[A-Za-z0-9._-]+") || expired(w, now)) continue;
            // Der Kreis kann mehrere Warnungen haben (auch solche, die ihn nur am Rand berühren): Gebiet prüfen.
            // Ist es nicht abrufbar, gilt die Warnung – lieber eine zu viel als eine zu wenig.
            JSONObject geo = null;
            try { geo = BrightSky.getJSON(API + "/warnings/" + id + ".geojson"); } catch (Exception ignored) { }
            if (geo != null && !covers(geo, lat, lon)) continue;
            JSONObject a = convert(id, BrightSky.getJSON(API + "/warnings/" + id + ".json"), now);
            if (a != null) out.put(a);
        }
        return out;
    }

    private static boolean expired(JSONObject o, long now) {
        try { return !o.isNull("expires") && BrightSky.parseIso(o.getString("expires")) <= now; } catch (Exception e) { return false; }
    }

    /** CAP-Warnung → Felder wie bei Bright Sky; null = aufgehoben, abgelaufen oder Test. */
    static JSONObject convert(String id, JSONObject cap, long now) throws JSONException {
        if (!"Actual".equals(cap.optString("status")) || "Cancel".equals(cap.optString("msgType"))) return null;
        JSONArray infos = cap.getJSONArray("info");
        JSONObject info = infos.getJSONObject(0);
        for (int i = 0; i < infos.length(); i++)
            if (infos.getJSONObject(i).optString("language").toLowerCase(Locale.ROOT).startsWith("de")) { info = infos.getJSONObject(i); break; }
        if (expired(info, now)) return null;
        // Vorwarnungen haben keine Stufe („Unknown“): als niedrigste Stufe einordnen, aber eigens kennzeichnen
        String sev = info.optString("severity").toLowerCase(Locale.ROOT);
        boolean rated = sev.matches("minor|moderate|severe|extreme");
        JSONObject a = new JSONObject();
        // Stufe in der Kennung: Verschärft sich eine Warnung unter gleicher Nummer, wird sie erneut gemeldet
        a.put("alert_id", id + (rated ? "-" + sev : "")).put("flood", true).put("rated", rated).put("severity", rated ? sev : "minor");
        a.put("event_de", EVENT).put("headline_de", text(info, "headline").isEmpty() ? "Hochwasserwarnung" : text(info, "headline"));
        a.put("description_de", text(info, "description")).put("instruction_de", text(info, "instruction"));
        a.put("onset", info.isNull("onset") ? info.opt("effective") : info.opt("onset")).put("expires", info.opt("expires"));
        a.put("sender", text(info, "senderName")).put("web", text(info, "web"));
        JSONArray area = info.optJSONArray("area");
        a.put("area", area != null && area.length() > 0 ? text(area.getJSONObject(0), "areaDesc") : "");
        return a;
    }

    /** Text ohne HTML: <br/> → Zeilenumbruch. */
    private static String text(JSONObject o, String key) {
        if (o.isNull(key)) return "";
        return o.optString(key).replaceAll("(?i)<br\\s*/?>", "\n").replaceAll("</?[A-Za-z][^>]*>", "")
            .replace("&nbsp;", " ").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&amp;", "&").trim();
    }

    /** Liegt der Ort in einem der Gebiete? GeoJSON (Länge, Breite), Löcher über die gerade/ungerade-Regel. */
    static boolean covers(JSONObject geo, double lat, double lon) throws JSONException {
        JSONArray fs = geo.getJSONArray("features");
        for (int i = 0; i < fs.length(); i++) {
            JSONObject g = fs.getJSONObject(i).optJSONObject("geometry");
            if (g == null) continue;
            JSONArray polys = g.getJSONArray("coordinates");
            if ("Polygon".equals(g.optString("type"))) polys = new JSONArray().put(polys);
            for (int k = 0; k < polys.length(); k++) {
                boolean in = false;
                JSONArray rings = polys.getJSONArray(k);
                for (int r = 0; r < rings.length(); r++) in ^= inside(rings.getJSONArray(r), lat, lon);
                if (in) return true;
            }
        }
        return false;
    }

    private static boolean inside(JSONArray ring, double lat, double lon) throws JSONException {
        boolean in = false;
        for (int i = 0, j = ring.length() - 1; i < ring.length(); j = i++) {
            double xi = ring.getJSONArray(i).getDouble(0), yi = ring.getJSONArray(i).getDouble(1);
            double xj = ring.getJSONArray(j).getDouble(0), yj = ring.getJSONArray(j).getDouble(1);
            if ((yi > lat) != (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) in = !in;
        }
        return in;
    }
}
