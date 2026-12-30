# Blocky

Schiebepuzzle mit bunten Klötzen für den Browser. Ohne Werbung, ohne Zeitlimit, ohne Anmeldung.

**[Jetzt spielen](https://kapilz82.github.io/blocky/)**

## Spielen

Schiebe jeden Klotz durch das Tor mit derselben Farbe. Ist der Weg frei, reicht Antippen.

| Stufe | Level | Feld |
|---|---|---|
| Leicht | 100 | 4×6 bis 4×7 |
| Mittel | 100 | 5×7 bis 5×8 |
| Schwer | 1000 | 6×8 bis 6×9 |
| Ultra | 200 | 6×9 bis 6×10 |

Stufe und Level wählst du im Menü ☰. **Weiter** springt jederzeit zum nächsten Level, **Tipp** macht den nächsten Zug. Im Querformat liegt das Feld quer.

**Besondere Klötze und Hindernisse**

- **Regenbogen:** passt durch jedes Tor.
- **Pfeil:** fährt nur in Pfeilrichtung.
- **Schatz:** bringt 3 Münzen.
- **Anker, Seerosen, Schlösser:** sperren einen Klotz oder ein Tor. Die Zahl zeigt, wie viele Klötze vorher noch hinausmüssen.

**Münzen und Joker**

- Gelöste Level bringen je nach Stufe 2, 4, 7 oder 15 Münzen, beim Wiederholen 1.
- **Knaller** (40) entfernt einen Klotz.
- **Farbtopf** (25) färbt einen Klotz um. Er bietet nur Farben an, mit denen das Level lösbar bleibt.
- Beide Joker senken die Zahlen auf allen Sperren um 1.

**Aufs iPad:** Seite in Safari öffnen, dann Teilen → Zum Home-Bildschirm. Der Spielstand bleibt auf dem Gerät.

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Oberfläche, Grafik, Animationen |
| `logic.js` | Spielregeln und Löser, genutzt von Spiel und Generator |
| `levels.js` | die 1400 Level, erzeugt von `gen.js` |
| `gen.js` | Level erzeugen und prüfen |
| `netlify.toml` | Einstellung für Netlify |

## Entwickeln

Reines HTML und JavaScript, ohne Abhängigkeiten. Zum Starten `index.html` öffnen.

```
node gen.js         # Level neu erzeugen (etwa 5 Minuten auf 16 Kernen)
node gen.js check   # alle Level prüfen (etwa 1 Minute)
```

`check` spielt jedes Level Zug für Zug durch und sucht Doppelungen, auch gespiegelt, gedreht oder umgefärbt. Level nur über `gen.js` ändern: Größe, Anzahl und Schwierigkeit stehen dort in `TIERS`.

## Veröffentlichen

Es gibt keinen Bauschritt. GitHub Pages und Netlify liefern den Branch `main` direkt aus, jeder Push aktualisiert die Seite. In Netlify das Feld „Build command“ leer lassen.
