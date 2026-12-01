import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCOVER_PORT,
  PACKET_TYPES,
  TAGS,
  crc32,
  decodePacket,
  discoverRequest,
  encodePacket,
  parseScanReplies,
  scanRequest,
} from '../src/hdhomerun/discovery.js';
import { ATSC_HOST, FakeBox } from './helpers/fakeHdhomerun.js';

test('the CRC is the Ethernet CRC32', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('the discovery request is the one libhdhomerun sends', () => {
  // type 0002, length 000c, device type tag (01 04 00000001), device id tag
  // (02 04 ffffffff), then the CRC32 in little endian.
  const packet = discoverRequest();
  assert.equal(packet.subarray(0, 16).toString('hex'), '0002000c010400000001' + '0204ffffffff');
  assert.equal(packet.length, 20);
  assert.equal(packet.readUInt32LE(16), crc32(packet.subarray(0, 16)));
  const options = scanRequest();
  assert.equal(options.port, DISCOVER_PORT);
  assert.ok(options.payload.length <= 512, 'the core accepts 512 bytes at most');
});

test('a reply gives the device id, the tuner count and the address that answered', () => {
  const box = new FakeBox('atsc', ATSC_HOST);
  const reply = box.discoveryReply();
  assert.deepEqual(parseScanReplies([reply, reply]), [
    { host: ATSC_HOST, deviceId: '1050A1B2', tunerCount: 2, baseUrl: `http://${ATSC_HOST}:80` },
  ]);
});

test('broken, foreign, legacy and storage replies are skipped', () => {
  const box = new FakeBox('atsc', ATSC_HOST);
  const good = Buffer.from(box.discoveryReply().payload_base64, 'base64');
  const badCrc = Buffer.from(good);
  badCrc[badCrc.length - 1] ^= 0xff;
  const id = Buffer.from([0x10, 0x50, 0xa1, 0xb2]);
  const legacy = encodePacket(PACKET_TYPES.DISCOVER_REPLY, [
    [TAGS.DEVICE_TYPE, Buffer.from([0, 0, 0, 1])],
    [TAGS.DEVICE_ID, id],
  ]);
  const storage = encodePacket(PACKET_TYPES.DISCOVER_REPLY, [
    [TAGS.DEVICE_TYPE, Buffer.from([0, 0, 0, 5])],
    [TAGS.DEVICE_ID, id],
    [TAGS.BASE_URL, Buffer.from('http://192.0.2.30:80')],
  ]);
  const replies = [badCrc, good.subarray(0, 10), legacy, storage, discoverRequest()].map(
    (buffer) => ({
      source_ip: ATSC_HOST,
      source_port: 65001,
      payload_base64: buffer.toString('base64'),
    }),
  );
  replies.push({ source_ip: 'not-an-ip', payload_base64: good.toString('base64') }, null);
  assert.deepEqual(parseScanReplies(replies), []);
  assert.deepEqual(parseScanReplies('nope'), []);
});

test('a long tag value uses the two-byte length', () => {
  const long = Buffer.alloc(200, 0x41);
  const packet = encodePacket(PACKET_TYPES.DISCOVER_REPLY, [[TAGS.BASE_URL, long]]);
  assert.equal(packet[5], (200 & 0x7f) | 0x80);
  assert.equal(packet[6], 200 >> 7);
  assert.deepEqual(decodePacket(packet).tags.get(TAGS.BASE_URL), long);
});
