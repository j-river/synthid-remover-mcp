#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer, VERSION } from "./server.js";

const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    `synthid-remover-mcp v${VERSION}
Local stdio MCP server for C2PA/EXIF/IPTC AI provenance inspection and lossless PNG/JPEG/WebP metadata stripping.

Environment variables:
  SYNTHID_MEDIA_ROOT  Optional directory path enabling read-only relativePath inspection.

Website: https://synthid-remover.net/
Repository: https://github.com/j-river/synthid-remover-mcp
`,
  );
  process.exit(0);
}

const server = createServer();
const transport = new StdioServerTransport();
await server.connect(transport);
