import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const textTypes = new Set(['.js', '.css', '.html', '.json', '.svg']);
const binaryTypes = new Set(['.bin', '.glb']);
const { BROTLI_PARAM_QUALITY, BROTLI_PARAM_MODE, BROTLI_MODE_TEXT, BROTLI_MODE_GENERIC } = zlib.constants;
const assets = [];

// Report the original transfer size when a compressed version would be larger.
function writeSmaller(file, compressed, rawSize) {
  if (compressed.length >= rawSize) return rawSize;
  fs.writeFileSync(file, compressed);
  return compressed.length;
}

function compressDirectory(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      compressDirectory(file);
      continue;
    }
    const ext = path.extname(entry.name).toLowerCase();
    const isText = textTypes.has(ext);
    if (!entry.isFile() || (!isText && !binaryTypes.has(ext))) continue;
    const buf = fs.readFileSync(file);
    const raw = buf.length;
    if (raw < 128) continue;
    const br = writeSmaller(file + '.br', zlib.brotliCompressSync(buf, {
      params: {
        [BROTLI_PARAM_QUALITY]: 11,
        [BROTLI_PARAM_MODE]: isText ? BROTLI_MODE_TEXT : BROTLI_MODE_GENERIC,
      },
    }), raw);
    const gz = writeSmaller(file + '.gz', zlib.gzipSync(buf, { level: 9 }), raw);
    assets.push({ name: path.relative(dist, file).split(path.sep).join('/'), raw, gz, br });
  }
}

function sizes({ raw, gz, br }) {
  const kb = bytes => (bytes / 1024).toFixed(1);
  const compressed = bytes => `${kb(bytes)} (${raw ? (100 * (raw - bytes) / raw).toFixed(1) : '0.0'}% saved)`;
  return { 'Raw KB': kb(raw), 'Gzip KB': compressed(gz), 'Brotli KB': compressed(br) };
}

compressDirectory(dist);
assets.sort((a, b) => b.raw - a.raw);
const total = { raw: 0, gz: 0, br: 0 };
const report = {};
for (const [i, asset] of assets.entries()) {
  total.raw += asset.raw;
  total.gz += asset.gz;
  total.br += asset.br;
  if (i < 5 || /^(player\.glb|moves\.bin|(?:three|index)(?:-.*)?\.(?:js|css))$/.test(path.basename(asset.name))) {
    report[asset.name] = sizes(asset);
  }
}
report[`Total (${assets.length} files)`] = sizes(total);
console.log('\nPrecompressed assets');
console.table(report);
