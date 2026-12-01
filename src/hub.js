// -----------------------------------------------------------------------------
// The HDHomeRun hub: finds the tuner boxes (typed addresses, the addresses of
// the boxes already added, and the mediated discovery of the core on UDP
// 65001), reads them on a timer of the container (the interval chosen in the
// configuration), publishes the devices and their changed states, fires the
// scene events on transitions, and serves the widget and the actions.
//
// Gladys never polls the devices (should_poll: false, see the CLAUDE.md
// polling trap of the 5.2 core): the timer of the container does.
//
// The first successful read of a box only sets its states, without events:
// what the tuners did before is not news. Nothing is kept in /data: the
// boxes are found again from the configuration, the devices of Gladys
// (their IP_ADDRESS parameter) and the discovery.
// -----------------------------------------------------------------------------

import { DEVICE_TRANSPORTS, createLogger } from '@gladysassistant/integration-sdk';
import { ERROR_KINDS, HdhomerunClient, HdhomerunError } from './hdhomerun/client.js';
import { parseScanReplies, scanRequest } from './hdhomerun/discovery.js';
import { normalizeConfig } from './config.js';
import { boxIds, boxName, boxStates, buildDevices, parseDeviceExternalId } from './devices.js';
import { ProblemLog } from './problems.js';
import {
  ACTION_TEXT,
  ActionFailure,
  CONNECTION_TEXT,
  ERROR_TEXT,
  REPORT_TEXT,
  everyLanguage,
  pick,
} from './texts.js';

const logger = createLogger({ name: 'hdhomerun-hub' });

export const WIDGET_KEY = 'tuners';

// Scene trigger keys (manifest `scene_triggers`): permanent once published.
export const TRIGGERS = Object.freeze({
  TUNER_STARTED: 'tuner_started',
  ALL_BUSY: 'all_tuners_busy',
  SCAN_FINISHED: 'channel_scan_finished',
});

export const HUB_TIMINGS = {
  // An unchanged value is sent again this often: Gladys shows "no recent
  // value" after 48 hours.
  heartbeatMs: 12 * 3600_000,
  // discover.json (firmware, update offered) is read again this often.
  infoMs: 10 * 60_000,
  // The lineup is read again this often (and right after a channel scan).
  lineupMs: 30 * 60_000,
  // A discovery scan when a box is missing, at most this often.
  rediscoverMs: 5 * 60_000,
  // An action reads the box again when the last read is older.
  freshMs: 5_000,
};

export class HdhomerunHub {
  /**
   * @param {object} options
   * @param {object} options.gladys GladysIntegration (or the SDK's fake Gladys)
   * @param {Function} [options.request] HTTP seam (src/hdhomerun/client.js)
   * @param {boolean} [options.timers] the reading timer (off in tests)
   * @param {object} [options.timings] HUB_TIMINGS overrides
   * @param {() => number} [options.now]
   */
  constructor({ gladys, request, timers = true, timings, now }) {
    this.gladys = gladys;
    this.request = request;
    this.timersEnabled = timers;
    this.timings = { ...HUB_TIMINGS, ...timings };
    this.now = now ?? (() => Date.now());
    this.config = normalizeConfig({});
    /** @type {Map<string, object>} DeviceID → box */
    this.boxes = new Map();
    /** @type {Map<string, string>} host → error kind, for the hosts that never answered */
    this.hostErrors = new Map();
    this.scannedHosts = [];
    this.lastScan = null; // { status: 'ok' | 'busy' | 'unavailable', found }
    this.nextDiscoveryAt = 0;
    this.transports = new Map();
    this.connection = null;
    this.discovered = null;
    /** @type {Map<string, string>} host → DeviceID of a box already reached at another address */
    this.aliases = new Map();
    this.pollTimer = null;
    // Every read of the boxes runs in this chain, one at a time: two reads of
    // the same box overlapping would queue the same events twice.
    this.queue = Promise.resolve();
    this.pending = null;
    this.wanted = { publish: false, discover: false };
    this.stopped = false;
    this.problems = new ProblemLog(logger);
  }

  // --- Lifecycle -------------------------------------------------------------

  async start(config) {
    await this.reconfigure(config);
  }

  /** Gladys reconnected (it restarted): send everything again. */
  async resync(config) {
    this.gladys.forgetPublishedStates?.();
    this.transports.clear();
    this.connection = null;
    this.discovered = null;
    await this.reconfigure(config);
  }

  async reconfigure(config) {
    this.config = config;
    this.hostErrors.clear();
    this.aliases.clear();
    this.nextDiscoveryAt = 0;
    // A new language: new names for Discovery.
    this.discovered = null;
    try {
      await this.pollNow({ publish: true });
    } finally {
      this.schedulePoll();
    }
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.pollTimer);
    await this.queue;
  }

  /** Run `task` after every read already queued. */
  serial(task) {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => {});
    return run;
  }

  schedulePoll(delayMs = this.config.pollIntervalMs) {
    clearTimeout(this.pollTimer);
    if (!this.timersEnabled || this.stopped) {
      return;
    }
    const timer = setTimeout(async () => {
      try {
        await this.pollNow();
        this.problems.recover('poll', 'Reading the boxes works again');
      } catch (err) {
        this.problems.fail('poll', `Poll failed: ${err.message}`, 'error');
      }
      if (this.pollTimer === timer) {
        this.schedulePoll();
      }
    }, delayMs);
    this.pollTimer = timer;
  }

  // --- Finding the boxes -----------------------------------------------------

  /**
   * The boxes already added in Gladys: `[{ host, deviceId, name, tunerCount }]`
   * (their IP_ADDRESS parameter, and the tuner devices added with them).
   */
  knownBoxes() {
    const devices = this.gladys.devices ?? [];
    const known = [];
    for (const device of devices) {
      const parsed = parseDeviceExternalId(device.external_id);
      if (!parsed || parsed.index !== null) {
        continue;
      }
      const host = (device.params ?? []).find((p) => p.name === 'IP_ADDRESS')?.value;
      if (typeof host !== 'string' || !host) {
        continue;
      }
      let tunerCount = 0;
      for (const other of devices) {
        const tuner = parseDeviceExternalId(other.external_id);
        if (tuner && tuner.deviceId === parsed.deviceId && tuner.index !== null) {
          tunerCount = Math.max(tunerCount, tuner.index + 1);
        }
      }
      known.push({ host, deviceId: parsed.deviceId, name: device.name, tunerCount });
    }
    return known;
  }

  /** Ask the core to broadcast the discovery request; the hosts that answered. */
  async scan() {
    this.nextDiscoveryAt = this.now() + this.timings.rediscoverMs;
    try {
      const found = parseScanReplies(
        await this.gladys.scanNetwork('udp-active-broadcast', scanRequest()),
      );
      this.lastScan = { status: 'ok', found: found.length };
      this.scannedHosts = found.map((reply) => reply.host);
      // An address may have gone to another box (DHCP): ask them all again.
      this.aliases.clear();
      this.problems.recover('scan', 'HDHomeRun discovery through Gladys works again');
      logger.debug(`Discovery: ${found.length} box(es)`);
    } catch (err) {
      // 403: a core without mediated discovery; 429 or 409: a scan ran less
      // than 10 s ago. The typed and known addresses still work.
      const busy = err.status === 429 || err.status === 409;
      this.lastScan = { status: busy ? 'busy' : 'unavailable', found: 0 };
      const message = `HDHomeRun discovery through Gladys failed: ${err.message}`;
      if (busy) {
        logger.debug(message);
      } else {
        this.problems.fail('scan', message);
      }
    }
  }

  needsDiscovery() {
    if (!this.config.discovery || this.now() < this.nextDiscoveryAt) {
      return false;
    }
    return this.boxes.size === 0 || [...this.boxes.values()].some((box) => box.error);
  }

  /** Read discover.json on every candidate address not tied to a box that answers. */
  async locate() {
    const known = this.knownBoxes();
    // A placeholder whose devices were deleted in Gladys is forgotten.
    for (const [deviceId, box] of this.boxes) {
      if (box.placeholder && !known.some((k) => k.deviceId === deviceId)) {
        this.boxes.delete(deviceId);
      }
    }
    const candidates = [
      ...new Set([...this.config.hosts, ...known.map((k) => k.host), ...this.scannedHosts]),
    ];
    // A host of a box that answers (at this address, or at another one: a
    // typed name and the IP the discovery sees) is not asked again.
    const answers = (host) => {
      const answering = [...this.boxes.values()].find((box) => !box.error && box.host === host);
      const alias = this.boxes.get(this.aliases.get(host));
      return Boolean(answering) || (alias !== undefined && !alias.error);
    };
    await Promise.all(
      candidates
        .filter((host) => !answers(host))
        .map(async (host) => {
          const client = new HdhomerunClient({ host, request: this.request });
          try {
            const info = await client.discover();
            this.hostErrors.delete(host);
            this.adopt(host, client, info);
          } catch (err) {
            if (!(err instanceof HdhomerunError)) {
              throw err;
            }
            if (this.hostErrors.get(host) !== err.kind && this.config.hosts.includes(host)) {
              logger.warn(`${host}: ${err.message}`);
            }
            this.hostErrors.set(host, err.kind);
          }
        }),
    );
    // An added box that answers nowhere still gets its offline state and badge.
    for (const { host, deviceId, name, tunerCount } of known) {
      if (!this.boxes.has(deviceId)) {
        this.boxes.set(deviceId, {
          ...this.newBox(host, {
            deviceId,
            name,
            model: '',
            firmwareName: '',
            firmware: '',
            tunerCount,
            upgrade: null,
          }),
          placeholder: true,
          error: { kind: ERROR_KINDS.UNREACHABLE, message: `${host} does not answer` },
          readAt: this.now(),
        });
      }
    }
  }

  newBox(host, info) {
    return {
      deviceId: info.deviceId,
      host,
      client: new HdhomerunClient({ host, request: this.request }),
      info,
      infoAt: this.now(),
      tuners: [],
      statusMissing: false,
      channels: null,
      channelsAt: 0,
      lineupStatus: null,
      scanRequestedAt: null,
      placeholder: false,
      error: null,
      readAt: 0,
      baseline: false,
    };
  }

  /** A box answered at `host`: a new one, or a known one (maybe at a new address). */
  adopt(host, client, info) {
    const box = this.boxes.get(info.deviceId);
    if (!box) {
      logger.info(`Found ${info.name} ${info.model} ${info.deviceId} at ${host}`);
      this.boxes.set(info.deviceId, { ...this.newBox(host, info), client });
      return;
    }
    if (box.host !== host && !box.error) {
      // The box answers at its address: this one is another way to it.
      this.aliases.set(host, info.deviceId);
      return;
    }
    if (box.placeholder) {
      box.placeholder = false;
      box.host = host;
      box.client = client;
    } else if (box.host !== host) {
      logger.info(`${info.deviceId} answers at ${host} now`);
      box.host = host;
      box.client = client;
    }
    box.info = info;
    box.infoAt = this.now();
  }

  // --- Reading ---------------------------------------------------------------

  /**
   * One full cycle: find, read, publish. Queued after the read in progress;
   * the calls that arrive before it starts share it.
   */
  pollNow({ publish = false, discover = false } = {}) {
    this.wanted.publish ||= publish;
    this.wanted.discover ||= discover;
    if (!this.pending) {
      this.pending = this.serial(() => {
        this.pending = null;
        const wanted = this.wanted;
        this.wanted = { publish: false, discover: false };
        return this.runCycle(wanted.publish, { discover: wanted.discover });
      });
    }
    return this.pending;
  }

  async runCycle(publish, { discover = false } = {}) {
    if (discover ? this.config.discovery : this.needsDiscovery()) {
      await this.scan();
    }
    await this.locate();
    const events = [];
    let changed = false;
    await Promise.all(
      [...this.boxes.values()].map(async (box) => {
        changed = (await this.readBox(box, events)) || changed;
      }),
    );
    await this.afterChanges(changed, { publish });
    for (const [key, data] of events) {
      await this.fire(key, data);
    }
  }

  /**
   * Read one box; queue its events. Returns whether the widget changes.
   * @returns {Promise<boolean>}
   */
  async readBox(box, events) {
    const before = JSON.stringify(this.widgetKey(box));
    const previous = { tuners: box.tuners, scanning: box.lineupStatus?.scanning ?? false };
    if (box.placeholder) {
      return false; // read again once found by locate()
    }
    const wasError = box.error;
    try {
      await this.fetchBox(box);
    } catch (err) {
      if (!(err instanceof HdhomerunError)) {
        throw err;
      }
      if (wasError?.kind !== err.kind) {
        logger.warn(`${box.info.name} ${box.deviceId}: ${err.message}`);
      }
      box.error = { kind: err.kind, message: err.message };
      box.readAt = this.now();
      return JSON.stringify(this.widgetKey(box)) !== before;
    }
    if (wasError) {
      logger.info(`${box.info.name} ${box.deviceId} answers again`);
    }
    box.error = null;
    box.readAt = this.now();
    if (box.baseline) {
      this.transitions(box, previous, events);
    }
    box.baseline = true;
    return JSON.stringify(this.widgetKey(box)) !== before;
  }

  /** Every request of a read; the box changes only when they all succeed. */
  async fetchBox(box) {
    const now = this.now();
    let info = box.info;
    let infoAt = box.infoAt;
    if (box.error || now - box.infoAt >= this.timings.infoMs) {
      info = await box.client.discover();
      if (info.deviceId !== box.deviceId) {
        // The address went to another box (DHCP): this one is lost until found again.
        throw new HdhomerunError(ERROR_KINDS.UNREACHABLE, `${box.host} is now ${info.deviceId}`);
      }
      infoAt = now;
    }
    let tuners = [];
    let statusMissing = false;
    try {
      tuners = await box.client.status();
    } catch (err) {
      // An old firmware without status.json: the box without its tuners.
      if (!(err instanceof HdhomerunError) || err.status !== 404) {
        throw err;
      }
      statusMissing = true;
    }
    let lineupStatus = null;
    try {
      lineupStatus = await box.client.lineupStatus();
    } catch (err) {
      if (!(err instanceof HdhomerunError) || err.status !== 404) {
        throw err;
      }
    }
    const scanEnded = (box.lineupStatus?.scanning ?? false) && !lineupStatus?.scanning;
    let { channels, channelsAt } = box;
    if (
      channels === null ||
      (!lineupStatus?.scanning && (scanEnded || now - channelsAt >= this.timings.lineupMs))
    ) {
      channels = await box.client.lineup();
      channelsAt = now;
    }
    if (statusMissing && !box.statusMissing) {
      logger.warn(`${box.deviceId}: no status.json (old firmware?): tuners unknown`);
    }
    // A scan asked: pending until the box says it scans (or a minute passes).
    if (lineupStatus?.scanning || now - (box.scanRequestedAt ?? -Infinity) >= 60_000) {
      box.scanRequestedAt = null;
    }
    Object.assign(box, { info, infoAt, tuners, statusMissing, lineupStatus, channels, channelsAt });
  }

  /** Compare a box with its previous read; queue the events. */
  transitions(box, previous, events) {
    const ids = boxIds(this.gladys, box.deviceId);
    const name = this.displayName(box);
    const wasBusy = new Map(previous.tuners.map((tuner) => [tuner.index, tuner.busy]));
    for (const tuner of box.tuners) {
      if (tuner.busy && wasBusy.get(tuner.index) === false) {
        logger.debug(`${box.deviceId} tuner ${tuner.index} on ${tuner.channel}`);
        events.push([
          TRIGGERS.TUNER_STARTED,
          {
            device: ids.device,
            box: name,
            tuner: tuner.index + 1,
            channel: tuner.channel,
            client: tuner.client,
          },
        ]);
      }
    }
    const total = box.info.tunerCount;
    const busy = box.tuners.filter((tuner) => tuner.busy).length;
    const busyBefore = previous.tuners.filter((tuner) => tuner.busy).length;
    if (total > 0 && busy >= total && busyBefore < total && box.tuners.length > 0) {
      logger.info(`${name}: every tuner is in use`);
      events.push([TRIGGERS.ALL_BUSY, { device: ids.device, box: name, tuners: total }]);
    }
    if (previous.scanning && !box.lineupStatus?.scanning) {
      const channels = box.channels?.length ?? 0;
      logger.info(`${name}: channel scan finished, ${channels} channels`);
      events.push([TRIGGERS.SCAN_FINISHED, { device: ids.device, box: name, channels }]);
    }
  }

  async fire(key, data) {
    try {
      await this.gladys.publishSceneEvent(key, data);
      this.problems.recover('events', 'Scene events accepted again');
    } catch (err) {
      this.problems.fail('events', `Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- Views -----------------------------------------------------------------

  isCreated(externalId) {
    return (this.gladys.devices ?? []).some((device) => device.external_id === externalId);
  }

  /** The name given in Gladys when the box is added, else the one of the box. */
  displayName(box) {
    const externalId = boxIds(this.gladys, box.deviceId).device;
    const device = (this.gladys.devices ?? []).find((d) => d.external_id === externalId);
    return device?.name || boxName(box.info);
  }

  /** What the widget shows of a box, to know when to refresh it. */
  widgetKey(box) {
    return [
      box.error?.kind ?? null,
      box.tuners.map((t) => [t.busy, t.channel, t.client]),
      box.channels?.length ?? null,
      this.isScanning(box),
      box.lineupStatus?.progress ?? null,
      box.info.upgrade,
    ];
  }

  /** A scan runs, or was just asked for. */
  isScanning(box) {
    return Boolean(box.lineupStatus?.scanning || box.scanRequestedAt !== null);
  }

  /** The boxes in a stable order (by DeviceID). */
  sortedBoxes() {
    return [...this.boxes.values()].sort((a, b) => a.deviceId.localeCompare(b.deviceId));
  }

  // --- Publishing to Gladys --------------------------------------------------

  async afterChanges(widgetChanged, { publish = false } = {}) {
    await this.publishDevices({ force: publish });
    await this.publishStates();
    await this.publishTransports();
    await this.publishConnectionStatus();
    if (widgetChanged) {
      this.gladys.requestWidgetRefresh(WIDGET_KEY);
    }
  }

  async publishDevices({ force = false } = {}) {
    const devices = this.sortedBoxes()
      .filter((box) => !box.placeholder)
      .flatMap((box) => buildDevices(this.gladys, box, this.config.language));
    const key = JSON.stringify(devices);
    if (!force && key === this.discovered) {
      return;
    }
    try {
      await this.gladys.publishDiscoveredDevices(devices);
      this.discovered = key;
      this.problems.recover('discovered', 'Discovered devices accepted again');
    } catch (err) {
      this.problems.fail('discovered', `Discovered devices refused: ${err.message}`);
    }
  }

  /** The states of the devices added in Gladys. The SDK skips the unchanged values. */
  async publishStates() {
    const states = [];
    for (const box of this.boxes.values()) {
      if (box.readAt === 0) {
        continue;
      }
      for (const { device, states: values } of boxStates(this.gladys, box)) {
        if (this.isCreated(device)) {
          states.push(...values);
        }
      }
    }
    if (states.length === 0) {
      return;
    }
    try {
      await this.gladys.publishChangedStates(states, { heartbeat: this.timings.heartbeatMs });
      this.problems.recover('states', 'States accepted again');
    } catch (err) {
      this.problems.fail('states', `States refused: ${err.message}`);
    }
  }

  /** The badge of each device added: local, or unreachable when its box does not answer. */
  async publishTransports() {
    // A device deleted, then added again, needs its badge again.
    for (const externalId of this.transports.keys()) {
      if (!this.isCreated(externalId)) {
        this.transports.delete(externalId);
      }
    }
    const changes = [];
    for (const box of this.boxes.values()) {
      if (box.readAt === 0) {
        continue;
      }
      const transport = box.error ? DEVICE_TRANSPORTS.UNREACHABLE : DEVICE_TRANSPORTS.LOCAL;
      const devices = buildDevices(this.gladys, box, 'en').map((d) => d.external_id);
      for (const externalId of devices) {
        if (this.isCreated(externalId) && this.transports.get(externalId) !== transport) {
          changes.push({ external_id: externalId, transport });
        }
      }
    }
    if (changes.length === 0) {
      return;
    }
    try {
      await this.gladys.publishTransports(changes);
      for (const { external_id: externalId, transport } of changes) {
        this.transports.set(externalId, transport);
      }
      this.problems.recover('transports', 'Transports accepted again');
    } catch (err) {
      this.problems.fail('transports', `Transports refused: ${err.message}`);
    }
  }

  /** The status under the integration name. */
  connectionStatus() {
    if ([...this.boxes.values()].some((box) => !box.error)) {
      return { connected: true };
    }
    if (this.config.invalid.length > 0) {
      return { connected: false, message: CONNECTION_TEXT.invalid };
    }
    if (this.boxes.size === 0) {
      const typed = this.config.hosts.length > 0;
      return {
        connected: false,
        message: typed ? CONNECTION_TEXT.unreachable : CONNECTION_TEXT.noBox,
      };
    }
    return { connected: false, message: CONNECTION_TEXT.unreachable };
  }

  async publishConnectionStatus() {
    const status = this.connectionStatus();
    const key = JSON.stringify(status);
    if (key === this.connection) {
      return;
    }
    try {
      await this.gladys.setConnectionStatus(status.connected, status.message);
      this.connection = key;
      this.problems.recover('connection', 'Connection status accepted again');
    } catch (err) {
      this.problems.fail('connection', `Connection status refused: ${err.message}`);
    }
  }

  // --- Discovery tab, device lifecycle ---------------------------------------

  /** "Search" in the Discovery tab: a discovery scan, every box read, the list sent again. */
  async rediscover() {
    await this.pollNow({ publish: true, discover: true });
  }

  /**
   * The user added (or updated) a device: its states sent before were dropped
   * by Gladys (the SDK already forgot them), and it needs its badge.
   */
  async onDeviceCreated() {
    await this.publishStates();
    await this.publishTransports();
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
  }

  // --- Actions ---------------------------------------------------------------

  /**
   * The box an action or a widget names (a box or one of its tuners), or the
   * only box when none is named.
   */
  resolveBox(externalId) {
    if (externalId) {
      const parsed = parseDeviceExternalId(externalId);
      const box = parsed ? this.boxes.get(parsed.deviceId) : null;
      if (!box) {
        throw new ActionFailure(ACTION_TEXT.unknownBox);
      }
      return box;
    }
    const boxes = [...this.boxes.values()];
    if (boxes.length === 0) {
      throw new ActionFailure(ACTION_TEXT.noBox);
    }
    if (boxes.length > 1) {
      throw new ActionFailure(ACTION_TEXT.chooseBox);
    }
    return boxes[0];
  }

  /** The box read just now (actions); throws when it does not answer. */
  async freshBox(externalId) {
    const box = this.resolveBox(externalId);
    await this.serial(async () => {
      // Checked once its turn comes: a cycle may have just read it.
      if (box.error || this.now() - box.readAt >= this.timings.freshMs) {
        const events = [];
        const changed = await this.readBox(box, events);
        await this.afterChanges(changed);
        for (const [key, data] of events) {
          await this.fire(key, data);
        }
      }
    });
    if (box.error) {
      throw new ActionFailure(ACTION_TEXT.boxDown);
    }
    return box;
  }

  /** "Start a channel scan": only when allowed in the configuration. */
  async startChannelScan(externalId) {
    if (!this.config.allowChannelScan) {
      throw new ActionFailure(ACTION_TEXT.scanDisabled);
    }
    const box = await this.freshBox(externalId);
    const status = box.lineupStatus;
    if (this.isScanning(box)) {
      throw new ActionFailure(ACTION_TEXT.scanRunning);
    }
    if (status && !status.possible) {
      throw new ActionFailure(ACTION_TEXT.scanImpossible);
    }
    const source = status?.source && status.sources.includes(status.source) ? status.source : null;
    try {
      await box.client.startScan(source);
    } catch (err) {
      if (err instanceof HdhomerunError) {
        throw new ActionFailure(ACTION_TEXT.boxDown);
      }
      throw err;
    }
    logger.info(`${this.displayName(box)}: channel scan started${source ? ` (${source})` : ''}`);
    box.scanRequestedAt = this.now();
    this.gladys.requestWidgetRefresh(WIDGET_KEY);
    return box;
  }

  /** "Tuners in use": a summary of one box. */
  async tunersSummary(externalId) {
    const box = await this.freshBox(externalId);
    const busy = box.tuners.filter((tuner) => tuner.busy);
    const total = box.info.tunerCount;
    const language = this.config.language;
    const text = REPORT_TEXT[language] ?? REPORT_TEXT.en;
    const channels = busy.map((tuner) => tuner.channel).filter(Boolean);
    return {
      box: this.displayName(box),
      in_use: busy.length,
      total,
      free: Math.max(0, total - busy.length),
      channels: channels.join(', '),
      sentence: [text.tuners(busy.length, total), ...channels].join(', '),
    };
  }

  /** "Stream link of a channel": the URL the box gives in its lineup. */
  async streamUrl(externalId, wanted) {
    const query = String(wanted ?? '').trim();
    if (!query) {
      throw new ActionFailure(ACTION_TEXT.noChannel);
    }
    const box = await this.freshBox(externalId);
    const channel = findChannel(box.channels ?? [], query);
    if (!channel) {
      throw new ActionFailure(ACTION_TEXT.unknownChannel);
    }
    if (!channel.url) {
      throw new ActionFailure(ACTION_TEXT.noStream);
    }
    return { box, channel };
  }

  /** "Test the connection": a discovery scan, every box read, one line each. */
  async testConnection() {
    await this.rediscover();
    const status = this.connectionStatus();
    if (!status.connected) {
      throw new ActionFailure(status.message);
    }
    const boxes = this.sortedBoxes();
    return everyLanguage((language) => {
      const text = REPORT_TEXT[language];
      const lines = [text.found(boxes.length)];
      for (const box of boxes) {
        const name = this.displayName(box);
        lines.push(
          box.error
            ? text.down(name, pick(ERROR_TEXT[box.error.kind], language))
            : text.box(
                name,
                box.tuners.filter((t) => t.busy).length,
                box.info.tunerCount,
                box.channels?.length ?? 0,
              ),
        );
      }
      if (this.config.discovery && this.lastScan?.status === 'unavailable') {
        lines.push(text.noDiscovery);
      }
      return lines.join(' · ');
    });
  }
}

/** A channel by its guide number ("5.1", "12") or its name (any case). */
export function findChannel(channels, wanted) {
  const query = wanted.toLocaleLowerCase();
  return (
    channels.find((channel) => channel.number === wanted) ??
    channels.find((channel) => channel.name.toLocaleLowerCase() === query) ??
    null
  );
}
