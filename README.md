# MyLittleFarm

Ein gemütliches Browser-Farmspiel für Kinder im lokalen Familiennetz. Mehrere Spieler teilen sich eine große, persistente Karte, besitzen jeweils einen eigenen Hof und können zu Fuß andere Höfe und den gemeinsamen Markt besuchen.

Der Prototyp ist für einen Mini-PC und iPads gedacht. Er verwendet **Node.js ohne externe npm-Pakete**, **Canvas 2D**, **HTML/CSS/JavaScript ohne Build-Schritt** und **Docker**. Es werden keine externen Grafiken, Schriften, CDNs oder Analysedienste geladen.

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

Portainer baut Images aus Git-Stacks nicht in allen Versionen zuverlässig. Deshalb wird das Image **zuerst separat** gebaut und danach vom Stack verwendet.

### 1. Image in Portainer bauen

Unter **Images → Build a new image** diese Werte eintragen:

| Feld | Wert |
|---|---|
| Name | `mylittlefarm:latest` |
| Build method | **URL** (in neueren Versionen die URL-Option unter **Upload**) |
| URL | `https://github.com/Ppm1990/mylittlefarm.git#main` |
| Dockerfile path | `Dockerfile` |

Die zur Portainer-Umgebung gehörende Node auswählen und **Build the image** wählen. Das öffentliche Repository wird dabei einschließlich `server/` und `public/` als Build-Kontext geladen. Für einen noch nicht gemergten PR kann hinter der URL statt `#main` der Branch oder Commit stehen, zum Beispiel `#vibe/farm-ausbau-5a4364`.

### 2. Stack mit dem lokalen Image starten

Unter **Stacks → Add stack → Repository** diese Werte verwenden:

| Feld | Wert |
|---|---|
| Repository URL | `https://github.com/Ppm1990/mylittlefarm.git` |
| Reference | `refs/heads/main` |
| Compose path | `docker-compose.yml` |

Die Reference muss **vollständig mit `refs/heads/`** eingetragen werden, nicht nur als `main`. **Pull latest image** beziehungsweise **Re-pull image** deaktivieren, damit Portainer das vorhandene lokale Image nicht erneut aus einer Registry laden will. Danach **Deploy the stack** wählen.

Für Updates zuerst unter **Images → Build a new image** das Image aus dem aktualisierten `#main` neu bauen und anschließend den Stack ohne Re-pull neu erstellen. Der Spielstand bleibt im Volume `mylittlefarm-data` erhalten.

Ohne Docker:

```bash
npm start
# Standard: http://127.0.0.1:3000
```

Für den Zugriff von anderen Geräten im LAN ohne Docker:

```bash
HOST=0.0.0.0 PORT=3000 npm start
```

## Was der Prototyp enthält

- eine zusammenhängende Karte mit 20 eigenen Farmparzellen, Wegen und einem zentralen Gemeinschaftsmarkt
- doppelt so große Höfe: **32 × 20 = 640 Rasterfelder pro Farm** statt bisher 20 × 16 = 320; die Gesamtkarte ist 220 × 100 Felder groß
- automatische Farmvergabe beim Beitritt; bis zu 20 Spieler können eigene Höfe erhalten
- persistente Spieler, Höfe, Objekte, Münzen, Inventare und Spielzeit in `data/world.json` beziehungsweise im Docker-Volume
- gemeinsame Spielerpositionen und Online-/Offline-Anzeige
- Laufen mit Touch-Joystick, WASD oder Pfeiltasten; Besuche ohne Teleporter
- Besuchsrechte: Auf fremden Höfen sind Füttern und Streicheln in Tiernähe erlaubt, aber kein Bauen, Verschieben, Ernten oder Verkaufen
- großes, einrastendes Platzierungsraster mit festen Footprints, grüner/roter Vorschau und Kollisionsprüfung auf Client und Server
- vier getrennte Katalog-Reiter für Tiere, Gebäude, Felder und Deko
- Bauernhaus, Scheune, Hühnerstall, Pferdestall, Schweinestall, Schafstall, Silo, Windmühle, Gewächshaus, Hofladen und Weide
- sieben Feldtypen: Karotten, Kartoffeln, Weizen, Kohl, Erdbeeren, Mais und Kürbisse – jeweils mit eigenem Saatgutpreis, Wachstumsdauer und Ertrag
- Zäune, Wege, Bäume, Obstbäume, Blumen, Brunnen, Bänke, Vogelscheuchen, Bienenstöcke, Teiche, Heuballen und Laternen
- eigene Canvas-Vektorgrafiken für Gelände, Gebäude, Tiere, Feldfrüchte, Marktstände, Bauern und Traktor; keine externen Bilddateien
- Hühner, Kühe, Schafe und Schweine mit Hunger, Durst, Zufriedenheit, Sauberkeit, Pflege und zeitlicher Produktion
- Eier, Milch, Wolle, Trüffel und alle sieben Feldfrüchte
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

Beim Start wird ein Spielstand der Version 1 automatisch auf Version 2 migriert: Parzellen und Objekte werden auf das größere Raster umgerechnet, Spielerpositionen angepasst und neue Produktkategorien mit Nullbestand ergänzt. Münzen, Inventare, Upgrades, Tiere, Felder und Sitzungen bleiben erhalten. Die migrierte Datei wird sofort gespeichert.

## Tests

```bash
npm test
```

Die Tests decken unter anderem Farmvergabe, Sitzungen, Raster und Kollisionen, Besuchsrechte, Tierproduktion, Inventarüberlauf, alle Feldfrüchte, die v1→v2-Migration, Marktpreise, Upgrades, Traktor, Persistenz, die HTTP-API und das Rendern aller Vektorgrafiken ab.

Zusätzliche Syntaxprüfungen:

```bash
npm run check
```

## Bewusste Grenzen dieses Prototyps

- Die lokale Version hat einfache Namens- und Token-Anmeldung, aber keine vollständige Internet-Identität, Rollenverwaltung oder Missbrauchsverhinderung. Für eine öffentliche Bereitstellung wären HTTPS, robuste Accounts, Rate-Limits, Moderation, Datenschutzprüfung und ein Sicherheitsreview nötig.
- Die Karte ist für eine Familie ausgelegt, nicht für einen großen öffentlichen Server.
- Die Welt besteht aus eigenen Canvas-Vektorgrafiken, die Oberfläche nutzt teilweise Emojis; ihre Darstellung kann je nach iPadOS-Version leicht variieren.
- Die Bewegung wird über kurze HTTP-Updates synchronisiert. Das ist für das lokale WLAN gedacht und bewusst einfacher als ein zusätzlicher WebSocket-Stack.
- Ein Service Worker für vollständiges Offline-Spielen ist nicht enthalten, weil die gemeinsame Welt und die Spieleraktionen einen Server benötigen. Das Web-App-Manifest ermöglicht das Ablegen auf dem Home-Bildschirm, sofern der verwendete Browser dies über HTTP im lokalen Netz erlaubt.

## Backlog

Weitere Wünsche und noch offene Ideen stehen in [BACKLOG.md](BACKLOG.md).

## Projektstruktur

```text
BACKLOG.md          Geplante Erweiterungen und offene Ideen
server/catalog.js   Weltgröße, Preise, Tiere, Gebäude, Felder und Upgrades
server/game.js      Serverseitige Spielregeln, Tick, Migration und Persistenz
server/server.js    HTTP-API und statische Dateiauslieferung
public/art.js       Eigene Canvas-Vektorgrafiken ohne externe Assets
public/game.js      Browser-Client ohne Build-Schritt
public/             Weiteres HTML, CSS und Web-App-Assets
test/               Node-Testrunner-Tests
Dockerfile          Container-Build
docker-compose.yml  Lokaler Start mit persistentem Volume
```
