// Copy the current public decks from the approved OneDrive collection into a GitHub release.
// OneDrive is only read, through the same signed-out public view as collect.cjs; nothing there changes.
// Usage: node publish.cjs [--dry-run] [--limit=N] [--max-minutes=N]   (needs gh signed in, or GH_TOKEN)
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const source = require("../../presentations/source.json");
const manifestFile = path.resolve(__dirname, "../../presentations/downloads.json");
const REPOSITORY = process.env.DECKS_REPOSITORY || "rgward/bobsql";
const TAG = "decks";
const args = process.argv.slice(2);
const option = name => args.find(arg => arg.startsWith(`--${name}=`))?.split("=")[1];
const dryRun = args.includes("--dry-run");
const limit = option("limit") ? Number(option("limit")) : Infinity;
const deadline = option("max-minutes") ? Date.now() + Number(option("max-minutes")) * 60000 : Infinity;
const parallel = option("parallel") ? Number(option("parallel")) : 1;
if (!(limit > 0) || !(deadline > Date.now()) || !Number.isInteger(parallel) || parallel < 1 || parallel > 6) {
  throw new Error("Invalid --limit, --max-minutes, or --parallel");
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const ASSET = /^[a-z0-9]+(?:-[a-z0-9]+)*\.pptx$/;

function gh(...params) {
  const result = spawnSync("gh", params, { encoding: "utf8", maxBuffer: 64 * 1024 ** 2 });
  if (result.status !== 0) throw new Error(`gh ${params.slice(0, 2).join(" ")} failed: ${(result.stderr || "").trim()}`);
  return result.stdout;
}

// Non-blocking gh, so other decks keep downloading while one uploads.
function ghAsync(...params) {
  return new Promise((resolve, reject) => {
    const child = spawn("gh", params, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", code => code === 0 ? resolve()
      : reject(new Error(`gh ${params.slice(0, 2).join(" ")} failed: ${stderr.trim()}`)));
  });
}

function plan() {
  const result = spawnSync(process.env.PYTHON || "python", [path.join(__dirname, "build.py"), "--plan-downloads"],
    { encoding: "utf8", maxBuffer: 16 * 1024 ** 2 });
  if (result.status !== 0) throw new Error(`Download plan failed: ${result.stderr.trim()}`);
  const decks = JSON.parse(result.stdout);
  for (const deck of decks) if (!ASSET.test(deck.name)) throw new Error(`Invalid asset name ${deck.name}`);
  return decks;
}

function release() {
  const view = spawnSync("gh", ["release", "view", TAG, "-R", REPOSITORY, "--json", "assets"], { encoding: "utf8" });
  if (view.status === 0) return JSON.parse(view.stdout).assets;
  if (!/release not found/i.test(view.stderr)) throw new Error(`gh release view failed: ${view.stderr.trim()}`);
  if (dryRun) return [];
  gh("release", "create", TAG, "-R", REPOSITORY, "--target", "bw", "--latest=false", "--title", "Presentation decks",
    "--notes", "Current Bob Ward presentation decks (2019 onward, newest version of each talk), copied from the " +
    "public OneDrive collection https://aka.ms/bobwardms, which keeps the full archive. Search them at " +
    "https://rgward.github.io/bobsql/presentations/");
  return [];
}

function readManifest(assets, work) {
  const empty = { repository: REPOSITORY, tag: TAG, assets: {} };
  if (!assets.some(asset => asset.name === "manifest.json")) return empty;
  gh("release", "download", TAG, "-R", REPOSITORY, "-p", "manifest.json", "-D", work, "--clobber");
  const manifest = JSON.parse(fs.readFileSync(path.join(work, "manifest.json"), "utf8"));
  // Trust only entries whose asset is really in the release with the recorded size.
  const sizes = new Map(assets.map(asset => [asset.name, asset.size]));
  for (const [name, entry] of Object.entries(manifest.assets)) {
    if (sizes.get(name) !== entry.size) delete manifest.assets[name];
  }
  return { ...empty, assets: manifest.assets };
}

function saveManifest(manifest, work) {
  const sorted = { repository: REPOSITORY, tag: TAG, assets: Object.fromEntries(
    Object.entries(manifest.assets).sort(([a], [b]) => a.localeCompare(b))) };
  const text = JSON.stringify(sorted, null, 2) + "\n";
  fs.writeFileSync(manifestFile, text);
  fs.writeFileSync(path.join(work, "manifest.json"), text);
  gh("release", "upload", TAG, path.join(work, "manifest.json"), "-R", REPOSITORY, "--clobber");
}

// Signed-out browser session that can read the approved public collection (same approach as collect.cjs).
async function publicSession(profile) {
  const executable = process.env.CHROME_PATH || (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : "google-chrome");
  const chrome = spawn(executable, ["--headless", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0",
    `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; }
    catch { await sleep(100); }
  }
  if (!port) throw new Error("Chrome did not start");
  const targets = await (await fetch(`http://localhost:${port}/json`)).json();
  const socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map();
  let sequence = 0, listing;
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      message.error ? request.reject(new Error("Browser protocol error")) : request.resolve(message.result);
    } else if (message.method === "Network.requestWillBeSent") {
      const url = new URL(message.params.request.url);
      if (url.origin === "https://onedrive.live.com" && url.pathname.endsWith("/RenderListDataAsStream") &&
          url.searchParams.get("RootFolder") === source.root) listing = message.params.request;
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const browserJson = async (url, options) => {
    const result = await send("Runtime.evaluate", { returnByValue: true, awaitPromise: true,
      expression: `(async()=>{const r=await fetch(${JSON.stringify(url)},${JSON.stringify(options)});` +
        "return {status:r.status,text:await r.text()}})()" });
    const value = result.result.value;
    if (!value || value.status !== 200) throw new Error(`Public collection HTTP ${value && value.status}`);
    return JSON.parse(value.text);
  };
  await send("Network.enable");
  await send("Page.navigate", { url: source.collectionUrl });
  for (let i = 0; !listing && i < 600; i++) await sleep(100);
  if (!listing) throw new Error("Public folder did not load anonymously");
  const headers = { "Content-Type": listing.headers["Content-Type"], Authorization: listing.headers.Authorization };
  const folders = new Map();
  async function rows(folder) {
    if (!folders.has(folder)) {
      const found = [];
      let url = new URL(listing.url);
      url.searchParams.set("RootFolder", folder);
      while (url) {
        const data = await browserJson(url.href, { method: "POST", headers, body: listing.postData });
        found.push(...data.ListData.Row);
        const next = data.ListData.NextHref;
        if (!next) url = null;
        else {
          const query = new URLSearchParams(next.replace(/^\?/, ""));
          if (query.get("RootFolder") !== folder) throw new Error("Pagination escaped approved folder");
          url = new URL(listing.url);
          for (const [key, value] of query) url.searchParams.set(key, value);
        }
      }
      folders.set(folder, found);
    }
    return folders.get(folder);
  }
  return {
    // Short-lived anonymous download URL for one approved deck; never written to disk or logs.
    async downloadUrl(deck) {
      const folder = deck.folder ? `${source.root}/${deck.folder}` : source.root;
      if (folder.split("/").includes("..")) throw new Error("Unapproved folder");
      const row = (await rows(folder)).find(entry =>
        entry.UniqueId.replace(/[{}]/g, "").toLowerCase() === deck.id && entry.FSObjType === "0");
      if (!row || row.RemoteItem || row._ShortcutUrl || !row.FileRef.startsWith(source.root + "/")) {
        throw new Error(`Not found in the public collection: ${deck.filename}`);
      }
      if (row[".etag"] !== deck.revision) return null;
      const item = new URL(row[".spItemUrl"]);
      if (item.origin !== "https://onedrive.live.com" || !item.pathname.startsWith("/_api/v2.0/drives/")) {
        throw new Error("Unexpected source metadata endpoint");
      }
      const metadata = await browserJson(item.href, { headers: { Authorization: headers.Authorization } });
      const url = metadata["@microsoft.graph.downloadUrl"] || metadata["@content.downloadUrl"];
      if (!url || new URL(url).protocol !== "https:") throw new Error("Missing HTTPS public download");
      return url;
    },
    close() { socket.close(); chrome.kill(); }
  };
}

async function downloadTo(url, file, size) {
  // Abort if no bytes arrive for two minutes so one stuck transfer cannot hang a run.
  const controller = new AbortController();
  let timer;
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => controller.abort(), 120000); };
  arm();
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Download HTTP ${response.status}`);
    const body = Readable.fromWeb(response.body);
    body.on("data", arm);
    await pipeline(body, fs.createWriteStream(file));
  } finally {
    clearTimeout(timer);
  }
  if (fs.statSync(file).size !== size) throw new Error("Size mismatch");
}

async function main() {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "bobsql-decks-"));
  const profile = path.join(work, "chrome-profile");
  let session;
  try {
    const decks = plan();
    const assets = release();
    const manifest = readManifest(assets, work);
    const wanted = new Set(decks.map(deck => deck.name));
    const stale = assets.map(asset => asset.name).filter(name => name !== "manifest.json" && !wanted.has(name));
    const todo = decks.filter(deck => {
      const entry = manifest.assets[deck.name];
      return !entry || entry.id !== deck.id || entry.revision !== deck.revision;
    });
    const gib = todo.reduce((sum, deck) => sum + deck.size, 0) / 1024 ** 3;
    console.log(`Release ${REPOSITORY}@${TAG}: ${decks.length} planned, ${decks.length - todo.length} current, ` +
      `${todo.length} to upload (${gib.toFixed(1)} GiB), ${stale.length} to remove`);
    if (dryRun) {
      for (const deck of todo.slice(0, 20)) console.log(`  upload ${deck.name}`);
      for (const name of stale) console.log(`  remove ${name}`);
      return;
    }
    let changed = false;
    for (const name of stale) {
      gh("release", "delete-asset", TAG, name, "-R", REPOSITORY, "-y");
      delete manifest.assets[name];
      changed = true;
      console.log(`Removed ${name}`);
    }
    let uploaded = 0, skipped = 0, started = 0;
    if (todo.length) {
      fs.mkdirSync(profile);
      session = await publicSession(profile);
    }
    const queue = [...todo];
    async function publishDeck(deck) {
      const file = path.join(work, deck.name);
      const began = Date.now();
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const url = await session.downloadUrl(deck);
          if (!url) {
            skipped++;
            console.log(`Skipped ${deck.filename}: changed in OneDrive since the last inventory`);
            return;
          }
          await downloadTo(url, file, deck.size);
          await ghAsync("release", "upload", TAG, `${file}#${deck.label}`, "-R", REPOSITORY, "--clobber");
          break;
        } catch (error) {
          if (attempt === 3) throw new Error(`${deck.filename}: ${error.message}`);
          console.log(`Retrying ${deck.name} after: ${error.message}`);
          await sleep(10000 * attempt);
        } finally {
          fs.rmSync(file, { force: true });
        }
      }
      manifest.assets[deck.name] = { id: deck.id, revision: deck.revision, size: deck.size };
      saveManifest(manifest, work);
      changed = false;
      uploaded++;
      console.log(`Uploaded ${uploaded}/${todo.length}: ${deck.name} (${(deck.size / 1048576).toFixed(0)} MB, ` +
        `${((Date.now() - began) / 1000).toFixed(0)} s)`);
    }
    let failure;
    await Promise.all(Array.from({ length: parallel }, async () => {
      while (queue.length && !failure && started < limit && Date.now() <= deadline) {
        started++;
        try { await publishDeck(queue.shift()); }
        catch (error) { failure = error; }
      }
    }));
    if (failure) throw failure;
    if (changed) saveManifest(manifest, work);
    if (!fs.existsSync(manifestFile)) saveManifest(manifest, work);
    const remaining = todo.length - uploaded - skipped;
    console.log(`Done: ${uploaded} uploaded, ${skipped} skipped, ${remaining} left for the next run`);
  } finally {
    if (session) session.close();
    for (let i = 0; i < 20; i++) {
      await sleep(250);
      try { fs.rmSync(work, { recursive: true, force: true }); break; } catch { /* Chrome still exiting */ }
    }
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
