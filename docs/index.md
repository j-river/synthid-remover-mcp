# SynthID Remover MCP Server

**Local stdio Model Context Protocol (MCP) server for inspecting C2PA Content Credentials, EXIF/XMP headers, and IPTC AI provenance tags, losslessly stripping PNG/JPEG/WebP container metadata, and analytically inverting corner alpha overlays.**

- **Official MCP Registry ID**: `io.github.j-river/synthid-remover`
- **npm Package**: [`synthid-remover-mcp`](https://www.npmjs.com/package/synthid-remover-mcp)
- **GitHub Repository**: [`j-river/synthid-remover-mcp`](https://github.com/j-river/synthid-remover-mcp)
- **Glama Hosted Directory & Inspector**: [`j-river/synthid-remover-mcp` on Glama](https://glama.ai/mcp/servers/j-river/synthid-remover-mcp)
- **Core Parsing Library**: [`ai-watermark-inspector`](https://github.com/j-river/ai-watermark-inspector)
- **Multimodal Web Platform**: [SynthID Remover](https://synthid-remover.net/)

---

## Why Use an MCP Server for Media Provenance?

AI coding assistants and autonomous desktop agents (Claude Desktop, Cursor, Windsurf, Cline, Antigravity) routinely generate, edit, and QA marketing images, UI assets, audio narration, and demo videos—yet standard LLM file tools cannot parse binary `JUMBF` (`caBX` / `APP11` / MP4 `uuid`) boxes or strip metadata without corrupting compressed pixel streams.

`synthid-remover-mcp` exposes four deterministic, zero-network local tools over MCP `stdio`:

| MCP Tool Name | Primary Purpose | Mutates Disk? | Network Calls? |
| --- | --- | --- | --- |
| `inspect_media_provenance` | Parse PNG, JPEG, WebP, MP4, MOV, MP3, or WAV headers for C2PA, EXIF, XMP, and IPTC AI vendor claims | No | None |
| `strip_image_metadata` | Losslessly drop provenance chunks from PNG, JPEG, or WebP Base64 payloads (`0` pixel re-encoding) | No (in-memory) | None |
| `invert_corner_alpha_overlay` | Analytically restore RGBA pixels beneath a known semi-transparent corner emblem | No (in-memory) | None |
| `compare_watermark_layers` | Reference technical matrix comparing Layer 1 container tags, Layer 2 corner marks, and Layer 3 invisible SynthID | No | None |

---

## 30-Second Quick Start

Add the server to your MCP client configuration (requires **Node.js 22+**):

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

Then ask your AI assistant:

> *"Inspect `hero-banner.png` in my configured media folder and tell me whether C2PA Content Credentials or IPTC `trainedAlgorithmicMedia` tags are present that would trigger Instagram's AI Info badge."*

---

## Companion Browser & Multimodal Tools

Need a direct drag-and-drop browser interface or invisible signal-level SynthID processing?

- **[Free SynthID & C2PA Detector](https://synthid-remover.net/synthid-detector)** — Instant in-browser C2PA/EXIF/IPTC inspection + official SynthID verification guide
- **[Free C2PA & EXIF Metadata Remover](https://synthid-remover.net/c2pa-metadata-remover)** — Zero-upload browser container metadata cleaner
- **[Free Gemini Watermark Remover](https://synthid-remover.net/gemini-watermark-remover)** — Zero-upload browser reverse-alpha corner restoration
- **[SynthID Remover](https://synthid-remover.net/)** — Multimodal invisible watermark & metadata cleaning for **Images**, **[Audio](https://synthid-remover.net/audio-synthid-remover)**, and **[Video](https://synthid-remover.net/video-synthid-remover)**

---

## Documentation Sections

- **[Client Setup (Claude, Cursor, Windsurf, Docker)](client-setup.md)** — Ready-to-paste client configs and `SYNTHID_MEDIA_ROOT` directory sandboxing.
- **[MCP Tool Reference](tool-reference.md)** — Input parameters, size limits, JSON response payloads, and MCP tool annotations.
- **[Security & Watermark Layer Scope](security-and-scope.md)** — Prompt-injection isolation, filesystem containment guarantees, and the technical boundary between container metadata and invisible SynthID signals.
