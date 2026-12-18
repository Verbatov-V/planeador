#!/usr/bin/env node
/**
 * Rebuild the published app bundle from ordered, readable source fragments.
 * The fragments are concatenated into one classic script to preserve globals,
 * function declarations, inline HTML handlers, and the original execution order.
 * No dependencies are required; run with Node.js 18 or newer.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(join(root, 'src', name), 'utf8');
const template = read('index.html');
const styles = read('styles.css');
const moduleFiles = [
  'modules/01-state-persistence.js',
  'modules/02-authentication.js',
  'modules/03-domain-and-views.js',
  'modules/04-activities-and-projects.js',
  'modules/05-backup-export-startup.js'
];
const fragments = moduleFiles.map((name) => {
  const source = read(name);
  if (!source.length) throw new Error(`El módulo fuente está vacío: ${name}`);
  return source;
});
const appScript = fragments.join('');

function replaceMarker(source, marker, replacement) {
  const count = source.split(marker).length - 1;
  if (count !== 1) throw new Error(`Se esperaba un marcador ${marker}; encontrados: ${count}.`);
  return source.replace(marker, replacement);
}

let html = replaceMarker(template, '<!-- INLINE_STYLES -->', `<style>${styles}</style>`);
html = replaceMarker(html, '<!-- INLINE_APP_SCRIPT -->', `<script>${appScript}</script>`);
const input = Buffer.from(html, 'utf8');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildGzip(buffer) {
  const chunks = [Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0, 0, 0, 0, 0, 0xff])];
  const maxBlock = 65535;
  for (let offset = 0; offset < buffer.length; offset += maxBlock) {
    const length = Math.min(maxBlock, buffer.length - offset);
    const finalBlock = offset + length >= buffer.length;
    const inverseLength = (~length) & 0xffff;
    chunks.push(Buffer.from([
      finalBlock ? 0x01 : 0x00,
      length & 0xff, (length >>> 8) & 0xff,
      inverseLength & 0xff, (inverseLength >>> 8) & 0xff
    ]), buffer.subarray(offset, offset + length));
  }
  const trailer = Buffer.alloc(8);
  trailer.writeUInt32LE(crc32(buffer), 0);
  trailer.writeUInt32LE(buffer.length >>> 0, 4);
  chunks.push(trailer);
  return Buffer.concat(chunks);
}

const gzip = buildGzip(input);
if (!gunzipSync(gzip).equals(input)) throw new Error('La validación GZIP falló.');
writeFileSync(join(root, 'app.gz.b64'), gzip.toString('base64') + String.fromCharCode(10), 'utf8');
console.log(`Generado app.gz.b64 desde ${moduleFiles.length} módulos fuente (${input.length} bytes).`);
