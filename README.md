# HDHomeRun for Gladys Assistant

A [Gladys Assistant](https://gladysassistant.com) integration for the
[HDHomeRun](https://www.silicondust.com) network TV tuners by SiliconDust
(CONNECT, EXTEND, PRIME, FLEX, CONNECT 4K, SERVIO, SCRIBE…), over their local
HTTP API.

- One device per box: reachable, tuners in use, tuner count, channels of the
  lineup, firmware version, firmware update available.
- One device per tuner: in use, channel played, client address, signal
  strength, signal quality, symbol quality.
- Automatic discovery of the boxes on the LAN (UDP 65001, broadcast by the
  Gladys core for the sandboxed container), or typed addresses.
- Scene triggers: a tuner starts playing, every tuner is in use, a channel scan
  finishes. Scene actions: tuners in use (with a sentence), stream link of a
  channel, start a channel scan (behind an option: it stops the TV).
- A dashboard widget: the tuners of a box, free or busy, with channel, client
  and signal.

Developed without the hardware: feedback welcome on
[the issues](https://github.com/guim31/gladys-hdhomerun/issues). The tests run
against a simulated ATSC box (2 tuners) and DVB-T box (4 tuners) built from the
SiliconDust documentation.

## Requirements

- Gladys Assistant 5.2.0 or later (mediated network discovery).
- An HDHomeRun of the 4th generation or later, firmware 2018 or later (the
  legacy HDHR3 and older have no HTTP API).
- The box on the same local network as Gladys. No account, no cloud.

## Installation

In Gladys: **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-hdhomerun`. Then follow the
[documentation](docs/en.md) ([français](docs/fr.md), [Deutsch](docs/de.md),
[español](docs/es.md)).

## How it works

The container reads `/discover.json`, `/status.json` and `/lineup_status.json`
of each box at the chosen interval (10, 30 or 60 s), `/lineup.json` every 30
minutes and after a channel scan. The states are published when they change
(and every 12 hours otherwise). The devices are tied to the DeviceID of the
box: a new IP address keeps them. The box's `DeviceAuth` token is never kept
nor logged.

## Limits

- Read only, apart from the channel scan: no tuning, no recording.
- The client of a tuner is an IP address.
- Boxes on another subnet need their address typed.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

See [CLAUDE.md](CLAUDE.md) for the project rules and the notes on the
HDHomeRun API.

## Credits

- The discovery protocol follows
  [libhdhomerun](https://github.com/Silicondust/libhdhomerun) by SiliconDust
  (LGPL-2.1); the HTTP API its
  [documentation](https://info.hdhomerun.com/info/http_api).
- The HDHomeRun logo on the cover: SiliconDust's official logo, from
  [silicondust.com](https://www.silicondust.com/img/hdhomerun-logo.png).
- Built from the official
  [Gladys integration template](https://github.com/GladysAssistant/integration-template-js)
  and on the architecture of
  [gladys-tvheadend](https://github.com/guim31/gladys-tvheadend).

Not affiliated with SiliconDust. HDHomeRun is a trademark of SiliconDust USA
Inc.

## License

Apache-2.0, see [LICENSE](LICENSE).
