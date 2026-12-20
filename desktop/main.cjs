const { app, BrowserWindow, ipcMain, screen, desktopCapturer, session } = require("electron");
const path = require("node:path");

let overlay;
let captureProtectionEnabled = false;

function createOverlay() {
  const display = screen.getPrimaryDisplay();
  const width = 620;
  const height = 260;
  const x = Math.round(display.workArea.x + (display.workArea.width - width) / 2);
  const y = display.workArea.y + 24;

  overlay = new BrowserWindow({
    width, height, x, y,
    minWidth: 340, minHeight: 210, maxWidth: 620, maxHeight: 520,
    frame: false, transparent: true, resizable: true, movable: true,
    alwaysOnTop: true, skipTaskbar: true, show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });

  overlay.setAlwaysOnTop(true, "screen-saver");
  // Best-effort Windows capture exclusion; capture applications may ignore it.
  overlay.setContentProtection(true);
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.loadFile(path.join(__dirname, "renderer", "index.html"));
  overlay.once("ready-to-show", () => overlay.show());
  overlay.on("closed", () => { overlay = null; });
}

ipcMain.handle("aura:window:minimize", () => overlay?.minimize());
ipcMain.handle("aura:window:close", () => app.quit());
ipcMain.handle("aura:capture-protection", (_event, enabled) => {
  captureProtectionEnabled = Boolean(enabled);
  overlay?.setContentProtection(captureProtectionEnabled);
  return { enabled: captureProtectionEnabled };
});

ipcMain.handle("aura:api-request", async (_event, request) => {
  const { baseUrl, endpoint, method, token, body } = request || {};
  if (!["/api/auth/login", "/api/chat"].includes(endpoint)) {
    throw new Error("This API endpoint is not permitted.");
  }
  if (!["GET", "POST"].includes(method)) throw new Error("Unsupported API method.");

  let base;
  try { base = new URL(baseUrl); } catch { throw new Error("Enter a valid backend URL."); }
  if (!["http:", "https:"].includes(base.protocol) || base.username || base.password) {
    throw new Error("Backend URL must use HTTP(S) and must not contain credentials.");
  }
  const target = new URL(endpoint, base.origin);
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;

  const response = await fetch(target, {
    method, headers,
    body: method === "POST" ? JSON.stringify(body || {}) : undefined
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw }; }
  return { ok: response.ok, status: response.status, data };
});

app.whenReady().then(() => {
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    if (!request.audioRequested || !request.videoRequested) {
      callback(null);
      return;
    }
    desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 0, height: 0 },
    }).then((sources) => {
      if (!sources.length) return callback(null);
      // User starts this only through the visible Listen button. Video is required
      // by Chromium's display-media API; the renderer stops that track immediately.
      callback({ video: sources[0], audio: "loopback" });
    }).catch(() => callback(null));
  });
  createOverlay();
});
app.on("window-all-closed", () => app.quit());


ipcMain.handle("aura:api-stream", async (event, request) => {
  const { baseUrl, endpoint, token, body } = request || {};
  if (endpoint !== "/api/meeting/local-stream") {
    throw new Error("This streaming endpoint is not permitted.");
  }
  let base;
  try { base = new URL(baseUrl); } catch { throw new Error("Enter a valid backend URL."); }
  if (base.protocol !== "http:" || !["127.0.0.1", "localhost", "::1"].includes(base.hostname) || base.username || base.password) {
    throw new Error("Aura desktop can connect only to the local backend on this PC.");
  }

  const response = await fetch(new URL(endpoint, base.origin), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
    },
    body: JSON.stringify(body || {})
  });

  if (!response.ok || !response.body) {
    const raw = await response.text();
    let message = raw;
    try { message = JSON.parse(raw).error || JSON.parse(raw).message || raw; } catch {}
    throw new Error(message || "Streaming request failed (HTTP " + response.status + ").");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() || "";
    for (const frame of frames) {
      let type = "message";
      const dataLines = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("event:")) type = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (!dataLines.length) continue;
      let data;
      try { data = JSON.parse(dataLines.join("\n")); } catch { data = { message: dataLines.join("\n") }; }
      event.sender.send("aura:stream-event", { type, data });
      if (type === "error") throw new Error(data.message || "Streaming response failed.");
    }
  }
  return { ok: true };
});
