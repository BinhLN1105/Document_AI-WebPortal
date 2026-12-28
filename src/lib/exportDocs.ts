import type { DocItem, PortalJobItem } from "../types";

export function decodeDocEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

export function buildDocumentFullMarkdown(doc: DocItem): string {
  const parts: string[] = [`# ${decodeDocEntities(doc.title)}`];

  if (doc.specs && doc.specs.length > 0) {
    parts.push("");
    parts.push("## Key Specifications");
    parts.push("");
    for (const spec of doc.specs) {
      parts.push(`- **${decodeDocEntities(spec.key)}:** ${decodeDocEntities(spec.value)}`);
    }
  }

  const md = decodeDocEntities(doc.markdown).trim();
  if (md) {
    parts.push("");
    parts.push(md);
  }

  if (doc.mermaid_diagram) {
    parts.push("");
    parts.push("## Architecture / Flow Diagram");
    parts.push("");
    parts.push("```mermaid");
    parts.push(decodeDocEntities(doc.mermaid_diagram).trim());
    parts.push("```");
  }

  parts.push("");
  return parts.join("\n");
}

// Precomputed standard IEEE 802.3 CRC-32 table for PKZIP compliance
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { time: dosTime, date: dosDate };
}

/**
 * Creates a standards-compliant UTF-8 PKZIP archive (Store method 0) with zero external dependencies.
 */
export function createZipBlob(entries: Array<{ path: string; content: string }>): Blob {
  const encoder = new TextEncoder();
  const { time, date } = getDosDateTime(new Date());

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/\\/g, "/").replace(/^\/+/, "");
    const nameBytes = encoder.encode(cleanPath);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);
    const size = dataBytes.length;

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag (bit 11)
    lv.setUint16(8, 0, true); // Compression method: 0 (store)
    lv.setUint16(10, time, true);
    lv.setUint16(12, date, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Store
    cv.setUint16(12, time, true);
    cv.setUint16(14, date, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra
    cv.setUint16(32, 0, true); // Comment
    cv.setUint16(34, 0, true); // Disk start
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Local header offset
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const part of centralParts) {
    centralSize += part.length;
  }

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((p) => p.buffer as ArrayBuffer),
    ...centralParts.map((p) => p.buffer as ArrayBuffer),
    eocd.buffer as ArrayBuffer,
  ];
  return new Blob(blobParts, { type: "application/zip" });
}

export function downloadJobAsZip(job: PortalJobItem): void {
  const docs = job.documents ?? [];
  const entries: Array<{ path: string; content: string }> = [];
  const seenPaths = new Set<string>();

  for (const doc of docs) {
    const basePath = doc.path.replace(/\\/g, "/").replace(/^\/+/, "") || `${doc.doc_id}.md`;
    let safePath = basePath;
    let suffix = 2;
    while (seenPaths.has(safePath)) {
      safePath = basePath.replace(/(\.md)?$/i, `_${suffix}$1`);
      suffix += 1;
    }
    seenPaths.add(safePath);
    entries.push({
      path: safePath,
      content: buildDocumentFullMarkdown(doc),
    });
  }

  if (job.code_map) {
    entries.push({
      path: "code_map.json",
      content: JSON.stringify(job.code_map, null, 2),
    });
  }

  entries.push({
    path: "job_metadata.json",
    content: JSON.stringify(
      {
        job_id: job.job_id,
        repo_url: job.repo_url,
        branch: job.branch,
        commit_sha: job.commit_sha,
        documents_count: docs.length,
        code_map_nodes_count: job.code_map?.length ?? 0,
        metadata: job.metadata,
      },
      null,
      2
    ),
  });

  const blob = createZipBlob(entries);
  const url = URL.createObjectURL(blob);
  const repoSlug = job.repo_url
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const shortSha = job.commit_sha ? `_${job.commit_sha.slice(0, 7)}` : "";
  const filename = `${repoSlug || job.job_id}${shortSha}_docs.zip`;

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Exports the currently rendered documentation DOM (including vector Mermaid SVGs)
 * to a clean A4 print/PDF window with zero backend dependencies.
 */
export function exportRenderedDocToPdf(params: {
  title: string;
  docPath: string;
  repoShort: string;
  branch: string;
  commitSha?: string | null;
  contentHtml: string;
}): boolean {
  const printWin = window.open("", "_blank", "width=1024,height=800");
  if (!printWin) return false;

  const metaLine = [
    params.repoShort,
    `branch: ${params.branch}`,
    params.commitSha ? `commit: ${params.commitSha.slice(0, 8)}` : null,
    params.docPath,
  ]
    .filter(Boolean)
    .join(" · ");

  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(params.title)}</title>
    <style>
      @page { size: A4; margin: 16mm 14mm; }
      * { box-sizing: border-box; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        color: #0f172a;
        background: #ffffff;
        margin: 0;
        padding: 0;
        font-size: 13px;
        line-height: 1.65;
      }
      .pdf-header {
        border-bottom: 2px solid #0f172a;
        padding-bottom: 10px;
        margin-bottom: 18px;
      }
      .pdf-title {
        font-size: 20px;
        font-weight: 700;
        margin: 0 0 4px 0;
        color: #0f172a;
      }
      .pdf-meta {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        color: #475569;
      }
      button { display: none !important; }
      h1 { font-size: 18px; margin: 18px 0 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
      h2 { font-size: 15px; margin: 16px 0 6px; border-bottom: 1px solid #f1f5f9; padding-bottom: 3px; }
      h3 { font-size: 13.5px; margin: 12px 0 4px; }
      p { margin: 6px 0; }
      ul, ol { padding-left: 20px; margin: 6px 0; }
      li { margin: 3px 0; }
      code {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        background: #f1f5f9;
        border: 1px solid #e2e8f0;
        border-radius: 4px;
        padding: 1px 4px;
        font-size: 11.5px;
      }
      pre {
        background: #0f172a;
        color: #e2e8f0;
        border-radius: 8px;
        padding: 10px 12px;
        overflow-x: auto;
        font-size: 11px;
        white-space: pre-wrap;
        word-break: break-word;
      }
      pre code { background: transparent; border: none; color: inherit; padding: 0; }
      table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12px; }
      th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
      th { background: #f8fafc; font-weight: 600; }
      svg { max-width: 100%; height: auto; display: block; margin: 8px auto; }
      .pdf-body > div { margin-bottom: 14px; }
      .mermaid-svg-host { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; page-break-inside: avoid; }
    </style>
  </head>
  <body>
    <div class="pdf-header">
      <h1 class="pdf-title">${escapeHtml(params.title)}</h1>
      <div class="pdf-meta">${escapeHtml(metaLine)}</div>
    </div>
    <div class="pdf-body">${params.contentHtml}</div>
    <script>
      window.addEventListener("load", function() {
        setTimeout(function() { window.print(); }, 250);
      });
    </script>
  </body>
</html>`);
  printWin.document.close();
  return true;
}
