// -----------------------------------------------------------------------------
// In-memory HDHomeRun boxes, answering like the documented HTTP API of
// SiliconDust (test/fixtures/hdhomerun: an ATSC CONNECT DUO with 2 tuners and
// a DVB-T CONNECT QUATTRO with 4) and the discovery protocol on UDP 65001
// (the replies the core relays). Used by the tests through the `request`
// seam, and served over real HTTP by scripts/serve-fake-box.js for the Docker
// check. No hardware was available: see the README.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { PACKET_TYPES, TAGS, encodePacket } from '../../src/hdhomerun/discovery.js';

const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/hdhomerun/${name}.json`, import.meta.url), 'utf8'));

const clone = (value) => JSON.parse(JSON.stringify(value));

export const MODELS = {
  atsc: 'atsc-duo',
  dvb: 'dvb-quattro',
};

export const ATSC_HOST = '192.0.2.20';
export const DVB_HOST = '192.0.2.21';

export class FakeBox {
  constructor(model, host) {
    const name = MODELS[model] ?? model;
    this.host = host;
    this.discover = fixture(`${name}.discover`);
    this.discover.BaseURL = `http://${host}:80`;
    this.discover.LineupURL = `http://${host}:80/lineup.json`;
    this.lineup = fixture(`${name}.lineup`).map((entry) =>
      entry.URL ? { ...entry, URL: entry.URL.replace(/\/\/[^:/]+/, `//${host}`) } : entry,
    );
    this.status = fixture(`${name}.status`);
    this.lineupStatus = fixture(`${name}.lineup_status`);
    this.online = true;
    this.hasStatus = true;
    this.scans = [];
  }

  get deviceId() {
    return this.discover.DeviceID;
  }

  /** Tuner `index` plays a channel of the lineup for `client`, or stops (null). */
  play(index, number, client = '192.0.2.60') {
    const channel = number === null ? null : this.lineup.find((c) => c.GuideNumber === number);
    this.status[index] = channel
      ? {
          Resource: `tuner${index}`,
          VctNumber: channel.GuideNumber,
          VctName: channel.GuideName,
          Frequency: 570000000,
          SignalStrengthPercent: 85,
          SignalQualityPercent: 97,
          SymbolQualityPercent: 100,
          TargetIP: client,
          NetworkRate: 9000000,
        }
      : { Resource: `tuner${index}` };
  }

  /** The end of a channel scan: `count` channels found. */
  finishScan(count = this.lineup.length) {
    this.lineup = this.lineup.slice(0, count);
    this.lineupStatus = { ...this.lineupStatus, ScanInProgress: 0, ScanPossible: 1 };
    delete this.lineupStatus.Progress;
    delete this.lineupStatus.Found;
  }

  /** One HTTP request; `{ status, body }`. */
  answer(method, path) {
    const json = (value) => ({ status: 200, body: JSON.stringify(value) });
    const [route, search] = path.split('?');
    if (method === 'GET' && route === '/discover.json') {
      return json(this.discover);
    }
    if (method === 'GET' && route === '/lineup.json') {
      return json(this.lineup);
    }
    if (method === 'GET' && route === '/lineup_status.json') {
      return json(this.lineupStatus);
    }
    if (method === 'GET' && route === '/status.json' && this.hasStatus) {
      return json(this.status);
    }
    if (method === 'POST' && route === '/lineup.post') {
      const query = new URLSearchParams(search ?? '');
      if (query.get('scan') === 'start') {
        this.scans.push(query.get('source'));
        this.lineupStatus = { ScanInProgress: 1, Progress: 0, Found: 0 };
        this.status = this.status.map((_, index) => ({ Resource: `tuner${index}` }));
        return { status: 200, body: '' };
      }
      return { status: 400, body: 'bad request' };
    }
    return { status: 404, body: 'Not Found' };
  }

  /** The discovery reply this box sends to a request (base64, as the core relays it). */
  discoveryReply() {
    const uint32 = (value) => {
      const buffer = Buffer.alloc(4);
      buffer.writeUInt32BE(value);
      return buffer;
    };
    return {
      source_ip: this.host,
      source_port: 65001,
      payload_base64: encodePacket(PACKET_TYPES.DISCOVER_REPLY, [
        [TAGS.DEVICE_TYPE, uint32(1)],
        [TAGS.DEVICE_ID, uint32(Number.parseInt(this.deviceId, 16))],
        [TAGS.TUNER_COUNT, Buffer.from([this.discover.TunerCount])],
        [TAGS.BASE_URL, Buffer.from(this.discover.BaseURL, 'latin1')],
        [TAGS.LINEUP_URL, Buffer.from(this.discover.LineupURL, 'latin1')],
      ]).toString('base64'),
    };
  }
}

/** A LAN of boxes, by host; `request` is the client's HTTP seam. */
export class FakeLan {
  constructor(boxes = []) {
    this.boxes = new Map(boxes.map((box) => [box.host, box]));
    this.requests = [];
    this.request = async ({ method = 'GET', url }) => {
      const parsed = new URL(url);
      this.requests.push(`${method} ${parsed.host}${parsed.pathname}${parsed.search}`);
      const box = this.boxes.get(parsed.host);
      if (!box || !box.online) {
        const err = new TypeError('fetch failed');
        err.cause = { code: 'ECONNREFUSED' };
        throw err;
      }
      return clone(box.answer(method, `${parsed.pathname}${parsed.search}`));
    };
  }

  box(host) {
    return this.boxes.get(host);
  }

  /** What the core relays for an udp-active-broadcast scan. */
  replies() {
    return [...this.boxes.values()].filter((box) => box.online).map((box) => box.discoveryReply());
  }
}

export const defaultLan = () =>
  new FakeLan([new FakeBox('atsc', ATSC_HOST), new FakeBox('dvb', DVB_HOST)]);
