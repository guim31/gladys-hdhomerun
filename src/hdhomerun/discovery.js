// -----------------------------------------------------------------------------
// The HDHomeRun discovery protocol (UDP port 65001), as libhdhomerun
// implements it (LGPL, https://github.com/Silicondust/libhdhomerun,
// hdhomerun_pkt.h / hdhomerun_discover.c):
//
//   packet  = type (uint16 BE) · payload length (uint16 BE) · payload · CRC32 (LE)
//   payload = tag (uint8) · length (1 byte < 128, else 2 bytes) · value, repeated
//
// The request (type 0x0002) asks for any tuner (device type 0x00000001) with
// the wildcard id 0xFFFFFFFF; every box answers (type 0x0003) in unicast to
// the emitter with its id, its tuner count and the base URL of its HTTP API.
//
// The integration container sits on a bridge network: its broadcast never
// reaches the LAN and the replies go to the emitter. So the core broadcasts
// (mediated `udp-active-broadcast` discovery, port declared in the manifest
// `network_discovery`): the integration forges the request, the core relays
// the raw replies.
// -----------------------------------------------------------------------------

export const DISCOVER_PORT = 65001;
export const SCAN_TIMEOUT_SECONDS = 3;

export const PACKET_TYPES = Object.freeze({ DISCOVER_REQUEST: 0x0002, DISCOVER_REPLY: 0x0003 });

export const TAGS = Object.freeze({
  DEVICE_TYPE: 0x01,
  DEVICE_ID: 0x02,
  TUNER_COUNT: 0x10,
  LINEUP_URL: 0x27,
  BASE_URL: 0x2a,
});

const DEVICE_TYPE_TUNER = 0x00000001;
const WILDCARD = 0xffffffff;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/** The Ethernet CRC32 (the one of zlib), as the protocol uses it. */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function tag(id, value) {
  if (value.length >= 0x4000) {
    throw new RangeError('tag value too long');
  }
  const length =
    value.length < 0x80
      ? Buffer.from([value.length])
      : Buffer.from([(value.length & 0x7f) | 0x80, value.length >> 7]);
  return Buffer.concat([Buffer.from([id]), length, value]);
}

const uint32 = (value) => {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value >>> 0);
  return buffer;
};

/** A whole packet: header, payload, CRC. */
export function encodePacket(type, tags) {
  const payload = Buffer.concat(tags.map(([id, value]) => tag(id, value)));
  const header = Buffer.alloc(4);
  header.writeUInt16BE(type, 0);
  header.writeUInt16BE(payload.length, 2);
  const body = Buffer.concat([header, payload]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32LE(crc32(body));
  return Buffer.concat([body, crc]);
}

/** The discovery request: any tuner, any id (12 bytes of payload). */
export function discoverRequest() {
  return encodePacket(PACKET_TYPES.DISCOVER_REQUEST, [
    [TAGS.DEVICE_TYPE, uint32(DEVICE_TYPE_TUNER)],
    [TAGS.DEVICE_ID, uint32(WILDCARD)],
  ]);
}

/** `scanNetwork('udp-active-broadcast', …)` options. */
export const scanRequest = () => ({
  port: DISCOVER_PORT,
  payload: discoverRequest(),
  timeoutSeconds: SCAN_TIMEOUT_SECONDS,
});

/**
 * Decode one packet; null when it is truncated or its CRC is wrong.
 * @returns {{ type: number, tags: Map<number, Buffer> }|null}
 */
export function decodePacket(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return null;
  }
  const type = buffer.readUInt16BE(0);
  const length = buffer.readUInt16BE(2);
  if (buffer.length < 4 + length + 4) {
    return null;
  }
  const body = buffer.subarray(0, 4 + length);
  if (buffer.readUInt32LE(4 + length) !== crc32(body)) {
    return null;
  }
  const tags = new Map();
  let offset = 4;
  const end = 4 + length;
  while (offset < end) {
    const id = buffer[offset];
    let size = buffer[offset + 1];
    offset += 2;
    if (size === undefined) {
      return null;
    }
    if (size & 0x80) {
      if (offset >= end) {
        return null;
      }
      size = (size & 0x7f) | (buffer[offset] << 7);
      offset += 1;
    }
    if (offset + size > end) {
      return null;
    }
    if (!tags.has(id)) {
      tags.set(id, buffer.subarray(offset, offset + size));
    }
    offset += size;
  }
  return { type, tags };
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** The 8 hexadecimal digits of a device id, as the boxes print it. */
export const formatDeviceId = (value) => (value >>> 0).toString(16).toUpperCase().padStart(8, '0');

/**
 * The tuner boxes that answered a discovery scan: `[{ host, deviceId,
 * tunerCount, baseUrl }]`, one per device id. A legacy box (no HTTP API, no
 * base URL tag) or a storage device (an HDHomeRun DVR) is skipped.
 * @param {Array} replies raw results `[{ source_ip, source_port, payload_base64 }]`
 */
export function parseScanReplies(replies) {
  const found = new Map();
  for (const reply of Array.isArray(replies) ? replies : []) {
    if (!reply || typeof reply.source_ip !== 'string' || !IPV4.test(reply.source_ip)) {
      continue;
    }
    const packet = decodePacket(Buffer.from(String(reply.payload_base64 ?? ''), 'base64'));
    if (!packet || packet.type !== PACKET_TYPES.DISCOVER_REPLY) {
      continue;
    }
    const type = packet.tags.get(TAGS.DEVICE_TYPE);
    const id = packet.tags.get(TAGS.DEVICE_ID);
    const base = packet.tags.get(TAGS.BASE_URL);
    if (!type || type.length !== 4 || type.readUInt32BE(0) !== DEVICE_TYPE_TUNER) {
      continue;
    }
    if (!id || id.length !== 4 || !base) {
      continue;
    }
    const deviceId = formatDeviceId(id.readUInt32BE(0));
    if (found.has(deviceId)) {
      continue;
    }
    const tuners = packet.tags.get(TAGS.TUNER_COUNT);
    found.set(deviceId, {
      // The address the reply came from: the base URL may name another
      // interface, the source is the one that answered.
      host: reply.source_ip,
      deviceId,
      tunerCount: tuners && tuners.length === 1 ? tuners[0] : null,
      baseUrl: base.toString('latin1'),
    });
  }
  return [...found.values()];
}
