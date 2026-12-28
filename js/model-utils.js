// Pure, environment-agnostic helpers for model format handling.
// Kept free of Three.js / DOM so they can be unit-tested in Node.

export const GLB_MAGIC = 0x46546c67; // "glTF" as little-endian uint32
export const GLB_VERSION = 2;

export function getExtension(name) {
  const clean = String(name ?? '').split(/[?#]/)[0];
  const dot = clean.lastIndexOf('.');
  return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : '';
}

/** @returns {'glb'|'gltf'|'blend'|'unknown'} */
export function detectFormat(name) {
  switch (getExtension(name)) {
    case 'glb': return 'glb';
    case 'gltf': return 'gltf';
    case 'blend': return 'blend';
    default: return 'unknown';
  }
}

export function isSupported(format) {
  return format === 'glb' || format === 'gltf';
}

/**
 * Validate a GLB header. Returns metadata or throws a descriptive Error.
 * @param {ArrayBuffer|Uint8Array} input
 */
export function parseGlbHeader(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 12) {
    throw new Error('File is too small to be a GLB (header is 12 bytes).');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint32(0, true);
  if (magic !== GLB_MAGIC) {
    throw new Error('Not a GLB file: bad magic number (expected "glTF").');
  }
  const version = view.getUint32(4, true);
  if (version !== GLB_VERSION) {
    throw new Error(`Unsupported GLB version ${version}; expected ${GLB_VERSION}.`);
  }
  const declaredLength = view.getUint32(8, true);
  if (declaredLength > bytes.byteLength) {
    throw new Error(
      `Truncated GLB: header declares ${declaredLength} bytes but file has ${bytes.byteLength}.`,
    );
  }
  return { version, byteLength: declaredLength, actualByteLength: bytes.byteLength };
}

/** Parse + sanity-check a .gltf JSON document. Throws on invalid input. */
export function validateGltfJson(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error('Not valid JSON — this does not look like a .gltf file.');
  }
  if (!doc || typeof doc !== 'object' || !doc.asset || typeof doc.asset.version !== 'string') {
    throw new Error('Invalid glTF document: missing asset.version.');
  }
  return doc;
}

export function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[i]}`;
}

export function formatDimension(v) {
  return Number.isFinite(v) ? `${v.toFixed(2)} m` : '—';
}
