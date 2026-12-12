/**
 * ai-watermark-inspector
 * Zero-dependency binary provenance inspector, lossless PNG/JPEG/WebP metadata stripper,
 * and deterministic reverse-alpha-blending helper for Node.js (>=22) and modern browsers.
 *
 * Scope: Inspects and modifies open-standard container headers (C2PA JUMBF, EXIF, XMP, IPTC,
 * MP4 uuid boxes, ID3, RIFF) and supplied RGBA pixel buffers. Does not decode Google's
 * private-key invisible SynthID watermark signal.
 */

const C2PA_UUID_HEX = "d8fec3d61b0e483c92975828877ec481";

const PNG_METADATA_CHUNKS = new Set([
  "caBX",
  "eXIf",
  "tEXt",
  "zTXt",
  "iTXt",
  "tIME",
]);

const WEBP_METADATA_CHUNKS = new Set([
  "EXIF",
  "XMP ",
  "C2PA",
]);

const VENDOR_PATTERNS = [
  { vendor: "Google AI (Imagen / Gemini / Veo / Lyria)", re: /Google Generative AI|Imagen|Gemini|SynthID|Made with Google AI|Google LLC.*c2pa|Veo|Lyria/i },
  { vendor: "OpenAI (ChatGPT / GPT-4o / DALL·E / Sora)", re: /OpenAI|ChatGPT|DALL[·-]E|GPT-4o|Sora/i },
  { vendor: "Adobe Firefly / Content Credentials", re: /Adobe Firefly|Firefly|Adobe_CM.*c2pa|adobe:ns:meta.* TrainedAlgorithmicMedia/i },
  { vendor: "Midjourney", re: /Midjourney/i },
  { vendor: "Stability AI", re: /Stable Diffusion|Stability AI/i },
  { vendor: "Runway", re: /RunwayML|Runway Gen/i },
  { vendor: "Suno / Udio", re: /\bSuno\b|\bUdio\b/i },
  { vendor: "ElevenLabs", re: /ElevenLabs/i },
];

const IPTC_AI_RE = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia|digitalSourceType/i;
const C2PA_MARKER_RE = /c2pa|jumb|jumd|c2ma|c2cl|contentauthenticity|urn:uuid:d8fec3d6/i;
const XMP_MARKER_RE = /http:\/\/ns\.adobe\.com\/xap\/1\.0\/|<x:xmpmeta|xmlns:xmp/i;

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw new TypeError("Expected Uint8Array or ArrayBuffer.");
}

function readAscii(bytes, start, length) {
  const end = Math.min(bytes.length, start + length);
  let out = "";
  for (let i = start; i < end; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function readHex(bytes, start, length) {
  const end = Math.min(bytes.length, start + length);
  let out = "";
  for (let i = start; i < end; i += 1) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function readU32BE(bytes, offset) {
  return (
    ((bytes[offset] << 24) >>> 0) +
    ((bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3])
  ) >>> 0;
}

function readU32LE(bytes, offset) {
  return (
    (bytes[offset]) |
    (bytes[offset + 1] << 8) |
    (bytes[offset + 2] << 16) |
    ((bytes[offset + 3] << 24) >>> 0)
  ) >>> 0;
}

function writeU32LE(bytes, offset, value) {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
  bytes[offset + 3] = (value >>> 24) & 0xff;
}

function decodeLatin1Sample(bytes, maxScanBytes = 524288) {
  const slice = bytes.length > maxScanBytes ? bytes.subarray(0, maxScanBytes) : bytes;
  let s = "";
  for (let i = 0; i < slice.length; i += 1) {
    const b = slice[i];
    s += b >= 32 && b <= 126 ? String.fromCharCode(b) : " ";
  }
  return s;
}

function concatChunks(parts) {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function detectFormat(bytes) {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { format: "png", mime: "image/png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { format: "jpeg", mime: "image/jpeg" };
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return { format: "webp", mime: "image/webp" };
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WAVE"
  ) {
    return { format: "wav", mime: "audio/wav" };
  }
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === "ftyp") {
    const brand = readAscii(bytes, 8, 4);
    const isMov = brand === "qt  ";
    return { format: isMov ? "mov" : "mp4", mime: isMov ? "video/quicktime" : "video/mp4" };
  }
  if (
    (bytes.length >= 3 && readAscii(bytes, 0, 3) === "ID3") ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return { format: "mp3", mime: "audio/mpeg" };
  }
  return { format: "unknown", mime: "application/octet-stream" };
}

function scanMetadataText(text, state) {
  if (C2PA_MARKER_RE.test(text)) state.hasC2pa = true;
  if (XMP_MARKER_RE.test(text)) state.hasXmp = true;
  if (IPTC_AI_RE.test(text)) state.hasIptcAiTag = true;
  for (const { vendor, re } of VENDOR_PATTERNS) {
    if (re.test(text)) state.vendors.add(vendor);
  }
}

function inspectPng(bytes, state) {
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = readU32BE(bytes, offset);
    const total = 12 + len;
    if (offset + total > bytes.length) break;
    const type = readAscii(bytes, offset + 4, 4);
    state.chunks.push({ id: type, byteLength: len, removable: PNG_METADATA_CHUNKS.has(type) });

    const payload = bytes.subarray(offset + 8, offset + 8 + len);
    if (type === "IHDR" && len >= 8) {
      state.dimensions = {
        width: readU32BE(payload, 0),
        height: readU32BE(payload, 4),
      };
    } else if (type === "caBX") {
      state.hasC2pa = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    } else if (type === "eXIf") {
      state.hasExif = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    } else if (type === "iTXt" || type === "tEXt" || type === "zTXt") {
      scanMetadataText(decodeLatin1Sample(payload), state);
    }

    offset += total;
    if (type === "IEND") break;
  }
}

function inspectJpeg(bytes, state) {
  let offset = 2;
  while (offset + 2 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    offset += 1;

    if (marker === 0xda || marker === 0xd9) break;
    if (marker >= 0xd0 && marker <= 0xd7) continue;
    if (offset + 2 > bytes.length) break;

    const segLen = (bytes[offset] << 8) | bytes[offset + 1];
    const segEnd = offset + segLen;
    if (segLen < 2 || segEnd > bytes.length) break;

    const payload = bytes.subarray(offset + 2, segEnd);
    const label =
      marker >= 0xe0 && marker <= 0xef
        ? `APP${marker - 0xe0}`
        : marker === 0xfe
          ? "COM"
          : `0x${marker.toString(16).toUpperCase()}`;

    const removable = marker === 0xe1 || (marker >= 0xe3 && marker <= 0xef) || marker === 0xfe;
    state.chunks.push({ id: label, byteLength: payload.length, removable });

    if ((marker === 0xc0 || marker === 0xc2) && payload.length >= 5) {
      state.dimensions = {
        height: (payload[1] << 8) | payload[2],
        width: (payload[3] << 8) | payload[4],
      };
    } else if (marker === 0xe1) {
      const sample = decodeLatin1Sample(payload);
      if (sample.startsWith("Exif")) state.hasExif = true;
      scanMetadataText(sample, state);
    } else if (marker === 0xe3 || marker === 0xeb || marker === 0xed || marker === 0xfe) {
      const sample = decodeLatin1Sample(payload);
      if (marker === 0xeb && /JP|jumb|c2pa/i.test(sample)) state.hasC2pa = true;
      if (marker === 0xed && /Photoshop|8BIM/i.test(sample)) {
        scanMetadataText(sample, state);
      } else {
        scanMetadataText(sample, state);
      }
    }

    offset = segEnd;
  }
}

function inspectWebp(bytes, state) {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const fourCC = readAscii(bytes, offset, 4);
    const len = readU32LE(bytes, offset + 4);
    const padded = len + (len & 1);
    if (offset + 8 + len > bytes.length) break;

    const payload = bytes.subarray(offset + 8, offset + 8 + len);
    state.chunks.push({ id: fourCC.trim(), byteLength: len, removable: WEBP_METADATA_CHUNKS.has(fourCC) });

    if (fourCC === "VP8X" && len >= 10) {
      const w = 1 + (payload[4] | (payload[5] << 8) | (payload[6] << 16));
      const h = 1 + (payload[7] | (payload[8] << 8) | (payload[9] << 16));
      state.dimensions = { width: w, height: h };
    } else if (fourCC === "EXIF") {
      state.hasExif = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    } else if (fourCC === "XMP ") {
      state.hasXmp = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    } else if (fourCC === "C2PA") {
      state.hasC2pa = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    }

    offset += 8 + padded;
  }
}

function inspectIsoBmff(bytes, state, start = 0, end = bytes.length, depth = 0) {
  let offset = start;
  while (offset + 8 <= end && state.chunks.length < 256) {
    let size = readU32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, 4);
    let headerSize = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      const hi = readU32BE(bytes, offset + 8);
      const lo = readU32BE(bytes, offset + 12);
      size = hi * 4294967296 + lo;
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) break;

    const boxEnd = offset + size;
    if (depth === 0) {
      state.chunks.push({ id: type, byteLength: size - headerSize, removable: type === "uuid" });
    }

    if (type === "uuid" && size >= headerSize + 16) {
      const uuidHex = readHex(bytes, offset + headerSize, 16);
      if (uuidHex === C2PA_UUID_HEX) {
        state.hasC2pa = true;
      }
      scanMetadataText(decodeLatin1Sample(bytes.subarray(offset + headerSize, boxEnd)), state);
    } else if (type === "moov" || type === "udta") {
      if (depth < 3) inspectIsoBmff(bytes, state, offset + headerSize, boxEnd, depth + 1);
      if (type === "udta") {
        scanMetadataText(decodeLatin1Sample(bytes.subarray(offset + headerSize, boxEnd)), state);
      }
    } else if (type === "meta") {
      scanMetadataText(decodeLatin1Sample(bytes.subarray(offset + headerSize, boxEnd)), state);
    }

    offset = boxEnd;
  }
}

function inspectMp3(bytes, state) {
  if (bytes.length >= 10 && readAscii(bytes, 0, 3) === "ID3") {
    const tagSize =
      ((bytes[6] & 0x7f) << 21) |
      ((bytes[7] & 0x7f) << 14) |
      ((bytes[8] & 0x7f) << 7) |
      (bytes[9] & 0x7f);
    const end = Math.min(bytes.length, 10 + tagSize);
    state.chunks.push({ id: `ID3v2.${bytes[3]}`, byteLength: end - 10, removable: true });
    scanMetadataText(decodeLatin1Sample(bytes.subarray(10, end)), state);
  }
}

function inspectWav(bytes, state) {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = readAscii(bytes, offset, 4);
    const len = readU32LE(bytes, offset + 4);
    const padded = len + (len & 1);
    if (offset + 8 + len > bytes.length) break;
    const removable = id === "LIST" || id === "iXML" || id === "c2pa" || id === "ID3 ";
    state.chunks.push({ id: id.trim(), byteLength: len, removable });
    if (removable) {
      const payload = bytes.subarray(offset + 8, offset + 8 + len);
      if (id.toLowerCase() === "c2pa") state.hasC2pa = true;
      scanMetadataText(decodeLatin1Sample(payload), state);
    }
    offset += 8 + padded;
  }
}

/**
 * Inspect binary media container headers for C2PA JUMBF manifests, EXIF/XMP/IPTC AI tags,
 * and explicit AI vendor strings without modifying the input.
 */
export function inspectContainer(input) {
  const bytes = toUint8Array(input);
  const { format, mime } = detectFormat(bytes);

  const state = {
    hasC2pa: false,
    hasExif: false,
    hasXmp: false,
    hasIptcAiTag: false,
    dimensions: null,
    chunks: [],
    vendors: new Set(),
  };

  if (format === "png") inspectPng(bytes, state);
  else if (format === "jpeg") inspectJpeg(bytes, state);
  else if (format === "webp") inspectWebp(bytes, state);
  else if (format === "mp4" || format === "mov") inspectIsoBmff(bytes, state);
  else if (format === "mp3") inspectMp3(bytes, state);
  else if (format === "wav") inspectWav(bytes, state);

  const vendors = [...state.vendors];
  const hasAnyProvenanceHeader =
    state.hasC2pa || state.hasExif || state.hasXmp || state.hasIptcAiTag || vendors.length > 0;

  const socialAutoLabelLikely = state.hasC2pa || state.hasIptcAiTag;

  return {
    format,
    mime,
    byteLength: bytes.length,
    dimensions: state.dimensions,
    hasC2pa: state.hasC2pa,
    hasExif: state.hasExif,
    hasXmp: state.hasXmp,
    hasIptcAiTag: state.hasIptcAiTag,
    hasAnyProvenanceHeader,
    detectedVendors: vendors,
    chunks: state.chunks,
    canStripLosslessly: format === "png" || format === "jpeg" || format === "webp",
    socialAutoLabelLikely,
    invisibleWatermarkNote:
      "Container header inspection only. Invisible signal-level watermarks (such as Google SynthID embedded in image pixels, audio spectrograms, or video frames) survive metadata stripping and require private-key verification or signal-level cleaning.",
  };
}

function stripPngBytes(bytes) {
  const kept = [bytes.subarray(0, 8)];
  const removedChunks = [];
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const len = readU32BE(bytes, offset);
    const total = 12 + len;
    if (offset + total > bytes.length) break;
    const type = readAscii(bytes, offset + 4, 4);
    if (PNG_METADATA_CHUNKS.has(type)) {
      removedChunks.push(type);
    } else {
      kept.push(bytes.subarray(offset, offset + total));
    }
    offset += total;
    if (type === "IEND") break;
  }

  return { bytes: concatChunks(kept), removedChunks };
}

function stripJpegBytes(bytes) {
  const kept = [bytes.subarray(0, 2)];
  const removedChunks = [];
  let offset = 2;

  while (offset + 2 <= bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) break;
    const marker = bytes[offset];
    const markerStart = offset - 1;
    offset += 1;

    if (marker === 0xda) {
      kept.push(bytes.subarray(markerStart));
      break;
    }
    if (marker === 0xd9) {
      kept.push(bytes.subarray(markerStart, markerStart + 2));
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      kept.push(bytes.subarray(markerStart, markerStart + 2));
      continue;
    }
    if (offset + 2 > bytes.length) break;
    const segLen = (bytes[offset] << 8) | bytes[offset + 1];
    const segEnd = offset + segLen;
    if (segLen < 2 || segEnd > bytes.length) break;

    const isDrop = marker === 0xe1 || (marker >= 0xe3 && marker <= 0xef) || marker === 0xfe;
    if (isDrop) {
      const label = marker === 0xfe ? "COM" : `APP${marker - 0xe0}`;
      removedChunks.push(label);
    } else {
      kept.push(bytes.subarray(markerStart, segEnd));
    }
    offset = segEnd;
  }

  return { bytes: concatChunks(kept), removedChunks };
}

function stripWebpBytes(bytes) {
  const kept = [];
  const removedChunks = [];
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourCC = readAscii(bytes, offset, 4);
    const len = readU32LE(bytes, offset + 4);
    const padded = len + (len & 1);
    if (offset + 8 + len > bytes.length) break;

    if (WEBP_METADATA_CHUNKS.has(fourCC)) {
      removedChunks.push(fourCC.trim());
    } else if (fourCC === "VP8X" && len >= 10) {
      const chunkCopy = bytes.slice(offset, offset + 8 + padded);
      // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags in VP8X feature byte
      chunkCopy[8] &= ~(0x08 | 0x04);
      kept.push(chunkCopy);
    } else {
      kept.push(bytes.subarray(offset, offset + 8 + padded));
    }
    offset += 8 + padded;
  }

  const body = concatChunks(kept);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 4), 0); // "RIFF"
  writeU32LE(header, 4, 4 + body.length);
  header.set(bytes.subarray(8, 12), 8); // "WEBP"

  return { bytes: concatChunks([header, body]), removedChunks };
}

/**
 * Losslessly strip C2PA JUMBF, EXIF, XMP, IPTC, and text comment chunks from PNG, JPEG,
 * or WebP bytes without re-encoding image pixels.
 */
export function stripContainerMetadata(input) {
  const bytes = toUint8Array(input);
  const { format, mime } = detectFormat(bytes);

  if (format === "png") {
    const res = stripPngBytes(bytes);
    return { format, mime, bytes: res.bytes, removedChunks: res.removedChunks, bytesRemoved: bytes.length - res.bytes.length };
  }
  if (format === "jpeg") {
    const res = stripJpegBytes(bytes);
    return { format, mime, bytes: res.bytes, removedChunks: res.removedChunks, bytesRemoved: bytes.length - res.bytes.length };
  }
  if (format === "webp") {
    const res = stripWebpBytes(bytes);
    return { format, mime, bytes: res.bytes, removedChunks: res.removedChunks, bytesRemoved: bytes.length - res.bytes.length };
  }

  throw new Error(`Lossless byte-level stripping supports PNG, JPEG, and WebP (received: ${format}).`);
}

/**
 * Deterministically invert standard alpha compositing on an RGBA buffer within a target rectangle:
 *   blended = alpha * overlay + (1 - alpha) * original
 *   => original = clamp(round((blended - alpha * overlay) / (1 - alpha)), 0, 255)
 *
 * @param {Uint8Array} rgba - Raw RGBA pixel buffer (length === width * height * 4)
 * @param {number} width - Image width in pixels
 * @param {number} height - Image height in pixels
 * @param {Float32Array | Uint8Array | number[]} alphaMap - Per-pixel alpha mask [0..1] (or [0..255] if Uint8Array) of size rect.width * rect.height
 * @param {{ x: number, y: number, width: number, height: number, overlayRgb?: [number, number, number], maxAlpha?: number }} rect
 */
export function invertAlphaBlendRgba(rgba, width, height, alphaMap, rect) {
  const src = toUint8Array(rgba);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError("width and height must be positive integers.");
  }
  if (src.length !== width * height * 4) {
    throw new RangeError(`RGBA byte length (${src.length}) must equal width * height * 4 (${width * height * 4}).`);
  }
  const rx = rect.x | 0;
  const ry = rect.y | 0;
  const rw = rect.width | 0;
  const rh = rect.height | 0;
  if (rw <= 0 || rh <= 0 || rx < 0 || ry < 0 || rx + rw > width || ry + rh > height) {
    throw new RangeError("Target rect must lie strictly within the RGBA image bounds.");
  }
  if (alphaMap.length !== rw * rh) {
    throw new RangeError(`alphaMap length (${alphaMap.length}) must equal rect.width * rect.height (${rw * rh}).`);
  }

  const [or, og, ob] = rect.overlayRgb ?? [255, 255, 255];
  const maxAlpha = typeof rect.maxAlpha === "number" ? Math.min(0.99, Math.max(0.01, rect.maxAlpha)) : 0.95;
  const isByteMask = alphaMap instanceof Uint8Array;
  const out = src.slice();
  let modifiedPixels = 0;

  for (let dy = 0; dy < rh; dy += 1) {
    for (let dx = 0; dx < rw; dx += 1) {
      const rawA = alphaMap[dy * rw + dx];
      const a = Math.min(maxAlpha, Math.max(0, isByteMask ? rawA / 255 : rawA));
      if (a <= 1 / 512) continue;

      const idx = ((ry + dy) * width + (rx + dx)) * 4;
      const inv = 1 - a;
      out[idx] = Math.min(255, Math.max(0, Math.round((src[idx] - a * or) / inv)));
      out[idx + 1] = Math.min(255, Math.max(0, Math.round((src[idx + 1] - a * og) / inv)));
      out[idx + 2] = Math.min(255, Math.max(0, Math.round((src[idx + 2] - a * ob) / inv)));
      modifiedPixels += 1;
    }
  }

  return {
    rgba: out,
    width,
    height,
    modifiedPixels,
  };
}
