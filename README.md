# MyLittleFarm

Ein gemütliches Browser-Farmspiel für Kinder im lokalen Familiennetz. Mehrere Spieler teilen sich eine große, persistente Karte, besitzen jeweils einen eigenen Hof und können zu Fuß andere Höfe und den gemeinsamen Markt besuchen.

Die erste Version ist als lokaler Prototyp für einen Mini-PC und iPads gedacht. Sie verwendet **Node.js ohne externe npm-Pakete**, **Canvas 2D**, **HTML/CSS/JavaScript ohne Build-Schritt** und **Docker**. Es werden keine externen Grafiken, Schriften, CDNs oder Analysedienste geladen.

## Schnellstart mit Docker

Voraussetzung: Docker mit Compose-Plugin.

```bash
docker compose up --build
```

Danach im Browser öffnen:

- auf dem Mini-PC: `http://localhost:3000`
- auf den iPads im selben WLAN: `http://IP-DES-MINI-PCS:3000`

Die IP-Adresse des Mini-PCs findet man je nach System in den Netzwerk- oder WLAN-Einstellungen. Die Ports und die Host-Bindung sind für das **eigene lokale Netzwerk** vorgesehen; diese Anleitung veröffentlicht den Server nicht im Internet.

## Deployment mit Portainer

Unter **Stacks → Add stack → Repository** diese Werte verwenden:

| Feld | Wert |
|---|---|
| Repository URL | `https://github.com/Ppm1990/mylittlefarm.git` |
| Reference | `refs/heads/main` |
| Compose path | `docker-compose.yml` |

Die Reference muss **vollständig mit `refs/heads/`** eingetragen werden, nicht nur als `main`. Danach **Deploy the stack** wählen. Für spätere Updates **Pull and redeploy** verwenden. Der Spielstand bleibt im Volume `mylittlefarm-data` erhalten.

Ohne Docker:

```bash
npm start
# Standard: http://127.0.0.1:3000
```

Für den Zugriff von anderen Geräten im LAN ohne Docker:

```bash
HOST=0.0.0.0 PORT=3000 npm start
```

## Was die erste Version enthält

- eine zusammenhängende Karte mit 20 eigenen Farmparzellen, Wegen und einem zentralen Gemeinschaftsmarkt
- automatische Farmvergabe beim Beitritt; bis zu 20 Spieler können eigene Höfe erhalten
- persistente Spieler, Höfe, Objekte, Münzen, Inventare und Spielzeit in `data/world.json` beziehungsweise im Docker-Volume
- gemeinsame Spielerpositionen und Online-/Offline-Anzeige
- Laufen mit Touch-Joystick, WASD oder Pfeiltasten; Besuche ohne Teleporter
- Besuchsrechte: Auf fremden Höfen sind Füttern und Streicheln in Tiernähe erlaubt, aber kein Bauen, Verschieben, Ernten oder Verkaufen
- großes, einrastendes Platzierungsraster mit festen Footprints, grüner/roter Vorschau und Kollisionsprüfung auf Client und Server
- Bauernhaus, Scheune, Hühnerstall, Weide, Gemüse- und Kürbisbeete, Zäune, Wege, Bäume, Blumen, Brunnen und Bänke
- Hühner, Kühe, Schafe und Schweine mit Hunger, Durst, Zufriedenheit, Sauberkeit, Pflege und zeitlicher Produktion
- Eier, Milch, Wolle, Trüffel, Karotten und Kürbisse
- Pflanzen, Gießen, Wachstum, Ernten und Jahreszeiten mit unterschiedlichem Wachstumsfaktor
- Korb mit Kapazität; Überlauf landet verlustfrei in der Scheune
- Schubkarre als Kapazitätserweiterung und kaufbarer Traktor mit Anhänger, höherer Kapazität und schnellerer Bewegung
- Markt nur in räumlicher Nähe; feste Verkaufspreise und Kassenbuch
- einfacher Modus mit großen Symbolen und Planer-Modus mit zusätzlichen Zahlen, Preisen und Kassenbuch
- Tierfakten, Lernhinweise, kurze Soundeffekte, Kartenübersicht und Emotes
- Speicherung der Sitzung im Browser, damit ein iPad nach dem Neuladen denselben Spieler weiterverwendet

## Steuerung

| Aktion | Touch | Tastatur |
|---|---|---|
| Laufen | Joystick unten links | WASD oder Pfeiltasten |
| Objekt ansehen/benutzen | Objekt antippen | Objekt mit der Maus anklicken |
| Bauen | 🏗️, Objekt wählen, grünes Feld antippen | B |
| Korb | 🧺 | I |
| Markt | 🏪 | M |
| Zoomen | Plus/Minus oder Pinch | Plus/Minus oder Mausrad |
| Abbrechen | × oder Bau-Modus beenden | Esc |

Zum Bauen muss sich die Spielfigur auf dem eigenen Hof befinden. Zum Pflegen, Ernten und Einsammeln muss sie nahe am jeweiligen Objekt sein. Verkaufen und Upgrades kaufen funktioniert nur am Markt.

## Spielidee und pädagogische Leitplanken

Die Kinder können Verantwortung für Tiere übernehmen, Ursache und Wirkung bei Pflege und Pflanzenwachstum beobachten, mit einem einfachen Budget planen und beim Besuch anderer Höfe Rücksicht üben. Der Planer-Modus bietet ältere Kinder zusätzlich ein Kassenbuch und konkrete Preise.

Es gibt bewusst:

- keine Werbung und keine Käufe mit echtem Geld
- keinen offenen Chat und keine öffentliche Spielerliste
- keinen Tierverlust, keine Strafen für Pausen und keinen Verlust von Ernten bei vollem Korb
- keine schwankenden Marktpreise und kein Tragelimit, das den Spielspaß blockiert
- keine Ranglisten oder zeitlichen Pflichtaufgaben

## Spielstand und Backup

Ohne Docker liegt der Spielstand standardmäßig unter `data/world.json`. Mit Docker liegt er im Volume `mylittlefarm-data` unter `/data/world.json`.

Vor einem Update oder einer Migration sollte der Container gestoppt und das Volume gesichert werden. Die Datei wird atomar über eine temporäre Datei ersetzt. Sie enthält auch die lokalen Sitzungstoken; deshalb sollte sie nicht öffentlich geteilt werden.

## Tests

```bash
npm test
```

Die Tests decken unter anderem Farmvergabe, Sitzungen, Raster und Kollisionen, Besuchsrechte, Tierproduktion, Inventarüberlauf, Pflanzenwachstum, Marktpreise, Upgrades, Traktor, Persistenz und die HTTP-API ab.

Zusätzliche Syntaxprüfungen:

```bash
node --check server/catalog.js
node --check server/game.js
node --check server/server.js
node --check public/game.js
```

## Bewusste Grenzen dieses Prototyps

- Die lokale Version hat einfache Namens- und Token-Anmeldung, aber keine vollständige Internet-Identität, Rollenverwaltung oder Missbrauchsverhinderung. Für eine öffentliche Bereitstellung wären HTTPS, robuste Accounts, Rate-Limits, Moderation, Datenschutzprüfung und ein Sicherheitsreview nötig.
- Die Karte ist für eine Familie ausgelegt, nicht für einen großen öffentlichen Server.
- Die Grafik besteht aus Canvas-Vektorformen und Emojis; ihre Darstellung kann je nach iPadOS-Version leicht variieren.
- Die Bewegung wird über kurze HTTP-Updates synchronisiert. Das ist für das lokale WLAN gedacht und bewusst einfacher als ein zusätzlicher WebSocket-Stack.
- Ein Service Worker für vollständiges Offline-Spielen ist nicht enthalten, weil die gemeinsame Welt und die Spieleraktionen einen Server benötigen. Das Web-App-Manifest ermöglicht das Ablegen auf dem Home-Bildschirm, sofern der verwendete Browser dies über HTTP im lokalen Netz erlaubt.

## Projektstruktur

```text
server/catalog.js   Weltgröße, Preise, Tiere, Gebäude und Upgrades
server/game.js      Serverseitige Spielregeln, Tick und Persistenz
server/server.js    HTTP-API und statische Dateiauslieferung
public/             Browser-Client ohne Build-Schritt
test/               Node-Testrunner-Tests
Dockerfile          Container-Build
docker-compose.yml  Lokaler Start mit persistentem Volume
```
