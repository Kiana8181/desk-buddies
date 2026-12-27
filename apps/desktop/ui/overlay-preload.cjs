// A one-way hatch: the page may receive buddy events and do nothing else with the system.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddy', {
  onEvent: (callback) => ipcRenderer.on('buddy:event', (_e, event) => callback(event)),
  onVisible: (callback) => ipcRenderer.on('buddy:visible', (_e, visible) => callback(visible)),
});
