// -----------------------------------------------------------------------------
// Dashboard widget (manifest `widgets`, Gladys 5.1+): `tuners`.
//
// The use case: before starting a recording or a second TV, a glance at the
// wall tablet tells which tuners are free, what the others play and for
// whom, and whether the signal holds. Heading: the box (its Gladys name);
// caption: tuners in use and channels, or the scan progress, the error, an
// update offered; two tiles (in use, channels), hidden by a setting; one row
// per tuner, its signal hidden by another setting.
//
// Budget (8 components, 2 texts): 2 texts, 2 tiles, 1 status list.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { TUNER_WORD } from './devices.js';
import { ERROR_TEXT, pick } from './texts.js';

export const TEXT = {
  pick: {
    en: 'Choose an HDHomeRun in the settings of this widget.',
    fr: 'Choisissez un HDHomeRun dans les réglages de ce widget.',
    de: 'Wähle ein HDHomeRun in den Einstellungen dieses Widgets.',
    es: 'Elija un HDHomeRun en los ajustes de este widget.',
  },
  unknown: {
    en: 'This HDHomeRun is not found any more.',
    fr: "Ce HDHomeRun n'est plus trouvé.",
    de: 'Dieses HDHomeRun wird nicht mehr gefunden.',
    es: 'Este HDHomeRun ya no se encuentra.',
  },
  inUse: { en: 'In use', fr: 'Utilisés', de: 'Belegt', es: 'En uso' },
  channels: { en: 'Channels', fr: 'Chaînes', de: 'Sender', es: 'Canales' },
  free: { en: 'Free', fr: 'Libre', de: 'Frei', es: 'Libre' },
  summary: {
    en: '{busy}/{total} tuners in use · {channels} channels',
    fr: '{busy}/{total} tuners utilisés · {channels} chaînes',
    de: '{busy}/{total} Tuner belegt · {channels} Sender',
    es: '{busy}/{total} sintonizadores en uso · {channels} canales',
  },
  scanning: {
    en: 'Channel scan: {progress} %',
    fr: 'Scan des chaînes : {progress} %',
    de: 'Sendersuchlauf: {progress} %',
    es: 'Búsqueda de canales: {progress} %',
  },
  update: {
    en: 'update available',
    fr: 'mise à jour disponible',
    de: 'Update verfügbar',
    es: 'actualización disponible',
  },
  noStatus: {
    en: 'tuners unknown: update the firmware',
    fr: 'tuners inconnus : mettez à jour le firmware',
    de: 'Tuner unbekannt: Aktualisiere die Firmware',
    es: 'sintonizadores desconocidos: actualice el firmware',
  },
};

const fill = (template, values) =>
  template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''));

const fit = (text, max) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const message = (text, language) => ({
  ttl_seconds: 300,
  components: [{ type: 'text', variant: 'body', text: pick(text, language) }],
});

/** A setting left untouched is on. */
const isOn = (value) => value !== false && value !== 'false';

async function get(hub, { settings = {}, language = 'en' } = {}) {
  if (!settings.device) {
    return message(TEXT.pick, language);
  }
  let box;
  try {
    box = hub.resolveBox(settings.device);
  } catch {
    return message(TEXT.unknown, language);
  }
  const busy = box.tuners.filter((tuner) => tuner.busy).length;
  const total = box.info.tunerCount;
  const channels = box.channels?.length ?? 0;
  const scan = hub.isScanning(box) ? (box.lineupStatus ?? {}) : null;

  const caption = box.error
    ? pick(ERROR_TEXT[box.error.kind], language)
    : [
        scan
          ? fill(pick(TEXT.scanning, language), {
              progress: scan.scanning ? (scan.progress ?? 0) : 0,
            })
          : fill(pick(TEXT.summary, language), { busy, total, channels }),
        box.statusMissing ? pick(TEXT.noStatus, language) : null,
        box.info.upgrade ? pick(TEXT.update, language) : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const components = [
    { type: 'text', variant: 'heading', text: fit(hub.displayName(box), 40) },
    { type: 'text', variant: 'caption', text: fit(caption, 80) },
  ];
  if (!box.error && isOn(settings.show_tiles)) {
    components.push(
      {
        type: 'value',
        value: `${busy}/${total}`,
        label: pick(TEXT.inUse, language),
        icon: 'tv',
        color: total > 0 && busy >= total ? WIDGET_COLORS.WARNING : WIDGET_COLORS.PRIMARY,
      },
      {
        type: 'value',
        value: channels,
        label: pick(TEXT.channels, language),
        icon: 'list',
        color: WIDGET_COLORS.NEUTRAL,
      },
    );
  }
  if (!box.error && box.tuners.length > 0) {
    const signal = isOn(settings.show_signal);
    const word = pick(TUNER_WORD, language);
    components.push({
      type: 'status',
      items: box.tuners.slice(0, 10).map((tuner) => ({
        label: `${word} ${tuner.index + 1}`,
        value: tuner.busy
          ? fit(
              [
                tuner.channel,
                tuner.client,
                signal && tuner.strength !== null ? `${tuner.strength} %` : null,
              ]
                .filter(Boolean)
                .join(' · ') || '—',
              40,
            )
          : pick(TEXT.free, language),
        icon: tuner.busy ? 'play-circle' : 'circle',
        color: tuner.busy ? WIDGET_COLORS.WARNING : WIDGET_COLORS.SUCCESS,
      })),
    });
  }
  // A tuner starts or stops at any time: refresh soon (the hub also nudges on change).
  return { ttl_seconds: 60, components };
}

export const WIDGETS = {
  tuners: { get },
};
