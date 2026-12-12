# Security Model & Watermark Layer Scope

Because media files downloaded from untrusted sources can contain arbitrary strings inside `EXIF`, `XMP`, `ID3v2`, or `JUMBF` blocks—and MCP servers run locally alongside developer workspaces—`synthid-remover-mcp` enforces strict defensive boundaries.

---

## Security & Sandboxing Guarantees

### 1. Zero Network Egress (`openWorldHint: false`)

`synthid-remover-mcp` makes **zero** HTTP, WebSocket, DNS, or telemetry calls. Every byte inspected or stripped stays in local process memory. You can verify and enforce this by running the container with `docker run --network=none`.

### 2. Opt-In, Symlink-Safe Filesystem Containment

- By default (`SYNTHID_MEDIA_ROOT` unset), filesystem access is **completely disabled**; passing `relativePath` returns a clear validation error.
- When `SYNTHID_MEDIA_ROOT` is configured by the host launcher:
  - Both `SYNTHID_MEDIA_ROOT` and the requested `relativePath` are canonicalized via `fs.realpath()` before opening, preventing `../` traversal and symlink escape attacks.
  - Only regular files (`stats.isFile()`) up to **64 MiB** are read; device nodes, FIFOs, and directories are rejected.
  - No tool writes, renames, or deletes files on disk.

### 3. Untrusted Metadata Isolation & Input Bounds

- Embedded metadata strings are never evaluated, passed to a shell, or interpolated into executable instructions; `detectedVendors` only reports fixed allowlisted vendor labels matched against container bytes.
- Strict canonical Base64 validation and byte caps (`2 MiB` inspect Base64, `4 MiB` strip Base64, `65,536` RGBA pixels) prevent memory exhaustion during malformed LLM tool calls.

---

## Technical Scope Boundary: Container Headers vs. Invisible SynthID

Understanding what local binary parsers can and cannot do ensures accurate results:

| Capability | Covered Locally by `synthid-remover-mcp`? | Where to Perform Full Processing |
| --- | --- | --- |
| Detect C2PA `JUMBF` (`caBX`, `APP11`, MP4 `uuid`), EXIF, XMP, and IPTC `trainedAlgorithmicMedia` tags | **Yes** (`inspect_media_provenance`) | Also available in browser at [Free SynthID & C2PA Detector](https://synthid-remover.net/synthid-detector) |
| Losslessly remove C2PA, EXIF, XMP, and IPTC chunks from PNG, JPEG, and WebP (`0` pixel re-encode) | **Yes** (`strip_image_metadata`) | Also available in browser at [Free C2PA Metadata Remover](https://synthid-remover.net/c2pa-metadata-remover) |
| Analytically invert a known semi-transparent RGBA corner overlay | **Yes** (`invert_corner_alpha_overlay`) | Full-image browser UI at [Free Gemini Watermark Remover](https://synthid-remover.net/gemini-watermark-remover) |
| Decode or remove Google DeepMind's private-key invisible **SynthID** pixel, audio spectrogram, or video spacetime watermarks | **No** — SynthID resides inside compressed signal values rather than container headers | [SynthID Remover (Image)](https://synthid-remover.net/) · [Audio SynthID Remover](https://synthid-remover.net/audio-synthid-remover) · [Video SynthID Remover](https://synthid-remover.net/video-synthid-remover) |

For deeper empirical analyses—including how screenshots, cropping, social media re-encoding, and multimodal containers affect C2PA and SynthID—explore the **[SynthID & C2PA Technical Guides](https://synthid-remover.net/guides)**.
