// -----------------------------------------------------------------------------
// Integration configuration: defaults (they mirror the `default` values of the
// manifest `config_schema`, see test/manifest.test.js) and normalization, so
// the rest of the code never deals with strings, blanks or `undefined`.
// -----------------------------------------------------------------------------

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

// Refresh intervals offered in the configuration, in seconds.
export const POLL_INTERVALS = ['10', '30', '60'];

export const MAX_ADDRESSES = 8;

export const DEFAULT_CONFIG = {
  addresses: '',
  discovery: true,
  poll_interval: '30',
  allow_channel_scan: false,
  language: 'fr',
};

/**
 * One address typed by the user: a bare IP or host name (`192.0.2.20`,
 * `hdhomerun.local`), with a port or not, or a URL copied from the browser
 * (`http://192.0.2.20/`). Returns `host[:port]`, null when unusable.
 */
export function parseAddress(raw) {
  const text = String(raw ?? '').trim();
  if (!text) {
    return null;
  }
  const typedScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  let url;
  try {
    url = new URL(typedScheme ? text : `http://${text}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' || !url.hostname || url.username || url.password) {
    return null;
  }
  return url.port ? `${url.hostname}:${url.port}` : url.hostname;
}

/** Split a list typed with commas, semicolons or spaces. */
export function parseAddresses(raw) {
  const parts = String(raw ?? '')
    .split(/[\s,;]+/)
    .filter(Boolean);
  const hosts = [];
  const invalid = [];
  for (const part of parts) {
    const host = parseAddress(part);
    if (!host) {
      invalid.push(part.slice(0, 60));
    } else if (!hosts.includes(host)) {
      hosts.push(host);
    }
  }
  return { hosts: hosts.slice(0, MAX_ADDRESSES), invalid };
}

const bool = (value, fallback) =>
  value === true || value === 'true'
    ? true
    : value === false || value === 'false'
      ? false
      : fallback;

/**
 * @param {Record<string, unknown>} raw the configuration returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const { hosts, invalid } = parseAddresses(source.addresses);
  const interval = POLL_INTERVALS.includes(String(source.poll_interval))
    ? String(source.poll_interval)
    : DEFAULT_CONFIG.poll_interval;
  return {
    hosts,
    invalid,
    discovery: bool(source.discovery, DEFAULT_CONFIG.discovery),
    pollIntervalMs: Number(interval) * 1000,
    allowChannelScan: bool(source.allow_channel_scan, DEFAULT_CONFIG.allow_channel_scan),
    language: LANGUAGES.includes(source.language) ? source.language : DEFAULT_CONFIG.language,
  };
}
