// Mindloft — end-to-end encryption for sync, using only the browser's built-in WebCrypto.
// Key: PBKDF2-SHA-256 (600,000 iterations) from your passphrase -> AES-GCM 256.
// Each encrypted file: "ML1" magic (3 bytes) + 12-byte random IV + ciphertext (with GCM tag).

import { enc, dec, bytesToBase64, base64ToBytes } from './util.js';

const subtle = () => globalThis.crypto.subtle;
const MAGIC = [0x4d, 0x4c, 0x31]; // "ML1"
export const DEFAULT_ITERATIONS = 600000;
const VERIFIER_TEXT = 'mindloft-verifier-v1';

export function randomBytes(n) {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export async function deriveKey(passphrase, saltBytes, iterations = DEFAULT_ITERATIONS, { extractable = false } = {}) {
  if (!passphrase || String(passphrase).length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const base = await subtle().importKey('raw', enc.encode(String(passphrase).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: saltBytes, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptBytes(key, data) {
  const plain = typeof data === 'string' ? enc.encode(data) : data;
  const iv = randomBytes(12);
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, plain));
  const out = new Uint8Array(3 + 12 + ct.length);
  out.set(MAGIC, 0);
  out.set(iv, 3);
  out.set(ct, 15);
  return out;
}

export async function decryptBytes(key, data) {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (u8.length < 15 + 16 || u8[0] !== MAGIC[0] || u8[1] !== MAGIC[1] || u8[2] !== MAGIC[2]) throw new Error('Not a Mindloft encrypted file.');
  const iv = u8.subarray(3, 15);
  try {
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv }, key, u8.subarray(15)));
  } catch {
    throw new Error('Could not decrypt: wrong passphrase or damaged data.');
  }
}

export async function encryptJSON(key, obj) { return encryptBytes(key, JSON.stringify(obj)); }
export async function decryptJSON(key, bytes) { return JSON.parse(dec.decode(await decryptBytes(key, bytes))); }

/** Create the public part of a sync manifest: salt + an encrypted check value. */
export async function createKeyInfo(passphrase, iterations = DEFAULT_ITERATIONS) {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, iterations);
  const verifier = await encryptBytes(key, VERIFIER_TEXT);
  return { key, info: { kdf: 'PBKDF2-SHA-256', iterations, salt: bytesToBase64(salt), verifier: bytesToBase64(verifier) } };
}

/** Derive the key from a manifest and confirm the passphrase is right. */
export async function unlockKeyInfo(passphrase, info) {
  const key = await deriveKey(passphrase, base64ToBytes(info.salt), info.iterations || DEFAULT_ITERATIONS);
  let text;
  try { text = dec.decode(await decryptBytes(key, base64ToBytes(info.verifier))); } catch { text = ''; }
  if (text !== VERIFIER_TEXT) throw new Error('Wrong passphrase for this sync repository.');
  return key;
}
