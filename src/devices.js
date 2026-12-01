// -----------------------------------------------------------------------------
// The Gladys devices, proposed in the Discovery tab.
//
// One per tuner box (`box:<DeviceID>`):
//   online            input/binary              1 the box answers
//   tuners_in_use     counter-sensor/integer    tuners busy now
//   tuner_count       counter-sensor/integer    tuners of the box
//   channels          counter-sensor/integer    channels of the lineup
//   update_available  input/binary              1 a firmware update is offered
//   firmware          text/text                 firmware version
//
// One per tuner (`tuner:<DeviceID>-<index>`, index 0-based like `tuner0`):
//   in_use            input/binary              1 the tuner plays a channel
//   channel           text/text                 "5.1 WCVB-HD", "—" when free
//   client            text/text                 address of the client, "—" when free
//   signal_strength   signal/integer (percent)  0 when free
//   signal_quality    signal/integer (percent)  0 when free
//   symbol_quality    signal/integer (percent)  0 when free
//
// The DeviceID is printed on the box and never changes: a new IP address
// keeps the devices, their history and their scenes. Published with
// should_poll: false: the integration reads the boxes on its own timer.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CAT,
  DEVICE_FEATURE_TYPES as TYPE,
} from '@gladysassistant/integration-sdk';

export const BOX_TYPE = 'box';
export const TUNER_TYPE = 'tuner';

// Suffixes of the feature external ids: permanent once published.
export const BOX_KEYS = Object.freeze({
  ONLINE: 'online',
  IN_USE: 'tuners_in_use',
  TUNER_COUNT: 'tuner_count',
  CHANNELS: 'channels',
  UPDATE: 'update_available',
  FIRMWARE: 'firmware',
});

export const TUNER_KEYS = Object.freeze({
  IN_USE: 'in_use',
  CHANNEL: 'channel',
  CLIENT: 'client',
  STRENGTH: 'signal_strength',
  QUALITY: 'signal_quality',
  SYMBOL: 'symbol_quality',
});

// A text state is never empty, or Gladys ignores it.
export const NONE = '—';

export const MAX_TUNERS = 16;
export const MAX_CHANNELS = 10_000;

// Feature names, in the language chosen in the configuration (Gladys does not
// tell a device integration the user's language). Frozen at creation in Gladys.
export const NAMES = {
  en: {
    [BOX_KEYS.ONLINE]: 'Reachable',
    [BOX_KEYS.IN_USE]: 'Tuners in use',
    [BOX_KEYS.TUNER_COUNT]: 'Tuners',
    [BOX_KEYS.CHANNELS]: 'Channels',
    [BOX_KEYS.UPDATE]: 'Firmware update available',
    [BOX_KEYS.FIRMWARE]: 'Firmware',
    [TUNER_KEYS.IN_USE]: 'In use',
    [TUNER_KEYS.CHANNEL]: 'Channel',
    [TUNER_KEYS.CLIENT]: 'Client',
    [TUNER_KEYS.STRENGTH]: 'Signal strength',
    [TUNER_KEYS.QUALITY]: 'Signal quality',
    [TUNER_KEYS.SYMBOL]: 'Symbol quality',
  },
  fr: {
    [BOX_KEYS.ONLINE]: 'Joignable',
    [BOX_KEYS.IN_USE]: 'Tuners utilisés',
    [BOX_KEYS.TUNER_COUNT]: 'Tuners',
    [BOX_KEYS.CHANNELS]: 'Chaînes',
    [BOX_KEYS.UPDATE]: 'Mise à jour disponible',
    [BOX_KEYS.FIRMWARE]: 'Firmware',
    [TUNER_KEYS.IN_USE]: 'Utilisé',
    [TUNER_KEYS.CHANNEL]: 'Chaîne',
    [TUNER_KEYS.CLIENT]: 'Client',
    [TUNER_KEYS.STRENGTH]: 'Force du signal',
    [TUNER_KEYS.QUALITY]: 'Qualité du signal',
    [TUNER_KEYS.SYMBOL]: 'Qualité des symboles',
  },
  de: {
    [BOX_KEYS.ONLINE]: 'Erreichbar',
    [BOX_KEYS.IN_USE]: 'Belegte Tuner',
    [BOX_KEYS.TUNER_COUNT]: 'Tuner',
    [BOX_KEYS.CHANNELS]: 'Sender',
    [BOX_KEYS.UPDATE]: 'Firmware-Update verfügbar',
    [BOX_KEYS.FIRMWARE]: 'Firmware',
    [TUNER_KEYS.IN_USE]: 'Belegt',
    [TUNER_KEYS.CHANNEL]: 'Sender',
    [TUNER_KEYS.CLIENT]: 'Client',
    [TUNER_KEYS.STRENGTH]: 'Signalstärke',
    [TUNER_KEYS.QUALITY]: 'Signalqualität',
    [TUNER_KEYS.SYMBOL]: 'Symbolqualität',
  },
  es: {
    [BOX_KEYS.ONLINE]: 'Accesible',
    [BOX_KEYS.IN_USE]: 'Sintonizadores en uso',
    [BOX_KEYS.TUNER_COUNT]: 'Sintonizadores',
    [BOX_KEYS.CHANNELS]: 'Canales',
    [BOX_KEYS.UPDATE]: 'Actualización disponible',
    [BOX_KEYS.FIRMWARE]: 'Firmware',
    [TUNER_KEYS.IN_USE]: 'En uso',
    [TUNER_KEYS.CHANNEL]: 'Canal',
    [TUNER_KEYS.CLIENT]: 'Cliente',
    [TUNER_KEYS.STRENGTH]: 'Intensidad de la señal',
    [TUNER_KEYS.QUALITY]: 'Calidad de la señal',
    [TUNER_KEYS.SYMBOL]: 'Calidad de los símbolos',
  },
};

export const TUNER_WORD = { en: 'Tuner', fr: 'Tuner', de: 'Tuner', es: 'Sintonizador' };

export const boxIds = (gladys, deviceId) => gladys.externalIds(BOX_TYPE, deviceId);
export const tunerIds = (gladys, deviceId, index) =>
  gladys.externalIds(TUNER_TYPE, `${deviceId}-${index}`);

/** The box (and tuner) a device external id names: `{ deviceId, index }`, null otherwise. */
export function parseDeviceExternalId(externalId) {
  const match = String(externalId ?? '').match(/:(box|tuner):([0-9A-F]{8})(?:-(\d{1,2}))?$/);
  if (!match || (match[1] === TUNER_TYPE) !== (match[3] !== undefined)) {
    return null;
  }
  return { deviceId: match[2], index: match[3] === undefined ? null : Number(match[3]) };
}

const sensor = (name, externalId, category, type, extra) => ({
  name,
  external_id: externalId,
  category,
  type,
  read_only: true,
  has_feedback: false,
  ...extra,
});

const binary = (name, externalId) =>
  sensor(name, externalId, CAT.INPUT, TYPE.SENSOR.BINARY, { keep_history: true, min: 0, max: 1 });

const counter = (name, externalId, max, keepHistory = true) =>
  sensor(name, externalId, CAT.COUNTER_SENSOR, TYPE.SENSOR.INTEGER, {
    keep_history: keepHistory,
    min: 0,
    max,
  });

const text = (name, externalId) =>
  // min/max NOT NULL in the core, even for a text: 422 on "Add to Gladys" without them.
  sensor(name, externalId, CAT.TEXT, TYPE.TEXT.TEXT, { keep_history: false, min: 0, max: 0 });

const signal = (name, externalId) =>
  sensor(name, externalId, CAT.SIGNAL, TYPE.SIGNAL.QUALITY, {
    keep_history: true,
    unit: 'percent',
    min: 0,
    max: 100,
  });

/** "HDHomeRun CONNECT DUO (1050ABCD)". */
export const boxName = (info) => `${info.name} (${info.deviceId})`;

/**
 * The discovery payload of a box.
 * @param {object} gladys
 * @param {{ info: object, host: string }} box
 * @param {string} language
 */
export function buildBoxDevice(gladys, box, language = 'en') {
  const { info } = box;
  const ids = boxIds(gladys, info.deviceId);
  const names = NAMES[language] ?? NAMES.en;
  return {
    name: boxName(info),
    external_id: ids.device,
    model: info.model || 'HDHomeRun',
    should_poll: false,
    params: [
      { name: 'IP_ADDRESS', value: box.host },
      { name: 'DEVICE_ID', value: info.deviceId },
      ...(info.firmwareName ? [{ name: 'FIRMWARE_NAME', value: info.firmwareName }] : []),
    ],
    features: [
      binary(names[BOX_KEYS.ONLINE], ids.feature(BOX_KEYS.ONLINE)),
      counter(names[BOX_KEYS.IN_USE], ids.feature(BOX_KEYS.IN_USE), MAX_TUNERS),
      counter(names[BOX_KEYS.TUNER_COUNT], ids.feature(BOX_KEYS.TUNER_COUNT), MAX_TUNERS, false),
      counter(names[BOX_KEYS.CHANNELS], ids.feature(BOX_KEYS.CHANNELS), MAX_CHANNELS),
      binary(names[BOX_KEYS.UPDATE], ids.feature(BOX_KEYS.UPDATE)),
      text(names[BOX_KEYS.FIRMWARE], ids.feature(BOX_KEYS.FIRMWARE)),
    ],
  };
}

/** The discovery payload of one tuner of a box. */
export function buildTunerDevice(gladys, box, index, language = 'en') {
  const { info } = box;
  const ids = tunerIds(gladys, info.deviceId, index);
  const names = NAMES[language] ?? NAMES.en;
  const word = TUNER_WORD[language] ?? TUNER_WORD.en;
  return {
    name: `${boxName(info)} · ${word} ${index + 1}`,
    external_id: ids.device,
    model: info.model || 'HDHomeRun',
    should_poll: false,
    params: [
      { name: 'DEVICE_ID', value: info.deviceId },
      { name: 'TUNER', value: String(index) },
    ],
    features: [
      binary(names[TUNER_KEYS.IN_USE], ids.feature(TUNER_KEYS.IN_USE)),
      text(names[TUNER_KEYS.CHANNEL], ids.feature(TUNER_KEYS.CHANNEL)),
      text(names[TUNER_KEYS.CLIENT], ids.feature(TUNER_KEYS.CLIENT)),
      signal(names[TUNER_KEYS.STRENGTH], ids.feature(TUNER_KEYS.STRENGTH)),
      signal(names[TUNER_KEYS.QUALITY], ids.feature(TUNER_KEYS.QUALITY)),
      signal(names[TUNER_KEYS.SYMBOL], ids.feature(TUNER_KEYS.SYMBOL)),
    ],
  };
}

/** Every device of a box: the box, then its tuners. */
export function buildDevices(gladys, box, language) {
  const count = Math.min(box.info.tunerCount, MAX_TUNERS);
  return [
    buildBoxDevice(gladys, box, language),
    ...Array.from({ length: count }, (_, index) => buildTunerDevice(gladys, box, index, language)),
  ];
}

/**
 * The states of a box and of its tuners: `[{ device, states }]`, `device`
 * the external id of the device they belong to.
 * @param {object} gladys
 * @param {object} box the hub's view of a box (src/hub.js)
 */
export function boxStates(gladys, box) {
  const { info } = box;
  const ids = boxIds(gladys, info.deviceId);
  const online = box.error === null;
  const result = [
    {
      device: ids.device,
      states: [{ device_feature_external_id: ids.feature(BOX_KEYS.ONLINE), state: online ? 1 : 0 }],
    },
  ];
  if (!online) {
    return result;
  }
  const add = (key, value) =>
    result[0].states.push({ device_feature_external_id: ids.feature(key), ...value });
  const busy = box.tuners.filter((tuner) => tuner.busy).length;
  add(BOX_KEYS.IN_USE, { state: Math.min(busy, MAX_TUNERS) });
  add(BOX_KEYS.TUNER_COUNT, { state: Math.min(info.tunerCount, MAX_TUNERS) });
  if (box.channels !== null) {
    add(BOX_KEYS.CHANNELS, { state: Math.min(box.channels.length, MAX_CHANNELS) });
  }
  add(BOX_KEYS.UPDATE, { state: info.upgrade ? 1 : 0 });
  add(BOX_KEYS.FIRMWARE, { text: info.firmware || NONE });

  for (const tuner of box.tuners) {
    if (tuner.index >= Math.min(info.tunerCount, MAX_TUNERS)) {
      continue;
    }
    const t = tunerIds(gladys, info.deviceId, tuner.index);
    const id = (key) => t.feature(key);
    result.push({
      device: t.device,
      states: [
        { device_feature_external_id: id(TUNER_KEYS.IN_USE), state: tuner.busy ? 1 : 0 },
        { device_feature_external_id: id(TUNER_KEYS.CHANNEL), text: tuner.channel || NONE },
        { device_feature_external_id: id(TUNER_KEYS.CLIENT), text: tuner.client || NONE },
        { device_feature_external_id: id(TUNER_KEYS.STRENGTH), state: tuner.strength ?? 0 },
        { device_feature_external_id: id(TUNER_KEYS.QUALITY), state: tuner.quality ?? 0 },
        { device_feature_external_id: id(TUNER_KEYS.SYMBOL), state: tuner.symbol ?? 0 },
      ],
    });
  }
  return result;
}
