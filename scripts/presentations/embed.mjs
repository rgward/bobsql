// Build deck embeddings for the catalog's meaning-based search.
// The browser embeds each query with this same model; no service or credential is involved.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "@huggingface/transformers";

const MODEL = { model: "Xenova/all-MiniLM-L6-v2", dtype: "q8", dimensions: 384 };
const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(here, "../../presentations/embeddings.json");
const python = process.env.PYTHON || "python";

const documents = spawnSync(python, [path.join(here, "build.py"), "--embedding-documents"],
  { encoding: "utf8", maxBuffer: 64 * 1024 ** 2 });
if (documents.status !== 0) throw new Error(`Unable to prepare embedding text: ${documents.stderr.trim()}`);
const texts = JSON.parse(documents.stdout);

let previous = {};
if (fs.existsSync(output)) {
  const saved = JSON.parse(fs.readFileSync(output, "utf8"));
  if (Object.entries(MODEL).every(([key, value]) => saved[key] === value)) previous = saved.vectors;
}
const digest = text => crypto.createHash("sha256").update(text, "utf8").digest("hex");
const pending = Object.entries(texts).filter(([id, text]) => previous[id]?.sha256 !== digest(text));
console.log(`${Object.keys(texts).length} decks; embedding ${pending.length} new or changed`);

const vectors = {};
for (const [id, text] of Object.entries(texts)) {
  if (previous[id]?.sha256 === digest(text)) vectors[id] = previous[id];
}
if (pending.length) {
  const extractor = await pipeline("feature-extraction", MODEL.model, { dtype: MODEL.dtype });
  for (let start = 0; start < pending.length; start += 16) {
    const batch = pending.slice(start, start + 16);
    const result = await extractor(batch.map(([, text]) => text), { pooling: "mean", normalize: true });
    if (result.dims[1] !== MODEL.dimensions) throw new Error(`Unexpected embedding size ${result.dims}`);
    batch.forEach(([id, text], row) => {
      const values = result.data.subarray(row * MODEL.dimensions, (row + 1) * MODEL.dimensions);
      const bytes = Int8Array.from(values, value => Math.max(-127, Math.min(127, Math.round(value * 127))));
      vectors[id] = { sha256: digest(text), vector: Buffer.from(bytes.buffer).toString("base64") };
    });
    console.log(`Embedded ${Math.min(start + 16, pending.length)}/${pending.length}`);
  }
}

const sorted = Object.fromEntries(Object.entries(vectors).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(output + ".tmp", JSON.stringify({ ...MODEL, scale: 127, vectors: sorted }, null, 1) + "\n");
fs.renameSync(output + ".tmp", output);
console.log(`Wrote ${path.relative(process.cwd(), output)}`);
