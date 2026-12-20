const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("auraDesktop", {
  minimize: () => ipcRenderer.invoke("aura:window:minimize"),
  close: () => ipcRenderer.invoke("aura:window:close"),
  setCaptureProtection: (enabled) =>
    ipcRenderer.invoke("aura:capture-protection", Boolean(enabled)),
  apiRequest: (request) => ipcRenderer.invoke("aura:api-request", request)
});
