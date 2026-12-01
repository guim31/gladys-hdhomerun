// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys, a fake LAN of HDHomeRun boxes
// and a manual clock, with the integration wired on top through
// registerHandlers. No timer runs: the tests read the boxes with
// `world.hub.pollNow()`. (Adapted from guim31/gladys-tvheadend.)
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { boxIds, tunerIds } from '../../src/devices.js';
import { ATSC_HOST, DVB_HOST, FakeBox, FakeLan, defaultLan } from './fakeHdhomerun.js';

// The integration logs every change; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

export const SCAN = 'udp-active-broadcast';

export function createClock(start = Date.UTC(2026, 10, 20, 19, 0, 0)) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

export const CONFIG = { addresses: '', discovery: true, language: 'en' };

export async function createWorld({
  clock = createClock(),
  lan = defaultLan(),
  config = CONFIG,
  devices = [],
  connect = true,
  timings = {},
  timers = false,
} = {}) {
  const gladys = createFakeGladys({ config, devices, scanResults: { [SCAN]: lan.replies() } });
  const app = registerHandlers(gladys, { request: lan.request, timers, timings, now: clock.now });
  const world = { gladys, fake: gladys.fake, lan, app, hub: app.hub, clock };
  /** What the core would relay now (boxes switched off do not answer). */
  world.refreshReplies = () => {
    gladys.fake.scanResults[SCAN] = lan.replies();
  };
  if (connect) {
    await gladys.connect();
    await app.ready;
  }
  return world;
}

/** Add the discovered devices in Gladys, as the user would. */
export async function createDevices(world) {
  for (const device of world.fake.discoveredDevices) {
    if (!world.gladys.devices.some((d) => d.external_id === device.external_id)) {
      await world.fake.deviceCreated(device);
    }
  }
}

export const boxOf = (world, host) => world.lan.box(host);

/** The last state published for a feature of a box (`index` null) or of a tuner. */
export function stateOf(world, deviceId, index, key) {
  const ids =
    index === null ? boxIds(world.gladys, deviceId) : tunerIds(world.gladys, deviceId, index);
  const id = ids.feature(key);
  const last = world.fake.states.filter((s) => s.device_feature_external_id === id).at(-1);
  return last ? (last.text ?? last.state) : undefined;
}

export { ATSC_HOST, DVB_HOST, FakeBox, FakeLan, defaultLan };
