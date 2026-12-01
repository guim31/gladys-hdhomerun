// -----------------------------------------------------------------------------
// HTTP client of one HDHomeRun tuner box (SiliconDust's documented local API,
// https://info.hdhomerun.com/info/http_api, firmware of the gen-4 boxes and
// later: CONNECT, EXTEND, PRIME, FLEX, CONNECT 4K, SERVIO, SCRIBE…):
//
//   GET  /discover.json         FriendlyName, ModelNumber, FirmwareName,
//                               FirmwareVersion, DeviceID, TunerCount,
//                               UpgradeAvailable (only when one is), DeviceAuth
//   GET  /lineup.json           the channel lineup: GuideNumber, GuideName, URL…
//   GET  /lineup_status.json    ScanInProgress, Progress, Found, ScanPossible,
//                               Source, SourceList
//   GET  /status.json           one entry per resource: an idle tuner is
//                               `{ "Resource": "tuner0" }`, a busy one adds
//                               VctNumber, VctName, Frequency, the signal
//                               percents and TargetIP (the client)
//   POST /lineup.post?scan=start[&source=Antenna]   a new channel scan
//
// No authentication: the API is open on the LAN. `DeviceAuth` (a token for
// the SiliconDust cloud guide) is never kept nor logged.
// -----------------------------------------------------------------------------

export const ERROR_KINDS = Object.freeze({
  UNREACHABLE: 'unreachable', // no answer: off, wrong address, firewall
  NOT_HDHOMERUN: 'not_hdhomerun', // something answers, not an HDHomeRun
  HTTP: 'http', // any other HTTP error
});

export class HdhomerunError extends Error {
  /**
   * @param {string} kind one of ERROR_KINDS
   * @param {string} message English, for the logs
   * @param {object} [extra] { status }
   */
  constructor(kind, message, extra = {}) {
    super(message);
    this.name = 'HdhomerunError';
    this.kind = kind;
    Object.assign(this, extra);
  }
}

// A lineup of 1 000 channels is about 200 KB.
export const MAX_BODY_BYTES = 2 * 1024 * 1024;
export const TIMEOUT_MS = 5_000;

/**
 * The one function that talks to the network (fetch). The tests replace it
 * with an in-memory box (test/helpers/fakeHdhomerun.js).
 * @returns {Promise<{ status: number, body: string }>}
 */
export async function httpRequest({ method = 'GET', url, timeoutMs = TIMEOUT_MS }) {
  const response = await fetch(url, {
    method,
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) {
    await response.body?.cancel();
    throw new Error('Response too large');
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_BODY_BYTES) {
    throw new Error('Response too large');
  }
  return { status: response.status, body: bytes.toString('utf8') };
}

const clean = (value, max = 100) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/\s+/g, ' ').trim().slice(0, max)
    : '';

/** A percent 0–100, null when absent. */
const percent = (value) => {
  const number = Number(value);
  return value !== undefined && value !== null && Number.isFinite(number)
    ? Math.min(100, Math.max(0, Math.round(number)))
    : null;
};

const DEVICE_ID = /^[0-9A-F]{8}$/;

/**
 * `/discover.json`, normalized; throws NOT_HDHOMERUN without a device id.
 * @returns {{ deviceId: string, name: string, model: string, firmwareName: string,
 *   firmware: string, tunerCount: number, upgrade: string|null }}
 */
export function normalizeDiscover(raw) {
  const deviceId = clean(raw?.DeviceID, 8).toUpperCase();
  if (!DEVICE_ID.test(deviceId)) {
    throw new HdhomerunError(ERROR_KINDS.NOT_HDHOMERUN, 'No HDHomeRun device id in discover.json');
  }
  const tuners = Number(raw.TunerCount);
  return {
    deviceId,
    name: clean(raw.FriendlyName) || 'HDHomeRun',
    model: clean(raw.ModelNumber, 40),
    firmwareName: clean(raw.FirmwareName, 40),
    firmware: clean(raw.FirmwareVersion, 40),
    tunerCount: Number.isInteger(tuners) && tuners > 0 && tuners <= 16 ? tuners : 0,
    upgrade: clean(raw.UpgradeAvailable, 40) || null,
  };
}

/** `/lineup.json`: `[{ number, name, url, hd, drm }]`. */
export function normalizeLineup(raw) {
  if (!Array.isArray(raw)) {
    throw new HdhomerunError(ERROR_KINDS.NOT_HDHOMERUN, 'lineup.json is not a list');
  }
  return raw
    .filter((entry) => entry && typeof entry === 'object' && clean(entry.GuideNumber))
    .map((entry) => ({
      number: clean(entry.GuideNumber, 20),
      name: clean(entry.GuideName) || clean(entry.GuideNumber, 20),
      url: typeof entry.URL === 'string' && /^https?:\/\//.test(entry.URL) ? entry.URL : null,
      hd: entry.HD === 1,
      drm: entry.DRM === 1,
    }));
}

/** `/lineup_status.json`: `{ scanning, progress, found, possible, source, sources }`. */
export function normalizeLineupStatus(raw) {
  const object = raw && typeof raw === 'object' ? raw : {};
  return {
    scanning: object.ScanInProgress === 1,
    progress: percent(object.Progress),
    found: Number.isInteger(object.Found) ? object.Found : null,
    possible: object.ScanPossible !== 0,
    source: clean(object.Source, 20) || null,
    sources: Array.isArray(object.SourceList)
      ? object.SourceList.map((s) => clean(s, 20)).filter(Boolean)
      : [],
  };
}

/**
 * `/status.json`: the tuners only (`tuner0`, `tuner1`…), by index:
 * `[{ index, busy, channel, client, strength, quality, symbol }]`.
 */
export function normalizeStatus(raw) {
  if (!Array.isArray(raw)) {
    throw new HdhomerunError(ERROR_KINDS.NOT_HDHOMERUN, 'status.json is not a list');
  }
  const tuners = [];
  for (const entry of raw) {
    const match = clean(entry?.Resource).match(/^tuner(\d{1,2})$/);
    if (!match) {
      continue;
    }
    const number = clean(entry.VctNumber ?? entry.ChannelNumber, 20);
    const name = clean(entry.VctName ?? entry.ChannelName, 60);
    const frequency = Number(entry.Frequency);
    const client = clean(entry.TargetIP, 60);
    // A tuner in use has a channel, a frequency or a client; idle, the resource alone.
    const busy = Boolean(number || name || client || (Number.isFinite(frequency) && frequency > 0));
    tuners.push({
      index: Number(match[1]),
      busy,
      channel: busy
        ? [number, name].filter(Boolean).join(' ') ||
          (frequency > 0 ? `${Math.round(frequency / 1e5) / 10} MHz` : '')
        : '',
      channelNumber: number,
      channelName: name,
      client,
      strength: busy ? percent(entry.SignalStrengthPercent) : null,
      quality: busy ? percent(entry.SignalQualityPercent) : null,
      symbol: busy ? percent(entry.SymbolQualityPercent) : null,
    });
  }
  return tuners.sort((a, b) => a.index - b.index);
}

export class HdhomerunClient {
  /**
   * @param {object} options
   * @param {string} options.host IPv4 address or host name (port 80)
   * @param {Function} [options.request] HTTP seam
   */
  constructor({ host, request = httpRequest }) {
    this.host = host;
    this.base = `http://${host}`;
    this.request = request;
  }

  async call(path, method = 'GET') {
    let response;
    try {
      response = await this.request({ method, url: `${this.base}${path}` });
    } catch (err) {
      throw new HdhomerunError(
        ERROR_KINDS.UNREACHABLE,
        `${this.host} does not answer (${err.cause?.code ?? err.name ?? 'error'})`,
      );
    }
    if (response.status === 404) {
      throw new HdhomerunError(ERROR_KINDS.NOT_HDHOMERUN, `${path}: 404 on ${this.host}`, {
        status: 404,
      });
    }
    if (response.status < 200 || response.status >= 300) {
      throw new HdhomerunError(ERROR_KINDS.HTTP, `${path}: HTTP ${response.status}`, {
        status: response.status,
      });
    }
    return response.body;
  }

  async json(path) {
    const body = await this.call(path);
    try {
      return JSON.parse(body);
    } catch {
      throw new HdhomerunError(ERROR_KINDS.NOT_HDHOMERUN, `${path}: not JSON on ${this.host}`);
    }
  }

  async discover() {
    return normalizeDiscover(await this.json('/discover.json'));
  }

  async lineup() {
    return normalizeLineup(await this.json('/lineup.json'));
  }

  async lineupStatus() {
    return normalizeLineupStatus(await this.json('/lineup_status.json'));
  }

  async status() {
    return normalizeStatus(await this.json('/status.json'));
  }

  /** Start a channel scan: the tuners stop what they play. */
  async startScan(source) {
    const query = source ? `&source=${encodeURIComponent(source)}` : '';
    await this.call(`/lineup.post?scan=start${query}`, 'POST');
  }
}
