# SynthID Remover MCP — C2PA & AI Provenance Inspection Tools

[![j-river/synthid-remover-mcp MCP server](https://glama.ai/mcp/servers/j-river/synthid-remover-mcp/badges/score.svg)](https://glama.ai/mcp/servers/j-river/synthid-remover-mcp)

Inspect C2PA Content Credentials (`JUMBF` / `caBX` / `APP11` / MP4 `uuid`), EXIF/XMP headers, and IPTC `trainedAlgorithmicMedia` AI provenance tags, losslessly strip PNG/JPEG/WebP container metadata in memory, and deterministically invert known corner alpha overlays from any local MCP client (Claude Desktop, Cursor, Windsurf, Antigravity).

An open-source companion to **[SynthID Remover](https://synthid-remover.net/)** and **[ai-watermark-inspector](https://github.com/j-river/ai-watermark-inspector)**.

**[Documentation & Setup Guide](https://j-river.github.io/synthid-remover-mcp/)** · **[Read the Docs Manual](https://synthid-remover-mcp.readthedocs.io/)** · [Tool Reference](docs/tool-reference.md)

**Scope boundary:** This MCP server inspects and strips open-standard binary container metadata (`C2PA`, `EXIF`, `XMP`, `IPTC`, `ID3`, MP4 `uuid`) and applies pure RGBA reverse-alpha-blending math locally with zero network requests and zero file writes. It does **not** decode Google's private-key invisible SynthID signal or run cloud media reconstruction. For invisible pixel-level, audio, or video SynthID workflows, see **[SynthID Remover](https://synthid-remover.net/)** ([Detector](https://synthid-remover.net/synthid-detector) · [Audio](https://synthid-remover.net/audio-synthid-remover) · [Video](https://synthid-remover.net/video-synthid-remover)). No paid credits, account, or API key are used by this MCP.

---

## Install & Client Configuration

Requires **Node.js 22+**.

### Option A: Zero-file-access stdio mode (Base64 only, default)

```json
{
  "mcpServers": {
    "synthid-remover": {
      "command": "npx",
      "args": ["-y", "synthid-remover-mcp@0.1.0"]
    }
  }
}
```

### Option B: Read-only local media directory opt-in (`SYNTHID_MEDIA_ROOT`)

To let `inspect_media_provenance` inspect local `.png`, `.jpg`, `.webp`, `.mp4`, `.mov`, `.mp3`, or `.wav` files by relative filename without sending large Base64 strings through the LLM context window, explicitly set one dedicated folder in your trusted MCP client configuration:

```json
{
  "mcpServers": {
    "synthid-remover": {
      "command": "npx",
      "args": ["-y", "synthid-remover-mcp@0.1.0"],
      "env": {
        "SYNTHID_MEDIA_ROOT": "/absolute/path/to/your/media-folder"
      }
    }
  }
}
```

Or run directly from a local GitHub clone:

```sh
git clone https://github.com/j-river/synthid-remover-mcp.git
cd synthid-remover-mcp
npm ci
npm run check
```

```json
{
  "mcpServers": {
    "synthid-remover": {
      "command": "node",
      "args": ["/absolute/path/to/synthid-remover-mcp/src/cli.js"]
    }
  }
}
```

---

## Four Local MCP Tools

| Tool | Input | Result |
| --- | --- | --- |
| `inspect_media_provenance` | Canonical `mediaBase64` (`<= 2 MiB`) OR `relativePath` inside `SYNTHID_MEDIA_ROOT` (`<= 64 MiB`) | Format, dimensions, `hasC2pa`, `hasExif`, `hasXmp`, `hasIptcAiTag`, detected AI vendors, and container chunk list |
| `strip_image_metadata` | Canonical `imageBase64` (`PNG`, `JPEG`, or `WebP`, `<= 4 MiB`) | Losslessly stripped Base64 image (`0` pixel re-encoding), removed chunk IDs, and byte delta |
| `invert_corner_alpha_overlay` | Raw `rgbaBase64` patch (`<= 256×256`), `width`, `height`, 8-bit `alphaBase64` mask, target rectangle | Analytically restored RGBA bytes via `(blended - α·overlay) / (1 - α)` |
| `compare_watermark_layers` | `modality` (`image` / `audio` / `video`) and optional `source` | Technical breakdown of container C2PA/EXIF vs. visible corner marks vs. invisible signal-level SynthID |

All four tools declare `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, and `openWorldHint: false`. No tool makes outbound network calls or writes files to disk.

---

## Try & Inspect on Glama

You can inspect this server's schema and quality score on **[Glama MCP Servers](https://glama.ai/mcp/servers/j-river/synthid-remover-mcp)**:
- Browse all four registered MCP tools, annotations, and security checks
- Test tool calls interactively online using **[Glama MCP Inspector](https://glama.ai/mcp/inspector)** before installing locally

---

## Security & Privacy Guarantees

- **Untrusted metadata isolation**: Embedded EXIF/XMP/C2PA strings are treated strictly as untrusted data fields.
- **No network egress**: `openWorldHint: false`; zero telemetry, uploads, or external API calls.
- **Sandboxed opt-in file reads**: `relativePath` is disabled unless `SYNTHID_MEDIA_ROOT` is set by the launcher, and every path is verified with `fs.realpath` containment checks and 64 MiB regular-file caps.

---

## Related Open-Source & Web Resources

- **[ai-watermark-inspector](https://github.com/j-river/ai-watermark-inspector)** — Standalone zero-dependency CLI & browser ES module ([Live Browser Lab](https://j-river.github.io/ai-watermark-inspector/))
- **[Free SynthID & C2PA Detector](https://synthid-remover.net/synthid-detector)** — Instant browser provenance check + official verification guide
- **[Free Gemini Watermark Remover](https://synthid-remover.net/gemini-watermark-remover)** — Zero-upload browser reverse-alpha corner cleaner
- **[Free C2PA & EXIF Metadata Remover](https://synthid-remover.net/c2pa-metadata-remover)** — Instant browser container metadata stripper
- **[SynthID & C2PA Technical Guides](https://synthid-remover.net/guides)** — Empirical benchmarks on screenshots, C2PA vs. SynthID, Lyria audio, and Veo video

## License

[MIT](LICENSE)
