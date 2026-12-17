// Mindloft — minimal ZIP writer/reader (no third-party code).
// Writes "stored" or "deflated" entries (deflate via the browser's built-in
// CompressionStream) and reads stored/deflated entries via DecompressionStream.
// ZIP64 archives are not supported; the reader says so clearly.

import { enc, dec } from './util.js';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function streamThrough(bytes, stream) {
  const blob = new Blob([bytes]);
  const out = blob.stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

async function deflateRaw(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try { return await streamThrough(bytes, new CompressionStream('deflate-raw')); } catch { return null; }
}

async function inflateRaw(bytes) {
  if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot unzip compressed files (DecompressionStream missing).');
  return streamThrough(bytes, new DecompressionStream('deflate-raw'));
}

function dosTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2));
  const date = ((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

/**
 * @param {Array<{name: string, data: Uint8Array|string, date?: Date, compress?: boolean}>} files
 * @param {{compress?: boolean}} opts
 * @returns {Promise<Uint8Array>}
 */
export async function writeZip(files, { compress = true } = {}) {
  const parts = [];
  const central = [];
  let offset = 0;
  const seen = new Set();
  for (const f of files) {
    let name = String(f.name).replace(/^\/+/, '');
    if (seen.has(name)) { let i = 2; const dot = name.lastIndexOf('.'); const base = dot > 0 ? name.slice(0, dot) : name; const ext = dot > 0 ? name.slice(dot) : ''; while (seen.has(`${base} (${i})${ext}`)) i++; name = `${base} (${i})${ext}`; }
    seen.add(name);
    const nameBytes = enc.encode(name);
    const raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(raw);
    let method = 0;
    let body = raw;
    if (compress && f.compress !== false && raw.length > 64) {
      const d = await deflateRaw(raw);
      if (d && d.length < raw.length) { method = 8; body = d; }
    }
    if (body.length > 0xfffffffe || offset > 0xfffffffe) throw new Error('Archive too large for ZIP (over 4 GB).');
    const { time, date } = dosTime(f.date || new Date());
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true); // UTF-8 names
    lh.setUint16(8, method, true);
    lh.setUint16(10, time, true);
    lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, body.length, true);
    lh.setUint32(22, raw.length, true);
    lh.setUint16(26, nameBytes.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nameBytes, body);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, method, true);
    ch.setUint16(12, time, true);
    ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, body.length, true);
    ch.setUint32(24, raw.length, true);
    ch.setUint16(28, nameBytes.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameBytes);
    offset += 30 + nameBytes.length + body.length;
  }
  const cdStart = offset;
  const cdSize = central.reduce((a, p) => a + p.length, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cdSize, true);
  eocd.setUint32(16, cdStart, true);
  const all = [...parts, ...central, new Uint8Array(eocd.buffer)];
  const total = all.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of all) { out.set(part, p); p += part.length; }
  return out;
}

/**
 * Read a ZIP archive.
 * @param {Uint8Array} bytes
 * @returns {Array<{name, size, isDir, bytes(): Promise<Uint8Array>, text(): Promise<string>}>}
 */
export function readZip(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('This file is not a ZIP archive (or it is damaged).');
  const count = dv.getUint16(eocd + 10, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('This ZIP uses the ZIP64 format, which is not supported. Try exporting smaller parts.');
  const entries = [];
  let p = cdOffset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('The ZIP directory is damaged.');
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    const crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (flags & 1) throw new Error(`"${name}" is password-protected; encrypted ZIPs are not supported.`);
    const isDir = name.endsWith('/');
    const getBytes = async () => {
      if (dv.getUint32(lho, true) !== 0x04034b50) throw new Error(`Entry "${name}" is damaged.`);
      const ln = dv.getUint16(lho + 26, true);
      const lx = dv.getUint16(lho + 28, true);
      const start = lho + 30 + ln + lx;
      const body = u8.subarray(start, start + csize);
      let out;
      if (method === 0) out = body.slice();
      else if (method === 8) out = await inflateRaw(body);
      else throw new Error(`Entry "${name}" uses an unsupported compression method (${method}).`);
      if (out.length !== usize || crc32(out) !== crc) throw new Error(`Entry "${name}" failed its integrity check.`);
      return out;
    };
    entries.push({ name, size: usize, isDir, bytes: getBytes, text: async () => dec.decode(await getBytes()) });
  }
  return entries;
}
