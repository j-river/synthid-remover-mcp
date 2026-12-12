# MCP Tool Reference

## 1. `inspect_media_provenance`
Inspects binary container chunks without modifying files or making network calls.
- **`mediaBase64`** *(optional string)*: Canonical padded Base64 bytes (`<= 2 MiB` decoded).
- **`relativePath`** *(optional string)*: Relative path inside `SYNTHID_MEDIA_ROOT` (`<= 64 MiB`). Disabled unless `SYNTHID_MEDIA_ROOT` is configured by the MCP host.

## 2. `strip_image_metadata`
Losslessly removes C2PA (`caBX`, `APP11`, `C2PA`), EXIF (`eXIf`, `APP1`, `EXIF`), XMP (`iTXt`, `tEXt`, `zTXt`, `XMP `), and IPTC (`APP13`) metadata segments from PNG, JPEG, or WebP Base64 bytes (`<= 4 MiB` decoded). Zero pixel re-encoding.

## 3. `invert_corner_alpha_overlay`
Applies analytical reverse alpha blending `original = clamp(round((blended - alpha * overlay) / (1 - alpha)), 0, 255)` on a raw RGBA corner buffer (`<= 65,536` pixels) using a supplied 8-bit alpha mask.

## 4. `compare_watermark_layers`
Returns structured reference documentation comparing container headers (`C2PA`/`EXIF`/`IPTC`), visible corner emblems, and invisible signal-level watermarks (`SynthID`) across `image`, `audio`, and `video`.
