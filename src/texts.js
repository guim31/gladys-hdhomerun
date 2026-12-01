// -----------------------------------------------------------------------------
// Texts the integration sends to Gladys outside the widget (src/widgets.js):
// connection status, errors, action reports and failures. Four languages, the
// four of the Gladys interface; German says "du", Spanish "usted".
// test/i18n.test.js checks every table.
// -----------------------------------------------------------------------------

import { ERROR_KINDS } from './hdhomerun/client.js';

/**
 * A failed action: Gladys shows in red what a handler throws, in green what
 * it returns. The message is the multi-language object.
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

export const INIT_FAILED = {
  en: 'Initialization failed, check the integration logs.',
  fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
  de: 'Initialisierung fehlgeschlagen, sieh dir die Protokolle der Integration an.',
  es: 'La inicialización ha fallado, consulte los registros de la integración.',
};

export const CONNECTION_TEXT = {
  noBox: {
    en: 'No HDHomeRun found: enter its address in the configuration.',
    fr: 'Aucun HDHomeRun trouvé : saisissez son adresse dans la configuration.',
    de: 'Kein HDHomeRun gefunden: Gib seine Adresse in der Konfiguration ein.',
    es: 'Ningún HDHomeRun encontrado: introduzca su dirección en la configuración.',
  },
  invalid: {
    en: 'Address not understood, e.g. 192.168.1.20',
    fr: 'Adresse incomprise, ex. 192.168.1.20',
    de: 'Adresse nicht verstanden, z. B. 192.168.1.20',
    es: 'Dirección no válida, p. ej. 192.168.1.20',
  },
  unreachable: {
    en: 'No HDHomeRun answers',
    fr: 'Aucun HDHomeRun ne répond',
    de: 'Kein HDHomeRun antwortet',
    es: 'Ningún HDHomeRun responde',
  },
};

// One short explanation per error kind (src/hdhomerun/client.js).
export const ERROR_TEXT = {
  [ERROR_KINDS.UNREACHABLE]: {
    en: 'the box does not answer',
    fr: 'le boîtier ne répond pas',
    de: 'die Box antwortet nicht',
    es: 'el dispositivo no responde',
  },
  [ERROR_KINDS.NOT_HDHOMERUN]: {
    en: 'no HDHomeRun at this address (or a legacy model)',
    fr: 'aucun HDHomeRun à cette adresse (ou modèle ancien)',
    de: 'kein HDHomeRun unter dieser Adresse (oder ein altes Modell)',
    es: 'no hay ningún HDHomeRun en esta dirección (o es un modelo antiguo)',
  },
  [ERROR_KINDS.HTTP]: {
    en: 'unexpected answer, see the logs',
    fr: 'réponse inattendue, voir les logs',
    de: 'unerwartete Antwort, sieh in den Protokollen nach',
    es: 'respuesta inesperada, consulte los registros',
  },
};

// The "Test the connection" report, and the `sentence` output of "Tuners in use".
export const REPORT_TEXT = {
  en: {
    found: (count) => `${count} HDHomeRun found`,
    none: 'No HDHomeRun found',
    box: (name, busy, total, channels) =>
      `${name}: ${busy}/${total} tuners in use, ${channels} channels`,
    down: (name, reason) => `${name}: ${reason}`,
    noDiscovery: 'automatic discovery unavailable, enter the address',
    tuners: (busy, total) => `${busy} of ${total} tuners in use`,
  },
  fr: {
    found: (count) => `${count} HDHomeRun trouvé(s)`,
    none: 'Aucun HDHomeRun trouvé',
    box: (name, busy, total, channels) =>
      `${name} : ${busy}/${total} tuners utilisés, ${channels} chaînes`,
    down: (name, reason) => `${name} : ${reason}`,
    noDiscovery: "découverte automatique indisponible, saisissez l'adresse",
    tuners: (busy, total) => `${busy} tuner(s) utilisé(s) sur ${total}`,
  },
  de: {
    found: (count) => `${count} HDHomeRun gefunden`,
    none: 'Kein HDHomeRun gefunden',
    box: (name, busy, total, channels) =>
      `${name}: ${busy}/${total} Tuner belegt, ${channels} Sender`,
    down: (name, reason) => `${name}: ${reason}`,
    noDiscovery: 'automatische Suche nicht verfügbar, gib die Adresse ein',
    tuners: (busy, total) => `${busy} von ${total} Tunern belegt`,
  },
  es: {
    found: (count) => `${count} HDHomeRun encontrado(s)`,
    none: 'Ningún HDHomeRun encontrado',
    box: (name, busy, total, channels) =>
      `${name}: ${busy}/${total} sintonizadores en uso, ${channels} canales`,
    down: (name, reason) => `${name}: ${reason}`,
    noDiscovery: 'detección automática no disponible, introduzca la dirección',
    tuners: (busy, total) => `${busy} de ${total} sintonizadores en uso`,
  },
};

// Failures (and the one success message) of the actions.
export const ACTION_TEXT = {
  scanDisabled: {
    en: 'Channel scans are off: enable them in the configuration first.',
    fr: "Les scans de chaînes sont désactivés : activez-les d'abord dans la configuration.",
    de: 'Sendersuchläufe sind aus: Schalte sie zuerst in der Konfiguration ein.',
    es: 'Las búsquedas de canales están desactivadas: actívelas primero en la configuración.',
  },
  noBox: {
    en: 'No HDHomeRun answers.',
    fr: 'Aucun HDHomeRun ne répond.',
    de: 'Kein HDHomeRun antwortet.',
    es: 'Ningún HDHomeRun responde.',
  },
  chooseBox: {
    en: 'Several HDHomeRun boxes: choose one.',
    fr: 'Plusieurs HDHomeRun : choisissez-en un.',
    de: 'Mehrere HDHomeRun: Wähle eins aus.',
    es: 'Varios HDHomeRun: elija uno.',
  },
  unknownBox: {
    en: 'This HDHomeRun is not found any more.',
    fr: "Ce HDHomeRun n'est plus trouvé.",
    de: 'Dieses HDHomeRun wird nicht mehr gefunden.',
    es: 'Este HDHomeRun ya no se encuentra.',
  },
  boxDown: {
    en: 'This HDHomeRun does not answer.',
    fr: 'Ce HDHomeRun ne répond pas.',
    de: 'Dieses HDHomeRun antwortet nicht.',
    es: 'Este HDHomeRun no responde.',
  },
  scanImpossible: {
    en: 'The box refuses a channel scan now (tuners locked or no source).',
    fr: 'Le boîtier refuse un scan pour le moment (tuners verrouillés ou pas de source).',
    de: 'Die Box lehnt gerade einen Suchlauf ab (Tuner gesperrt oder keine Quelle).',
    es: 'El dispositivo rechaza ahora una búsqueda (sintonizadores bloqueados o sin fuente).',
  },
  scanRunning: {
    en: 'A channel scan is already running.',
    fr: 'Un scan des chaînes est déjà en cours.',
    de: 'Ein Sendersuchlauf läuft bereits.',
    es: 'Ya hay una búsqueda de canales en curso.',
  },
  scanStarted: {
    en: 'Channel scan started: the tuners stop for a few minutes.',
    fr: 'Scan des chaînes lancé : les tuners s’arrêtent quelques minutes.',
    de: 'Sendersuchlauf gestartet: Die Tuner pausieren ein paar Minuten.',
    es: 'Búsqueda de canales iniciada: los sintonizadores se detienen unos minutos.',
  },
  noChannel: {
    en: 'Enter the number or the name of a channel.',
    fr: "Saisissez le numéro ou le nom d'une chaîne.",
    de: 'Gib die Nummer oder den Namen eines Senders ein.',
    es: 'Introduzca el número o el nombre de un canal.',
  },
  unknownChannel: {
    en: 'Channel not in the lineup: check its number or name.',
    fr: 'Chaîne absente du plan : vérifiez son numéro ou son nom.',
    de: 'Sender nicht in der Senderliste: Prüfe Nummer oder Namen.',
    es: 'Canal ausente de la lista: compruebe su número o su nombre.',
  },
  noStream: {
    en: 'The box gives no stream link for this channel (encrypted?).',
    fr: 'Le boîtier ne donne aucun lien de flux pour cette chaîne (cryptée ?).',
    de: 'Die Box liefert keinen Stream-Link für diesen Sender (verschlüsselt?).',
    es: 'El dispositivo no da ningún enlace de flujo para este canal (¿cifrado?).',
  },
};

export const LANGUAGE_FALLBACK = 'en';

export const pick = (text, language) => text[language] ?? text[LANGUAGE_FALLBACK];

/** The same message in every language, built per language. */
export const everyLanguage = (build) =>
  Object.fromEntries(Object.keys(REPORT_TEXT).map((language) => [language, build(language)]));
