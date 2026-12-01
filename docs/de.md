# HDHomeRun

Die Netzwerk-TV-Tuner [HDHomeRun](https://www.silicondust.com) von SiliconDust
empfangen Fernsehen (DVB-T/T2, DVB-C, ATSC, ATSC 3.0) und streamen es in deinem
Netzwerk an TV-Apps, Plex, Emby, Jellyfin, Kodi oder Channels. Diese
Integration bringt deine Boxen in Gladys: welche Tuner belegt sind, welchen
Sender jeder für welches Gerät spielt, das Signal, die Senderliste, ein
angebotenes Firmware-Update und Szenen, die auf einen startenden Tuner oder
auf den letzten belegten freien Tuner reagieren.

Ohne die Hardware entwickelt: Rückmeldungen sind willkommen in
[den Issues](https://github.com/guim31/gladys-hdhomerun/issues). Getestet
wurde gegen eine simulierte Box nach der Dokumentation von SiliconDust (ein
ATSC-Modell mit 2 Tunern und ein DVB-T-Modell mit 4), in einem Container mit den
Einschränkungen der Gladys-Sandbox, ohne echtes Gladys.

## Was du brauchst

- Gladys Assistant 5.2.0 oder neuer.
- Ein HDHomeRun der 4. Generation oder neuer (CONNECT, EXTEND, PRIME, FLEX,
  CONNECT 4K, SERVIO, SCRIBE…) mit einer Firmware von 2018 oder neuer. Ältere
  Modelle (HDHR3 und davor) haben keine HTTP-API und werden nicht unterstützt.
- Box und Gladys im selben lokalen Netzwerk. Nichts geht ins Internet: Die
  Integration liest die lokale API der Box (Port 80), ohne Konto.

## Erste Schritte

### 1. Die Integration installieren

In Gladys **Integrationen → Von GitHub installieren**, dann die Adresse
`https://github.com/guim31/gladys-hdhomerun`. Der Installationsbildschirm zeigt
die Berechtigung für die Suche (UDP-Port 65001): Gladys sendet die
HDHomeRun-Anfrage für die Integration in dein Netzwerk.

### 2. Konfigurieren

- **Automatische Suche**: standardmäßig an, die Boxen werden von selbst
  gefunden.
- **Adressen (optional)**: die IP-Adresse jeder Box, durch Kommas getrennt,
  falls die Suche sie nicht findet (anderes Subnetz, VLAN). Gib der Box zur
  Sicherheit eine feste Adresse in deinem Router.
- **Aktualisierungsintervall**: 10 Sekunden, 30 Sekunden (Standard) oder 1
  Minute.
- **Sendersuchläufe erlauben**: standardmäßig aus. Ein Suchlauf unterbricht
  das Fernsehen auf allen Tunern für ein paar Minuten.
- **Sprache der Namen**: die Sprache der Funktionsnamen (beim Hinzufügen
  festgelegt) und der Szenenergebnisse.

Die Schaltfläche **Boxen suchen** startet eine Suche und sagt, was jede Box
gerade tut.

### 3. Die Geräte hinzufügen

Im Tab **Entdecken** erscheinen jede Box und jeder ihrer Tuner. Füge die
gewünschten hinzu.

## Die Geräte

Jede Box:

| Funktion                  | Wert                                     |
| ------------------------- | ---------------------------------------- |
| Erreichbar                | die Box antwortet                        |
| Belegte Tuner             | gerade belegte Tuner                     |
| Tuner                     | Tuner der Box                            |
| Sender                    | Sender der Senderliste                   |
| Firmware-Update verfügbar | SiliconDust bietet eine neue Firmware an |
| Firmware                  | Firmware-Version                         |

Jeder Tuner:

| Funktion       | Wert                                            |
| -------------- | ----------------------------------------------- |
| Belegt         | der Tuner spielt einen Sender                   |
| Sender         | Nummer und Name, `—` wenn frei                  |
| Client         | Adresse des zuschauenden Geräts, `—` wenn frei  |
| Signalstärke   | in Prozent, 0 wenn frei                         |
| Signalqualität | in Prozent (Signal-Rausch-Abstand), 0 wenn frei |
| Symbolqualität | in Prozent (korrigierte Fehler), 0 wenn frei    |

Die Geräte behalten ihren Verlauf, wenn die Box die Adresse wechselt, denn
sie hängen an ihrer DeviceID, die unter der Box aufgedruckt ist.

## Dashboard

Das Widget **HDHomeRun-Tuner** zeigt eine Box (ihren Namen in Gladys), die
belegten Tuner und die Sender, dann eine Zeile pro Tuner: frei, oder Sender,
Client und Signal. Zwei Einstellungen blenden die Kacheln und das Signal aus.
Während eines Sendersuchlaufs ersetzt der Fortschritt die Zusammenfassung.

## Szenen

### Auslöser

- **Ein Tuner beginnt zu spielen**: Ein freier Tuner beginnt, einen Sender zu
  spielen. Filter: die Box (wähle die Box, keinen Tuner). Weitergegebene Informationen: die Box, die
  Tunernummer, der Sender, die Client-Adresse.
- **Alle Tuner sind belegt**: Der letzte freie Tuner einer Box wird belegt.
  Keine weitere Aufnahme und kein weiteres Fernsehen möglich, bis einer frei
  wird.
- **Ein Sendersuchlauf endet**: mit der Zahl der gefundenen Sender.

### Aktionen

- **Belegte Tuner**: belegte und freie Tuner, gespielte Sender und ein fertiger
  Satz („1 von 2 Tunern belegt, 2 Das Erste HD“).
- **Stream-Link eines Senders**: der HTTP-Link eines Senders (seine Nummer,
  etwa `2`, oder sein Name), für einen Player oder eine Nachricht.
  Verschlüsselte Sender (DRM) haben keinen Link.
- **Sendersuchlauf starten**: nur wenn die Option **Sendersuchläufe erlauben**
  an ist.

Das Feld **HDHomeRun** der Aktionen kann bei einer einzigen Box leer bleiben.

### Szenen-Ideen

- **Alle Tuner sind belegt** → eine Benachrichtigung: „Die Aufnahme um 21 Uhr
  wird scheitern, das HDHomeRun ist voll“.
- **Ein Tuner beginnt zu spielen** mit dem Client des Kinderfernsehers, nach 21
  Uhr → eine Nachricht an die Eltern.
- Nach einem Senderwechsel, am 1. des Monats um 4 Uhr: **Belegte Tuner**, dann
  **Sendersuchlauf starten**, wenn kein Tuner belegt ist.

## Fehlerbehebung

- **Kein HDHomeRun gefunden**: Prüfe, ob Box und Gladys im selben Netzwerk
  sind, und gib dann ihre Adresse ein (in der HDHomeRun-App oder in deinem
  Router zu sehen). Die Schaltfläche **Boxen suchen** sagt, welche Adresse
  antwortet.
- **Kein HDHomeRun unter dieser Adresse (oder ein altes Modell)**: Die Adresse
  antwortet, aber nicht wie ein HDHomeRun der 4. Generation oder neuer.
- **Tuner unbekannt: Aktualisiere die Firmware**: Die Box hat kein
  `status.json`; das Firmware-Update (in der HDHomeRun-App) bringt es mit.
- **Die Box lehnt einen Suchlauf ab**: Eine Aufnahme oder ein DVR hält die
  Tuner, oder die Quelle ist nicht eingestellt: Starte den Suchlauf einmal in
  der HDHomeRun-App.

## Grenzen

- Keine Steuerung des Fernsehens: Die Integration liest die Boxen und startet
  Suchläufe, sie stellt keinen Sender ein und nimmt nicht auf (nutze HDHomeRun
  DVR, Plex oder Channels).
- Der Client ist eine IP-Adresse, die Box kennt den Gerätenamen nicht.
- Das Signal eines freien Tuners wird nicht gemessen: Es wird 0 veröffentlicht.
- Solange eine Box nicht antwortet, behalten ihre Tuner die letzten Werte (ihr
  Symbol zeigt „nicht erreichbar“).
- Höchstens eine Suche alle 5 Minuten, solange eine Box fehlt, und bei
  **Suchen** im Tab „Entdecken“.

Nicht mit SiliconDust verbunden. HDHomeRun ist eine Marke von SiliconDust USA
Inc.
