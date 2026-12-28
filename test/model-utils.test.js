import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectFormat, parseGlbHeader, validateGltfJson, formatBytes, isSupported,
} from '../js/model-utils.js';

function makeGlb({ magic = 0x46546c67, version = 2, length = 20, size = 20 } = {}) {
  const buf = new ArrayBuffer(size);
  const v = new DataView(buf);
  v.setUint32(0, magic, true);
  v.setUint32(4, version, true);
  v.setUint32(8, length, true);
  return buf;
}

test('detectFormat is case-insensitive and strips query strings', () => {
  assert.equal(detectFormat('Model.GLB'), 'glb');
  assert.equal(detectFormat('scene.gltf?v=1'), 'gltf');
  assert.equal(detectFormat('scene.blend'), 'blend');
  assert.equal(detectFormat('no-extension'), 'unknown');
  assert.equal(detectFormat('archive.tar.gz'), 'unknown');
});

test('isSupported only allows glb/gltf', () => {
  assert.equal(isSupported('glb'), true);
  assert.equal(isSupported('gltf'), true);
  assert.equal(isSupported('blend'), false);
});

test('parseGlbHeader accepts a valid header', () => {
  assert.deepEqual(parseGlbHeader(makeGlb()), {
    version: 2, byteLength: 20, actualByteLength: 20,
  });
});

test('parseGlbHeader rejects bad magic, version, truncation and short files', () => {
  assert.throws(() => parseGlbHeader(makeGlb({ magic: 0x12345678 })), /bad magic/);
  assert.throws(() => parseGlbHeader(makeGlb({ version: 1 })), /version 1/);
  assert.throws(() => parseGlbHeader(makeGlb({ length: 999 })), /Truncated/);
  assert.throws(() => parseGlbHeader(new ArrayBuffer(4)), /too small/);
});

test('validateGltfJson accepts a minimal document and rejects junk', () => {
  assert.equal(validateGltfJson('{"asset":{"version":"2.0"}}').asset.version, '2.0');
  assert.throws(() => validateGltfJson('not json'), /valid JSON/);
  assert.throws(() => validateGltfJson('{}'), /asset\.version/);
});

test('formatBytes scales units', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(3 * 1024 * 1024), '3.0 MB');
  assert.equal(formatBytes(NaN), '—');
});
