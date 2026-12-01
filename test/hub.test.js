import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { BOX_KEYS, NONE, TUNER_KEYS, boxIds, tunerIds } from '../src/devices.js';
import { discoverRequest } from '../src/hdhomerun/discovery.js';
import { TRIGGERS, WIDGET_KEY } from '../src/hub.js';
import { captureLogs } from './helpers/logs.js';
import {
  ATSC_HOST,
  DVB_HOST,
  FakeBox,
  FakeLan,
  SCAN,
  createDevices,
  createWorld,
  defaultLan,
  stateOf,
} from './helpers/world.js';

const ATSC = '1050A1B2';
const DVB = '10A2C3D4';
const keys = (world) => world.fake.sceneEvents.map((event) => event.key);

test('the discovery finds both boxes: a device per box and per tuner, states once added', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const scan = world.fake.scans[0];
  assert.equal(scan.type, SCAN);
  assert.equal(scan.port, 65001);
  assert.equal(scan.payload_base64, discoverRequest().toString('base64'));

  const devices = world.fake.discoveredDevices;
  assert.equal(devices.length, 1 + 2 + 1 + 4);
  assert.deepEqual(
    devices.map((d) => d.name),
    [
      'HDHomeRun CONNECT DUO (1050A1B2)',
      'HDHomeRun CONNECT DUO (1050A1B2) · Tuner 1',
      'HDHomeRun CONNECT DUO (1050A1B2) · Tuner 2',
      'HDHomeRun CONNECT QUATTRO (10A2C3D4)',
      'HDHomeRun CONNECT QUATTRO (10A2C3D4) · Tuner 1',
      'HDHomeRun CONNECT QUATTRO (10A2C3D4) · Tuner 2',
      'HDHomeRun CONNECT QUATTRO (10A2C3D4) · Tuner 3',
      'HDHomeRun CONNECT QUATTRO (10A2C3D4) · Tuner 4',
    ],
  );
  assert.ok(devices.every((d) => d.should_poll === false && d.poll_frequency === undefined));
  assert.deepEqual(devices[0].params, [
    { name: 'IP_ADDRESS', value: ATSC_HOST },
    { name: 'DEVICE_ID', value: ATSC },
    { name: 'FIRMWARE_NAME', value: 'hdhomerun5_atsc' },
  ]);
  assert.equal(world.fake.states.length, 0, 'nothing before the devices are added');
  assert.deepEqual(world.fake.connectionStatus, { connected: true });

  await createDevices(world);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.ONLINE), 1);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.IN_USE), 1);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.TUNER_COUNT), 2);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.CHANNELS), 4);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.UPDATE), 0);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.FIRMWARE), '20231214');
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.UPDATE), 1);
  assert.equal(stateOf(world, ATSC, 0, TUNER_KEYS.IN_USE), 1);
  assert.equal(stateOf(world, ATSC, 0, TUNER_KEYS.CHANNEL), '5.1 KPIX-HD');
  assert.equal(stateOf(world, ATSC, 0, TUNER_KEYS.CLIENT), '192.0.2.50');
  assert.equal(stateOf(world, ATSC, 0, TUNER_KEYS.STRENGTH), 91);
  assert.equal(stateOf(world, ATSC, 1, TUNER_KEYS.IN_USE), 0);
  assert.equal(stateOf(world, ATSC, 1, TUNER_KEYS.CHANNEL), NONE);
  assert.equal(stateOf(world, ATSC, 1, TUNER_KEYS.STRENGTH), 0);
  assert.equal(stateOf(world, DVB, 1, TUNER_KEYS.CHANNEL), '2 France 2');
  assert.deepEqual(new Set(world.fake.transports.map((t) => t.transport)), new Set(['local']));
  assert.equal(world.fake.transports.length, 8);
  assert.ok(world.fake.widgetRefreshes.includes(WIDGET_KEY));
});

test('a typed address works without discovery, a wrong one is reported', async (t) => {
  const world = await createWorld({
    config: { addresses: `http://${DVB_HOST}/, 192.0.2.99`, discovery: false, language: 'fr' },
  });
  t.after(() => world.app.stop());
  assert.equal(world.fake.scans.length, 0);
  assert.equal(world.fake.discoveredDevices.length, 5);
  assert.equal(
    world.fake.discoveredDevices[1].name,
    'HDHomeRun CONNECT QUATTRO (10A2C3D4) · Tuner 1',
  );
  assert.equal(world.fake.discoveredDevices[1].features[0].name, 'Utilisé');
  assert.deepEqual(world.fake.connectionStatus, { connected: true });

  const none = await createWorld({ config: { addresses: '192.0.2.99', discovery: false } });
  t.after(() => none.app.stop());
  assert.equal(none.fake.connectionStatus.connected, false);
  assert.equal(none.fake.connectionStatus.message.fr, 'Aucun HDHomeRun ne répond');

  const bad = await createWorld({ config: { addresses: 'https://x', discovery: false } });
  t.after(() => bad.app.stop());
  assert.equal(bad.fake.connectionStatus.message.en, 'Address not understood, e.g. 192.168.1.20');
});

test('a box already added is found again from its IP_ADDRESS, without discovery', async (t) => {
  const first = await createWorld();
  await createDevices(first);
  const devices = first.gladys.devices;
  await first.app.stop();
  const world = await createWorld({ devices, config: { discovery: false, language: 'en' } });
  t.after(() => world.app.stop());
  assert.equal(world.fake.discoveredDevices.length, 8);
  assert.equal(stateOf(world, DVB, 1, TUNER_KEYS.IN_USE), 1);
});

test('a tuner that starts, then the last free one: two triggers, once each', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  assert.deepEqual(keys(world), [], 'the first read is not news');
  const box = world.lan.box(ATSC_HOST);
  box.play(1, '2.1', '192.0.2.61');
  await world.hub.pollNow();
  await world.hub.pollNow();
  const device = boxIds(world.gladys, ATSC).device;
  assert.deepEqual(world.fake.sceneEvents, [
    {
      key: TRIGGERS.TUNER_STARTED,
      data: {
        device,
        box: 'HDHomeRun CONNECT DUO (1050A1B2)',
        tuner: 2,
        channel: '2.1 KTVU-HD',
        client: '192.0.2.61',
      },
    },
    {
      key: TRIGGERS.ALL_BUSY,
      data: { device, box: 'HDHomeRun CONNECT DUO (1050A1B2)', tuners: 2 },
    },
  ]);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.IN_USE), 2);
  // Zapping on a busy tuner is not a start; a stop then a start is.
  box.play(1, '4.1');
  await world.hub.pollNow();
  box.play(1, null);
  await world.hub.pollNow();
  assert.equal(stateOf(world, ATSC, 1, TUNER_KEYS.CHANNEL), NONE);
  box.play(1, '5.2');
  await world.hub.pollNow();
  assert.deepEqual(keys(world), [
    TRIGGERS.TUNER_STARTED,
    TRIGGERS.ALL_BUSY,
    TRIGGERS.TUNER_STARTED,
    TRIGGERS.ALL_BUSY,
  ]);
});

test('a box that stops answering: offline, unreachable badge, one log line each way', async (t) => {
  const logs = captureLogs(t);
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  logs.clear();
  world.lan.box(DVB_HOST).online = false;
  world.refreshReplies();
  await world.hub.pollNow();
  world.clock.advance(60_000);
  await world.hub.pollNow();
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 0);
  const unreachable = world.fake.transports.filter((t) => t.transport === 'unreachable');
  assert.equal(unreachable.length, 5, 'the box and its four tuners');
  assert.deepEqual(world.fake.connectionStatus, { connected: true }, 'the other box answers');
  assert.equal(logs.at('WARN').length, 1, logs.loud().join('\n'));

  world.lan.box(DVB_HOST).online = true;
  await world.hub.pollNow();
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 1);
  assert.equal(world.fake.transports.at(-1).transport, 'local');
  assert.equal(logs.at('INFO').filter((l) => l.includes('answers again')).length, 1);

  world.lan.box(DVB_HOST).online = false;
  world.lan.box(ATSC_HOST).online = false;
  await world.hub.pollNow();
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.equal(world.fake.connectionStatus.message.de, 'Kein HDHomeRun antwortet');
});

test('a box moved to another address (DHCP) is found again by the discovery', async (t) => {
  const world = await createWorld({ timings: { rediscoverMs: 60_000 } });
  t.after(() => world.app.stop());
  await createDevices(world);
  const box = world.lan.box(DVB_HOST);
  world.lan.boxes.delete(DVB_HOST);
  const moved = new FakeBox('dvb', '192.0.2.40');
  moved.status = box.status;
  world.lan.boxes.set('192.0.2.40', moved);
  world.refreshReplies();
  await world.hub.pollNow();
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 0);
  world.clock.advance(60_000);
  await world.hub.pollNow();
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 1);
  const device = world.fake.discoveredDevices.find(
    (d) => d.external_id === boxIds(world.gladys, DVB).device,
  );
  assert.equal(device.params[0].value, '192.0.2.40');
  assert.equal(world.fake.discoveredDevices.length, 8, 'the same devices, no duplicate');
});

test('a normal reading cycle writes nothing at info level', async (t) => {
  const logs = captureLogs(t);
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  logs.clear();
  for (let i = 0; i < 3; i += 1) {
    world.clock.advance(30_000);
    await world.hub.pollNow();
  }
  assert.deepEqual(logs.loud(), []);
  assert.ok(!logs.lines.some((line) => line.includes('redacted')), 'DeviceAuth never logged');
});

test('the timer of the container reads the boxes, without onPoll', async (t) => {
  const world = await createWorld({
    timers: true,
    config: { poll_interval: '10', language: 'en' },
  });
  t.after(() => world.app.stop());
  await createDevices(world);
  const before = world.lan.requests.length;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  world.hub.schedulePoll();
  world.lan.box(ATSC_HOST).play(1, '2.1');
  t.mock.timers.tick(10_000);
  await world.hub.queue;
  assert.ok(world.lan.requests.length > before);
  assert.equal(stateOf(world, ATSC, 1, TUNER_KEYS.IN_USE), 1);
});

test('an old firmware without status.json: the box without its tuners', async (t) => {
  const lan = new FakeLan([new FakeBox('atsc', ATSC_HOST)]);
  lan.box(ATSC_HOST).hasStatus = false;
  const world = await createWorld({ lan });
  t.after(() => world.app.stop());
  await createDevices(world);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.ONLINE), 1);
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.IN_USE), 0);
  assert.equal(stateOf(world, ATSC, 0, TUNER_KEYS.IN_USE), undefined);
  const widget = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: boxIds(world.gladys, ATSC).device },
  });
  assert.match(widget.data.content.components[1].text, /update the firmware/);
});

test('a core without mediated discovery: the typed address still works', async (t) => {
  const world = await createWorld({ connect: false, config: { addresses: ATSC_HOST } });
  t.after(() => world.app.stop());
  t.mock.method(world.gladys, 'scanNetwork', async () => {
    const err = new Error('Forbidden');
    err.status = 403;
    throw err;
  });
  await world.gladys.connect();
  await world.app.ready;
  assert.equal(world.fake.discoveredDevices.length, 3);
  const ack = await world.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /automatic discovery unavailable/);
});

// --- Actions -------------------------------------------------------------------

test('channel scan: refused unless allowed, then started with the source, then announced', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  const device = tunerIds(world.gladys, ATSC, 1).device;

  let ack = await world.fake.action('start_channel_scan', { device });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /désactivés/);
  assert.deepEqual(world.lan.box(ATSC_HOST).scans, []);

  await world.fake.configUpdated({ ...world.fake.config, allow_channel_scan: true });
  ack = await world.fake.action('start_channel_scan', {});
  assert.equal(ack.success, false, 'two boxes: one must be chosen');
  assert.match(ack.error.en, /choose one/);

  ack = await world.fake.action('start_channel_scan', { device });
  assert.equal(ack.success, true, JSON.stringify(ack.error));
  assert.match(ack.data.message.fr, /Scan des chaînes lancé/);
  assert.deepEqual(world.lan.box(ATSC_HOST).scans, ['Antenna']);

  world.clock.advance(10_000);
  const again = await world.fake.sceneAction('start_channel_scan', { device });
  assert.equal(again.success, false);
  assert.match(again.error.en, /already running/);

  const widget = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: boxIds(world.gladys, ATSC).device },
  });
  assert.equal(widget.data.content.components[1].text, 'Channel scan: 0 %');

  world.lan.box(ATSC_HOST).finishScan(3);
  await world.hub.pollNow();
  assert.deepEqual(world.fake.sceneEvents.at(-1), {
    key: TRIGGERS.SCAN_FINISHED,
    data: {
      device: boxIds(world.gladys, ATSC).device,
      box: 'HDHomeRun CONNECT DUO (1050A1B2)',
      channels: 3,
    },
  });
  assert.equal(stateOf(world, ATSC, null, BOX_KEYS.CHANNELS), 3);
});

test('stream link of a channel: by number or name; unknown and encrypted refused', async (t) => {
  const world = await createWorld({
    config: { addresses: DVB_HOST, discovery: false, language: 'fr' },
  });
  t.after(() => world.app.stop());
  let ack = await world.fake.sceneAction('get_stream_url', { channel: 'france 2' });
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    box: 'HDHomeRun CONNECT QUATTRO (10A2C3D4)',
    channel: '2 France 2',
    url: `http://${DVB_HOST}:5004/auto/v2`,
  });
  ack = await world.fake.sceneAction('get_stream_url', { channel: '6' });
  assert.equal(ack.data.outputs.url, `http://${DVB_HOST}:5004/auto/v6`);
  ack = await world.fake.sceneAction('get_stream_url', { channel: '99' });
  assert.equal(ack.success, false);
  assert.match(ack.error.fr, /absente du plan/);
  ack = await world.fake.sceneAction('get_stream_url', { channel: '43' });
  assert.equal(ack.success, false);
  assert.match(ack.error.en, /encrypted/);
  ack = await world.fake.sceneAction('get_stream_url', { device: 'ext:other:box:FFFFFFFF' });
  assert.equal(ack.success, false);
});

test('tuners in use: a summary with a sentence; a box down is a failure', async (t) => {
  const world = await createWorld({
    config: { addresses: ATSC_HOST, discovery: false, language: 'fr' },
  });
  t.after(() => world.app.stop());
  let ack = await world.fake.sceneAction('get_tuners', {});
  assert.deepEqual(ack.data.outputs, {
    box: 'HDHomeRun CONNECT DUO (1050A1B2)',
    in_use: 1,
    total: 2,
    free: 1,
    channels: '5.1 KPIX-HD',
    sentence: '1 tuner(s) utilisé(s) sur 2, 5.1 KPIX-HD',
  });
  world.lan.box(ATSC_HOST).online = false;
  world.clock.advance(10_000);
  ack = await world.fake.sceneAction('get_tuners', {});
  assert.equal(ack.success, false);
  assert.equal(ack.error.fr, 'Ce HDHomeRun ne répond pas.');
});

test('test the connection: one line per box; nothing found is a failure', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const ack = await world.fake.action('test_connection', {});
  assert.equal(ack.success, true);
  assert.equal(
    ack.data.message.en,
    '2 HDHomeRun found · HDHomeRun CONNECT DUO (1050A1B2): 1/2 tuners in use, 4 channels · ' +
      'HDHomeRun CONNECT QUATTRO (10A2C3D4): 1/4 tuners in use, 6 channels',
  );
  const empty = await createWorld({ lan: new FakeLan([]) });
  t.after(() => empty.app.stop());
  const none = await empty.fake.action('test_connection', {});
  assert.equal(none.success, false);
  assert.match(none.error.fr, /Aucun HDHomeRun trouvé/);
});

// --- Widget --------------------------------------------------------------------

test('the widget: Gladys name, tiles, one row per tuner; settings hide tiles and signal', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  const id = boxIds(world.gladys, DVB).device;
  const renamed = { ...world.gladys.devices.find((d) => d.external_id === id), name: 'Salon TV' };
  await world.fake.deviceUpdated(renamed);

  const ack = await world.fake.widgetGet(WIDGET_KEY, { settings: { device: id }, language: 'fr' });
  const content = ack.data.content;
  assert.deepEqual(validateWidgetContent(content).errors ?? [], []);
  assert.equal(content.components[0].text, 'Salon TV');
  assert.equal(
    content.components[1].text,
    '1/4 tuners utilisés · 6 chaînes · mise à jour disponible',
  );
  assert.equal(content.components[2].value, '1/4');
  const rows = content.components.at(-1).items;
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[1], {
    label: 'Tuner 2',
    value: '2 France 2 · 192.0.2.51 · 78 %',
    icon: 'play-circle',
    color: 'warning',
  });
  assert.equal(rows[0].value, 'Libre');

  const lean = await world.fake.widgetGet(WIDGET_KEY, {
    settings: { device: id, show_tiles: false, show_signal: false },
  });
  assert.equal(lean.data.content.components.length, 3);
  assert.equal(lean.data.content.components[2].items[1].value, '2 France 2 · 192.0.2.51');

  const unset = await world.fake.widgetGet(WIDGET_KEY, { settings: {} });
  assert.match(unset.data.content.components[0].text, /Choose an HDHomeRun/);
});

// --- Regressions found in review -------------------------------------------------

test('overlapping reads never fire an event twice', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  world.lan.box(ATSC_HOST).play(1, '2.1');
  world.clock.advance(10_000);
  await Promise.all([
    world.hub.pollNow(),
    world.hub.tunersSummary(boxIds(world.gladys, ATSC).device),
    world.hub.rediscover(),
    world.hub.rediscover(),
  ]);
  assert.deepEqual(keys(world), [TRIGGERS.TUNER_STARTED, TRIGGERS.ALL_BUSY]);
});

test('a read that fails halfway changes nothing: the start is announced at the next one', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createDevices(world);
  const box = world.lan.box(ATSC_HOST);
  box.play(1, '2.1');
  const answer = box.answer.bind(box);
  box.answer = (method, path) =>
    path.startsWith('/lineup_status') ? { status: 500, body: '' } : answer(method, path);
  await world.hub.pollNow();
  assert.deepEqual(keys(world), []);
  box.answer = answer;
  await world.hub.pollNow();
  assert.deepEqual(keys(world), [TRIGGERS.TUNER_STARTED, TRIGGERS.ALL_BUSY]);
});

test('a box reached by a typed name and by the discovery stays on one address', async (t) => {
  const logs = captureLogs(t);
  const lan = new FakeLan([new FakeBox('atsc', ATSC_HOST)]);
  lan.boxes.set('tv.lan', lan.box(ATSC_HOST));
  const world = await createWorld({ lan, config: { addresses: 'tv.lan', language: 'en' } });
  t.after(() => world.app.stop());
  await createDevices(world);
  logs.clear();
  const published = world.fake.bodies('POST', '/discovered_device').length;
  for (let i = 0; i < 3; i += 1) {
    world.clock.advance(30_000);
    await world.hub.pollNow();
  }
  assert.deepEqual(logs.loud(), []);
  assert.equal(world.fake.bodies('POST', '/discovered_device').length, published);
  assert.equal(world.hub.boxes.size, 1);
});

test('an added box off at start: offline state and unreachable badge, then found again', async (t) => {
  const first = await createWorld();
  await createDevices(first);
  const devices = first.gladys.devices;
  await first.app.stop();
  const lan = defaultLan();
  lan.box(DVB_HOST).online = false;
  const world = await createWorld({ lan, devices, config: { discovery: false, language: 'en' } });
  t.after(() => world.app.stop());
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 0);
  const badges = world.fake.transports.filter((b) => b.transport === 'unreachable');
  assert.equal(badges.length, 5, 'the box and its four tuners');
  assert.equal(world.fake.discoveredDevices.length, 3, 'only what answers is proposed');
  lan.box(DVB_HOST).online = true;
  await world.hub.pollNow();
  await world.hub.pollNow();
  assert.equal(stateOf(world, DVB, null, BOX_KEYS.ONLINE), 1);
  assert.equal(stateOf(world, DVB, 1, TUNER_KEYS.IN_USE), 1);
  assert.equal(world.fake.discoveredDevices.length, 8);
});

test('a scan the box never starts announces no end', async (t) => {
  const world = await createWorld({
    config: { addresses: ATSC_HOST, discovery: false, allow_channel_scan: true },
  });
  t.after(() => world.app.stop());
  const box = world.lan.box(ATSC_HOST);
  box.answer = ((answer) => (method, path) =>
    method === 'POST' ? { status: 200, body: '' } : answer(method, path))(box.answer.bind(box));
  await world.hub.startChannelScan();
  await world.hub.pollNow();
  world.clock.advance(61_000);
  await world.hub.pollNow();
  assert.deepEqual(keys(world), []);
});

test('a placeholder whose devices are deleted is forgotten; aliases are asked again after a scan', async (t) => {
  const first = await createWorld();
  await createDevices(first);
  const devices = first.gladys.devices;
  await first.app.stop();
  const lan = defaultLan();
  lan.box(DVB_HOST).online = false;
  const world = await createWorld({ lan, devices, config: { discovery: false, language: 'en' } });
  t.after(() => world.app.stop());
  assert.ok(world.hub.boxes.get(DVB).placeholder);
  for (const device of world.gladys.devices.filter((d) => d.external_id.includes(DVB))) {
    await world.fake.deviceDeleted(device);
  }
  await world.hub.pollNow();
  assert.equal(world.hub.boxes.has(DVB), false);

  world.hub.aliases.set('192.0.2.77', ATSC);
  await world.hub.scan();
  assert.equal(world.hub.aliases.size, 0);
});
