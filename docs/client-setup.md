# Client Setup (Claude Desktop, Cursor, Windsurf, Cline & Docker)

`synthid-remover-mcp` communicates over standard MCP `stdio` JSON-RPC and requires **Node.js 22 or newer** (or Docker). No API key, account, or environment secret is required.

---

## Choosing a Mode: Base64-Only vs. `SYNTHID_MEDIA_ROOT`

By default, `synthid-remover-mcp` runs with **zero filesystem access**—accepting only in-memory Base64 media payloads. When inspecting larger local `.mp4`, `.mov`, `.wav`, or high-resolution `.png` assets without passing multi-megabyte Base64 strings through the LLM context window, opt into a single read-only directory via `SYNTHID_MEDIA_ROOT`.

### Mode A: Default Zero-Filesystem Mode (Base64 Only)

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

### Mode B: Sandboxed Read-Only Media Folder (`SYNTHID_MEDIA_ROOT`)

```json
{
  "mcpServers": {
    "synthid-remover": {
      "command": "npx",
      "args": ["-y", "synthid-remover-mcp@0.1.0"],
      "env": {
        "SYNTHID_MEDIA_ROOT": "/Users/you/Projects/marketing-assets"
      }
    }
  }
}
```

---

## Client-Specific Configuration Paths

### Claude Desktop

Add one of the blocks above to your Claude Desktop configuration file and restart Claude Desktop:

- **macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows**: `%APPDATA%\Claude\claude_desktop_config.json`
- **Linux**: `~/.config/Claude/claude_desktop_config.json`

### Cursor

Save the JSON block in either:

- **Project-scoped**: `.cursor/mcp.json` inside your repository root
- **Global**: `~/.cursor/mcp.json`

### Windsurf / Codeium

Open `~/.codeium/windsurf/mcp_config.json` and merge the `"synthid-remover"` entry under `"mcpServers"`.

### Cline / VS Code MCP Clients

Open your Cline MCP Settings JSON file (`cline_mcp_settings.json`) and add the `"synthid-remover"` server entry. Because all four tools declare `readOnlyHint: true` and `destructiveHint: false`, you can safely enable auto-approve for read-only provenance checks if desired.

---

## Running via Docker

The repository ships a minimal `node:22-alpine` `Dockerfile` running as an unprivileged `node` user:

```bash
git clone https://github.com/j-river/synthid-remover-mcp.git
cd synthid-remover-mcp
docker build -t synthid-remover-mcp .
```

Configure your MCP host to invoke the container over `stdio` (`-i` without `-t`), optionally mounting a single read-only host folder to `/media`:

```json
{
  "mcpServers": {
    "synthid-remover": {
      "command": "docker",
      "args": [
        "run",
        "--rm",
        "-i",
        "--network=none",
        "-v",
        "/absolute/path/to/assets:/media:ro",
        "-e",
        "SYNTHID_MEDIA_ROOT=/media",
        "synthid-remover-mcp"
      ]
    }
  }
}
```

Notice `--network=none`: the container functions completely offline because `synthid-remover-mcp` performs 100% local binary container analysis.

---

## Online Schema & Live Tool Testing (No Install)

Want to inspect the live JSON-RPC schema or send a test call before configuring a local client?

- Inspect tool schemas on **[Glama MCP Directory](https://glama.ai/mcp/servers/j-river/synthid-remover-mcp)**
- Drag and drop real files directly in your browser using the **[Free SynthID & C2PA Detector](https://synthid-remover.net/synthid-detector)** or **[Live Browser Provenance Lab](https://j-river.github.io/ai-watermark-inspector/)**
