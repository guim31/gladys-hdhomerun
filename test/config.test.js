import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig, parseAddress, parseAddresses } from '../src/config.js';

test('addresses: IPs, names, URLs copied from the browser; duplicates dropped', () => {
  assert.equal(parseAddress('192.0.2.20'), '192.0.2.20');
  assert.equal(parseAddress(' http://192.0.2.20/ '), '192.0.2.20');
  assert.equal(parseAddress('hdhomerun.local'), 'hdhomerun.local');
  assert.equal(parseAddress('192.0.2.20:8080'), '192.0.2.20:8080');
  assert.equal(parseAddress('https://192.0.2.20'), null);
  assert.equal(parseAddress('http://user:pass@192.0.2.20'), null);
  assert.deepEqual(parseAddresses('192.0.2.20, 192.0.2.21;192.0.2.20 http://x:y@z'), {
    hosts: ['192.0.2.20', '192.0.2.21'],
    invalid: ['http://x:y@z'],
  });
});

test('defaults, and the booleans as Gladys may send them', () => {
  assert.deepEqual(normalizeConfig({}), {
    hosts: [],
    invalid: [],
    discovery: true,
    pollIntervalMs: 30_000,
    allowChannelScan: false,
    language: DEFAULT_CONFIG.language,
  });
  const config = normalizeConfig({
    discovery: 'false',
    allow_channel_scan: 'true',
    poll_interval: '10',
    language: 'de',
  });
  assert.equal(config.discovery, false);
  assert.equal(config.allowChannelScan, true);
  assert.equal(config.pollIntervalMs, 10_000);
  assert.equal(config.language, 'de');
  assert.equal(normalizeConfig({ poll_interval: '5', language: 'it' }).pollIntervalMs, 30_000);
  assert.equal(normalizeConfig(null).language, 'fr');
});
