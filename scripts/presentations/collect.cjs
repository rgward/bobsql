// Collect only the approved public folder in a disposable, signed-out browser.
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const source = require("../../presentations/source.json");
const output = path.resolve(__dirname, "../../presentations/catalog.json");
const inventoryFile = path.resolve(__dirname, "../../presentations/inventory.json");
const args = process.argv.slice(2);
const inventoryOnly = args.includes("--inventory-only");
const limitArg = args.find(arg => arg.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.slice(8)) : Infinity;
if (!(limit > 0) || (limit !== Infinity && !Number.isInteger(limit))) throw new Error("Invalid --limit");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bobsql-public-decks-"));
const executable = process.env.CHROME_PATH || (process.platform === "win32"
  ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" : "google-chrome");
const chrome = spawn(executable, ["--headless", "--disable-gpu", "--no-first-run",
  "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
let socket;
let send;
const pending = new Map();
let sequence = 0;
const scoped = file => file.startsWith(source.root + "/") && !file.split("/").includes("..");
const write = (file, value) => {
  const temporary = file + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n");
  for (let attempt = 0; ; attempt++) {
    try { fs.renameSync(temporary, file); return; }
    catch (error) {
      if (attempt === 9 || !["EBUSY", "EPERM", "EACCES", "UNKNOWN"].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
    }
  }
};
const publicUrl = file => {
  const url = new URL("https://onedrive.live.com/");
  url.searchParams.set("id", file);
  url.searchParams.set("redeem", source.share);
  return url.href;
};
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error("Public-browser operation failed");
  return result.result.value;
}
async function browserJson(url, options) {
  const result = await evaluate(`(async()=>{const r=await fetch(${JSON.stringify(url)},${JSON.stringify(options)});return {status:r.status,text:await r.text()}})()`);
  if (result.status !== 200) throw new Error(`Public collection HTTP ${result.status}`);
  return JSON.parse(result.text);
}
async function collect() {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; break; }
    catch (error) {
      if (!["ENOENT", "EBUSY", "EPERM", "EACCES", "UNKNOWN"].includes(error.code)) throw error;
      await sleep(100);
    }
  }
  if (!port) throw new Error("Chrome did not start");
  const targets = await (await fetch(`http://localhost:${port}/json`)).json();
  socket = new WebSocket(targets.find(target => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  let listing;
  socket.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error("Browser protocol error"));
      else request.resolve(message.result);
    } else if (message.method === "Network.requestWillBeSent") {
      const request = message.params.request;
      const url = new URL(request.url);
      if (url.origin === "https://onedrive.live.com" &&
          url.pathname.endsWith("/RenderListDataAsStream") &&
          url.searchParams.get("RootFolder") === source.root) listing = request;
    }
  });
  send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await send("Network.enable");
  await send("Page.navigate", { url: source.collectionUrl });
  for (let i = 0; !listing && i < 600; i++) await sleep(100);
  if (!listing) throw new Error("Public folder did not load anonymously; no output changed");
  const headers = { "Content-Type": listing.headers["Content-Type"], Authorization: listing.headers.Authorization };
  const queue = [source.root];
  const visited = new Set();
  const files = [];
  while (queue.length) {
    const folder = queue.shift();
    if (visited.has(folder)) throw new Error("Duplicate/cyclic folder");
    visited.add(folder);
    let url = new URL(listing.url);
    url.searchParams.set("RootFolder", folder);
    const pages = new Set();
    while (url) {
      if (pages.has(url.href)) throw new Error("Repeated collection page");
      pages.add(url.href);
      const data = await browserJson(url.href, { method: "POST", headers, body: listing.postData });
      if (!Array.isArray(data.ListData?.Row)) throw new Error("Unexpected public listing format");
      for (const row of data.ListData.Row) {
        if (!scoped(row.FileRef)) throw new Error("Collection returned an out-of-scope item");
        if (row.RemoteItem || row._ShortcutUrl) throw new Error("Shortcuts are not approved sources");
        if (row.FSObjType === "1") queue.push(row.FileRef);
        else if (/\.pptx$/i.test(row.FileLeafRef)) {
          const item = new URL(row[".spItemUrl"]);
          if (item.origin !== "https://onedrive.live.com" || !item.pathname.startsWith("/_api/v2.0/drives/")) {
            throw new Error("Unexpected source metadata endpoint");
          }
          files.push({
            id: row.UniqueId.replace(/[{}]/g, "").toLowerCase(), filename: row.FileLeafRef,
            folder: folder.slice(source.root.length + 1), sourceUrl: publicUrl(row.FileRef),
            revision: row[".etag"], size: Number(row.File_x0020_Size),
            modified: row["Modified."],
            metadataUrl: item.href
          });
        }
      }
      const next = data.ListData.NextHref;
      if (!next) url = null;
      else {
        const query = new URLSearchParams(next.replace(/^\?/, ""));
        if (query.get("RootFolder") !== folder) throw new Error("Pagination escaped approved folder");
        url = new URL(listing.url);
        for (const [key, value] of query) url.searchParams.set(key, value);
      }
    }
    if (visited.size % 25 === 0 || !queue.length) console.log(`Listed ${visited.size} folders; ${files.length} PPTX files`);
  }
  if (!files.length) throw new Error("Empty public inventory; refusing to replace catalog");
  files.sort((a, b) => a.id.localeCompare(b.id));
  if (new Set(files.map(file => file.id)).size !== files.length) throw new Error("Duplicate presentation IDs");
  const inventory = files.map(({ metadataUrl, ...file }) => file);
  write(inventoryFile, { collectionUrl: source.collectionUrl, presentations: inventory });
  console.log(`Inventory: ${files.length} decks, ${(files.reduce((sum, file) => sum + file.size, 0) / 1024**3).toFixed(2)} GiB`);
  if (inventoryOnly) return;
  let existing = [];
  if (fs.existsSync(output)) {
    const sanitized = spawnSync(process.env.PYTHON || "python",
      [path.join(__dirname, "extract.py"), "--sanitize-json"],
      { input: fs.readFileSync(output), encoding: "utf8", maxBuffer: 32 * 1024**2 });
    if (sanitized.status !== 0) throw new Error("Cached slide-text redaction failed");
    existing = JSON.parse(sanitized.stdout).presentations;
  }
  const records = existing.filter(record => files.some(file => file.id === record.id && file.revision === record.revision));
  const saveCatalog = () => write(output, { collectionUrl: source.collectionUrl, totalDecks: files.length,
    presentations: [...records].sort((a, b) => a.id.localeCompare(b.id)) });
  let downloaded = 0;
  const remaining = [...files].sort((a, b) => a.size - b.size);
  async function indexFile(file) {
    const previous = existing.find(record => record.id === file.id && record.revision === file.revision);
    const { metadataUrl, ...record } = file;
    record.title = file.filename.replace(/(?:\.pptx)+$/i, "").replaceAll("_", " ").replace(/\s+/g, " ").trim();
    if (previous) { Object.assign(records.find(item => item.id === file.id), record); return; }
    if (downloaded >= limit) return;
    const ordinal = ++downloaded;
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 4 * 1024**3) {
      throw new Error(`Deck outside the 4 GiB source bound: ${file.filename}`);
    }
    const metadata = await browserJson(metadataUrl, { headers: { Authorization: headers.Authorization } });
    const download = metadata["@microsoft.graph.downloadUrl"] || metadata["@content.downloadUrl"];
    if (!download || new URL(download).protocol !== "https:") throw new Error("Missing HTTPS public download");
    // The short-lived URL stays in memory and is never written to the catalog or logs.
    // Read only ZIP directory/slide XML ranges, not the collection's 52+ GiB of media.
    const content = await new Promise((resolve, reject) => {
      const child = spawn(process.env.PYTHON || "python", [path.join(__dirname, "extract.py"), "--remote"],
        { stdio: ["pipe", "pipe", "pipe"], timeout: 240000 });
      let stdout = "", stderr = "";
      child.on("error", reject);
      child.stdout.setEncoding("utf8").on("data", chunk => {
        stdout += chunk;
        if (stdout.length > 32 * 1024**2) child.kill();
      });
      child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
      child.on("close", code => {
        if (code !== 0) reject(new Error(`Slide extraction failed for ${file.filename}: ${stderr.trim() || "process stopped"}`));
        else {
          try { resolve(JSON.parse(stdout)); }
          catch { reject(new Error(`Invalid extracted JSON for ${file.filename}`)); }
        }
      });
      child.stdin.end(JSON.stringify({ url: download, size: file.size }));
    });
    records.push({ ...record,
      textSha256: crypto.createHash("sha256").update(JSON.stringify(content.slides)).digest("hex"), ...content });
    saveCatalog();
    console.log(`Extracted ${ordinal}: ${file.filename} (${content.slides.length} visible slides)`);
  }
  let failure;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (remaining.length && !failure) {
      try { await indexFile(remaining.shift()); }
      catch (error) { failure = error; }
    }
  }));
  if (failure) throw failure;
  saveCatalog();
  console.log(`Catalog: ${records.length}/${files.length} decks indexed`);
}
const watchdog = setTimeout(() => { console.error("Collection refresh timed out"); chrome.kill(); }, 25 * 60 * 1000);
collect().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(async () => {
  clearTimeout(watchdog);
  if (socket) socket.close();
  chrome.kill();
  if (chrome.exitCode === null) await new Promise(resolve => chrome.once("exit", resolve));
  for (let i = 0; i < 20; i++) {
    try { fs.rmSync(profile, { recursive: true }); break; }
    catch (error) { if (i === 19) throw error; await sleep(250); }
  }
});
