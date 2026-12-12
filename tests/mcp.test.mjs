import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import zlib from "node:zlib";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function buildTestC2paPng() {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const cabx = Buffer.from("jumbc2pa Made with Google AI trainedAlgorithmicMedia", "utf8");
  const raw = Buffer.from([0, 10, 20, 30, 40, 50, 60, 0, 70, 80, 90, 100, 110, 120]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("caBX", cabx),
    pngChunk("IDAT", zlib.deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

async function withConnectedClient(options, run) {
  const server = createServer(options);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

test("registers all 4 read-only local MCP tools with strict annotations", async () => {
  await withConnectedClient({}, async (client) => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "compare_watermark_layers",
      "inspect_media_provenance",
      "invert_corner_alpha_overlay",
      "strip_image_metadata",
    ]);
    for (const t of tools) {
      assert.equal(t.annotations?.readOnlyHint, true);
      assert.equal(t.annotations?.openWorldHint, false);
    }
  });
});

test("inspect_media_provenance and strip_image_metadata work end-to-end over MCP JSON-RPC", async () => {
  await withConnectedClient({}, async (client) => {
    const pngB64 = buildTestC2paPng().toString("base64");

    const inspected = await client.callTool({
      name: "inspect_media_provenance",
      arguments: { mediaBase64: pngB64 },
    });
    assert.ok(!inspected.isError);
    const data1 = JSON.parse(inspected.content[0].text);
    assert.equal(data1.report.format, "png");
    assert.equal(data1.report.hasC2pa, true);
    assert.equal(data1.report.hasIptcAiTag, true);

    const stripped = await client.callTool({
      name: "strip_image_metadata",
      arguments: { imageBase64: pngB64 },
    });
    assert.ok(!stripped.isError);
    const data2 = JSON.parse(stripped.content[0].text);
    assert.deepEqual(data2.removedChunks, ["caBX"]);
    assert.equal(data2.hadC2paBefore, true);
    assert.equal(data2.hasAnyProvenanceAfter, false);
  });
});

test("enforces SYNTHID_MEDIA_ROOT opt-in and blocks path traversal", async () => {
  // Without mediaRoot: blocks relativePath
  await withConnectedClient({}, async (client) => {
    const res = await client.callTool({
      name: "inspect_media_provenance",
      arguments: { relativePath: "sample.png" },
    });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /MEDIA_ROOT_REQUIRED/);
  });

  // With mediaRoot: allows inside root, blocks ../ traversal
  const tmp = await mkdtemp(path.join(os.tmpdir(), "srmcp-"));
  try {
    await writeFile(path.join(tmp, "sample.png"), buildTestC2paPng());
    await withConnectedClient({ mediaRoot: tmp }, async (client) => {
      const okRes = await client.callTool({
        name: "inspect_media_provenance",
        arguments: { relativePath: "sample.png" },
      });
      assert.ok(!okRes.isError);
      const parsed = JSON.parse(okRes.content[0].text);
      assert.equal(parsed.report.hasC2pa, true);

      const badRes = await client.callTool({
        name: "inspect_media_provenance",
        arguments: { relativePath: "../outside.png" },
      });
      assert.equal(badRes.isError, true);
      assert.match(badRes.content[0].text, /INVALID_PATH/);
    });
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("invert_corner_alpha_overlay and compare_watermark_layers succeed", async () => {
  await withConnectedClient({}, async (client) => {
    const rgba = Buffer.from([200, 200, 200, 255, 180, 180, 180, 255, 160, 160, 160, 255, 140, 140, 140, 255]);
    const alpha = Buffer.from([128]);
    const inv = await client.callTool({
      name: "invert_corner_alpha_overlay",
      arguments: {
        rgbaBase64: rgba.toString("base64"),
        width: 2,
        height: 2,
        alphaBase64: alpha.toString("base64"),
        rectX: 1,
        rectY: 1,
        rectWidth: 1,
        rectHeight: 1,
      },
    });
    assert.ok(!inv.isError);
    const invData = JSON.parse(inv.content[0].text);
    assert.equal(invData.modifiedPixels, 1);

    const cmp = await client.callTool({
      name: "compare_watermark_layers",
      arguments: { modality: "video", source: "google-veo" },
    });
    assert.ok(!cmp.isError);
    const cmpData = JSON.parse(cmp.content[0].text);
    assert.equal(cmpData.modality, "video");
    assert.ok(cmpData.sources["google-veo"]);
  });
});
