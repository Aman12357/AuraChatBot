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
    width,
    height,
    x,
    y,
    minWidth: 420,
    minHeight: 380,
    maxWidth: 900,
    maxHeight: 760,
    frame: false,
    transparent: true,
    resizable: true,
    movable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: "#00000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  overlay.setAlwaysOnTop(true, "screen-saver");
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlay.loadFile(path.join(__dirname, "renderer", "index.html"));
  overlay.once("ready-to-show", () => overlay.show());

  overlay.on("closed", () => {
    overlay = null;
  });
}

ipcMain.handle("aura:window:minimize", () => overlay?.minimize());
ipcMain.handle("aura:window:close", () => app.quit());
ipcMain.handle("aura:capture-protection", (_event, enabled) => {
  captureProtectionEnabled = Boolean(enabled);
  // Electron maps this to the platform's content-protection facility.
  // Capture behavior varies by Windows version and the meeting app.
  overlay?.setContentProtection(captureProtectionEnabled);
  return { enabled: captureProtectionEnabled };
});

app.whenReady().then(createOverlay);
app.on("window-all-closed", () => app.quit());
