import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ERROR_KINDS,
  HdhomerunClient,
  HdhomerunError,
  normalizeDiscover,
  normalizeStatus,
} from '../src/hdhomerun/client.js';
import { ATSC_HOST, DVB_HOST, defaultLan } from './helpers/fakeHdhomerun.js';

test('discover.json: model, firmware, tuners, update offered; DeviceAuth never kept', async () => {
  const lan = defaultLan();
  const atsc = await new HdhomerunClient({ host: ATSC_HOST, request: lan.request }).discover();
  assert.deepEqual(atsc, {
    deviceId: '1050A1B2',
    name: 'HDHomeRun CONNECT DUO',
    model: 'HDHR5-2US',
    firmwareName: 'hdhomerun5_atsc',
    firmware: '20231214',
    tunerCount: 2,
    upgrade: null,
  });
  const dvb = await new HdhomerunClient({ host: DVB_HOST, request: lan.request }).discover();
  assert.equal(dvb.tunerCount, 4);
  assert.equal(dvb.upgrade, '20240410');
  assert.ok(!JSON.stringify(dvb).includes('redacted'));
});

test('status.json: busy tuners with channel, client and signal; idle ones empty', async () => {
  const lan = defaultLan();
  const tuners = await new HdhomerunClient({ host: ATSC_HOST, request: lan.request }).status();
  assert.deepEqual(tuners, [
    {
      index: 0,
      busy: true,
      channel: '5.1 KPIX-HD',
      channelNumber: '5.1',
      channelName: 'KPIX-HD',
      client: '192.0.2.50',
      strength: 91,
      quality: 100,
      symbol: 100,
    },
    {
      index: 1,
      busy: false,
      channel: '',
      channelNumber: '',
      channelName: '',
      client: '',
      strength: null,
      quality: null,
      symbol: null,
    },
  ]);
  // Other resources are ignored; a tuner tuned by frequency only is busy.
  const odd = normalizeStatus([
    { Resource: 'transcode0' },
    { Resource: 'tuner1', Frequency: 474000000, SignalStrengthPercent: 140 },
  ]);
  assert.equal(odd.length, 1);
  assert.equal(odd[0].channel, '474 MHz');
  assert.equal(odd[0].strength, 100);
});

test('lineup: guide number, name and stream link; encrypted channels have no link', async () => {
  const lan = defaultLan();
  const lineup = await new HdhomerunClient({ host: DVB_HOST, request: lan.request }).lineup();
  assert.equal(lineup.length, 6);
  assert.deepEqual(lineup[1], {
    number: '2',
    name: 'France 2',
    url: `http://${DVB_HOST}:5004/auto/v2`,
    hd: true,
    drm: false,
  });
  assert.equal(lineup[5].url, null);
  assert.equal(lineup[5].drm, true);
});

test('errors: unreachable, not an HDHomeRun, HTTP', async () => {
  const lan = defaultLan();
  const kind = async (promise) => {
    try {
      await promise;
    } catch (err) {
      assert.ok(err instanceof HdhomerunError);
      return err.kind;
    }
    return null;
  };
  const nobody = new HdhomerunClient({ host: '192.0.2.99', request: lan.request });
  assert.equal(await kind(nobody.discover()), ERROR_KINDS.UNREACHABLE);
  const html = new HdhomerunClient({
    host: ATSC_HOST,
    request: async () => ({ status: 200, body: '<html>router</html>' }),
  });
  assert.equal(await kind(html.discover()), ERROR_KINDS.NOT_HDHOMERUN);
  const missing = new HdhomerunClient({
    host: ATSC_HOST,
    request: async () => ({ status: 404, body: '' }),
  });
  assert.equal(await kind(missing.status()), ERROR_KINDS.NOT_HDHOMERUN);
  const broken = new HdhomerunClient({
    host: ATSC_HOST,
    request: async () => ({ status: 500, body: '' }),
  });
  assert.equal(await kind(broken.lineup()), ERROR_KINDS.HTTP);
  assert.throws(() => normalizeDiscover({ DeviceID: 'xyz' }), HdhomerunError);
});
