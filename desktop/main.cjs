const { app, BrowserWindow, ipcMain, screen } = require("electron");
const path = require("node:path");

let overlay;
let captureProtectionEnabled = false;

function createOverlay() {
  const display = screen.getPrimaryDisplay();
  const width = 620;
  const height = 460;
  const x = Math.round(display.workArea.x + (display.workArea.width - width) / 2);
  const y = display.workArea.y + 24;

  overlay = new BrowserWindow({
    width, height, x, y,
    minWidth: 420, minHeight: 380, maxWidth: 900, maxHeight: 760,
    frame: false, transparent: true, resizable: true, movable: true,
    alwaysOnTop: true, skipTaskbar: true, show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });

  overlay.setAlwaysOnTop(true, "screen-saver");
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

app.whenReady().then(createOverlay);
app.on("window-all-closed", () => app.quit());
