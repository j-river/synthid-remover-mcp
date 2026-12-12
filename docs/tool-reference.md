# MCP Tool Reference

All four tools registered by `synthid-remover-mcp` carry strict MCP safety annotations:

- `readOnlyHint: true`
- `destructiveHint: false`
- `idempotentHint: true`
- `openWorldHint: false`

No tool modifies files on disk or transmits bytes over the network.

---

## 1. `inspect_media_provenance`

Inspects binary container chunks across **PNG, JPEG, WebP, MP4, MOV, MP3, and WAV** to detect C2PA JUMBF manifests, EXIF/XMP headers, IPTC `trainedAlgorithmicMedia` AI tags, and AI vendor identifiers.

### Input Parameters (Provide Exactly One)

| Parameter | Type | Constraints | Description |
| --- | --- | --- | --- |
| `mediaBase64` | `string` *(optional)* | Canonical padded Base64, `<= 2 MiB` decoded | Raw media file bytes encoded as Base64 (no `data:...;base64,` prefix). |
| `relativePath` | `string` *(optional)* | Relative path inside `SYNTHID_MEDIA_ROOT`, `<= 64 MiB` | Local filename inside the configured read-only `SYNTHID_MEDIA_ROOT` directory. Disabled when `SYNTHID_MEDIA_ROOT` is unset. |

### Structured Output Fields

- `format`: `"png" | "jpeg" | "webp" | "mp4" | "mov" | "mp3" | "wav" | "unknown"`
- `mime`: Standard MIME type string
- `byteLength`: Total inspected container size in bytes
- `dimensions`: `{ width, height }` for supported image containers, or `null`
- `hasC2pa`: `true` if `caBX`, `APP11` JUMBF, WebP `C2PA`, MP4 C2PA `uuid`, or C2PA manifest strings are present
- `hasExif`: `true` if `eXIf`, `APP1` `Exif`, or WebP `EXIF` chunks are present
- `hasXmp`: `true` if XMP packets or PNG text XMP blocks are present
- `hasIptcAiTag`: `true` if IPTC `trainedAlgorithmicMedia` / `compositeWithTrainedAlgorithmicMedia` declarations are detected
- `detectedVendors`: Array of matched AI generator signatures (e.g., `"Google AI"`, `"OpenAI"`, `"Adobe Firefly"`)
- `chunks`: Ordered array of `{ id, byteLength, removable }` container segments
- `canStripLosslessly`: `true` for `png`, `jpeg`, and `webp`
- `socialAutoLabelLikely`: `true` when Layer 1 tags likely to trigger Instagram *"AI Info"* or TikTok *"AI-generated"* auto-badges are present

---

## 2. `strip_image_metadata`

Losslessly removes C2PA (`caBX`, `APP11`, `C2PA`), EXIF (`eXIf`, `APP1`, `EXIF`), XMP (`iTXt`, `tEXt`, `zTXt`, `XMP `), and IPTC (`APP13`) metadata segments from a **PNG**, **JPEG**, or **WebP** image in memory without re-encoding compressed image pixels.

### Input Parameters

| Parameter | Type | Constraints | Description |
| --- | --- | --- | --- |
| `imageBase64` | `string` *(required)* | Canonical padded Base64, `<= 4 MiB` decoded | Raw PNG, JPEG, or WebP file bytes encoded as Base64. |

### Output Payload

Returns JSON containing:

- `format` & `mime`
- `removedChunks`: List of stripped chunk/segment identifiers (e.g., `["caBX", "iTXt"]`)
- `bytesRemoved`: Exact byte reduction
- `cleanedImageBase64`: Losslessly cleaned container encoded as Base64, preserving 100% of compressed pixel data (`PSNR = ∞`)

For larger images or interactive browser downloads without Base64 size caps, use the **[Free C2PA & EXIF Metadata Remover](https://synthid-remover.net/c2pa-metadata-remover)**.

---

## 3. `invert_corner_alpha_overlay`

Applies analytical reverse alpha blending on a raw 8-bit `RGBA` pixel buffer (`<= 256 × 256` pixels) using a known per-pixel opacity mask:

```text
original = clamp(round((blended - alpha * overlay) / (1 - alpha)), 0, 255)
```

### Input Parameters

| Parameter | Type | Constraints | Description |
| --- | --- | --- | --- |
| `rgbaBase64` | `string` *(required)* | `width * height * 4` bytes | Raw 8-bit RGBA pixel patch encoded as Base64. |
| `width` | `integer` *(required)* | `1..256` (`width * height <= 65536`) | Patch width in pixels. |
| `height` | `integer` *(required)* | `1..256` (`width * height <= 65536`) | Patch height in pixels. |
| `alphaBase64` | `string` *(required)* | `rect.width * rect.height` bytes | 8-bit (`0..255`) single-channel opacity mask for the overlay rectangle. |
| `rect` | `object` *(required)* | `{ x, y, width, height }` | Target sub-rectangle inside the RGBA patch, plus optional `overlayRgb` (`[255, 255, 255]`) and `maxAlpha` (`0.98`). |

For full-resolution Gemini image restoration directly in the browser with calibrated corner masks, use the **[Free Gemini Watermark Remover](https://synthid-remover.net/gemini-watermark-remover)**.

---

## 4. `compare_watermark_layers`

Returns structured architectural guidance comparing **Layer 1 container metadata** (`C2PA`/`EXIF`/`IPTC`), **Layer 2 visible corner emblems**, and **Layer 3 invisible signal watermarks** (`SynthID`) for a specific media modality.

### Input Parameters

| Parameter | Type | Constraints | Description |
| --- | --- | --- | --- |
| `modality` | `"image" \| "audio" \| "video"` *(required)* | Enum | Target media modality. |
| `source` | `string` *(optional)* | `<= 80` chars | Optional generator or platform context (e.g., `"Gemini"`, `"Veo"`, `"Lyria"`, `"Instagram"`). |

Helps LLM agents recommend the right workflow—such as distinguishing lossless C2PA stripping for [Instagram AI Info](https://synthid-remover.net/remove-ai-info-instagram) or [TikTok AI Labels](https://synthid-remover.net/remove-ai-label-tiktok) from multimodal invisible watermark cleaning for [Images](https://synthid-remover.net/), [Audio](https://synthid-remover.net/audio-synthid-remover), and [Video](https://synthid-remover.net/video-synthid-remover).
