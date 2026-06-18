# derStandard Liveticker Delay

Eine Chrome-Erweiterung (Manifest V3), die die Einträge im
[derStandard](https://www.derstandard.at)-Liveticker zeitversetzt anzeigt –
damit der Textticker nicht dem TV-Bild vorauseilt. Zusätzlich blendet sie
Spoiler aus: Tab-Titel, Schlagzeile und die Spielstand-Anzeige.

> Inoffizielles, privates Projekt. Steht in keiner Verbindung zu derStandard.

## Screenshots

| Liveticker mit aktiver Erweiterung | Einstellungen (Popup) |
| --- | --- |
| ![Liveticker mit aktiver Erweiterung](screenshots/screenshot1.png) | ![Einstellungen im Popup](screenshots/screenshot2.png) |

## Was sie macht

- **Verzögerung** – jeder neue Ticker-Eintrag wird einstellbar (0–120 s)
  zurückgehalten, sodass du ihn erst dann liest, wenn er auch im TV passiert.
- **Countdown** – statt des zurückgehaltenen Eintrags erscheint optional ein
  kleiner Countdown-Balken: er verrät nur, *dass* etwas kommt, nicht *was*.
- **Spoiler-Schutz**
  - Tab-Titel einfrieren (kein Spielstand im Browser-Tab)
  - Schlagzeile (`<h1>`) durch einen neutralen Text ersetzen
  - Spielstand-Box ausblenden (funktioniert auch bei mehreren Spielen)
- **Spielende-Erkennung** – auf Wunsch wird nur während des laufenden Spiels
  verzögert; nach dem Schlusspfiff werden alle Einträge sofort angezeigt.
- **Status-Anzeige** – kleine Box auf der Seite mit Status, Spielphase, Anzahl
  gepufferter Einträge und „Jetzt anzeigen“-Knopf.

Alle Optionen lassen sich im Popup der Erweiterung ein- und ausschalten.

## Installation

Die Erweiterung läuft auf den Liveticker-Seiten von
`www.derstandard.at` und `www.derstandard.de`
(`/jetzt/livebericht/*`).

### Aus dem Quellcode (Entwicklermodus)

1. Dieses Repository herunterladen oder klonen.
2. In Chrome `chrome://extensions` öffnen und den **Entwicklermodus** aktivieren.
3. **„Entpackte Erweiterung laden“** klicken und diesen Ordner auswählen.
4. Eine Liveticker-Seite öffnen – das Popup-Symbol in der Toolbar steuert alles.

## Bedienung

Über das Toolbar-Popup:

- **Aktiviert** – schaltet die gesamte Verzögerung ein/aus.
- **Verzögerung** – Sekunden, um die jeder Eintrag zurückgehalten wird. Auf den
  Vorsprung des Tickers gegenüber deinem TV-Bild einstellen.
- Schalter für Tab-Titel, Überschrift, Spielstand-Box, Countdown,
  „nur während des Spiels“ und die Seiten-Anzeige.
- **Jetzt alle anzeigen** – leert den Puffer sofort.

## Lizenz

MIT
