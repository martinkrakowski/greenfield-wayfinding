// Input hygiene for /api/plan, ported from the portfolio chat gate (EE36). Only the
// pieces the planner needs: normalisation, the structural gate, and the rate-limit key.
// Nothing here throws on bad input, and none of the text or IPs are ever logged.
const net = require('net');

// Invisible characters, stripped before any other check so they cannot hide gate-breaking
// tokens from the regexes below: every Unicode format character (Cf: zero-width, bidi
// controls, soft hyphen, word joiners, the tag block U+E0000-E007F) and U+180E.
const INVISIBLE_RE = /[\p{Cf}\u180E]/gu;

const normalizeUserInput = (text) => {
  if (typeof text !== 'string') return '';
  return text.replace(INVISIBLE_RE, '').normalize('NFKC');
};

// Chat-template tokens and role markers are rejected outright, as are opaque blobs and
// character floods. Runs on the normalised text and never echoes any of the input.
const TEMPLATE_TOKENS = ['<|im_start|>', '<|im_end|>', '<|system|>', '<think>', '[INST]', '[/INST]', '<s>', '</s>'];

const checkStructuralGate = (text) => {
  if (typeof text !== 'string' || text.length === 0) return { ok: false, reason: 'empty' };
  if (text.length > 500) return { ok: false, reason: 'too-long' };
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.length > 40) return { ok: false, reason: 'too-many-lines' };
  if (lines.some((line) => line.length > 500)) return { ok: false, reason: 'line-too-long' };
  const lower = text.toLowerCase();
  if (TEMPLATE_TOKENS.some((t) => lower.includes(t.toLowerCase()))) return { ok: false, reason: 'template-token' };
  if (/(^|\n)\s*###\s*(?:system|assistant)\b/im.test(text)) return { ok: false, reason: 'role-marker' };
  if (/"role"\s*:\s*"(system|assistant|developer)"/i.test(text)) return { ok: false, reason: 'json-role' };
  if (/[A-Za-z0-9+/=]{200,}/.test(text)) return { ok: false, reason: 'opaque-blob' };
  if (/[0-9a-fA-F]{200,}/.test(text)) return { ok: false, reason: 'opaque-blob' };
  // `u` counts an astral character as one repeat; `s` lets a newline flood too.
  if (/(.)\1{49,}/su.test(text)) return { ok: false, reason: 'char-flood' };
  return { ok: true };
};

// One hex group, lowercased, leading zeros removed. An all-zero group stays "0".
const canonHexGroup = (group) => {
  const stripped = group.replace(/^0+/, '');
  return stripped === '' ? '0' : stripped;
};

// The dotted IPv4 tail (…:d.d.d.d) rewritten as two hex groups. Null when the tail
// looked dotted but was not an IPv4 address.
const expandDottedIpv4 = (addr) => {
  const colon = addr.lastIndexOf(':');
  if (colon < 0 || !addr.slice(colon + 1).includes('.')) return addr;
  const v4 = addr.slice(colon + 1);
  if (!net.isIPv4(v4)) return null;
  const [a, b, c, d] = v4.split('.').map((part) => Number(part));
  const hi = ((a << 8) | b).toString(16);
  const lo = ((c << 8) | d).toString(16);
  return `${addr.slice(0, colon)}:${hi}:${lo}`;
};

// Eight canonical groups: lowercased, `::` expanded, leading zeros stripped. Null when
// `ip` is not an IPv6 address.
const ipv6Groups = (ip) => {
  if (typeof ip !== 'string' || ip.length === 0) return null;
  const expanded = expandDottedIpv4(ip.toLowerCase());
  if (expanded === null || expanded.includes('.')) return null;
  const halves = expanded.split('::');
  if (halves.length > 2) return null;
  const compressed = halves.length === 2;
  const head = halves[0] === '' ? [] : halves[0].split(':');
  const tail = compressed && halves[1] !== '' ? halves[1].split(':') : [];
  const written = head.length + tail.length;
  if (compressed ? written >= 8 : written !== 8) return null;
  const groups = compressed ? head.concat(Array(8 - written).fill('0'), tail) : head;
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map(canonHexGroup);
};

// ::ffff:0:0/96 after canonicalisation. Null when the address is not IPv4-mapped.
const ipv4FromMapped = (groups) => {
  if (groups[5] !== 'ffff' || groups.slice(0, 5).some((group) => group !== '0')) return null;
  const hi = parseInt(groups[6], 16);
  const lo = parseInt(groups[7], 16);
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
};

// Rate-limit key for a request IP. IPv4-mapped IPv6 folds to plain IPv4; native IPv6
// keys to its /64 so one customer prefix shares one allowance. Anything else is kept.
const ipKey = (ip) => {
  if (typeof ip !== 'string') return String(ip ?? '');
  if (net.isIPv4(ip)) return ip;
  const groups = ipv6Groups(ip);
  if (!groups) return ip;
  const mapped = ipv4FromMapped(groups);
  if (mapped !== null) return mapped;
  return groups.slice(0, 4).join(':');
};

module.exports = { normalizeUserInput, checkStructuralGate, ipKey };
